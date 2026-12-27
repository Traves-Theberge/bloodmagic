#!/bin/sh
# Build the viewer from the same packages as the desktop host.
set -eu
cd "$(dirname "$0")/.."
out="$PWD/docs/web_strata_studio"
tmp=$(mktemp -d "${TMPDIR:-/tmp}/bm-strata.XXXXXX")
trap 'rm -f "$tmp/plates.wasm"; rmdir "$tmp"' EXIT
blood build spatial_plates_surface --target wasm32-unknown-unknown --emit cdylib --release --opt 3 -o "$tmp/plates.wasm"
for dir in "$PWD" "$tmp" "${HOME:-}"; do
  case "$dir" in
    /?*) if LC_ALL=C grep -aFq "$dir/" "$tmp/plates.wasm"; then
           echo "Unexpected build path in Strata module" >&2
           exit 1
         fi ;;
  esac
done
cp "$tmp/plates.wasm" "$out/plates.wasm"
wc -c "$out/plates.wasm"
