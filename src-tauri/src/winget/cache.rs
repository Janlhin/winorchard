//! Lists kept between runs in the data folder: the last list of updates (`updates-cache.json`), which the window shows
//! the moment it opens while winget checks again (about 5 seconds), and every installed app (`installed-cache.json`),
//! which Discover uses to mark search results that are already installed.

use std::fs;
use std::path::{Path, PathBuf};

use super::Package;
use crate::{app_info, debug};

pub fn default_file() -> PathBuf {
    app_info::data_dir().join("updates-cache.json")
}

/// Every installed app as of the last check, with `available` set for those that have an update.
pub fn installed_file() -> PathBuf {
    app_info::data_dir().join("installed-cache.json")
}

/// Adds an app installed from Discover, so it reads "Installed" before the next full check.
pub fn remember_installed(file: &Path, package: &Package) {
    let mut installed = load(file);
    installed.retain(|known| !known.id.eq_ignore_ascii_case(&package.id));
    installed.push(Package {
        available: None,
        ..package.clone()
    });
    save(file, &installed);
}

pub fn save(file: &Path, packages: &[Package]) {
    let written = fs::create_dir_all(file.parent().unwrap_or(Path::new(".")))
        .and_then(|_| fs::write(file, serde_json::to_string(packages).unwrap_or_default()));
    if let Err(error) = written {
        debug::problem(&format!("Saving the updates cache failed: {error}"));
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

    #[test]
    fn an_installed_app_is_remembered_once_without_an_update() {
        let folder = tempfile::tempdir().unwrap();
        let file = folder.path().join("installed-cache.json");
        let seven_zip = Package {
            name: "7-Zip".into(),
            id: "7zip.7zip".into(),
            version: "26.06".into(),
            available: Some("26.07".into()),
            source: "winget".into(),
        };
        remember_installed(&file, &seven_zip);
        remember_installed(&file, &seven_zip);
        let installed = load(&file);
        assert_eq!(installed.len(), 1);
        assert_eq!(installed[0].available, None);
    }
}
