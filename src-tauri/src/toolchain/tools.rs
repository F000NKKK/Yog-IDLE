//! The environment Yog IDLE starts `yog` and cargo in — `PATH` with cargo's
//! `bin/` and the zig Yog Installer put in Yog's home, `YOG_TARGETS` (the
//! project's platforms, or this machine's only), `YOG_API_PATH` — and what
//! Tools > Yog Installer opens. Installing anything is Yog Installer's job.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::RwLock;

use serde::{Deserialize, Serialize};
use substrate_lock::ReadWrite;
use substrate_process as process;
use tauri::State;
use yog_home::Home;
use yog_home::components::id;

use super::bindings::{Bindings, executable_dir};

/// Key of the Build options in the app-wide `state.json` (written by the
/// front end's global store; read here at startup).
pub const SETTINGS_KEY: &str = "build.settings";

/// Where Yog Installer is downloaded when this machine has none.
const INSTALLER_RELEASES: &str = "https://github.com/F000NKKK/Yog-Installer/releases/latest";

/// Tools > Options > Build.
#[derive(Clone, Debug, Default, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    /// Build for this computer's platform only (`YOG_TARGETS`) — the fast dev loop.
    pub host_only: bool,
    /// Build against this local `yog-api` crate (`YOG_API_PATH`) — empty: crates.io.
    pub yog_api_path: String,
}

#[derive(Default)]
pub struct ToolsState(RwLock<Settings>);

impl ToolsState {
    pub fn new(settings: Settings) -> Self {
        Self(RwLock::new(settings))
    }

    pub fn settings(&self) -> Settings {
        self.0.read_locked().clone()
    }
}

/// The Build options in `state.json` (the file `app_state_load` reads).
pub fn load_settings_from(state_file: &Path) -> Settings {
    std::fs::read_to_string(state_file)
        .ok()
        .and_then(|text| serde_json::from_str::<serde_json::Value>(&text).ok())
        .and_then(|value| value.get(SETTINGS_KEY).cloned())
        .and_then(|value| serde_json::from_value(value).ok())
        .unwrap_or_default()
}

/// The app's remembered state in its config dir (Tauri's is `<config>/<identifier>`).
pub fn default_state_file(identifier: &str) -> Option<PathBuf> {
    Some(
        dirs::config_dir()?
            .join(identifier)
            .join(substrate_state_json::APP_STATE_FILE),
    )
}

/// This computer's `yog build` platform tag (`linux-x86_64`, ...), if yog builds for it.
pub fn host_tag() -> Option<&'static str> {
    yog_ids::platform::host().map(|p| p.tag)
}

/// cargo's `bin/`: `$CARGO_HOME/bin`, else `~/.cargo/bin`.
fn cargo_bin() -> Option<PathBuf> {
    let home = std::env::var_os("CARGO_HOME")
        .map(PathBuf::from)
        .or_else(|| dirs::home_dir().map(|h| h.join(".cargo")));
    home.map(|h| h.join("bin"))
}

/// The folder of the zig Yog Installer installed, if it did.
fn installed_zig() -> Option<PathBuf> {
    Bindings::active()
        .ok()?
        .component(id::ZIG)
        .map(|c| c.path.clone())
}

fn recorded_tool_bin(id: &str) -> Option<PathBuf> {
    executable_dir(&Bindings::active().ok()?.component(id)?.path)
}

pub(crate) fn selected_rust_channel() -> Option<String> {
    Bindings::active().ok()?.rust_channel()
}

/// Rust analysis for a product-bound Yog CLI must use its ABI compiler, not
/// the highest independently installed Rust version.
pub(crate) fn lsp_rust_channel(cli: Option<&Path>) -> Result<Option<String>, String> {
    let bindings = Bindings::active()?;
    if !bindings.pinned(id::RUST_TOOLCHAIN) {
        return Ok(None);
    }
    let selected = bindings
        .rust_channel()
        .ok_or("Selected Rust toolchain is missing")?;
    match cli {
        Some(binary) => {
            let doctor = read_doctor(binary)
                .ok_or("Selected Yog CLI could not report its Rust toolchain")?;
            bindings.abi_channel(&doctor.rust_toolchain)
        }
        None if bindings.pinned("yog.cli") => {
            Err("Selected Yog CLI is missing. Repair it in Yog Installer.".into())
        }
        None => Ok(Some(selected)),
    }
}

/// Search the explicitly configured install root and recorded location before
/// the default Cargo home and desktop PATH. Re-read on each request so an
/// installation or repair takes effect without restarting the editor.
pub(super) fn tool_directories() -> Vec<PathBuf> {
    let tools = [
        "yog.cli",
        "cargo-zigbuild",
        "rust.toolchain",
        super::script_analyzer::COMPONENT,
        super::taplo::COMPONENT,
    ];
    let bindings = Bindings::active().ok();
    let pinned = |id| {
        bindings
            .as_ref()
            .is_some_and(|bindings| bindings.pinned(id))
    };
    let mut all: Vec<PathBuf> = tools
        .into_iter()
        .filter(|id| pinned(id))
        .filter_map(recorded_tool_bin)
        .chain(
            std::env::var_os("CARGO_INSTALL_ROOT")
                .map(PathBuf::from)
                .map(|p| p.join("bin")),
        )
        .chain(
            tools
                .into_iter()
                .filter(|id| !pinned(id))
                .filter_map(recorded_tool_bin),
        )
        .chain(cargo_bin())
        .chain(installed_zig())
        .collect();
    if let Some(path) = std::env::var_os("PATH") {
        all.extend(std::env::split_paths(&path));
    }
    let mut seen = std::collections::HashSet::new();
    all.retain(|p| seen.insert(p.clone()));
    all
}

/// `PATH` for direct CLI, language servers, Cargo and project workflows.
pub(super) fn joined_path() -> String {
    std::env::join_paths(tool_directories())
        .map(|p| p.to_string_lossy().into_owned())
        .unwrap_or_default()
}

/// `YOG_TARGETS` for a build: the project's own platforms (Project Properties
/// > Build), else just this computer's when "host only" is on, else every one.
pub fn yog_targets(settings: &Settings, project_targets: &[String]) -> Option<String> {
    if !project_targets.is_empty() {
        return Some(project_targets.join(","));
    }
    settings
        .host_only
        .then(|| host_tag().map(str::to_string))
        .flatten()
}

/// The environment of a `yog`/cargo process.
pub fn tool_env(settings: &Settings, project_targets: &[String]) -> HashMap<String, String> {
    let mut env = HashMap::from([("PATH".to_string(), joined_path())]);
    if let Some(channel) = selected_rust_channel() {
        env.insert("RUSTUP_TOOLCHAIN".into(), channel);
    }
    if let Some(targets) = yog_targets(settings, project_targets) {
        env.insert(yog_ids::env::TARGETS.into(), targets);
    }
    if !settings.yog_api_path.trim().is_empty() {
        env.insert(
            yog_ids::env::API_PATH.into(),
            settings.yog_api_path.trim().into(),
        );
    }
    env
}

/// The Build options into Yog IDLE's own environment, for what it starts
/// without [`tool_env`] (Run's `yog run`, terminals). Must run before any
/// other thread exists — first thing in `run()`.
pub fn apply_to_process_at_startup(identifier: &str, settings: &Settings) {
    // The channel-specific Tauri identifier is the application's own product
    // identity, independent of how the user started the process.
    let product = identifier.strip_prefix("dev.").unwrap_or(identifier);
    // SAFETY: this runs before any other thread exists, like the settings below.
    unsafe { std::env::set_var(yog_home::profile::PRODUCT_ENV, product) };

    for (key, value) in tool_env(settings, &[]) {
        // SAFETY: called at the very start of `run()`, before Tauri (or
        // anything else) has spawned a thread that could read the
        // environment concurrently.
        unsafe { std::env::set_var(key, value) };
    }
}

#[tauri::command]
pub fn tools_settings_set(state: State<'_, ToolsState>, settings: Settings) {
    *state.0.write_locked() = settings;
}

/// What Yog needs here and has: the CLI, a loader SDK (installed, or the
/// local patch's checkout), Yog Installer.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    pub yog: Option<String>,
    pub loader_sdk: Option<String>,
    pub installer: Option<String>,
    pub host_tag: Option<&'static str>,
    pub required_rust_toolchain: &'static str,
    pub cli_rust_toolchain: Option<String>,
    pub cli_version: Option<String>,
    pub cli_compatible: bool,
    pub rustc: Option<String>,
    pub rust_ready: bool,
    pub rust_analyzer: Option<String>,
    pub rust_source_ready: bool,
    pub script_analyzer_version: Option<String>,
    pub script_analyzer_compatible: bool,
    pub script_analyzer_error: Option<String>,
    pub profile_error: Option<String>,
    pub profile_revision: Option<String>,
}

pub(super) const REQUIRED_RUST: &str = env!("CARGO_PKG_RUST_VERSION");
/// Compatible CLI lines for the IDLE 2.x migration. Exact SDKs also require worker protocol 1.
pub(super) const REQUIRED_CLI: &str = ">=0.63.1, <0.65.0";
/// Independently installed Yog Script language server.
pub(super) const REQUIRED_SCRIPT_ANALYZER: &str = ">=0.1.4, <0.3.0";

#[derive(Deserialize)]
struct Doctor {
    cli_version: String,
    rust_toolchain: String,
    rustc: Option<String>,
}

fn read_doctor(binary: &Path) -> Option<Doctor> {
    let out = process::command(binary)
        .args(["tools", "doctor", "--json"])
        .env("PATH", joined_path())
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    serde_json::from_slice(&out.stdout).ok()
}

/// Old CLI releases can answer `--version` without supporting JSON doctor.
fn version_from_banner(stdout: &str) -> Option<String> {
    let line = stdout.lines().next()?.trim();
    let version = line.strip_prefix("yog ")?;
    (version.split('.').count() == 3 && stable_version(version)).then(|| version.to_owned())
}

pub(super) fn read_cli_version(binary: &Path) -> Option<String> {
    let out = process::command(binary)
        .arg("--version")
        .env("PATH", joined_path())
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    version_from_banner(std::str::from_utf8(&out.stdout).ok()?)
}

pub(super) fn stable_version(version: &str) -> bool {
    let parts: Vec<_> = version.split('.').collect();
    (2..=3).contains(&parts.len()) && parts.iter().all(|part| part.parse::<u32>().is_ok())
}

fn cli_compatible(doctor: Option<&Doctor>) -> bool {
    doctor.is_some_and(|d| {
        yog_home::version::meets(&d.cli_version, REQUIRED_CLI)
            && stable_version(&d.rust_toolchain)
            && yog_home::version::compare(&d.rust_toolchain, REQUIRED_RUST).is_ge()
    })
}

fn compiler_matches(line: &str, required: &str) -> bool {
    line.strip_prefix("rustc ")
        .and_then(|line| line.split_whitespace().next())
        .is_some_and(|version| {
            stable_version(version) && yog_home::version::compare(version, required).is_ge()
        })
}

fn rust_status(
    doctor: Option<&Doctor>,
    installed: Option<String>,
) -> (Option<String>, Option<String>, bool) {
    let selected = doctor.map(|d| d.rust_toolchain.clone());
    let channel = selected
        .as_deref()
        .filter(|v| stable_version(v) && yog_home::version::compare(v, REQUIRED_RUST).is_ge())
        .unwrap_or(REQUIRED_RUST);
    let compiler = doctor
        .filter(|_| selected.as_deref() == Some(channel))
        .and_then(|d| d.rustc.clone())
        .filter(|line| compiler_matches(line, channel))
        .or(installed);
    let ready = compiler
        .as_deref()
        .is_some_and(|line| compiler_matches(line, channel));
    (selected, compiler, ready)
}

pub(super) fn rustup_for_channel(channel: &str) -> Result<std::process::Command, String> {
    let bindings = Bindings::active()?;
    bindings.abi_channel(channel)?;
    let executable = if let Some(receipt) = bindings.component_version(id::RUST_TOOLCHAIN, channel)
    {
        let path = receipt
            .path
            .join(format!("rustup{}", std::env::consts::EXE_SUFFIX));
        if !super::bindings::executable(&path) {
            return Err(format!(
                "Selected Rust {channel} rustup is missing; repair the installation."
            ));
        }
        path
    } else if bindings.pinned(id::RUST_TOOLCHAIN) {
        return Err(format!(
            "Selected Rust {channel} is missing; repair the installation."
        ));
    } else {
        PathBuf::from("rustup")
    };
    let mut command = process::command(executable);
    command.env("PATH", joined_path());
    Ok(command)
}

fn installed_rust(channel: &str) -> Option<String> {
    let out = rustup_for_channel(channel)
        .ok()?
        .args(["run", channel, "rustc", "--version"])
        .env("PATH", joined_path())
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&out.stdout);
    text.lines()
        .next()
        .filter(|line| compiler_matches(line, channel))
        .map(str::to_owned)
}

/// Probe the exact environment inherited by the bundled Rust language server.
/// A compiler alone does not imply the analyzer or its standard library sources exist.
fn rust_lsp_output(channel: &str, program: &str, args: &[&str]) -> Option<String> {
    let output = rustup_for_channel(channel)
        .ok()?
        .args(["run", channel, program])
        .args(args)
        .output()
        .ok()?;
    if !output.status.success() {
        return None;
    }
    let text = std::str::from_utf8(&output.stdout).ok()?;
    text.lines()
        .next()
        .map(str::trim)
        .filter(|line| !line.is_empty())
        .map(str::to_owned)
}

fn rust_lsp_status(channel: &str) -> (Option<String>, bool) {
    // Do not invoke a missing Rustup toolchain; a status query must never install.
    if installed_rust(channel).is_none() {
        return (None, false);
    }
    let analyzer = rust_lsp_output(channel, "rust-analyzer", &["--version"])
        .filter(|line| line.starts_with("rust-analyzer "));
    let source = rust_lsp_output(channel, "rustc", &["--print", "sysroot"]).is_some_and(|root| {
        Path::new(&root)
            .join("lib/rustlib/src/rust/library/core/src/lib.rs")
            .is_file()
    });
    (analyzer, source)
}

pub fn status() -> Status {
    let home = Home::locate().ok();
    let resolver = home
        .as_ref()
        .and_then(|h| yog_home::targets::Resolver::new(h).ok());
    let installer = home
        .as_ref()
        .and_then(|h| h.components().ok())
        .and_then(|c| c.newest(id::INSTALLER).map(|i| i.path.clone()));
    let selected = crate::toolchain::cli::pinned_binary();
    let mut profile_error = selected.as_ref().err().cloned();
    let binary = match selected {
        Ok(Some(path)) => Some(path),
        Ok(None) => crate::toolchain::cli::binary(),
        Err(_) => None,
    };
    let doctor = binary.as_deref().and_then(read_doctor);
    if profile_error.is_none()
        && let Some(doctor) = &doctor
    {
        profile_error = Bindings::active()
            .and_then(|bindings| bindings.abi_channel(&doctor.rust_toolchain))
            .err();
    }
    // Show an older CLI's actual installed version, but do not infer
    // compatibility from the banner: that still requires a valid doctor.
    let cli_version = doctor
        .as_ref()
        .map(|d| d.cli_version.clone())
        .or_else(|| binary.as_deref().and_then(read_cli_version));
    let channel = doctor
        .as_ref()
        .map(|d| d.rust_toolchain.as_str())
        .filter(|v| stable_version(v) && yog_home::version::compare(v, REQUIRED_RUST).is_ge())
        .unwrap_or(REQUIRED_RUST);
    let installed = if doctor
        .as_ref()
        .and_then(|d| d.rustc.as_deref())
        .is_some_and(|line| compiler_matches(line, channel))
    {
        None
    } else {
        installed_rust(channel)
    };
    let (cli_rust_toolchain, rustc, rust_ready) = rust_status(doctor.as_ref(), installed);
    let (rust_analyzer, rust_source_ready) = rust_lsp_status(channel);
    let analyzer = super::script_analyzer::probe();
    let profile_revision = Bindings::active().ok().map(|bindings| {
        format!(
            "{}:{}",
            bindings.revision(),
            super::script_analyzer::revision(&analyzer)
        )
    });
    let script_analyzer_version = analyzer
        .as_ref()
        .ok()
        .and_then(Option::as_ref)
        .map(|selection| selection.version.clone());
    let script_analyzer_compatible = analyzer
        .as_ref()
        .ok()
        .and_then(Option::as_ref)
        .is_some_and(|selection| selection.compatible());
    let script_analyzer_error = analyzer.err();
    Status {
        yog: binary.map(|p| p.display().to_string()),
        cli_version,
        profile_error,
        profile_revision,
        script_analyzer_version,
        script_analyzer_compatible,
        script_analyzer_error,
        cli_compatible: cli_compatible(doctor.as_ref()),
        loader_sdk: resolver
            .and_then(|r| r.loader_sdk())
            .map(|p| p.display().to_string()),
        installer: installer.map(|p| p.display().to_string()),
        host_tag: host_tag(),
        required_rust_toolchain: REQUIRED_RUST,
        cli_rust_toolchain,
        rustc,
        rust_ready,
        rust_analyzer,
        rust_source_ready,
    }
}

#[tauri::command]
pub async fn tools_status() -> Result<Status, String> {
    tauri::async_runtime::spawn_blocking(status)
        .await
        .map_err(|error| error.to_string())
}

/// Starts Yog Installer — or, when this machine has none, opens the page
/// to download it from.
#[tauri::command]
pub fn open_installer() -> Result<(), String> {
    // A store it can't read (another version's) is no reason to stay shut:
    // the releases page then.
    let installer = Home::locate()
        .and_then(|home| home.components())
        .ok()
        .and_then(|c| c.newest(id::INSTALLER).map(|i| i.path.clone()));
    match installer.filter(|p| p.exists()) {
        Some(program) => process::start(&program),
        None => process::open_link(INSTALLER_RELEASES),
    }
    .map_err(|m| m.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn doctor(cli_version: &str, rust_toolchain: &str, rustc: Option<&str>) -> Doctor {
        Doctor {
            cli_version: cli_version.into(),
            rust_toolchain: rust_toolchain.into(),
            rustc: rustc.map(str::to_owned),
        }
    }

    #[test]
    fn legacy_cli_banner_reports_the_installed_version_only() {
        assert_eq!(
            version_from_banner("yog 0.57.1\n").as_deref(),
            Some("0.57.1")
        );
        assert_eq!(
            version_from_banner("yog 0.59.0\r\n").as_deref(),
            Some("0.59.0")
        );
        assert!(version_from_banner("cargo 0.59.0").is_none());
        assert!(version_from_banner("yog error").is_none());
        assert!(version_from_banner("yog 0.59").is_none());
        assert!(version_from_banner("yog 0.59.0 error").is_none());
        assert!(version_from_banner("yog").is_none());
        assert!(version_from_banner("yog 0.59.0-beta.1").is_none());
        // A banner alone never proves doctor/toolchain compatibility.
        assert!(!cli_compatible(None));
    }

    #[test]
    fn cli_compatibility_and_rust_installation_are_distinct() {
        let old = doctor("0.57.0", "1.99", Some("rustc 1.99.1"));
        assert!(!cli_compatible(Some(&old)));
        let (_, compiler, ready) = rust_status(Some(&old), Some("rustc 1.100.0".into()));
        assert_eq!(compiler.as_deref(), Some("rustc 1.100.0"));
        assert!(ready);

        let new = doctor("0.63.1", "1.100.0", Some("rustc 1.100.0"));
        assert!(cli_compatible(Some(&new)));
        assert!(rust_status(Some(&new), None).2);

        let missing = doctor("0.63.1", "1.100.0", None);
        assert!(cli_compatible(Some(&missing)));
        assert!(!rust_status(Some(&missing), None).2);
        assert!(rust_status(Some(&missing), Some("rustc 1.100.0".into())).2);
        assert!(!cli_compatible(None));
        assert!(rust_status(None, Some("rustc 1.100.0".into())).2);
    }

    #[test]
    fn incompatible_or_unstable_cli_is_not_ready() {
        assert!(!cli_compatible(Some(&doctor("0.58.1", "1.100.0", None))));
        assert!(!cli_compatible(Some(&doctor("0.60.0", "1.100.0", None))));
        assert!(!cli_compatible(Some(&doctor("0.61.0", "1.100.0", None))));
        assert!(!cli_compatible(Some(&doctor("0.63.0", "1.100.0", None))));
        assert!(cli_compatible(Some(&doctor("0.63.3", "1.100.0", None))));
        assert!(cli_compatible(Some(&doctor("0.64.0", "1.100.0", None))));
        assert!(!cli_compatible(Some(&doctor("0.65.0", "1.100.0", None))));
        assert!(!cli_compatible(Some(&doctor("0.63.1", "nightly", None))));
        let new = doctor("0.63.1", "1.100.0", Some("rustc 1.99.1"));
        assert!(cli_compatible(Some(&new)));
        assert!(!rust_status(Some(&new), None).2);
    }

    #[test]
    #[ignore = "requires rust-analyzer and rust-src in the pinned toolchain"]
    fn installed_rust_lsp_components_are_detected() {
        let (analyzer, source) = rust_lsp_status(REQUIRED_RUST);
        assert!(
            analyzer.is_some(),
            "rust-analyzer is not available in the pinned toolchain"
        );
        assert!(source, "rust-src is not available in the pinned sysroot");
    }

    #[test]
    #[ignore = "needs installed compatible yog-cli"]
    fn installed_cli_reports_its_real_identity() {
        let binary = crate::toolchain::cli::binary().expect("installed yog");
        let doctor = read_doctor(&binary).expect("working yog doctor");
        assert!(cli_compatible(Some(&doctor)));
    }
}
