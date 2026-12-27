//! Keep exact authored-source target keys aligned with filesystem moves.

use super::{table, table_mut, target};
use std::path::{Path, PathBuf};
use substrate_workspace_fs::{TextReplacement, dir, replace_text_batch};
use toml_edit::{DocumentMut, Item};
use yog_ids::{is_authored_script_path, project, script_manifest, sep};

/// Find the owning mod only for paths in its authored source tree. Never
/// inspect an ancestor manifest that the workspace boundary has not allowed.
fn owner(path: &Path, validate: &impl Fn(&Path) -> Result<(), String>) -> Option<PathBuf> {
    path.ancestors().skip(1).find_map(|root| {
        let relative = path.strip_prefix(root).ok()?;
        if relative.components().next()?.as_os_str() != project::SRC {
            return None;
        }
        let manifest = super::super::manifest::path(root);
        (validate(&manifest).is_ok() && manifest.is_file()).then(|| root.to_path_buf())
    })
}

fn relative(root: &Path, path: &Path) -> Result<String, String> {
    path.strip_prefix(root)
        .map_err(|_| "Source is outside the mod.".to_string())?
        .components()
        .map(|component| component.as_os_str().to_str())
        .collect::<Option<Vec<_>>>()
        .map(|parts| parts.join(sep::PATH))
        .ok_or_else(|| "The source path must be UTF-8.".to_string())
}

struct Manifest {
    path: PathBuf,
    before: String,
    doc: DocumentMut,
}

impl Manifest {
    fn open(root: &Path) -> Result<Self, String> {
        let path = super::super::manifest::path(root);
        let before =
            std::fs::read_to_string(&path).map_err(|e| format!("{}: {e}", path.display()))?;
        let doc = before
            .parse::<DocumentMut>()
            .map_err(|e| format!("{}: {e}", path.display()))?;
        Ok(Self { path, before, doc })
    }

    fn finish(self) -> Option<Edit> {
        let after = self.doc.to_string();
        (after != self.before).then_some(Edit {
            path: self.path,
            before: self.before,
            after,
        })
    }
}

struct Edit {
    path: PathBuf,
    before: String,
    after: String,
}

fn apply(edits: &[Edit], reverse: bool) -> Result<(), String> {
    if edits.is_empty() {
        return Ok(());
    }
    let changes = edits
        .iter()
        .map(|edit| {
            let (expected, replacement) = if reverse {
                (&edit.after, &edit.before)
            } else {
                (&edit.before, &edit.after)
            };
            TextReplacement {
                path: edit.path.clone(),
                expected: expected.clone(),
                replacement: replacement.clone(),
            }
        })
        .collect();
    replace_text_batch(changes).map_err(|e| e.to_string())
}

fn take_overrides(doc: &mut DocumentMut, from: &str) -> Result<Vec<(String, Item)>, String> {
    let script = table(doc.get(script_manifest::SECTION), script_manifest::SECTION)?;
    let Some(files) = table(
        script.and_then(|script| script.get(script_manifest::FILES)),
        script_manifest::FILES,
    )?
    else {
        return Ok(Vec::new());
    };
    let prefix = format!("{from}{}", sep::PATH);
    let keys = files
        .iter()
        .filter_map(|(key, item)| (key == from || key.starts_with(&prefix)).then_some((key, item)))
        .map(|(key, item)| {
            target(Some(item))?;
            Ok(key.to_string())
        })
        .collect::<Result<Vec<_>, String>>()?;
    if keys.is_empty() {
        return Ok(Vec::new());
    }
    let script = table_mut(doc.as_table_mut(), script_manifest::SECTION)?;
    let files = table_mut(script, script_manifest::FILES)?;
    Ok(keys
        .into_iter()
        .filter_map(|key| {
            let suffix = key[from.len()..].to_string();
            files.remove(&key).map(|item| (suffix, item))
        })
        .collect())
}

fn put_overrides(
    doc: &mut DocumentMut,
    to: &str,
    overrides: Vec<(String, Item)>,
) -> Result<(), String> {
    let moves: Vec<_> = overrides
        .into_iter()
        .map(|(suffix, item)| (format!("{to}{suffix}"), item))
        .filter(|(key, _)| is_authored_script_path(key))
        .collect();
    if moves.is_empty() {
        return Ok(());
    }
    let script = table_mut(doc.as_table_mut(), script_manifest::SECTION)?;
    let files = table_mut(script, script_manifest::FILES)?;
    for (key, item) in moves {
        if files.contains_key(&key) {
            return Err(format!("A compilation target already exists for '{key}'."));
        }
        files.insert(&key, item);
    }
    Ok(())
}

fn plan(
    from: &Path,
    to: Option<&Path>,
    validate: &impl Fn(&Path) -> Result<(), String>,
) -> Result<Vec<Edit>, String> {
    let Some(root) = owner(from, validate) else {
        return Ok(Vec::new());
    };
    let source_path = relative(&root, from)?;
    // Renaming unrelated Rust, Java and asset files cannot affect a valid
    // script target key. Folder moves still consider all descendant sources.
    if from.is_file() && !is_authored_script_path(&source_path) {
        return Ok(Vec::new());
    }
    let mut source = Manifest::open(&root)?;
    let overrides = take_overrides(&mut source.doc, &source_path)?;
    if overrides.is_empty() {
        return Ok(Vec::new());
    }
    let mut destination = None;
    if let Some(to) = to
        && let Some(new_root) = owner(to, validate)
    {
        let new_path = relative(&new_root, to)?;
        if new_root == root {
            put_overrides(&mut source.doc, &new_path, overrides)?;
        } else {
            let mut manifest = Manifest::open(&new_root)?;
            put_overrides(&mut manifest.doc, &new_path, overrides)?;
            destination = Some(manifest);
        }
    }
    Ok(source
        .finish()
        .into_iter()
        .chain(destination.and_then(Manifest::finish))
        .collect())
}

/// The underlying exclusive filesystem move is unchanged. If a checked
/// manifest write fails after the move, return the original path before
/// reporting failure to the LSP/Explorer.
pub(crate) fn rename(
    from: &Path,
    to: &Path,
    validate: impl Fn(&Path) -> Result<(), String>,
) -> Result<(), String> {
    validate(from)?;
    validate(to)?;
    let edits = plan(from, Some(to), &validate)?;
    dir::rename(from, to).map_err(|e| format!("{}: {e}", from.display()))?;
    if let Err(error) = apply(&edits, false) {
        return match dir::rename(to, from) {
            Ok(()) => Err(error),
            Err(rollback) => Err(format!(
                "{error}; could not restore {} from {}: {rollback}",
                from.display(),
                to.display()
            )),
        };
    }
    Ok(())
}

/// Remove the keys before the user-confirmed deletion, and restore them
/// if the filesystem reports an error. A rejected manifest edit leaves
/// the source untouched.
pub(crate) fn remove(
    path: &Path,
    validate: impl Fn(&Path) -> Result<(), String>,
) -> Result<(), String> {
    validate(path)?;
    let edits = plan(path, None, &validate)?;
    apply(&edits, false)?;
    if let Err(error) = dir::remove(path) {
        return match apply(&edits, true) {
            Ok(()) => Err(format!("{}: {error}", path.display())),
            Err(rollback) => Err(format!(
                "{}: {error}; could not restore compilation target settings: {rollback}",
                path.display()
            )),
        };
    }
    Ok(())
}

#[cfg(test)]
mod tests;
