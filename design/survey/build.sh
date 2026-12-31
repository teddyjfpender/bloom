#!/bin/sh
# Use the same pinned distance primitives as the Vigil armour foundry.
set -eu
cd "$(dirname "$0")/../.."
pin=c5612c0df46951f28f5bdbe543177db1345400e1
repo=${BLOODSHOT_ROOT:-"$PWD/.toolchain/bloodshot"}
git -C "$repo" cat-file -e "$pin^{commit}" 2>/dev/null || { echo "Run npm run build:studio first to fetch Bloodshot." >&2; exit 1; }
out=$(mktemp -d "$PWD/.toolchain/survey.XXXXXX")
trap 'rm -rf "$out"' EXIT
cp design/survey/*.blood "$out"
take() { git -C "$repo" show "$pin:src/$1.blood" > "$out/source"; sed -n "$2" "$out/source"; echo; }
{
  take geometry/mesh/transform3d '1,13p'
  take geometry/sdf/sdf3d '70,71p'
  take geometry/sdf/sdf3d_ops '33,50p'
} > "$out/distance.blood"
rm "$out/source"
(cd "$out" && "${BLOOD:-blood}" build bloodshot.survey --db "$out/cache" --target wasm32-unknown-unknown --emit cdylib --opt 3 -o survey.wasm)
mv "$out/survey.wasm" design/survey/survey.wasm
chmod 644 design/survey/survey.wasm
