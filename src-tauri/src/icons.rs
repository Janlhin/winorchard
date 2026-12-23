//! App icons for the lists. Windows-only: for each app, the icon of the program its uninstall entry names, or of its
//! Start menu entry, or failing both an icon already saved in the `IconCache` folder of the data folder (the WinUI
//! version of WinOrchard saved the icons it downloaded there; this version only reads them). `icons.ps1` does the
//! finding. Returned as PNGs (base64), keyed by lower-case winget id. The command is in `commands/icons.rs`.

use std::collections::BTreeMap;
use std::sync::Mutex;

use crate::{debug, powershell};

const ICON_SCRIPT: &str = include_str!("icons.ps1");

type Icons = BTreeMap<String, String>;

/// Icons found since WinOrchard started, so a window that opens again shows them at once.
static FOUND: Mutex<Icons> = Mutex::new(Icons::new());

/// `names` maps winget id to app name (the name finds the app in Windows). Apps without an icon are left out.
pub fn find(names: &BTreeMap<String, String>) -> Result<Icons, String> {
    let known = FOUND.lock().unwrap_or_else(|error| error.into_inner()).clone();
    let missing = without_icon(names, &known);
    if missing.is_empty() {
        return Ok(only(names, &known));
    }

    let missing = serde_json::to_string(&missing).map_err(|error| error.to_string())?;
    let json = debug::timed(
        "App icons",
        || powershell::run(ICON_SCRIPT, &[("WINORCHARD_ICON_NAMES", &missing)]),
        |_| "read".into(),
    )?;
    let new = by_lowercase_id(&json)?;
    debug::log(&format!("App icons: {} resolved", new.len()));

    let mut found = FOUND.lock().unwrap_or_else(|error| error.into_inner());
    found.extend(new);
    Ok(only(names, &found))
}

fn without_icon(names: &BTreeMap<String, String>, known: &Icons) -> BTreeMap<String, String> {
    let is_missing = |id: &String| !known.contains_key(&id.to_lowercase());
    names
        .iter()
        .filter(|(id, _)| is_missing(id))
        .map(|(id, name)| (id.clone(), name.clone()))
        .collect()
}

/// The icons of the apps in `names`.
fn only(names: &BTreeMap<String, String>, icons: &Icons) -> Icons {
    names
        .keys()
        .map(|id| id.to_lowercase())
        .filter_map(|id| icons.get(&id).map(|icon| (id, icon.clone())))
        .collect()
}

/// winget ids are case-insensitive; the window looks icons up by the lower-case id.
fn by_lowercase_id(json: &str) -> Result<Icons, String> {
    let icons: Icons = serde_json::from_str(json).map_err(|error| error.to_string())?;
    Ok(icons.into_iter().map(|(id, icon)| (id.to_lowercase(), icon)).collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn names(ids: &[&str]) -> BTreeMap<String, String> {
        ids.iter().map(|id| (id.to_string(), "Name".to_string())).collect()
    }

    #[test]
    fn icons_are_keyed_by_lowercase_id() {
        let icons = by_lowercase_id(r#"{"7zip.7zip":"AAA","OBSProject.OBSStudio":"BBB"}"#).unwrap();
        assert_eq!(icons.get("obsproject.obsstudio").map(String::as_str), Some("BBB"));
    }

    #[test]
    fn the_script_reads_app_names_only_from_its_environment() {
        assert!(ICON_SCRIPT.contains("$env:WINORCHARD_ICON_NAMES"));
    }

    #[test]
    fn only_apps_without_a_known_icon_are_looked_up() {
        let known = by_lowercase_id(r#"{"7zip.7zip":"AAA","Other.App":"BBB"}"#).unwrap();
        let wanted = names(&["7zip.7zip", "Zoom.Zoom"]);
        assert_eq!(without_icon(&wanted, &known), names(&["Zoom.Zoom"]));
        assert_eq!(only(&wanted, &known).len(), 1);
    }

    /// Runs the real script. Windows PowerShell has no uninstall entry, and the same name in every language.
    #[cfg(windows)]
    #[test]
    fn an_app_known_only_to_the_start_menu_gets_a_png() {
        let wanted = r#"{"Test.Shell":"Windows PowerShell","Test.Nothing":"No app has this name"}"#;
        let json = powershell::run(ICON_SCRIPT, &[("WINORCHARD_ICON_NAMES", wanted)]).unwrap();
        let icons = by_lowercase_id(&json).unwrap();
        const PNG_START: &str = "iVBOR";
        assert!(icons["test.shell"].starts_with(PNG_START));
        assert!(!icons.contains_key("test.nothing"));
    }
}
