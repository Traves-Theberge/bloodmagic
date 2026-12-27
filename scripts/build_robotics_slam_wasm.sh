#!/bin/sh
# Compile the robot, its building and the frame. The page only exchanges bytes with it.
set -eu
cd "$(dirname "$0")/.."
out=docs/web_robotics_slam/robotics_slam_studio.wasm
blood build night_rounds --target wasm32-unknown-unknown --emit cdylib --release --opt 3 -o "$out"
chmod 644 "$out"
wc -c "$out"
