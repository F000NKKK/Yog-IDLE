//! Independently installed Yog Script language server, selected by product.

use std::hash::{DefaultHasher, Hash, Hasher};
use std::path::{Path, PathBuf};
use std::process::Command;

use super::bindings::{Bindings, executable};
use super::tools::{REQUIRED_SCRIPT_ANALYZER, joined_path, tool_directories};

pub(crate) const PROGRAM: &str = "yog-script-analyzer";
pub(super) const COMPONENT: &str = "yog.script.analyzer";
const LABEL: &str = "Yog Script analyzer";

pub(super) struct Selected {
    pub(super) path: PathBuf,
    pub(super) version: String,
}

impl Selected {
    pub(super) fn compatible(&self) -> bool {
        yog_home::version::meets(&self.version, REQUIRED_SCRIPT_ANALYZER)
    }
}

/// A standalone analyzer's exact stable banner, not the CLI's version.
fn version_from_banner(stdout: &str) -> Option<String> {
    let banner = stdout
        .strip_suffix("\r\n")
        .or_else(|| stdout.strip_suffix('\n'))
        .unwrap_or(stdout);
    let version = banner.strip_prefix(PROGRAM)?.strip_prefix(' ')?;
    let parts: Vec<_> = version.split('.').collect();
    let stable = parts.len() == 3
        && parts.iter().all(|part| {
            part.parse::<u32>()
                .is_ok_and(|number| number.to_string() == *part)
        });
    stable.then(|| version.to_owned())
}

fn read_version(path: &Path) -> Result<String, String> {
    let output = substrate_process::command(path)
        .arg("--version")
        .env("PATH", joined_path())
        .output()
        .map_err(|error| error.to_string())?;
    if output.status.success()
        && let Ok(text) = std::str::from_utf8(&output.stdout)
        && let Some(version) = version_from_banner(text)
    {
        return Ok(version);
    }
    Err(format!(
        "{LABEL} did not report its version: {}",
        path.display()
    ))
}

/// Re-read the active product profile and verify the actual executable.
pub(super) fn probe() -> Result<Option<Selected>, String> {
    let bindings = Bindings::active()?;
    if let Some((receipt, path)) = bindings.pinned_executable(COMPONENT, PROGRAM, LABEL)? {
        let version = read_version(&path)?;
        if version != receipt.version {
            return Err(format!(
                "Selected {LABEL} {} did not report its version.",
                receipt.version
            ));
        }
        return Ok(Some(Selected { path, version }));
    }

    let executable_name = format!("{PROGRAM}{}", std::env::consts::EXE_SUFFIX);
    let recorded = bindings.component(COMPONENT).map(|component| {
        if component.path.is_dir() {
            component.path.join(&executable_name)
        } else {
            component.path.clone()
        }
    });
    let Some(path) = recorded
        .into_iter()
        .chain(
            tool_directories()
                .into_iter()
                .map(|directory| directory.join(&executable_name)),
        )
        .find(|path| executable(path))
    else {
        return Ok(None);
    };
    let version = read_version(&path)?;
    Ok(Some(Selected { path, version }))
}

/// Re-read on each launch so a repaired pin is immediately usable.
pub(super) fn command() -> Result<Command, String> {
    let selected = probe()?.ok_or_else(|| format!("{LABEL} is not installed."))?;
    if !selected.compatible() {
        return Err(format!(
            "{LABEL} {} does not meet {REQUIRED_SCRIPT_ANALYZER}. Modify the development components in Yog Installer.",
            selected.version
        ));
    }
    let mut command = substrate_process::command(selected.path);
    command.env("PATH", joined_path());
    Ok(command)
}

/// Includes the real executable's timestamp, including repairs of a pinned
/// directory receipt and changes of an unpinned PATH installation.
pub(super) fn revision(selection: &Result<Option<Selected>, String>) -> String {
    let mut hash = DefaultHasher::new();
    match selection {
        Ok(Some(selected)) => {
            selected.path.hash(&mut hash);
            selected.version.hash(&mut hash);
            if let Ok(metadata) = selected.path.metadata() {
                metadata.modified().ok().hash(&mut hash);
                metadata.len().hash(&mut hash);
            }
        }
        Ok(None) => false.hash(&mut hash),
        Err(error) => error.hash(&mut hash),
    }
    format!("{:016x}", hash.finish())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_standalone_stable_banner_counts() {
        assert_eq!(
            version_from_banner("yog-script-analyzer 0.1.0\n").as_deref(),
            Some("0.1.0")
        );
        for invalid in [
            "yog 0.1.0",
            "yog-script-analyzer 0.1",
            "yog-script-analyzer 00.1.0",
            "yog-script-analyzer 0.1.0-beta.1",
            "yog-script-analyzer 0.1.0 extra",
            "yog-script-analyzer 0.1.0\nextra",
            "yog-script-analyzer 0.1.0\n\n",
        ] {
            assert_eq!(version_from_banner(invalid), None);
        }
    }
}
