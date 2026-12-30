#!/bin/sh
# Compile the armour sculptor: Bloodshot's sparse solid mesher plus our forms.
set -eu
cd "$(dirname "$0")/../.."
pin=c5612c0df46951f28f5bdbe543177db1345400e1
repo=${BLOODSHOT_ROOT:-"$PWD/.toolchain/bloodshot"}
git -C "$repo" cat-file -e "$pin^{commit}" 2>/dev/null || { echo "Run npm run build:studio first; it fetches Bloodshot." >&2; exit 1; }
out=$(mktemp -d "$PWD/.toolchain/forge.XXXXXX")
trap 'rm -rf "$out"' EXIT
cp design/forge/*.blood "$out"
take() { git -C "$repo" show "$pin:src/$1.blood" > "$out/source"; sed -n "$2" "$out/source"; echo; }
{
  take geometry/mesh/transform3d '1,48p;64,184p'
  take scene/camera/viewfinder '6p'
  take geometry/mesh/mesh3d '28,37p'
  take core/time '170,192p'
  take geometry/sdf/sdf3d '11,15p;70,88p;288,298p'
  take geometry/sdf/sdf3d_mc_table '19,$p'
  take geometry/sdf/sdf3d_ops '33,131p'
  take geometry/sdf/sdf3d_mc '11,$p'
  # Everything but the thread-pool variant and the tests.
  git -C "$repo" show "$pin:src/geometry/sdf/sdf_grid.blood" | awk '
    /^@derive\(Copy\)$/ { held=$0; next }
    /^priv struct SdfBrickRange/ { skip=1 } /^\/\/\/ Recomputes smooth/ { skip=0 } /^\/\/ Tests/ { exit }
    { if (held != "" && !skip) print held; held=""; if (!skip && NR > 12) print }'
} > "$out/solid.blood"
# Bloodshot's mineral kernels: cracks, pores and seamless noise for the sheets
# of fine grain (grain.blood). Only what they need, never the film tiles.
{
  echo 'namespace bloodshot'
  take core/time_envelopes '19,23p'
  take core/noise/cellular '30,32p'
  take core/math/scalar '42p'
  take shading/texture/tex2d '231,237p'
  take shading/texture/tex2d_gen '14,18p'
  take shading/texture/tex2d_mineral '17,31p;179,223p;240,514p'
} | sed 's/ui\.clamp01/clamp01/g' > "$out/mineral.blood"
rm "$out/source"
(cd "$out" && "${BLOOD:-blood}" build bloodshot.sculpt --db "$out/cache" --target wasm32-unknown-unknown --emit cdylib --opt 3 -o forge.wasm)
mv "$out/forge.wasm" design/forge/forge.wasm
chmod 644 design/forge/forge.wasm
