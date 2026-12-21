#!/usr/bin/env bash
set -euo pipefail
product=$1
ci_workflow=$2
source_sha=$(git rev-parse HEAD)
[[ "$GITHUB_REF_TYPE" == tag ]]
version=$(jq -er .version src-tauri/tauri.conf.json)
tag=$GITHUB_REF_NAME
[[ "$tag" == "v$version" ]]
# Release only the exact tagged commit whose CI succeeded on master.
gh api --method GET "repos/$GITHUB_REPOSITORY/actions/workflows/$ci_workflow/runs" -f head_sha="$source_sha" -f branch=master -f status=success \
  | jq -e --arg sha "$source_sha" '.workflow_runs | any(.head_sha == $sha and .conclusion == "success" and .event == "push")' >/dev/null
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
notes="docs/releases/$version.md"
[[ -s "$notes" ]]
# An existing tag must dereference to the approved source. Never move a tag.
remote=$(git ls-remote --tags origin "refs/tags/$tag" "refs/tags/$tag^{}")
[[ -n "$remote" ]]
actual=$(awk '{print $1}' <<< "$remote" | tail -1)
[[ "$actual" == "$source_sha" ]]
# Retrying can reuse the same draft. No public release is created until all bundles succeed.
lookup_release() {
  gh api --paginate "repos/$GITHUB_REPOSITORY/releases" | jq -s -c --arg tag "$tag" '
    if length == 0 or any(.[]; type != "array") then error("invalid release listing") else . end
    | [.[][] | select(.tag_name == $tag)]
    | if length > 1 then error("duplicate releases for tag") else first // empty end'
}
release=$(lookup_release)
if [[ -z "$release" ]]; then
  gh release create "$tag" --draft --verify-tag --target "$source_sha" --title "$product $tag" --notes-file "$notes"
  # The release listing may lag a successful create. Poll read-only, never create again.
  for attempt in {1..12}; do
    if release=$(lookup_release) && [[ -n "$release" ]]; then
      break
    fi
    release=''
    if [[ "$attempt" != 12 ]]; then sleep 5; fi
  done
  if [[ -z "$release" ]]; then
    echo "Draft not visible after bounded polling; rerun to recover without moving a tag." >&2
    exit 1
  fi
fi
release_id=$(jq -er --arg tag "$tag" '
  select(.tag_name == $tag) | .id | select(type == "number" and . > 0 and . == floor)' <<< "$release")
# A draft must target the approved commit even when a matching tag already exists.
if jq -e '.draft == true' <<< "$release" >/dev/null; then
  jq -e --arg sha "$source_sha" '.target_commitish == $sha' <<< "$release" >/dev/null
else
  jq -e '.draft == false' <<< "$release" >/dev/null
fi
printf 'tag=%s\nsource_sha=%s\nrelease_id=%s\n' "$tag" "$source_sha" "$release_id" >> "$GITHUB_OUTPUT"
