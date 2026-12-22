//! The window's side of running in the notification area: what it is doing, the menu's language, and Quit. The work
//! is in `background.rs`.

use tauri::AppHandle;

use crate::background::{self, Activity};

/// Off the main thread, because it can wait for a window that is just being built there.
#[tauri::command]
#[specta::specta]
pub async fn report_activity(app: AppHandle, activity: Activity) {
    background::report(&app, activity);
}

#[tauri::command]
#[specta::specta]
pub fn set_tray_labels(app: AppHandle, open: String, quit: String) -> Result<(), String> {
    background::set_labels(&app, &open, &quit).map_err(|error| error.to_string())
}

/// Quits, or sends `QuitRequested` back when something is still being updated.
#[tauri::command]
#[specta::specta]
pub fn quit_app(app: AppHandle) {
    background::request_quit(&app);
}
