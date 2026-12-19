use tauri::Manager;

/// Moves a file or folder to the system Trash / Recycle Bin instead of permanent deletion.
#[tauri::command]
fn move_to_trash(path: String) -> Result<(), String> {
  trash::delete(&path).map_err(|e| e.to_string())
}

/// Returns (and creates if needed) the app-data folder used by the bundled sample project.
#[tauri::command]
fn ensure_sample_project_dir(app: tauri::AppHandle) -> Result<String, String> {
  let base = app.path().app_data_dir().map_err(|e| e.to_string())?;
  let dir = base.join("Default Project");
  std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
  Ok(dir.to_string_lossy().to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(tauri_plugin_fs::init())
    .plugin(tauri_plugin_dialog::init())
    .invoke_handler(tauri::generate_handler![move_to_trash, ensure_sample_project_dir])
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}
