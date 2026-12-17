//! The desktop shell. It holds no game logic: the rules engine runs in the web view (a Web Worker), and the only
//! native capabilities are the folder dialog, file access scoped to the library folder the user picked, and signed
//! updates (ADR 0009).

mod updates;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        // After fs: restores the folders granted through the dialog in earlier sessions.
        .plugin(tauri_plugin_persisted_scope::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(updates::PendingUpdate::default())
        .invoke_handler(tauri::generate_handler![
            updates::check_for_update,
            updates::install_update,
            updates::restart_app
        ])
        .run(tauri::generate_context!())
        .expect("error while running the PF2e Character Manager");
}
