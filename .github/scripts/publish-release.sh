#!/usr/bin/env bash
set -euo pipefail
[[ "$(git rev-parse HEAD)" == "$SOURCE_SHA" ]]
source "$(dirname "$0")/release-identity.sh"
release_identity "$RELEASE_TAG"
release=$(gh api "repos/$GITHUB_REPOSITORY/releases/$RELEASE_ID")
# Only completed, nonempty uploads count toward the required IDLE package matrix.
validate_assets() {
  jq -e --arg tag "$RELEASE_TAG" --argjson id "$RELEASE_ID" --argjson pre "$release_prerelease" --arg prefix "$release_prefix" '
    . as $release
    | .id == $id and .tag_name == $tag and .prerelease == $pre
    and all(["amd64.AppImage", "x64-setup.exe", "universal.app.tar.gz", "amd64.deb"] | map($prefix + .) | . + ["installer-catalog.toml", "yog-release.json"] | .[];
      . as $name | any($release.assets[];
        .name == $name and .state == "uploaded"
        and (.size | type == "number" and . > 0)))' >/dev/null
}
validate_assets <<< "$release"
# Check the draft target regardless of whether a matching tag is already present.
if jq -e '.draft == true' <<< "$release" >/dev/null; then
  jq -e --arg sha "$SOURCE_SHA" '.target_commitish == $sha' <<< "$release" >/dev/null
fi
remote=$(git ls-remote --tags origin "refs/tags/$RELEASE_TAG" "refs/tags/$RELEASE_TAG^{}")
# Only an explicitly verified request may publish an exact-target draft
# without a tag. GitHub creates the tag on publication; a normal tag trigger
# must already have the exact tag. Never move an existing ref.
if [[ -n "$remote" ]]; then
  [[ "$(awk '{print $1}' <<< "$remote" | tail -1)" == "$SOURCE_SHA" ]]
else
  [[ "${REQUEST_MODE:-false}" == true ]]
  jq -e --arg sha "$SOURCE_SHA" '.draft == true and .target_commitish == $sha' <<< "$release" >/dev/null
fi
if jq -e '.draft == true' <<< "$release" >/dev/null; then
  gh release edit "$RELEASE_TAG" --draft=false
fi
actual=$(git ls-remote --tags origin "refs/tags/$RELEASE_TAG" "refs/tags/$RELEASE_TAG^{}" | awk '{print $1}' | tail -1)
[[ "$actual" == "$SOURCE_SHA" ]]
published=$(gh api "repos/$GITHUB_REPOSITORY/releases/$RELEASE_ID")
jq -e '.draft == false' <<< "$published" >/dev/null
validate_assets <<< "$published"
