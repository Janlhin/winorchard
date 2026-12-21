//! Runs a PowerShell script without a console window and returns what it printed.
//! winget is reached through its PowerShell module (see winget/), which returns structured objects.
//! Values a person typed are passed as environment variables, never pasted into the script text.

use std::path::PathBuf;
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

/// Runs `script` and returns its standard output. A non-zero exit becomes an error carrying PowerShell's message.
pub fn run(script: &str, env: &[(&str, &str)]) -> Result<String, String> {
    let mut command = Command::new(executable());
    command.args(["-NoProfile", "-NonInteractive", "-Command", script]);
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
