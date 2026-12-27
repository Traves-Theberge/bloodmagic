#!/bin/sh
# Build the Smoke Tunnel page. Pass "test" to run the package tests instead.
# Set TUNNEL_WORK to keep the temporary workspace and its cache between builds.
set -eu
cd "$(dirname "$0")/.."
root="$PWD"
target="$root/docs/web_mech_aero/web_mech_aero.wasm"
if [ -n "${TUNNEL_WORK:-}" ]; then
  tmp="$TUNNEL_WORK"
  mkdir -p "$tmp"
else
  tmp=$(mktemp -d "${TMPDIR:-/tmp}/bm-tunnel.XXXXXX")
  trap 'find "$tmp" -depth -delete' EXIT
fi
for name in libs/core/bm_lbm_cfd libs/gpu/bm_font libs/ui/bm_folio libs/ui/bm_surface examples/web_mech_aero docs/web_mech_aero docs/fonts; do
  mkdir -p "$tmp/$name"
  rsync -a --delete "$root/$name/" "$tmp/$name/"
done
cd "$tmp"
echo 'Workspace { members: ["libs/core/bm_lbm_cfd", "libs/gpu/bm_font", "libs/ui/bm_folio", "libs/ui/bm_surface", "examples/web_mech_aero"], toolchain: "0.0.24" }' > workspace.blood
[ -f package.lock ] || blood pkg lock --offline
if [ "${1:-}" = test ]; then
  exec blood --frozen test web_mech_aero bm_lbm_cfd --all-reaching --release --timeout 300
fi
blood --frozen build web_mech_aero --target wasm32-unknown-unknown --emit cdylib --release --opt 3 -o tunnel.wasm
cp tunnel.wasm "$target"
chmod 644 "$target"
wc -c "$target"
