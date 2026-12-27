#!/bin/sh
# Entangled: circuit, light and Bell test in one module.
# `build_quantum_sim_wasm.sh test` runs the studio's tests instead.
set -eu
cd "$(dirname "$0")/.."
root=$PWD
target="$root/docs/web_quantum_sim/web_quantum_sim.wasm"
tmp=$(mktemp -d "${TMPDIR:-/tmp}/bm-quantum.XXXXXX")
trap 'find "$tmp" -depth -delete' EXIT
mkdir -p "$tmp/libs/gpu" "$tmp/libs/core" "$tmp/libs/ui" "$tmp/examples" "$tmp/docs"
cp -R libs/gpu/bm_font "$tmp/libs/gpu/"
cp -R libs/ui/bm_folio "$tmp/libs/ui/"
cp -R libs/core/bm_qubit_sim "$tmp/libs/core/"
cp -R examples/web_quantum_sim "$tmp/examples/"
cp -R docs/fonts docs/web_quantum_sim "$tmp/docs/"
# Keep the repository's pins for the packages this small workspace needs.
awk '
    /^Lock|^  deps:|^  \]|^}/ { print; next }
    /^    LockedDep/ { block = ""; inside = 1 }
    inside { block = block $0 "\n" }
    /^    }/ { inside = 0; if (block ~ /name: "(brotli|font|font_raster|shape|verify|woff)"/) printf "%s", block }
' package.lock > "$tmp/package.lock"
cd "$tmp"
cat > workspace.blood <<'EOW'
Workspace {
    members: ["libs/gpu/bm_font", "libs/ui/bm_folio", "libs/core/bm_qubit_sim", "examples/web_quantum_sim"]
}
EOW
if [ "${1:-}" = test ]; then
    blood test web_quantum_sim
    exit
fi
blood build web_quantum_sim --target wasm32-unknown-unknown --emit cdylib --release --opt 3 -o quantum.wasm
cp quantum.wasm "$target"
chmod 644 "$target"
printf '%s bytes\n' "$(wc -c < "$target" | tr -d " ")"
