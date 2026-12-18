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

fn main() {
    tauri::Builder::default()
        .manage(db::Databases::default())
        .invoke_handler(tauri::generate_handler![db_execute, db_close])
        .run(tauri::generate_context!())
        .expect("error while running Planner");
}
