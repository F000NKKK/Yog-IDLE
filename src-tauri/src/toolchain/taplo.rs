//! Taplo supplies both the TOML language server and document formatting.

use std::process::Command;

use super::bindings::{Bindings, executable};
use super::tools::{joined_path, tool_directories};

pub(crate) const PROGRAM: &str = "taplo";
pub(super) const COMPONENT: &str = "taplo";

/// Resolve an installed tool on each invocation, even after an Installer repair.
pub(super) fn command() -> Result<Command, String> {
    let bindings = Bindings::active()?;
    let path = if let Some((_, path)) = bindings.pinned_executable(COMPONENT, PROGRAM, "Taplo")? {
        path
    } else {
        let name = format!("{PROGRAM}{}", std::env::consts::EXE_SUFFIX);
        tool_directories()
            .into_iter()
            .map(|dir| dir.join(&name))
            .find(|path| executable(path))
            .ok_or("Taplo is not installed. Modify the development components in Yog Installer.")?
    };
    let mut command = substrate_process::command(path);
    command.env("PATH", joined_path());
    Ok(command)
}
