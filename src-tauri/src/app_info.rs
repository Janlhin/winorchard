//! The app's identity in one place: its name, version and where it keeps its files.
//! Anything that shows the name or writes a file asks here instead of spelling it out.

use std::path::PathBuf;

pub const NAME: &str = "WinOrchard";
pub const VERSION: &str = env!("CARGO_PKG_VERSION");

/// `%LOCALAPPDATA%\WinOrchard`: settings, caches and logs. Created on first use.
pub fn data_dir() -> PathBuf {
    let base = std::env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(std::env::temp_dir);
    base.join(NAME)
}
