//! Installing an app without its desktop shortcut or Start menu entry. Installers decide about these themselves and
//! have no common switch for it, so WinOrchard looks before and after an install and removes the new ones that aren't
//! wanted. Those in the folders all accounts share need administrator rights: the queue collects them and asks once
//! (`elevated::delete_shared_shortcuts`). Microsoft Store apps are always in the Start menu; they have no such file.

use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::{AppHandle, Manager};

use crate::debug;

/// Start menu folders are one or two levels deep; this only guards against a folder that links back to itself.
const MAX_DEPTH: usize = 5;
/// Programs that start with Windows. Not a Start menu entry, so never touched.
const AUTOSTART_FOLDER: &str = "Startup";

/// What a newly installed app may add.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Shortcuts {
    pub desktop: bool,
    pub start_menu: bool,
}

struct Folder {
    root: PathBuf,
    /// The Start menu has folders in it; on the desktop, only what lies on it counts.
    is_start_menu: bool,
}

/// The shortcuts there were before an install, in the folders where new ones aren't wanted.
pub struct Before {
    folders: Vec<Folder>,
    known: HashSet<PathBuf>,
}

impl Before {
    /// `None` when every shortcut is welcome.
    pub fn look(app: &AppHandle, wanted: Shortcuts) -> Option<Self> {
        if wanted.desktop && wanted.start_menu {
            return None;
        }
        Some(Self::look_in(unwanted_folders(app, wanted)))
    }

    fn look_in(folders: Vec<Folder>) -> Self {
        let known = folders.iter().flat_map(shortcuts_in).collect();
        Self { folders, known }
    }

    /// Removes the shortcuts that are new since. Returns those that need administrator rights.
    pub fn remove_new(&self) -> Vec<PathBuf> {
        let mut need_admin = Vec::new();
        for folder in &self.folders {
            for file in shortcuts_in(folder) {
                if self.known.contains(&file) {
                    continue;
                }
                match fs::remove_file(&file) {
                    Ok(()) => {
                        debug::log(&format!("Removed the new shortcut {}", file.display()));
                        remove_empty_folder(&file, &folder.root);
                    }
                    Err(error) if error.kind() == std::io::ErrorKind::PermissionDenied => need_admin.push(file),
                    Err(error) => debug::problem(&format!("Removing the shortcut {}: {error}", file.display())),
                }
            }
        }
        need_admin
    }
}

fn unwanted_folders(app: &AppHandle, wanted: Shortcuts) -> Vec<Folder> {
    let in_variable = |name: &str, rest: &str| std::env::var_os(name).map(|base| PathBuf::from(base).join(rest));
    let mut folders = Vec::new();
    let mut add =
        |root: Option<PathBuf>, is_start_menu| folders.extend(root.map(|root| Folder { root, is_start_menu }));
    if !wanted.desktop {
        // Asked from Windows: OneDrive may have moved it.
        add(app.path().desktop_dir().ok(), false);
        add(in_variable("PUBLIC", "Desktop"), false);
    }
    if !wanted.start_menu {
        add(in_variable("APPDATA", r"Microsoft\Windows\Start Menu"), true);
        add(in_variable("ProgramData", r"Microsoft\Windows\Start Menu"), true);
    }
    folders
}

fn shortcuts_in(folder: &Folder) -> Vec<PathBuf> {
    let mut found = Vec::new();
    collect(
        &folder.root,
        if folder.is_start_menu { MAX_DEPTH } else { 0 },
        &mut found,
    );
    found
}

fn collect(folder: &Path, levels_below: usize, found: &mut Vec<PathBuf>) {
    let Ok(entries) = fs::read_dir(folder) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        // Doesn't follow links, so nothing outside these folders is ever found.
        let Ok(kind) = entry.file_type() else {
            continue;
        };
        if kind.is_file() && is_shortcut(&path) {
            found.push(path);
        } else if kind.is_dir() && levels_below > 0 && !entry.file_name().eq_ignore_ascii_case(AUTOSTART_FOLDER) {
            collect(&path, levels_below - 1, found);
        }
    }
}

fn is_shortcut(path: &Path) -> bool {
    path.extension()
        .is_some_and(|kind| kind.eq_ignore_ascii_case("lnk") || kind.eq_ignore_ascii_case("url"))
}

/// An app's own folder in the Start menu goes with its last shortcut. Windows refuses to remove one with files in it.
fn remove_empty_folder(file: &Path, root: &Path) {
    if let Some(folder) = file.parent()
        && folder != root
        && folder.file_name().is_some_and(|name| name != "Programs")
    {
        let _ = fs::remove_dir(folder);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn touch(path: PathBuf) -> PathBuf {
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(&path, "").unwrap();
        path
    }

    fn look(root: &Path, is_start_menu: bool) -> Before {
        Before::look_in(vec![Folder {
            root: root.into(),
            is_start_menu,
        }])
    }

    #[test]
    fn only_new_shortcuts_leave_the_desktop() {
        let desktop = tempfile::tempdir().unwrap();
        let old = touch(desktop.path().join("Old.lnk"));
        let before = look(desktop.path(), false);
        let new = touch(desktop.path().join("New.LNK"));
        let document = touch(desktop.path().join("Notes.txt"));
        let in_a_folder = touch(desktop.path().join("My folder").join("Mine.lnk"));
        assert!(before.remove_new().is_empty());
        assert!(!new.exists());
        assert!(old.exists() && document.exists() && in_a_folder.exists());
    }

    #[test]
    fn a_new_start_menu_folder_goes_too_but_not_one_still_in_use() {
        let start = tempfile::tempdir().unwrap();
        let programs = start.path().join("Programs");
        let old = touch(programs.join("Suite").join("Old.lnk"));
        let before = look(start.path(), true);
        touch(programs.join("Suite").join("New.lnk"));
        touch(programs.join("App").join("App.lnk"));
        touch(programs.join("App").join("Website.url"));
        assert!(before.remove_new().is_empty());
        assert!(!programs.join("App").exists());
        assert!(!programs.join("Suite").join("New.lnk").exists() && old.exists());
    }

    #[test]
    fn programs_that_start_with_windows_are_left_alone() {
        let start = tempfile::tempdir().unwrap();
        let before = look(start.path(), true);
        let autostart = touch(start.path().join("Programs").join("Startup").join("App.lnk"));
        before.remove_new();
        assert!(autostart.exists());
    }
}
