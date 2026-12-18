// Keeps the console window away on Windows release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod db;

use serde_json::Value;
use tauri::{Manager, State};

#[tauri::command]
fn db_execute(
    app: tauri::AppHandle,
    dbs: State<db::Databases>,
    name: String,
    sql: String,
    params: Vec<Value>,
) -> Result<db::StatementResult, String> {
    let mut open = dbs.0.lock().map_err(|_| "database lock poisoned")?;
    if !open.contains_key(&name) {
        let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
        open.insert(name.clone(), db::open(&dir, &name)?);
    }
    db::run(&open[&name], &sql, &params)
}

#[tauri::command]
fn db_close(dbs: State<db::Databases>, name: String) -> Result<(), String> {
    dbs.0.lock().map_err(|_| "database lock poisoned")?.remove(&name);
    Ok(())
}

// The signed-in session lives in the system keyring (Keychain, Credential
// Manager, Secret Service), like the phone's Keychain entry.
fn keyring_entry(service: &str) -> Result<keyring::Entry, String> {
    keyring::Entry::new(service, "session").map_err(|e| e.to_string())
}

#[tauri::command]
fn secret_get(service: String) -> Result<Option<String>, String> {
    match keyring_entry(&service)?.get_password() {
        Ok(value) => Ok(Some(value)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
fn secret_set(service: String, value: String) -> Result<(), String> {
    keyring_entry(&service)?.set_password(&value).map_err(|e| e.to_string())
}

#[tauri::command]
fn secret_delete(service: String) -> Result<(), String> {
    match keyring_entry(&service)?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .manage(db::Databases::default())
        .invoke_handler(tauri::generate_handler![db_execute, db_close, secret_get, secret_set, secret_delete])
        .run(tauri::generate_context!())
        .expect("error while running Planner");
}
