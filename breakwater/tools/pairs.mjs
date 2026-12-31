// node breakwater/tools/pairs.mjs [--round=49] [--seed=2] [--gun=22] [--regular] [--escape] [--hose] [--json] [--trace]
// Compare one late wave with the same seed and kit, following or ignoring the ammo pin.
// These are deliberately favourable starts. Skip straight to a wave, open every door,
// give four inks and two refitted guns with every compatible mod. Health, money,
// ammunition, reloads, movement and purchases then follow the ordinary Watch rules.
// By default a .9 keeper chooses threats and movement at 15 Hz. It also gets 60 Hz
// head and hose tracking, small aim error and 70% recoil compensation. Treat this
// as a high-precision comparison. --regular keeps the .9 keeper's own aim and trigger.
// --escape adds a 15 Hz movement pilot that turns toward space, sprints,
// slides and jumps over knocked-down runners. Combine with --regular to
// keep the original aim, trigger timing and recoil. It can skip a shot to run.
// --hose searches for a visible air hose, allows 200 ms to react, and
// waits for Watch to confirm contact. The keeper may stop to take the shot.
// It replaces the default hose tracker even without --regular. For a target
// choice comparison add --hose to --regular --escape. Boss kills replenish
// both reserves, so use shots / dry runs to judge ammunition costs.
import { createHosePilot } from './hose.js'
import { createEscape } from './escape.js'
import assert from 'node:assert/strict'
import { parseArgs } from 'node:util'
import { acceptsMod, capacity, guns, modDeck, modern, reserveCapacity } from '../data/guns.js'
import { start } from '../tests/rig.js'
import { createKeeper, sees, turnTo } from './keeper.js'

const { values } = parseArgs({ options: {
  round: { type: 'string' }, seed: { type: 'string' }, gun: { type: 'string' },
  regular: { type: 'boolean' }, escape: { type: 'boolean' }, hose: { type: 'boolean' }, json: { type: 'boolean' }, trace: { type: 'boolean' }
} })
const partner = { 21: 25, 25: 21, 22: 24, 24: 22, 23: 26, 26: 23 }
const round2 = x => Math.round(x * 100) / 100
const seconds = ticks => round2(ticks / 60)
const ammo = arm => arm.mag + arm.reserve

function equip(arm, id) {
  arm.id = id
  arm.refit = 1
  for (const { bit } of modDeck) if (acceptsMod(id, bit)) arm.mods |= bit
  arm.mag = capacity(arm)
  arm.reserve = reserveCapacity(arm)
}

// Look for a visible hose segment with room for the shot to clear the suit.
// Watch still resolves the shot against cover, other foes and the moving cable.
function hose(s, f) {
  const { me: m, world } = s, c = s.cables[1]
  if (f.kind !== 7 || !c.on || c.state) return
  const ex = f.x - m.x, ez = f.z - m.z
  let best = Infinity, point
  for (let k = 1; k < c.spare; k++) {
    const x = c.node[3*k], y = c.node[3*k + 1], z = c.node[3*k + 2]
    const dx = x - m.x, dz = z - m.z, d = Math.hypot(dx, dz)
    if (y < m.y - 1.5 || Math.hypot(x - f.x, z - f.z) < .85 || d < .75) continue
    if (!sees(m.x, m.z, x, z, world.open)) continue
    const along = ex * dx + ez * dz
    if (along > 0 && along < d*d && Math.abs(ex * dz - ez * dx) / d < .65) continue
    const cost = d + .6 * Math.abs(5 - d) + .48 * k
    if (cost < best) {
      best = cost
      point = [x, y, z]
    }
  }
  return point
}

function aim(r, p, tick) {
  const { s, me: m } = r, f = p.target?.f
  if (!f?.on || f.state === 8) return
  const cable = values.hose ? null : hose(s, f)
  let [x, y, z] = cable ?? r.head(f)
  if (!cable) {
    x += f.vx * .012
    z += f.vz * .012
  }
  p.yaw = Math.atan2(m.x - x, m.z - z) - m.kick_x * .7 + .004 * Math.cos(tick * .173)
  p.pitch = Math.atan2(y - m.y - m.eye + m.dip, Math.hypot(x - m.x, z - m.z))
    - m.kick_y * .7 + .004 * Math.sin(tick * .141)
  if (Math.hypot(m.x - f.x, m.z - f.z) <= 1.25) {
    if (m.gaff_cool < .04) p.keys.add('gaff')
    return
  }
  p.keys.delete('gaff')
  p.keys.delete('sprint')
  p.keys.add('aim')
  if ((cable || m.target >= 2) && m.aim > .72 && (guns[s.arms[m.slot].id].auto || tick % 3 === 0)) p.keys.add('fire')
  else p.keys.delete('fire')
}

// Pin the first weapon down to 20% reserve. Keep its pin through a swap.
// The control reads the same mark and continues to kite. A follower breaks
// off to fight at close quarters and uses the rack only on an actual offer.
function route(r, p, row, tick) {
  const { s, me: m, world } = r, arm = s.arms[m.slot], go = s.supply
  if (!go.tracking && arm.reserve <= reserveCapacity(arm) * .2 && world.remaining > 1 && !row.refill) {
    r.ask(6, 0)
    assert.ok(go.source && go.gun === arm.id, 'missing ammo source')
    r.ask(6, 1)
    assert.ok(go.tracking, 'pin not set')
    row.pin = arm.id
    row.pinnedAt = seconds(tick)
  }
  if (!go.tracking) return
  assert.equal(go.gun, row.pin, 'pin moved after swap')
  const d = Math.hypot(go.x - m.x, go.z - m.z)
  let dx = go.guide_x - m.x, dz = go.guide_z - m.z, mag = Math.hypot(dx, dz)
  row.tracked++
  if (go.distance <= 0) row.blocked++
  if (go.distance > 0 && mag < .05 && d > 1.8) row.zero++
  if (values.trace && (go.distance <= 0 || mag < .05 && d > 1.8 || go.climb)) {
    console.error(row.round, row.seed, row.gun, row.follow, seconds(tick),
      ...[m.x, m.z, go.guide_x, go.guide_z, go.x, go.z, go.distance, go.climb].map(round2))
  }
  if (m.salvage < go.cost || go.distance <= 0) return
  row.affordable = true
  if (!row.follow || world.remaining <= 1) return
  const offer = m.use_kind === 20 && m.use_id === go.gun && !m.use_why
  const nearest = s.foes.reduce((min, f) => f.on && f.state && f.state !== 8
    ? Math.min(min, Math.hypot(f.x - m.x, f.z - m.z)) : min, Infinity)
  if (nearest <= (offer ? 2 : 3.5)) return
  if (go.climb && tick % 4 === 0) {
    p.keys.add('jump')
    row.jumps++
  }
  const stop = go.source === 2 && (d < 1.24 || offer && d < 1.7)
  if (stop || mag < .2 && d < 2.5) {
    dx = go.x - m.x
    dz = go.z - m.z
    mag = Math.max(.01, d)
  }
  if (stop) p.move = [0, 0]
  else if (mag > .01) p.move = [dx / mag, dz / mag]
  if (stop || nearest > 9 && d > 3) {
    p.yaw = Math.atan2(-dx, -dz)
    p.pitch = -.03
    for (const key of ['fire', 'aim', 'gaff', 'sprint']) p.keys.delete(key)
    if (!stop) p.keys.add('sprint')
    else if (offer) p.keys.add('use')
  }
}

function wave(round, seed, gun, follow) {
  const r = start(seed, { weapon: gun }), { s, world, me, input } = r
  world.open = 511
  r.ask(3, round)
  const bot = createKeeper({ skill: .9, buys: false, seed })
  equip(s.arms[0], gun)
  equip(s.arms[1], partner[gun])
  me.ink.set([2, 3, 5, 6])
  me.hp = me.hp_max = 160

  const row = {
    round, seed, gun, second: partner[gun], follow, aim: values.regular ? 'regular' : 'precision',
    pin: 0, pinnedAt: 0, affordable: false, refill: '', refilledAt: 0, tracked: 0,
    blocked: 0, zero: 0, jumps: 0, swaps: 0, shots: 0, hits: 0, heads: 0, cuts: 0
  }
  const escape = values.escape && createEscape()
  if (escape) Object.assign(row, { breaks: 0, hooks: 0, leaps: 0, slides: 0 })
  const findHose = values.hose && createHosePilot()
  if (findHose) Object.assign(row, {
    bossAt: 0, firstCut: 0, bossDown: 0, hoseHits: 0, coveredHits: 0, exposedHits: 0, exposedHeads: 0
  })
  let t = 0, quiet = 0, longest = 0, blocked = 0, worst = 0
  const stock = () => ammo(s.arms[0]) + ammo(s.arms[1])
  for (; t < 240 * 60 && world.phase && !world.over; t++) {
    const plan = bot.think(s, 1 / 60)
    // The keeper keeps its last decision for four ticks. Don't edit that cache.
    const p = { ...plan, keys: new Set(plan.keys) }
    if (!values.regular) aim(r, p, t)
    route(r, p, row, t)
    blocked = s.supply.tracking && s.supply.distance <= 0 ? blocked + 1 : 0
    worst = Math.max(worst, blocked)
    const slot = me.slot
    if (!ammo(s.arms[slot]) && stock()) {
      p.keys.delete('fire')
      p.keys.delete('reload')
      if (me.act !== 3) p.keys.delete('gaff')
      if (t % 6 === 0) p.keys.add('swap')
    }
    if (escape) escape(r, p, row, t)
    if (findHose) findHose(r, p, t)
    const boss = world.boss - 1
    let exposed = findHose && s.foes[boss]?.act === 14
    input.yaw = turnTo(input.yaw, p.yaw, .08)
    input.pitch += Math.max(-.05, Math.min(.05, p.pitch - input.pitch))
    const [x, z] = p.move, c = Math.cos(input.yaw), sn = Math.sin(input.yaw)
    for (const e of r.tick([...p.keys], [x*c - z*sn, -x*sn - z*c])) {
      if (e.tag === 1 || e.tag === 30 || e.tag === 33 || e.tag === 50 || e.tag === 43) quiet = 0
      if (e.tag === 1 && !e.a) row.shots++
      if (e.tag === 30 && e.a === 1) {
        row.hits++
        if (e.kind === 1) row.heads++
      }
      if (e.tag === 43) {
        row.cuts++
        if (findHose) {
          exposed = true
          if (!row.firstCut) row.firstCut = seconds(t)
        }
      }
      if (findHose && e.tag === 83 && e.kind === 14) row.bossAt = seconds(t)
      if (findHose && e.tag === 31 && e.who === boss) row.bossDown = seconds(t)
      // Count contacts (including individual pellets) separately from shots.
      if (findHose && e.tag === 30 && e.who === boss) {
        if (e.kind === 4) row.hoseHits++
        else if (exposed) {
          row.exposedHits++
          if (e.kind === 1) row.exposedHeads++
        } else row.coveredHits++
      }
      if (escape) {
        if (e.tag === 5) row.hooks++
        if (e.tag === 54 && !e.kind) row.leaps++
        if (e.tag === 56) row.slides++
      }
      if (e.tag === 86 && e.kind === 20) {
        assert.equal(e.value, row.pin, 'bought from the wrong rack')
        row.refill = 'rack'
        row.refilledAt = seconds(t)
      }
      if (e.tag === 86 && e.kind === 60 && e.value === 1 && row.pin && !row.refill) {
        row.refill = 'pickup'
        row.refilledAt = seconds(t)
      }
    }
    if (slot !== me.slot) row.swaps++
    longest = Math.max(longest, ++quiet)
    // Stop at depletion once any lingering incendiary rounds have resolved.
    if (!stock() && !s.foes.some(f => f.on && f.state !== 8 && f.burn > 0)) break
  }
  if (findHose) row.bossHp = Math.round(s.foes[world.boss - 1]?.hp ?? 0)
  const result = world.over ? 'dead' : !world.remaining ? 'clear' : !stock() ? 'dry' : 'timeout'
  return { ...row, result, seconds: seconds(t), quiet: seconds(longest), worstBlock: seconds(worst), left: stock(),
    salvage: me.salvage, kills: me.kills, remaining: world.remaining }
}

const rounds = values.round ? [Number(values.round)] : [39, 49, 60]
const seeds = values.seed ? [Number(values.seed)] : [1, 2]
const ids = values.gun ? [Number(values.gun)] : modern
assert.ok(rounds.every(n => Number.isInteger(n) && n > 0 && n <= 60), 'Choose a round from 1 to 60')
assert.ok(seeds.every(n => Number.isInteger(n) && n > 0 && n <= 0xffffffff), 'Choose a positive 32-bit seed')
assert.ok(ids.every(id => modern.includes(id) && partner[id]), 'Choose one of the paired guns (21–26)')
if (values.trace) console.error('round seed gun follow seconds x z guideX guideZ markX markZ distance climb')
const rows = []
for (const round of rounds) for (const seed of seeds) for (const id of ids) {
  for (const follow of [false, true]) {
    const row = wave(round, seed, id, follow)
    rows.push(row)
    if (values.json) console.log(JSON.stringify(row))
  }
}
if (!values.json) {
  const report = []
  for (const round of rounds) for (const follow of [false, true]) {
    const group = rows.filter(r => r.round === round && r.follow === follow)
    const count = result => group.filter(r => r.result === result).length
    const sum = key => group.reduce((n, row) => n + row[key], 0)
    report.push({ round, follow, starts: group.length, clear: count('clear'), dry: count('dry'),
      dead: count('dead'), timeout: count('timeout'), racks: group.filter(r => r.refill === 'rack').length,
      ...(values.hose && { cuts: sum('cuts'), 'Diver kills': group.filter(r => r.bossDown).length }),
      jumps: sum('jumps'), 'no route (s)': seconds(sum('blocked')), 'mean time (s)': round2(sum('seconds') / group.length) })
  }
  console.log('Both guns refitted and fully modified, all doors open. Aim:', rows[0].aim)
  if (values.escape) console.log('Escape movement enabled. --json includes sprints from danger, hooks, leaps and slides.')
  if (values.hose) console.log('Hose search enabled. --json includes contacts with hose, armour and exposed suit.')
  console.table(report)
}
