// Castings made ahead of time (design/casts/*.bin), so a visit unpacks them in
// place of sculpting: a line of JSON, then every mesh's numbers, all with gzip.
// Points are kept to 1/65535 of the piece's longest side, a third of a
// millimetre on the tallest wall. No imports: the forge's workers load this.
const zig = n => n << 1 ^ n >> 31, zag = n => n >>> 1 ^ -(n & 1), SIDE = 512
// Which sculptor made them. A pack from another is never used.
export function stampOf(bytes) { let h = 2166136261; for (let i = 0; i < bytes.length; i++) h = Math.imul(h ^ bytes[i], 16777619); return (h >>> 0).toString(36) }
// Neighbours in a list are neighbours in space, so only the change from one to
// the next is kept, and each byte of it in a run of its own.
export function pack(stamp, entries) {
  const parts = [], casts = entries.map(([id, m]) => {
    if (!m) return [id]
    if (m.texels) { const t = m.texels, out = new Uint8Array(t.length), n = SIDE * SIDE
      for (let c = 0; c < 4; c++) for (let y = 0, o = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++, o++) { const left = x ? t[o * 4 - 4 + c] : 0, above = y ? t[(o - SIDE) * 4 + c] : 0, both = x && y ? t[(o - SIDE - 1) * 4 + c] : 0; out[c * n + o] = t[o * 4 + c] - Math.max(0, Math.min(255, left + above - both)) }
      parts.push(out); return [id, 'sheet'] }
    const n = m.position.length / 3, low = [Infinity, Infinity, Infinity], high = low.map(v => -v)
    for (let i = 0; i < n * 3; i++) { low[i % 3] = Math.min(low[i % 3], m.position[i]); high[i % 3] = Math.max(high[i % 3], m.position[i]) }
    const step = Math.max(...high.map((h, k) => h - low[k])) / 65535 || 1, runs = (count, bytes, at) => { const out = new Uint8Array(count * bytes); for (let i = 0; i < count; i++) for (let v = at(i), b = 0; b < bytes; b++) out[b * count + i] = v >>> 8 * b; parts.push(out) }
    for (let k = 0; k < 3; k++) { let was = 0; runs(n, 3, i => { const q = Math.round((m.position[i * 3 + k] - low[k]) / step), d = zig(q - was); was = q; return d }) }
    for (const [list, wide] of [[m.normal, 4], [m.wear, 2]]) for (let k = 0; k < wide; k++) runs(n, 1, i => list[i * wide + k] - (i ? list[i * wide - wide + k] : 0))
    const lists = [m.index, m.lean, m.far].filter(Boolean)
    for (const list of lists) { let top = 0; runs(list.length, 3, i => { const d = zig(top - list[i]); top = Math.max(top, list[i] + 1); return d }) }
    return [id, n, low, step, lists.map(l => l.length)]
  }), head = new TextEncoder().encode(JSON.stringify({ stamp, casts }) + '\n'), out = new Uint8Array(parts.reduce((a, p) => a + p.length, head.length)); let at = head.length
  out.set(head); for (const p of parts) { out.set(p, at); at += p.length } return out
}
export function unpack(bytes) {
  const end = bytes.indexOf(10), { stamp, casts } = JSON.parse(new TextDecoder().decode(bytes.subarray(0, end))); let at = end + 1
  return { stamp, casts: casts.map(([id, n, low, step, sizes]) => {
    if (n === undefined) return [id, null]
    if (n === 'sheet') { const texels = new Uint8Array(SIDE * SIDE * 4)
      for (let c = 0; c < 4; c++) for (let y = 0, o = c; y < SIDE; y++) for (let x = 0; x < SIDE; x++, o += 4) { const left = x ? texels[o - 4] : 0, above = y ? texels[o - SIDE * 4] : 0, guess = left + above - (x && y ? texels[o - SIDE * 4 - 4] : 0); texels[o] = bytes[at++] + (guess < 0 ? 0 : guess > 255 ? 255 : guess) }
      return [id, { texels }] }
    const position = new Float32Array(n * 3), normal = new Int8Array(n * 4), wear = new Uint8Array(n * 2), high = [0, 0, 0]
    for (let k = 0; k < 3; k++) { let q = 0, most = 0; for (let i = 0; i < n; i++, at++) { q += zag(bytes[at] | bytes[at + n] << 8 | bytes[at + 2 * n] << 16); if (q > most) most = q; position[i * 3 + k] = low[k] + q * step } at += 2 * n; high[k] = low[k] + most * step }
    for (const [list, wide] of [[normal, 4], [wear, 2]]) for (let k = 0; k < wide; k++) for (let i = 0, v = 0; i < n; i++) list[i * wide + k] = v = v + bytes[at++] & 255
    const [index, lean, far] = sizes.map(count => { const list = new (n < 65536 ? Uint16Array : Uint32Array)(count); let top = 0; for (let i = 0; i < count; i++, at++) { const v = top - zag(bytes[at] | bytes[at + count] << 8 | bytes[at + 2 * count] << 16); list[i] = v; if (v >= top) top = v + 1 } at += 2 * count; return list })
    // The box and the ball around it, measured here so the page need not.
    const mid = low.map((v, k) => (v + high[k]) / 2); let r = 0; for (let i = 0; i < n * 3; i += 3) r = Math.max(r, (position[i] - mid[0]) ** 2 + (position[i + 1] - mid[1]) ** 2 + (position[i + 2] - mid[2]) ** 2)
    return [id, { position, normal, wear, index, ...lean && { lean, far }, bounds: Float32Array.of(...low, ...high, ...mid, Math.sqrt(r)) }]
  }) }
}
