pub mod ai;
pub mod bible;
pub mod commands;
pub mod database;
pub mod lyrics;
pub mod media;
pub mod presentation;
pub mod remote;
pub mod security;
pub mod voice;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let conn_result = app
                .path()
                .app_data_dir()
                .map_err(|e| Box::new(e) as Box<dyn std::error::Error>)
                .and_then(|app_dir| {
                    std::fs::create_dir_all(&app_dir)?;
                    let db_path = app_dir.join("worshipme.db");
                    database::init_database(&db_path)
                });

            match conn_result {
                Ok(conn) => {
                    app.manage(database::DbState(std::sync::Mutex::new(conn)));
                }
                Err(err) => {
                    eprintln!("Warning: disk SQLite init failed ({err}); falling back to in-memory SQLite.");
                    if let Ok(mem_conn) = rusqlite::Connection::open_in_memory() {
                        app.manage(database::DbState(std::sync::Mutex::new(mem_conn)));
                    }
                }
            }

            // Ensure default Public Documents folders (e.g. C:\Users\Public\Documents\GENDEV WORSHIPME) exist
            let default_storage = commands::build_default_storage_paths();
            if let Err(err) = commands::ensure_all_storage_dirs_sync(&default_storage) {
                eprintln!("Warning: could not initialize default storage folders: {err}");
            }

            // Start embedded HTTP Stage Display server (port 3000 or fallback) for PC browser & LAN phones
            let stage_port = remote::start_embedded_stage_server(3000);
            println!("Embedded Stage Display HTTP server running on port {}", stage_port);

            let app_handle = app.handle().clone();
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_millis(220));
                let handle_for_main = app_handle.clone();
                let _ = app_handle.run_on_main_thread(move || {
                    if let Some(main_win) = handle_for_main.get_webview_window("main") {
                        let _ = main_win.set_min_size(Some(tauri::LogicalSize::new(480.0_f64, 360.0_f64)));
                        if main_win.maximize().is_err() {
                            if let Ok(Some(primary)) = main_win.primary_monitor() {
                                let work = primary.work_area();
                                let _ = main_win.set_size(tauri::PhysicalSize::new(
                                    work.size.width.max(480),
                                    work.size.height.max(360),
                                ));
                                let _ = main_win.set_position(tauri::PhysicalPosition::new(
                                    work.position.x,
                                    work.position.y,
                                ));
                            }
                        }
                        let _ = main_win.set_focus();
                    }
                });
            });
            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() == "main" {
                if let tauri::WindowEvent::CloseRequested { .. } = event {
                    let app = window.app_handle().clone();
                    std::thread::spawn(move || {
                        let _ = presentation::close_output_window(&app, "projector");
                        let _ = presentation::close_output_window(&app, "stage");
                    });
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::list_monitors,
            commands::open_output_window,
            commands::close_output_window,
            commands::set_output_fullscreen,
            commands::is_output_fullscreen,
            commands::is_output_window_open,
            commands::sync_live_state,
            commands::sync_stage_state,
            commands::sync_playlist_state,
            commands::get_lan_stage_server_info,
            commands::open_external_url,
            commands::get_app_data_dir,
            commands::store_secret,
            commands::read_secret,
            commands::http_get_text,
            commands::http_post_json,
            commands::get_personal_gemini_status,
            commands::call_personal_gemini_chat,
            commands::get_default_storage_paths,
            commands::ensure_storage_dirs,
            commands::inspect_storage_dirs,
            commands::pick_storage_folder,
            commands::open_storage_folder,
            commands::save_file_to_storage,
            commands::scan_storage_media_files,
            commands::read_storage_file_base64,
            commands::clear_storage_cache,
            commands::start_google_browser_login,
            commands::cancel_google_browser_login,
            commands::get_saved_google_session,
            commands::clear_saved_google_session,
        ])
        .run(tauri::generate_context!())
        .expect("error while running GENDEV WORSHIPME desktop application");
}
