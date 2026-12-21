//! Updating several apps one after another, with one administrator prompt for all of them (`elevated.rs`).
//! The batch runs here in Rust, on its own thread, and reports each step to the window as a `BatchEvent`, so it
//! keeps going even if the window reloads. Order: `order.rs`. Resuming a batch that was cut off: `pending.rs`.

pub mod order;
pub mod pending;

use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use serde::Serialize;
use specta::Type;
use tauri::{AppHandle, Manager};
use tauri_specta::Event;

use crate::elevated::{self, Helper, Start};
use crate::sample::{self, Sample};
use crate::winget::{self, Action, Outcome, Package};
use crate::{debug, per_user};
use order::Rank;
use pending::PendingApp;

/// The fewest apps that are worth an administrator prompt; a single app asks on its own anyway.
const MIN_APPS_FOR_HELPER: usize = 2;

/// Whether a batch is running, and whether it was asked to stop. Shared with the commands (`app.manage`).
#[derive(Default)]
pub struct BatchControl {
    running: AtomicBool,
    stop: AtomicBool,
}

impl BatchControl {
    pub fn request_stop(&self) {
        self.stop.store(true, Ordering::SeqCst);
    }
}

/// What the window hears while a batch runs, in this order: started, (admin answer), item started/finished for
/// each app, finished.
#[derive(Debug, Clone, Serialize, Type, Event)]
// Each variant renames its own fields: tauri-specta ignores serde's rename_all_fields, and the types must match.
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum BatchEvent {
    /// The order the apps will run in, and whether Windows is about to ask for administrator rights.
    #[serde(rename_all = "camelCase")]
    Started {
        order: Vec<String>,
        asking_for_admin: bool,
    },
    /// How the administrator prompt ended: `granted` false means each app that needs it asks on its own.
    AdminAnswer {
        granted: bool,
    },
    ItemStarted {
        id: String,
    },
    ItemFinished {
        id: String,
        outcome: Outcome,
    },
    /// `stopped` is true when the user pressed Stop; the apps not reached are listed in `not_started`.
    #[serde(rename_all = "camelCase")]
    Finished {
        stopped: bool,
        not_started: Vec<String>,
    },
}

/// Starts a batch on its own thread. Fails if one is already running.
pub fn start(app: AppHandle, control: Arc<BatchControl>, packages: Vec<Package>, elevate: bool) -> Result<(), String> {
    if control.running.swap(true, Ordering::SeqCst) {
        return Err("A batch is already running.".into());
    }
    control.stop.store(false, Ordering::SeqCst);
    let sample = app.state::<Sample>().active() || packages.iter().any(|pkg| sample::is_sample_id(&pkg.id));
    std::thread::spawn(move || {
        if sample {
            run_sample(&app, &control, &packages);
            control.running.store(false, Ordering::SeqCst);
            return;
        }
        run(&app, &control, order::sort(packages), elevate);
        control.running.store(false, Ordering::SeqCst);
    });
    Ok(())
}

fn run_sample(app: &AppHandle, control: &BatchControl, packages: &[Package]) {
    emit(
        app,
        BatchEvent::Started {
            order: packages.iter().map(|pkg| pkg.id.clone()).collect(),
            asking_for_admin: false,
        },
    );
    let mut completed = 0;
    for pkg in packages {
        if control.stop.load(Ordering::SeqCst) {
            break;
        }
        emit(app, BatchEvent::ItemStarted { id: pkg.id.clone() });
        std::thread::sleep(std::time::Duration::from_millis(180));
        emit(
            app,
            BatchEvent::ItemFinished {
                id: pkg.id.clone(),
                outcome: app.state::<Sample>().action(&pkg.id, true),
            },
        );
        completed += 1;
    }
    emit(
        app,
        BatchEvent::Finished {
            stopped: completed < packages.len(),
            not_started: packages[completed..].iter().map(|pkg| pkg.id.clone()).collect(),
        },
    );
}

fn run(app: &AppHandle, control: &BatchControl, packages: Vec<Package>, elevate: bool) {
    let pending_file = pending::default_file();
    let for_helper: Vec<Package> = packages
        .iter()
        .filter(|p| elevate && wants_helper(p))
        .cloned()
        .collect();
    let asking_for_admin = cfg!(windows) && for_helper.len() >= MIN_APPS_FOR_HELPER;
    debug::log(&format!("Batch of {} apps started", packages.len()));
    emit(
        app,
        BatchEvent::Started {
            order: packages.iter().map(|p| p.id.clone()).collect(),
            asking_for_admin,
        },
    );

    let mut helper = if asking_for_admin {
        ask_for_admin(app, &for_helper)
    } else {
        None
    };

    for (index, package) in packages.iter().enumerate() {
        if control.stop.load(Ordering::SeqCst) {
            let not_started = packages[index..].iter().map(|p| p.id.clone()).collect();
            pending::clear(&pending_file);
            emit(
                app,
                BatchEvent::Finished {
                    stopped: true,
                    not_started,
                },
            );
            return;
        }
        pending::save(&pending_file, &as_pending(&packages[index..]));
        // A PowerShell update closes PowerShell processes, the helper's included: let it go first.
        if order::rank(package) == Rank::PowerShell {
            helper = None;
        }
        emit(app, BatchEvent::ItemStarted { id: package.id.clone() });
        let outcome = update_one(package, helper.as_mut());
        emit(
            app,
            BatchEvent::ItemFinished {
                id: package.id.clone(),
                outcome,
            },
        );
    }
    drop(helper);
    pending::clear(&pending_file);
    debug::log("Batch finished");
    emit(
        app,
        BatchEvent::Finished {
            stopped: false,
            not_started: Vec::new(),
        },
    );
}

/// Apps installed for this account only (per_user.rs) would land in the wrong place if updated as administrator,
/// and PowerShell would close the helper: those run the normal way.
fn wants_helper(package: &Package) -> bool {
    elevated::can_cover(package) && order::rank(package) != Rank::PowerShell && !per_user::is_per_user(&package.name)
}

fn ask_for_admin(app: &AppHandle, packages: &[Package]) -> Option<Helper> {
    let helper = match Helper::start(packages) {
        Start::Ready(helper) => Some(helper),
        Start::Declined => None,
        Start::Failed(reason) => {
            debug::log(&format!("No administrator helper: {reason}"));
            None
        }
    };
    emit(
        app,
        BatchEvent::AdminAnswer {
            granted: helper.is_some(),
        },
    );
    helper
}

fn update_one(package: &Package, helper: Option<&mut Helper>) -> Outcome {
    match helper {
        Some(helper) if helper.covers(&package.id) => helper.update(&package.id),
        _ => winget::run_action(Action::Update, &package.id, &package.source),
    }
}

fn as_pending(packages: &[Package]) -> Vec<PendingApp> {
    packages
        .iter()
        .map(|p| PendingApp {
            id: p.id.clone(),
            name: p.name.clone(),
        })
        .collect()
}

fn emit(app: &AppHandle, event: BatchEvent) {
    if let Err(error) = event.emit(app) {
        debug::log(&format!("Couldn't tell the window about the batch: {error}"));
    }
}
