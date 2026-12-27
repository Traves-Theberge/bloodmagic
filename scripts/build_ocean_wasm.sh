#!/bin/sh
# Compile the seascape and the wave, sky and scattering packages it draws with.
set -eu
cd "$(dirname "$0")/.."
target="$PWD/docs/web_ocean_vol/ocean_vol_studio.wasm"
tmp=$(mktemp -d "${TMPDIR:-/tmp}/bm-ocean.XXXXXX")
trap 'find "$tmp" -depth -delete' EXIT
mkdir -p "$tmp/libs/gpu" "$tmp/web"
cp -R libs/gpu/bm_water_fft libs/gpu/bm_sky_atmos libs/gpu/bm_volumetrics "$tmp/libs/gpu/"
cp -R web/ocean_vol_studio "$tmp/web/"
# Only the pinned packages this module reaches.
awk '
    /^    LockedDep \{/ { block = ""; keep = 0; held = 1 }
    held { block = block $0 "\n"; if ($0 ~ /^      name: "(math|color|noise|image|verify)"$/) keep = 1 }
    /^    \}/ { if (keep) printf "%s", block; held = 0; next }
    !held { print }
' package.lock > "$tmp/package.lock"
cd "$tmp"
echo 'Workspace { members: ["libs/gpu/bm_water_fft", "libs/gpu/bm_sky_atmos", "libs/gpu/bm_volumetrics", "web/ocean_vol_studio"] }' > workspace.blood
[ "${1:-}" != test ] || { blood test ocean_vol_studio --all-reaching; exit; }
blood build ocean_vol_studio --target wasm32-unknown-unknown --emit cdylib --release --opt 3 -o ocean.wasm
node -e '
const bytes = require("node:fs").readFileSync("ocean.wasm");
const mod = new WebAssembly.Module(bytes);
if (WebAssembly.Module.imports(mod).length) throw Error("Expected standalone module");
console.log(bytes.length, "bytes, no imports");'
cp ocean.wasm "$target"
chmod 644 "$target"
