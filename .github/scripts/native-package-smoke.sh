#!/usr/bin/env bash
# Launch the actual packaged app on a fresh X11 display and save a startup
# screenshot. The profile transport tests separately validate LSP operation.
set -euo pipefail
binary="$(realpath "$1")"
product="$2"
cli="$(realpath "$3")"
analyzer="$(realpath "$4")"
output="$(realpath -m "$5")"
scratch="$(mktemp -d)"
pid=""
wm=""
cleanup() {
  local status=$?
  if (( status != 0 )); then
    echo "Native window smoke test failed; startup log follows." >&2
    cat "$output.log" >&2 || true
    xwininfo -root -tree >&2 || true
    import -window root "$output.diagnostic.png" || true
  fi
  if [[ -n "$pid" ]]; then kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; fi
  if [[ -n "$wm" ]]; then kill "$wm" 2>/dev/null || true; wait "$wm" 2>/dev/null || true; fi
  if [[ -d "$scratch/yog" ]]; then
    YOG_HOME="$scratch/yog" YOG_PRODUCT_ID="$product" "$cli" services stop >/dev/null 2>&1 || true
  fi
  rm -rf "$scratch"
}
trap cleanup EXIT
mkdir -p "$scratch"/{home,config,data,cache,yog}
mkdir -m 700 "$scratch/runtime"
export XDG_RUNTIME_DIR="$scratch/runtime" GDK_BACKEND=x11 LANG=C.UTF-8
export RUSTUP_HOME="${RUSTUP_HOME:-$HOME/.rustup}" CARGO_HOME="${CARGO_HOME:-$HOME/.cargo}"
export HOME="$scratch/home" XDG_CONFIG_HOME="$scratch/config" XDG_DATA_HOME="$scratch/data" XDG_CACHE_HOME="$scratch/cache" YOG_HOME="$scratch/yog"
python3 - "$product" "$cli" "$analyzer" <<'PY2'
import json, os, sys
from pathlib import Path
product, cli, analyzer = sys.argv[1:]
assert product in ("yog.idle", "yog.idle.nightly")
receipt = (
    f"[selections.'{product}'.versions]\n'yog.cli' = ['0.63.0']\n'yog.script.analyzer' = ['0.1.3']\n"
    f"[[external.'{product}']]\nid = 'yog.cli'\nversion = '0.63.0'\n"
    f"path = {json.dumps(cli)}\n"
    f"[[external.'{product}']]\nid = 'yog.script.analyzer'\nversion = '0.1.3'\n"
    f"path = {json.dumps(analyzer)}\n"
)
Path(os.environ["YOG_HOME"], "component-ownership.toml").write_text(receipt)
PY2
# A real window manager is required for native focus/visibility checks.
openbox --sm-disable >"$output.wm.log" 2>&1 &
wm=$!
for _ in $(seq 1 30); do
  if xprop -root _NET_SUPPORTING_WM_CHECK | grep -q '^_NET_SUPPORTING_WM_CHECK(WINDOW)'; then break; fi
  sleep 0.2
done
"$binary" >"$output.log" 2>&1 &
pid=$!
window=""
for _ in $(seq 1 100); do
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
