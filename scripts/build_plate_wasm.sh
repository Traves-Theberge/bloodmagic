#!/bin/sh
# Rebuild the Chladni plate for the browser.
set -eu
cd "$(dirname "$0")/.."
out=docs/web_sparse_pde/web_sparse_pde.wasm
blood build chladni --target wasm32-unknown-unknown --emit cdylib --release --opt 3 -o "$out"
chmod 644 "$out"
wc -c "$out"
