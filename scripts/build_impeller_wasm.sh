#!/bin/sh
# Rebuild the compressor wheel for the browser.
set -eu
cd "$(dirname "$0")/.."
out=docs/web_cad_geom/cad_geom.wasm
blood build impeller --target wasm32-unknown-unknown --emit cdylib --release --opt 3 -o "$out"
chmod 644 "$out"
wc -c "$out"
