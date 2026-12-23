//! A queue that didn't finish. The updates still to do are written to `batch-pending.json` in the data folder with
//! every change; an empty queue removes the file. If an installer closes WinOrchard halfway, the file is still there on
//! the next start and the window offers to carry on.

use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use specta::Type;

use crate::{app_info, debug};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Type)]
pub struct PendingApp {
    pub id: String,
    pub name: String,
}

pub fn default_file() -> PathBuf {
    app_info::data_dir().join("batch-pending.json")
}

/// Writes the apps still to do; an empty list removes the file.
pub fn save(file: &Path, rest: &[PendingApp]) {
    if rest.is_empty() {
        clear(file);
        return;
    }
    let written = fs::create_dir_all(file.parent().unwrap_or(Path::new(".")))
        .and_then(|_| fs::write(file, serde_json::to_string(rest).unwrap_or_default()));
    if let Err(error) = written {
        debug::problem(&format!("Saving the queue failed: {error}"));
    }
}

fn clear(file: &Path) {
    let _ = fs::remove_file(file);
}

/// The updates a cut-off queue didn't get to; empty when the last one finished.
pub fn load(file: &Path) -> Vec<PendingApp> {
    let Ok(text) = fs::read_to_string(file) else {
        return Vec::new();
    };
    serde_json::from_str(&text).unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn app(id: &str) -> PendingApp {
        PendingApp {
            id: id.into(),
            name: id.into(),
        }
    }

    #[test]
    fn saved_apps_come_back_and_an_empty_list_removes_the_file() {
        let folder = tempfile::tempdir().unwrap();
        let file = folder.path().join("batch-pending.json");
        save(&file, &[app("A.A"), app("B.B")]);
        assert_eq!(load(&file), [app("A.A"), app("B.B")]);
        save(&file, &[]);
        assert!(!file.exists());
        assert!(load(&file).is_empty());
    }

    #[test]
    fn a_damaged_file_counts_as_nothing_pending() {
        let folder = tempfile::tempdir().unwrap();
        let file = folder.path().join("batch-pending.json");
        fs::write(&file, "not json").unwrap();
        assert!(load(&file).is_empty());
    }
}
