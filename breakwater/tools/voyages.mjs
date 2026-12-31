// node breakwater/tools/voyages.mjs [--count=16] [--seed=1] [--gun=21,22,23,24,25,26]
// One replay: --path=1212 --gun=23 --wind=1 --kit=0 --profile=regular --retries=1 --trace --json
// --buy=16 tries to buy Bandolier during the first slack of each chapter.
// --gun=1 --picket instead buys and uses a Picket at the yard rack during
// the first slack where replacements are legal. More rounds cost travel time
// and the pilot puts away Bell Hunt’s refitted revolver for an unmodified gun.
// --cap=300 limits each attempt to five minutes. --json writes one record per
// campaign to stdout. --trace adds events and positions to stderr.
// A full campaign from the menu loadout, using Watch's normal inputs and save flow.
// A retry changes only the pilot's decisions. Losing never advances the campaign.
// Gun, wind, kit, seed and routes persist through real checkpoint reloads.
//
// Like patrols.mjs this tests the game with fallible aim and reaction times, map
// knowledge, and no shopping by default. This is a reproducible comparison between
// conditions. A player can make different decisions, particularly at the shops.
import assert from 'node:assert/strict'
import { parseArgs } from 'node:util'
import { start } from '../tests/rig.js'
import { createKeep } from '../loop/keep.js'
import { createNight } from '../loop/night.js'
import { beginChapter, ending } from '../loop/voyage.js'
import { kits, winds } from '../data/shop.js'
import { guns, modern, modPrices, capacity, reserveCapacity, EXTENDED, RELOAD, RAPID, BRAKE } from '../data/guns.js'
import { runs, posts, LAST_BOAT, DEAD_AIR, BELL_HUNT, SIX_NAMES, openingPair } from '../data/runs.js'
import { createPilot } from './patrols.mjs'

// Every two seeds try opposite choices. Sixteen consecutive seeds cover all endings.
const paths = [
  '1111', '2222', '1212', '2121', '1122', '2211', '1221', '2112',
  '1112', '2221', '1121', '2212', '1211', '2122', '1222', '2111'
]
const round = n => Math.round(n * 100) / 100
const seconds = ticks => round(ticks / 60)
const position = p => [round(p.x), round(p.z)]
// In pickup range the HUD computes the bearing directly from the post.
function needsGuide(m) {
  if (m.inside || !m.post) return false
  return m.mode === LAST_BOAT || (m.mode === DEAD_AIR && m.progress < m.target)
}

const causes = ['blow', 'brine', 'sea', 'trap']

function checkPair(s, wave) {
  const inherited = s.mission.legacy === 1 ? EXTENDED | RELOAD : RAPID | BRAKE
  for (const arm of s.arms) assert.equal(arm.mods & inherited, inherited, 'missing fittings on wave ' + wave)
}

function play(r, night, route, attempt, options) {
  const { s, world: w, me } = r, m = s.mission
  const { seed, mode, weapon, voyage } = night.set
  assert.equal(m.mode, mode)
  assert.equal(s.arms[0].id, mode === SIX_NAMES ? openingPair(weapon)[0] : weapon)
  assert.equal(m.legacy, voyage.at(-1) ?? 0)
  const pilot = createPilot(r, options.profile, seed + attempt * 1999, options.fitting, options.picket)
  const row = {
    mode, seed, attempt: attempt + 1, legacy: m.legacy, starter: s.arms[me.slot].id, choice: 0,
    starts: [], clears: [], cuts: [], downs: 0, struck: 0, loadingHits: 0, behind: 0,
    shots: 0, savedSignal: 0, pulses: 0, injuredPulses: 0, tags: 0, doubled: 0,
    swaps: 0, pickups: 0, bought: 0, acquired: 0, refillCuts: 0, dry: 0, close: 0, low: 0, gap: 0, missingGuide: 0
  }
  let t = 0, last = 0, lastHit, noRoute = 0
  for (; t < options.cap * 60 && !w.over; t++) {
    if (w.spare[1] === 3) {
      r.ask(1, route - 1)
      assert.equal(m.route, route)
      row.choice = seconds(t)
    }
    const hp = me.hp, loading = me.act === 2, post = m.post, progress = m.progress
    const events = pilot(t)
    if (events.length) night.hear(events, s)
    const at = seconds(t + 1), held = s.arms[me.slot]
    if (w.phase) {
      if (!held.mag && !held.reserve) row.dry++
      if (me.hp < .4 * me.hp_max) row.low++
      if (s.foes.some(f => f.on && f.state && f.state !== 8 && Math.hypot(f.x - me.x, f.z - me.z) < 3)) row.close++
    }
    // Ignore quiet shopping and objective time when measuring combat gaps.
    if (!w.phase || !w.remaining) last = t
    noRoute = needsGuide(m) && !m.distance ? noRoute + 1 : 0
    row.missingGuide = Math.max(row.missingGuide, noRoute)
    // A final headshot can complete the timer with a partial bonus.
    if (mode === DEAD_AIR && m.post === post) row.savedSignal += Math.max(0, m.progress - progress - 1)
    for (const e of events) {
      if (e.tag === 1 || e.tag === 30 || e.tag === 33 || e.tag === 40 || e.tag === 43 || e.tag === 50) {
        row.gap = Math.max(row.gap, t - last)
        last = t
      }
      if (e.tag === 1 && !e.a) row.shots++
      if (e.tag === 4) row.swaps++
      if (e.tag === 50) {
        row.struck++
        if (loading) row.loadingHits++
        const rear = e.nx * Math.sin(me.yaw) + e.nz * Math.cos(me.yaw) > 0
        if (rear) row.behind++
        lastHit = { at, cause: causes[e.kind], amount: round(e.value), rear, loading, pos: position(me) }
      }
      if (e.tag === 51) row.downs++
      if (e.tag === 80) {
        row.starts.push(at)
        if (mode === SIX_NAMES) {
          assert.deepEqual(s.arms.map(a => a.id), openingPair(weapon, w.round))
          checkPair(s, w.round)
        }
      }
      if (e.tag === 81) row.clears.push(at)
      if (e.tag === 83 && e.kind === 14) row.diver = at
      if (e.tag === 31 && s.foes[e.who]?.kind === 7) row.fell = at
      if (e.tag === 43) {
        assert.equal(mode, BELL_HUNT)
        assert.equal(e.value, m.legacy === 1 ? 9 : 7)
        row.cuts.push(at)
        if (m.legacy === 2 && held.mag === capacity(held) && held.reserve === reserveCapacity(held)) row.refillCuts++
      }
      if (e.tag === 86 && e.kind === 60 && e.value === 1) row.pickups++
      if (e.tag === 99) row.bought = e.kind
      if (e.tag === 86 && e.kind === 20) row.acquired = e.value
      if (mode === DEAD_AIR && e.tag === 102 && e.kind === 5) {
        row.pulses++
        if (hp < me.hp_max) row.injuredPulses++
      }
      if (e.tag === 103 && e.b) row.tags++
      if (e.tag === 103 && e.a === 2) row.doubled++
    }
    if (options.trace && (t % 180 === 0 || events.some(e => [43, 50, 51, 80, 81, 97, 102].includes(e.tag)))) {
      console.error({ mode, seed, attempt: attempt + 1, at, round: w.round, left: w.remaining, pos: position(me),
        post: posts[m.post]?.name, progress: [m.progress, m.target], gun: held.id, ammo: [held.mag, held.reserve],
        hp: round(me.hp), boss: w.boss && round(s.foes[w.boss - 1].hp), events: events.map(e => e.tag) })
    }
  }
  const result = w.over === runs[mode].win ? 'win' : w.over ? 'death' : 'timeout'
  if (result === 'win') {
    assert.equal(m.route, route)
    if (mode === SIX_NAMES) assert.equal(row.tags, 6)
  } else {
    const arm = s.arms[me.slot]
    row.stop = { wave: w.round, left: w.remaining, pos: position(me), gun: arm.id, rounds: arm.mag + arm.reserve,
      post: posts[m.post]?.name, progress: [m.progress, m.target], boat: w.boat,
      noRoute: seconds(noRoute), boss: w.boss && round(s.foes[w.boss - 1].hp), lastHit }
    if (!w.over) row.stop.foes = r.foes().map(f => ({ kind: f.kind, state: f.state, pos: position(f) }))
  }
  row.gap = seconds(Math.max(row.gap, t - last))
  for (const key of ['low', 'close', 'dry', 'missingGuide', 'savedSignal']) row[key] = seconds(row[key])
  return { ...row, result, route: m.route, seconds: round(m.finish || w.clock), kills: me.kills, heads: me.heads }
}

function campaign(options) {
  const { seed, weapon, kit, wind, path, retries } = options
  let saved
  const storage = { getItem() { return saved }, setItem(_, data) { saved = data } }
  let keep = createKeep(storage)
  Object.assign(keep.settings, { weapon, kit, wind })
  const log = { seed, weapon, kit, wind, path, retries, profile: options.profile,
    fitting: options.fitting, picket: options.picket, cap: options.cap, attempts: [], cleared: 0 }
  for (const chapter of path) {
    for (let attempt = 0; attempt <= retries; attempt++) {
      const night = createNight(keep)
      const set = night.start(beginChapter(keep, false, seed))
      assert.equal(set.mode, log.cleared + 1)
      assert.equal(set.voyage.join(''), path.slice(0, log.cleared))
      assert.equal(set.seed, ((seed + log.cleared) >>> 0) || 1)
      assert.deepEqual([set.weapon, set.kit, set.wind], [weapon, kit, wind])
      const r = start(set.seed, set)
      const row = play(r, night, Number(chapter), attempt, options)
      log.attempts.push(row)
      if (!r.world.over) return log
      const info = night.end(r.s, '')
      assert.ok(info.campaign)
      keep = createKeep(storage)
      if (row.result === 'win') {
        log.cleared++
        break
      }
      if (attempt === retries) return log
    }
  }
  const last = keep.voyage.last
  assert.equal(keep.voyage.active, null)
  assert.equal(last.routes.join(''), path)
  assert.equal(last.falls, log.attempts.length - 4)
  assert.equal(last.kills, log.attempts.reduce((n, a) => n + (a.result === 'win' ? a.kills : 0), 0))
  return { ...log, seconds: last.seconds, ending: ending(last).title }
}

const { values } = parseArgs({ options: {
  seed: { type: 'string', default: '1' }, count: { type: 'string', default: '1' },
  gun: { type: 'string', default: '23' }, kit: { type: 'string', default: '0' },
  wind: { type: 'string', default: '1' }, profile: { type: 'string', default: 'regular' },
  retries: { type: 'string', default: '1' }, cap: { type: 'string', default: '300' },
  buy: { type: 'string', default: '0' }, picket: { type: 'boolean', default: false },
  path: { type: 'string' }, trace: { type: 'boolean' }, json: { type: 'boolean' }
} })
const from = Number(values.seed), count = Number(values.count), weapons = values.gun.split(',').map(Number)
const kit = Number(values.kit), wind = Number(values.wind), retries = Number(values.retries)
const cap = Number(values.cap), fitting = Number(values.buy), { profile, trace, picket } = values
assert.ok(Number.isInteger(from) && from > 0 && Number.isInteger(count) && count > 0 && from + count <= 2**32)
assert.ok(Number.isInteger(retries) && retries >= 0 && Number.isFinite(cap) && cap > 0)
assert.ok([0, 1, 2, 3].includes(kit) && [0, 1, 2].includes(wind))
assert.ok(fitting === 0 || Object.hasOwn(modPrices, fitting), 'Choose a fitting bit or zero')
assert.ok(weapons.every(id => id === 1 || modern.includes(id)), 'Choose gun 1 or 21–26')
assert.ok(!picket || (!fitting && weapons.every(id => id === 1)), '--picket needs --gun=1 with no --buy')
if (values.path !== undefined) assert.match(values.path, /^[12]{4}$/)
const logs = []
for (let seed = from; seed < from + count; seed++) {
  const path = values.path ?? paths[(seed - 1) % paths.length]
  for (const weapon of weapons) {
    const log = campaign({ seed, weapon, kit, wind, retries, cap, fitting, picket, path, profile, trace })
    if (values.json) console.log(JSON.stringify(log))
    else logs.push(log)
  }
}
if (!values.json) {
  const finished = logs.filter(log => log.cleared === 4)
  console.log(profile, winds[wind].name, kits[kit].name)
  console.log(finished.length, 'of', logs.length, 'complete,', finished.filter(log => log.attempts.length === 4).length, 'without retries')
  console.table(weapons.map(weapon => {
    const starts = logs.filter(log => log.weapon === weapon)
    const wins = starts.filter(log => log.cleared === 4)
    return { starter: guns[weapon].name, starts: starts.length, firstTry: wins.filter(log => log.attempts.length === 4).length,
      cleared: wins.length, seconds: wins.length ? Math.round(wins.reduce((n, l) => n + l.seconds, 0) / wins.length) : '—' }
  }))
  console.table(runs.slice(1).map(({ name }, i) => {
    const rows = logs.flatMap(log => log.attempts.filter(a => a.mode === i + 1))
    return { chapter: name, starts: rows.filter(a => a.attempt === 1).length,
      firstTry: rows.filter(a => a.attempt === 1 && a.result === 'win').length,
      cleared: rows.filter(a => a.result === 'win').length,
      deaths: rows.filter(a => a.result === 'death').length,
      timeout: rows.filter(a => a.result === 'timeout').length,
      buys: rows.filter(a => a.bought || a.acquired).length, dry: rows.filter(a => a.dry > 0).length }
  }))
}
