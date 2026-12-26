#!/bin/sh
# Standalone time-distance and path interaction kernel.
set -eu
cd "$(dirname "$0")/.."
target="$PWD/docs/components/trace/route_trace.wasm"
tmp=$(mktemp -d "${TMPDIR:-/tmp}/bm-trace.XXXXXX")
trap 'find "$tmp" -depth -delete' EXIT
mkdir -p "$tmp/libs/ui" "$tmp/web"
cp -R libs/ui/bm_route_trace "$tmp/libs/ui/"
cp -R web/route_trace "$tmp/web/"
cd "$tmp"
echo 'Workspace { members: ["libs/ui/bm_route_trace","web/route_trace"] }' > workspace.blood
blood --db "$tmp/db" build route_trace --target wasm32-unknown-unknown --emit cdylib --release --opt 3 -o trace.wasm
node -e '
const bytes = require("node:fs").readFileSync("trace.wasm");
const mod = new WebAssembly.Module(bytes);
if (WebAssembly.Module.imports(mod).length) throw Error("Expected standalone module");
console.log(bytes.length, "bytes, no imports");'
cp trace.wasm "$target"
chmod 644 "$target"
