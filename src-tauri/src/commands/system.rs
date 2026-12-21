//! The System tab: is Topgrade installed, which tools can it update, and run or preview one step. The work is in
//! `topgrade/`; each call runs on a worker thread because Topgrade takes seconds. Sample mode
//! answers with made-up tools and never starts Topgrade (`sample.rs`).

use std::sync::Arc;

use tauri::State;

use super::packages::on_worker;
use crate::sample::{self, Sample};
use crate::topgrade::steps::TopgradeStep;
use crate::topgrade::{self, SystemResult, Topgrade};

#[tauri::command]
#[specta::specta]
pub fn topgrade_available(sample: State<'_, Sample>) -> bool {
    sample.active() || topgrade::locate().is_some()
}

#[tauri::command]
#[specta::specta]
pub async fn topgrade_steps(
    sample: State<'_, Sample>,
    topgrade: State<'_, Arc<Topgrade>>,
) -> Result<Vec<TopgradeStep>, String> {
    if sample.active() {
        return Ok(sample::tools());
    }
    let topgrade = Arc::clone(&topgrade);
    on_worker(move || topgrade.find_steps()).await?
}

/// Runs one step the last check offered; with `preview`, only lists what it would run.
#[tauri::command]
#[specta::specta]
pub async fn run_topgrade_step(
    sample: State<'_, Sample>,
    topgrade: State<'_, Arc<Topgrade>>,
    id: String,
    preview: bool,
) -> Result<SystemResult, String> {
    if sample.active() {
        if !preview {
            on_worker(|| std::thread::sleep(sample::TOOL_RUN_TIME)).await?;
        }
        return sample.run_tool(&id, preview);
    }
    let topgrade = Arc::clone(&topgrade);
    on_worker(move || topgrade.run_step(&id, preview)).await?
}
