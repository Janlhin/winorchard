//! Commands the window can call. Their TypeScript side is generated into `ui/bindings.ts` (tauri-specta),
//! so the window calls `commands.listUpdates()` with real types. Grouped by what they do; register new ones below.

pub mod batch; // several apps with one administrator prompt; resuming a cut-off batch
pub mod packages; // updates, search, update and install

pub fn builder() -> tauri_specta::Builder<tauri::Wry> {
    tauri_specta::Builder::<tauri::Wry>::new()
        .commands(tauri_specta::collect_commands![
            packages::list_updates,
            packages::cached_updates,
            packages::search_packages,
            packages::update_package,
            packages::install_package,
            packages::package_details,
            batch::start_batch,
            batch::stop_batch,
            batch::interrupted_batch,
        ])
        .events(tauri_specta::collect_events![crate::batch::BatchEvent])
}
