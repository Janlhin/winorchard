//! App icons for the lists. Windows-only: for each app, the icon of the program its uninstall entry names
//! (DisplayIcon), or failing that an icon already saved in the `IconCache` folder of the data folder (the WinUI
//! version of WinOrchard saves the icons it downloads there; this version only reads them). Returned as small PNGs
//! (base64), keyed by lower-case winget id. The command is in `commands/icons.rs`.

use std::collections::BTreeMap;

use crate::{debug, powershell};

const ICON_SCRIPT: &str = r#"
Add-Type -AssemblyName System.Drawing
$wanted = ConvertFrom-Json -InputObject $env:WINORCHARD_ICON_NAMES
$result = @{}
$local = @{}
function Normalize-Name([string]$name) {
    $name.Trim() -replace '(?i)\s*\((?:x64|x86|arm64)(?: edition)?\)$', '' -replace '\s+v?\d+(?:\.\d+)+$', ''
}
$paths = @(
    'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*',
    'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*',
    'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*'
)
foreach ($entry in Get-ItemProperty -Path $paths -ErrorAction SilentlyContinue) {
    $name = Normalize-Name $entry.DisplayName
    if (!$name -or !$entry.DisplayIcon -or $local.ContainsKey($name)) { continue }
    $path = [Environment]::ExpandEnvironmentVariables(($entry.DisplayIcon -replace ',\s*-?\d+$', '').Trim('"'))
    if ($path -notmatch '^[a-zA-Z]:\\.*\.exe$' -or ![IO.File]::Exists($path)) { continue }
    if ([IO.Path]::GetFileName($path) -match '^unins') { continue }
    $local[$name] = $path
}
foreach ($entry in $wanted.PSObject.Properties) {
    $id = $entry.Name
    $name = Normalize-Name $entry.Value
    $image = $null
    $icon = $null
    $bitmap = $null
    $stream = $null
    try {
        if ($local.ContainsKey($name)) {
            try {
                $icon = [Drawing.Icon]::ExtractAssociatedIcon($local[$name])
                if ($icon) { $image = $icon.ToBitmap() }
            } catch {}
        }
        if (!$image -and $id -match '^[a-zA-Z0-9][a-zA-Z0-9._+-]{0,199}$') {
            $cached = Join-Path $env:LOCALAPPDATA "WinOrchard\IconCache\$id.img"
            if ([IO.File]::Exists($cached) -and (Get-Item -LiteralPath $cached).Length -le 1MB) {
                try { $image = [Drawing.Image]::FromFile($cached) }
                catch {
                    $icon = [Drawing.Icon]::new($cached, 64, 64)
                    $image = $icon.ToBitmap()
                }
            }
        }
        if (!$image) { continue }
        $bitmap = [Drawing.Bitmap]::new($image, 64, 64)
        $stream = [IO.MemoryStream]::new()
        $bitmap.Save($stream, [Drawing.Imaging.ImageFormat]::Png)
        $result[$id] = [Convert]::ToBase64String($stream.ToArray())
    } catch { continue }
    finally {
        if ($stream) { $stream.Dispose() }
        if ($bitmap) { $bitmap.Dispose() }
        if ($image) { $image.Dispose() }
        if ($icon) { $icon.Dispose() }
    }
}
ConvertTo-Json -InputObject $result -Compress
"#;

/// `names` maps winget id to app name (the name finds the uninstall entry). Apps without an icon are left out.
pub fn find(names: &BTreeMap<String, String>) -> Result<BTreeMap<String, String>, String> {
    let names = serde_json::to_string(names).map_err(|error| error.to_string())?;
    let json = powershell::run(ICON_SCRIPT, &[("WINORCHARD_ICON_NAMES", &names)])?;
    let icons = by_lowercase_id(&json)?;
    debug::log(&format!("App icons: {} resolved", icons.len()));
    Ok(icons)
}

/// winget ids are case-insensitive; the window looks icons up by the lower-case id.
fn by_lowercase_id(json: &str) -> Result<BTreeMap<String, String>, String> {
    let icons: BTreeMap<String, String> = serde_json::from_str(json).map_err(|error| error.to_string())?;
    Ok(icons.into_iter().map(|(id, icon)| (id.to_lowercase(), icon)).collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn icons_are_keyed_by_lowercase_id() {
        let icons = by_lowercase_id(r#"{"7zip.7zip":"AAA","OBSProject.OBSStudio":"BBB"}"#).unwrap();
        assert_eq!(icons.get("obsproject.obsstudio").map(String::as_str), Some("BBB"));
    }

    #[test]
    fn the_script_reads_app_names_only_from_its_environment() {
        assert!(ICON_SCRIPT.contains("$env:WINORCHARD_ICON_NAMES"));
    }
}
