#!/bin/sh
# Standalone 5-panel security operator console WASM kernel (zero imports).
set -eu
cd "$(dirname "$0")/.."
out="$PWD/docs/web_spatial_console/spatial_console.wasm"
mkdir -p "$PWD/docs/web_spatial_console"
tmp=$(mktemp -d "${TMPDIR:-/tmp}/bm-sconsole.XXXXXX")
trap 'find "$tmp" -depth -delete' EXIT
mkdir -p "$tmp/web" "$tmp/libs/ui" "$tmp/libs/gpu"
cp -R web/spatial_console_wasm "$tmp/web/"
cp -R libs/ui/bm_security_console_app "$tmp/libs/ui/"
cp -R libs/ui/bm_spatial_console "$tmp/libs/ui/"
cp -R libs/ui/bm_agent_control "$tmp/libs/ui/"
cp -R libs/ui/bm_iso_blueprint "$tmp/libs/ui/"
cp -R libs/gpu/bm_scene3d "$tmp/libs/gpu/"
cp -R libs/gpu/bm_video_surface "$tmp/libs/gpu/"
if [ -f package.lock ]; then
    cat > "$tmp/package.lock" <<'EOF'
Lock {
  deps: [
    LockedDep {
      name: "color"
      url: "https://github.com/anomalyco/blood.git"
      version: "0.1.0"
      ref: "refs/tags/v0.0.25"
      commit: "427981f4d5a53da52eaa1f70b75170bd23c2de46"
      hash: "blake3:4e9d1afb0cf5799e6a700e3724412e211031b3ce37aa2a5ae4a3024f2fbf1aea"
      path: "pkg/color"
    }
    LockedDep {
      name: "math"
      url: "https://github.com/anomalyco/blood.git"
      version: "0.1.0"
      ref: "refs/tags/v0.0.25"
      commit: "427981f4d5a53da52eaa1f70b75170bd23c2de46"
      hash: "blake3:6dba10b7f9e0aef2f515c07d23c228e647f38ad3ec5876fc211a4ec369fcfbf1"
      path: "pkg/math"
    }
    LockedDep {
      name: "verify"
      url: "https://github.com/anomalyco/blood.git"
      version: "0.1.0"
      ref: "refs/tags/v0.0.25"
      commit: "427981f4d5a53da52eaa1f70b75170bd23c2de46"
      hash: "blake3:aba798d9b2015ce8b0b00bd7c4b261c4eb4dce4e5ebe5681493b44d6226e4b0a"
      path: "pkg/verify"
      test_only: true
    }
  ]
}
EOF
fi
cd "$tmp"
cat > workspace.blood <<'EOF'
Workspace {
    members: [
        "libs/gpu/bm_scene3d",
        "libs/gpu/bm_video_surface",
        "libs/ui/bm_agent_control",
        "libs/ui/bm_iso_blueprint",
        "libs/ui/bm_spatial_console",
        "libs/ui/bm_security_console_app",
        "web/spatial_console_wasm",
    ]
    toolchain: "0.0.25"
}
EOF
blood build spatial_console_wasm --target wasm32-unknown-unknown --emit cdylib --release --opt z -o spatial_console.wasm
node -e '
const bytes = require("node:fs").readFileSync("spatial_console.wasm");
const mod = new WebAssembly.Module(bytes);
const imps = WebAssembly.Module.imports(mod);
if (imps.length) throw Error("Expected a standalone zero-import module, got: " + JSON.stringify(imps));
const exps = WebAssembly.Module.exports(mod).map(e => e.name);
console.log(bytes.length + " bytes / " + exps.length + " exports / 0 imports");
console.log("exports:", exps.join(", "));
'
cp spatial_console.wasm "$out"
