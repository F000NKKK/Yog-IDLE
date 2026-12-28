#!/usr/bin/env bash
# Build the actual macOS Tauri executable on Linux, without invoking the
# platform-native Tauri bundler. This does not execute Mach-O code on Linux.
set -euo pipefail
tag=$1
output=$(realpath -m "$2")
compile_tests=${3:-false}
[[ "$compile_tests" == true || "$compile_tests" == false ]]
[[ "$(uname -s)" == Linux ]]
source "$(dirname "$0")/release-identity.sh"
release_identity "$tag"
mkdir -p "$output"
config=$(mktemp --suffix=.json src-tauri/tauri.cross.XXXXXXXXXX)
trap 'rm -f "$config"' EXIT
if [[ "$release_prerelease" == true ]]; then
  node .github/scripts/nightly-config.mjs "$tag" "$config"
else
  cp src-tauri/tauri.conf.json "$config"
fi
# Tauri's build script and generate_context! use the same JSON override as the
# native CLI. The custom-protocol feature embeds the built frontend.
export TAURI_CONFIG=$(jq -c . "$config")
export COMPILE_TESTS="$compile_tests"
APP_MACOS_MIN=$(python3 .github/scripts/macos-bundle.py --config "$config" --minimum x86_64)
APP_MACOS_ARM_MIN=$(python3 .github/scripts/macos-bundle.py --config "$config" --minimum arm64)
[[ -n "$APP_MACOS_MIN" && -n "$APP_MACOS_ARM_MIN" ]]
export APP_MACOS_MIN APP_MACOS_ARM_MIN
test -s dist/index.html
# Official rust-cross 0.25 linux/amd64 image, including SDKROOT, as
# used by the Installer verification pipeline.
image=ghcr.io/rust-cross/cargo-zigbuild:0.25@sha256:52e1870b18b68899f7e333d56785f404569c6b22356aa1c48a87c629bd31a7c1
workspace=$(realpath ../..)
[[ "$(realpath .)" == "$workspace/yog/Yog-IDLE" ]]
cache="${RUNNER_TEMP:-/tmp}/idle-macos-cargo-registry"
mkdir -p "$cache"
docker run --rm --platform linux/amd64 \
  -v "$workspace:/io" -v "$cache:/root/.cargo/registry" \
  -w /io/yog/Yog-IDLE/src-tauri \
  -e TAURI_CONFIG -e APP_MACOS_MIN -e APP_MACOS_ARM_MIN -e COMPILE_TESTS -e CARGO_INCREMENTAL=0 \
  "$image" bash -euc '
    rustup toolchain install 1.100.0 --profile minimal
    test -d "$SDKROOT"
    zig version
    # Reserve room for LC_CODE_SIGNATURE on unsigned Intel executables.
    export CARGO_TARGET_X86_64_APPLE_DARWIN_RUSTFLAGS="-C link-arg=-Wl,-headerpad,0x1000"
    export CARGO_TARGET_AARCH64_APPLE_DARWIN_RUSTFLAGS="-C link-arg=-Wl,-headerpad,0x1000"
    for target in x86_64-apple-darwin aarch64-apple-darwin; do
      rustup target add --toolchain 1.100.0 "$target"
      export MACOSX_DEPLOYMENT_TARGET="$APP_MACOS_MIN"
      # Apple Silicon was introduced in macOS 11.
      if [[ "$target" == aarch64-apple-darwin ]]; then
        export MACOSX_DEPLOYMENT_TARGET="$APP_MACOS_ARM_MIN"
      fi
      cargo +1.100.0 zigbuild --locked --release --target "$target" --bin yog-idle-tauri --features tauri/custom-protocol
      if [[ "$COMPILE_TESTS" == true ]]; then
        cargo +1.100.0 zigbuild --locked --release --target "$target" --tests --features tauri/custom-protocol
      fi
    done
  '
python3 .github/scripts/macos-bundle.py --config "$config" \
  --intel src-tauri/target/x86_64-apple-darwin/release/yog-idle-tauri \
  --apple src-tauri/target/aarch64-apple-darwin/release/yog-idle-tauri \
  --lipo "${LLVM_LIPO:-llvm-lipo}" --output "$output"
test -s "$output/${release_prefix}universal.app.tar.gz"
python3 .github/scripts/test-macos-bundle.py "$config" "$output/${release_prefix}universal.app.tar.gz" \
  --lipo "${LLVM_LIPO:-llvm-lipo}"
