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
  # A paired release uses source -> [control] -> Stable -> Nightly. A Nightly-only
  # request instead explicitly selects source -> control -> Nightly. Neither
  # path permits application or metadata changes after the verified source.
  request=binary-release-request.json
  validate_request() {
    jq -e 'type == "object"
      and (keys == ["expected_sha","publish","source_sha","tag"]
        or (keys == ["expected_sha","nightly_only","publish","source_sha","tag"]
          and .nightly_only == true and (.tag | type == "string" and startswith("nightly-")))
        or (keys == ["expected_sha","nightly_retry","publish","source_sha","tag"]
          and .nightly_retry == true and (.tag | type == "string" and startswith("nightly-"))))
      and .publish == true
      and (.source_sha | type == "string" and test("^[0-9a-f]{40}$"))
      and (.expected_sha | type == "string" and test("^[0-9a-f]{40}$"))
      and (.tag | type == "string" and test("^(v[0-9]+\\.[0-9]+\\.[0-9]+|nightly-[0-9]{8}-[0-9]{6})$"))'
  }
  validate_request < "$request" >/dev/null
  expected_sha=$(jq -er .expected_sha "$request")
  verified_sha=$(jq -er .source_sha "$request")
  tag=$(jq -er .tag "$request")
  nightly_only=$(jq -r '.nightly_only // false' "$request")
  nightly_retry=$(jq -r '.nightly_retry // false' "$request")
  release_identity "$tag"
  if [[ "$(git rev-list --parents -n1 "$source_sha")" != "$source_sha $expected_sha" ]]; then
    echo "Release request expected_sha must name its immediate parent." >&2
    exit 1
  fi
  [[ "$(git diff --name-only --no-renames "$expected_sha" "$source_sha")" == "$request" ]]
  # Permit at most two failed Stable requests, each followed by an
  # allowlisted control-only correction. Prove every request's complete
  # chain and the failed Release run. No arbitrary history or further retry
  # is accepted by this recovery path.
  control_changes_only() {
    local file
    local -a control_files
    mapfile -d '' -t control_files < <(git diff --name-only --no-renames -z "$1" "$2")
    (( ${#control_files[@]} > 0 ))
    for file in "${control_files[@]}"; do
      case "$file" in
        .github/workflows/release.yml|.github/workflows/ci.yml|.github/scripts/prepare-release.sh|.github/scripts/publish-release.sh|.github/scripts/test-release.sh) ;;
        *) echo "Unexpected release-control change: $file" >&2; return 1;;
      esac
    done
  }
  control_sha="$expected_sha"
  if [[ "$release_prerelease" == true && "$nightly_only" == false ]]; then
    # The immediate parent must be the one approved Stable request, itself
    # directly descended from the control commit and the same verified source.
    stable_request_sha="$expected_sha"
    if [[ "$nightly_retry" == true ]]; then
      # Recover one rejected paired Nightly without rewriting history or
      # accepting a different source, tag, or unreviewed application edit.
      failed_nightly_sha=$(git rev-parse "$expected_sha^")
      [[ "$(git rev-list --parents -n1 "$expected_sha")" == "$expected_sha $failed_nightly_sha" ]]
      control_changes_only "$failed_nightly_sha" "$expected_sha"
      stable_request_sha=$(git rev-parse "$failed_nightly_sha^")
      [[ "$(git rev-list --parents -n1 "$failed_nightly_sha")" == "$failed_nightly_sha $stable_request_sha" ]]
      [[ "$(git diff --name-only --no-renames "$stable_request_sha" "$failed_nightly_sha")" == "$request" ]]
      failed_nightly=$(git show "$failed_nightly_sha:$request")
      validate_request <<< "$failed_nightly" >/dev/null
      [[ "$(jq -er .source_sha <<< "$failed_nightly")" == "$verified_sha" ]]
      [[ "$(jq -er .tag <<< "$failed_nightly")" == "$tag" ]]
      [[ "$(jq -r '.nightly_only // false' <<< "$failed_nightly")" == false ]]
      [[ "$(jq -r '.nightly_retry // false' <<< "$failed_nightly")" == false ]]
      echo "Checking prior failed Nightly release request $failed_nightly_sha"
      gh api --method GET "repos/$GITHUB_REPOSITORY/actions/workflows/release.yml/runs" -f head_sha="$failed_nightly_sha" -f branch=master -f status=failure \
        | jq -e --arg sha "$failed_nightly_sha" '.workflow_runs | any(.head_sha == $sha and .conclusion == "failure" and .event == "push")' >/dev/null
    fi
    prior=$(git show "$stable_request_sha:$request")
    validate_request <<< "$prior" >/dev/null
    [[ "$(jq -er .source_sha <<< "$prior")" == "$verified_sha" ]]
    stable_tag="v$(jq -er .version src-tauri/tauri.conf.json)"
    [[ "$(jq -er .tag <<< "$prior")" == "$stable_tag" ]]
    control_sha=$(jq -er .expected_sha <<< "$prior")
    [[ "$(git rev-list --parents -n1 "$stable_request_sha")" == "$stable_request_sha $control_sha" ]]
    [[ "$(git diff --name-only --no-renames "$control_sha" "$stable_request_sha")" == "$request" ]]
  fi
  # A standalone Nightly must directly follow its reviewed control commit;
  # the failed-Stable recovery path cannot be used to manufacture a chain.
  if [[ "$nightly_only" == true ]]; then
    [[ "$(git rev-list --parents -n1 "$control_sha")" == "$control_sha $verified_sha" ]]
  fi
  corrections=0
  # A directly reviewed source needs no intervening control-only edit.
  until [[ "$control_sha" == "$verified_sha" || "$(git rev-list --parents -n1 "$control_sha")" == "$control_sha $verified_sha" ]]; do
    corrections=$((corrections + 1))
    (( corrections <= 2 ))
    failed_sha=$(git rev-parse "$control_sha^")
    [[ "$(git rev-list --parents -n1 "$control_sha")" == "$control_sha $failed_sha" ]]
    control_changes_only "$failed_sha" "$control_sha"
    failed_request=$(git show "$failed_sha:$request")
    validate_request <<< "$failed_request" >/dev/null
    [[ "$(jq -er .source_sha <<< "$failed_request")" == "$verified_sha" ]]
    [[ "$(jq -er .tag <<< "$failed_request")" == "v$(jq -er .version src-tauri/tauri.conf.json)" ]]
    original_control=$(jq -er .expected_sha <<< "$failed_request")
    [[ "$(git rev-list --parents -n1 "$failed_sha")" == "$failed_sha $original_control" ]]
    [[ "$(git diff --name-only --no-renames "$original_control" "$failed_sha")" == "$request" ]]
    echo "Checking prior failed Stable release request $failed_sha"
    gh api --method GET "repos/$GITHUB_REPOSITORY/actions/workflows/release.yml/runs" -f head_sha="$failed_sha" -f branch=master -f status=failure \
      | jq -e --arg sha "$failed_sha" '.workflow_runs | any(.head_sha == $sha and .conclusion == "failure" and .event == "push")' >/dev/null
    control_sha="$original_control"
  done
  if [[ "$control_sha" != "$verified_sha" ]]; then
    control_changes_only "$verified_sha" "$control_sha"
  fi
  source_sha="$verified_sha"
  request_mode=true
  if [[ "$release_prerelease" == true && "$nightly_only" == false ]]; then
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
# An independently bumped package manifest or lock would produce misleading
# installer metadata and package names. All app manifests and root lock
# records must identify the same Stable base version, even for Nightly.
python3 - <<'PYTHON'
import json
import tomllib
from pathlib import Path

def read_json(path: str) -> dict:
    return json.loads(Path(path).read_text(encoding="utf-8"))

def read_toml(path: str) -> dict:
    with Path(path).open("rb") as source:
        return tomllib.load(source)

expected = read_json("src-tauri/tauri.conf.json")["version"]
npm = read_json("package.json")
npm_lock = read_json("package-lock.json")
cargo = read_toml("src-tauri/Cargo.toml")["package"]
cargo_lock = read_toml("src-tauri/Cargo.lock")["package"]
app_records = [package for package in cargo_lock if package["name"] == cargo["name"]]
if len(app_records) != 1:
    raise SystemExit("Cargo.lock must contain exactly one application package")
versions = {
    "package.json": npm["version"],
    "package-lock.json": npm_lock["version"],
    "package-lock.json root": npm_lock["packages"][""]["version"],
    "src-tauri/Cargo.toml": cargo["version"],
    "src-tauri/Cargo.lock": app_records[0]["version"],
}
for path, version in versions.items():
    if version != expected:
        raise SystemExit(f"{path} version {version!r} does not match Tauri {expected!r}")
print(f"Verified the synchronized application version {expected}")
PYTHON
# Release only the exact source commit whose CI succeeded on master.
echo "Checking verified source CI"
gh api --method GET "repos/$GITHUB_REPOSITORY/actions/workflows/$ci_workflow/runs" -f head_sha="$source_sha" -f branch=master -f status=success \
  | jq -e --arg sha "$source_sha" '.workflow_runs | any(.head_sha == $sha and .conclusion == "success" and .event == "push")' >/dev/null
# An existing tag must dereference to the approved source. For an explicit
# branch request without a tag, GitHub can create a draft targeting the exact
# SHA and create its tag on publication; do not call the restricted Git refs
# endpoint. A tag-triggered release still requires its exact tag.
remote=$(git ls-remote --tags origin "refs/tags/$tag" "refs/tags/$tag^{}")
if [[ -n "$remote" ]]; then
  [[ "$(awk '{print $1}' <<< "$remote" | tail -1)" == "$source_sha" ]]
else
  [[ "$request_mode" == true ]]
fi
# Retrying can reuse the same draft. No public release is created until all bundles succeed.
lookup_release() {
  local result id owner name
  owner=${GITHUB_REPOSITORY%%/*}
  name=${GITHUB_REPOSITORY#*/}
  # REST by tag alone cannot find a pending draft tag. Use the same exact
  # GraphQL lookup as gh release view, but distinguish an authorized null
  # from API errors: gh release view can mask a failed lookup with a 404
  # from the competing published-tag request.
  echo "Querying exact release tag via GraphQL" >&2
  result=$(gh api graphql -f query='query($owner:String!,$name:String!,$tag:String!){repository(owner:$owner,name:$name){nameWithOwner release(tagName:$tag){databaseId tagName}}}' \
    -f owner="$owner" -f name="$name" -f tag="$tag") || return 1
  jq -e --arg repo "$GITHUB_REPOSITORY" '
    ((has("errors") | not) or (.errors | type == "array" and length == 0))
    and (.data.repository | type == "object" and .nameWithOwner == $repo and has("release"))' <<< "$result" >/dev/null || return 1
  if jq -e '.data.repository.release == null' <<< "$result" >/dev/null; then
    return 0
  fi
  id=$(jq -er --arg tag "$tag" '.data.repository.release
    | select(.tagName == $tag) | .databaseId
    | select(type == "number" and . > 0 and . == floor)' <<< "$result") || return 1
  echo "Reading exact release ID $id" >&2
  result=$(gh api "repos/$GITHUB_REPOSITORY/releases/$id") || return 1
  jq -ce --argjson id "$id" --arg tag "$tag" 'select(.id == $id and .tag_name == $tag)' <<< "$result"
}
echo "Looking up release draft"
release=$(lookup_release)
if [[ -z "$release" ]]; then
  flags=()
  [[ -z "$remote" ]] || flags+=(--verify-tag)
  if [[ "$release_prerelease" == true ]]; then flags+=(--prerelease); fi
  echo "Creating exact-target release draft"
  gh release create "$tag" --draft --target "$source_sha" --title "$release_product $tag" --notes-file "$release_notes" "${flags[@]}"
  # The exact query may lag a successful create. Poll only an authorized
  # null result; an inaccessible or malformed response stops immediately.
  for attempt in {1..12}; do
    release=$(lookup_release)
    if [[ -n "$release" ]]; then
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
  [[ -n "$remote" ]]
fi
printf 'tag=%s\nsource_sha=%s\nrelease_id=%s\nprerelease=%s\nrequest_mode=%s\n' "$tag" "$source_sha" "$release_id" "$release_prerelease" "$request_mode" >> "$GITHUB_OUTPUT"
