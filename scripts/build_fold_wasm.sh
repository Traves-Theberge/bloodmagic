#!/bin/sh
# Build the Fold page. Pass "test" to run the package tests instead.
# Set FOLD_WORK to keep the temporary workspace and its cache between builds.
set -eu
cd "$(dirname "$0")/.."
root="$PWD"
target="$root/docs/web_genomics_bio/web_genomics_bio.wasm"
if [ -n "${FOLD_WORK:-}" ]; then
  tmp="$FOLD_WORK"
  mkdir -p "$tmp"
else
  tmp=$(mktemp -d "${TMPDIR:-/tmp}/bm-fold.XXXXXX")
  trap 'find "$tmp" -depth -delete' EXIT
fi
for name in libs/core/bm_rna_fold libs/gpu/bm_font libs/ui/bm_folio libs/ui/bm_surface examples/web_genomics_bio docs/web_genomics_bio docs/fonts; do
  mkdir -p "$tmp/$name"
  rsync -a --delete "$root/$name/" "$tmp/$name/"
done
cd "$tmp"
echo 'Workspace { members: ["libs/core/bm_rna_fold", "libs/gpu/bm_font", "libs/ui/bm_folio", "libs/ui/bm_surface", "examples/web_genomics_bio"], toolchain: "0.0.24" }' > workspace.blood
[ -f package.lock ] || blood pkg lock --offline
if [ "${1:-}" = test ]; then
  exec blood --frozen test web_genomics_bio bm_rna_fold --all-reaching --release --timeout 300
fi
blood --frozen build web_genomics_bio --target wasm32-unknown-unknown --emit cdylib --release --opt 3 -o fold.wasm
cp fold.wasm "$target"
chmod 644 "$target"
wc -c "$target"
