#!/bin/sh
# Build the Synth page. Pass "test" to run the package tests instead.
# Set SYNTH_WORK to keep the temporary workspace and its cache between builds.
set -eu
cd "$(dirname "$0")/.."
root="$PWD"
target="$root/docs/web_synth_rig/web_synth_rig.wasm"
if [ -n "${SYNTH_WORK:-}" ]; then
  tmp="$SYNTH_WORK"
  mkdir -p "$tmp"
else
  tmp=$(mktemp -d "${TMPDIR:-/tmp}/bm-synth.XXXXXX")
  trap 'find "$tmp" -depth -delete' EXIT
fi
for name in libs/audio/bm_synth_dsp libs/gpu/bm_font libs/ui/bm_folio libs/ui/bm_surface examples/web_synth_rig docs/web_synth_rig docs/fonts; do
  mkdir -p "$tmp/$name"
  rsync -a --delete "$root/$name/" "$tmp/$name/"
done
cd "$tmp"
echo 'Workspace { members: ["libs/audio/bm_synth_dsp", "libs/gpu/bm_font", "libs/ui/bm_folio", "libs/ui/bm_surface", "examples/web_synth_rig"], toolchain: "0.0.24" }' > workspace.blood
[ -f package.lock ] || blood pkg lock --offline
if [ "${1:-}" = test ]; then
  exec blood --frozen test web_synth_rig bm_synth_dsp --all-reaching --release --timeout 300
fi
blood --frozen build web_synth_rig --target wasm32-unknown-unknown --emit cdylib --release --opt 3 -o synth.wasm
cp synth.wasm "$target"
chmod 644 "$target"
wc -c "$target"
