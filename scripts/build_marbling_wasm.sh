#!/bin/sh
# Floating Ink: paper marbling in one module.
set -eu
cd "$(dirname "$0")/.."
target=docs/web_fluid_sdf/web_marbling.wasm
blood --frozen build web_marbling --target wasm32-unknown-unknown --emit cdylib --release --opt 3 -o "$target"
printf '%s bytes\n' "$(wc -c < "$target" | tr -d ' ')"
