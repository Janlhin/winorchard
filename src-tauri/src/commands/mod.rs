//! Commands the window can call. Their TypeScript side is generated into `ui/bindings.ts` (tauri-specta),
//! so the window calls `commands.listUpdates()` with real types. Grouped by what they do; register new ones below.

pub mod app; // WinOrchard itself: its data folder
pub mod background; // running in the notification area, and Quit
pub mod batch; // several apps with one administrator prompt; resuming a cut-off batch
pub mod developer; // Settings > Developer (shown by "Developer mode")
pub mod icons; // app icons for the lists
pub mod packages; // updates, search, update and install
pub mod system; // the System tab (Topgrade)

pub fn builder() -> tauri_specta::Builder<tauri::Wry> {
    tauri_specta::Builder::<tauri::Wry>::new()
        .commands(tauri_specta::collect_commands![
            packages::list_updates,
            packages::cached_updates,
            packages::installed_apps,
            packages::search_packages,
            packages::update_package,
            packages::install_package,
            packages::package_details,
            developer::developer_configure,
            developer::developer_log,
            developer::developer_open_log,
            developer::developer_clear_cache,
            developer::developer_admin_prompt,
            icons::installed_icons,
            app::open_data_folder,
            system::topgrade_available,
            system::topgrade_steps,
            system::run_topgrade_step,
            batch::start_batch,
            batch::stop_batch,
            batch::interrupted_batch,
            background::report_activity,
            background::set_tray_labels,
            background::quit_app,
        ])
        .events(tauri_specta::collect_events![
            crate::batch::BatchEvent,
            crate::background::QuitRequested
        ])
}
