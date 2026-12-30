#!/bin/sh
# Compile the station's light tracer: Bloodshot's ray tree plus our paths. Only
# breakwater/tools/light.mjs runs it, ahead of time; players never download it.
set -eu
cd "$(dirname "$0")/../../.."
pin=c5612c0df46951f28f5bdbe543177db1345400e1
repo=${BLOODSHOT_ROOT:-"$PWD/.toolchain/bloodshot"}
git -C "$repo" cat-file -e "$pin^{commit}" 2>/dev/null || { echo "Run npm run build:studio first; it fetches Bloodshot." >&2; exit 1; }
out=$(mktemp -d "$PWD/.toolchain/bake.XXXXXX")
trap 'rm -rf "$out"' EXIT
cp breakwater/blood/bake/rays.blood breakwater/blood/bake/package.blood "$out"
take() { git -C "$repo" show "$pin:src/$1.blood" > "$out/source"; sed -n "$2" "$out/source"; echo; }
{
  take geometry/mesh/transform3d '1,48p;64,184p'
  take scene/camera/viewfinder '6p'
  take sim/contact/bvh '16,19p;22,29p;46,77p;88,103p;168,296p;321,335p' |
    sed 's/space3d[.]Vec3[.]new/v3/g;s/space3d[.]Vec3/V3/g;s/1[.]0e300/1.0e30/g;s/f64/f32/g'
  # The ray and triangle test the other worlds' light uses.
  sed -n '/^priv struct Surface/,/^@inline$/p' afterglow/studio/probes.blood | sed '1i\
@derive(Copy)
' | sed '$d'
  sed -n '/^priv fn slab/,/^    (best,face)/p' afterglow/studio/probes.blood; echo '}'
} > "$out/tree.blood"
rm "$out/source"
(cd "$out" && "${BLOOD:-blood}" build bloodshot.bake --db "$out/cache" --target wasm32-unknown-unknown --emit cdylib --opt 3 -o bake.wasm)
mv "$out/bake.wasm" .toolchain/breakwater-bake.wasm
