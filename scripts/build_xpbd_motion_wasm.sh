#!/bin/sh
# Build the hanging cloth page (docs/web_xpbd_motion) as a module with no imports.
# Pass "test" to run the studio's tests in the same trimmed workspace.
set -eu
cd "$(dirname "$0")/.."
out="$PWD/docs/web_xpbd_motion/xpbd_motion_studio.wasm"
tmp=$(mktemp -d "${TMPDIR:-/tmp}/bm-drape.XXXXXX")
trap 'find "$tmp" -depth -delete' EXIT
mkdir -p "$tmp/web" "$tmp/libs/core" "$tmp/libs/gpu"
cp -R web/xpbd_motion_studio "$tmp/web/"
cp -R libs/gpu/bm_xpbd "$tmp/libs/gpu/"
cp -R libs/core/bm_theme "$tmp/libs/core/"
cat > "$tmp/package.lock" <<'LOCK'
Lock {
  deps: [
    LockedDep {
      name: "color"
      url: "https://github.com/anomalyco/blood.git"
      version: "0.1.0"
      ref: "refs/tags/v0.0.24"
      commit: "41b020de0f8213cccfbd1d538d937ca0eb4b9c1a"
      hash: "blake3:4e9d1afb0cf5799e6a700e3724412e211031b3ce37aa2a5ae4a3024f2fbf1aea"
      path: "pkg/color"
    }
    LockedDep {
      name: "math"
      url: "https://github.com/anomalyco/blood.git"
      version: "0.1.0"
      ref: "refs/tags/v0.0.24"
      commit: "41b020de0f8213cccfbd1d538d937ca0eb4b9c1a"
      hash: "blake3:6dba10b7f9e0aef2f515c07d23c228e647f38ad3ec5876fc211a4ec369fcfbf1"
      path: "pkg/math"
    }
    LockedDep {
      name: "verify"
      url: "https://github.com/anomalyco/blood.git"
      version: "0.1.0"
      ref: "refs/tags/v0.0.24"
      commit: "41b020de0f8213cccfbd1d538d937ca0eb4b9c1a"
      hash: "blake3:aba798d9b2015ce8b0b00bd7c4b261c4eb4dce4e5ebe5681493b44d6226e4b0a"
      path: "pkg/verify"
      test_only: true
    }
  ]
}
LOCK
cd "$tmp"
cat > workspace.blood <<'WORKSPACE'
Workspace {
    members: ["libs/core/bm_theme", "libs/gpu/bm_xpbd", "web/xpbd_motion_studio"]
    toolchain: "0.0.24"
}
WORKSPACE
if [ "${1:-}" = test ]; then
    blood --frozen test xpbd_motion_studio --all-reaching
    exit
fi
blood --frozen build xpbd_motion_studio --target wasm32-unknown-unknown --emit cdylib --release --opt 3 -o drape.wasm
node -e '
const bytes = require("node:fs").readFileSync("drape.wasm");
const mod = new WebAssembly.Module(bytes);
if (WebAssembly.Module.imports(mod).length) throw Error("Expected a module with no imports");
console.log(bytes.length, "bytes, no imports");'
cp drape.wasm "$out"
chmod 644 "$out"
