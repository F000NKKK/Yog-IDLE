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
REQUIREMENT = r">=" + VERSION + r"(?:, <" + VERSION + r")?"
SDK_VERSION = VERSION + r"(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?"
SUPPORT_REQUIREMENT = r"(?:=" + SDK_VERSION + r"|>=" + SDK_VERSION + r"(?:, <" + SDK_VERSION + r")?)"


def requirements(root: Path) -> dict[str, dict[str, str]]:
    package = tomllib.loads((root / "src-tauri/Cargo.toml").read_text())["package"]
    rust = package["rust-version"]
    if not isinstance(rust, str) or not re.fullmatch(VERSION, rust):
        raise ValueError("IDLE requires an exact stable compiler version")

    tools = (root / "src-tauri/src/toolchain/tools.rs").read_text()
    cli = re.findall(r'^(?:pub\(super\) )?const REQUIRED_CLI: &str = "(' + REQUIREMENT + r')";$', tools, re.M)
    analyzer = re.findall(r'^pub\(super\) const REQUIRED_SCRIPT_ANALYZER: &str = "(' + REQUIREMENT + r')";$', tools, re.M)
    sdk_tools = (root / "src-tauri/src/toolchain/sdk.rs").read_text()
    generator = re.findall(r'^pub\(super\) const REQUIRED_GENERATOR: &str = "(' + REQUIREMENT + r')";$', sdk_tools, re.M)
    compiler = re.findall(r'^pub\(super\) const REQUIRED_COMPILER: &str = "(' + REQUIREMENT + r')";$', sdk_tools, re.M)
    if any(len(found) != 1 for found in (cli, analyzer, generator, compiler)):
        raise ValueError("Could not derive the editor's tool requirements")
    if 'const REQUIRED_RUST: &str = env!("CARGO_PKG_RUST_VERSION");' not in tools:
        raise ValueError("Editor compiler requirement differs from Cargo metadata")

    # IDs belong to the owning product, and must be declared in its own workloads.
    catalog = tomllib.loads((root / "installer/catalog.toml").read_text())
    declared = {component for workload in catalog["workload"] for field in ("required", "recommended", "optional") for component in workload.get(field, [])}
    selected = {"yog.cli": cli[0], "yog.script.analyzer": analyzer[0],
                "yog.script.generator": generator[0], "yog.script.compiler": compiler[0],
                "rust.toolchain": ">=" + rust}
    if not selected.keys() <= declared:
        raise ValueError("Release requirements refer to undeclared workload components")
    for workload in catalog["workload"]:
        for component in ("yog.script.analyzer", "yog.script.generator", "yog.script.compiler", "yog.sdk.toolchain"):
            if component not in workload.get("optional", []) or any(component in workload.get(field, []) for field in ("required", "recommended")):
                raise ValueError("Independent SDK tools must be optional in shared historical workloads")
    supported = tomllib.loads((root / "installer/supported-components.toml").read_text())["supports"]
    if set(supported) != declared - selected.keys():
        raise ValueError("Release support list must describe each remaining workload component exactly once")
    for component, requirement in supported.items():
        if not isinstance(requirement, str) or not (requirement == "*" or re.fullmatch(SUPPORT_REQUIREMENT, requirement)):
            raise ValueError(f"{component}: invalid supported version requirement")
    # Keep Rust extras in the same compiler family, and use the owning
    # component's published minimum for Taplo instead of repeating it.
    supported = dict(supported)
    for component in ("rust.analyzer", "rust.src", "rust.fmt", "rust.targets"):
        if component in supported:
            supported[component] = ">=" + rust
    taplo = next((component for component in catalog.get("component", []) if component["id"] == "taplo"), None)
    if taplo and supported.get("taplo") != ">=" + taplo["minimum_version"]:
        raise ValueError("Taplo support differs from the component catalog")
    return {"requires": selected, "supports": supported}



def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    args.output.write_text(json.dumps(requirements(ROOT), sort_keys=True, indent=2) + "\n")


if __name__ == "__main__":
    main()
