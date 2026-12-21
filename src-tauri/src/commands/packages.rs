//! Updates, search, update and install. winget calls take seconds, so each runs on a worker thread
//! and the window stays responsive. The work itself is in `winget/`.

use crate::winget::details::{self, Details};
use crate::winget::{self, Action, Outcome, Package};

/// Installed apps with a newer version.
#[tauri::command]
#[specta::specta]
pub async fn list_updates() -> Result<Vec<Package>, String> {
    if super::developer::sample_active() {
        return Ok(super::developer::sample_updates());
    }
    on_worker(winget::list_updates).await?
}

/// The last list of updates, shown at once while list_updates checks again.
#[tauri::command]
#[specta::specta]
pub fn cached_updates() -> Vec<Package> {
    if super::developer::sample_active() {
        return super::developer::sample_updates();
    }
    winget::cache::load(&winget::cache::default_file())
}

/// Catalog search, best matches first.
#[tauri::command]
#[specta::specta]
pub async fn search_packages(query: String) -> Result<Vec<Package>, String> {
    if super::developer::sample_active() {
        return Ok(super::developer::sample_search(&query));
    }
    on_worker(move || winget::search(&query)).await?
}

#[tauri::command]
#[specta::specta]
pub async fn update_package(id: String, source: String) -> Result<Outcome, String> {
    if super::developer::sample_active() || id.starts_with("WinOrchard.Sample.") {
        return Ok(super::developer::sample_action(&id, true));
    }
    on_worker(move || winget::run_action(Action::Update, &id, &source)).await
}

#[tauri::command]
#[specta::specta]
pub async fn install_package(id: String, source: String) -> Result<Outcome, String> {
    if super::developer::sample_active() || id.starts_with("WinOrchard.Sample.") {
        return Ok(super::developer::sample_action(&id, false));
    }
    on_worker(move || winget::run_action(Action::Install, &id, &source)).await
}

/// Publisher, links and description from the app's catalog entry; `None` when winget has no entry.
#[tauri::command]
#[specta::specta]
pub async fn package_details(id: String, source: String) -> Result<Option<Details>, String> {
    if super::developer::sample_active() || id.starts_with("WinOrchard.Sample.") {
        return Ok(None);
    }
    on_worker(move || details::show(&id, &source)).await
}

async fn on_worker<T: Send + 'static>(work: impl FnOnce() -> T + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(work)
        .await
        .map_err(|e| e.to_string())
}
