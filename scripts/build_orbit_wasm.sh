#!/bin/sh
# Build the One Orbit page. Pass "test" to run the package tests instead.
# Set ORBIT_WORK to keep the temporary workspace and its cache between builds.
set -eu
cd "$(dirname "$0")/.."
root="$PWD"
target="$root/docs/web_physics_sim/web_physics_sim.wasm"
if [ -n "${ORBIT_WORK:-}" ]; then
  tmp="$ORBIT_WORK"
  mkdir -p "$tmp"
else
  tmp=$(mktemp -d "${TMPDIR:-/tmp}/bm-orbit.XXXXXX")
  trap 'find "$tmp" -depth -delete' EXIT
fi
mkdir -p "$tmp/docs/web_map_studio/data/globe"
for name in libs/core/bm_orbit_sgp4 libs/gpu/bm_font libs/ui/bm_folio libs/ui/bm_surface examples/web_physics_sim docs/web_physics_sim docs/fonts; do
  mkdir -p "$tmp/$name"
  rsync -a --delete "$root/$name/" "$tmp/$name/"
done
cp docs/web_map_studio/data/globe/height.i16.gz docs/web_map_studio/data/globe/world.json "$tmp/docs/web_map_studio/data/globe/"
cd "$tmp"
echo 'Workspace { members: ["libs/core/bm_orbit_sgp4", "libs/gpu/bm_font", "libs/ui/bm_folio", "libs/ui/bm_surface", "examples/web_physics_sim"], toolchain: "0.0.24" }' > workspace.blood
[ -f package.lock ] || blood pkg lock --offline
if [ "${1:-}" = test ]; then
  exec blood --frozen test web_physics_sim bm_orbit_sgp4 --all-reaching --release --timeout 300
fi
blood --frozen build web_physics_sim --target wasm32-unknown-unknown --emit cdylib --release --opt 3 -o orbit.wasm
cp orbit.wasm "$target"
chmod 644 "$target"
wc -c "$target"
