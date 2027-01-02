#!/usr/bin/env bash
# Exercise the release gate locally without network or GitHub credentials.
set -euo pipefail
scripts=$(cd "$(dirname "$0")" && pwd)
base=$(mktemp -d)
trap 'rm -rf "$base"' EXIT
mkdir "$base/bin"
cat > "$base/bin/gh" <<'MOCK'
#!/usr/bin/env bash
set -euo pipefail
tag=${MOCK_TAG:-v1.2.3}
pre=${MOCK_PRERELEASE:-false}
prefix=${MOCK_PREFIX:-Test.App_1.2.3_}
case "$*" in
  'api --method GET '*'/actions/workflows/release.yml/runs '*)
    jq -nc --arg first "${MOCK_FAILED_SHA:-}" --arg second "${MOCK_FAILED_SHA2:-}" --arg third "${MOCK_FAILED_SHA3:-}" --arg conclusion "${MOCK_FAILED_CONCLUSION:-failure}"       '{workflow_runs:([$first,$second,$third] | map({head_sha:.,conclusion:$conclusion,event:"push"}))}';;
  'api --method GET '*'/actions/workflows/'*'/runs '*)
    printf '{"workflow_runs":[{"head_sha":"%s","conclusion":"%s","event":"push"}]}\n' "$MOCK_SHA" "${MOCK_CI:-success}";;
  'api --method POST '*'/git/refs '*)
    echo 'Unexpected direct Git refs write' >&2; exit 99;;
  'api graphql '*)
    [[ "$*" == *" -f owner=example -f name=app -f tag=$tag" ]]
    pending=null
    if [[ -e "$MOCK_STATE" ]]; then
      count=$(cat "$MOCK_STATE")
      printf '%s\n' "$((count + 1))" > "$MOCK_STATE"
      if (( count >= ${MOCK_VISIBILITY_DELAY:-2} )); then
        pending=$(jq -nc --arg tag "$tag" '{databaseId:123,tagName:$tag}')
      fi
    fi
    case "${MOCK_LOOKUP_ISSUE:-}" in
      forbidden) echo 'HTTP 403: Resource not accessible by integration' >&2; exit 1;;
      graphql-error) printf '{"errors":[{"message":"Resource not accessible"}],"data":{"repository":{"nameWithOwner":"example/app","release":null}}}\n';;
      missing-repository) printf '{"data":{"repository":null}}\n';;
      missing-release) printf '{"data":{"repository":{"nameWithOwner":"example/app"}}}\n';;
      wrong-repository) printf '{"data":{"repository":{"nameWithOwner":"another/app","release":null}}}\n';;
      wrong-tag) printf '{"data":{"repository":{"nameWithOwner":"example/app","release":{"databaseId":123,"tagName":"v9.9.9"}}}}\n';;
      invalid-id) jq -nc --arg tag "$tag" '{data:{repository:{nameWithOwner:"example/app",release:{databaseId:0,tagName:$tag}}}}';;
      *) jq -nc --argjson pending "$pending" '{data:{repository:{nameWithOwner:"example/app",release:$pending}}}';;
    esac;;
  "release create $tag --draft --target "*)
    if [[ "$tag" == nightly-* ]]; then [[ " $* " == *" --prerelease "* ]]; else [[ " $* " != *" --prerelease "* ]]; fi
    [[ ! -e "$MOCK_STATE" ]] || { echo 'Duplicate create attempted' >&2; exit 99; }
    [[ "$*" == *"--target $MOCK_SHA "* ]]
    if [[ -n "$(git ls-remote --tags origin "refs/tags/$tag")" ]]; then
      [[ " $* " == *" --verify-tag "* ]]
    else
      [[ " $* " != *" --verify-tag "* ]]
    fi
    printf '0\n' > "$MOCK_STATE";;
  'api '*'/releases/tags/v1.2.3')
    # Stable remains independent of the Nightly draft fixture. A complete
    # published package matrix (not just a request or draft) is necessary.
    [[ -e "$MOCK_STABLE_PUBLIC" ]] || exit 1
    names=$(jq -nc '[ "amd64.AppImage","x64-setup.exe","universal.app.tar.gz","amd64.deb" ] | map("Test.App_1.2.3_" + .) | . + ["installer-catalog.toml", "yog-release.json"]')
    jq -nc --argjson names "$names" --arg issue "${MOCK_STABLE_ISSUE:-}" '
      {id:123,tag_name:"v1.2.3",draft:false,prerelease:false,assets:($names | map({name:.,state:"uploaded",size:42}))}
      | if $issue == "draft" then .draft = true
        elif $issue == "prerelease" then .prerelease = true
        elif $issue == "wrong-tag" then .tag_name = "v9.9.9"
        elif $issue == "missing" then .assets |= .[:-1]
        elif $issue == "empty" then .assets[-1].size = 0
        elif $issue == "starter" then .assets[-1].state = "starter"
        else . end';;
  'api '*'/releases/123')
    [[ "${MOCK_LOOKUP_ISSUE:-}" != rest-forbidden ]] || { echo 'HTTP 403: Resource not accessible by integration' >&2; exit 1; }
    draft=true
    [[ ! -e "$MOCK_PUBLISHED" ]] || draft=false
    names=$(jq -nc --arg prefix "$prefix" '["amd64.AppImage","x64-setup.exe","universal.app.tar.gz","amd64.deb"] | map($prefix + .) | . + ["installer-catalog.toml", "yog-release.json"]')
    jq -nc --arg tag "$tag" --argjson pre "$pre" --arg sha "${MOCK_DRAFT_SHA:-$MOCK_SHA}" --argjson draft "$draft" --argjson names "$names" --arg issue "${MOCK_ASSET_ISSUE:-}" '
      {id:123,tag_name:$tag,prerelease:$pre,draft:$draft,target_commitish:$sha,assets:($names | map({name:.,state:"uploaded",size:42}))}
      | if $issue == "missing" then .assets |= .[:-1]
        elif $issue == "missing-catalog" then .assets |= map(select(.name != "installer-catalog.toml"))
        elif $issue == "empty" then .assets[-1].size = 0
        elif $issue == "starter" then .assets[-1].state = "starter"
        elif $issue == "no-size" then del(.assets[-1].size)
        else . end';;
  "release edit $tag --draft=false")
    if [[ -z "$(git ls-remote --tags origin "refs/tags/$tag")" ]]; then
      git push --quiet origin "$MOCK_SHA:refs/tags/$tag"
      printf 'tag created on publication\n' >> "$MOCK_TAG_CREATES"
    fi
    touch "$MOCK_PUBLISHED";;
  *) printf 'Unexpected gh invocation: %s\n' "$*" >&2; exit 99;;
esac
MOCK
cat > "$base/bin/sleep" <<'MOCK'
#!/usr/bin/env bash
set -euo pipefail
[[ "$*" == 5 ]]
printf 'wait\n' >> "$MOCK_WAITS"
MOCK
chmod +x "$base/bin/gh" "$base/bin/sleep"
export PATH="$base/bin:$PATH"
export GITHUB_REPOSITORY=example/app GITHUB_REF_TYPE=tag GITHUB_REF_NAME=v1.2.3 GITHUB_OUTPUT="$base/output"
export MOCK_STATE="$base/draft" MOCK_PUBLISHED="$base/published" MOCK_WAITS="$base/waits"
git init --quiet --bare "$base/remote"
mkdir "$base/source"
cd "$base/source"
git init --quiet
git config user.name test
git config user.email test@example.invalid
git remote add origin "$base/remote"
mkdir -p src-tauri docs/releases
printf '{"version":"1.2.3","productName":"Test App","identifier":"dev.test.app","mainBinaryName":"test-app","app":{"windows":[{"title":"Test App"}]},"bundle":{"icon":["icons/icon.ico"]}}\n' > src-tauri/tauri.conf.json
printf '# Release notes\n' > docs/releases/1.2.3.md
printf '# Nightly notes\n' > docs/releases/nightly.md
printf '{"name":"test-app","version":"1.2.3"}\n' > package.json
printf '{"name":"test-app","version":"1.2.3","packages":{"":{"name":"test-app","version":"1.2.3"}}}\n' > package-lock.json
printf '[package]\nname = "test-app"\nversion = "1.2.3"\n' > src-tauri/Cargo.toml
printf '[[package]]\nname = "test-app"\nversion = "1.2.3"\n' > src-tauri/Cargo.lock
git add .
git commit --quiet -m source
export MOCK_SHA=$(git rev-parse HEAD)
git push --quiet origin HEAD:refs/heads/master
gate() { bash "$scripts/prepare-release.sh" ci.yml; }
# Only pushed tags are release triggers. No tag or version mismatch can create a draft.
if GITHUB_REF_TYPE=branch GITHUB_REF_NAME=master gate; then echo 'branch accepted' >&2; exit 1; fi
if GITHUB_REF_NAME=v9.9.9 gate; then echo 'wrong version tag accepted' >&2; exit 1; fi
if gate; then echo 'missing tag accepted' >&2; exit 1; fi
[[ ! -e "$MOCK_STATE" ]]
# A missing or failing CI run cannot create a draft, even if the tag is present.
git push --quiet origin "$MOCK_SHA:refs/tags/v1.2.3"
# Each package identity must match Tauri, independently of CI's result.
for manifest in package.json package-lock.json src-tauri/Cargo.toml src-tauri/Cargo.lock; do
  cp "$manifest" "$base/manifest"
  sed 's/1\.2\.3/9.9.9/g' "$base/manifest" > "$manifest"
  if gate; then echo "mismatched $manifest accepted" >&2; exit 1; fi
  mv "$base/manifest" "$manifest"
  [[ ! -e "$MOCK_STATE" ]]
done
cp package-lock.json "$base/manifest"
jq '.packages[""].version = "9.9.9"' "$base/manifest" > package-lock.json
if gate; then echo 'mismatched npm lock root accepted' >&2; exit 1; fi
mv "$base/manifest" package-lock.json
[[ ! -e "$MOCK_STATE" ]]
cp src-tauri/Cargo.lock "$base/manifest"
cat "$base/manifest" >> src-tauri/Cargo.lock
if gate; then echo 'duplicate Cargo application package accepted' >&2; exit 1; fi
mv "$base/manifest" src-tauri/Cargo.lock
[[ ! -e "$MOCK_STATE" ]]
if MOCK_CI=failure gate; then echo 'CI failure accepted' >&2; exit 1; fi
if MOCK_SHA=0000000000000000000000000000000000000000 gate; then echo 'wrong CI commit accepted' >&2; exit 1; fi
[[ ! -e "$MOCK_STATE" ]]
# Only an explicitly authorized GraphQL null is absence. A forbidden,
# malformed, mismatched or partial response must not trigger creation.
for issue in forbidden graphql-error missing-repository missing-release wrong-repository wrong-tag invalid-id; do
  if MOCK_LOOKUP_ISSUE="$issue" gate; then echo "invalid lookup accepted: $issue" >&2; exit 1; fi
  [[ ! -e "$MOCK_STATE" ]]
done
# Valid tagged source creates only one draft, even when two exact queries lag.
gate
[[ "$(wc -l < "$MOCK_WAITS")" == 2 ]]
grep -Fx "source_sha=$MOCK_SHA" "$GITHUB_OUTPUT"
grep -Fx 'release_id=123' "$GITHUB_OUTPUT"
[[ -e "$MOCK_STATE" ]]
# An inaccessible existing draft lookup fails closed rather than creating another.
if MOCK_LOOKUP_ISSUE=rest-forbidden gate; then echo 'inaccessible draft accepted' >&2; exit 1; fi
# A stale/wrong draft cannot be accepted, even when the tag matches.
if MOCK_DRAFT_SHA=0000000000000000000000000000000000000000 gate; then echo 'wrong draft target accepted' >&2; exit 1; fi
# Reuse the same draft safely; then publish after all builds.
gate
export SOURCE_SHA="$MOCK_SHA" RELEASE_TAG=v1.2.3 RELEASE_ID=123
for issue in missing missing-catalog empty starter no-size; do
  if MOCK_ASSET_ISSUE="$issue" bash "$scripts/publish-release.sh"; then echo "bad asset accepted: $issue" >&2; exit 1; fi
  [[ ! -e "$MOCK_PUBLISHED" ]]
done
if MOCK_DRAFT_SHA=0000000000000000000000000000000000000000 bash "$scripts/publish-release.sh"; then echo 'wrong draft target with matching tag accepted' >&2; exit 1; fi
[[ ! -e "$MOCK_PUBLISHED" ]]
# Missing or mismatched tags are never created or moved by the workflow.
git push --quiet origin :refs/tags/v1.2.3
if bash "$scripts/publish-release.sh"; then echo 'missing tag accepted by publish' >&2; exit 1; fi
[[ -z "$(git ls-remote --tags origin)" && ! -e "$MOCK_PUBLISHED" ]]
git commit --quiet --allow-empty -m other
other_sha=$(git rev-parse HEAD)
git push --quiet origin "$other_sha:refs/tags/v1.2.3"
git checkout --quiet --detach "$MOCK_SHA"
if gate; then echo 'wrong tag accepted by prepare' >&2; exit 1; fi
if bash "$scripts/publish-release.sh"; then echo 'wrong tag accepted by publish' >&2; exit 1; fi
[[ "$(git ls-remote --tags origin refs/tags/v1.2.3 | cut -f1)" == "$other_sha" && ! -e "$MOCK_PUBLISHED" ]]
# Correct existing tag, complete and uploaded matrix: publish once.
git push --quiet origin :refs/tags/v1.2.3
git push --quiet origin "$MOCK_SHA:refs/tags/v1.2.3"
bash "$scripts/publish-release.sh"
[[ -e "$MOCK_PUBLISHED" ]]
[[ "$(git ls-remote --tags origin refs/tags/v1.2.3 | cut -f1)" == "$MOCK_SHA" ]]
# If a newly created draft never appears, stop after 12 attempts rather than creating again.
rm "$MOCK_STATE" "$MOCK_WAITS" "$MOCK_PUBLISHED"
if MOCK_VISIBILITY_DELAY=999 gate; then echo 'invisible draft accepted' >&2; exit 1; fi
[[ "$(cat "$MOCK_STATE")" == 12 && "$(wc -l < "$MOCK_WAITS")" == 11 ]]
[[ ! -e "$MOCK_PUBLISHED" ]]
[[ "$(git ls-remote --tags origin refs/tags/v1.2.3 | cut -f1)" == "$MOCK_SHA" ]]

# Nightly is a separate prerelease with its own exact asset identity.
rm "$MOCK_STATE" "$MOCK_WAITS"
export MOCK_TAG=nightly-20261223-031020 MOCK_PRERELEASE=true MOCK_PREFIX=Test.App.Nightly_1.2.3-nightly.20261223.31020_
export GITHUB_REF_NAME="$MOCK_TAG" RELEASE_TAG="$MOCK_TAG"
git push --quiet origin "$MOCK_SHA:refs/tags/$MOCK_TAG"
gate
grep -Fx 'prerelease=true' "$GITHUB_OUTPUT"
if MOCK_PRERELEASE=false gate; then echo 'wrong Nightly prerelease flag accepted' >&2; exit 1; fi
if MOCK_PRERELEASE=false bash "$scripts/publish-release.sh"; then echo 'wrong Nightly publish flag accepted' >&2; exit 1; fi
if MOCK_PREFIX=Test.App_1.2.3_ bash "$scripts/publish-release.sh"; then echo 'Stable packages accepted for Nightly' >&2; exit 1; fi
[[ ! -e "$MOCK_PUBLISHED" ]]
bash "$scripts/publish-release.sh"
[[ -e "$MOCK_PUBLISHED" ]]
[[ "$(git ls-remote --tags origin "refs/tags/$MOCK_TAG" | cut -f1)" == "$MOCK_SHA" ]]

# Branch release requests are exactly one file, with an explicit publish
# flag, exact channel tag, and a linear chain from the verified source.
rm "$MOCK_STATE" "$MOCK_WAITS" "$MOCK_PUBLISHED"
export MOCK_TAG=v1.2.3 MOCK_PRERELEASE=false MOCK_PREFIX=Test.App_1.2.3_
export GITHUB_REF_TYPE=branch GITHUB_REF_NAME=master GITHUB_EVENT_NAME=push
export MOCK_TAG_CREATES="$base/tag-creates"
git checkout --quiet --detach "$MOCK_SHA"
git push --quiet origin :refs/tags/v1.2.3
mkdir -p .github/workflows
printf 'release control\n' > .github/workflows/release.yml
git add .github/workflows/release.yml
git commit --quiet -m release-control
control_sha=$(git rev-parse HEAD)
request() {
  jq -nc --arg source "$1" --arg control "$2" --arg tag "$3" --argjson publish "$4" \
    '{source_sha:$source,expected_sha:$control,tag:$tag,publish:$publish}' > binary-release-request.json
  git add binary-release-request.json
  git commit --quiet -m request
  export GITHUB_SHA=$(git rev-parse HEAD)
}
# A Stable request immediately following the exact verified source has no
# unreviewed content or mandatory no-op control commit. Recovery of a failed
# direct request still requires an allowlisted correction and failed run.
git checkout --quiet --detach "$MOCK_SHA"
request "$MOCK_SHA" "$MOCK_SHA" v1.2.3 true
if MOCK_CI=failure gate; then echo 'unverified direct source accepted' >&2; exit 1; fi
[[ ! -e "$MOCK_STATE" ]]
direct_request=$(git rev-parse HEAD)
gate
grep -Fx "source_sha=$MOCK_SHA" "$GITHUB_OUTPUT"
rm "$MOCK_STATE" "$MOCK_WAITS"
[[ ! -e "$MOCK_TAG_CREATES" ]]
mkdir -p .github/workflows
printf 'direct request correction\n' > .github/workflows/release.yml
git add .github/workflows/release.yml
git commit --quiet -m direct-request-correction
direct_control=$(git rev-parse HEAD)
request "$MOCK_SHA" "$direct_control" v1.2.3 true
if MOCK_FAILED_SHA="$direct_request" MOCK_FAILED_CONCLUSION=success gate; then echo 'nonfailed direct recovery accepted' >&2; exit 1; fi
if MOCK_FAILED_SHA="$MOCK_SHA" gate; then echo 'unrelated direct failure accepted' >&2; exit 1; fi
[[ ! -e "$MOCK_STATE" ]]
MOCK_FAILED_SHA="$direct_request" gate
grep -Fx "source_sha=$MOCK_SHA" "$GITHUB_OUTPUT"
rm "$MOCK_STATE" "$MOCK_WAITS"
[[ ! -e "$MOCK_TAG_CREATES" ]]
git checkout --quiet --detach "$control_sha"
# Missing approval and stale/forged SHA must not create either a tag or draft.
request "$MOCK_SHA" "$control_sha" v1.2.3 false
if gate; then echo 'unapproved request accepted' >&2; exit 1; fi
git checkout --quiet --detach "$control_sha"
request "$MOCK_SHA" "$MOCK_SHA" v1.2.3 true
if gate; then echo 'wrong control parent accepted' >&2; exit 1; fi
git checkout --quiet --detach "$control_sha"
request "$MOCK_SHA" "$control_sha" v9.9.9 true
if gate; then echo 'mismatched version accepted' >&2; exit 1; fi
git checkout --quiet --detach "$control_sha"
request "$MOCK_SHA" "$control_sha" v1.2.3 true
if GITHUB_EVENT_NAME=workflow_dispatch gate; then echo 'manual branch dispatch accepted' >&2; exit 1; fi
if GITHUB_SHA="$control_sha" gate; then echo 'wrong event commit accepted' >&2; exit 1; fi
if MOCK_CI=failure gate; then echo 'unverified branch source accepted' >&2; exit 1; fi
[[ ! -e "$MOCK_TAG_CREATES" && ! -e "$MOCK_STATE" ]]
[[ -z "$(git ls-remote --tags origin refs/tags/v1.2.3)" ]]
# A non-release-control change is forbidden, even if source CI passed.
git checkout --quiet --detach "$MOCK_SHA"
printf 'not release control\n' > app.txt
git add app.txt
git commit --quiet -m invalid-control
bad_control=$(git rev-parse HEAD)
request "$MOCK_SHA" "$bad_control" v1.2.3 true
if gate; then echo 'source changes in control accepted' >&2; exit 1; fi
git checkout --quiet --detach "$control_sha"
printf 'hidden source edit\n' > app.txt
git add app.txt
request "$MOCK_SHA" "$control_sha" v1.2.3 true
if gate; then echo 'extra request file accepted' >&2; exit 1; fi
[[ ! -e "$MOCK_TAG_CREATES" && ! -e "$MOCK_STATE" ]]
git checkout --quiet --detach "$control_sha"
request "$MOCK_SHA" "$control_sha" v1.2.3 true
git push --quiet origin "$other_sha:refs/tags/v1.2.3"
if gate; then echo 'existing wrong tag accepted' >&2; exit 1; fi
[[ "$(git ls-remote --tags origin refs/tags/v1.2.3 | cut -f1)" == "$other_sha" ]]
[[ ! -e "$MOCK_TAG_CREATES" && ! -e "$MOCK_STATE" ]]
git push --quiet origin :refs/tags/v1.2.3
# Recover only from a prior failed request plus a control-only correction.
export MOCK_FAILED_SHA=$(git rev-parse HEAD)
printf 'corrected release control\n' > .github/workflows/release.yml
git add .github/workflows/release.yml
git commit --quiet -m release-control-correction
control_sha=$(git rev-parse HEAD)
request "$MOCK_SHA" "$control_sha" v1.2.3 true
if MOCK_FAILED_CONCLUSION=success gate; then echo 'nonfailed request recovery accepted' >&2; exit 1; fi
if MOCK_FAILED_SHA="$MOCK_SHA" gate; then echo 'unrelated failed run accepted' >&2; exit 1; fi
# A second known failure and correction are supported, but not a third.
export MOCK_FAILED_SHA2=$(git rev-parse HEAD)
printf 'second release control correction\n' > .github/workflows/release.yml
git add .github/workflows/release.yml
git commit --quiet -m release-control-correction
control_sha=$(git rev-parse HEAD)
request "$MOCK_SHA" "$control_sha" v1.2.3 true
if MOCK_FAILED_SHA2="$MOCK_SHA" gate; then echo 'unrelated second failure accepted' >&2; exit 1; fi
retry_sha=$(git rev-parse HEAD)
printf 'third release control correction\n' > .github/workflows/release.yml
git add .github/workflows/release.yml
git commit --quiet -m third-correction
third_control=$(git rev-parse HEAD)
request "$MOCK_SHA" "$third_control" v1.2.3 true
if gate; then echo 'third correction accepted' >&2; exit 1; fi
git checkout --quiet --detach "$retry_sha"
export GITHUB_SHA="$retry_sha"
gate
[[ -z "$(git ls-remote --tags origin refs/tags/v1.2.3)" && ! -e "$MOCK_TAG_CREATES" ]]
grep -Fx "source_sha=$MOCK_SHA" "$GITHUB_OUTPUT"
grep -Fx 'prerelease=false' "$GITHUB_OUTPUT"
gate
[[ ! -e "$MOCK_TAG_CREATES" ]]
stable_request_sha=$(git rev-parse HEAD)
# Publish runs on the original verified source, never the control or request.
git checkout --quiet --detach "$MOCK_SHA"
export SOURCE_SHA="$MOCK_SHA" RELEASE_TAG=v1.2.3 RELEASE_ID=123
if bash "$scripts/publish-release.sh"; then echo 'missing tag accepted without request mode' >&2; exit 1; fi
for issue in missing empty starter; do
  if REQUEST_MODE=true MOCK_ASSET_ISSUE="$issue" bash "$scripts/publish-release.sh"; then echo 'incomplete request draft published' >&2; exit 1; fi
done
if REQUEST_MODE=true MOCK_DRAFT_SHA="$other_sha" bash "$scripts/publish-release.sh"; then echo 'wrong request draft target accepted' >&2; exit 1; fi
[[ -z "$(git ls-remote --tags origin refs/tags/v1.2.3)" && ! -e "$MOCK_PUBLISHED" ]]
REQUEST_MODE=true bash "$scripts/publish-release.sh"
[[ -e "$MOCK_PUBLISHED" ]]
[[ "$(git ls-remote --tags origin refs/tags/v1.2.3 | cut -f1)" == "$MOCK_SHA" ]]
[[ "$(wc -l < "$MOCK_TAG_CREATES")" == 1 ]]
# Re-running publish cannot create another tag.
REQUEST_MODE=true bash "$scripts/publish-release.sh"
[[ "$(wc -l < "$MOCK_TAG_CREATES")" == 1 ]]

# Only the exact second request can ask for Nightly, and Stable must already
# be publicly available from the same source with all required assets.
export MOCK_STABLE_PUBLIC="$base/stable-public"
mv "$MOCK_PUBLISHED" "$MOCK_STABLE_PUBLIC"
rm "$MOCK_STATE" "$MOCK_WAITS" "$MOCK_TAG_CREATES"
export MOCK_TAG=nightly-20261224-153000 MOCK_PRERELEASE=true MOCK_PREFIX=Test.App.Nightly_1.2.3-nightly.20261224.153000_
git checkout --quiet --detach "$control_sha"
request "$MOCK_SHA" "$control_sha" "$MOCK_TAG" true
if gate; then echo 'Nightly without Stable parent accepted' >&2; exit 1; fi
git checkout --quiet --detach "$stable_request_sha"
request "$MOCK_SHA" "$stable_request_sha" nightly-20260230-123456 true
if gate; then echo 'invalid Nightly timestamp accepted' >&2; exit 1; fi
git checkout --quiet --detach "$stable_request_sha"
request "$MOCK_SHA" "$control_sha" "$MOCK_TAG" true
if gate; then echo 'stale expected parent accepted' >&2; exit 1; fi
stale_nightly_sha=$(git rev-parse HEAD)
# A single failed paired request can be corrected without rewriting history.
# Both the prior Stable and its artifact matrix must still be verified.
printf 'nightly request recovery\n' > .github/workflows/release.yml
git add .github/workflows/release.yml
git commit --quiet -m nightly-recovery-control
nightly_recovery_control=$(git rev-parse HEAD)
nightly_retry_request() {
  jq -nc --arg source "$1" --arg control "$2" --arg tag "$3" \
    '{source_sha:$source,expected_sha:$control,tag:$tag,publish:true,nightly_retry:true}' > binary-release-request.json
  git add binary-release-request.json
  git commit --quiet -m nightly-retry
  export GITHUB_SHA=$(git rev-parse HEAD)
}
nightly_retry_request "$MOCK_SHA" "$nightly_recovery_control" "$MOCK_TAG"
if MOCK_FAILED_SHA3="$stale_nightly_sha" MOCK_FAILED_CONCLUSION=success gate; then echo 'successful Nightly retry accepted' >&2; exit 1; fi
if MOCK_FAILED_SHA3="$MOCK_SHA" gate; then echo 'unrelated Nightly failure accepted' >&2; exit 1; fi
if MOCK_FAILED_SHA3="$stale_nightly_sha" MOCK_STABLE_ISSUE=missing gate; then echo 'Nightly retry missing Stable assets accepted' >&2; exit 1; fi
if MOCK_FAILED_SHA3="$stale_nightly_sha" MOCK_CI=failure gate; then echo 'Nightly retry failed CI accepted' >&2; exit 1; fi
[[ ! -e "$MOCK_STATE" ]]
MOCK_FAILED_SHA3="$stale_nightly_sha" gate
grep -Fx "source_sha=$MOCK_SHA" "$GITHUB_OUTPUT"
rm "$MOCK_STATE" "$MOCK_WAITS"
# The longest paired recovery fits the exact ten-object checkout.
git push --quiet origin HEAD:refs/heads/retry-preview
git clone --quiet --depth 10 --branch retry-preview "file://$base/remote" "$base/retry-shallow"
(
  cd "$base/retry-shallow"
  [[ "$(git rev-list --count HEAD)" == 10 ]]
  [[ "$(git rev-parse --is-shallow-repository)" == true ]]
  MOCK_FAILED_SHA3="$stale_nightly_sha" gate
)
rm "$MOCK_STATE" "$MOCK_WAITS"
git checkout --quiet --detach "$nightly_recovery_control"
nightly_retry_request "$MOCK_SHA" "$nightly_recovery_control" nightly-20261224-153001
if MOCK_FAILED_SHA3="$stale_nightly_sha" gate; then echo 'changed retry tag accepted' >&2; exit 1; fi
git checkout --quiet --detach "$stale_nightly_sha"
printf 'unreviewed application edit\n' > app.txt
git add app.txt
git commit --quiet -m invalid-nightly-recovery
invalid_recovery_control=$(git rev-parse HEAD)
nightly_retry_request "$MOCK_SHA" "$invalid_recovery_control" "$MOCK_TAG"
if MOCK_FAILED_SHA3="$stale_nightly_sha" gate; then echo 'Nightly retry with source edit accepted' >&2; exit 1; fi
[[ ! -e "$MOCK_STATE" ]]
git checkout --quiet --detach "$stable_request_sha"
printf 'hidden source edit\n' > app.txt
git add app.txt
request "$MOCK_SHA" "$stable_request_sha" "$MOCK_TAG" true
if gate; then echo 'additional Nightly request edit accepted' >&2; exit 1; fi
git checkout --quiet --detach "$stable_request_sha"
request "$other_sha" "$stable_request_sha" "$MOCK_TAG" true
if gate; then echo 'wrong Nightly source accepted' >&2; exit 1; fi
git checkout --quiet --detach "$stable_request_sha"
request "$MOCK_SHA" "$stable_request_sha" "$MOCK_TAG" true
nightly_request_sha=$(git rev-parse HEAD)
# Stable is not complete if absent, draft, prerelease, missing assets or
# wrong source. None of these may create a Nightly tag or draft.
mv "$MOCK_STABLE_PUBLIC" "$MOCK_STABLE_PUBLIC.hidden"
if gate; then echo 'missing public Stable accepted' >&2; exit 1; fi
mv "$MOCK_STABLE_PUBLIC.hidden" "$MOCK_STABLE_PUBLIC"
for issue in draft prerelease wrong-tag missing empty starter; do
  if MOCK_STABLE_ISSUE="$issue" gate; then echo "bad Stable release accepted: $issue" >&2; exit 1; fi
done
git push --quiet origin :refs/tags/v1.2.3
git push --quiet origin "$other_sha:refs/tags/v1.2.3"
if gate; then echo 'wrong Stable source tag accepted' >&2; exit 1; fi
git push --quiet origin :refs/tags/v1.2.3
git push --quiet origin "$MOCK_SHA:refs/tags/v1.2.3"
if MOCK_CI=failure gate; then echo 'failed source CI accepted for Nightly' >&2; exit 1; fi
git push --quiet origin "$other_sha:refs/tags/$MOCK_TAG"
if gate; then echo 'wrong existing Nightly source accepted' >&2; exit 1; fi
[[ "$(git ls-remote --tags origin "refs/tags/$MOCK_TAG" | cut -f1)" == "$other_sha" ]]
git push --quiet origin ":refs/tags/$MOCK_TAG"
[[ ! -e "$MOCK_TAG_CREATES" && ! -e "$MOCK_STATE" ]]
[[ -z "$(git ls-remote --tags origin "refs/tags/$MOCK_TAG")" ]]
# A second Stable request or third Nightly request cannot be added to this
# chain. A new approved source/control sequence is required instead.
git checkout --quiet --detach "$stable_request_sha"
request "$MOCK_SHA" "$stable_request_sha" v1.2.3 true
if gate; then echo 'duplicate Stable request accepted' >&2; exit 1; fi
git checkout --quiet --detach "$nightly_request_sha"
request "$MOCK_SHA" "$nightly_request_sha" nightly-20261224-153001 true
if gate; then echo 'third request accepted' >&2; exit 1; fi
git checkout --quiet --detach "$nightly_request_sha"
export GITHUB_SHA="$nightly_request_sha"
gate
[[ -z "$(git ls-remote --tags origin "refs/tags/$MOCK_TAG")" && ! -e "$MOCK_TAG_CREATES" ]]
grep -Fx "source_sha=$MOCK_SHA" "$GITHUB_OUTPUT"
grep -Fx "tag=$MOCK_TAG" "$GITHUB_OUTPUT"
grep -Fx "prerelease=true" "$GITHUB_OUTPUT"
gate
[[ ! -e "$MOCK_TAG_CREATES" ]]
# Exercise the exact eight-object shallow checkout used by GitHub Actions.
git push --quiet origin "$nightly_request_sha:refs/heads/master"
git clone --quiet --depth 8 --branch master "file://$base/remote" "$base/shallow"
(
  cd "$base/shallow"
  [[ "$(git rev-list --count HEAD)" == 8 ]]
  [[ "$(git rev-parse --is-shallow-repository)" == true ]]
  gate
)
[[ ! -e "$MOCK_TAG_CREATES" ]]
git checkout --quiet --detach "$MOCK_SHA"
export SOURCE_SHA="$MOCK_SHA" RELEASE_TAG="$MOCK_TAG" RELEASE_ID=123
REQUEST_MODE=true bash "$scripts/publish-release.sh"
[[ -e "$MOCK_PUBLISHED" ]]
[[ "$(git ls-remote --tags origin "refs/tags/$MOCK_TAG" | cut -f1)" == "$MOCK_SHA" ]]
[[ "$(wc -l < "$MOCK_TAG_CREATES")" == 1 ]]

# A separately reviewed Nightly-only request may follow a control commit
# directly, without modifying, requiring or moving the Stable distribution.
rm "$MOCK_STATE" "$MOCK_WAITS" "$MOCK_PUBLISHED" "$MOCK_TAG_CREATES"
mv "$MOCK_STABLE_PUBLIC" "$MOCK_STABLE_PUBLIC.hidden"
export MOCK_TAG=nightly-20261225-084000 MOCK_PREFIX=Test.App.Nightly_1.2.3-nightly.20261225.84000_
git checkout --quiet --detach "$MOCK_SHA"
mkdir -p .github/workflows
printf 'standalone nightly release control\n' > .github/workflows/release.yml
git add .github/workflows/release.yml
git commit --quiet -m nightly-only-control
nightly_control=$(git rev-parse HEAD)
nightly_only_request() {
  jq -nc --arg source "$1" --arg control "$2" --arg tag "$3" --argjson only "$4" \
    '{source_sha:$source,expected_sha:$control,tag:$tag,publish:true,nightly_only:$only}' > binary-release-request.json
  git add binary-release-request.json
  git commit --quiet -m nightly-only-request
  export GITHUB_SHA=$(git rev-parse HEAD)
}
# A standalone control commit is not a second application source revision.
# Even with successful CI for the selected source, it must not smuggle in
# application changes. Keep this check separate from the paired Stable path.
git checkout --quiet --detach "$MOCK_SHA"
printf 'unverified application change\n' > app.txt
git add app.txt
git commit --quiet -m invalid-nightly-control
invalid_nightly_control=$(git rev-parse HEAD)
nightly_only_request "$MOCK_SHA" "$invalid_nightly_control" "$MOCK_TAG" true
if gate; then echo 'nightly-only source change in control accepted' >&2; exit 1; fi
[[ ! -e "$MOCK_STATE" && ! -e "$MOCK_TAG_CREATES" ]]
git checkout --quiet --detach "$nightly_control"
nightly_only_request "$MOCK_SHA" "$nightly_control" v1.2.3 true
if gate; then echo 'nightly-only Stable tag accepted' >&2; exit 1; fi
git checkout --quiet --detach "$nightly_control"
nightly_only_request "$MOCK_SHA" "$nightly_control" "$MOCK_TAG" false
if gate; then echo 'nightly-only false accepted' >&2; exit 1; fi
git checkout --quiet --detach "$nightly_control"
nightly_only_request "$other_sha" "$nightly_control" "$MOCK_TAG" true
if gate; then echo 'nightly-only wrong source accepted' >&2; exit 1; fi
git checkout --quiet --detach "$nightly_control"
printf 'hidden source edit\n' > app.txt
git add app.txt
nightly_only_request "$MOCK_SHA" "$nightly_control" "$MOCK_TAG" true
if gate; then echo 'nightly-only additional edit accepted' >&2; exit 1; fi
git checkout --quiet --detach "$nightly_control"
nightly_only_request "$MOCK_SHA" "$nightly_control" "$MOCK_TAG" true
nightly_only_sha=$(git rev-parse HEAD)
if MOCK_CI=failure gate; then echo 'nightly-only failed source CI accepted' >&2; exit 1; fi
git push --quiet origin "$other_sha:refs/tags/$MOCK_TAG"
if gate; then echo 'nightly-only wrong existing tag accepted' >&2; exit 1; fi
git push --quiet origin ":refs/tags/$MOCK_TAG"
[[ ! -e "$MOCK_STATE" && ! -e "$MOCK_TAG_CREATES" ]]
gate
grep -Fx "source_sha=$MOCK_SHA" "$GITHUB_OUTPUT"
grep -Fx "tag=$MOCK_TAG" "$GITHUB_OUTPUT"
grep -Fx 'prerelease=true' "$GITHUB_OUTPUT"
git checkout --quiet --detach "$MOCK_SHA"
export SOURCE_SHA="$MOCK_SHA" RELEASE_TAG="$MOCK_TAG" RELEASE_ID=123
REQUEST_MODE=true bash "$scripts/publish-release.sh"
[[ "$(git ls-remote --tags origin "refs/tags/$MOCK_TAG" | cut -f1)" == "$MOCK_SHA" ]]
[[ "$(git ls-remote --tags origin refs/tags/v1.2.3 | cut -f1)" == "$MOCK_SHA" ]]
[[ "$(wc -l < "$MOCK_TAG_CREATES")" == 1 ]]
