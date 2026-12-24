//! Saved SDK declaration only. The Yog launcher resolves and verifies actual
//! SDK installation receipts; this lightweight identity is for workspace
//! refresh and must not start a build or a language server.

use serde::Serialize;
use std::path::Path;

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub(crate) enum ManifestSdk {
    Default,
    Selected { version: String },
    Invalid,
}

impl ManifestSdk {
    /// Missing manifest means a normal non-SDK workspace. Invalid TOML
    /// remains an error so an editor can retain its last valid identity
    /// during a partial save instead of switching to the default SDK.
    pub(crate) fn read(root: &Path) -> Result<Self, String> {
        let path = super::manifest::path(root);
        let source = match std::fs::read_to_string(path) {
            Ok(source) => source,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(Self::Default),
            Err(error) => return Err(error.to_string()),
        };
        Self::parse(&source)
    }

    fn parse(source: &str) -> Result<Self, String> {
        let manifest: toml::Value =
            toml::from_str(source).map_err(|error| format!("Invalid yog.toml: {error}"))?;
        let Some(sdk) = manifest.get("sdk") else {
            return Ok(Self::Default);
        };
        Ok(match sdk.get("version").and_then(toml::Value::as_str) {
            Some(version) => Self::Selected {
                version: version.to_owned(),
            },
            None => Self::Invalid,
        })
    }

    pub(crate) fn declared(&self) -> bool {
        !matches!(self, Self::Default)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sdk_identity_ignores_comments_other_tables_and_dotted_syntax() {
        let first = ManifestSdk::parse("[mod]\nid='probe'\n[sdk]\nversion='1.0.0'\n").unwrap();
        let same = ManifestSdk::parse(
            "# A different manifest\nsdk.version = '1.0.0'\n[mod]\nid='changed'\n",
        )
        .unwrap();
        assert_eq!(first, same);
        assert_ne!(first, ManifestSdk::parse("[sdk]\nversion='2.0.0'").unwrap());
        assert_eq!(
            ManifestSdk::parse("[sdk]\nversion=12").unwrap(),
            ManifestSdk::Invalid
        );
        assert_eq!(
            ManifestSdk::parse("[mod]\nid='probe'").unwrap(),
            ManifestSdk::Default
        );
        assert!(ManifestSdk::parse("[sdk\nversion='1.0.0'").is_err());
    }
    #[test]
    fn read_saved_manifest_distinguishes_removal_from_parse_failure() {
        let root = std::env::temp_dir().join(format!(
            "idle-sdk-selection-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        std::fs::create_dir(&root).unwrap();
        struct Cleanup(std::path::PathBuf);
        impl Drop for Cleanup {
            fn drop(&mut self) {
                let _ = std::fs::remove_dir_all(&self.0);
            }
        }
        let _cleanup = Cleanup(root.clone());
        let manifest = super::super::manifest::path(&root);
        assert_eq!(ManifestSdk::read(&root).unwrap(), ManifestSdk::Default);
        std::fs::write(&manifest, "[sdk]\nversion='1.0.0'").unwrap();
        assert_eq!(
            ManifestSdk::read(&root).unwrap(),
            ManifestSdk::Selected {
                version: "1.0.0".into()
            }
        );
        std::fs::write(&manifest, "[sdk\nversion='2.0.0'").unwrap();
        assert!(ManifestSdk::read(&root).is_err());
        std::fs::write(&manifest, "[sdk]\nversion='2.0.0'").unwrap();
        assert_eq!(
            ManifestSdk::read(&root).unwrap(),
            ManifestSdk::Selected {
                version: "2.0.0".into()
            }
        );
        std::fs::write(&manifest, "sdk = 1").unwrap();
        assert_eq!(ManifestSdk::read(&root).unwrap(), ManifestSdk::Invalid);
        std::fs::remove_file(manifest).unwrap();
        assert_eq!(ManifestSdk::read(&root).unwrap(), ManifestSdk::Default);
    }
}
