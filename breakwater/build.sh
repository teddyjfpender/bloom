#!/bin/sh
# Compile the game's Blood to Wasm: sh breakwater/build.sh [watch dead hands spray sea eye forge sound]
# Run `. .toolchain/env.sh` first where there is one; it says where the compiler is.
set -eu
cd "$(dirname "$0")/.."
[ -n "${BLOOD:-}" ] || command -v blood >/dev/null || { echo "Set BLOOD to the compiler (see README)." >&2; exit 1; }
mkdir -p .toolchain breakwater/wasm
work=$(mktemp -d "$PWD/.toolchain/breakwater.XXXXXX")
trap 'rm -rf "$work"' EXIT
one() { # name, exports, files
  name=$1; symbols=$2; shift 2; out="$work/$name"; mkdir "$out"
  for f in "$@"; do cp "breakwater/blood/$f" "$out/$(echo "$f" | tr / _)"; done
  space=breakwater; [ "$name" = forge ] && space=bloodshot
  printf 'Package {\n    name: "%s"\n    ffi: .Some { value: Ffi { symbols: [%s] } }\n}\n' "$space" "$symbols" > "$out/package.blood"
  # A module that borrows from Bloodshot says what in a slice.sh of its own.
  if [ -f "breakwater/blood/$name/slice.sh" ]; then sh "breakwater/blood/$name/slice.sh" "$out"; fi
  (cd "$out" && "${BLOOD:-blood}" build "$space.$(echo "$symbols" | sed 's/^"\([a-z_]*\)".*/\1/')" --db "$out/cache" --target wasm32-unknown-unknown --emit cdylib --opt 3 -o out.wasm)
  mv "$out/out.wasm" "breakwater/wasm/$name.wasm"; chmod 644 "breakwater/wasm/$name.wasm"
}
[ $# -gt 0 ] || set -- watch dead hands spray sea eye forge sound
for name in "$@"; do
  case $name in
    watch) one watch '"tick", "boot", "ask", "watch_words", "head_at"' abi.blood dead/frame.blood $(cd breakwater/blood && ls watch/*.blood) ;;
    dead) one dead '"dead", "dead_words"' abi.blood dead/frame.blood $(cd breakwater/blood && ls dead/*.blood | grep -v frame) ;;
    hands) one hands '"hands"' abi.blood $(cd breakwater/blood && ls hands/*.blood) ;;
    spray) one spray '"spray"' abi.blood $(cd breakwater/blood && ls spray/*.blood) ;;
    sea) one sea '"sea"' abi.blood $(cd breakwater/blood && ls sea/*.blood) ;;
    eye) one eye '"eye"' abi.blood $(cd breakwater/blood && ls eye/*.blood) ;;
    sound) one sound '"voice"' $(cd breakwater/blood && ls sound/*.blood) ;;
    forge) one forge '"sculpt", "feel"' $(cd breakwater/blood && ls forge/*.blood) ;;
    *) echo "No module called $name" >&2; exit 1 ;;
  esac
done
