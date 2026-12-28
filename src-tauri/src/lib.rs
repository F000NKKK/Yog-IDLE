mod app;
mod project;
mod running;
mod toolchain;

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::sync::atomic::{AtomicU64, Ordering};

pub use app::events;
use serde::{Deserialize, Serialize};
use substrate_project_domain::ProjectStandard;
use substrate_run_app::LogSink;
use substrate_run_app::workflow::Handle as WorkflowHandle;
use substrate_run_domain::workflow::{File as WorkflowFile, Outcome as WorkflowOutcome};
use substrate_run_domain::{Level, LogLine};
use tauri::{AppHandle, Emitter, Manager, State};

pub mod plugins;
use project::path_commands::*;
use running::mod_commands::*;
use running::workflow::*;

mod symbols;

mod debugger;

/// The folders IDLE may touch — the projects the user opened and files they
/// picked — kept by Substrate's plugin, which checks its own commands
/// against it; IDLE's commands check theirs with [`validate_within_roots`].
pub(crate) use tauri_plugin_substrate::Workspace;

#[cfg(feature = "bench")]
#[doc(hidden)]
pub mod bench;

/// Internal child-process tool mode used by the trusted server catalog.
pub fn dispatch_profile_tool(
    args: impl IntoIterator<Item = std::ffi::OsString>,
) -> Option<Result<i32, String>> {
    toolchain::dispatch::run(args)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() -> tauri::Result<()> {
    app::webview_audio::prefer_pipewire();
    let context = tauri::generate_context!();
    // GTK 3 sends its GLib program name as the Wayland toplevel app_id.
    // Match the desktop ID written by Installer, regardless of the binary's
    // path or name. Do not register a unique GTK application on D-Bus:
    // different IDE instances must still be able to open independently.
    #[cfg(target_os = "linux")]
    glib::set_prgname(Some(
        context
            .config()
            .identifier
            .strip_prefix("dev.")
            .unwrap_or(&context.config().identifier),
    ));
    // Before any thread exists: the Build options go into this process's
    // own environment, for every `yog`/`cargo` it starts.
    let build_settings = toolchain::tools::default_state_file(&context.config().identifier)
        .map(|file| toolchain::tools::load_settings_from(&file))
        .unwrap_or_default();
    toolchain::tools::apply_to_process_at_startup(&context.config().identifier, &build_settings);

    let languages = app::language_servers::runtime_definitions()
        .map_err(|error| std::io::Error::new(std::io::ErrorKind::InvalidData, error))?;
    let builder = tauri::Builder::default()
        // Substrate's own commands (the workspace, Source Control): what its UI calls.
        .plugin(tauri_plugin_substrate::init_with(
            tauri_plugin_substrate::Options {
                search: project::manifest::SEARCH_LAYOUT.clone(),
                languages,
                // Search and replace see Yog formats' files as the editor does.
                text_views: toolchain::cli::text_views(),
                state: Some(tauri_plugin_substrate::StateOptions {
                    project_dir: project::manifest::IDLE_DIR.to_string(),
                }),
            },
        ))
        .plugin(tauri_plugin_dialog::init())
        // Window size/position/maximized, restored on launch and saved on
        // close (into the app config dir). Not visibility or decorations —
        // the window always starts shown, with Yog-IDLE's own title bar.
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(
                    tauri_plugin_window_state::StateFlags::SIZE
                        | tauri_plugin_window_state::StateFlags::POSITION
                        | tauri_plugin_window_state::StateFlags::MAXIMIZED,
                )
                .build(),
        )
        .manage(WorkflowState::default())
        .manage(toolchain::tools::ToolsState::new(build_settings))
        .manage(symbols::SymbolIndexState::default())
        .manage(debugger::DebugState::default())
        .setup(|app| {
            // Initialize the app's own machine patch and allow only this file.
            // Restored local.toml tabs must also remain editable after restart.
            // A broken/unwritable configuration must not prevent IDE startup;
            // the settings page and Open local.toml show the specific error.
            if let Err(error) =
                toolchain::local_config_commands::initialize(&app.state::<Workspace>())
            {
                eprintln!("local.toml: {error}");
            }
            Ok(())
        });

    // Yog IDLE's own commands, a plugin per domain.
    let builder = plugins::all()
        .into_iter()
        .fold(builder, |builder, plugin| builder.plugin(plugin));

    builder.build(context)?.run(|app, event| {
        // The game outlives the IDE; only a debugger has to let go.
        if let tauri::RunEvent::Exit = event {
            debugger::detach_on_exit(app);
        }
    });
    Ok(())
}
