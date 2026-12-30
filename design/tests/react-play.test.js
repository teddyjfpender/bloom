import test from 'node:test'
import assert from 'node:assert/strict'
import { bots, duel } from '../../tools/duel.mjs'

// A bot that lets us look at everybody before each of its moves.
const watched = look => rnd => { const b = bots.skilled(rnd); return (s, ...a) => { look(s); return b(s, ...a) } }

test('in play, bodies go down and get up, lose limbs, shrink from executions, and nobody is left lying', () => {
  const n = {}, lain = new Map(); let longest = 0, shied = 0
  for (const seed of [1, 2, 3]) duel('warden', watched(s => {
    for (const f of s.foes) { if (f.shy) { shied++; f.shy = null } f.hit = null; const t = f.down > 0 && !f.out ? (lain.get(f) ?? 0) + 1 / 60 : 0; lain.set(f, t); longest = Math.max(longest, t); if (!f.out) assert.ok(Number.isFinite(f.x + f.z + f.limp + f.down), `${f.kind} x ${f.x} z ${f.z} limp ${f.limp} down ${f.down} rise ${f.rise}`) }
  }), { seed, log(e) { n[e.type] = (n[e.type] ?? 0) + 1; if (e.by === 'bled') n.bled = (n.bled ?? 0) + 1 } })
  assert.ok(n.floored > 20 && n.maimed > 5, JSON.stringify(n)); assert.ok(shied > 5, `${shied} shrank`); assert.ok(longest < 9, `one lay ${longest.toFixed(1)} s`)
})
