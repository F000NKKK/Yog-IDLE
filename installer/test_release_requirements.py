import json
import tempfile
import tomllib
import unittest
from pathlib import Path

from release_requirements import ROOT, requirements


class ReleaseRequirementsTest(unittest.TestCase):
    def test_requirements_follow_current_editor_metadata(self):
        manifest = requirements(ROOT)
        self.assertEqual(set(manifest["requires"]), {"yog.cli", "yog.script.analyzer", "yog.script.generator", "yog.script.compiler", "rust.toolchain"})
        self.assertTrue(all(v.startswith(">=") for v in manifest["requires"].values()))
        self.assertEqual(json.loads(json.dumps(manifest)), manifest)

    def test_managed_release_and_historical_cli_requirements_do_not_overlap(self):
        manifest = requirements(ROOT)["requires"]
        self.assertEqual(manifest["yog.cli"], ">=0.63.1, <0.65.0")
        self.assertEqual(manifest["yog.script.analyzer"], ">=0.1.4, <0.3.0")
        self.assertEqual(manifest["yog.script.generator"], ">=0.1.1, <0.3.0")
        self.assertEqual(manifest["yog.script.compiler"], ">=0.1.1, <0.3.0")
        products = {p["id"]: p for p in tomllib.loads((ROOT / "installer/catalog.toml").read_text())["product"]}
        stable = products["yog.idle"]["historical_requirements"]["2.10.0"]
        nightly = products["yog.idle.nightly"]["historical_requirements"]["nightly-20261223-163404"]
        for old in [stable, nightly]:
            self.assertEqual(old["requires"]["yog.cli"], ">=0.61.0, <0.62.0")

    def test_every_workload_component_has_an_explicit_release_contract(self):
        manifest = requirements(ROOT)
        catalog = tomllib.loads((ROOT / "installer/catalog.toml").read_text())
        declared = {component for workload in catalog["workload"] for field in ("required", "recommended", "optional") for component in workload.get(field, [])}
        self.assertEqual(set(manifest["requires"]) | set(manifest["supports"]), declared)
        self.assertFalse(set(manifest["requires"]) & set(manifest["supports"]))
        self.assertEqual(manifest["supports"]["taplo"], ">=0.10.0")
        self.assertEqual(manifest["supports"]["rust.src"], ">=1.100.0")
        self.assertEqual(manifest["supports"]["rust.fmt"], ">=1.100.0")

    def test_toml_language_server_is_installed_with_every_workload(self):
        catalog = tomllib.loads((ROOT / "installer/catalog.toml").read_text())
        taplo = next(component for component in catalog["component"]
                     if component["id"] == "taplo")
        self.assertEqual(taplo["minimum_version"], "0.10.0")
        self.assertEqual(taplo["source"], {
            "kind": "crate", "name": "taplo-cli",
            "executable": {"name": "taplo", "version_prefix": "taplo "},
        })
        self.assertEqual(taplo["requires"], ["rust.toolchain"])
        for workload in catalog["workload"]:
            self.assertIn("taplo", workload["required"])
            self.assertIn("rust.fmt", workload["required"])

    def test_product_artwork_matches_the_delivery_channel(self):
        catalog = tomllib.loads((ROOT / "installer/catalog.toml").read_text())
        products = {p["id"]: p for p in catalog["product"]}
        stable = products["yog.idle"]["icon"]
        nightly = products["yog.idle.nightly"]["icon"]
        self.assertTrue(stable.endswith("/icons/128x128@2x.png"))
        self.assertTrue(nightly.endswith("/icons/nightly/128x128@2x.png"))
        self.assertNotEqual(stable, nightly)

    def test_missing_or_changed_runtime_declaration_cannot_publish(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp)
            (path / "src-tauri/src/toolchain").mkdir(parents=True)
            (path / "installer").mkdir()
            (path / "src-tauri/Cargo.toml").write_text('[package]\nrust-version = "1.99.0"\n')
            (path / "installer/catalog.toml").write_text('[[workload]]\nrequired = ["yog.cli", "rust.toolchain"]\noptional = ["yog.script.analyzer", "yog.script.generator", "yog.script.compiler", "yog.sdk.toolchain"]\n')
            (path / "installer/supported-components.toml").write_text('[supports]\n"yog.sdk.toolchain" = "*"\n')
            (path / "src-tauri/src/toolchain/sdk.rs").write_text('pub(super) const REQUIRED_GENERATOR: &str = ">=0.1.0, <0.2.0";\npub(super) const REQUIRED_COMPILER: &str = ">=0.1.0, <0.2.0";\n')
            tools = path / "src-tauri/src/toolchain/tools.rs"
            tools.write_text('const REQUIRED_CLI: &str = ">=0.61.0";\npub(super) const REQUIRED_SCRIPT_ANALYZER: &str = ">=0.1.0";\nconst REQUIRED_RUST: &str = env!("CARGO_PKG_RUST_VERSION");\n')
            self.assertEqual(requirements(path)["requires"], {"yog.cli": ">=0.61.0", "yog.script.analyzer": ">=0.1.0", "yog.script.generator": ">=0.1.0, <0.2.0", "yog.script.compiler": ">=0.1.0, <0.2.0", "rust.toolchain": ">=1.99.0"})
            support = path / "installer/supported-components.toml"
            support.write_text('[supports]\n"undeclared.tool" = "*"\n')
            with self.assertRaises(ValueError):
                requirements(path)
            support.write_text('[supports]\n"yog.sdk.toolchain" = "*"\n')
            catalog = path / "installer/catalog.toml"
            catalog.write_text('[[workload]]\nrequired = ["yog.cli", "rust.toolchain", "yog.script.analyzer"]\n')
            with self.assertRaises(ValueError):
                requirements(path)
            catalog.write_text('[[workload]]\nrequired = ["yog.cli", "rust.toolchain"]\noptional = ["yog.script.analyzer", "yog.script.generator", "yog.script.compiler", "yog.sdk.toolchain"]\n')
            tools.write_text('const REQUIRED_CLI: &str = "latest";\n')
            with self.assertRaises(ValueError):
                requirements(path)
