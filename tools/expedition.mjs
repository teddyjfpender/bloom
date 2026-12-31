// Fixed-step field expeditions with the same Blood rigs, collision, damage and
// attack cues as the player. Actions go through the normal play API. No state
// edits, teleports or free kills. Run node tools/expedition.mjs [seeds] [start].
import { readFileSync } from 'node:fs'
import { rewardWalk } from './rewards.cjs'
import { pathToFileURL } from 'node:url'
import { bots, rig } from './duel.mjs'
import { createPlay, suitRadius } from '../design/play.js'
import { clear, createWays } from '../design/arena.js'
import { contactTime, resolve } from '../design/schema.js'
import { fronts } from '../design/fronts.js'
import { initialWar, operationReport, planOperation } from '../design/war.js'

const code = new WebAssembly.Module(readFileSync(new URL('../afterglow/studio/studio.wasm', import.meta.url)))
const suits = JSON.parse(readFileSync(new URL('../design/vigil.json', import.meta.url)))
const paths = new Map()
const angle = a => Math.atan2(Math.sin(a), Math.cos(a))
const range = (a, b) => Math.hypot(b.x - a.x, b.z - a.z)
const bearing = (a, b) => Math.atan2(a.x - b.x, a.z - b.z)

export function playtest({ id = 'shoals', suit = 'warden', seed = 83, war = initialWar(), style = 'casual', starter = 'dash', sweep = false, limit = 210, trace = null, spells = true, signals = true, path = [], ship = null, moon = false, counter = false, guided = false } = {}) {
  const map = fronts[id], doc = resolve(suits, suit)
  const deployment = planOperation(war, id, seed, 'field', ship, moon)
  const p = createPlay({ code, map, seed, ...rig(suit, doc), contact: clip => contactTime(doc, clip), night: () => ({ class: suit, deployment }) })
  if (!paths.has(map)) paths.set(map, createWays(map))
  const around = paths.get(map), girth = suitRadius(doc)
  let q = seed, aim = 0, way = [0, 50], t = 0, oldTarget, closest = 1, lastCombat = 0, longestGap = 0, pathIndex = 0
  const rnd = () => (q = q * 48271 % 2147483647) / 2147483647
  const act = bots[style](rnd, suit), s = p.state, field = s.field
  const taken = [], count = {}, route = [], deaths = {}, fusions = {}
  let extraction, firstStrike, busy = 0
  for (; t < limit * 60 && !s.over; t++) {
    const pickup = rewardWalk(p, around, map, 1.12 + girth, aim)
    if (s.offer) {
      const choices = s.offer
      const idx = choices.findIndex(b => b.needs || b.family === starter)
      const which = idx >= 0 ? idx : Math.floor(rnd() * choices.length)
      taken.push(choices[which].id)
      p.choose(which)
    }
    if (!pickup && !field.active && !field.pin && path.length > pathIndex) {
      const requested = path[pathIndex]
      if (p.pin(requested) || field.sites.find(a => a.id === requested)?.status === 'cleared' ||
          field.caches.find(c => c.id === requested)?.taken) pathIndex++
    }
    if (!pickup && sweep && !field.active && field.exit.open && field.waypoint === field.exit && s.journey.cleared < 5) {
      const next = field.sites.filter(a => a.status === 'open').sort((a, b) => range(a,s) - range(b,s))[0]
      p.pin(next.id)
    }
    let n = null, close = 0
    for (const f of s.foes) if (!f.out && !f.bound) {
      const d = range(s,f), w = d - (f.mark ? 2.9 : 0) + (n && d > 15 ? 5 : 0)
      if (d < 6) close++
      if (!n || w < n.w) n = { f, d, w }
    }
    const g = s.goal
    const target = n && n.d < 19 ? n.f : g
    aim = angle(aim + angle(bearing(s, target) - aim) * .11)
    const a = { x: 0, y: 0, aim, ...act(s,n,t,girth) }
    if (guided) {
      // A beginner responds to the explicit execution prompt, and releases
      // the attack button while sprinting between groups.
      if (style === 'mash' && (!n || n.d > 4.2)) a.slash = false
      if (s.prey && style === 'gunner') { a.fire = false; a.slash = t % 12 < 4 }
    }
    const hold = g.type === 'hold', dist = range(g,s)
    const site = field.active
    const next = hold || dist > 4 || !n ? g : n.f
    const onward = hold ? dist > g.r * .65 : dist > 1.65
    if (t % 9 === 0 || oldTarget !== field.waypoint) {
      const point = around(map, s.x, s.z, next.x, next.z, 1.12 + girth)
      way = point
      oldTarget = field.waypoint
    }
    if (!a.charge && !s.prey) {
      const w = Math.atan2(s.x - way[0], s.z - way[1]) - aim
      a.x = onward ? -Math.sin(w) : 0
      a.y = onward ? Math.cos(w) : 0
      a.sprint = !site && dist > 12
    }
    if (n && (!site && n.d > 6 || n.d > 18 || !clear(map, s.x, s.z, n.f.x, n.f.z))) a.fire = false
    if (spells && n && !a.parry && !s.prey) {
      if (n.d < 4 && t % 32 === 0) a.cast = true
      if (n.d < 11 && t % 27 === 0) a.special = true
      if (a.charge || n.d > 3.5 && n.d < 6 && t % 87 === 0 && s.dashes) a.charge = a.slash = true
    }
    if (counter && !s.prey && s.moonWarning > 0 && s.dashes) {
      a.charge = s.moonWarning < .14 && t % 10 < 6
    }
    const mortar = field.blockade?.shot
    if (counter && mortar && range(s,mortar) <= mortar.r && !(s.moonWarning > 0 && s.moonWarning < mortar.due - s.clock)) {
      a.charge = a.slash = a.burst = false
      a.parry = mortar.due - s.clock < .158
    }
    if (!pickup && signals && field.signals && t % 24 === 0 && n && (close > 3 || n.f.mark && n.d < 9)) p.signal()
    if (n && n.d < 12) { lastCombat = s.clock; busy++ }
    longestGap = Math.max(longestGap, s.clock - lastCombat)
    p.step(1/60, pickup ?? a, doc)
    if (!Number.isFinite(s.x + s.z + s.health + s.furnace + s.clock)) throw new Error('Nonfinite state')
    for (const e of s.events) {
      count[e.type] = (count[e.type] || 0) + 1
      if (e.type === 'fusion') fusions[e.id] = (fusions[e.id] || 0) + 1
      if (e.type === 'felled') {
        firstStrike ??= +s.clock.toFixed(1)
        deaths[e.by] = (deaths[e.by] ?? 0) + 1
      }
      if (e.type === 'lift') extraction = { t: +s.clock.toFixed(1), hits: s.wounds }
      if (e.type === 'contact') route.push({ site: e.id, start: +s.clock.toFixed(1), hits: s.wounds })
      if (e.type === 'silence') Object.assign(route.at(-1), { end: +s.clock.toFixed(1), wounds: s.wounds - route.at(-1).hits })
    }
    if (trace) trace(s, t, pickup ?? a)
    s.events.length = 0
    closest = Math.min(closest, s.health/s.full)
  }
  return {
    id, suit, seed, style, starter, sweep, spells, signals, threat: deployment.threat, result: s.over || 'timeout', seconds: Math.round(s.clock), elapsed: Math.round(t/60),
    sites: s.journey.cleared, caches: field.caches.filter(c => c.taken).length, kills: s.felled, wounds: s.wounds, health: s.health, lowest: Math.round(100 * closest), executions: s.executions,
    raid: deployment.raid?.site, support: deployment.support, bounty: field.exit.bounty, score: s.score, rank: s.rank,
    firstStrike, busy: Math.round(100 * busy / t), deaths, extraction, gap: Math.round(longestGap), by: s.last,
    rescues: count.sanctuary ?? 0, counters: count.moonbreak ?? 0, fusions, defuses: count.defuse ?? 0, casts: count.gravebind ?? 0, sun: count.sunblade ?? 0, fire: count.signal ?? 0, taken, route,
    ...(s.over ? { report: operationReport(s) } : { stalled: { x: s.x, z: s.z, path: way, target: s.reward ?? s.goal } })
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const n = Number(process.argv[2] || 1), start = Number(process.argv[3] || 0)
  const split = (name, choices) => process.env[name]?.split(',') || choices
  for (let i = start; i < start + n; i++) {
    for (const id of split('FRONTS', Object.keys(fronts))) for (const suit of split('SUITS', Object.keys(suits.classes))) {
      for (const starter of split('STARTERS', ['dash', 'gun', 'blade'])) for (const style of split('STYLES', ['casual'])) {
        const sample = playtest({ id, suit, starter, style,
          seed: 389 + 7829 * i, sweep: process.env.SWEEP === '1' || process.env.SWEEP !== '0' && i % 2 === 1,
          signals: process.env.SIGNALS !== '0', spells: process.env.SPELLS !== '0' })
        console.log(JSON.stringify(sample))
      }
    }
  }
}
