<div align="center">

<img src="docs/images/logo.svg" alt="" width="112">

# WinOrchard

**Update, install and manage your Windows apps in one place.**

[![CI](https://github.com/nqble/winorchard/actions/workflows/ci.yml/badge.svg)](https://github.com/nqble/winorchard/actions/workflows/ci.yml)
[![Preview release](https://img.shields.io/github/v/release/nqble/winorchard?include_prereleases&label=preview)](https://github.com/nqble/winorchard/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
![Windows 10 and 11](https://img.shields.io/badge/Windows-10%20%7C%2011-0078d4)

Inspired by [Pearcleaner](https://github.com/alienator88/Pearcleaner), the open-source Mac app cleaner, and built for
Windows.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/updates-dark.png">
  <img src="docs/images/updates-light.png" alt="WinOrchard's Updates tab: apps with updates on the left; the selected app's versions, Update button and details on the right" width="860">
</picture>

<sub>Screenshots use example data.</sub>

</div>

---

WinOrchard is a native-feeling window over [winget](https://learn.microsoft.com/windows/package-manager/), the package
manager built into Windows. See every app that has an update, update one or all of them, and find new apps to install,
without typing a single command.

## Features

### Updates

- Every installed app with a newer version, at a glance, with its real icon.
- Pick an app to see the installed and new version, the publisher, the website and release notes.
- **Update all** (or Ctrl/Shift-click a few) updates them one after another with **a single Windows administrator
  prompt**. Runtimes and PowerShell go last, since their installers close other programs.
- Close the window whenever you like: updates carry on, with their progress in the notification area icon.
- If WinOrchard closes halfway through its updates, it offers to carry on where it stopped.
- When something fails, the reason is explained in plain words, not as an error code.
- Skip a version, or hide an app that updates itself.

### Discover

- Search the winget catalog and install apps with one click.
- Apps you already have are marked **Installed**, and offer **Update** when a newer version exists.

### System

- Update the rest of your tools (Scoop, npm, pip, Rust, .NET, WSL and more) through
  [Topgrade](https://github.com/topgrade-rs/topgrade), if it's installed (WinOrchard can install it for you).
- See exactly what each step will run before it runs. Tools that can't run right now stay switched off.

### At home on Windows 11

- Mica backdrop, Windows' own fonts, icons and control shapes, in light and dark.
- Fast and light: the last list appears instantly at startup while winget checks again behind it, and the app uses no
  CPU while idle.
- Stays in the notification area when you close it, and frees its window's memory while idle. Quit from its icon.
- Behaves like an app, not a web page: no browser menus, reload or zoom.
- English and Simplified Chinese.
- Updates itself in one click and opens again with its release notes (released versions).

## Screenshots

| Discover                                                                                                                            | System                                                                                                                      |
| ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| <img src="docs/images/discover-light.png" alt="Discover: search results, with an installed app offering Update to a newer version"> | <img src="docs/images/system-light.png" alt="System: Topgrade tools with switches, one that failed its check switched off"> |

## Install

WinOrchard is in early preview. Download the installer from
[Releases](https://github.com/nqble/winorchard/releases) and run it.

> [!NOTE]
> The preview installer isn't code-signed yet, so Windows SmartScreen may warn you before it runs: choose
> **More info → Run anyway**. Preview builds don't update themselves; download new ones from Releases.

### Requirements

- Windows 10 or 11 (x64) with winget, which Windows includes as **App Installer**.
- PowerShell's winget module. If WinOrchard can't list your apps, install it once:

  ```powershell
  Install-Module Microsoft.WinGet.Client
  ```

## Safety

WinOrchard installs software, sometimes as administrator, so it is careful by design:

- It only runs winget with app ids it showed you; anything you type is passed as data, never as script text.
- The administrator helper accepts only the list of apps it was started with, and only updates them.
- It never changes Windows or firewall settings, and never runs Windows Update through Topgrade.

## Roadmap

- Uninstalling apps and cleaning up what they leave behind, in the spirit of Pearcleaner

## Build it yourself

You need [Rust](https://rustup.rs) and [Node.js](https://nodejs.org).

```powershell
npm install
npm run dev
```

| Command               | What it does                                          |
| --------------------- | ----------------------------------------------------- |
| `npm run dev`         | Runs the app with live reload of the screens.         |
| `npm test`            | Runs the Rust and UI tests.                           |
| `npm run check:types` | Type-checks the window's code.                        |
| `npm run build`       | Builds the installer into `src-tauri/target/release`. |

Turn on **Developer mode** in Settings to get sample data and simulated runs, so you can try every screen without
touching your PC.

### Learn the code

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how the pieces fit together, and where every file lives
- [docs/decisions/](docs/decisions/README.md): choices already made, and why
- [CLAUDE.md](CLAUDE.md): how we write code here (principles, code shape, tests, commits)
- [docs/RELEASING.md](docs/RELEASING.md): how releases are built, and the format of their notes
- [docs/CHANGELOG.md](docs/CHANGELOG.md): what changed in every release

## Built with

[Tauri 2](https://tauri.app) and Rust, [Preact](https://preactjs.com) with TypeScript,
[Tailwind CSS](https://tailwindcss.com), [TanStack Query](https://tanstack.com/query) and
[tauri-specta](https://github.com/specta-rs/tauri-specta).

## License

[MIT](LICENSE)
