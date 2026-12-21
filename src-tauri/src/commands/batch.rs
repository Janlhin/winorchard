//! Batches: start one, stop one, and find a batch that was cut off. The batch itself runs in `batch/` and reports
//! to the window through `BatchEvent`s.

use std::sync::Arc;

use tauri::{AppHandle, State};

use crate::batch::pending::{self, PendingApp};
use crate::batch::{self, BatchControl};
use crate::sample::Sample;
use crate::winget::Package;

/// Updates these apps one after another (runtimes and PowerShell last), with one administrator prompt.
#[tauri::command]
#[specta::specta]
pub fn start_batch(
    app: AppHandle,
    control: State<'_, Arc<BatchControl>>,
    packages: Vec<Package>,
    elevate: bool,
) -> Result<(), String> {
    batch::start(app, Arc::clone(&control), packages, elevate)
}

/// Stops after the app that is updating now; an installer that already started is never cut off.
#[tauri::command]
#[specta::specta]
pub fn stop_batch(control: State<'_, Arc<BatchControl>>) {
    control.request_stop();
}

/// The apps a batch didn't get to because WinOrchard was closed mid-batch; empty when the last batch finished.
#[tauri::command]
#[specta::specta]
pub fn interrupted_batch(sample: State<'_, Sample>) -> Vec<PendingApp> {
    if sample.active() {
        return Vec::new();
    }
    pending::load(&pending::default_file())
}
