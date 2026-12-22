//! Updates, search, update and install. winget calls take seconds, so each runs on a worker thread
//! and the window stays responsive. The work itself is in `winget/`; sample mode (`sample.rs`) answers instead
//! when it is on, and a sample app is never passed to winget.

use tauri::State;

use crate::sample::{self, Sample};
use crate::winget::details::{self, Details};
use crate::winget::{self, Action, Outcome, Package};

/// Installed apps with a newer version.
#[tauri::command]
#[specta::specta]
pub async fn list_updates(sample: State<'_, Sample>) -> Result<Vec<Package>, String> {
    if sample.active() {
        return Ok(sample.updates());
    }
    on_worker(winget::list_updates).await?
}

/// The last list of updates, shown at once while `list_updates` checks again.
#[tauri::command]
#[specta::specta]
pub fn cached_updates(sample: State<'_, Sample>) -> Vec<Package> {
    if sample.active() {
        return sample.updates();
    }
    winget::cache::load(&winget::cache::default_file())
}

/// Every installed app as of the last check, so Discover can mark search results that are already installed.
#[tauri::command]
#[specta::specta]
pub fn installed_apps(sample: State<'_, Sample>) -> Vec<Package> {
    if sample.active() {
        return Vec::new();
    }
    winget::cache::load(&winget::cache::installed_file())
}

/// Catalog search, best matches first.
#[tauri::command]
#[specta::specta]
pub async fn search_packages(sample: State<'_, Sample>, query: String) -> Result<Vec<Package>, String> {
    if sample.active() {
        return Ok(sample::search(&query));
    }
    on_worker(move || winget::search(&query)).await?
}

#[tauri::command]
#[specta::specta]
pub async fn update_package(sample: State<'_, Sample>, id: String, source: String) -> Result<Outcome, String> {
    if sample.active() || sample::is_sample_id(&id) {
        on_worker(|| std::thread::sleep(sample::RUN_TIME)).await?;
        return Ok(sample.action(&id, true));
    }
    on_worker(move || winget::run_action(Action::Update, &id, &source)).await
}

/// Installs an app; once it worked, the app joins the saved list of installed apps (so Discover says so).
/// The argument is `pkg`, not `package`: that word is reserved in JavaScript, and ui/bindings.ts reuses the name.
#[tauri::command]
#[specta::specta]
pub async fn install_package(sample: State<'_, Sample>, pkg: Package) -> Result<Outcome, String> {
    if sample.active() || sample::is_sample_id(&pkg.id) {
        on_worker(|| std::thread::sleep(sample::RUN_TIME)).await?;
        return Ok(sample.action(&pkg.id, false));
    }
    on_worker(move || {
        let outcome = winget::run_action(Action::Install, &pkg.id, &pkg.source);
        if outcome.success {
            winget::cache::remember_installed(&winget::cache::installed_file(), &pkg);
        }
        outcome
    })
    .await
}

/// Publisher, links and description from the app's catalog entry; `None` when winget has no entry.
#[tauri::command]
#[specta::specta]
pub async fn package_details(sample: State<'_, Sample>, id: String, source: String) -> Result<Option<Details>, String> {
    if sample.active() || sample::is_sample_id(&id) {
        return Ok(None);
    }
    on_worker(move || details::show(&id, &source)).await
}

/// Runs slow work (a winget or Topgrade call) off the thread that answers the window.
pub async fn on_worker<T: Send + 'static>(work: impl FnOnce() -> T + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(work)
        .await
        .map_err(|e| e.to_string())
}
