# WinOrchard

Update, install and manage your Windows apps in one place. WinOrchard is a window over
[winget](https://learn.microsoft.com/windows/package-manager/): see every app with an update, update one or all of
them, and find new apps to install, without typing commands. Inspired by Pearcleaner on macOS.

**Status:** early. The Updates list and single-app updates work; batch updates, search, settings and self-update are
being built.

## Build it

Needs Windows 10 or 11 with winget, PowerShell's `Microsoft.WinGet.Client` module, Rust and Node.js.

```
npm install
npm run dev
```

How the code is organized: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). How we work on it: [CLAUDE.md](CLAUDE.md).
