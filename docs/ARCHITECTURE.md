# Architecture

How WinOrchard fits together, and where every file lives. Keep this map true: a change that adds, moves or removes a
file updates it in the same commit.

## The two halves

```
 window (ui/, Preact + TypeScript)            Rust process (src-tauri/)
 ┌───────────────────────────────┐   Tauri   ┌─────────────────────────────┐
 │ screens → api/queries.ts      │ commands  │ commands/ → winget/          │
 │   (TanStack Query)            │ ────────► │   → powershell.rs            │
 │ api/client.ts → bindings.ts   │ ◄──────── │       → pwsh + Microsoft.    │
 └───────────────────────────────┘  results  │         WinGet.Client        │
                                             └─────────────────────────────┘
```

The window never touches the system. It asks the Rust side through commands, whose TypeScript types tauri-specta
generates into `ui/bindings.ts` each time a development build starts.

## Rust: `src-tauri/src/`

| File                    | What it does                                                                                       |
| ----------------------- | -------------------------------------------------------------------------------------------------- |
| `main.rs`               | Entry point: registers commands, writes `ui/bindings.ts` in development builds, starts the window. |
| `app_info.rs`           | The app's name, version and data folder (`%LOCALAPPDATA%\WinOrchard`).                             |
| `debug.rs`              | The log (`<data folder>\logs\app.log`): what ran, how long it took, how it ended.                  |
| `powershell.rs`         | Runs a PowerShell script with no console window; user input goes in environment variables.         |
| `commands/mod.rs`       | The list of commands the window may call.                                                          |
| `commands/packages.rs`  | Updates, search, update and install, each on a worker thread.                                      |
| `winget/mod.rs`         | The winget scripts and their parsing: `list_updates`, `search`, `run_action`.                      |
| `winget/rank.rs`        | Orders search results so the app a person meant comes first.                                       |
| `winget/errors.rs`      | winget's status names and error codes in plain words.                                              |
| `winget/cache.rs`       | The last list of updates, shown at once at startup while winget checks again.                      |
| `batch/mod.rs`          | Runs a batch on its own thread and reports each step to the window as a `BatchEvent`.              |
| `batch/order.rs`        | Runtimes and PowerShell go last, because their installers close other programs.                    |
| `batch/pending.rs`      | The apps a cut-off batch didn't get to, so the window can offer to carry on.                       |
| `elevated.rs`           | One administrator prompt per batch: a helper that only updates the ids it was started with.        |
| `per_user.rs`           | Apps installed for this account only, which skip the administrator helper.                         |
| `commands/icons.rs`     | Extracts local executable icons for installed apps from Windows uninstall registrations.           |
| `commands/developer.rs` | Debug-only sample data, diagnostics, log and cache controls.                                       |
| `commands/system.rs`    | Detects Topgrade and runs previews or updates on a worker thread.                                  |
| `commands/batch.rs`     | Start and stop a batch; find a cut-off one.                                                        |
| `winget/details.rs`     | Publisher, links and description from `winget show`.                                               |

## Window: `ui/`

| File                 | What it does                                                                                       |
| -------------------- | -------------------------------------------------------------------------------------------------- |
| `main.tsx`           | Starts the window inside TanStack Query's provider.                                                |
| `App.tsx`            | The layout: title bar, tabs and list on the left, selected app on the right.                       |
| `batch/`             | `useBatch` (batch state from Rust's events) and `BatchView` (the right pane during a batch).       |
| `shell/noBrowser.ts` | Switches off the web view's browser behavior: right-click menu, reload, print, find, zoom.         |
| `shell/`             | The window's frame: `TitleBar` (own caption buttons, settings gear), `TabStrip`.                   |
| `bindings.ts`        | Generated from the Rust commands. Never edit by hand.                                              |
| `api/client.ts`      | Turns command results into values or thrown errors.                                                |
| `api/queries.ts`     | One hook per kind of data (`useUpdates`, `useUpdatePackage`, …). Screens use only these.           |
| `components/`        | Shared building blocks: `Button`, `AppIcon`, `Glyph` (Segoe Fluent Icons).                         |
| `settings/`          | Appearance, update preferences and the signed release updater.                                     |
| `system/`            | Topgrade availability, preview, confirmation and results.                                          |
| `discover/`          | Discover catalog search and explicit installation from winget results.                             |
| `updates/`           | The Updates tab: `UpdateList`, `UpdateDetail`, `selection.ts` (click, Ctrl, Shift), `versions.ts`. |
| `styles/app.css`     | Design tokens (`@theme`) and base styles.                                                          |

## Adding things

- **A command:** a function in the right `commands/` file with `#[tauri::command]` and `#[specta::specta]`, listed in
  `commands/mod.rs`; its work in its own module. Run the app once to regenerate `ui/bindings.ts`, then add it to
  `api/client.ts` and a hook in `api/queries.ts`.
- **A tab:** a folder in `ui/` with its list and detail components, and a place in `App.tsx`.
- **A color or size:** a token in `styles/app.css`, used through its Tailwind class.
