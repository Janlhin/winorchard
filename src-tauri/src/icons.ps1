# Finds app icons for icons.rs, which passes the wanted apps (winget id to name) in WINORCHARD_ICON_NAMES and reads
# the answer: JSON of id to PNG (base64). Icons are read the way File Explorer does, so they are sharp at $size.
$size = 128
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;

[StructLayout(LayoutKind.Sequential)]
public struct IconSize { public int Width; public int Height; }

[ComImport, Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IShellItemImageFactory {
    [PreserveSig] int GetImage(IconSize size, int flags, out IntPtr bitmap);
}

public static class ShellIcon {
    const int IconOnly = 0x4;

    [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
    static extern int SHCreateItemFromParsingName(string path, IntPtr context, ref Guid id,
        [MarshalAs(UnmanagedType.Interface)] out IShellItemImageFactory item);
    [DllImport("gdi32.dll")] static extern int GetObject(IntPtr handle, int size, byte[] info);
    [DllImport("gdi32.dll")] static extern int GetBitmapBits(IntPtr handle, int count, byte[] bits);
    [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr handle);

    // The icon's pixels (blue, green, red, alpha), or null when Windows has none of exactly this size.
    public static byte[] Read(string path, int size) {
        Guid id = typeof(IShellItemImageFactory).GUID;
        IShellItemImageFactory item;
        IntPtr bitmap;
        if (SHCreateItemFromParsingName(path, IntPtr.Zero, ref id, out item) != 0) return null;
        if (item.GetImage(new IconSize { Width = size, Height = size }, IconOnly, out bitmap) != 0) return null;
        try {
            byte[] info = new byte[32]; // a BITMAP: width at 4, height at 8, bits per pixel at 18
            GetObject(bitmap, info.Length, info);
            bool expected = BitConverter.ToInt32(info, 4) == size && BitConverter.ToInt32(info, 8) == size
                && BitConverter.ToInt16(info, 18) == 32;
            if (!expected) return null;
            byte[] pixels = new byte[size * size * 4];
            GetBitmapBits(bitmap, pixels.Length, pixels);
            return pixels;
        } finally { DeleteObject(bitmap); }
    }

    // Left, top, right and bottom of what is drawn, then its darkest and lightest pixel (0 to 255).
    public static int[] Measure(byte[] pixels, int size) {
        int[] found = { size, size, -1, -1, 255, 0 };
        for (int i = 0; i < size * size; i++) {
            if (pixels[i * 4 + 3] < 128) continue;
            int x = i % size, y = i / size;
            int light = Math.Max(pixels[i * 4], Math.Max(pixels[i * 4 + 1], pixels[i * 4 + 2]));
            found[0] = Math.Min(found[0], x); found[1] = Math.Min(found[1], y);
            found[2] = Math.Max(found[2], x); found[3] = Math.Max(found[3], y);
            found[4] = Math.Min(found[4], light); found[5] = Math.Max(found[5], light);
        }
        return found;
    }
}
'@

# "Blender 5.1" and "Zoom Workplace (64-bit)" are listed by winget as "Blender" and "Zoom Workplace".
function Normalize-Name([string]$name) {
    $name.Trim() -replace '(?i)\s*\((?:x64|x86|arm64|64-?bit|32-?bit)(?: edition)?\)$', '' -replace '\s+v?\d+(?:\.\d+)+$', ''
}

# The programs Windows' uninstall entries name as the app's icon. Read through .NET: Get-ItemProperty takes a second.
function Get-UninstallIcons {
    $found = @{}
    $uninstall = 'Software\Microsoft\Windows\CurrentVersion\Uninstall'
    foreach ($place in @(@('LocalMachine', 'Registry64'), @('LocalMachine', 'Registry32'), @('CurrentUser', 'Registry64'))) {
        $root = [Microsoft.Win32.RegistryKey]::OpenBaseKey($place[0], $place[1]).OpenSubKey($uninstall)
        if (!$root) { continue }
        foreach ($key in $root.GetSubKeyNames()) {
            $entry = $root.OpenSubKey($key)
            $name = Normalize-Name $entry.GetValue('DisplayName')
            $path = Get-IconFile $entry.GetValue('DisplayIcon')
            if ($name -and $path -and !$found.ContainsKey($name)) { $found[$name] = $path }
        }
    }
    $found
}

# The file in a DisplayIcon value such as "C:\App\app.exe",0. Nothing for an uninstaller, which has a generic icon.
function Get-IconFile([string]$displayIcon) {
    $path = [Environment]::ExpandEnvironmentVariables(($displayIcon -replace ',\s*-?\d+$', '').Trim('"'))
    if ($path -notmatch '^[a-zA-Z]:\\.*\.(exe|ico)$' -or $path -match '\\unins[^\\]*$') { return }
    if ([IO.File]::Exists($path)) { $path }
}

# Everything in the Start menu. Links to web pages are left out: their icon is the browser's.
function Get-StartMenuIcons {
    $found = @{}
    $folder = (New-Object -ComObject Shell.Application).NameSpace('shell:AppsFolder')
    foreach ($item in $folder.Items()) {
        $path = $item.Path
        if ($path -match '^[a-z][a-z0-9+.-]+://|\.(html?|url|txt|chm|pdf)$') { continue }
        $name = Normalize-Name $item.Name
        if ($name -and !$found.ContainsKey($name)) { $found[$name] = "shell:AppsFolder\$path" }
    }
    $found
}

function ConvertTo-Bitmap([byte[]]$pixels) {
    $format = [Drawing.Imaging.PixelFormat]::Format32bppPArgb
    $bitmap = [Drawing.Bitmap]::new($size, $size, $format)
    $data = $bitmap.LockBits([Drawing.Rectangle]::new(0, 0, $size, $size), 'WriteOnly', $format)
    [Runtime.InteropServices.Marshal]::Copy($pixels, 0, $data.Scan0, $pixels.Length)
    $bitmap.UnlockBits($data)
    $bitmap
}

# A light or dark rounded square, for a logo that has only the other tone and would vanish on one of the themes.
function Add-Tile($graphics, [Drawing.Color]$color) {
    $corner = 40
    $far = $size - $corner - 1
    $shape = [Drawing.Drawing2D.GraphicsPath]::new()
    $shape.AddArc(0, 0, $corner, $corner, 180, 90)
    $shape.AddArc($far, 0, $corner, $corner, 270, 90)
    $shape.AddArc($far, $far, $corner, $corner, 0, 90)
    $shape.AddArc(0, $far, $corner, $corner, 90, 90)
    $shape.CloseFigure()
    $graphics.FillPath([Drawing.SolidBrush]::new($color), $shape)
}

# Returns a finished $size square: the icon as it is, or enlarged when Windows centered a small one in empty space,
# or on a tile when it is all black or all white.
function Read-Icon([string]$path) {
    $pixels = [ShellIcon]::Read($path, $size)
    if (!$pixels) { return }
    $left, $top, $right, $bottom, $darkest, $lightest = [ShellIcon]::Measure($pixels, $size)
    if ($right -lt 0) { return }
    $icon = ConvertTo-Bitmap $pixels
    $drawn = [Math]::Max($right - $left, $bottom - $top) + 1
    $isSmall = $drawn -le $size * 0.6
    $isBlack = $lightest -lt 64
    $isWhite = $darkest -gt 224
    if (!$isSmall -and !$isBlack -and !$isWhite) { return $icon }

    $result = [Drawing.Bitmap]::new($size, $size)
    $graphics = [Drawing.Graphics]::FromImage($result)
    $graphics.InterpolationMode = 'HighQualityBicubic'
    $graphics.SmoothingMode = 'AntiAlias'
    $target = $size
    if ($isBlack) { Add-Tile $graphics ([Drawing.Color]::FromArgb(243, 243, 243)) }
    if ($isWhite) { Add-Tile $graphics ([Drawing.Color]::FromArgb(44, 44, 44)) }
    if ($isBlack -or $isWhite) { $target = $size * 0.7 }
    $from = [Drawing.RectangleF]::new(($left + $right + 1 - $drawn) / 2, ($top + $bottom + 1 - $drawn) / 2, $drawn, $drawn)
    $margin = ($size - $target) / 2
    $graphics.DrawImage($icon, [Drawing.RectangleF]::new($margin, $margin, $target, $target), $from, 'Pixel')
    $graphics.Dispose()
    $icon.Dispose()
    $result
}

# An icon the WinUI version of WinOrchard downloaded once.
function Read-SavedIcon([string]$id) {
    if ($id -notmatch '^[a-zA-Z0-9][a-zA-Z0-9._+-]{0,199}$') { return }
    $path = Join-Path $env:LOCALAPPDATA "WinOrchard\IconCache\$id.img"
    if (![IO.File]::Exists($path) -or (Get-Item -LiteralPath $path).Length -gt 1MB) { return }
    try { $image = [Drawing.Image]::FromFile($path) }
    catch { $image = [Drawing.Icon]::new($path, $size, $size).ToBitmap() }
    [Drawing.Bitmap]::new($image, $size, $size)
}

$wanted = ConvertFrom-Json -InputObject $env:WINORCHARD_ICON_NAMES
$uninstall = Get-UninstallIcons
$startMenu = $null
$result = @{}
foreach ($entry in $wanted.PSObject.Properties) {
    $name = Normalize-Name $entry.Value
    try {
        $icon = $null
        if ($uninstall.ContainsKey($name)) { $icon = Read-Icon $uninstall[$name] }
        if (!$icon) {
            # Listing the Start menu takes a moment, so only when an app needs it.
            if ($null -eq $startMenu) { $startMenu = Get-StartMenuIcons }
            if ($startMenu.ContainsKey($name)) { $icon = Read-Icon $startMenu[$name] }
        }
        if (!$icon) { $icon = Read-SavedIcon $entry.Name }
        if (!$icon) { continue }
        $stream = [IO.MemoryStream]::new()
        $icon.Save($stream, [Drawing.Imaging.ImageFormat]::Png)
        $result[$entry.Name] = [Convert]::ToBase64String($stream.ToArray())
        $icon.Dispose()
    } catch { continue }
}
ConvertTo-Json -InputObject $result -Compress
