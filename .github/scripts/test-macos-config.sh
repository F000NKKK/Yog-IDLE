#!/usr/bin/env bash
# Validate the actual Stable and generated Nightly configurations before cross-linking.
set -euo pipefail
config=$(mktemp --suffix=.json src-tauri/tauri.test.XXXXXXXXXX)
trap 'rm -f "$config"' EXIT
check_minimum() {
  local path=$1 intel arm
  intel=$(python3 .github/scripts/macos-bundle.py --config "$path" --minimum x86_64)
  arm=$(python3 .github/scripts/macos-bundle.py --config "$path" --minimum arm64)
  [[ "$intel" == 10.13 && "$arm" == 11.0 ]]
}
check_minimum src-tauri/tauri.conf.json
node .github/scripts/nightly-config.mjs nightly-20261228-120000 "$config"
check_minimum "$config"
# Do not silently accept shared packaging settings which require native bundling.
python3 - "$config" <<'PY'
import json
import sys
from pathlib import Path
path = Path(sys.argv[1])
config = json.loads(path.read_text())
config['bundle']['resources'] = ['unbundled-resource']
path.write_text(json.dumps(config))
PY
if python3 .github/scripts/macos-bundle.py --config "$config" --minimum x86_64 2>/dev/null; then
  echo 'Unsupported shared bundle resources were accepted' >&2
  exit 1
fi
