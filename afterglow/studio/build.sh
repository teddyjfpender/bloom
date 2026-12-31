#!/bin/sh
# Compile Bloodshot's pure mesh and texture code without any native film host.
set -eu
cd "$(dirname "$0")/../.."
pin=c5612c0df46951f28f5bdbe543177db1345400e1
repo=${BLOODSHOT_ROOT:-"$PWD/.toolchain/bloodshot"}
if [ ! -d "$repo" ]; then git init -q "$repo"; fi
if [ -z "${BLOODSHOT_ROOT:-}" ] && ! git -C "$repo" cat-file -e "$pin^{commit}" 2>/dev/null; then
  git -C "$repo" fetch --depth=1 https://github.com/anomalyco/bloodshot.git "$pin"
fi
git -C "$repo" cat-file -e "$pin^{commit}"
mkdir -p .toolchain
out=$(mktemp -d "$PWD/.toolchain/studio.XXXXXX")
trap 'rm -rf "$out"' EXIT
cp afterglow/studio/props.blood "$out"
cp afterglow/studio/light.blood "$out"
cp afterglow/studio/probes.blood "$out"
cp afterglow/studio/mount.blood "$out"
cp afterglow/studio/particles.blood "$out"
cp afterglow/studio/motion.blood "$out"
cp afterglow/studio/environment.blood "$out"
cp afterglow/studio/eras.blood "$out"
cp afterglow/studio/vigil.blood "$out"
cp afterglow/studio/kin.blood "$out"
cp afterglow/studio/impact.blood "$out"
cp afterglow/studio/hunt.blood "$out"
cp afterglow/studio/hurt.blood "$out"
cp afterglow/studio/brass.blood "$out"
cp afterglow/studio/flow.blood "$out"
cp afterglow/studio/package.blood "$out"

# Slice only at declaration boundaries in the immutable revision above.
# V3 math, mesh construction, topology, periodic noise and the C2 envelope.
take() {
  git -C "$repo" show "$pin:src/$1.blood" > "$out/source"
  sed -n "$2" "$out/source"
  echo
}
{
  take geometry/mesh/transform3d '1,48p;64,184p' | awk 'NR==5 { print "@repr(C)" } { print }'
  take scene/camera/viewfinder '6p'
  take scene/camera/support '7,104p'
  take scene/camera/crane3d '19,50p'
  take core/ease '44,328p'
  # Specialize the standalone emitter methods to a fixed arena pool.
  take core/field '12p;126,156p'
  take sim/particles/emitter '16p;151,155p;173,205p' | sed 's/Emitter[.]/spark_/g'
  take sim/particles/system '287,308p'
  take character/rig/bones '7,8p;23,53p;65,73p;107,164p'
  take geometry/mesh/mesh3d '28,37p;202,$p'
  take geometry/mesh/mesh3d_primitives '4,8p;75,298p;399,$p'
  take geometry/mesh/mesh3d_ops '7,299p'
  take core/time_envelopes '19,23p'
  take core/noise/perlin '22,23p;54,62p'
  take core/noise/cellular '30,32p;69,79p'
  take core/noise/periodic '8,152p'
  take core/math/scalar '44,48p'
  # Tessendorf wave spectrum, capillary damping and surface Jacobian.
  take sim/waves/ocean_capillary '12,$p'
  take sim/waves/ocean_fft '15,73p;91,101p;119,176p;213,225p;239,322p;396,462p;482,550p'
  take sim/waves/ocean_bake '11,16p;37,59p'
  take shading/texture/tex2d '23,25p;30,34p;240p'
  take shading/texture/tex2d_color '6,12p'
  # Preserve cloud transmittance in the unused sky alpha channel.
  take shading/texture/sky_hdr '16,$p' | awk '
    !seen && sub(/out[.]a\[idx\] = 1[.]0/, "out.a[idx] = cloud_tr") { seen=1 }
    { print }
    END { if (!seen) exit 1 }
  '
  take shading/texture/sky_hdr_clouds '7,$p'
  take shading/grade/cinema_math '7,13p;29,33p;49,54p;67,69p;79,82p;107,113p;121,142p;191,217p'
  # Specialize the skip-link BVH for the bounded, f32 station coordinates.
  take sim/contact/bvh '16,19p;22,29p;46,77p;88,103p;168,296p;321,335p' |
    sed 's/space3d[.]Vec3[.]new/v3/g;s/space3d[.]Vec3/V3/g;s/1[.]0e300/1.0e30/g;s/f64/f32/g'
} > "$out/extract"
sed 's/ui\.clamp01/clamp01/g' "$out/extract" > "$out/geometry.blood"
# This workspace is unique to each run. Keep the per-workspace Blood
# database inside it so the EXIT trap also removes its compiler cache.
(cd "$out" && "${BLOOD:-blood}" build bloodshot.produce --db "$out/cache" --target wasm32-unknown-unknown --emit cdylib --opt 3 -o studio.wasm)
mv "$out/studio.wasm" afterglow/studio/studio.wasm
chmod 644 afterglow/studio/studio.wasm
