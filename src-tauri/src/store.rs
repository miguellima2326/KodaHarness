//! Guarda as sessões de motores que não têm histórico legível pelo app
//! (agy, OpenCode, Codex) em <dados do app>/sessions/<id>.json.

use serde_json::Value;
use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

fn dir(app: &AppHandle) -> Result<PathBuf, String> {
    let d = app.path().app_data_dir().map_err(|e| e.to_string())?.join("sessions");
    fs::create_dir_all(&d).map_err(|e| e.to_string())?;
    Ok(d)
}

fn safe_id(id: &str) -> Result<&str, String> {
    if id.is_empty() || !id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') {
        return Err("id inválido".into());
    }
    Ok(id)
}

#[tauri::command]
pub fn save_app_session(app: AppHandle, id: String, data: Value) -> Result<(), String> {
    let p = dir(&app)?.join(format!("{}.json", safe_id(&id)?));
    let tmp = p.with_extension("json.tmp");
    fs::write(&tmp, serde_json::to_vec(&data).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
    fs::rename(tmp, p).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn list_app_sessions(app: AppHandle) -> Result<Vec<Value>, String> {
    Ok(fs::read_dir(dir(&app)?)
        .map_err(|e| e.to_string())?
        .flatten()
        .filter(|e| e.path().extension().is_some_and(|x| x == "json"))
        .filter_map(|e| serde_json::from_slice(&fs::read(e.path()).ok()?).ok())
        .collect())
}

#[tauri::command]
pub fn delete_app_session(app: AppHandle, id: String) -> Result<(), String> {
    let p = dir(&app)?.join(format!("{}.json", safe_id(&id)?));
    if p.exists() {
        fs::remove_file(p).map_err(|e| e.to_string())?;
    }
    Ok(())
}
