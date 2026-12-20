//! Built-in registrations; the editor only starts them for a trusted workspace.
use serde_json::json;
use substrate_lsp_domain::{Language, Languages, ServerDefinition};

fn registration(id: &str, extensions: &[&str], server: ServerDefinition) -> Language {
    Language {
        id: id.into(),
        extensions: extensions.iter().map(ToString::to_string).collect(),
        file_names: Vec::new(),
        server: Some(server),
    }
}

pub(crate) fn definitions() -> Languages {
    let mut rust = ServerDefinition::new("rust-analyzer");
    rust.initialization_options = Some(json!({
        "checkOnSave": false,
        "cargo": { "buildScripts": { "enable": false } },
        "procMacro": { "enable": false }
    }));

    let mut yaml = ServerDefinition::new("yaml-language-server");
    yaml.args.push("--stdio".into());

    let mut toml = ServerDefinition::new("taplo");
    toml.args = vec!["lsp".into(), "stdio".into()];

    let mut xml = ServerDefinition::new("lemminx");
    xml.initialization_options = Some(json!({
        "settings": { "xml": {
            "downloadExternalResources": { "enabled": false },
            "validation": { "resolveExternalEntities": false }
        } }
    }));

    Languages::new(vec![
        registration("rust", &["rs"], rust),
        registration("yaml", &["yml", "yaml"], yaml),
        registration("toml", &["toml"], toml),
        registration("xml", &["xml", "xsd"], xml),
    ])
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::Path;

    #[test]
    fn standard_xml_uses_lemminx_but_yog_ui_keeps_its_own_vocabulary() {
        let catalog = definitions();
        for path in ["catalog.xml", "schema.XSD"] {
            let language = catalog.for_path(Path::new(path)).unwrap();
            let server = language.server.as_ref().unwrap();
            assert_eq!(language.id, "xml");
            assert_eq!(server.command, "lemminx");
            assert!(!server.initialization_options.as_ref().unwrap()
                ["settings"]["xml"]["downloadExternalResources"]["enabled"].as_bool().unwrap());
        }
        assert!(catalog.for_path(Path::new("screen.yui")).is_none());
    }

    #[test]
    fn cargo_manifest_and_generic_toml_use_the_same_server() {
        let catalog = definitions();
        for path in ["Cargo.toml", "nested/project.TOML"] {
            let language = catalog.for_path(Path::new(path)).unwrap();
            let server = language.server.as_ref().unwrap();
            assert_eq!(language.id, "toml");
            assert_eq!(server.command, "taplo");
            assert_eq!(server.args, ["lsp", "stdio"]);
        }
        assert!(catalog.for_path(Path::new("Cargo.lock")).is_none());
    }

    #[test]
    fn both_yaml_extensions_select_the_same_stdio_server() {
        let catalog = definitions();
        for path in ["ci.YML", "nested/config.yaml"] {
            let language = catalog.for_path(Path::new(path)).unwrap();
            let server = language.server.as_ref().unwrap();
            assert_eq!(language.id, "yaml");
            assert_eq!(server.command, "yaml-language-server");
            assert_eq!(server.args, ["--stdio"]);
        }
        let rust = catalog.find("rust").unwrap().server.as_ref().unwrap();
        assert_eq!(
            rust.initialization_options.as_ref().unwrap()["checkOnSave"],
            false
        );
        assert!(catalog.for_path(Path::new("data.json")).is_none());
    }
}
