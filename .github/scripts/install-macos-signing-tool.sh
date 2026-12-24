#!/usr/bin/env bash
# Install the pinned upstream, real cross-platform Apple code signer.
set -euo pipefail
destination=$1
mkdir -p "$destination"
version=0.29.0
name="apple-codesign-$version-x86_64-unknown-linux-musl"
asset="$name.tar.gz"
checksum=dbe85cedd8ee4217b64e9a0e4c2aef92ab8bcaaa41f20bde99781ff02e600002
temporary=$(mktemp -d)
trap 'rm -rf "$temporary"' EXIT
curl --fail --location --retry 3 --max-time 180 \
  "https://github.com/indygreg/apple-platform-rs/releases/download/apple-codesign/$version/$asset" \
  -o "$temporary/$asset"
(cd "$temporary"; printf '%s  %s\n' "$checksum" "$asset" | sha256sum --check)
tar -xzf "$temporary/$asset" -C "$temporary" "$name/rcodesign"
install -m 755 "$temporary/$name/rcodesign" "$destination/rcodesign"
"$destination/rcodesign" --version | grep -Fx "apple-codesign $version"
