#!/bin/sh
# Rebuild the disposable Atlas worker and cap it at 4096 × 64 KiB.
set -eu
cd "$(dirname "$0")/.."
tmp=$(mktemp -d "${TMPDIR:-/tmp}/bm-laz.XXXXXX")
trap 'rm -f "$tmp/worker.wasm" "$tmp/map_laz.wasm"; rmdir "$tmp"' EXIT
blood build map_laz --target wasm32-unknown-unknown --emit cdylib --release --opt 3 -o "$tmp/worker.wasm"
module="$tmp/map_laz.wasm"
blood run bm_wasm_limit.main -- "$tmp/worker.wasm" "$module" 4096
# The browser smoke suite also checks the exports and memory ceiling.
for dir in "$PWD" "$tmp" "${HOME:-}"; do
  case "$dir" in
    /?*) if LC_ALL=C grep -aFq "$dir/" "$module"; then
           echo "Unexpected build path in LAZ module" >&2
           exit 1
         fi ;;
  esac
done
cp "$module" docs/web_map_studio/map_laz.wasm
wc -c docs/web_map_studio/map_laz.wasm
