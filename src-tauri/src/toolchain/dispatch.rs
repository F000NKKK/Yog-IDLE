//! An IDLE child process resolves the product's tool binding at every launch.
//! The existing Substrate process launcher owns and kills the whole tree.

use std::ffi::{OsStr, OsString};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

pub(crate) const FLAG: &str = "--yog-profile-tool";
pub(crate) const ANALYZER: &str = "rust-analyzer";

/// The executable that can enter tool mode instead of creating a GUI.
pub(crate) fn host() -> std::io::Result<PathBuf> {
    // AppImage children must enter through the outer executable; the
    // Substrate launcher deliberately cleans its private library paths.
    if let Some(path) = std::env::var_os("APPIMAGE")
        .map(PathBuf::from)
        .filter(|p| p.is_absolute() && p.is_file())
    {
        return Ok(path);
    }
    std::env::current_exe()
}

fn analyzer_command() -> Result<Command, String> {
    let bindings = super::bindings::Bindings::active()?;
    let sdk = super::sdk::current()?;
    let selected = match &sdk {
        Some(sdk) => Some(sdk.rust_channel()?.to_owned()),
        None => bindings.rust_channel(),
    };
    let mut command = if let Some(channel) = selected {
        let channel = if sdk.is_some() {
            channel
        } else {
            let cli = bindings.verified_cli().ok().flatten();
            super::tools::lsp_rust_channel(cli.as_deref())?.unwrap_or(channel)
        };
        let mut rustup = super::tools::rustup_for_channel(&channel)?;
        rustup.args(["run", &channel, ANALYZER]);
        rustup
    } else {
        substrate_process::command(ANALYZER)
    };
    command.env("PATH", super::tools::joined_path());
    Ok(command)
}

/// A fixed tool route, never an arbitrary command supplied by a project.
pub(crate) fn run(args: impl IntoIterator<Item = OsString>) -> Option<Result<i32, String>> {
    let mut args = args.into_iter();
    if args.next().as_deref() != Some(OsStr::new(FLAG)) {
        return None;
    }
    let tool = args.next();
    let args: Vec<OsString> = args.collect();
    let command = match tool.as_deref().and_then(OsStr::to_str) {
        Some(yog_ids::program::CLI) => {
            if args
                .iter()
                .map(OsString::as_os_str)
                .eq([OsStr::new("services"), OsStr::new("lsp")])
            {
                super::cli::command().and_then(|command| {
                    if super::sdk::from_launcher(Path::new(command.get_program()))?.is_none() {
                        super::script_analyzer::require_compatible()?;
                    }
                    Ok(command)
                })
            } else {
                super::cli::command()
            }
        }
        Some(ANALYZER) => analyzer_command(),
        Some(super::taplo::PROGRAM) => super::taplo::lsp_command(),
        _ => Err("Unknown IDLE profile tool.".into()),
    };
    Some(command.and_then(|mut command| {
        command
            .args(args)
            .stdin(Stdio::inherit())
            .stdout(Stdio::inherit())
            .stderr(Stdio::inherit());
        execute(command)
    }))
}

#[cfg(unix)]
fn execute(mut command: Command) -> Result<i32, String> {
    use std::os::unix::process::CommandExt;
    // Keep the process identity and the LSP pipes. This avoids an extra
    // parent process and preserves Substrate's cancellation process group.
    Err(command.exec().to_string())
}

#[cfg(not(unix))]
fn execute(mut command: Command) -> Result<i32, String> {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    command
        .status()
        .map(|status| status.code().unwrap_or(1))
        .map_err(|error| error.to_string())
}
