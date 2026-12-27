#!/bin/sh
# Both hosts share the same view. The web entry points only exchange bytes.
set -eu
cd "$(dirname "$0")/.."
out=docs/web_signals_studio/recorder/recorder.wasm
blood build field_recorder_surface --target wasm32-unknown-unknown --emit cdylib --release --opt 3 -o "$out"
chmod 644 "$out"
wc -c "$out"
