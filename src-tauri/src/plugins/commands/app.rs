//! The app: tools and Yog Installer, restarting.

use substrate_host_contract::commands::Domain;

pub const DOMAIN: Domain = Domain {
    key: "app",
    plugin: "yog-app",
    commands: &[
        "tools_settings_set",
        "tools_status",
        "local_config_open",
        "local_config_read",
        "local_config_set",
        "open_installer",
        "app_restart",
    ],
};
