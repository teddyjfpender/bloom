// Packs castings for view/foundry.js, which opens them with design/casts.js. The
// same wire format. Choose a sub-voxel grid for each group before delta
// coding. The nearest hands and weapon parts use 25 micrometres per step.
// Normals, wear, skin weights and triangle indices are unchanged.
const zig = n => n << 1 ^ n >> 31, SIDE = 512
const fine = id => {
  const form = Number(id.split(':', 1)[0])
  return form < 200 ? .0005 : form < 300 ? .000075 : .000025
}
export function pack(stamp, entries) {
  const parts = [], casts = entries.map(([id, m]) => {
    if (!m) return [id]
    if (m.texels) { const t = m.texels, out = new Uint8Array(t.length), n = SIDE * SIDE
      for (let c = 0; c < 4; c++) for (let y = 0, o = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++, o++) { const left = x ? t[o * 4 - 4 + c] : 0, above = y ? t[(o - SIDE) * 4 + c] : 0, both = x && y ? t[(o - SIDE - 1) * 4 + c] : 0; out[c * n + o] = t[o * 4 + c] - Math.max(0, Math.min(255, left + above - both)) }
      parts.push(out); return [id, 'sheet'] }
    const n = m.position.length / 3, low = [Infinity, Infinity, Infinity], high = low.map(v => -v)
    for (let i = 0; i < n * 3; i++) { low[i % 3] = Math.min(low[i % 3], m.position[i]); high[i % 3] = Math.max(high[i % 3], m.position[i]) }
    const step = Math.max(fine(id), Math.max(...high.map((h, k) => h - low[k])) / 65535) || 1, runs = (count, bytes, at) => { const out = new Uint8Array(count * bytes); for (let i = 0; i < count; i++) for (let v = at(i), b = 0; b < bytes; b++) out[b * count + i] = v >>> 8 * b; parts.push(out) }
    for (let k = 0; k < 3; k++) { let was = 0; runs(n, 3, i => { const q = Math.round((m.position[i * 3 + k] - low[k]) / step), d = zig(q - was); was = q; return d }) }
    for (const [list, wide] of [[m.normal, 4], [m.wear, 2]]) for (let k = 0; k < wide; k++) runs(n, 1, i => list[i * wide + k] - (i ? list[i * wide - wide + k] : 0))
    const lists = [m.index, m.lean, m.far].filter(Boolean)
    for (const list of lists) { let top = 0; runs(list.length, 3, i => { const d = zig(top - list[i]); top = Math.max(top, list[i] + 1); return d }) }
    return [id, n, low, step, lists.map(l => l.length)]
  }), head = new TextEncoder().encode(JSON.stringify({ stamp, casts }) + '\n'), out = new Uint8Array(parts.reduce((a, p) => a + p.length, head.length)); let at = head.length
  out.set(head); for (const p of parts) { out.set(p, at); at += p.length } return out
}
