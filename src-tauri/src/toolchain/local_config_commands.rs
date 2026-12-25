//! Tauri bridge for Yog home's machine-local configuration.
use super::local_config::{self, LocalConfig, Override};
use crate::Workspace;
use tauri::{AppHandle, Manager};
use yog_home::Home;

pub(crate) fn initialize(workspace: &Workspace) -> Result<String, String> {
    local_config::open(&Home::locate()?, workspace)
}

#[tauri::command]
pub(crate) async fn local_config_open(app: AppHandle) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || initialize(&app.state::<Workspace>()))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub(crate) async fn local_config_read() -> Result<LocalConfig, String> {
    tauri::async_runtime::spawn_blocking(|| local_config::read(&Home::locate()?))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub(crate) async fn local_config_set(change: Override) -> Result<LocalConfig, String> {
    tauri::async_runtime::spawn_blocking(move || local_config::set(&Home::locate()?, change))
        .await
        .map_err(|e| e.to_string())?
}
