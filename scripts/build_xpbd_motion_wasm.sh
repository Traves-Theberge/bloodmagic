#!/bin/sh
# Build the hanging cloth page (docs/web_xpbd_motion) as a module with no imports.
# Pass "test" to run the studio's tests in the same trimmed workspace.
# Set DRAPE_WORK to keep the workspace and its cache between builds.
set -eu
cd "$(dirname "$0")/.."
root="$PWD"
if [ -n "${DRAPE_WORK:-}" ]; then
  tmp="$DRAPE_WORK"
  mkdir -p "$tmp"
else
  tmp=$(mktemp -d "${TMPDIR:-/tmp}/bm-drape.XXXXXX")
  trap 'find "$tmp" -depth -delete' EXIT
fi
for name in libs/gpu/bm_font libs/gpu/bm_xpbd libs/ui/bm_folio libs/ui/bm_surface web/xpbd_motion_studio docs/fonts; do
  mkdir -p "$tmp/$name"
  rsync -a --delete "$root/$name/" "$tmp/$name/"
done
cd "$tmp"
echo 'Workspace { members: ["libs/gpu/bm_font", "libs/gpu/bm_xpbd", "libs/ui/bm_folio", "libs/ui/bm_surface", "web/xpbd_motion_studio"], toolchain: "0.0.24" }' > workspace.blood
[ -f package.lock ] || blood pkg lock --offline
if [ "${1:-}" = test ]; then
  exec blood --frozen test xpbd_motion_studio --all-reaching --timeout 120
fi
blood --frozen build xpbd_motion_studio --target wasm32-unknown-unknown --emit cdylib --release --opt 3 -o drape.wasm
cp drape.wasm "$root/docs/web_xpbd_motion/xpbd_motion_studio.wasm"
chmod 644 "$root/docs/web_xpbd_motion/xpbd_motion_studio.wasm"
wc -c "$root/docs/web_xpbd_motion/xpbd_motion_studio.wasm"
