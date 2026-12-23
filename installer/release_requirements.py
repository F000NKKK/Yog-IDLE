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
    cli = re.findall(r'^const REQUIRED_CLI: &str = "(>=(' + VERSION + r'))";$', tools, re.M)
    if len(cli) != 1:
        raise ValueError("Could not derive the editor's minimum CLI requirement")
    if 'const REQUIRED_RUST: &str = env!("CARGO_PKG_RUST_VERSION");' not in tools:
        raise ValueError("Editor compiler requirement differs from Cargo metadata")

    # IDs belong to the owning product, and must be declared in its own workloads.
    catalog = tomllib.loads((root / "installer/catalog.toml").read_text())
    required = {component for workload in catalog["workload"] for component in workload["required"]}
    selected = {"yog.cli": cli[0][0], "rust.toolchain": ">=" + rust}
    if not selected.keys() <= required:
        raise ValueError("Release requirements refer to undeclared workload components")
    return {"requires": selected}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    args.output.write_text(json.dumps(requirements(ROOT), sort_keys=True, indent=2) + "\n")


if __name__ == "__main__":
    main()
