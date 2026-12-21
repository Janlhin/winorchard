//! Commands the window can call. Their TypeScript side is generated into `ui/bindings.ts` (tauri-specta),
//! so the window calls `commands.listUpdates()` with real types. Grouped by what they do; register new ones below.

pub mod packages; // updates, search, update and install

pub fn builder() -> tauri_specta::Builder<tauri::Wry> {
    tauri_specta::Builder::<tauri::Wry>::new().commands(tauri_specta::collect_commands![
        packages::list_updates,
        packages::search_packages,
        packages::update_package,
        packages::install_package,
        packages::package_details,
    ])
}
