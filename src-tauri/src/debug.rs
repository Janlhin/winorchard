//! A plain-text log for finding out what went wrong: what WinOrchard ran, how long it took, how it ended.
//! It lives in `<data folder>\logs\app.log` and never holds anything more personal than app names and ids.

use std::fs::{self, OpenOptions};
use std::io::Write;
use std::time::Instant;

use crate::app_info;

/// The log starts over when it grows past this, so it never fills the disk.
const MAX_LOG_BYTES: u64 = 1024 * 1024;

pub fn log(line: &str) {
    let dir = app_info::data_dir().join("logs");
    let _ = fs::create_dir_all(&dir);
    let path = dir.join("app.log");
    if fs::metadata(&path).map(|m| m.len() > MAX_LOG_BYTES).unwrap_or(false) {
        let _ = fs::remove_file(&path);
    }
    let Ok(mut file) = OpenOptions::new().create(true).append(true).open(&path) else {
        return;
    };
    let _ = writeln!(file, "{}  {line}", clock());
    if cfg!(debug_assertions) {
        eprintln!("{line}");
    }
}

/// Runs `work`, then logs how long it took and how it ended.
pub fn timed<T, E: std::fmt::Display>(
    what: &str,
    work: impl FnOnce() -> Result<T, E>,
    describe: impl FnOnce(&T) -> String,
) -> Result<T, E> {
    let started = Instant::now();
    let result = work();
    let seconds = started.elapsed().as_secs_f64();
    match &result {
        Ok(value) => log(&format!("{what}: {} in {seconds:.1} s", describe(value))),
        Err(error) => log(&format!("{what}: FAILED after {seconds:.1} s: {error}")),
    }
    result
}

/// Time of day (UTC) for the log; the date is in the file's own timestamps.
fn clock() -> String {
    let since_epoch = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default();
    let seconds = since_epoch.as_secs() % 86_400;
    format!(
        "{:02}:{:02}:{:02}.{:03}Z",
        seconds / 3600,
        seconds / 60 % 60,
        seconds % 60,
        since_epoch.subsec_millis()
    )
}
