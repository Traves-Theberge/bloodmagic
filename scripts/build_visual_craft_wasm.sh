#!/bin/sh
# Standalone visual-craft study & pixel-diff WASM kernel (zero imports).
set -eu
cd "$(dirname "$0")/.."
out="$PWD/docs/web_visual_craft/visual_craft.wasm"
mkdir -p "$PWD/docs/web_visual_craft"
tmp=$(mktemp -d "${TMPDIR:-/tmp}/bm-vcraft.XXXXXX")
trap 'find "$tmp" -depth -delete' EXIT
mkdir -p "$tmp/web" "$tmp/libs/ui" "$tmp/libs/gpu"
cp -R web/visual_craft_wasm "$tmp/web/"
cp -R libs/ui/bm_visual_craft "$tmp/libs/ui/"
cp -R libs/gpu/bm_optical_lut "$tmp/libs/gpu/"
cd "$tmp"
echo 'Workspace { members: ["libs/gpu/bm_optical_lut", "libs/ui/bm_visual_craft", "web/visual_craft_wasm"] }' > workspace.blood
blood build visual_craft_wasm --target wasm32-unknown-unknown --emit cdylib --release --opt z -o visual_craft.wasm
node -e '
const bytes = require("node:fs").readFileSync("visual_craft.wasm");
const mod = new WebAssembly.Module(bytes);
const imps = WebAssembly.Module.imports(mod);
if (imps.length) throw Error("Expected a standalone zero-import module, got: " + JSON.stringify(imps));
console.log(bytes.length + " bytes / " + WebAssembly.Module.exports(mod).length + " exports / 0 imports");
'
cp visual_craft.wasm "$out"
