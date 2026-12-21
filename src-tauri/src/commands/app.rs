//! Commands about WinOrchard itself rather than apps: opening its data folder (settings, saved lists and logs).

use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;

#[tauri::command]
#[specta::specta]
pub fn open_data_folder(app: AppHandle) -> Result<(), String> {
    let folder = crate::app_info::data_dir();
    std::fs::create_dir_all(&folder).map_err(|error| error.to_string())?;
    app.opener()
        .open_path(folder.to_string_lossy(), None::<&str>)
        .map_err(|error| error.to_string())
}
