// Does knowing a class's weapons pay? node tools/arms.mjs [runs] [class]
// Each "adept" defends exactly like the skilled bot in duel.mjs and makes the
// same mistakes, but uses its own gun and blade the way they ask to be used.
// Needs the rules wired to design/arsenal.js.
import { readFileSync } from 'node:fs'
import { bots, duel } from './duel.mjs'
import { kinds } from '../design/play.js'
const file = JSON.parse(readFileSync(new URL('../design/vigil.json', import.meta.url))), wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
const offence = {
  // Short bursts keep the barrels turning; the heavy strike comes at full momentum.
  warden: s => (a, n, m) => { const pinnedNear = n.d < 4.2 && n.f.pin > .5; if (a.slash && m.run >= 4 && !m.cleaving && !s.cues.length) m.cleaving = 26; if (!a.slash && !pinnedNear && n.d > 3.6 && !s.locked && s.heat < .8) a.fire = true; if (pinnedNear) a.slash = m.t % 11 < 3 },
  // Plant one, then thrust when a shell sits on someone in reach.
  sexton: s => (a, n, m) => { const live = m.shells.some(b => b.on && Math.hypot(b.x - s.x, b.z - s.z) < 3.2); if (live) { a.slash = m.t % 9 < 3; a.fire = false } else if (n.d > 2.6 && n.d < 7 && s.heat < .7 && !m.shells.length) { a.fire = true; a.slash = false; a.hold = true } },
  // Tap on the beat with a little human error, or hold for the row.
  vesper: (s, rnd) => (a, n, m) => { if (a.slash || n.d < 3.0) return; a.fire = false; const row = s.foes.filter(f => !f.out && Math.hypot(f.x - s.x, f.z - s.z) < 16 && Math.abs(wrap(Math.atan2(s.x - f.x, s.z - f.z) - s.aim)) < .10).length
    if (m.holding || row > 1 || m.loaded > 0) { m.holding = !(m.charge >= 1 && m.crest > 0 && rnd() < .25); a.fire = m.holding; if (m.loaded > 0) m.holding = false; return } a.hold = n.d > 6
    if (m.age > (m.next2 ??= .34)) { a.fire = !m.down; m.next2 = .30 + rnd() * .17 } },
  // Into the red, then go and spend it.
  stoker: s => (a, n, m) => { if (s.heat > .78) { a.fire = false; if (n.d < 3.4) a.slash = m.t % 9 < 3; else a.y ??= 1 } else if (!s.locked && n.d > 3.2) { a.fire = true; a.slash = false } }
}
export const adept = name => rnd => { const base = bots.skilled(rnd); let own; return (s, n, t, room) => { const a = base(s, n, t, room), m = s.arms; if (!n || !m || a.charge || a.parry || s.prey || a.x !== undefined && n.d > 4) return a; m.t = t; if (m.cleaving > 0) { m.cleaving--; a.slash = true; return a } (own ??= offence[name](s, rnd))(a, n, m); return a } }
if (process.argv[1]?.endsWith('arms.mjs')) {
  const [runs = '24', klass = 'all'] = process.argv.slice(2), mean = a => a.reduce((x, y) => x + y, 0) / a.length
  console.log('class    bot      won    min  wounds  exec')
  for (const c of klass === 'all' ? Object.keys(file.classes) : [klass]) for (const [label, bot] of [['skilled', bots.skilled], ['adept', adept(c)]]) {
    const all = Array.from({ length: Number(runs) }, (_, i) => duel(c, bot, { seed: i + 1 })), won = all.filter(r => r.won)
    console.log(c.padEnd(8), label.padEnd(8), `${won.length}/${all.length}`.padEnd(6), mean((won.length ? won : all).map(r => r.clock / 60)).toFixed(1).padEnd(5), mean(all.map(r => r.s.wounds)).toFixed(1).padEnd(7), mean(all.map(r => r.s.executions)).toFixed(1))
  }
}
