#!/bin/sh
# Entangled: circuit, light and Bell test in one module.
set -eu
cd "$(dirname "$0")/.."
target=docs/web_quantum_sim/web_quantum_sim.wasm
blood --frozen build web_quantum_sim --target wasm32-unknown-unknown --emit cdylib --release --opt 3 -o "$target"
printf '%s bytes\n' "$(wc -c < "$target" | tr -d ' ')"
