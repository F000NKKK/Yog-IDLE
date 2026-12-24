#!/usr/bin/env python3
"""Generate the compatibility contract for the exact IDLE release checkout."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import re
import tomllib

ROOT = Path(__file__).resolve().parents[1]
VERSION = r"(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)"


def requirements(root: Path) -> dict[str, dict[str, str]]:
    package = tomllib.loads((root / "src-tauri/Cargo.toml").read_text())["package"]
    rust = package["rust-version"]
    if not isinstance(rust, str) or not re.fullmatch(VERSION, rust):
        raise ValueError("IDLE requires an exact stable compiler version")

    tools = (root / "src-tauri/src/toolchain/tools.rs").read_text()
    cli = re.findall(r'^(?:pub\(super\) )?const REQUIRED_CLI: &str = "(>=(' + VERSION + r'))";$', tools, re.M)
    analyzer = re.findall(r'^pub\(super\) const REQUIRED_SCRIPT_ANALYZER: &str = "(>=(' + VERSION + r'))";$', tools, re.M)
    if len(cli) != 1 or len(analyzer) != 1:
        raise ValueError("Could not derive the editor's minimum tool requirements")
    if 'const REQUIRED_RUST: &str = env!("CARGO_PKG_RUST_VERSION");' not in tools:
        raise ValueError("Editor compiler requirement differs from Cargo metadata")

    # IDs belong to the owning product, and must be declared in its own workloads.
    catalog = tomllib.loads((root / "installer/catalog.toml").read_text())
    declared = {component for workload in catalog["workload"] for field in ("required", "recommended", "optional") for component in workload.get(field, [])}
    selected = {"yog.cli": cli[0][0], "yog.script.analyzer": analyzer[0][0], "rust.toolchain": ">=" + rust}
    if not selected.keys() <= declared:
        raise ValueError("Release requirements refer to undeclared workload components")
    for workload in catalog["workload"]:
        if ("yog.script.analyzer" not in workload.get("optional", [])
                or any("yog.script.analyzer" in workload.get(field, []) for field in ("required", "recommended"))):
            raise ValueError("The new analyzer must be optional in shared historical workloads")
    return {"requires": selected}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    args.output.write_text(json.dumps(requirements(ROOT), sort_keys=True, indent=2) + "\n")


if __name__ == "__main__":
    main()
