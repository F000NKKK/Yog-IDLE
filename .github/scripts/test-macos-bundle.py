#!/usr/bin/env python3
"""Check an actual generated archive and reject tampered signed Mach-O slices."""

import argparse
import hashlib
import json
import plistlib
import stat
import subprocess
import tarfile
import tempfile
from pathlib import Path

from macos_signature import verify_adhoc


def reject(path, info, resources, entitlements):
    try:
        verify_adhoc(path, info, resources, entitlements)
    except ValueError:
        return
    raise AssertionError("tampered archive passed signature validation")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("config", type=Path)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--lipo", default="llvm-lipo")
    args = parser.parse_args()
    config = json.loads(args.config.read_text())
    root = config["productName"] + ".app/Contents/"
    icon = next(args.config.parent / item for item in config["bundle"]["icon"] if item.endswith(".icns"))
    entitlement = plistlib.loads((args.config.parent / config["bundle"]["macOS"]["entitlements"]).read_bytes())
    with tarfile.open(args.archive) as archive:
        def read(name):
            return archive.extractfile(root + name).read()
        info = read("Info.plist")
        plist = plistlib.loads(info)
        assert plist["CFBundleIdentifier"] == config["identifier"]
        assert plist["CFBundleExecutable"] == config["mainBinaryName"]
        assert plist["CFBundleShortVersionString"] == config["version"]
        assert plist["CFBundleVersion"] == config["version"]
        assert read("Resources/" + icon.name) == icon.read_bytes()
        resources = read("_CodeSignature/CodeResources")
        assert plistlib.loads(resources)["files2"]["Resources/" + icon.name]["hash2"] == hashlib.sha256(icon.read_bytes()).digest()
        member = archive.getmember(root + "MacOS/" + config["mainBinaryName"])
        assert stat.S_IMODE(member.mode) == 0o755
        with tempfile.TemporaryDirectory() as directory:
            scratch = Path(directory)
            binary = scratch / "binary"
            binary.write_bytes(archive.extractfile(member).read())
            arches = subprocess.check_output([args.lipo, "-archs", binary], text=True).split()
            assert sorted(arches) == ["arm64", "x86_64"]
            for arch in arches:
                thin = scratch / arch
                subprocess.run([args.lipo, binary, "-thin", arch, "-output", thin], check=True)
                verify_adhoc(thin, info, resources, entitlement)
                reject(thin, info + b" ", resources, entitlement)
                reject(thin, info, resources + b" ", entitlement)
                reject(thin, info, resources, {})
                data = bytearray(thin.read_bytes())
                # The actual executable's code hash covers every unsigned byte.
                # Alter one byte after the Mach-O header without moving the signature.
                data[4096] ^= 1
                thin.write_bytes(data)
                reject(thin, info, resources, entitlement)
            print(f"{config['productName']}: both signatures, exact identity and icon, 8 tamper rejections")


if __name__ == "__main__":
    main()
