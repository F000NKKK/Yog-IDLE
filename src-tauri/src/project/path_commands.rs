//! Paths as Yog IDLE inspects them (Properties), the workspace check its
//! commands share, and the mod's manifest fields. Folders and files
//! themselves are Substrate's (`tauri-plugin-substrate`, feature `fs`).

use crate::*;

/// `Ok` when `path` is in the workspace.
pub(crate) fn validate_within_roots(state: &Workspace, path: &Path) -> Result<(), String> {
    state.check(path).map_err(|m| m.to_string())
}

/// Size, timestamps, read-only flag (and, for a folder, its item count and
/// whether it's a mod project) — for the Properties window. Like
/// `file_read`, any path may be inspected; changing it is what stays
/// confined to the open project.
#[tauri::command]
pub(crate) fn path_info(path: String) -> Result<crate::project::properties::PathInfo, String> {
    crate::project::properties::path_info(Path::new(&path))
}

#[tauri::command]
pub(crate) fn path_set_readonly(
    state: State<Workspace>,
    path: String,
    read_only: bool,
) -> Result<(), String> {
    let target = PathBuf::from(&path);
    validate_within_roots(&state, &target)?;
    crate::project::properties::set_read_only(&target, read_only)
}

/// A mod project's `yog.toml` `[mod]` fields, for the Properties window.
#[tauri::command]
pub(crate) fn mod_manifest_read(
    project_root: String,
) -> Result<crate::project::properties::ManifestOut, String> {
    crate::project::properties::read_manifest(Path::new(&project_root))
}

/// Edits one `yog.toml` `[mod]` field in place (formatting preserved) —
/// resolves the manifest as it now reads.
#[tauri::command]
pub(crate) fn mod_manifest_set(
    state: State<Workspace>,
    project_root: String,
    key: String,
    value: crate::project::properties::FieldValue,
) -> Result<crate::project::properties::ManifestOut, String> {
    let root = PathBuf::from(&project_root);
    validate_within_roots(&state, &crate::project::manifest::path(&root))?;
    crate::project::properties::set_manifest_field(&root, &key, value)
}

/// Reads a project's default or an authored file's exact script target.
#[tauri::command]
pub(crate) fn script_target_read(
    state: State<Workspace>,
    project_root: String,
    path: Option<String>,
) -> Result<super::script_targets::TargetSelection, String> {
    let root = Path::new(&project_root);
    validate_within_roots(&state, &super::manifest::path(root))?;
    if let Some(path) = path.as_deref() {
        validate_within_roots(&state, Path::new(path))?;
    }
    super::script_targets::read(root, path.as_deref().map(Path::new))
}

/// Stores an explicit target, or removes the override to inherit Default.
#[tauri::command]
pub(crate) fn script_target_set(
    state: State<Workspace>,
    project_root: String,
    path: Option<String>,
    target: Option<String>,
) -> Result<super::script_targets::TargetSelection, String> {
    let root = Path::new(&project_root);
    validate_within_roots(&state, &super::manifest::path(root))?;
    if let Some(path) = path.as_deref() {
        validate_within_roots(&state, Path::new(path))?;
    }
    super::script_targets::set(root, path.as_deref().map(Path::new), target.as_deref())
}

/// Exclusive filesystem move, including any exact source target keys.
#[tauri::command]
pub(crate) fn path_rename(state: State<Workspace>, from: String, to: String) -> Result<(), String> {
    super::script_targets::path_changes::rename(Path::new(&from), Path::new(&to), |path| {
        validate_within_roots(&state, path)
    })
}

/// Remove the confirmed entry and its source target overrides.
#[tauri::command]
pub(crate) fn path_remove(state: State<Workspace>, path: String) -> Result<(), String> {
    super::script_targets::path_changes::remove(Path::new(&path), |path| {
        validate_within_roots(&state, path)
    })
}
