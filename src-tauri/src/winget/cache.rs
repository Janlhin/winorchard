//! The last list of updates, kept in `updates-cache.json` in the data folder. The window shows it the moment it opens
//! while winget checks again (about 5 seconds), so the list is never empty at startup when it doesn't need to be.

use std::fs;
use std::path::{Path, PathBuf};

use super::Package;
use crate::{app_info, debug};

pub fn default_file() -> PathBuf {
    app_info::data_dir().join("updates-cache.json")
}

pub fn save(file: &Path, packages: &[Package]) {
    let written = fs::create_dir_all(file.parent().unwrap_or(Path::new(".")))
        .and_then(|_| fs::write(file, serde_json::to_string(packages).unwrap_or_default()));
    if let Err(error) = written {
        debug::log(&format!("Saving the updates cache failed: {error}"));
    }
}

/// Empty when there's no cache yet or it can't be read.
pub fn load(file: &Path) -> Vec<Package> {
    fs::read_to_string(file)
        .ok()
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_saved_list_comes_back_and_a_missing_one_is_empty() {
        let folder = tempfile::tempdir().unwrap();
        let file = folder.path().join("updates-cache.json");
        assert!(load(&file).is_empty());
        let list = vec![Package {
            name: "OBS Studio".into(),
            id: "OBSProject.OBSStudio".into(),
            version: "33.0.1".into(),
            available: Some("33.0.3".into()),
            source: "winget".into(),
        }];
        save(&file, &list);
        assert_eq!(load(&file), list);
    }
}
