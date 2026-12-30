#!/bin/sh
# What the bodies borrow from Bloodshot, cut from the pinned revision into the
# folder given: vectors, the two-bone solver, seeded chance, contact and drag.
set -eu
out=$1; pin=c5612c0df46951f28f5bdbe543177db1345400e1
repo=${BLOODSHOT_ROOT:-"$PWD/.toolchain/bloodshot"}
git -C "$repo" cat-file -e "$pin^{commit}" 2>/dev/null || { echo "Run npm run build:studio first; it fetches Bloodshot." >&2; exit 1; }
take() { git -C "$repo" show "$pin:src/$1.blood" > "$out/source"; sed -n "$2" "$out/source"; echo; }
{
  take geometry/mesh/transform3d '1,48p' | awk 'NR==5 { print "@repr(C)" } { print }'
  take scene/camera/viewfinder '6p'
  take core/field '12p;126,156p'
  take sim/particles/emitter '16p;151,155p;173,205p' | sed 's/Emitter[.]/spark_/g'
  take sim/particles/system '287,308p'
  take character/rig/bones '7,8p;23,53p;65,73p;107,164p'
  take core/time_envelopes '19,23p'
} | sed 's/^namespace bloodshot/namespace breakwater/; s/ui[.]clamp01/clamp01/g' > "$out/bloodshot.blood"
rm "$out/source"
