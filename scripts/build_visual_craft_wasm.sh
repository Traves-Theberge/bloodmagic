#!/bin/sh
# Visual Craft studio, CPU studies and pixel diff in one module.
set -eu
cd "$(dirname "$0")/.."
exec blood build visual_craft_wasm --target wasm32-unknown-unknown --emit cdylib --release --opt 3 \
  -o docs/web_visual_craft/visual_craft.wasm "$@"
