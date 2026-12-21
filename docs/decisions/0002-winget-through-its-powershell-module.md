# 0002: winget through its PowerShell module, not its console output

**Decided:** 2026-12-21.

WinOrchard talks to winget through Microsoft's `Microsoft.WinGet.Client` PowerShell module and converts its objects
to JSON (`src-tauri/src/winget/`), instead of running `winget.exe` and reading its table output.

**Why:** the module returns structured results: ids, versions and error codes don't need to be cut out of a table
whose columns change with the window width and the language of Windows. Values a person typed are passed in
environment variables, so a search can never become part of a script.

**Given up:** each call starts PowerShell, which adds about a second. A long-lived PowerShell process could remove
that later. The module must be installed; PowerShell 7 is preferred when present.
