import json
import tempfile
import unittest
from pathlib import Path

from release_requirements import ROOT, requirements


class ReleaseRequirementsTest(unittest.TestCase):
    def test_requirements_follow_current_editor_metadata(self):
        manifest = requirements(ROOT)
        self.assertEqual(set(manifest["requires"]), {"yog.cli", "rust.toolchain"})
        self.assertTrue(all(v.startswith(">=") for v in manifest["requires"].values()))
        self.assertEqual(json.loads(json.dumps(manifest)), manifest)

    def test_missing_or_changed_runtime_declaration_cannot_publish(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp)
            (path / "src-tauri/src/toolchain").mkdir(parents=True)
            (path / "installer").mkdir()
            (path / "src-tauri/Cargo.toml").write_text('[package]\nrust-version = "1.99.0"\n')
            (path / "installer/catalog.toml").write_text('[[workload]]\nrequired = ["yog.cli", "rust.toolchain"]\n')
            tools = path / "src-tauri/src/toolchain/tools.rs"
            tools.write_text('const REQUIRED_CLI: &str = ">=0.57.0";\nconst REQUIRED_RUST: &str = env!("CARGO_PKG_RUST_VERSION");\n')
            self.assertEqual(requirements(path)["requires"], {"yog.cli": ">=0.57.0", "rust.toolchain": ">=1.99.0"})
            tools.write_text('const REQUIRED_CLI: &str = "latest";\n')
            with self.assertRaises(ValueError):
                requirements(path)
