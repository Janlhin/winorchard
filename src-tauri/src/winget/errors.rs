//! Turns winget's status names and error codes into something a person can act on.
//! The code itself is kept at the end of the message, so it can still be searched for.

/// A short explanation, with winget's code after it.
pub fn explain(status: &str, code: Option<&str>, detail: Option<&str>) -> String {
    let code = code.filter(|c| !c.is_empty() && *c != "0x00000000");
    let text = code
        .and_then(explain_code)
        .map(str::to_string)
        .unwrap_or_else(|| explain_status(status, detail));
    match code {
        Some(code) => format!("{text} ({code})"),
        None => text,
    }
}

fn explain_code(code: &str) -> Option<&'static str> {
    let text = match code.to_ascii_uppercase().as_str() {
        "0X8A15005F" => {
            "winget can't update this app silently: it needs an install folder chosen. The app most likely updates itself."
        }
        "0X80072EFD" | "0X80072EE7" | "0X80072EE2" | "0X80072F8F" => {
            "Couldn't connect to the download server. A firewall, VPN or proxy may be blocking Windows' download or install service."
        }
        "0X80190193" => {
            "The download server refused the download (403). It may block your network or VPN; try again later or in the browser."
        }
        "0X80190194" => {
            "The installer is no longer at its download address (404). winget's catalog entry is out of date; try again in a day or two."
        }
        "0X8A150011" => "The downloaded installer didn't match winget's record, so it wasn't run. Try again later.",
        "0X8A150056" | "0X8A15010B" => "The app is running. Close it and try again.",
        "0X80073CF3" | "0X80073D02" => "The app is running or in use. Close it and try again.",
        "0X800704C7" => "The installer was cancelled.",
        "0X80070005" => "Access denied: the installer needs administrator rights.",
        _ => return None,
    };
    Some(text)
}

fn explain_status(status: &str, detail: Option<&str>) -> String {
    let text = match status {
        "DownloadError" => "The installer couldn't be downloaded.",
        "InstallError" => "The installer reported an error.",
        "CatalogError" => "winget couldn't read this app's catalog entry.",
        "NoApplicableInstallers" | "NoApplicableUpgrade" => "winget has no installer for this PC's setup.",
        "BlockedByPolicy" => "Blocked by a Windows policy on this PC.",
        _ => {
            let detail = detail.map(str::trim).unwrap_or_default();
            return if detail.is_empty() {
                format!("winget reported: {status}")
            } else {
                detail.to_string()
            };
        }
    };
    text.to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_known_code_wins_over_the_status_and_is_kept_in_brackets() {
        let message = explain("DownloadError", Some("0x80072EFD"), None);
        assert!(message.starts_with("Couldn't connect"));
        assert!(message.ends_with("(0x80072EFD)"));
    }

    #[test]
    fn an_unknown_code_falls_back_to_the_status() {
        assert_eq!(
            explain("InstallError", Some("0x12345678"), None),
            "The installer reported an error. (0x12345678)"
        );
    }

    #[test]
    fn a_zero_code_is_not_shown() {
        assert_eq!(
            explain("CatalogError", Some("0x00000000"), None),
            "winget couldn't read this app's catalog entry."
        );
    }

    #[test]
    fn an_unknown_status_uses_wingets_own_detail() {
        assert_eq!(explain("Weird", None, Some(" Something broke ")), "Something broke");
        assert_eq!(explain("Weird", None, None), "winget reported: Weird");
    }
}
