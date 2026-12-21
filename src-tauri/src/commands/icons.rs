//! Windows-only icons from the registered DisplayIcon executable for an installed app.
use std::collections::BTreeMap;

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

#[tauri::command]
#[specta::specta]
pub async fn installed_icons(names: BTreeMap<String, String>) -> Result<BTreeMap<String, String>, String> {
    if super::developer::sample_active() {
        return Ok(BTreeMap::new());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let names = serde_json::to_string(&names).map_err(|error| error.to_string())?;
        let json = crate::powershell::run(ICON_SCRIPT, &[("WINORCHARD_ICON_NAMES", &names)])?;
        let icons: BTreeMap<String, String> = serde_json::from_str(&json).map_err(|error| error.to_string())?;
        crate::debug::log(&format!("App icons: {} resolved", icons.len()));
        Ok(icons
            .into_iter()
            .map(|(name, icon)| (name.to_lowercase(), icon))
            .collect())
    })
    .await
    .map_err(|error| error.to_string())?
}
