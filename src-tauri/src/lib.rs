mod storage;

use storage::{AppData, ImportResult, StorageLock};
use tauri::{AppHandle, State};

#[tauri::command]
fn load_app_data(app: AppHandle, lock: State<'_, StorageLock>) -> Result<AppData, String> {
    let _guard = lock
        .0
        .lock()
        .map_err(|_| "Storage lock poisoned".to_string())?;
    storage::read_app_data(&app)
}

#[tauri::command]
fn save_app_data(
    app: AppHandle,
    lock: State<'_, StorageLock>,
    data: AppData,
) -> Result<(), String> {
    let _guard = lock
        .0
        .lock()
        .map_err(|_| "Storage lock poisoned".to_string())?;
    let normalized = storage::normalize_app_data(data);
    storage::write_app_data_atomic(&app, &normalized)
}

#[tauri::command]
fn export_backup_json(app: AppHandle, lock: State<'_, StorageLock>) -> Result<String, String> {
    let _guard = lock
        .0
        .lock()
        .map_err(|_| "Storage lock poisoned".to_string())?;
    let data = storage::read_app_data(&app)?;
    storage::build_backup_json(&data)
}

#[tauri::command]
fn import_backup_json(
    app: AppHandle,
    lock: State<'_, StorageLock>,
    json_str: String,
) -> Result<ImportResult, String> {
    let _guard = lock
        .0
        .lock()
        .map_err(|_| "Storage lock poisoned".to_string())?;
    let current = storage::read_app_data(&app)?;
    let result = storage::merge_imported_backup(current, &json_str)?;
    storage::write_app_data_atomic(&app, &result.data)?;
    Ok(result)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(StorageLock::default())
        .invoke_handler(tauri::generate_handler![
            load_app_data,
            save_app_data,
            export_backup_json,
            import_backup_json
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
