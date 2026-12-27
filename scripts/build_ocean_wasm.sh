#!/bin/sh
# Compile the seascape and its frame. The page only exchanges bytes with it.
set -eu
cd "$(dirname "$0")/.."
out=docs/web_ocean_vol/ocean_vol_studio.wasm
blood build slow_water --target wasm32-unknown-unknown --emit cdylib --release --opt 3 -o "$out"
chmod 644 "$out"
wc -c "$out"
