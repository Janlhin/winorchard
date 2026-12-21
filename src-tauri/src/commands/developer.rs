//! Developer commands. Release builds reject these commands and never enter sample mode.
use std::sync::Mutex;
use std::sync::atomic::{AtomicU8, Ordering};

use crate::winget::{Outcome, Package};

static MODE: AtomicU8 = AtomicU8::new(0);
static UPDATED: Mutex<Vec<String>> = Mutex::new(Vec::new());

pub fn sample_active() -> bool {
    cfg!(debug_assertions) && MODE.load(Ordering::Relaxed) != 0
}

fn available() -> Result<(), String> {
    if cfg!(debug_assertions) {
        Ok(())
    } else {
        Err("Developer tools are available in debug builds.".into())
    }
}

#[tauri::command]
#[specta::specta]
pub fn developer_configure(sample: bool, failures: bool) -> Result<bool, String> {
    available()?;
    let sample = sample || std::env::args_os().any(|arg| arg == "--sample");
    let mode = if sample { if failures { 2 } else { 1 } } else { 0 };
    let previous = MODE.swap(mode, Ordering::Relaxed);
    if previous == 0 || mode == 0 {
        UPDATED.lock().map_err(|_| "Sample state unavailable.")?.clear();
    }
    Ok(sample)
}

fn examples() -> Vec<Package> {
    [
        ("Orchard Text Editor (sample)", "WinOrchard.Sample.Editor", "1.0", "1.2"),
        (
            "Orchard Image Viewer (sample)",
            "WinOrchard.Sample.Viewer",
            "3.1",
            "3.2",
        ),
        ("Orchard Tools (sample)", "WinOrchard.Sample.Tools", "Unknown", "2.0"),
    ]
    .into_iter()
    .map(|(name, id, version, available)| Package {
        name: name.into(),
        id: id.into(),
        version: version.into(),
        available: Some(available.into()),
        source: "winget".into(),
    })
    .collect()
}

pub fn sample_updates() -> Vec<Package> {
    let updated = UPDATED.lock().unwrap_or_else(|error| error.into_inner());
    examples()
        .into_iter()
        .filter(|package| !updated.contains(&package.id))
        .collect()
}

pub fn sample_search(query: &str) -> Vec<Package> {
    let query = query.trim().to_lowercase();
    examples()
        .into_iter()
        .filter(|package| package.name.to_lowercase().contains(&query) || package.id.to_lowercase().contains(&query))
        .map(|mut package| {
            package.version = package.available.take().unwrap_or_default();
            package
        })
        .collect()
}

pub fn sample_action(id: &str, update: bool) -> Outcome {
    let found = examples().iter().any(|package| package.id == id);
    let success = found && MODE.load(Ordering::Relaxed) != 2;
    if success && update {
        UPDATED
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .push(id.to_owned());
    }
    let message = if !found {
        "Choose a sample package to simulate this action."
    } else if !success {
        "Simulated failure. Nothing was installed or changed."
    } else {
        ""
    };
    Outcome {
        success,
        message: message.into(),
        restart_needed: false,
        code: None,
    }
}

fn log_file() -> std::path::PathBuf {
    crate::app_info::data_dir().join("logs/app.log")
}

#[tauri::command]
#[specta::specta]
pub fn developer_log() -> Result<String, String> {
    available()?;
    match std::fs::read_to_string(log_file()) {
        Ok(text) => Ok(text
            .lines()
            .rev()
            .take(250)
            .collect::<Vec<_>>()
            .into_iter()
            .rev()
            .collect::<Vec<_>>()
            .join("\n")),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(String::new()),
        Err(error) => Err(error.to_string()),
    }
}

#[tauri::command]
#[specta::specta]
pub fn developer_open_log(app: tauri::AppHandle) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    available()?;
    let file = log_file();
    if !file.is_file() {
        return Err("There is no log file yet.".into());
    }
    app.opener()
        .open_path(file.to_string_lossy(), None::<&str>)
        .map_err(|error| error.to_string())
}

#[tauri::command]
#[specta::specta]
pub fn developer_clear_cache() -> Result<(), String> {
    available()?;
    match std::fs::remove_file(crate::winget::cache::default_file()) {
        Ok(()) => Ok(()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(error.to_string()),
    }
}

#[tauri::command]
#[specta::specta]
pub async fn developer_admin_prompt() -> Result<String, String> {
    use crate::elevated::{Helper, Start};
    available()?;
    if sample_active() {
        return Err("Turn off sample data to test the Windows prompt.".into());
    }
    tauri::async_runtime::spawn_blocking(|| {
        let package = &examples()[0];
        match Helper::start(std::slice::from_ref(package)) {
            Start::Ready(_helper) => Ok("Administrator helper started. No update was requested.".into()),
            Start::Declined => Ok("Windows administrator prompt was declined.".into()),
            Start::Failed(reason) => Err(reason),
        }
    })
    .await
    .map_err(|error| error.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sample_search_returns_only_fictional_catalog_apps() {
        let entries = sample_search("image");
        assert_eq!(entries.len(), 1);
        assert_eq!(entries[0].id, "WinOrchard.Sample.Viewer");
        assert_eq!(entries[0].available, None);
        assert!(sample_search("7-Zip").is_empty());
    }
}
