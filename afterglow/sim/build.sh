#!/bin/sh
# Blood 0.0.23 and wasm-ld 19+. This package is separate from the classic engine.
set -eu
cd "$(dirname "$0")"
if [ -z "${BLOOD_WASM_LD:-}" ]; then
  BLOOD_WASM_LD=$(command -v wasm-ld || command -v wasm-ld-19) || {
    echo "Set BLOOD_WASM_LD to your wasm-ld executable" >&2
    exit 1
  }
fi
export BLOOD_WASM_LD BLOOD_CPU=-mno-simd128
"${BLOOD:-blood}" build afterglow.tick --target wasm32-unknown-unknown --emit cdylib --opt 3 -o sim.wasm
chmod 644 sim.wasm
