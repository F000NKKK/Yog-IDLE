#!/usr/bin/env bash
set -euo pipefail
ci_workflow=$1
source "$(dirname "$0")/release-identity.sh"
source_sha=$(git rev-parse HEAD)
request_mode=false
if [[ "$GITHUB_REF_TYPE" == tag ]]; then
  tag=$GITHUB_REF_NAME
else
  [[ "$GITHUB_REF_TYPE" == branch && "$GITHUB_REF_NAME" == master && "${GITHUB_EVENT_NAME:-}" == push ]]
  [[ "${GITHUB_SHA:-}" == "$source_sha" ]]
  # Only the linear source -> control -> Stable request -> Nightly request
  # sequence is allowed. No application or metadata changes may enter it.
  request=binary-release-request.json
  validate_request() {
    jq -e 'type == "object" and keys == ["expected_sha","publish","source_sha","tag"]
      and .publish == true
      and (.source_sha | type == "string" and test("^[0-9a-f]{40}$"))
      and (.expected_sha | type == "string" and test("^[0-9a-f]{40}$"))
      and (.tag | type == "string" and test("^(v[0-9]+\\.[0-9]+\\.[0-9]+|nightly-[0-9]{8}-[0-9]{6})$"))'
  }
  validate_request < "$request" >/dev/null
  expected_sha=$(jq -er .expected_sha "$request")
  verified_sha=$(jq -er .source_sha "$request")
  tag=$(jq -er .tag "$request")
  release_identity "$tag"
  [[ "$(git rev-list --parents -n1 "$source_sha")" == "$source_sha $expected_sha" ]]
  [[ "$(git diff --name-only --no-renames "$expected_sha" "$source_sha")" == "$request" ]]
  control_sha="$expected_sha"
  if [[ "$release_prerelease" == true ]]; then
    # The immediate parent must be the one approved Stable request, itself
    # directly descended from the control commit and the same verified source.
    prior=$(git show "$expected_sha:$request")
    validate_request <<< "$prior" >/dev/null
    [[ "$(jq -er .source_sha <<< "$prior")" == "$verified_sha" ]]
    stable_tag="v$(jq -er .version src-tauri/tauri.conf.json)"
    [[ "$(jq -er .tag <<< "$prior")" == "$stable_tag" ]]
    control_sha=$(jq -er .expected_sha <<< "$prior")
    [[ "$(git rev-list --parents -n1 "$expected_sha")" == "$expected_sha $control_sha" ]]
    [[ "$(git diff --name-only --no-renames "$control_sha" "$expected_sha")" == "$request" ]]
  fi
  [[ "$(git rev-list --parents -n1 "$control_sha")" == "$control_sha $verified_sha" ]]
  mapfile -d '' -t control_files < <(git diff --name-only --no-renames -z "$verified_sha" "$control_sha")
  (( ${#control_files[@]} > 0 ))
  for file in "${control_files[@]}"; do
    case "$file" in
      .github/workflows/release.yml|.github/workflows/ci.yml|.github/scripts/prepare-release.sh|.github/scripts/test-release.sh) ;;
      *) echo "Unexpected release-control change: $file" >&2; exit 1;;
    esac
  done
  source_sha="$verified_sha"
  request_mode=true
  if [[ "$release_prerelease" == true ]]; then
    # A prior request alone is not evidence that Stable finished. Verify the
    # actual public release and its complete package matrix, bound to the same
    # immutable source tag, before allowing a Nightly tag or draft.
    release_identity "$stable_tag"
    stable_remote=$(git ls-remote --tags origin "refs/tags/$stable_tag" "refs/tags/$stable_tag^{}")
    [[ -n "$stable_remote" && "$(awk '{print $1}' <<< "$stable_remote" | tail -1)" == "$source_sha" ]]
    stable_release=$(gh api "repos/$GITHUB_REPOSITORY/releases/tags/$stable_tag")
    jq -e --arg tag "$stable_tag" --arg prefix "$release_prefix" '
      . as $release
      | .tag_name == $tag and .draft == false and .prerelease == false
      and (.id | type == "number" and . > 0 and . == floor)
      and all(["amd64.AppImage", "x64-setup.exe", "universal.app.tar.gz", "amd64.deb"] | map($prefix + .) | . + ["installer-catalog.toml", "yog-release.json"] | .[];
        . as $name | any($release.assets[];
          .name == $name and .state == "uploaded"
          and (.size | type == "number" and . > 0)))' <<< "$stable_release" >/dev/null
  fi
fi
# The app config and release notes are unchanged from the verified source.
release_identity "$tag"
# Release only the exact source commit whose CI succeeded on master.
gh api --method GET "repos/$GITHUB_REPOSITORY/actions/workflows/$ci_workflow/runs" -f head_sha="$source_sha" -f branch=master -f status=success \
  | jq -e --arg sha "$source_sha" '.workflow_runs | any(.head_sha == $sha and .conclusion == "success" and .event == "push")' >/dev/null
# An existing tag must dereference to the approved source. Never move a tag.
remote=$(git ls-remote --tags origin "refs/tags/$tag" "refs/tags/$tag^{}")
if [[ -z "$remote" && "$request_mode" == true ]]; then
  # The built-in GITHUB_TOKEN creates this exact source tag without causing
  # another tag-triggered Actions run. Never overwrite an existing ref.
  gh api --method POST "repos/$GITHUB_REPOSITORY/git/refs" -f ref="refs/tags/$tag" -f sha="$source_sha" \
    | jq -e --arg ref "refs/tags/$tag" --arg sha "$source_sha" '.ref == $ref and .object.sha == $sha' >/dev/null
  remote=$(git ls-remote --tags origin "refs/tags/$tag" "refs/tags/$tag^{}")
fi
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
  flags=()
  if [[ "$release_prerelease" == true ]]; then flags+=(--prerelease); fi
  gh release create "$tag" --draft --verify-tag --target "$source_sha" --title "$release_product $tag" --notes-file "$release_notes" "${flags[@]}"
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
release_id=$(jq -er --arg tag "$tag" --argjson pre "$release_prerelease" '
  select(.tag_name == $tag and .prerelease == $pre) | .id | select(type == "number" and . > 0 and . == floor)' <<< "$release")
# A draft must target the approved commit even when a matching tag already exists.
if jq -e '.draft == true' <<< "$release" >/dev/null; then
  jq -e --arg sha "$source_sha" '.target_commitish == $sha' <<< "$release" >/dev/null
else
  jq -e '.draft == false' <<< "$release" >/dev/null
fi
printf 'tag=%s\nsource_sha=%s\nrelease_id=%s\nprerelease=%s\n' "$tag" "$source_sha" "$release_id" "$release_prerelease" >> "$GITHUB_OUTPUT"
