mod error;
mod export;
mod folder;
mod fsio;
mod links;
mod names;
mod pdfs;
mod watch;

use tauri::Manager;
use tauri_plugin_window_state::StateFlags;

/// Bring the existing window forward. A minimized window needs restoring first.
fn focus_main(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

pub fn run() {
    tauri::Builder::default()
        // Must be the first plugin. A second launch (for example "Open with Glimmark" on another
        // PDF) ends up here in the first process, which keeps its window and takes the files.
        .plugin(tauri_plugin_single_instance::init(|app, args, cwd| {
            pdfs::handle_launch_args(app, &args, Some(std::path::Path::new(&cwd)));
            focus_main(app);
        }))
        .plugin(
            // Remember where the window was. Full screen and visibility are not restored: the
            // app should not start covering the screen or hidden.
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED)
                .build(),
        )
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(links::navigation_guard())
        .manage(folder::SyncFolder::default())
        .manage(pdfs::OpenFiles::default())
        .setup(|app| {
            folder::restore(app.handle());
            let args: Vec<String> = std::env::args().collect();
            let cwd = std::env::current_dir().ok();
            pdfs::handle_launch_args(app.handle(), &args, cwd.as_deref());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            folder::folder_current,
            folder::folder_pick,
            folder::folder_forget,
            folder::folder_list,
            folder::folder_read,
            folder::folder_write,
            folder::folder_read_bytes,
            folder::folder_write_bytes,
            folder::folder_remove,
            pdfs::pdf_pick,
            pdfs::pdf_read,
            pdfs::pdf_pending,
            export::save_file,
            links::open_external,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Glimmark");
}
