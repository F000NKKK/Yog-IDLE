#!/usr/bin/env bash
# One-off metadata-only recovery of the verified public Nightly. Never
# publishes a release, creates/moves a tag, replaces assets, or cancels jobs.
set -euo pipefail
request=${1:-release-metadata-repair-nightly.json}
jq -e 'keys == ["expected_sha","release_id","tag"]' "$request" >/dev/null
tag=$(jq -er '.tag | strings' "$request")
source=$(jq -er '.expected_sha | strings' "$request")
release_id=$(jq -er '.release_id | numbers | select(. > 0 and . == floor)' "$request")
[[ "$tag" == nightly-20261223-163404 ]]
[[ "$source" == 86311810855c6a0db7782b3bab0de4d6c2ee22ca ]]
[[ "$release_id" == 494892964 ]]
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
  # The existing Linux/Windows packages must still be the verified uploaded
  # assets. Additional macOS bundles may appear from a normal rerun.
  jq -e --arg tag "$tag" --arg sha "$source" --argjson id "$release_id" '
    . as $release | .id == $id and .tag_name == $tag and .draft == false and .prerelease == true and .target_commitish == $sha
    and all([
      [929184056,87980536,"sha256:a60956b5d890ff22cd165e46b71cac55eb47ce9ede007058cba0e3a1b8df57c9","_amd64.AppImage"],
      [929183922,10338602,"sha256:c42cffe9d3580ebeba5f85843187abb69faffda3b5d635632600e7fb9389e183","_amd64.deb"],
      [929192939,7580324,"sha256:91fa6bb3d10220d109929587566302b62296fa44ccb20dafa8baedb8b8615d3c","_x64-setup.exe"]
    ][]; . as $known | any($release.assets[];
       .id == $known[0] and .size == $known[1] and .digest == $known[2]
       and .state == "uploaded" and (.name | endswith($known[3]))))' <<<"$data" >/dev/null || return 1
  printf '%s\n' "$data"
}
# The regular release already knows how to attach the same metadata. Do not
# race its publish job if it is active; a macOS-only queued job is fine.
no_normal_publish() {
  gh api "repos/$GITHUB_REPOSITORY/actions/runs/51383153082/jobs?per_page=100" \
    | jq -e '(.jobs | type == "array") and all(.jobs[] | select(.name == "publish"); .status == "completed")' >/dev/null
}
verify_release >/dev/null
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
mkdir "$temp/source" "$temp/metadata" "$temp/verified"
git archive "$source" installer/catalog.toml installer/release_requirements.py src-tauri/Cargo.toml src-tauri/tauri.conf.json src-tauri/src/toolchain/tools.rs | tar -x -C "$temp/source"
[[ "$(jq -er .version "$temp/source/src-tauri/tauri.conf.json")" == 2.10.0 ]]
cp "$temp/source/installer/catalog.toml" "$temp/metadata/installer-catalog.toml"
python3 "$temp/source/installer/release_requirements.py" "$temp/metadata/yog-release.json"
for asset in installer-catalog.toml yog-release.json; do
  test -s "$temp/metadata/$asset"
  check_tag
  release=$(verify_release)
  if ! jq -e --arg asset "$asset" '.assets | any(.name == $asset)' <<<"$release" >/dev/null; then
    no_normal_publish
    check_tag
    release=$(verify_release)
    # A normal release job may have uploaded it concurrently. Never clobber.
    if ! jq -e --arg asset "$asset" '.assets | any(.name == $asset)' <<<"$release" >/dev/null; then
      if ! gh release upload "$tag" "$temp/metadata/$asset" --repo "$GITHUB_REPOSITORY"; then
        release=$(verify_release)
        jq -e --arg asset "$asset" '.assets | any(.name == $asset)' <<<"$release" >/dev/null
      fi
    fi
  fi
  gh release download "$tag" --repo "$GITHUB_REPOSITORY" --pattern "$asset" --dir "$temp/verified"
  cmp "$temp/metadata/$asset" "$temp/verified/$asset"
  digest=sha256:$(sha256sum "$temp/verified/$asset" | cut -d' ' -f1)
  size=$(wc -c < "$temp/verified/$asset")
  release=$(verify_release)
  jq -e --arg asset "$asset" --arg digest "$digest" --argjson size "$size" '
    [.assets[] | select(.name == $asset)] | length == 1 and
    first.state == "uploaded" and first.size == $size and first.digest == $digest' <<<"$release" >/dev/null
  printf '%s %s\n' "$digest" "$asset"
done
check_tag
verify_release >/dev/null
