#!/usr/bin/env bash
# Recover only metadata omitted from an already public, exact tested release.
# Never creates/replaces a release, tag, or binary; verifies existing bytes.
set -euo pipefail
request=${1:-release-metadata-repair.json}
jq -e 'keys == ["expected_sha","release_id","tag"]' "$request" >/dev/null
tag=$(jq -er '.tag | strings' "$request")
source=$(jq -er '.expected_sha | strings' "$request")
release_id=$(jq -er '.release_id | numbers | select(. > 0 and . == floor)' "$request")
[[ "$tag" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]
[[ "$source" =~ ^[0-9a-f]{40}$ ]]
check_tag() {
  [[ "$(git rev-parse "refs/tags/$tag^{commit}")" == "$source" ]]
  remote=$(git ls-remote --tags origin "refs/tags/$tag" "refs/tags/$tag^{}")
  [[ -n "$remote" && "$(awk '{print $1}' <<<"$remote" | tail -1)" == "$source" ]]
}
check_tag
gh api --method GET "repos/$GITHUB_REPOSITORY/actions/workflows/ci.yml/runs" -f head_sha="$source" -f branch=master -f status=success \
  | jq -e --arg sha "$source" '.workflow_runs | any(.head_sha == $sha and .conclusion == "success" and .event == "push")' >/dev/null
verify_release() {
  local data
  data=$(gh api "repos/$GITHUB_REPOSITORY/releases/$release_id") || return 1
  jq -e --arg tag "$tag" --arg sha "$source" --argjson id "$release_id" '
    .id == $id and .tag_name == $tag and .draft == false and .prerelease == false and .target_commitish == $sha' <<<"$data" >/dev/null || return 1
  printf '%s\n' "$data"
}
verify_release >/dev/null
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
mkdir "$temp/source" "$temp/metadata" "$temp/verified"
git archive "$source" installer/catalog.toml installer/release_requirements.py src-tauri/Cargo.toml src-tauri/tauri.conf.json src-tauri/src/toolchain/tools.rs | tar -x -C "$temp/source"
[[ "v$(jq -er .version "$temp/source/src-tauri/tauri.conf.json")" == "$tag" ]]
cp "$temp/source/installer/catalog.toml" "$temp/metadata/installer-catalog.toml"
python3 "$temp/source/installer/release_requirements.py" "$temp/metadata/yog-release.json"
for asset in installer-catalog.toml yog-release.json; do
  test -s "$temp/metadata/$asset"
  check_tag
  release=$(verify_release)
  if ! jq -e --arg asset "$asset" '.assets | any(.name == $asset)' <<<"$release" >/dev/null; then
    # Another release job may have uploaded it concurrently. Never clobber.
    if ! gh release upload "$tag" "$temp/metadata/$asset" --repo "$GITHUB_REPOSITORY"; then
      release=$(verify_release)
      jq -e --arg asset "$asset" '.assets | any(.name == $asset)' <<<"$release" >/dev/null
    fi
  fi
  gh release download "$tag" --repo "$GITHUB_REPOSITORY" --pattern "$asset" --dir "$temp/verified"
  cmp "$temp/metadata/$asset" "$temp/verified/$asset"
  sha256sum "$temp/verified/$asset"
done
check_tag
verify_release >/dev/null
