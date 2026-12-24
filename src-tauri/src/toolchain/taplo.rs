//! Taplo supplies both the TOML language server and document formatting.

use std::process::Command;

use super::bindings::{Bindings, executable};
use super::tools::{joined_path, tool_directories};

pub(crate) const PROGRAM: &str = "taplo";
pub(super) const COMPONENT: &str = "taplo";

const REQUIRED_VERSION: &str = ">=0.10.0";

fn check_version(output: &std::process::Output, expected: Option<&str>) -> Result<(), String> {
    let banner = std::str::from_utf8(&output.stdout).ok().map(str::trim);
    let version = banner.and_then(|banner| banner.strip_prefix("taplo "));
    if !output.status.success()
        || version.is_none_or(|version| {
            expected.is_some_and(|expected| version != expected)
                || !yog_home::version::meets(version, REQUIRED_VERSION)
        })
    {
        return Err(format!(
            "Selected Taplo {} did not report a compatible version ({}). Repair it in Yog Installer.",
            expected.unwrap_or(REQUIRED_VERSION),
            banner.unwrap_or("no version")
        ));
    }
    Ok(())
}

fn verified_command(path: &std::path::Path, expected: Option<&str>) -> Result<Command, String> {
    let mut probe = substrate_process::command(path);
    probe.env("PATH", joined_path()).arg("--version");
    let output = probe.output().map_err(|error| error.to_string())?;
    check_version(&output, expected)?;
    let mut command = substrate_process::command(path);
    command.env("PATH", joined_path());
    Ok(command)
}

/// Resolve and verify an installed tool on each invocation, after repairs too.
pub(super) fn command() -> Result<Command, String> {
    let bindings = Bindings::active()?;
    if let Some((receipt, path)) = bindings.pinned_executable(COMPONENT, PROGRAM, "Taplo")? {
        return verified_command(&path, Some(&receipt.version));
    }
    let name = format!("{PROGRAM}{}", std::env::consts::EXE_SUFFIX);
    let path = tool_directories()
        .into_iter()
        .map(|dir| dir.join(&name))
        .find(|path| executable(path))
        .ok_or("Taplo is not installed. Modify the development components in Yog Installer.")?;
    verified_command(&path, None)
}

/// A custom Taplo build can support formatting without the optional LSP.
fn verify_lsp(command: Command) -> Result<Command, String> {
    let mut probe = substrate_process::command(command.get_program());
    probe.env("PATH", joined_path()).args(["lsp", "--help"]);
    if !probe.output().is_ok_and(|output| output.status.success()) {
        return Err("The selected Taplo installation lacks language-server support. Repair Taplo in Yog Installer.".into());
    }
    Ok(command)
}

pub(super) fn lsp_command() -> Result<Command, String> {
    verify_lsp(command()?)
}

#[cfg(test)]
#[path = "taplo_tests.rs"]
mod tests;
