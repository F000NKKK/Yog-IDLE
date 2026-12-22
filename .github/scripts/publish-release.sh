#!/usr/bin/env bash
set -euo pipefail
[[ "$(git rev-parse HEAD)" == "$SOURCE_SHA" ]]
[[ "v$(jq -er .version src-tauri/tauri.conf.json)" == "$RELEASE_TAG" ]]
release=$(gh api "repos/$GITHUB_REPOSITORY/releases/$RELEASE_ID")
# Only completed, nonempty uploads count toward the required IDLE package matrix.
validate_assets() {
  jq -e --arg tag "$RELEASE_TAG" --argjson id "$RELEASE_ID" '
    . as $release
    | .id == $id and .tag_name == $tag
    and all(["_amd64.AppImage", "_x64-setup.exe", "_universal.app.tar.gz", "_amd64.deb", "installer-catalog.toml"][];
      . as $suffix | any($release.assets[];
        (.name | endswith($suffix)) and .state == "uploaded"
        and (.size | type == "number" and . > 0)))' >/dev/null
}
validate_assets <<< "$release"
# Check the draft target regardless of whether a matching tag is already present.
if jq -e '.draft == true' <<< "$release" >/dev/null; then
  jq -e --arg sha "$SOURCE_SHA" '.target_commitish == $sha' <<< "$release" >/dev/null
fi
remote=$(git ls-remote --tags origin "refs/tags/$RELEASE_TAG" "refs/tags/$RELEASE_TAG^{}")
# Only an existing exact tag can publish; the workflow never creates or moves tags.
[[ -n "$remote" ]]
[[ "$(awk '{print $1}' <<< "$remote" | tail -1)" == "$SOURCE_SHA" ]]
if jq -e '.draft == true' <<< "$release" >/dev/null; then
  gh release edit "$RELEASE_TAG" --draft=false
fi
actual=$(git ls-remote --tags origin "refs/tags/$RELEASE_TAG" "refs/tags/$RELEASE_TAG^{}" | awk '{print $1}' | tail -1)
[[ "$actual" == "$SOURCE_SHA" ]]
published=$(gh api "repos/$GITHUB_REPOSITORY/releases/$RELEASE_ID")
jq -e '.draft == false' <<< "$published" >/dev/null
validate_assets <<< "$published"
