//! Running in the notification area ("tray"): closing the window leaves WinOrchard there, and only Quit ends it.
//! Started by `main.rs`; the window reports what it is doing through `commands/background.rs`.
//!
//! Almost all of the app's memory belongs to the window's web view, so an idle window is destroyed when it closes and
//! built again when it's opened; only this small process and its icon stay, waiting for Windows without any timer.
//! While something is being updated the window is hidden instead, because it follows the batch and runs the Topgrade
//! steps one by one. It is destroyed as soon as that work ends, unless it has something left to tell (a failure).

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, MutexGuard};

use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{
    App, AppHandle, Manager, PhysicalPosition, PhysicalSize, RunEvent, WebviewWindow, WebviewWindowBuilder, Window,
    WindowEvent, Wry,
};
use tauri_specta::Event;

use crate::{app_info, debug};

/// Must match the window's label in `capabilities/default.json` (Tauri's default).
const MAIN_WINDOW: &str = "main";
const TRAY_ICON: &str = "main";
const OPEN: &str = "open";
const QUIT: &str = "quit";

/// What the window is doing, as it last reported.
#[derive(Debug, Clone, Default, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Activity {
    /// Something is being updated or installed: closing hides the window, and Quit asks first.
    pub working: bool,
    /// The work that just ended left something to read, such as why an app failed.
    pub needs_attention: bool,
    /// Progress for the icon's tooltip, such as "Updating 3 of 8…"; empty when idle.
    pub status: String,
}

/// Sent to the window when the user chose Quit during an update, so it can ask what to do.
#[derive(Debug, Clone, Serialize, Type, Event)]
pub struct QuitRequested;

/// Where the window was when it closed, so it opens in the same place.
#[derive(Clone, Copy)]
struct Placement {
    position: PhysicalPosition<i32>,
    size: PhysicalSize<u32>,
    maximized: bool,
}

/// Tauri manages one `Background` for the whole app (see `main.rs`).
#[derive(Default)]
pub struct Background {
    activity: Mutex<Activity>,
    /// True from closing a busy window until it is opened again. Its visibility can't tell this: a window that was
    /// just built is invisible too, until its page is ready.
    closed_while_working: AtomicBool,
    placement: Mutex<Option<Placement>>,
    /// Held while the window is opened, so two quick clicks on the icon can't build it twice.
    opening: Mutex<()>,
}

/// The icon's menu items, kept so the window can put them in the user's language.
struct TrayMenu {
    open: MenuItem<Wry>,
    quit: MenuItem<Wry>,
}

/// What happens to the window when it closes, or when its work ends while it is hidden.
#[derive(Debug, PartialEq)]
enum Fate {
    Keep,
    Destroy,
}

/// Closing always closes, unless work is still going on.
fn on_close(activity: &Activity) -> Fate {
    if activity.working { Fate::Keep } else { Fate::Destroy }
}

/// An open window is the user's to close. One they closed during an update goes once its work ended with nothing left to read.
fn on_report(activity: &Activity, closed: bool) -> Fate {
    if !closed || activity.working || activity.needs_attention {
        return Fate::Keep;
    }
    Fate::Destroy
}

/// Puts the icon in the notification area. A click opens the window; a right-click shows Open and Quit.
pub fn start(app: &App) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, OPEN, "Open WinOrchard", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, QUIT, "Quit", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &quit])?;
    app.manage(TrayMenu { open, quit });

    let mut tray = TrayIconBuilder::with_id(TRAY_ICON)
        .tooltip(app_info::NAME)
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            OPEN => open_window(app),
            QUIT => request_quit(app),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            let left_click = matches!(
                event,
                TrayIconEvent::Click {
                    button: MouseButton::Left,
                    button_state: MouseButtonState::Up,
                    ..
                }
            );
            if left_click {
                open_window(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

/// Shows the window, building it again if it was destroyed. Runs on its own thread: building a window from inside
/// one of Tauri's event handlers would block the thread that has to build it.
pub fn open_window(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || {
        let background = app.state::<Background>();
        let _opening = lock(&background.opening);
        if let Some(window) = app.get_webview_window(MAIN_WINDOW) {
            background.closed_while_working.store(false, Ordering::SeqCst);
            bring_to_front(&window);
            return;
        }
        // Copied out first: the main thread needs this lock to close a window, and building one waits for that thread.
        let placement = *lock(&background.placement);
        if let Err(error) = build_window(&app, placement) {
            debug::problem(&format!("Couldn't open the window: {error}"));
        }
    });
}

/// Builds the window from `tauri.conf.json`, as at startup. It stays invisible until its page has something to
/// show (`ui/main.tsx`).
fn build_window(app: &AppHandle, placement: Option<Placement>) -> tauri::Result<()> {
    let Some(config) = app.config().app.windows.first() else {
        return Ok(());
    };
    let window = WebviewWindowBuilder::from_config(app, config)?.build()?;
    let Some(placement) = placement else {
        return Ok(());
    };
    window.set_position(placement.position)?;
    window.set_size(placement.size)?;
    if placement.maximized {
        window.maximize()?;
    }
    Ok(())
}

fn bring_to_front(window: &WebviewWindow) {
    // Each step is best effort: a window that can't take the focus is still open.
    let _ = window.show();
    let _ = window.unminimize();
    let _ = window.set_focus();
}

/// Decides what the Close button (or Alt+F4, or the taskbar) does.
pub fn on_window_event(window: &Window, event: &WindowEvent) {
    let WindowEvent::CloseRequested { api, .. } = event else {
        return;
    };
    let background = window.state::<Background>();
    remember_placement(window, &background);
    if on_close(&lock(&background.activity)) == Fate::Keep {
        api.prevent_close();
        background.closed_while_working.store(true, Ordering::SeqCst);
        let _ = window.hide();
        return;
    }
    set_status(window.app_handle(), "");
}

/// A minimized window reports a position far off the screen, so the last one it had before is kept.
fn remember_placement(window: &Window, background: &Background) {
    if window.is_minimized().unwrap_or(false) {
        return;
    }
    let maximized = window.is_maximized().unwrap_or(false);
    let (Ok(position), Ok(size)) = (window.outer_position(), window.inner_size()) else {
        return;
    };
    let mut placement = lock(&background.placement);
    *placement = Some(match (*placement, maximized) {
        // A maximized window reports the whole screen: keep the size it goes back to.
        (Some(previous), true) => Placement { maximized, ..previous },
        _ => Placement {
            position,
            size,
            maximized,
        },
    });
}

/// Without a window Tauri would end the app; only a real exit (which has a code) may.
pub fn on_run_event(event: &RunEvent) {
    if let RunEvent::ExitRequested { code: None, api, .. } = event {
        api.prevent_exit();
    }
}

/// The window's report of what it is doing: updates the tooltip, and frees a hidden window once it is done.
pub fn report(app: &AppHandle, activity: Activity) {
    set_status(app, &activity.status);
    let background = app.state::<Background>();
    *lock(&background.activity) = activity.clone();

    // Taken so a click on the icon can't show the window just as it is destroyed.
    let _opening = lock(&background.opening);
    let Some(window) = app.get_webview_window(MAIN_WINDOW) else {
        return;
    };
    let closed = background.closed_while_working.load(Ordering::SeqCst);
    if on_report(&activity, closed) == Fate::Destroy {
        background.closed_while_working.store(false, Ordering::SeqCst);
        let _ = window.destroy();
    }
}

fn set_status(app: &AppHandle, status: &str) {
    if let Some(tray) = app.tray_by_id(TRAY_ICON) {
        // Best effort: without a tooltip the icon still works.
        let _ = tray.set_tooltip(Some(tooltip(status)));
    }
}

fn tooltip(status: &str) -> String {
    if status.is_empty() {
        return app_info::NAME.to_owned();
    }
    format!("{}: {status}", app_info::NAME)
}

/// Puts the icon's menu in the window's language.
pub fn set_labels(app: &AppHandle, open: &str, quit: &str) -> tauri::Result<()> {
    let menu = app.state::<TrayMenu>();
    menu.open.set_text(open)?;
    menu.quit.set_text(quit)
}

/// Quits at once when idle. During an update the window opens and asks, so no installer is cut off by accident.
pub fn request_quit(app: &AppHandle) {
    if !lock(&app.state::<Background>().activity).working {
        quit(app);
        return;
    }
    open_window(app);
    if let Err(error) = QuitRequested.emit(app) {
        debug::problem(&format!("Couldn't ask the window about quitting: {error}"));
    }
}

fn quit(app: &AppHandle) {
    debug::log("Quit");
    app.exit(0);
}

/// Nothing here can be left half-changed by a panic, so a poisoned lock is still good.
fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(|error| error.into_inner())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn activity(working: bool, needs_attention: bool) -> Activity {
        Activity {
            working,
            needs_attention,
            status: String::new(),
        }
    }

    #[test]
    fn closing_frees_the_window_unless_something_is_being_updated() {
        assert_eq!(on_close(&activity(false, false)), Fate::Destroy);
        assert_eq!(on_close(&activity(false, true)), Fate::Destroy);
        assert_eq!(on_close(&activity(true, false)), Fate::Keep);
    }

    #[test]
    fn a_closed_window_goes_when_its_work_ends_well() {
        assert_eq!(on_report(&activity(true, false), true), Fate::Keep);
        assert_eq!(on_report(&activity(false, false), true), Fate::Destroy);
    }

    #[test]
    fn a_closed_window_with_a_failure_to_show_stays() {
        assert_eq!(on_report(&activity(false, true), true), Fate::Keep);
    }

    #[test]
    fn an_open_window_is_never_taken_away() {
        assert_eq!(on_report(&activity(false, false), false), Fate::Keep);
    }

    #[test]
    fn the_tooltip_shows_progress_after_the_name() {
        assert_eq!(tooltip(""), "WinOrchard");
        assert_eq!(tooltip("Updating 3 of 8…"), "WinOrchard: Updating 3 of 8…");
    }
}
