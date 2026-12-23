#!/usr/bin/env bash
# No network or credentials; exercise the actual recovery script.
set -euo pipefail
scripts=$(cd "$(dirname "$0")" && pwd)
base=$(mktemp -d)
trap 'rm -rf "$base"' EXIT
mkdir -p "$base/bin" "$base/source/installer" "$base/source/src-tauri/src/toolchain"
printf '# catalog fixture\n' > "$base/source/installer/catalog.toml"
printf 'import sys\nfrom pathlib import Path\nPath(sys.argv[1]).write_text("{}\\n")\n' > "$base/source/installer/release_requirements.py"
printf '{"version":"2.10.0"}\n' > "$base/source/src-tauri/tauri.conf.json"
touch "$base/source/src-tauri/Cargo.toml" "$base/source/src-tauri/src/toolchain/tools.rs"
export TEST_BASE="$base" GITHUB_REPOSITORY=example/app
export TEST_SHA=86311810855c6a0db7782b3bab0de4d6c2ee22ca TEST_TAG=nightly-20261223-163404
jq -nc --arg sha "$TEST_SHA" --arg tag "$TEST_TAG" '{expected_sha:$sha,tag:$tag,release_id:494892964}' > "$base/request.json"
cat > "$base/bin/git" <<'MOCK'
#!/usr/bin/env bash
set -euo pipefail
case "$1" in
  rev-parse) echo "${TEST_TAG_SHA:-$TEST_SHA}";;
  ls-remote) printf '%s\trefs/tags/%s\n' "${TEST_TAG_SHA:-$TEST_SHA}" "$TEST_TAG";;
  archive) tar -c -C "$TEST_BASE/source" installer src-tauri;;
  *) exit 99;;
esac
MOCK
cat > "$base/bin/gh" <<'MOCK'
#!/usr/bin/env python3
import hashlib,json,os,pathlib,shutil,sys
base=pathlib.Path(os.environ["TEST_BASE"]); tag=os.environ["TEST_TAG"]; sha=os.environ["TEST_SHA"]
args=sys.argv[1:]; mode=os.environ.get("TEST_MODE","")
keys=[(929184056,87980536,"a60956b5d890ff22cd165e46b71cac55eb47ce9ede007058cba0e3a1b8df57c9","amd64.AppImage"),
(929183922,10338602,"c42cffe9d3580ebeba5f85843187abb69faffda3b5d635632600e7fb9389e183","amd64.deb"),
(929192939,7580324,"91fa6bb3d10220d109929587566302b62296fa44ccb20dafa8baedb8b8615d3c","x64-setup.exe")]
assets=[dict(id=i,size=s,digest="sha256:"+d,name="Yog.IDLE.Nightly_2.10.0-nightly.20261223.163404_"+n,state="uploaded") for i,s,d,n in keys]
if mode=="changed-binary": assets[0]["size"]=1
store=base/"assets";store.mkdir(exist_ok=True)
for path in store.iterdir():
    content=path.read_bytes()
    assets.append(dict(name=path.name,size=len(content),digest="sha256:"+hashlib.sha256(content).hexdigest(),state="uploaded"))
if args[0]=="api":
    if "/actions/workflows/" in " ".join(args):
        print(json.dumps({"workflow_runs":[{"head_sha":sha,"event":"push","conclusion":"failure" if mode=="bad-ci" else "success"}]}))
    elif "jobs?per_page=100" in args[1]:
        print(json.dumps({"jobs":[{"name":"publish","status":"in_progress"}] if mode=="active-publish" else [{"name":"build (macos-latest)","status":"queued"}]}))
    elif args[1].endswith("/releases/494892964"):
        print(json.dumps(dict(id=494892964,tag_name=tag,target_commitish=sha,draft=mode=="draft",prerelease=mode!="stable",assets=assets)))
    else: raise SystemExit(99)
elif args[:2]==["release","upload"]:
    assert args[2]==tag and "--clobber" not in args
    path=pathlib.Path(args[3]); destination=store/path.name
    assert not destination.exists()
    shutil.copyfile(path,destination)
    with (base/"mutations").open("a") as out: print(path.name,file=out)
    if mode=="upload-race": raise SystemExit(1)
elif args[:2]==["release","download"]:
    assert args[2]==tag
    name=args[args.index("--pattern")+1]; directory=pathlib.Path(args[args.index("--dir")+1])
    shutil.copyfile(store/name,directory/name)
else:
    raise SystemExit("unexpected GH command: "+repr(args))
MOCK
chmod +x "$base/bin/git" "$base/bin/gh"
export PATH="$base/bin:$PATH"
run() { bash "$scripts/recover-nightly-metadata.sh" "$base/request.json"; }
for mode in bad-ci changed-binary draft stable active-publish; do
  if TEST_MODE="$mode" run; then echo "Unsafe request accepted: $mode" >&2; exit 1; fi
  [[ ! -e "$base/mutations" ]]
done
if TEST_TAG_SHA=0000000000000000000000000000000000000000 run; then echo 'Wrong tag accepted' >&2; exit 1; fi
[[ ! -e "$base/mutations" ]]
TEST_MODE=upload-race run
[[ "$(wc -l < "$base/mutations")" == 2 ]]
run
[[ "$(wc -l < "$base/mutations")" == 2 ]]
printf 'wrong bytes\n' > "$base/assets/yog-release.json"
if run; then echo 'Wrong existing metadata accepted' >&2; exit 1; fi
[[ "$(wc -l < "$base/mutations")" == 2 ]]
echo 'Nightly metadata recovery tests passed'
