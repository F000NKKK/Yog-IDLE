//! The machine's explicit overrides. Only Yog home's local.toml is touched;
//! the editor and form share the same source, not a second settings store.

use std::collections::BTreeMap;
use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use substrate_lock::Locked;

use serde::{Deserialize, Serialize};
use substrate_workspace_fs::{TextReplacement, create_text_new, replace_text_batch};
use toml_edit::{Array, DocumentMut, Item, Table, TableLike, Value};
use yog_home::Home;

use crate::Workspace;

static EDIT_LOCK: Mutex<()> = Mutex::new(());

const INITIAL: &str = "# Machine-local Yog overrides. Uncomment only what you need.\n\
# [sdk]\n# loader = \"/path/to/Yog-Mod-Loader\"\n\n\
# [java]\n# 17 = \"/path/to/jdk-17\"\n# 21 = \"/path/to/jdk-21\"\n# 25 = \"/path/to/jdk-25\"\n\n\
# [launch]\n# env = [\"__NV_PRIME_RENDER_OFFLOAD=1\", \"__GLX_VENDOR_LIBRARY_NAME=nvidia\"]\n";

/// Initialize only when the file is absent. The exclusive creation handles
/// an editor or another process racing the first open without truncating it.
fn ensure_file(home: &Home) -> Result<PathBuf, String> {
    let path = home.local_file();
    let error = |e: std::io::Error| format!("{}: {e}", path.display());
    if let Err(e) = fs::symlink_metadata(&path) {
        if e.kind() != ErrorKind::NotFound {
            return Err(error(e));
        }
        fs::create_dir_all(home.root()).map_err(error)?;
        if let Err(e) = create_text_new(&path, INITIAL)
            && e.source.kind() != ErrorKind::AlreadyExists
        {
            return Err(e.to_string());
        }
    }
    let metadata = fs::symlink_metadata(&path).map_err(error)?;
    if !metadata.file_type().is_file() {
        return Err(format!("{} is not a regular file", path.display()));
    }
    Ok(path)
}

/// Called only when the user explicitly opens the machine patch. Admit the
/// one file (not the entire Yog home) so the ordinary editor can save it.
pub(crate) fn open(home: &Home, workspace: &Workspace) -> Result<String, String> {
    let path = ensure_file(home)?;
    workspace.allow(&path).map_err(|e| e.to_string())?;
    Ok(path.display().to_string())
}

#[derive(Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct LocalConfig {
    loader_sdk: String,
    java: BTreeMap<u32, String>,
    launch_env: Vec<String>,
}

/// A form commits one field, checking its expected value against the
/// latest document so an external edit to that field isn't lost.
#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub(crate) enum Override {
    Loader {
        expected: String,
        value: String,
    },
    Jdk {
        major: u32,
        expected: String,
        value: String,
    },
    LaunchEnv {
        expected: Vec<String>,
        value: Vec<String>,
    },
}

struct LocalPatch {
    path: PathBuf,
    original: String,
    doc: DocumentMut,
}

impl LocalPatch {
    fn load(home: &Home) -> Result<Self, String> {
        let path = ensure_file(home)?;
        let original = fs::read_to_string(&path).map_err(|e| format!("{}: {e}", path.display()))?;
        let doc = original
            .parse::<DocumentMut>()
            .map_err(|e| format!("{}: {e}", path.display()))?;
        Ok(Self {
            path,
            original,
            doc,
        })
    }

    fn table(&self, name: &str) -> Result<Option<&dyn TableLike>, String> {
        self.doc
            .get(name)
            .map(|item| {
                item.as_table_like()
                    .ok_or_else(|| format!("[{name}] must be a table"))
            })
            .transpose()
    }

    fn settings(&self) -> Result<LocalConfig, String> {
        let loader_sdk = read_path(self.table("sdk")?, "loader")?;
        let mut java = BTreeMap::new();
        if let Some(table) = self.table("java")? {
            for (key, item) in table.iter() {
                let major = key
                    .parse::<u32>()
                    .map_err(|_| format!("[java]: {key} is not a Java version"))?;
                let path = item
                    .as_str()
                    .ok_or_else(|| format!("[java].{key} must be a path string"))?;
                java.insert(major, path.to_string());
            }
        }
        let launch_env = match self.table("launch")?.and_then(|table| table.get("env")) {
            None => Vec::new(),
            Some(item) => item
                .as_array()
                .ok_or("[launch].env must be an array")?
                .iter()
                .map(|value| {
                    value
                        .as_str()
                        .map(str::to_string)
                        .ok_or_else(|| "[launch].env entries must be strings".to_string())
                })
                .collect::<Result<Vec<_>, _>>()?,
        };
        Ok(LocalConfig {
            loader_sdk,
            java,
            launch_env,
        })
    }

    fn put(&mut self, section: &str, key: &str, value: Option<Value>) -> Result<(), String> {
        if self.doc.get(section).is_none() {
            if value.is_none() {
                return Ok(());
            }
            self.doc.insert(section, Item::Table(Table::new()));
        }
        let table = self.doc[section]
            .as_table_like_mut()
            .ok_or_else(|| format!("[{section}] must be a table"))?;
        match value {
            Some(mut value) => {
                if let Some(old) = table.get(key).and_then(Item::as_value) {
                    *value.decor_mut() = old.decor().clone();
                }
                table.insert(key, Item::Value(value));
            }
            None => {
                table.remove(key);
            }
        }
        Ok(())
    }

    fn apply(&mut self, home: &Home, change: Override) -> Result<(), String> {
        let current = self.settings()?;
        match change {
            Override::Loader { expected, value } => {
                expect(&current.loader_sdk, &expected)?;
                let value = nonempty_path(&value);
                if let Some(path) = value.as_deref() {
                    let resolved = home.resolve(path);
                    if !resolved.is_dir() {
                        return Err(format!(
                            "Loader SDK is not a directory: {}",
                            resolved.display()
                        ));
                    }
                }
                self.put("sdk", "loader", value.map(Value::from))
            }
            Override::Jdk {
                major,
                expected,
                value,
            } => {
                if major == 0 {
                    return Err("Java major version must be positive".into());
                }
                expect(
                    current.java.get(&major).map_or("", String::as_str),
                    &expected,
                )?;
                let value = nonempty_path(&value);
                if let Some(path) = value.as_deref() {
                    validate_jdk(&home.resolve(path))?;
                }
                self.put("java", &major.to_string(), value.map(Value::from))
            }
            Override::LaunchEnv { expected, value } => {
                expect(&current.launch_env, &expected)?;
                for entry in &value {
                    if !entry
                        .split_once('=')
                        .is_some_and(|(key, _)| !key.is_empty() && !key.contains('\0'))
                        || entry.contains('\0')
                    {
                        return Err("Launch environment entries must be KEY=VALUE pairs".into());
                    }
                }
                self.put(
                    "launch",
                    "env",
                    (!value.is_empty())
                        .then(|| Value::Array(value.iter().map(String::as_str).collect::<Array>())),
                )
            }
        }
    }

    fn commit(self) -> Result<LocalConfig, String> {
        let result = self.settings()?;
        replace_text_batch(vec![TextReplacement {
            path: self.path,
            expected: self.original,
            replacement: self.doc.to_string(),
        }])
        .map_err(|e| e.to_string())?;
        Ok(result)
    }
}

fn read_path(table: Option<&dyn TableLike>, key: &str) -> Result<String, String> {
    match table.and_then(|table| table.get(key)) {
        Some(value) => value
            .as_str()
            .map(str::to_string)
            .ok_or_else(|| format!("{key} must be a path string")),
        None => Ok(String::new()),
    }
}

fn nonempty_path(value: &str) -> Option<String> {
    let trimmed = value.trim();
    (!trimmed.is_empty()).then(|| trimmed.to_string())
}

fn expect<T: PartialEq + ?Sized>(actual: &T, expected: &T) -> Result<(), String> {
    if actual == expected {
        Ok(())
    } else {
        Err("local.toml changed; reload settings before editing".into())
    }
}

fn validate_jdk(path: &Path) -> Result<(), String> {
    let bin = path.join("bin");
    for tool in ["java", "javac"] {
        if !bin
            .join(format!("{tool}{}", std::env::consts::EXE_SUFFIX))
            .is_file()
        {
            return Err(format!(
                "{} is not a JDK home (missing bin/{tool}{})",
                path.display(),
                std::env::consts::EXE_SUFFIX
            ));
        }
    }
    Ok(())
}

pub(crate) fn read(home: &Home) -> Result<LocalConfig, String> {
    LocalPatch::load(home)?.settings()
}

pub(crate) fn set(home: &Home, change: Override) -> Result<LocalConfig, String> {
    let _guard = EDIT_LOCK.locked();
    let mut patch = LocalPatch::load(home)?;
    patch.apply(home, change)?;
    patch.commit()
}

#[cfg(test)]
#[path = "local_config_tests.rs"]
mod tests;
