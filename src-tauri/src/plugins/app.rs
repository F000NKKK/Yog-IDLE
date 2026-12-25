//! The app: tools and Yog Installer, restarting.

use tauri::Wry;
use tauri::plugin::{Builder, TauriPlugin};

use super::commands::app::DOMAIN;

pub fn plugin() -> TauriPlugin<Wry> {
    Builder::new(DOMAIN.plugin)
        .invoke_handler(tauri::generate_handler![
            crate::toolchain::tools::tools_settings_set,
            crate::toolchain::tools::tools_status,
            crate::toolchain::local_config_commands::local_config_open,
            crate::toolchain::local_config_commands::local_config_read,
            crate::toolchain::local_config_commands::local_config_set,
            crate::toolchain::tools::open_installer,
            crate::app::app_commands::app_restart,
        ])
        .build()
}
