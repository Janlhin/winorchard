//! Runs a PowerShell script without a console window and returns what it printed.
//! winget is reached through its PowerShell module (see winget/), which returns structured objects.
//! Values a person typed are passed as environment variables, never pasted into the script text.

use std::path::PathBuf;
#[cfg(windows)]
use std::path::{Component, Path};
use std::process::Command;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

/// Windows: start the process without opening a console window.
#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// PowerShell 7 (`pwsh.exe`) when it's installed, Windows PowerShell otherwise.
pub fn executable() -> PathBuf {
    let path = std::env::var_os("PATH").unwrap_or_default();
    std::env::split_paths(&path)
        .map(|dir| dir.join("pwsh.exe"))
        .find(|candidate| candidate.is_file())
        .unwrap_or_else(|| PathBuf::from("powershell.exe"))
}

/// The PowerShell to start with administrator rights: only one in a folder that takes those rights to change. The PATH
/// can name others. PowerShell 7 as `executable` finds it if it qualifies, Windows' own otherwise.
#[cfg(windows)]
pub fn protected_executable() -> PathBuf {
    let programs = machine_folder(r"SOFTWARE\Microsoft\Windows\CurrentVersion", "ProgramFilesDir");
    // The Microsoft Store's PowerShell is a stand-in on the PATH; only PowerShell itself knows where it really is.
    let newest = run("[Diagnostics.Process]::GetCurrentProcess().MainModule.FileName", &[])
        .map(|path| PathBuf::from(path.trim()))
        .ok()
        .filter(|path| programs.is_some_and(|programs| is_inside(path, &programs)));
    newest.unwrap_or_else(|| {
        machine_folder(r"SOFTWARE\Microsoft\Windows NT\CurrentVersion", "SystemRoot")
            .unwrap_or_else(|| PathBuf::from(r"C:\Windows"))
            .join(r"System32\WindowsPowerShell\v1.0\powershell.exe")
    })
}

/// Read from the part of the registry only administrators can change; environment variables are the user's.
#[cfg(windows)]
fn machine_folder(key: &str, value: &str) -> Option<PathBuf> {
    let key = winreg::RegKey::predef(winreg::enums::HKEY_LOCAL_MACHINE)
        .open_subkey(key)
        .ok()?;
    key.get_value::<String, _>(value).ok().map(PathBuf::from)
}

#[cfg(windows)]
fn is_inside(path: &Path, folder: &Path) -> bool {
    let lower = |path: &Path| PathBuf::from(path.to_string_lossy().to_lowercase());
    let goes_up = path.components().any(|part| part == Component::ParentDir);
    !goes_up && path.is_file() && lower(path).starts_with(lower(folder))
}

/// Runs `script` and returns its standard output. A non-zero exit becomes an error carrying PowerShell's message.
pub fn run(script: &str, env: &[(&str, &str)]) -> Result<String, String> {
    let mut command = Command::new(executable());
    command.args(["-NoProfile", "-NonInteractive", "-Command", script]);
    // PowerShell 7 colors its errors even when no terminal shows them.
    command.env("NO_COLOR", "1");
    for (key, value) in env {
        command.env(key, value);
    }
    #[cfg(windows)]
    command.creation_flags(CREATE_NO_WINDOW);

    let output = command
        .output()
        .map_err(|e| format!("Could not start PowerShell: {e}"))?;
    if output.status.success() {
        return Ok(String::from_utf8_lossy(&output.stdout).into_owned());
    }
    let message = String::from_utf8_lossy(&output.stderr).trim().to_string();
    if message.is_empty() {
        return Err(format!("PowerShell exited with {}", output.status));
    }
    Err(message)
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;

    #[test]
    fn administrator_rights_only_go_to_a_powershell_in_a_protected_folder() {
        let chosen = protected_executable();
        assert!(chosen.is_absolute() && chosen.is_file(), "{chosen:?}");
        let windows = machine_folder(r"SOFTWARE\Microsoft\Windows NT\CurrentVersion", "SystemRoot").unwrap();
        let programs = machine_folder(r"SOFTWARE\Microsoft\Windows\CurrentVersion", "ProgramFilesDir").unwrap();
        assert!(
            is_inside(&chosen, &windows) || is_inside(&chosen, &programs),
            "{chosen:?}"
        );
    }

    #[test]
    fn a_program_elsewhere_is_not_inside_a_protected_folder() {
        let folder = tempfile::tempdir().unwrap();
        let (inside, beside) = (folder.path().join("Programs"), folder.path().join("Programs2"));
        for place in [&inside, &beside] {
            std::fs::create_dir(place).unwrap();
            std::fs::write(place.join("pwsh.exe"), "").unwrap();
        }
        assert!(is_inside(&folder.path().join(r"PROGRAMS\pwsh.exe"), &inside));
        assert!(!is_inside(&beside.join("pwsh.exe"), &inside));
        assert!(!is_inside(&inside.join(r"..\Programs2\pwsh.exe"), &inside));
        assert!(!is_inside(&inside.join("missing.exe"), &inside));
    }

    /// The window shows this text. A shell that sets NO_COLOR itself hides the fault.
    #[test]
    fn an_error_is_plain_text() {
        let error = run("$ErrorActionPreference='Stop';Import-Module Does.Not.Exist", &[]).unwrap_err();
        assert!(error.contains("Does.Not.Exist"));
        assert!(!error.contains('\u{1b}'), "{error:?}");
    }
}
