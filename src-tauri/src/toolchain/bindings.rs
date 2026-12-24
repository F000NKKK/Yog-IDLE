//! Runtime tools chosen for this product's Installer profile.

use std::hash::{DefaultHasher, Hash, Hasher};
use std::path::{Path, PathBuf};
use yog_home::components::{Components, Installed};
use yog_home::{Home, profile::Profile};

const CLI: &str = "yog.cli";
const RUST: &str = "rust.toolchain";

pub(super) struct Bindings {
    profile: Profile,
    components: Components,
}

impl Bindings {
    pub(super) fn active() -> Result<Self, String> {
        let home = Home::locate()?;
        Self::read(&home, home.active_profile()?)
    }

    fn read(home: &Home, profile: Profile) -> Result<Self, String> {
        let components = profile.restrict(home.components()?);
        Ok(Self {
            profile,
            components,
        })
    }

    pub(super) fn component(&self, id: &str) -> Option<&Installed> {
        self.components.newest(id)
    }

    pub(super) fn component_version(&self, id: &str, version: &str) -> Option<&Installed> {
        self.components
            .installed
            .iter()
            .find(|c| c.id == id && c.version == version)
    }

    /// A stable comparison key while this app is running. Include the
    /// actual selected receipts and their file modification times to detect
    /// an in-place repair even if the selection itself did not change.
    pub(super) fn revision(&self) -> String {
        let mut hash = DefaultHasher::new();
        self.profile.revision().hash(&mut hash);
        let mut selected: Vec<_> = self
            .components
            .installed
            .iter()
            .filter(|c| !self.profile.has_pins() || self.profile.pins(&c.id).is_some())
            .collect();
        selected.sort_by_key(|c| (&c.id, &c.version, &c.path));
        for component in selected {
            component.id.hash(&mut hash);
            component.version.hash(&mut hash);
            component.path.hash(&mut hash);
            component
                .path
                .metadata()
                .and_then(|m| m.modified())
                .ok()
                .hash(&mut hash);
        }
        format!("{:016x}", hash.finish())
    }

    pub(super) fn has_pins(&self) -> bool {
        self.profile.has_pins()
    }

    pub(super) fn pinned(&self, id: &str) -> bool {
        self.profile.pins(id).is_some()
    }

    /// The concrete selected Rust channel, if a product chooses one.
    pub(super) fn rust_channel(&self) -> Option<String> {
        self.profile
            .pins(RUST)?
            .iter()
            .max_by(|a, b| yog_home::version::compare(a, b))
            .cloned()
    }

    /// The compiler used by the selected CLI's native ABI, when this
    /// product declares a version set. Multiple installed compilers do not
    /// permit substituting another compiler for that CLI.
    pub(super) fn abi_channel(&self, required: &str) -> Result<Option<String>, String> {
        if self.profile.pins(RUST).is_none() {
            return Ok(None);
        }
        self.profile.require_version(RUST, required)?;
        Ok(Some(required.to_owned()))
    }

    /// An explicitly pinned CLI is not interchangeable with another PATH
    /// binary, even when the pinned installation has disappeared.
    pub(super) fn cli(&self) -> Result<Option<(&Installed, PathBuf)>, String> {
        self.pinned_executable(CLI, yog_ids::program::CLI, "Yog CLI")
    }

    /// The selected receipt's executable, or absence of a component pin.
    /// A missing pinned component is an error, never a request to search PATH.
    pub(super) fn pinned_executable(
        &self,
        id: &str,
        program: &str,
        label: &str,
    ) -> Result<Option<(&Installed, PathBuf)>, String> {
        let Some(pins) = self.profile.pins(id) else {
            return Ok(None);
        };
        let tool = self.component(id).ok_or_else(|| {
            format!(
                "Selected {label} version is missing: {}",
                pins.iter().cloned().collect::<Vec<_>>().join(", ")
            )
        })?;
        let exe = format!("{program}{}", std::env::consts::EXE_SUFFIX);
        let path = if tool.path.is_dir() {
            tool.path.join(exe)
        } else {
            tool.path.clone()
        };
        if !executable(&path) {
            return Err(format!(
                "Selected {label} {} is not executable.",
                tool.version
            ));
        }
        Ok(Some((tool, path)))
    }

    pub(super) fn verified_cli_selection(&self) -> Result<Option<(&Installed, PathBuf)>, String> {
        let Some((cli, path)) = self.cli()? else {
            return Ok(None);
        };
        let mut command = substrate_process::command(&path);
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            command.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
        }
        let output = command
            .arg("--version")
            .output()
            .map_err(|error| error.to_string())?;
        let text = String::from_utf8_lossy(&output.stdout);
        let expected = format!("{} {}", yog_ids::program::CLI, cli.version);
        if !output.status.success() || text.lines().next().map(str::trim) != Some(expected.as_str())
        {
            return Err(format!(
                "Selected Yog CLI {} did not report its version.",
                cli.version
            ));
        }
        Ok(Some((cli, path)))
    }

    pub(super) fn verified_cli(&self) -> Result<Option<PathBuf>, String> {
        Ok(self.verified_cli_selection()?.map(|(_, path)| path))
    }
}

pub(super) fn executable_dir(path: &Path) -> Option<PathBuf> {
    if path.is_dir() {
        Some(path.to_owned())
    } else {
        path.parent().map(Path::to_owned)
    }
}

pub(super) fn executable(path: &Path) -> bool {
    if !path.is_file() {
        return false;
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        path.metadata()
            .is_ok_and(|m| m.permissions().mode() & 0o111 != 0)
    }
    #[cfg(not(unix))]
    true
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;
    use std::os::unix::fs::PermissionsExt;

    #[test]
    fn stable_and_nightly_execute_only_their_selected_cli() {
        let root = std::env::temp_dir().join(format!("idle-bindings-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        let home = Home::at(root.clone());
        let inventory = Components {
            installed: ["1.0.0", "2.0.0"]
                .into_iter()
                .map(|version| {
                    let path = root.join(version).join("yog");
                    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
                    std::fs::write(&path, format!("#!/bin/sh\necho 'yog {version}'\n")).unwrap();
                    std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o755))
                        .unwrap();
                    Installed {
                        id: CLI.into(),
                        version: version.into(),
                        path,
                    }
                })
                .collect(),
        };
        inventory.write(&home.components_file()).unwrap();
        std::fs::write(
            root.join(yog_home::profile::FILE),
            r#"
[selections.stable.versions]
"yog.cli" = ["1.0.0"]
"rust.toolchain" = ["1.99.0", "1.100.0"]
[selections.nightly.versions]
"yog.cli" = ["2.0.0"]
"rust.toolchain" = ["1.100.0"]
"#,
        )
        .unwrap();
        let scoped = |id| Bindings::read(&home, home.profile(id).unwrap()).unwrap();
        assert_eq!(
            scoped("stable").verified_cli().unwrap().unwrap(),
            root.join("1.0.0/yog")
        );
        assert_eq!(
            scoped("nightly").verified_cli().unwrap().unwrap(),
            root.join("2.0.0/yog")
        );
        assert_eq!(scoped("stable").rust_channel().as_deref(), Some("1.100.0"));
        assert_eq!(
            scoped("stable").abi_channel("1.99.0").unwrap().as_deref(),
            Some("1.99.0")
        );
        assert!(scoped("stable").abi_channel("1.98.0").is_err());
        let wrong = root.join("1.0.0/yog");
        std::fs::write(&wrong, "#!/bin/sh\necho 'yog 2.0.0'\n").unwrap();
        assert!(scoped("stable").verified_cli().is_err());
        std::fs::remove_file(wrong).unwrap();
        assert!(scoped("stable").cli().is_err());
        assert!(scoped("nightly").verified_cli().is_ok());
        let _ = std::fs::remove_dir_all(&root);
    }
}
