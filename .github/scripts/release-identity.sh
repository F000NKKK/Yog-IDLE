# Source from the release gates. Read identity from the reviewed checkout.
release_identity() {
  local tag=$1 generated stable_version
  stable_version=$(jq -er .version src-tauri/tauri.conf.json) || return 1
  [[ "$stable_version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || return 1
  release_prerelease=false
  release_product=$(jq -er .productName src-tauri/tauri.conf.json) || return 1
  release_version=$stable_version
  release_notes="docs/releases/$stable_version.md"
  if [[ "$tag" == nightly-* ]]; then
    generated=$(mktemp) || return 1
    if ! node "$(dirname "${BASH_SOURCE[0]}")/nightly-config.mjs" "$tag" "$generated"; then
      rm -f "$generated"
      return 1
    fi
    release_product=$(jq -er .productName "$generated")
    release_version=$(jq -er .version "$generated")
    rm -f "$generated"
    release_prerelease=true
    release_notes="docs/releases/nightly.md"
  elif [[ "$tag" != "v$stable_version" ]]; then
    return 1
  fi
  # tauri-action normalizes spaces in package asset filenames to dots.
  release_prefix="${release_product// /.}_${release_version}_"
  [[ -s "$release_notes" ]]
}
