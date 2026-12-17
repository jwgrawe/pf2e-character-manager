//! The desktop shell. It holds no game logic: the rules engine runs in the web view (a Web Worker), and the only
//! native capabilities are the folder dialog and file access scoped to the library folder the user picked.

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        // After fs: restores the folders granted through the dialog in earlier sessions.
        .plugin(tauri_plugin_persisted_scope::init())
        .run(tauri::generate_context!())
        .expect("error while running the PF2e Character Manager");
}
