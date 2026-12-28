#!/usr/bin/env python3
"""Bundle the existing embedded-frontend IDLE binary, without Tauri's native bundler."""

import argparse
import gzip
import hashlib
import json
import plistlib
import re
import shutil
import stat
import struct
import subprocess
import tarfile
import tempfile
from pathlib import Path

from macos_signature import verify_adhoc

TARGETS = {"x86_64": 0x01000007, "arm64": 0x0100000C}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def config(path):
    data = json.loads(path.read_text())
    bundle = data["bundle"]
    # This packager is deliberately not a replacement for the general Tauri
    # bundler. Refuse configuration that would need additional resources,
    # frameworks, custom plist merging, runtime sidecars, or signing policies.
    # Linux-specific desktop integration is not consumed by a macOS bundle.
    require(set(bundle) <= {"active", "targets", "icon", "macOS", "linux"},
            "unsupported bundle settings; extend the packager or use native Tauri")
    require(bundle.get("active") is True, "application packaging must be enabled")
    require(bundle["targets"] == "all" or "app" in bundle["targets"], "the macOS application target must be enabled")
    require(set(bundle.get("macOS", {})) <= {"minimumSystemVersion", "signingIdentity", "entitlements", "hardenedRuntime"},
            "unsupported macOS bundle settings; use the native bundler")
    macos = bundle.get("macOS", {})
    require(macos.get("signingIdentity") == "-", "only explicit ad-hoc signing is supported")
    require(macos.get("hardenedRuntime", True) is True, "unsupported hardened runtime policy")
    entitlement = path.parent / macos["entitlements"]
    require(entitlement.is_file(), "configured entitlements are missing")
    entitlements = plistlib.loads(entitlement.read_bytes())
    require(isinstance(entitlements, dict), "invalid configured entitlements")
    require(not (path.parent / "Info.plist").exists(),
            "custom Info.plist requires native bundler or explicit merge support")
    name, version, executable, identifier = (data[key] for key in
                                              ("productName", "version", "mainBinaryName", "identifier"))
    require(re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9 ._-]*", name), "unsafe product name")
    require(re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]*", executable), "unsafe executable name")
    require(re.fullmatch(r"[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+", identifier), "invalid bundle identifier")
    require(re.fullmatch(r"\d+\.\d+\.\d+(?:-nightly\.\d{8}\.\d{1,6})?", version), "invalid release version")
    icons = [path.parent / icon for icon in bundle["icon"] if icon.endswith(".icns")]
    require(len(icons) == 1 and icons[0].is_file(), "one macOS icon is required")
    icon = icons[0].read_bytes()
    require(len(icon) > 8 and icon[:4] == b"icns" and int.from_bytes(icon[4:8], "big") == len(icon),
            "invalid macOS icon")
    minimum = bundle.get("macOS", {}).get("minimumSystemVersion", "10.13")
    version_tuple(minimum)
    return name, version, executable, identifier, icons[0], entitlement, minimum


def version_tuple(version):
    require(isinstance(version, str) and re.fullmatch(r"\d+\.\d+(?:\.\d+)?", version),
            "invalid deployment target")
    fields = tuple(int(part) for part in version.split("."))
    return fields + (0,) * (3 - len(fields))


def minimum_for(minimum, arch):
    return "11.0" if arch == "arm64" and version_tuple(minimum) < (11, 0, 0) else minimum


def inspect_thin(path, arch, minimum):
    """Check a real thin Mach-O executable and its deployment target."""
    with path.open("rb") as stream:
        header = stream.read(32)
        require(len(header) == 32, f"{path}: truncated Mach-O header")
        magic, cpu, _, kind, count, size, _, _ = struct.unpack("<8I", header)
        require(magic == 0xFEEDFACF and cpu == TARGETS[arch] and kind == 2,
                f"{path}: expected thin {arch} Mach-O executable")
        require(0 < size <= path.stat().st_size - 32 and 0 < count <= size // 8,
                f"{path}: invalid load commands")
        commands = stream.read(size)
    cursor = 0
    versions = []
    for _ in range(count):
        require(cursor + 8 <= size, f"{path}: truncated load command")
        cmd, length = struct.unpack_from("<II", commands, cursor)
        require(length >= 8 and cursor + length <= size, f"{path}: invalid load command length")
        if cmd == 0x32:  # LC_BUILD_VERSION
            require(length >= 24, f"{path}: truncated platform command")
            platform, target = struct.unpack_from("<II", commands, cursor + 8)
            require(platform == 1, f"{path}: not a macOS executable")
            versions.append(target)
        elif cmd == 0x24:  # LC_VERSION_MIN_MACOSX
            require(length >= 16, f"{path}: truncated minimum version")
            versions.append(struct.unpack_from("<I", commands, cursor + 8)[0])
        cursor += length
    require(cursor == size and len(versions) == 1, f"{path}: unspecified macOS deployment target")
    target = versions[0]
    actual = (target >> 16, (target >> 8) & 255, target & 255)
    require(actual <= version_tuple(minimum), f"{path}: deployment target exceeds bundle minimum")


def run(*args, capture=False):
    return subprocess.run([str(arg) for arg in args], check=True, text=True,
                          stdout=subprocess.PIPE if capture else None).stdout


def inspect_universal(binary, minimum, lipo, scratch):
    archs = run(lipo, "-archs", binary, capture=True).split()
    require(len(archs) == 2 and set(archs) == set(TARGETS), "both and only the two macOS architectures required")
    for arch in TARGETS:
        thin = scratch / f"inspect-{arch}"
        run(lipo, binary, "-thin", arch, "-output", thin)
        try:
            inspect_thin(thin, arch, minimum_for(minimum, arch))
        finally:
            thin.unlink()


def write_bundle(app, data, intel, apple, lipo, signer, scratch):
    name, version, executable, identifier, icon, entitlement, minimum = data
    contents = app / "Contents"
    binary = contents / "MacOS" / executable
    resource = contents / "Resources" / icon.name
    binary.parent.mkdir(parents=True)
    resource.parent.mkdir()
    shutil.copyfile(icon, resource)
    for arch, source in (("x86_64", intel), ("arm64", apple)):
        inspect_thin(source, arch, minimum_for(minimum, arch))
        run("file", source)
    run(lipo, "-create", intel, apple, "-output", binary)
    binary.chmod(0o755)
    (contents / "Info.plist").write_bytes(plistlib.dumps({
        "CFBundleDevelopmentRegion": "en",
        "CFBundleDisplayName": name,
        "CFBundleExecutable": executable,
        "CFBundleIconFile": icon.name,
        "CFBundleIdentifier": identifier,
        "CFBundleInfoDictionaryVersion": "6.0",
        "CFBundleName": name,
        "CFBundlePackageType": "APPL",
        "CFBundleShortVersionString": version,
        "CFBundleVersion": version,
        "LSMinimumSystemVersion": minimum,
        "LSMinimumSystemVersionByArchitecture": {arch: minimum_for(minimum, arch) for arch in TARGETS},
        "NSHighResolutionCapable": True,
    }))
    (contents / "PkgInfo").write_bytes(b"APPL????")
    inspect_universal(binary, minimum, lipo, scratch)
    # A real ad-hoc resource seal and Mach-O code directory, not a Developer ID
    # signature or notarization. Sign last, then never modify bundle contents.
    run(signer, "sign", "--config-file", "/dev/null", "--timestamp-url", "none",
        "--code-signature-flags", "runtime", "--entitlements-xml-file", entitlement, app)
    inspect_universal(binary, minimum, lipo, scratch)
    info_bytes = (contents / "Info.plist").read_bytes()
    resource_bytes = (contents / "_CodeSignature" / "CodeResources").read_bytes()
    for arch in TARGETS:
        thin = scratch / f"signed-{arch}"
        run(lipo, binary, "-thin", arch, "-output", thin)
        verify_adhoc(thin, info_bytes, resource_bytes, plistlib.loads(entitlement.read_bytes()))
        thin.unlink()
    run("file", binary)
    seal = plistlib.loads((contents / "_CodeSignature" / "CodeResources").read_bytes())
    # Ensure icon is actually sealed by rcodesign.
    key = f"Resources/{icon.name}"
    entry = seal["files2"][key]
    require(entry["hash2"] == hashlib.sha256(resource.read_bytes()).digest(), "invalid resource seal")


def archive(app, output):
    # Exclusive creation: a retry cannot silently overwrite a different package.
    def normalized(info):
        info.uid = info.gid = 0
        info.uname = info.gname = "root"
        info.mtime = 0
        return info
    with output.open("xb") as file, gzip.GzipFile(filename="", mode="wb", fileobj=file, mtime=0) as compressed, \
            tarfile.open(fileobj=compressed, mode="w") as stream:
        stream.add(app, arcname=app.name, filter=normalized)
    files = {f.relative_to(app.parent).as_posix(): f for f in app.rglob("*") if f.is_file()}
    with tarfile.open(output, "r:gz") as stream:
        archived = set()
        for member in stream:
            require(member.name == app.name or member.name.startswith(app.name + "/"),
                    "archive contains unexpected path")
            require(member.isdir() or member.isfile(), "archive contains non-regular entry")
            if member.isfile():
                require(member.name in files and member.name not in archived, "unexpected archive file")
                require(stream.extractfile(member).read() == files[member.name].read_bytes(),
                        "archive changed bundle file bytes")
                require(member.mode & 0o777 == stat.S_IMODE(files[member.name].stat().st_mode),
                        "archive changed bundle file permissions")
                archived.add(member.name)
        require(archived == set(files), "incomplete bundle archive")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", type=Path, default=Path("src-tauri/tauri.conf.json"))
    parser.add_argument("--minimum", choices=TARGETS)
    parser.add_argument("--intel", type=Path)
    parser.add_argument("--apple", type=Path)
    parser.add_argument("--output", type=Path)
    parser.add_argument("--lipo", default="llvm-lipo")
    parser.add_argument("--signer", default="rcodesign")
    args = parser.parse_args()
    data = config(args.config)
    if args.minimum:
        print(minimum_for(data[-1], args.minimum))
        return
    require(args.intel and args.apple and args.output, "both slices and output directory required")
    args.output.mkdir(parents=True, exist_ok=True)
    target = args.output / (data[0].replace(" ", ".") + "_" + data[1] + "_universal.app.tar.gz")
    require(not target.exists(), f"{target} already exists")
    with tempfile.TemporaryDirectory(dir=args.output) as directory:
        scratch = Path(directory)
        app = scratch / (data[0] + ".app")
        write_bundle(app, data, args.intel, args.apple, args.lipo, args.signer, scratch)
        temporary = scratch / target.name
        archive(app, temporary)
        # Atomic no-overwrite publication within one filesystem.
        target.hardlink_to(temporary)
    print(target)


if __name__ == "__main__":
    main()
