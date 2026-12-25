//! An IDLE workspace uses the SDK selected by its project. The toolchain
//! launcher owns the manifest and installation resolution; IDLE only checks
//! whether the reported component versions fit this editor release.

use serde::Deserialize;
use std::{collections::BTreeMap, path::Path};

use super::tools::{REQUIRED_CLI, REQUIRED_RUST, REQUIRED_SCRIPT_ANALYZER};

pub(super) const REQUIRED_GENERATOR: &str = ">=0.1.1, <0.3.0";
pub(super) const REQUIRED_COMPILER: &str = ">=0.1.1, <0.3.0";

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct ProjectSdk {
    version: String,
    protocol: u16,
    components: BTreeMap<String, String>,
}

impl ProjectSdk {
    fn component(&self, id: &str) -> Result<&str, String> {
        self.components
            .get(id)
            .map(String::as_str)
            .ok_or_else(|| format!("SDK {} does not specify {id}.", self.version))
    }

    fn validate(&self) -> Result<(), String> {
        if self.version.is_empty() || self.protocol != 1 {
            return Err(format!(
                "SDK {} uses an incompatible worker protocol.",
                self.version
            ));
        }
        for (id, requirement) in [
            ("yog.cli", REQUIRED_CLI),
            ("yog.script.analyzer", REQUIRED_SCRIPT_ANALYZER),
            ("yog.script.generator", REQUIRED_GENERATOR),
            ("yog.script.compiler", REQUIRED_COMPILER),
        ] {
            let version = self.component(id)?;
            if !yog_home::version::meets(version, requirement) {
                return Err(format!(
                    "SDK {}: {id} {version} does not meet {requirement}.",
                    self.version
                ));
            }
        }
        let rust = self.rust_channel()?;
        if !super::tools::stable_version(rust)
            || yog_home::version::compare(rust, REQUIRED_RUST).is_lt()
        {
            return Err(format!(
                "SDK {} requires an incompatible Rust toolchain {rust}.",
                self.version
            ));
        }
        Ok(())
    }

    pub(super) fn rust_channel(&self) -> Result<&str, String> {
        self.component("rust.toolchain")
    }
}

/// Only discover whether a project opts in. The CLI parses and validates the
/// SDK version and all its actual installed receipts, never the editor.
fn declares_sdk() -> Result<bool, String> {
    let root = std::env::current_dir().map_err(|error| error.to_string())?;
    crate::project::sdk_selection::ManifestSdk::read(&root).map(|selection| selection.declared())
}

fn read(cli: &Path, root: Option<&Path>) -> Result<ProjectSdk, String> {
    let mut command = substrate_process::command(cli);
    if let Some(root) = root {
        command.current_dir(root);
    }
    let result = command
        .args(["tools", "sdk", "--json"])
        .env("PATH", super::tools::joined_path())
        .output()
        .map_err(|error| error.to_string())?;
    if !result.status.success() {
        return Err(String::from_utf8_lossy(&result.stderr).trim().to_owned());
    }
    let sdk: ProjectSdk = serde_json::from_slice(&result.stdout)
        .map_err(|error| format!("Invalid project SDK report: {error}"))?;
    sdk.validate()?;
    Ok(sdk)
}

pub(super) fn current() -> Result<Option<ProjectSdk>, String> {
    if !declares_sdk()? {
        return Ok(None);
    }
    read(&super::cli::verified_binary()?, None).map(Some)
}

pub(super) fn from_launcher(cli: &Path) -> Result<Option<ProjectSdk>, String> {
    if !declares_sdk()? {
        return Ok(None);
    }
    read(cli, None).map(Some)
}

/// A document may belong to a different project than the current workspace.
pub(super) fn for_document(path: &Path) -> Result<Option<ProjectSdk>, String> {
    let Some(root) = path
        .ancestors()
        .skip(1)
        .find(|root| crate::project::manifest::path(root).is_file())
    else {
        return Ok(None);
    };
    if !crate::project::sdk_selection::ManifestSdk::read(root)?.declared() {
        return Ok(None);
    }
    read(&super::cli::verified_binary()?, Some(root)).map(Some)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn exact_sdk_members_not_global_profile_define_compatibility() {
        let mut report = json!({"version":"1.0.0","protocol":1,"components":{
            "yog.cli":"0.63.1","yog.script.analyzer":"0.1.4","yog.script.generator":"0.1.1",
            "yog.script.compiler":"0.1.1","rust.toolchain":"1.100.0"
        }});
        let sdk: ProjectSdk = serde_json::from_value(report.clone()).unwrap();
        assert!(sdk.validate().is_ok());
        assert_eq!(sdk.rust_channel().unwrap(), "1.100.0");
        for (id, version) in [
            ("yog.cli", "0.63.0"),
            ("yog.script.analyzer", "0.1.3"),
            ("yog.script.generator", "0.1.0"),
            ("yog.script.compiler", "0.1.0"),
        ] {
            let mut older = report.clone();
            older["components"][id] = json!(version);
            assert!(
                serde_json::from_value::<ProjectSdk>(older)
                    .unwrap()
                    .validate()
                    .is_err()
            );
        }
        // A protocol-1 SDK may advance to the next minor line during the
        // IDLE 2.x migration. The exact components remain mandatory.
        for (cli, worker) in [("0.64.0", "0.2.0"), ("0.64.99", "0.2.99")] {
            report["components"]["yog.cli"] = json!(cli);
            for id in [
                "yog.script.analyzer",
                "yog.script.generator",
                "yog.script.compiler",
            ] {
                report["components"][id] = json!(worker);
            }
            assert!(
                serde_json::from_value::<ProjectSdk>(report.clone())
                    .unwrap()
                    .validate()
                    .is_ok()
            );
        }
        for (id, version) in [
            ("yog.cli", "0.65.0"),
            ("yog.script.analyzer", "0.3.0"),
            ("yog.script.generator", "0.3.0"),
            ("yog.script.compiler", "0.3.0"),
        ] {
            let mut future = report.clone();
            future["components"][id] = json!(version);
            assert!(
                serde_json::from_value::<ProjectSdk>(future)
                    .unwrap()
                    .validate()
                    .is_err()
            );
        }
        report["protocol"] = json!(2);
        assert!(
            serde_json::from_value::<ProjectSdk>(report)
                .unwrap()
                .validate()
                .is_err()
        );
    }
}
