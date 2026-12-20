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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() -> tauri::Result<()> {
    app::webview_audio::prefer_pipewire();
    let context = tauri::generate_context!();
    // Before any thread exists: the Build options go into this process's
    // own environment, for every `yog`/`cargo` it starts.
    let build_settings = toolchain::tools::default_state_file(&context.config().identifier)
        .map(|file| toolchain::tools::load_settings_from(&file))
        .unwrap_or_default();
    toolchain::tools::apply_to_process_at_startup(&build_settings);

    let builder = tauri::Builder::default()
        // Substrate's own commands (the workspace, Source Control): what its UI calls.
        .plugin(tauri_plugin_substrate::init_with(
            tauri_plugin_substrate::Options {
                search: project::manifest::SEARCH_LAYOUT.clone(),
                languages: rust_language_server(),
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
        .manage(debugger::DebugState::default());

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

/// Use the user's installed rust-analyzer. The workspace must opt in in the UI;
/// background analysis does not run build scripts, proc macros, or Cargo check.
fn rust_language_server() -> substrate_lsp_domain::Languages {
    use serde_json::json;
    use substrate_lsp_domain::{Language, Languages, ServerDefinition};

    let mut server = ServerDefinition::new("rust-analyzer");
    server.initialization_options = Some(json!({
        "checkOnSave": false,
        "cargo": { "buildScripts": { "enable": false } },
        "procMacro": { "enable": false }
    }));
    Languages::new(vec![Language {
        id: "rust".into(),
        extensions: vec!["rs".into()],
        file_names: Vec::new(),
        server: Some(server),
    }])
}
