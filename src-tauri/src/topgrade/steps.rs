//! Reading Topgrade's own output: which steps this Topgrade version knows (`--help`), and which ones a dry run found
//! on this PC, with their state. Pure text parsing, so it's tested without running Topgrade.

use std::collections::BTreeSet;

use serde::Serialize;
use specta::Type;

/// Steps WinOrchard never runs: Topgrade updating itself, the user's own commands, Windows Update (WinOrchard doesn't
/// change Windows) and winget (the Updates tab does that, with the user choosing each app).
pub const NEVER_RUN: [&str; 4] = ["self_update", "custom_commands", "system", "winget"];

/// The states the System tab shows. Only `READY` steps can be switched on (see `ui/system/stepLook.ts`).
pub const READY: &str = "Ready";
pub const CHECK_FAILED: &str = "Check failed";
pub const NEEDS_TERMINAL: &str = "Needs a terminal";
const UNAVAILABLE: &str = "Unavailable";

#[derive(Debug, Clone, Serialize, Type)]
pub struct TopgradeStep {
    pub name: String,
    /// Topgrade's id for `--only`; `None` when WinOrchard can't run the step on its own.
    pub id: Option<String>,
    pub status: String,
}

/// The step ids `--help` lists after `--only <STEP>` (`[possible values: a, b, …]`).
pub fn known_ids(help: &str) -> BTreeSet<&str> {
    help.split_once("--only <STEP>")
        .and_then(|(_, rest)| rest.split_once("[possible values:"))
        .and_then(|(_, rest)| rest.split_once(']'))
        .map(|(values, _)| values.split(',').map(str::trim).collect())
        .unwrap_or_default()
}

/// The steps in a dry run's summary that WinOrchard can show: found (OK), failing, or needing a terminal.
pub fn from_summary(report: &str, known: &BTreeSet<&str>) -> Vec<TopgradeStep> {
    let Some((_, summary)) = report.rsplit_once("- Summary") else {
        return Vec::new();
    };
    let mut seen = BTreeSet::new();
    let mut steps = Vec::new();
    for line in summary.lines() {
        let Some(step) = from_summary_line(line, known) else {
            continue;
        };
        let key = step.id.clone().unwrap_or_else(|| step.name.clone());
        if seen.insert(key) {
            steps.push(step);
        }
    }
    steps
}

/// One summary line, like `npm: OK` or `Visual Studio Code extensions: SKIPPED: dumb terminal`.
fn from_summary_line(line: &str, known: &BTreeSet<&str>) -> Option<TopgradeStep> {
    let (name, result) = line.trim().split_once(": ")?;
    let (state, reason) = result.split_once(": ").unwrap_or((result, ""));
    let needs_terminal = state == "SKIPPED" && reason.to_ascii_lowercase().contains("terminal");
    if !matches!(state, "OK" | "FAILED") && !needs_terminal {
        return None;
    }
    let id = if needs_terminal { None } else { step_id(name, known) };
    let status = if needs_terminal {
        NEEDS_TERMINAL
    } else if id.is_none() {
        UNAVAILABLE
    } else if state == "FAILED" {
        CHECK_FAILED
    } else {
        READY
    };
    Some(TopgradeStep {
        name: name.to_owned(),
        id,
        status: status.to_owned(),
    })
}

/// Topgrade's id for a step's display name: a few names differ from their id; the rest are the name in snake case.
fn step_id(name: &str, known: &BTreeSet<&str>) -> Option<String> {
    let id = match name {
        "Update WSL" => "wsl_update".to_owned(),
        "Windows Update" => "system".to_owned(),
        "npm" => "node".to_owned(),
        ".NET" => "dotnet".to_owned(),
        "Gems" => "gem".to_owned(),
        "RubyGems" => "ruby_gems".to_owned(),
        "Git Repositories" => "git_repos".to_owned(),
        "PowerShell Modules Update" => "powershell".to_owned(),
        "Visual Studio Code extensions" => "vscode".to_owned(),
        "go-global-update" | "gup" => "go".to_owned(),
        _ => snake_case(name),
    };
    let runnable = known.contains(id.as_str()) && !NEVER_RUN.contains(&id.as_str());
    runnable.then_some(id)
}

fn snake_case(name: &str) -> String {
    let lower = name.to_ascii_lowercase();
    let words: Vec<&str> = lower
        .split(|c: char| !c.is_ascii_alphanumeric())
        .filter(|word| !word.is_empty())
        .collect();
    words.join("_")
}

#[cfg(test)]
mod tests {
    use super::*;

    const HELP: &str = "--only <STEP>...\n [possible values: node, system, rustup, vscode, github_cli_extensions]";

    #[test]
    fn maps_only_installed_and_supported_steps() {
        let known = known_ids(HELP);
        let steps = from_summary(
            "Other output\n- Summary\nnpm: OK\nWindows Update: OK\nRustup: FAILED\n\
             Visual Studio Code extensions: SKIPPED: dumb terminal\nOther: SKIPPED: missing",
            &known,
        );
        assert_eq!(steps.len(), 4);
        assert_eq!(steps[0].id.as_deref(), Some("node"));
        assert_eq!(steps[0].status, READY);
        assert_eq!(steps[1].id, None, "Windows Update is never run");
        assert_eq!(steps[2].status, CHECK_FAILED);
        assert_eq!(steps[3].status, NEEDS_TERMINAL);
    }

    #[test]
    fn names_without_an_alias_become_snake_case_ids() {
        let known = known_ids(HELP);
        assert_eq!(
            step_id("GitHub CLI Extensions", &known).as_deref(),
            Some("github_cli_extensions")
        );
        assert_eq!(step_id("Something Unknown", &known), None);
    }

    #[test]
    fn a_step_listed_twice_is_shown_once_and_no_summary_means_no_steps() {
        let known = known_ids(HELP);
        assert_eq!(from_summary("- Summary\nnpm: OK\nnpm: OK", &known).len(), 1);
        assert!(from_summary("npm: OK", &known).is_empty());
    }

    #[test]
    fn help_without_a_step_list_knows_no_steps() {
        assert!(known_ids("Usage: topgrade [OPTIONS]").is_empty());
    }
}
