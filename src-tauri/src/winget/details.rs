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

#[derive(Debug, Clone, Default, PartialEq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Details {
    pub publisher: Option<String>,
    pub website: Option<String>,
    pub release_notes: Option<String>,
    pub description: Option<String>,
}

/// `None` when winget has no entry for the app or can't be run.
pub fn show(id: &str, source: &str) -> Option<Details> {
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

    let result = debug::timed(
        &format!("winget show {id}"),
        || command.output().map_err(|e| e.to_string()),
        |output| {
            if output.status.success() {
                "ok".into()
            } else {
                format!("exit {}", output.status)
            }
        },
    );
    let output = result.ok().filter(|o| o.status.success())?;
    Some(parse(&String::from_utf8_lossy(&output.stdout)))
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
    let web_address = |key: &str| get(key).filter(|v| v.starts_with("https://") || v.starts_with("http://"));
    Details {
        publisher: get("Publisher"),
        website: web_address("Homepage").or_else(|| web_address("Publisher Url")),
        release_notes: web_address("Release Notes Url"),
        description: get("Description"),
    }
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
    fn missing_fields_stay_empty() {
        assert_eq!(parse("Found Something [X.Y]\n"), Details::default());
    }
}
