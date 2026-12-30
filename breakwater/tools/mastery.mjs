// Repeatable range and wave trials for balancing the modern armoury.
// node breakwater/tools/mastery.mjs [seeds] [round ...]  (0 skips waves)
// A row and a fan of twelve stationary Hands measure sight lines, accuracy,
// interrupts and reload pressure. Waves use the real spawns and moving bot,
// which gets no free ammunition. Restore health each tick so every weapon
// faces the same length of trial, and count emergency gaff kills separately
// from firearm kills and knockbacks. This is a tuning comparison, not a survival or frame benchmark.
import { start } from '../tests/rig.js'
import { yard } from '../tests/yard.js'
import { modern, guns, capacity, reserveCapacity, EXTENDED, RAPID, BRAKE, RELOAD, HOLLOW, PENETRATOR } from '../data/guns.js'
import { createKeeper, turnTo } from './keeper.js'

const builds = {
  starter: { start: true },
  rack: {},
  fitted: { mods: EXTENDED | RAPID },
  refit: { refit: 1 },
  full: { refit: 1, mods: EXTENDED | RAPID | BRAKE | RELOAD | HOLLOW | PENETRATOR }
}
const seedCount = Number(process.argv[2] ?? 2)
const rounds = process.argv.length > 3 ? process.argv.slice(3).map(Number) : [1, 6, 12, 20]
const fixed = n => Number(n.toFixed(2))
function load(arm, build) {
  const g = guns[arm.id]
  const { refit = 0, mods = 0 } = builds[build]
  Object.assign(arm, { refit, mods: g.pellets > 1 ? mods & ~PENETRATOR : mods })
  arm.mag = capacity(arm)
  arm.reserve = builds[build].start && arm.id !== 21 ? g.mag : reserveCapacity(arm)
}
function trial(r, build, ticks, think, stop) {
  const a = r.s.arms[0], { world, me } = r
  load(a, build)
  let shots = 0, hits = 0, heads = 0, burns = 0, kills = 0, strikes = 0, t = 0, reload = 0, last = 0, mastery = 0, hooks = 0
  for (; t < ticks && !world.over && !stop(); t++) {
    const [keys, stick] = think(t)
    if (me.act === 2) reload++
    me.hp = me.hp_max
    for (const e of r.tick(keys, stick)) {
      if (e.tag === 1 && !e.a) shots++
      if (e.tag === 30 && e.a === 1) { hits++; if (e.kind === 1) heads++ }
      if (e.tag === 31 && [1, 3, 7].includes(e.kind)) {
        kills++
        if (e.kind === 3) burns++
        last = t + 1
      }
      if (e.tag === 50) strikes++
      if (e.tag === 31 && e.kind === 2) hooks++
      if (e.tag === 101) mastery++
    }
    // Give a burning target the rest of its burn after the final shot.
    if (!a.mag && !a.reserve && !r.foes().some(f => f.burn > 0)) break
  }
  return { kills, shots, strikes, secs: fixed(t/60), reload: fixed(reload/60), hits, heads, burns, left: a.mag + a.reserve, last: fixed(last/60), mastery, hooks }
}
function line(id, build, round, shape, seed) {
  const r = yard(id, { x: 3, z: 14, seed })
  r.world.round = round
  const hp = r.deck.tally[Math.min(19, round-1)].hp * 1.05 ** Math.max(0, round - 20)
  const single = shape === 'row'
  for (let i = 0; i < 12; i++) {
    const x = single ? 3 : 3 + (i % 3 - 1) * 1.25
    const z = single ? 11.1 - i * .82 : 10.2 - (i / 3 | 0) * 2.05
    r.foe(x, z, { hp, hp_max: hp })
  }
  const keys = ['aim']
  if (id === 25) keys.push('slide')
  r.run(24, keys)
  return trial(r, build, 720, t => {
    const living = r.foes().sort((a,b) => b.z-a.z)
    const f = living[0]
    const [x, y, z] = single ? [f.x, f.y + 1.14, f.z] : r.head(f)
    r.face(x, z, y)
    // A steady hand follows the target but only partly corrects recoil.
    r.input.pitch -= r.me.kick_y * .65
    r.input.yaw -= r.me.kick_x * .65
    return [guns[id].auto || !(t % 2) ? [...keys, 'fire'] : keys]
  }, () => r.foes().length === 0)
}
function wave(id, build, round, seed) {
  const r = start(seed, { weapon: id })
  if (round >= 4) r.world.open = 511
  r.ask(3, round)
  const bot = createKeeper({ skill: .9, buys: false, seed })
  return trial(r, build, 90 * 60, () => {
    const k = bot.think(r.s, 1/60)
    r.input.yaw = turnTo(r.input.yaw, k.yaw, .08)
    r.input.pitch += Math.max(-.05, Math.min(.05, k.pitch - r.input.pitch))
    const [x, z] = k.move, c = Math.cos(r.input.yaw), s = Math.sin(r.input.yaw)
    return [[...k.keys], [x*c - z*s, -x*s - z*c]]
  }, () => !r.world.phase)
}
function mean(rows) {
  const out = {}
  for (const key of Object.keys(rows[0])) out[key] = fixed(rows.reduce((s,row) => s + row[key], 0) / rows.length)
  return out
}
console.log('round\tgun\tbuild\ttrial\tkills\tshots\tstrikes\tsecs\treload\thits\theads\tburns\tleft\tlast\tmastery\thooks')
for (const round of rounds) for (const id of modern) {
  const choices = round === 1 ? ['starter'] : round < 10 ? ['rack', 'fitted', 'refit'] : ['fitted', 'refit', 'full']
  for (const build of choices) {
    for (const shape of ['row', 'fan', 'wave']) {
      const rows = []
      for (let i = 0; i < (shape === 'wave' ? seedCount : Math.max(1, seedCount)); i++) {
        rows.push(shape === 'wave' ? wave(id, build, round, i + 1) : line(id, build, round, shape, i + 1))
      }
      if (rows.length) console.log([round, guns[id].name, build, shape, ...Object.values(mean(rows))].join('\t'))
    }
  }
}
