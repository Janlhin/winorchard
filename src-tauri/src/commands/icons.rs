//! App icons for the lists. The work is in `icons.rs`; it runs on a worker thread because it reads every app's
//! icon through PowerShell. Sample mode has no icons.

use std::collections::BTreeMap;

use tauri::State;

use super::packages::on_worker;
use crate::icons;
use crate::sample::Sample;

/// Icons by lower-case winget id, for the apps in `names` (winget id to app name).
#[tauri::command]
#[specta::specta]
pub async fn installed_icons(
    sample: State<'_, Sample>,
    names: BTreeMap<String, String>,
) -> Result<BTreeMap<String, String>, String> {
    if sample.active() {
        return Ok(BTreeMap::new());
    }
    on_worker(move || icons::find(&names)).await?
}
