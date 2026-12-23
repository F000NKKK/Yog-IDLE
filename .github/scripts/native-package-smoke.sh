#!/usr/bin/env bash
# Launch the actual packaged app on a fresh X11 display and save a startup
# screenshot. The profile transport tests separately validate LSP operation.
set -euo pipefail
binary="$(realpath "$1")"
product="$2"
cli="$(realpath "$3")"
output="$(realpath -m "$4")"
scratch="$(mktemp -d)"
pid=""
cleanup() {
  if [[ -n "$pid" ]]; then kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; fi
  rm -rf "$scratch"
}
trap cleanup EXIT
mkdir -p "$scratch"/{home,config,data,cache,yog}
export RUSTUP_HOME="${RUSTUP_HOME:-$HOME/.rustup}" CARGO_HOME="${CARGO_HOME:-$HOME/.cargo}"
export HOME="$scratch/home" XDG_CONFIG_HOME="$scratch/config" XDG_DATA_HOME="$scratch/data" XDG_CACHE_HOME="$scratch/cache" YOG_HOME="$scratch/yog"
python3 - "$product" "$cli" <<'PY2'
import json, os, sys
from pathlib import Path
product, cli = sys.argv[1:]
assert product in ("yog.idle", "yog.idle.nightly")
receipt = (
    f"[selections.'{product}'.versions]\n'yog.cli' = ['0.60.0']\n"
    f"[[external.'{product}']]\nid = 'yog.cli'\nversion = '0.60.0'\n"
    f"path = {json.dumps(cli)}\n"
)
Path(os.environ["YOG_HOME"], "component-ownership.toml").write_text(receipt)
PY2
"$binary" >"$output.log" 2>&1 &
pid=$!
window=""
for _ in $(seq 1 50); do
  kill -0 "$pid"
  window="$(xdotool search --onlyvisible --pid "$pid" 2>/dev/null | head -n 1 || true)"
  if [[ -z "$window" ]]; then window="$(xdotool search --onlyvisible --name '^Yog IDLE' 2>/dev/null | head -n 1 || true)"; fi
  if [[ -n "$window" ]]; then break; fi
  sleep 0.4
done
[[ -n "$window" ]]
sleep 2
kill -0 "$pid"
import -window "$window" "$output"
test -s "$output"
