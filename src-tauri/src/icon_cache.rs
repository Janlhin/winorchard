//! App icons kept on disk (`icons-cache.json` in the data folder), so finding them again doesn't cost a PowerShell run
//! at every start. `icons.rs` fills and reads it. An icon is looked up again after WinOrchard updated its app, after
//! `MAX_AGE` (the app may have updated itself), and after WinOrchard's own update (it may draw icons differently).

use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::Duration;

use serde::{Deserialize, Serialize};

use crate::{app_info, debug};

const MAX_AGE: Duration = Duration::from_secs(30 * 24 * 60 * 60);

pub fn default_file() -> PathBuf {
    app_info::data_dir().join("icons-cache.json")
}

#[derive(Default, Serialize, Deserialize)]
pub struct IconCache {
    /// The WinOrchard that found the icons.
    app_version: String,
    /// By lower-case winget id.
    icons: BTreeMap<String, SavedIcon>,
}

#[derive(Serialize, Deserialize)]
struct SavedIcon {
    /// Base64.
    png: String,
    /// When it was found, since 1970.
    found: Duration,
}

impl IconCache {
    /// `now` is the time since 1970. Empty when there's no file yet, or it can't be read or used any more.
    pub fn load(file: &Path, now: Duration) -> Self {
        let mut cache: Self = fs::read_to_string(file)
            .ok()
            .and_then(|text| serde_json::from_str(&text).ok())
            .unwrap_or_default();
        if cache.app_version != app_info::VERSION {
            cache.icons.clear();
        }
        // A date in the future comes from a clock that was wrong: its age can't be told.
        cache
            .icons
            .retain(|_, icon| now.checked_sub(icon.found).is_some_and(|age| age < MAX_AGE));
        cache
    }

    pub fn save(&mut self, file: &Path) {
        self.app_version = app_info::VERSION.into();
        let written = fs::create_dir_all(file.parent().unwrap_or(Path::new(".")))
            .and_then(|_| fs::write(file, serde_json::to_string(self).unwrap_or_default()));
        if let Err(error) = written {
            debug::problem(&format!("Saving the icons failed: {error}"));
        }
    }

    pub fn get(&self, id: &str) -> Option<&String> {
        self.icons.get(&id.to_lowercase()).map(|icon| &icon.png)
    }

    pub fn add(&mut self, id: &str, png: String, now: Duration) {
        self.icons.insert(id.to_lowercase(), SavedIcon { png, found: now });
    }

    /// Returns whether there was one.
    pub fn remove(&mut self, id: &str) -> bool {
        self.icons.remove(&id.to_lowercase()).is_some()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const NOW: Duration = Duration::from_secs(1_800_000_000);

    fn saved(folder: &Path) -> PathBuf {
        let file = folder.join("icons-cache.json");
        let mut cache = IconCache::default();
        cache.add("OBSProject.OBSStudio", "AAA".into(), NOW);
        cache.save(&file);
        file
    }

    #[test]
    fn icons_come_back_after_a_restart_until_they_are_old() {
        let folder = tempfile::tempdir().unwrap();
        let file = saved(folder.path());
        let icon_at = |now| IconCache::load(&file, now).get("obsproject.OBSStudio").cloned();
        assert_eq!(icon_at(NOW + MAX_AGE / 2).as_deref(), Some("AAA"));
        assert_eq!(icon_at(NOW + MAX_AGE), None);
        assert_eq!(icon_at(NOW - Duration::from_secs(1)), None);
    }

    #[test]
    fn icons_of_another_winorchard_version_are_not_used() {
        let folder = tempfile::tempdir().unwrap();
        let file = saved(folder.path());
        let other = fs::read_to_string(&file).unwrap().replace(app_info::VERSION, "0.0.1");
        fs::write(&file, other).unwrap();
        assert_eq!(IconCache::load(&file, NOW).get("OBSProject.OBSStudio"), None);
    }

    #[test]
    fn a_missing_or_broken_file_is_an_empty_cache() {
        let folder = tempfile::tempdir().unwrap();
        let file = folder.path().join("icons-cache.json");
        assert!(IconCache::load(&file, NOW).icons.is_empty());
        fs::write(&file, "{ broken").unwrap();
        assert!(IconCache::load(&file, NOW).icons.is_empty());
    }

    #[test]
    fn an_updated_apps_icon_is_forgotten() {
        let mut cache = IconCache::default();
        cache.add("7zip.7zip", "AAA".into(), NOW);
        assert!(cache.remove("7Zip.7Zip"));
        assert!(!cache.remove("7zip.7zip"));
        assert_eq!(cache.get("7zip.7zip"), None);
    }
}
