//! The compiler's authored-file targets, edited in the project's manifest.

use std::path::Path;

use serde::Serialize;
use toml_edit::{DocumentMut, Item, Table, TableLike, Value};
use yog_ids::{script_manifest, script_target};

pub(crate) mod path_changes;

#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct TargetSelection {
    project_default: String,
    override_target: Option<String>,
}

/// The exact name the compiler uses for its authored source, regardless of
/// the host's path separator. A symlink cannot name an out-of-project file.
fn authored_path(root: &Path, file: &Path) -> Result<String, String> {
    let root = root.canonicalize().map_err(|e| e.to_string())?;
    if !file.is_file() || file.is_symlink() {
        return Err("The compilation target belongs to an authored Yog Script file.".into());
    }
    let canonical = file.canonicalize().map_err(|e| e.to_string())?;
    let relative = canonical
        .strip_prefix(&root)
        .map_err(|_| "The file is outside the project.")?;
    let relative = relative
        .components()
        .map(|c| c.as_os_str().to_str())
        .collect::<Option<Vec<_>>>()
        .ok_or("The source path must be UTF-8.")?
        .join(yog_ids::sep::PATH);
    if !yog_ids::is_authored_script_path(&relative) {
        return Err("The compilation target belongs to an authored Yog Script file.".into());
    }
    Ok(relative)
}

fn table<'a>(item: Option<&'a Item>, name: &str) -> Result<Option<&'a dyn TableLike>, String> {
    item.map(|item| {
        item.as_table_like()
            .ok_or_else(|| format!("[{name}] isn't a table"))
    })
    .transpose()
}

fn target(item: Option<&Item>) -> Result<Option<String>, String> {
    item.map(|item| {
        let value = item.as_str().ok_or("A compilation target must be text.")?;
        validate(value)?;
        Ok(value.to_string())
    })
    .transpose()
}

fn validate(value: &str) -> Result<(), String> {
    if !script_target::ALL_VALUES.contains(&value) {
        return Err(format!("Unknown compilation target '{value}'."));
    }
    Ok(())
}

fn selection(doc: &DocumentMut, file: Option<&str>) -> Result<TargetSelection, String> {
    let script = table(doc.get(script_manifest::SECTION), script_manifest::SECTION)?;
    let default = target(script.and_then(|t| t.get(script_manifest::TARGET)))?;
    let project_default = default
        .clone()
        .unwrap_or_else(|| script_manifest::DEFAULT_TARGET.to_string());
    let override_target = match file {
        None => default,
        Some(file) => {
            let files = table(
                script.and_then(|t| t.get(script_manifest::FILES)),
                script_manifest::FILES,
            )?;
            target(files.and_then(|t| t.get(file)))?
        }
    };
    Ok(TargetSelection {
        project_default,
        override_target,
    })
}

/// Create the missing table only when a value actually needs it.
fn table_mut<'a>(
    parent: &'a mut dyn TableLike,
    key: &str,
) -> Result<&'a mut dyn TableLike, String> {
    if !parent.contains_key(key) {
        let mut table = Table::new();
        table.set_implicit(true);
        parent.insert(key, Item::Table(table));
    }
    parent
        .get_mut(key)
        .and_then(Item::as_table_like_mut)
        .ok_or_else(|| format!("[{key}] isn't a table"))
}

fn change(doc: &mut DocumentMut, file: Option<&str>, value: Option<&str>) -> Result<(), String> {
    if let Some(value) = value {
        validate(value)?;
    }
    // Refuse to overwrite malformed tables/targets and skip removing an absent value.
    let previous = selection(doc, file)?;
    if previous.override_target.as_deref() == value {
        return Ok(());
    }
    let script = table_mut(doc.as_table_mut(), script_manifest::SECTION)?;
    let (parent, key) = if let Some(file) = file {
        (table_mut(script, script_manifest::FILES)?, file)
    } else {
        (script, script_manifest::TARGET)
    };
    match value {
        None => {
            parent.remove(key);
        }
        Some(value) => {
            let mut item = Value::from(value);
            if let Some(old) = parent.get(key).and_then(Item::as_value) {
                *item.decor_mut() = old.decor().clone();
            }
            parent.insert(key, Item::Value(item));
        }
    }
    Ok(())
}

pub(crate) fn read(root: &Path, path: Option<&Path>) -> Result<TargetSelection, String> {
    let file = path.map(|path| authored_path(root, path)).transpose()?;
    let doc = super::properties::load(&super::manifest::path(root))?;
    selection(&doc, file.as_deref())
}

pub(crate) fn set(
    root: &Path,
    path: Option<&Path>,
    value: Option<&str>,
) -> Result<TargetSelection, String> {
    let file = path.map(|path| authored_path(root, path)).transpose()?;
    let manifest = super::manifest::path(root);
    let mut doc = super::properties::load(&manifest)?;
    let before = doc.to_string();
    change(&mut doc, file.as_deref(), value)?;
    let after = doc.to_string();
    if before != after {
        substrate_workspace_fs::replace_text_batch(vec![substrate_workspace_fs::TextReplacement {
            path: manifest,
            expected: before,
            replacement: after,
        }])
        .map_err(|e| e.to_string())?;
    }
    selection(&doc, file.as_deref())
}

#[cfg(test)]
mod tests;
