//! Commands about WinOrchard itself rather than apps: its data folder (settings, saved lists and logs), and what goes
//! wrong in it.

use tauri::{AppHandle, State};
use tauri_plugin_opener::OpenerExt;

use crate::sample::Sample;
use crate::{debug, problem_report};

#[tauri::command]
#[specta::specta]
pub fn open_data_folder(app: AppHandle) -> Result<(), String> {
    let folder = crate::app_info::data_dir();
    std::fs::create_dir_all(&folder).map_err(|error| error.to_string())?;
    app.opener()
        .open_path(folder.to_string_lossy(), None::<&str>)
        .map_err(|error| error.to_string())
}

/// Logs something that went wrong in the window, such as an error in its code or a failed update of WinOrchard.
#[tauri::command]
#[specta::specta]
pub fn log_problem(what: String) {
    debug::problem(&what);
}

/// The text for a GitHub issue about a problem. The window shows it before anything leaves the PC.
#[tauri::command]
#[specta::specta]
pub async fn write_problem_report(app: AppHandle, sample: State<'_, Sample>) -> Result<String, String> {
    // Only released builds have an updater.
    let released = app.config().plugins.0.contains_key("updater");
    let sample = sample.active();
    tauri::async_runtime::spawn_blocking(move || problem_report::write(released, sample))
        .await
        .map_err(|error| error.to_string())
}
