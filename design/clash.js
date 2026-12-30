// Finds armour passing through armour. Vertices of each moving part are placed
// in the space of every part it could strike, and the Blood solid says how deep
// they are. Parts that share a joint overlap by design and are left out.
import * as T from 'three'
const right = ['vambrace@lowerR', 'gauntlet@handR', '*@blade'], left = ['vambrace@lowerL', 'gauntlet@handL', '*@gun', '*@barrels']
const trunk = ['breastplate@spine', 'carapace@spine', 'girdle@pelvis', 'helm@head', 'power pack@bell'], legs = ['cuisse@thighL', 'greave@shinL', 'boot@footL', 'cuisse@thighR', 'greave@shinR', 'boot@footR']
const pairs = [
  ...right.map(a => [a, [...trunk, ...legs, 'pauldron@tower', ...(a.includes('lower') ? [] : ['pauldron@lames']), ...left]]),
  ...left.map(a => [a, [...trunk, ...legs, 'pauldron@lames', ...(a.includes('lower') ? [] : ['pauldron@tower'])]]),
  ...['cuisse@thighL', 'greave@shinL', 'boot@footL'].map(a => [a, ['greave@shinR', 'boot@footR', ...(a.includes('cuisse') ? [] : ['cuisse@thighR'])]]),
  ['pauldron@tower', ['helm@head']], ['pauldron@lames', ['helm@head']]
]
const fits = (piece, name) => { const [part, joint] = name.split('@'); return piece.joint === joint && (part === '*' || piece.part === part) }
export function createClash(rig, feel, count = 220) {
  const points = new Map(), at = new T.Vector3(), to = new T.Matrix4(), reach = new Map()
  const sample = piece => {
    if (points.has(piece)) return points.get(piece)
    const all = piece.meshes.filter(m => m.userData.material !== 'under').map(m => m.geometry.attributes.position), total = all.reduce((n, p) => n + p.count, 0), out = []
    for (const p of all) for (let i = 0; i < p.count; i += Math.max(1, Math.floor(total / count))) out.push(p.getX(i), p.getY(i), p.getZ(i))
    points.set(piece, out); return out
  }
  const box = piece => { if (!reach.has(piece)) { const b = new T.Box3(); for (const m of piece.meshes) b.union(m.geometry.boundingBox); reach.set(piece, b) } return reach.get(piece) }
  // Deepest overlap for each pair in the rig's present pose, in metres.
  return function clash(least = .01) {
    const found = []
    for (const [a, others] of pairs) for (const mover of rig.pieces.filter(p => fits(p, a))) for (const name of others) for (const still of rig.pieces.filter(p => fits(p, name))) {
      const from = mover.meshes[0].matrixWorld, into = still.meshes[0].matrixWorld, list = sample(mover), near = [], b = box(still); to.copy(into).invert().multiply(from)
      for (let i = 0; i < list.length; i += 3) { at.set(list[i], list[i + 1], list[i + 2]).applyMatrix4(to); if (b.containsPoint(at)) near.push(at.x, at.y, at.z) }
      if (!near.length) continue
      const d = feel(still.cast, near); let k = 0; for (let i = 1; i < d.length; i++) if (d[i] < d[k]) k = i
      const depth = -d[k] * Math.min(...into.elements.length ? [new T.Vector3().setFromMatrixScale(into)].flatMap(s => [s.x, s.y, s.z]) : [1])
      if (depth > least) { at.set(near[k * 3], near[k * 3 + 1], near[k * 3 + 2]).applyMatrix4(into); found.push({ part: `${mover.part} (${mover.joint})`, into: `${still.part} (${still.joint})`, depth, at: at.toArray() }) }
    }
    return found.sort((p, q) => q.depth - p.depth)
  }
}
