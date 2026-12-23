//! About one app, from its winget catalog entry: publisher, website, release notes and description.
//! The PowerShell module has no equivalent of `winget show`, so this one call reads winget's own text output.

use std::process::Command;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

use serde::Serialize;
use specta::Type;

use crate::debug;

/// Windows: start the process without opening a console window.
#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// winget's exit code when the catalog has no such app.
const NO_PACKAGES_FOUND: i32 = 0x8A15_0014_u32 as i32;

#[derive(Debug, Clone, Default, PartialEq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Details {
    pub publisher: Option<String>,
    pub website: Option<String>,
    pub release_notes: Option<String>,
    pub description: Option<String>,
}

/// `None` when winget has no entry for the app.
pub fn show(id: &str, source: &str) -> Result<Option<Details>, String> {
    let mut command = Command::new("winget");
    command.args([
        "show",
        "--id",
        id,
        "--exact",
        "--disable-interactivity",
        "--accept-source-agreements",
    ]);
    if !source.is_empty() {
        command.args(["--source", source]);
    }
    #[cfg(windows)]
    command.creation_flags(CREATE_NO_WINDOW);

    debug::timed(
        &format!("winget show {id}"),
        || {
            let output = command.output().map_err(|e| e.to_string())?;
            read(output.status.code(), &String::from_utf8_lossy(&output.stdout))
        },
        |details| if details.is_some() { "ok" } else { "no entry" }.into(),
    )
}

/// `None` when winget has no entry for the app; an error when it had a problem of its own.
fn read(code: Option<i32>, output: &str) -> Result<Option<Details>, String> {
    match code {
        Some(0) => Ok(Some(parse(output))),
        Some(NO_PACKAGES_FOUND) => Ok(None),
        Some(code) => Err(format!("winget had a problem. (0x{code:08X})")),
        None => Err("winget was closed.".into()),
    }
}

/// Reads the top-level `Key: value` lines; the description may continue on indented lines below it,
/// with blank lines between its paragraphs.
fn parse(output: &str) -> Details {
    let mut values: Vec<(String, String)> = Vec::new();
    let mut in_description = false;
    for line in output.lines() {
        if line.trim().is_empty() {
            continue;
        }
        let indented = line.starts_with(char::is_whitespace);
        if indented && in_description {
            let description = &mut values.last_mut().expect("description was pushed").1;
            description.push(' ');
            description.push_str(line.trim());
            continue;
        }
        in_description = false;
        if indented {
            continue;
        }
        let Some((key, value)) = line.split_once(':') else {
            continue;
        };
        in_description = key.trim() == "Description";
        values.push((key.trim().to_string(), value.trim().to_string()));
    }

    let get = |key: &str| {
        values
            .iter()
            .find(|(k, _)| k.eq_ignore_ascii_case(key))
            .map(|(_, v)| v.trim().to_string())
            .filter(|v| !v.is_empty())
    };
    let web_address = |key: &str| get(key).filter(|address| is_web_address(address));
    Details {
        publisher: get("Publisher"),
        website: web_address("Homepage").or_else(|| web_address("Publisher Url")),
        release_notes: web_address("Release Notes Url"),
        description: get("Description"),
    }
}

/// The window shows an address's host and opens it, so it has to be a whole one.
fn is_web_address(text: &str) -> bool {
    tauri::Url::parse(text).is_ok_and(|url| matches!(url.scheme(), "https" | "http"))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// What `winget show` prints, cut down. Built with concat! so the indented lines keep their spaces.
    const OBS: &str = concat!(
        "Found OBS Studio [OBSProject.OBSStudio]\r\n",
        "Version: 33.0.3\r\n",
        "Publisher: OBS Project\r\n",
        "Publisher Url: https://obsproject.com\r\n",
        "Description: Free and open source software for video recording\r\n",
        "  and live streaming.\r\n",
        "Homepage: https://obsproject.com\r\n",
        "Release Notes Url: https://github.com/obsproject/obs-studio/releases\r\n",
        "Tags:\r\n",
        "  streaming\r\n",
    );

    #[test]
    fn reads_publisher_links_and_a_description_over_several_lines() {
        let details = parse(OBS);
        assert_eq!(details.publisher.as_deref(), Some("OBS Project"));
        assert_eq!(details.website.as_deref(), Some("https://obsproject.com"));
        assert_eq!(
            details.release_notes.as_deref(),
            Some("https://github.com/obsproject/obs-studio/releases")
        );
        assert_eq!(
            details.description.as_deref(),
            Some("Free and open source software for video recording and live streaming.")
        );
    }

    #[test]
    fn a_blank_line_does_not_end_the_description() {
        let details =
            parse("Description:\r\n  First paragraph.\r\n\r\n  Second paragraph.\r\nHomepage: https://example.com\r\n");
        assert_eq!(
            details.description.as_deref(),
            Some("First paragraph. Second paragraph.")
        );
        assert_eq!(details.website.as_deref(), Some("https://example.com"));
    }

    #[test]
    fn falls_back_to_the_publisher_url_and_ignores_values_that_are_not_web_addresses() {
        let details = parse("Publisher Url: https://example.com\nHomepage: not a link\nRelease Notes Url: file://x\n");
        assert_eq!(details.website.as_deref(), Some("https://example.com"));
        assert_eq!(details.release_notes, None);
    }

    #[test]
    fn a_problem_of_wingets_own_is_not_a_missing_entry() {
        assert!(read(Some(0), OBS).unwrap().is_some());
        // "No packages found", then "Internal Error": see `winget error`.
        assert_eq!(read(Some(0x8A15_0014_u32 as i32), ""), Ok(None));
        assert!(read(Some(0x8A15_0001_u32 as i32), "").is_err());
    }

    #[test]
    fn an_address_no_browser_could_open_is_left_out() {
        let details = parse("Homepage: https://\nRelease Notes Url: HTTPS://example.com/new\n");
        assert_eq!(details.website, None);
        assert_eq!(details.release_notes.as_deref(), Some("HTTPS://example.com/new"));
    }

    #[test]
    fn missing_fields_stay_empty() {
        assert_eq!(parse("Found Something [X.Y]\n"), Details::default());
    }
}
