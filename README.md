# WinOrchard

> Inspired by [Pearcleaner](https://github.com/alienator88/Pearcleaner), the open-source Mac app cleaner, and built
> for Windows.

Update, install and manage your Windows apps in one place. WinOrchard is a clickable window over
[winget](https://learn.microsoft.com/windows/package-manager/), the package manager built into Windows: see every app
that has an update, update them, and find new apps to install, without typing a single command.

## What it does

- **Updates:** every installed app with a newer version, at a glance. Pick one to see what changes: the installed
  and new version, the publisher, the website and release notes.
- **One-click updates**, with the result explained in plain words when something goes wrong, not as an error code.
- **Looks at home on Windows 11:** Mica backdrop, Windows' own fonts, icons and control shapes.

### On the way

WinOrchard is early and being built in the open. Coming next:

- Update several apps, or all of them, with a single Windows administrator prompt
- Discover: search the winget catalog and install apps
- Settings: theme, skipped versions, apps that update themselves
- System: update other tools (Scoop, npm, pip, Rust, WSL…) through [Topgrade](https://github.com/topgrade-rs/topgrade)
  when it's installed
- WinOrchard updating itself from GitHub Releases
- Later: uninstalling apps and cleaning up what they leave behind, in the spirit of Pearcleaner

## Requirements

- Windows 10 or 11 with winget (built in as "App Installer")
- PowerShell's `Microsoft.WinGet.Client` module: `Install-Module Microsoft.WinGet.Client`

## Build it yourself

You need [Rust](https://rustup.rs) and [Node.js](https://nodejs.org).

```
npm install
npm run dev
```

`npm test` runs the tests. How the code is organized: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). How we work on
it: [CLAUDE.md](CLAUDE.md). Choices already made, and why: [docs/decisions/](docs/decisions/README.md).

## Built with

[Tauri 2](https://tauri.app), Rust, [Preact](https://preactjs.com), TypeScript, [Tailwind CSS](https://tailwindcss.com),
[TanStack Query](https://tanstack.com/query) and [tauri-specta](https://github.com/specta-rs/tauri-specta).

## License

[MIT](LICENSE)
