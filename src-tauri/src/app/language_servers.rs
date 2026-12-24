//! The bundled catalog passed to Substrate's shared language server host.

use substrate_lsp_domain::{Languages, LspError};

pub(crate) fn definitions() -> Result<Languages, LspError> {
    substrate_lsp_toml::parse_languages(include_str!("../../language-servers.toml"))
}

/// The trusted catalog routes only product tools through the same IDLE
/// executable's child-process mode. It resolves the fresh selection for each
/// startup, so a failed session can recover after a component is repaired.
pub(crate) fn runtime_definitions() -> Result<Languages, LspError> {
    let host = crate::toolchain::dispatch::host().map_err(|error| LspError::InvalidList {
        reason: error.to_string(),
    })?;
    Ok(bind_runtime(definitions()?, &host))
}

fn bind_runtime(catalog: Languages, host: &std::path::Path) -> Languages {
    let route = |program: &mut String, args: &mut Vec<String>| {
        if program == yog_ids::program::CLI
            || program == crate::toolchain::dispatch::ANALYZER
            || program == crate::toolchain::taplo::PROGRAM
        {
            let tool = std::mem::replace(program, host.to_string_lossy().into_owned());
            args.splice(0..0, [crate::toolchain::dispatch::FLAG.into(), tool]);
        }
    };
    let mut languages = catalog.all().to_vec();
    for language in &mut languages {
        let Some(server) = &mut language.server else {
            continue;
        };
        route(&mut server.command, &mut server.args);
        if let Some(preparation) = &mut server.preparation {
            route(&mut preparation.command, &mut preparation.args);
        }
    }
    Languages::new(languages)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::Path;

    #[test]
    fn product_tool_routes_are_resolved_at_each_launch() {
        let path = std::env::temp_dir().join("selected/yog-idle");
        let catalog = bind_runtime(definitions().unwrap(), &path);
        let script = catalog.find("yog-script").unwrap().server.as_ref().unwrap();
        assert_eq!(script.command, path.to_string_lossy());
        assert_eq!(
            script.args,
            ["--yog-profile-tool", "yog", "services", "lsp"]
        );
        let rust = catalog.find("rust").unwrap().server.as_ref().unwrap();
        let prepare = rust.preparation.as_ref().unwrap();
        assert_eq!(prepare.command, path.to_string_lossy());
        assert_eq!(
            prepare.args,
            [
                "--yog-profile-tool",
                "yog",
                "generate",
                "workspace",
                "--json"
            ]
        );
        assert_eq!(rust.args, ["--yog-profile-tool", "rust-analyzer"]);
        let toml = catalog.find("toml").unwrap().server.as_ref().unwrap();
        assert_eq!(toml.command, path.to_string_lossy());
        assert_eq!(toml.args, ["--yog-profile-tool", "taplo", "lsp", "stdio"]);
        assert_eq!(
            catalog
                .find("xml")
                .unwrap()
                .server
                .as_ref()
                .unwrap()
                .command,
            "lemminx"
        );
    }

    #[test]
    fn script_uses_the_same_stdio_catalog_as_other_languages() {
        let catalog = definitions().unwrap();
        let language = catalog.for_path(Path::new("source.YS")).unwrap();
        assert_eq!(language.id, "yog-script");
        let server = language.server.as_ref().unwrap();
        assert_eq!(server.command, "yog");
        assert_eq!(server.args, ["services", "lsp"]);
    }

    #[test]
    fn rust_analyzer_uses_the_yog_toolchain_not_the_rustup_default() {
        let catalog = definitions().unwrap();
        let rust = catalog.find("rust").unwrap().server.as_ref().unwrap();
        assert_eq!(
            rust.env.get("RUSTUP_TOOLCHAIN").map(String::as_str),
            Some(env!("CARGO_PKG_RUST_VERSION"))
        );
        let options = rust.initialization_options.as_ref().unwrap();
        let search = &options["workspace"]["symbol"]["search"];
        assert_eq!(search["kind"], "all_symbols");
        assert_eq!(search["scope"], "workspace");
        // Disabling these produces "proc-macro expansion is disabled"
        // diagnostics for ordinary derives and hides generated declarations.
        assert_eq!(options["cargo"]["buildScripts"]["enable"], true);
        assert_eq!(options["procMacro"]["enable"], true);
    }

    #[test]
    fn rust_workspace_preparation_is_declared_in_the_catalog() {
        let catalog = definitions().unwrap();
        let rust = catalog.find("rust").unwrap().server.as_ref().unwrap();
        let preparation = rust.preparation.as_ref().unwrap();
        assert_eq!(preparation.marker, "yog.toml");
        assert_eq!(preparation.command, "yog");
        assert_eq!(preparation.args, ["generate", "workspace", "--json"]);
        assert_eq!(preparation.result_field, "manifestPath");
        assert_eq!(preparation.initialization_array, "linkedProjects");
        assert_eq!(preparation.timeout_ms, 30_000);
        assert!(preparation.is_valid());
    }

    #[test]
    fn catalog_can_register_another_format_without_application_logic() {
        let catalog = substrate_lsp_toml::parse_languages(&format!(
            "{}\n[language.example]\nextensions = [\"example\"]\nserver = {{ command = \"example-lsp\" }}",
            include_str!("../../language-servers.toml")
        ))
        .unwrap();
        let language = catalog.for_path(Path::new("source.EXAMPLE")).unwrap();
        assert_eq!(language.id, "example");
        assert_eq!(language.server.as_ref().unwrap().command, "example-lsp");
    }

    #[test]
    fn standard_xml_uses_lemminx_but_yog_ui_keeps_its_own_vocabulary() {
        let catalog = definitions().unwrap();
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
        let catalog = definitions().unwrap();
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
        let catalog = definitions().unwrap();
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
