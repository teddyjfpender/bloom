// Balance bots for the Vigil: node tools/duel.mjs [bot] [runs] [class] [stage] [watch]
// Classes play side by side, one process for each. WHY=1 also says what staggered whom.
// TRIES=3 lets the fallen stand up again that often; EASY=1 turns on both easier settings.
// Each plays whole runs headless. "skilled" has human reactions and mistakes:
// it sees a cue late, sometimes misreads it, and only aims roughly.
import { readFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { availableParallelism } from 'node:os'
import { contactTime, resolve } from '../design/schema.js'
import { createPlay, kinds, suitRadius } from '../design/play.js'
import { heavy } from '../design/foes.js'
import { coalsIn, formOf } from '../design/moves.js'
import { clear, createWays } from '../design/arena.js'
import { maps } from '../afterglow/maps.js'
const around = createWays(maps.necropolis)
import * as motion from '../design/motion.js'
const code = new WebAssembly.Module(readFileSync(new URL('../afterglow/studio/studio.wasm', import.meta.url))), file = JSON.parse(readFileSync(new URL('../design/vigil.json', import.meta.url)))
// Fight with the real clips where the animation says when its blows land.
const sample = motion.moments && await motion.createWardenMotion(code), rigs = new Map()
const rig = (name, doc) => { if (!sample) return {}; if (!rigs.has(name)) { const t = Object.fromEntries(motion.clips.map(c => [c, sample(doc, c, 0).duration])), m = motion.moments(doc); rigs.set(name, { timing: () => t, moments: () => m, travel: (d, clip, s) => -sample(d, clip, s).rootZ * d.body.height / 2.34 }) } return rigs.get(name) }
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
// What a player does with the ring, the special and the two holds, once nothing has to
// be dodged. Shared by every bot that thinks. NOT=ring,burst leaves moves out, so that
// what each is worth can be measured; only is the list a one-trick bot is allowed.
const moveNames = ['ring', 'burst', 'heavy', 'special', 'great', 'sprint'], banned = (process.env.NOT ?? '').split(',')
export function craft(only = moveNames, { late = .3 } = {}) {
  const may = k => only.includes(k) && !banned.includes(k); let key = null, since = 0, think = 0
  return (s, n, a, t, room, rnd) => {
    if (a.charge || a.parry) { key = null; return true }
    // The button stays down until the ready mark, and a moment of human delay after it.
    if (key) { since++; if (since > 8 && !s.winding && !['cast', 'special', 'slash', 'return', 'whirl', 'cleave'].includes(s.clip) || since > 75) key = null; else if (s.winding?.ready && rnd() < .2) { key = null; return true } else { a[key] = a.held = true; a.fire = false; return true } }
    if (s.prey || !n || s.clock < think) return false; think = s.clock + .08 + rnd() * late
    const coals = coalsIn(s.furnace), live = s.foes.filter(f => !f.out && !(f.rise > .3)), far = f => Math.hypot(f.x - s.x, f.z - s.z), near = r => live.filter(f => far(f) < room + r), press = k => { key = k; since = 0; a[k] = a.held = true; a.fire = false; if (k !== 'slash') a.slash = false; return true }, tap = k => { a[k] = true; a.slash = a.fire = false; return true }
    const caught = s.ring ? live.filter(f => Math.hypot(f.x - s.ring.x, f.z - s.ring.z) < s.ring.r) : [], form = formOf({ kit: rigsOf(s.klass).kit, class: s.klass }), big = heavy(n.f) && !shut(n.f), front = (r, cone) => live.filter(f => far(f) < room + r && Math.cos(Math.atan2(s.x - f.x, s.z - f.z) - s.aim) > cone), open = !s.winding && ['idle', 'walk', 'run', 'fire', 'slash', 'return', 'whirl'].includes(s.clip); if (!open) return false
    if (may('burst') && coals >= 2 && (caught.length > 3 || near(3.2).length > 4 || caught.some(heavy) && caught.length > 2 && s.health < s.full * .5)) return press('ring')
    if (may('ring') && !s.ringWait && !s.ring && (near(5).length > 3 || near(3).length > 2 || n.f.kind === 'bearer' && n.d < 4)) return tap('ring')
    const great = { warden: () => near(5.2).length > 3, sexton: () => front(9, .985).length > 2 || big && n.d > 3 && n.d < 8, vesper: () => n.d < 9 && (big && n.d > 3 || live.filter(f => Math.hypot(f.x - n.f.x, f.z - n.f.z) < 2.6).length > 2), stoker: () => front(6, .82).length > 2 }[form], light = { warden: () => n.d > 3.2 + room * .5 && n.d < 8 && !shut(n.f) && !heavy(n.f), sexton: () => near(3).length > 1, vesper: () => near(1.8).length > 1 || n.d < 2.3 && !s.arms?.loaded, stoker: () => n.d < room + 1.9 && !shut(n.f) && (big || near(6).length > 1) }[form]
    if (may('great') && coals >= (may('burst') && caught.length > 2 ? 3 : 1) && great()) return press('special')
    if (may('heavy') && n.d < 3.4 && (only.length === 1 || shut(n.f) || coals && (big || n.f.bound > 0 && n.f.hp > 6))) return press('slash')
    if (may('special') && !s.specialWait && light()) return tap('special')
    if (may('sprint') && n.d > 11 && a.y > .5) a.sprint = true
    return false
  }
}
const rigsOf = name => resolve(file, name), shut = f => f.kind === 'warder' && !f.bare
export const bots = {
  still: () => () => ({}),
  mash: () => (s, n, t) => ({ slash: t % 9 < 3, y: n && n.d > 3 ? 1 : 0 }),
  hold: () => (s, n) => ({ slash: true, y: n && n.d > 3 ? 1 : 0 }),
  gunner: () => (s, n) => ({ fire: true, y: n && n.d < 4 ? -1 : 0 }),
  runner: () => (s, n, t) => ({ y: 1, x: Math.sin(t / 200), aim: t / 130, sprint: true, slash: t % 30 < 3 }),
  // Dashes whenever it can, wherever it happens to be going.
  dasher: () => (s, n, t) => ({ charge: t % 20 < 2, slash: t % 14 < 3, y: 1 }),
  skilled: rnd => {
    // One decision per warning: when it will be answered, and whether rightly.
    const seen = new Map(), moves = craft(); let hold = 0, dodge = null, pause = 0
    return (s, n, t, room) => {
      const a = {}, now = s.clock; for (const c of s.cues) {
        const f = s.foes[c.i]; if (seen.get(c.i)?.until > now) continue
        const reach = f.move?.ring ?? (f.move?.reach ?? 1) + 1.6, d = Math.hypot(f.x - s.x, f.z - s.z); if (d > room + kinds[f.kind].body + reach + (f.move?.run || f.move?.air ? 4 : .4)) continue
        const off = Math.cos(Math.atan2(s.x - f.x, s.z - f.z) - s.aim) < .2
        seen.set(c.i, { until: now + .9, at: now + .20 + rnd() * .16 + (off ? .07 : 0), red: c.red, f, asleep: rnd() < (off ? .42 : .17) }) }
      for (const [i, p] of seen) { if (p.done || p.asleep || p.f.out || !p.f.move) continue; if (now >= p.at) { p.done = true; if (p.red || rnd() < .18) { a.charge = true; dodge = p.f } else a.parry = true } }
      for (const b of s.bolts) if (!b.mine && !b.read) { const d = Math.hypot(b.x - s.x, b.z - s.z); if (d < 3.1) { b.read = true; if (rnd() < .55) a.parry = true } }
      for (const r of s.rings) if (r.wave && !(r.hold > 0) && !r.read) { const d = Math.hypot(r.x - s.x, r.z - s.z); if (d - r.r * r.k < 1.3 + rnd() * .4 && d > r.r * r.k) { r.read = true; if (rnd() < .8) { a.charge = true; dodge = r } } }
      if (a.charge && dodge) { const w = Math.atan2(s.x - dodge.x, s.z - dodge.z) + (dodge.wave ? Math.PI : dodge.move?.run ? 1.57 : (rnd() - .5) * 1.4), k = wrap(w + Math.PI - s.aim); a.x = -Math.sin(k); a.y = Math.cos(k); return a }
      if (moves(s, n, a, t, room, rnd)) return a
      // Walk to the job first, then pick fights.
      const g = s.goal; if (g.type === 'hold' && Math.hypot(s.x - g.x, s.z - g.z) > g.r * .75 || g.type === 'ringers' && (!n || n.d > 3.4)) { const w = Math.atan2(s.x - g.x, s.z - g.z) - s.aim; a.x = -Math.sin(w); a.y = Math.cos(w); if (g.type === 'ringers' && n && n.d < 9) a.sprint = false }
      if (s.prey) { a.slash = t % 8 < 3; return a }
      if (!n) return a
      const f = n.f, wall = f.kind === 'warder' && !f.bare; if (hold > 0) { hold--; a.slash = true; return a } if (pause > 0) pause--
      if (n.d < 3.6 * (room / .8) ** .3) { if ((wall || f.kind === 'bearer' || f.kind === 'prior' && rnd() < .3) && !pause) { hold = 24; pause = 45; a.slash = true } else if (!pause || !wall) a.slash = t % 11 < 3 }
      else if (!s.locked && s.heat < .85 && !wall) { a.fire = true; if (n.d > 7 && !a.y) a.y = .6 } else if (a.y === undefined) a.y = 1
      return a
    }
  }
}
// Habits, so that one can be set against another: the same eyes and hands each
// time, and only the attack differs. plain mixes everything, light never holds
// the button, cleave does nothing but, and advice fights the way arsenal.js
// tells each class to. casual is an ordinary player: slower, and wrong about as
// often as anybody. Advice should beat plain, and cleave should not.
const eye = { sharp: { delay: [.12, .08], miss: .05, wrong: 0 }, fair: { delay: [.17, .12], miss: .2, wrong: .07 }, casual: { delay: [.22, .16], miss: .32, wrong: .15 } }, close = (s, r) => s.foes.filter(f => !f.out && Math.hypot(f.x - s.x, f.z - s.z) < r)
const advice = {
  // Four cuts to widen the sweep, then spend it on whoever is near.
  warden: m => (s, n, a) => { if (m.h > 0) { m.h--; a.slash = true; return true } if (s.arms?.run >= 4 && (close(s, 4.2).length > 1 || heavy(n.f)) && n.d < 4) { m.h = 22; a.slash = true; return true } },
  // A shell into the nearest, then the glaive through it.
  sexton: m => (s, n, a) => { m.w = (m.w ?? 0) - 1; if (m.f > 0) { m.f--; a.fire = true; return true } const stuck = s.arms?.shells.some(o => !o.dead && Math.hypot(o.x - s.x, o.z - s.z) < 4.4); if (n.d < 9 && n.d > 2.4 && m.w <= 0 && !stuck && !s.locked && s.heat < .6) { m.w = 80; m.f = 3; a.fire = true; return true } },
  // Charge from range, let go at the crest, and thrust to load the next one.
  vesper: m => (s, n, a) => {
    const g = s.arms ?? {}; if (m.r > 0) m.r--; if (m.h > 0) { m.h--; a.slash = true; return true }
    if (n.d > 3.6 && n.d < 26 && !s.locked && !shut(n.f)) { a.fire = g.loaded > 0 ? (m.t = (m.t ?? 0) + 1) % 8 < 3 : !(g.charge >= .98); return true }
    if (g.loaded > 0 && n.d < 3.6 && (close(s, 6).length > 1 || heavy(n.f)) && !(m.r > 0)) { m.h = 24; m.r = 90; a.slash = true; return true }
  },
  // Heat to the red at arm's length, then the fist.
  stoker: m => (s, n, a, t) => { if (m.h > 0) { m.h--; a.slash = true; return true } if (n.d < 3.8 && !shut(n.f)) { if (s.heat < .80 && !s.locked) { a.fire = true; return true } if (heavy(n.f)) { m.h = 22; a.slash = true; return true } a.slash = t % 11 < 3; return true } }
}
const reader = ({ delay, miss, wrong, light = false, cleave = false, skill = false, only }) => (rnd, name) => {
  const seen = new Map(), way = skill ? advice[name]({}) : null, moves = craft(only ?? (light ? [] : undefined)); let hold = 0, dodge = null, rest = 0
  return (s, n, t, room) => {
    const a = {}, now = s.clock
    for (const c of s.cues) { const f = s.foes[c.i]; if (seen.get(c.i)?.until > now) continue; const reach = f.move?.ring ?? (f.move?.reach ?? 1) + 1.6, d = Math.hypot(f.x - s.x, f.z - s.z); if (d > room + 1 + reach + (f.move?.run || f.move?.air ? 4 : .4)) continue; seen.set(c.i, { until: now + .9, at: now + delay[0] + rnd() * delay[1], red: c.red, f, skip: rnd() < miss }) }
    for (const [, p] of seen) { if (p.done || p.skip || p.f.out || !p.f.move) continue; if (now >= p.at) { p.done = true; if (p.red !== (rnd() < wrong)) { a.charge = true; dodge = p.f } else a.parry = true } }
    for (const b of s.bolts) if (!b.mine && !b.read && Math.hypot(b.x - s.x, b.z - s.z) < 3.1) { b.read = true; if (rnd() > miss + .1) a.parry = true }
    for (const r of s.rings) if (r.wave && !(r.hold > 0) && !r.read) { const d = Math.hypot(r.x - s.x, r.z - s.z); if (d - r.r * r.k < 1.5 && d > r.r * r.k) { r.read = true; if (rnd() > miss) { a.charge = true; dodge = r } } }
    // Away from red, as the help says, and through a ring.
    if (a.charge && dodge) { const w = Math.atan2(s.x - dodge.x, s.z - dodge.z) + (dodge.wave ? Math.PI : dodge.move?.run ? 1.57 : 0), k = wrap(w + Math.PI - s.aim); a.x = -Math.sin(k); a.y = Math.cos(k); return a }
    if (!cleave && moves(s, n, a, t, room, rnd)) return a
    const g = s.goal; if (g.type === 'hold' && Math.hypot(s.x - g.x, s.z - g.z) > g.r * .75 || g.type === 'ringers' && (!n || n.d > 3.4)) { const w = Math.atan2(s.x - g.x, s.z - g.z) - s.aim; a.x = -Math.sin(w); a.y = Math.cos(w) }
    if (s.prey) { a.slash = t % 8 < 3; return a }
    if (!n || way?.(s, n, a, t)) return a
    const f = n.f, wall = shut(f); if (hold > 0) { hold--; a.slash = true; return a } if (rest > 0) rest--
    if (n.d < 3.6 * (room / .8) ** .3) { if (!light && (cleave || wall || f.kind === 'bearer') && !rest) { hold = 24; rest = cleave ? 30 : 45; a.slash = true } else if (!cleave) a.slash = t % 11 < 3 }
    else if (!s.locked && s.heat < .85 && !wall && n.d < 16) { a.fire = true; if (n.d > 7 && !a.y) a.y = .6 } else a.y ??= 1
    return a
  }
}
// Fair eyes lose often enough to tell the habits apart. EYE=sharp for a master, EYE=casual for a beginner.
const look = eye[process.env.EYE ?? 'fair']
Object.assign(bots, { plain: reader(look), light: reader({ ...look, light: true }), cleave: reader({ ...look, cleave: true }), advice: reader({ ...look, skill: true }), casual: reader(eye.casual) })
// One trick each, with sound defence and nothing else: none of these should win a night alone.
// melee is the combo and the heavy without the rest, and blade has every
// move but the gun: the gap between them is what the ring and the specials are worth.
const trick = (only, combo) => (rnd, name) => { const base = reader({ ...look, light: true, only })(rnd, name); return (s, n, t, room) => { const a = base(s, n, t, room); if (!s.prey && !a.charge && !a.parry) { if (!a.held && !combo) a.slash = false; a.fire = false; if (a.y === undefined && n?.d > 2.6) a.y = 1 } return a } }
for (const m of ['ring', 'heavy', 'special', 'great']) bots['only-' + m] = trick(m === 'ring' ? ['ring', 'burst'] : [m])
bots.melee = trick(['heavy', 'shield'], true)
bots.blade = trick(moveNames, true)
bots.bash = () => (s, n, t) => ({ slash: t % 48 < 3, ring: t % 60 > 20 && t % 60 < 50, special: t % 70 < 40, y: n && n.d > 3 ? 1 : 0 })
// Bots say where they would walk if nothing stood in the way. This finds the way
// round, holds fire at walls and steps off a red strip about to be hit.
function steer(s, n, a, room) {
  if (a.charge) return; const g = s.goal, job = g.type === 'hold' && Math.hypot(s.x - g.x, s.z - g.z) > g.r * .75 || ['walk', 'lamp'].includes(g.type) && Math.hypot(s.x - g.x, s.z - g.z) > g.r * .6 || g.type === 'ringers' && (!n || n.d > 3.4), to = job ? g : n?.f, head = (x, z) => { const w = Math.atan2(s.x - x, s.z - z) - a.aim; a.x = -Math.sin(w); a.y = Math.cos(w) }
  if (n && !clear({ stones: [], walls: s.arena.walls }, s.x, s.z, n.f.x, n.f.z)) { a.fire = false; a.y = 1 }
  if (to && a.y > 0) head(...around(s.arena, s.x, s.z, to.x, to.z, 1.12 + room))
  for (const r of s.arena.rings) if (r.k > .3) { const [x, z, w, d, yaw] = r.box ?? [r.x, r.z, r.r, r.r, 0], c = Math.cos(yaw), e = Math.sin(yaw), u = c * (s.x - x) - e * (s.z - z), v = e * (s.x - x) + c * (s.z - z); if (Math.abs(u) < w + room * .5 && Math.abs(v) < d + room * .5) { const k = w > d ? [0, v < 0 ? -1 : 1] : [u < 0 ? -1 : 1, 0]; head(s.x + c * k[0] + e * k[1], s.z - e * k[0] + c * k[1]) } }
}
export function duel(name, act, { seed = 1, stage = 1, limit = 1200, night, log, tries = 0 } = {}) {
  const doc = resolve(file, name), p = createPlay({ code, ...rig(name, doc), contact: clip => contactTime(doc, clip), seed: seed * 7919, ...(night && { night: () => night }) }), s = p.state; s.klass = name; let q = seed * 48271; const rnd = () => (q = q * 16807 % 2147483647) / 2147483647
  const bot = act(rnd, name), room = suitRadius(doc), times = [], base = { x: 0, y: 0, aim: 0 }; let aim = 0, t = 0, last = 0, low = 1; if (stage > 1) { p.begin(stage); s.boons.push('ram', 'pyre') }
  // tries: how often a fallen bot may stand up again. Where it fell is kept.
  const falls = []
  for (; t < limit * 60 && s.over !== 'won'; t++) {
    if (s.over) { falls.push(s.stage); if (falls.length > tries) break; p.retry() }
    if (s.offer) { times.push(s.clock - last); last = s.clock; p.choose(Math.floor(rnd() * 3)) }
    let n = null; for (const f of s.foes) if (!f.out) { const d = Math.hypot(f.x - s.x, f.z - s.z), w = d + (clear({ stones: [], walls: s.arena.walls }, s.x, s.z, f.x, f.z) ? 0 : 6) - (f.kind === 'cantor' ? 2 : 0) + (f.kind === 'warder' && !f.bare ? 1 : 0); if (!n || w < n.w) n = { f, d, w } }
    if (n) aim = wrap(aim + wrap(Math.atan2(s.x - n.f.x, s.z - n.f.z) - aim) * .10)
    const a = { ...base, aim, ...bot(s, n, t, room) }; if (['walk', 'lamp'].includes(s.goal?.type)) { const g = s.goal, d = Math.hypot(g.x - s.x, g.z - s.z), w = Math.atan2(s.x - g.x, s.z - g.z) - aim, go = d > g.r * .6; Object.assign(a, { x: go ? -Math.sin(w) : 0, y: go ? Math.cos(w) : 0, slash: g.type === 'lamp' && t % 20 < 3, fire: false, charge: false, ring: false, special: false }) } steer(s, n, a, room); p.step(1 / 60, a, doc); if (log) for (const e of s.events) log(e, s); s.events.length = 0; low = Math.min(low, s.health / s.full)
  }
  if (!s.over || s.over === 'lost' || times.length < 7) times.push(s.clock - last); return { won: s.over === 'won', falls, stage: s.stage, clock: s.clock, times, s }
}
if (process.argv[1]?.endsWith('duel.mjs')) {
  const [only = 'all', runs = '12', klass = 'all', stage = '1', watch = '1', part] = process.argv.slice(2), mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN, f1 = n => Number.isNaN(n) ? '-' : n.toFixed(1)
  if (part) {
    const [b, c, from, to] = part.split(','), out = []
    for (let i = +from; i < +to; i++) { const why = {}, r = duel(c, bots[b], { seed: i + 1, stage: +stage, night: { watch: +watch, steady: !!process.env.EASY, slow: !!process.env.EASY }, tries: +(process.env.TRIES ?? 0), limit: process.env.TRIES ? 3600 : 1200, log: process.env.WHY && (e => { if (['staggered', 'execute'].includes(e.type)) { const k = `${e.type} ${e.kind} ${e.why ?? ''}`; why[k] = (why[k] ?? 0) + 1 } }) }), { wounds, executions, parries, rank, last } = r.s; out.push({ won: r.won, stage: r.stage, clock: r.clock, times: r.times, wounds, executions, parries, rank, last, why, falls: r.falls }) }
    process.stdout.write(JSON.stringify(out)); process.exit()
  }
  const jobs = [], size = 4; for (const b of only === 'all' ? Object.keys(bots) : [only]) for (const c of klass === 'all' ? Object.keys(file.classes) : [klass]) for (let i = 0; i < +runs; i += size) jobs.push({ b, c, i, arg: [b, c, i, Math.min(+runs, i + size)].join() })
  let at = 0; const work = async () => { while (at < jobs.length) { const j = jobs[at++]; j.out = await new Promise(done => { let t = ''; const p = spawn(process.execPath, [process.argv[1], only, runs, klass, stage, watch, j.arg], { stdio: ['ignore', 'pipe', 'inherit'] }); p.stdout.on('data', d => { t += d }); p.on('close', () => done(JSON.parse(t))) }) } }
  await Promise.all(Array.from({ length: Math.min(+(process.env.PROCS ?? 4), Math.max(1, availableParallelism() - 4)) }, work))
  console.log('bot      class    won   min  wounds exec parry  seconds in stages 1 to 7              fell in 1 to 7       ranks of wins   last blow'); const whys = {}; let nights = 0
  for (const b of new Set(jobs.map(j => j.b))) for (const c of new Set(jobs.map(j => j.c))) {
    const all = jobs.filter(j => j.b === b && j.c === c).flatMap(j => j.out), won = all.filter(r => r.won), tally = (list, k) => list.reduce((o, r) => (o[r[k]] = (o[r[k]] ?? 0) + 1, o), {}), fell = tally(all.filter(r => !r.won), 'stage')
    for (const r of all) { nights++; for (const k in r.why) whys[k] = (whys[k] ?? 0) + r.why[k] }
    console.log(b.padEnd(8), c.padEnd(8), `${won.length}/${all.length}`.padEnd(5), f1(mean((won.length ? won : all).map(r => r.clock / 60))).padEnd(5), f1(mean(all.map(r => r.wounds))).padEnd(5), f1(mean((won.length ? won : all).map(r => r.executions))).padEnd(4), f1(mean(all.map(r => r.parries))).padEnd(6), Array.from({ length: 8 - Number(stage) }, (_, i) => f1(mean(all.map(r => r.times[i]).filter((x, j) => x !== undefined && (i < all[j].times.length - 1 || all[j].won))))).join(' ').padEnd(37), Array.from({ length: 7 }, (_, i) => fell[i + 1] ?? 0).join(' ').padEnd(20), JSON.stringify(tally(won, 'rank')).replace(/"/g, '').padEnd(15), Object.entries(tally(all.filter(r => !r.won), 'last')).sort((x, y) => y[1] - x[1]).slice(0, 4).map(([k, n]) => k + ' ' + n).join(', '), ...(process.env.TRIES ? ['falls', f1(mean(all.map(r => r.falls.length)))] : []))
  }
  if (process.env.WHY) for (const [k, n] of Object.entries(whys).sort((x, y) => y[1] - x[1]).slice(0, 24)) console.log((n / nights).toFixed(1).padStart(6), 'a night', k)
}
