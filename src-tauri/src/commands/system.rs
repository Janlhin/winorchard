//! Windows-only Topgrade discovery, dry-run previews, and explicitly selected steps.
use std::collections::BTreeSet;
use std::os::windows::process::CommandExt;
use std::path::PathBuf;
use std::process::{Command, Stdio};
use std::sync::Mutex;

use serde::Serialize;
use specta::Type;

static ACTIVE: Mutex<()> = Mutex::new(());
static STEPS: Mutex<BTreeSet<String>> = Mutex::new(BTreeSet::new());
const CREATE_NO_WINDOW: u32 = 0x08000000;

#[derive(Clone, Serialize, Type)]
pub struct TopgradeStep {
    name: String,
    id: Option<String>,
    status: String,
}

#[derive(Serialize, Type)]
pub struct SystemResult {
    success: bool,
    output: String,
}

fn locate() -> Option<PathBuf> {
    let path = std::env::var_os("PATH").unwrap_or_default();
    let paths = std::env::split_paths(&path);
    let installed = std::env::var_os("LOCALAPPDATA").map(|base| PathBuf::from(base).join("Microsoft/WinGet/Links"));
    paths
        .chain(installed)
        .filter(|directory| directory.is_absolute())
        .map(|directory| directory.join("topgrade.exe"))
        .find(|path| path.is_file())
}

fn output(args: &[&str], isolated: bool) -> Result<SystemResult, String> {
    let executable = locate().ok_or("Topgrade was not found on PATH.")?;
    let mut command = Command::new(executable);
    command.args(args);
    if isolated {
        // A private empty config keeps Topgrade from adding configured commands to an explicit selection.
        let folder = crate::app_info::data_dir();
        std::fs::create_dir_all(&folder).map_err(|error| error.to_string())?;
        let path = folder.join("winorchard-topgrade.toml");
        std::fs::write(&path, "# WinOrchard runs only the selected Topgrade steps.\n")
            .map_err(|error| error.to_string())?;
        command.arg("--config").arg(path);
    }
    let result = command
        .env("NO_COLOR", "1")
        .env("TOPGRADE_NO_SELF_UPGRADE", "true")
        .stdin(Stdio::null())
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|error| format!("Could not start Topgrade: {error}"))?;
    let stdout = String::from_utf8_lossy(&result.stdout);
    let stderr = String::from_utf8_lossy(&result.stderr);
    Ok(SystemResult {
        success: result.status.success(),
        output: format!("{stdout}\n{stderr}").trim().to_owned(),
    })
}

fn help_ids(help: &str) -> BTreeSet<&str> {
    help.split_once("--only <STEP>")
        .and_then(|(_, rest)| rest.split_once("[possible values:"))
        .and_then(|(_, rest)| rest.split_once(']'))
        .map(|(values, _)| values.split(',').map(str::trim).collect())
        .unwrap_or_default()
}

fn step_id(name: &str, valid: &BTreeSet<&str>) -> Option<String> {
    let alias = match name {
        "Update WSL" => "wsl_update",
        "Windows Update" => "system",
        "npm" => "node",
        ".NET" => "dotnet",
        "Gems" => "gem",
        "RubyGems" => "ruby_gems",
        "Git Repositories" => "git_repos",
        "PowerShell Modules Update" => "powershell",
        "Visual Studio Code extensions" => "vscode",
        "go-global-update" | "gup" => "go",
        _ => "",
    };
    let normalized = name
        .to_ascii_lowercase()
        .split(|c: char| !c.is_ascii_alphanumeric())
        .filter(|part| !part.is_empty())
        .collect::<Vec<_>>()
        .join("_");
    let id = if alias.is_empty() { &normalized } else { alias };
    (valid.contains(id) && !matches!(id, "self_update" | "custom_commands" | "system" | "winget"))
        .then(|| id.to_owned())
}

fn parse_steps(text: &str, valid: &BTreeSet<&str>) -> Vec<TopgradeStep> {
    let Some((_, summary)) = text.rsplit_once("- Summary") else {
        return Vec::new();
    };
    let mut seen = BTreeSet::new();
    summary
        .lines()
        .filter_map(|line| {
            let (name, status) = line.trim().split_once(": ")?;
            let (state, reason) = status.split_once(": ").unwrap_or((status, ""));
            let terminal = state == "SKIPPED" && reason.to_ascii_lowercase().contains("terminal");
            if !matches!(state, "OK" | "FAILED") && !terminal {
                return None;
            }
            let id = if terminal { None } else { step_id(name, valid) };
            if !seen.insert(id.as_deref().unwrap_or(name).to_owned()) {
                return None;
            }
            let status = if terminal {
                "Needs a terminal"
            } else if id.is_none() {
                "Unavailable"
            } else if state == "FAILED" {
                "Check failed"
            } else {
                "Ready"
            };
            Some(TopgradeStep {
                name: name.to_owned(),
                id,
                status: status.to_owned(),
            })
        })
        .collect()
}

fn discover() -> Result<Vec<TopgradeStep>, String> {
    let _guard = ACTIVE.try_lock().map_err(|_| "Topgrade is already running.")?;
    let help = output(&["--help"], false)?;
    let valid = help_ids(&help.output);
    if valid.is_empty() {
        return Err("Could not read the installed Topgrade version’s step list.".into());
    }
    let report = output(
        &[
            "--dry-run",
            "--show-skipped",
            "--no-ask-retry",
            "--notify-end",
            "never",
            "--disable",
            "self_update",
            "custom_commands",
            "system",
            "winget",
        ],
        true,
    )?;
    if !report.output.contains("- Summary") {
        return Err(if report.output.is_empty() {
            "Topgrade returned no summary.".into()
        } else {
            report.output
        });
    }
    let steps = parse_steps(&report.output, &valid);
    *STEPS.lock().map_err(|_| "Topgrade step list unavailable.")? =
        steps.iter().filter_map(|step| step.id.clone()).collect();
    Ok(steps)
}

fn run_step(id: &str, preview: bool) -> Result<SystemResult, String> {
    let _guard = ACTIVE.try_lock().map_err(|_| "Topgrade is already running.")?;
    if !STEPS
        .lock()
        .map_err(|_| "Topgrade step list unavailable.")?
        .contains(id)
    {
        return Err("Refresh the System tab and select an available step.".into());
    }
    let mut args = vec![
        "--only",
        id,
        "--no-ask-retry",
        "--notify-end",
        "never",
        "--disable",
        "self_update",
    ];
    args.push(if preview { "--dry-run" } else { "--yes" });
    let mut result = output(&args, true)?;
    if preview && result.success {
        let commands: Vec<_> = result
            .output
            .lines()
            .filter_map(|line| line.trim().strip_prefix("Dry running:"))
            .map(str::trim)
            .collect();
        if !commands.is_empty() {
            result.output = commands.join("\n");
        }
    }
    Ok(result)
}

#[tauri::command]
#[specta::specta]
pub fn topgrade_available() -> bool {
    if super::developer::sample_active() {
        return false;
    }
    locate().is_some()
}

#[tauri::command]
#[specta::specta]
pub async fn topgrade_steps() -> Result<Vec<TopgradeStep>, String> {
    if super::developer::sample_active() {
        return Ok(Vec::new());
    }
    tauri::async_runtime::spawn_blocking(discover)
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
#[specta::specta]
pub async fn run_topgrade_step(id: String, preview: bool) -> Result<SystemResult, String> {
    if super::developer::sample_active() {
        return Err("System updates are disabled with sample data.".into());
    }
    tauri::async_runtime::spawn_blocking(move || run_step(&id, preview))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
#[specta::specta]
pub fn open_data_folder(app: tauri::AppHandle) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    let folder = crate::app_info::data_dir();
    std::fs::create_dir_all(&folder).map_err(|error| error.to_string())?;
    app.opener()
        .open_path(folder.to_string_lossy(), None::<&str>)
        .map_err(|error| error.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn maps_only_installed_and_supported_steps() {
        let valid = help_ids("--only <STEP>...\n [possible values: node, system, rustup, vscode]");
        let steps = parse_steps(
            "Other output\n- Summary\nnpm: OK\nWindows Update: OK\nRustup: FAILED\nVisual Studio Code extensions: SKIPPED: dumb terminal\nOther: SKIPPED: missing",
            &valid,
        );
        assert_eq!(steps.len(), 4);
        assert_eq!(steps[0].id.as_deref(), Some("node"));
        assert_eq!(steps[1].id, None);
        assert_eq!(steps[2].status, "Check failed");
        assert_eq!(steps[3].status, "Needs a terminal");
    }
}
