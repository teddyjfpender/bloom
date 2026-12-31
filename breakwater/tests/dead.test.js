import test from 'node:test'
import assert from 'node:assert/strict'
import { createKeeper, turnTo } from '../tools/keeper.js'
import { start } from './rig.js'
const dice = seed => { let n = seed; return () => ((n = Math.imul(n ^ n >>> 15, 0x2c1b3c6d) + 0x6d2b79f5 | 0) >>> 0) / 4294967296 }
// The patrol replenishes health and calls look() on every tick.
function fight(round, secs, look, { seed = round, fire = true, walk = true } = {}) {
  // Keep the unarmed patrol on its original route past the Lantern. A
  // long patrol can clear the starting wave without firing.
  const r = start(seed), bot = createKeeper({ skill: .7, dice: dice(seed * 31 + 7), buys: false, classic: !fire }); r.world.open = 511; r.ask(3, round); const all = []
  for (let i = 0; i < 60 * secs; i++) {
    r.me.hp = 100; const p = bot.think(r.s, 1 / 60), I = r.input; I.yaw = turnTo(I.yaw, p.yaw, .08); I.pitch += Math.max(-.05, Math.min(.05, p.pitch - I.pitch)); r.s.arms[0].reserve = 48; if (!fire) p.keys.delete('fire'); const [x, z] = walk ? p.move : [0, 0], c = Math.cos(I.yaw), n = Math.sin(I.yaw)
    const ev = r.tick([...p.keys], [x * c - z * n, -x * n - z * c]); all.push(...ev); if (look?.(r, ev, i)) break
  }
  return { r, all }
}
test('each kind comes when it should, and does the thing it is for', () => {
  const met = new Set(), acts = new Set(), tags = new Set()
  // Check the round at spawn. The patrol can reach round six in the
  // 170-second round-five run, which is when Platers first become legal.
  // Add a non-firing round-nine patrol. On the armed route a Netter
  // can be interrupted before throwing, even if it reaches the keeper.
  for (const [round, secs] of [[3, 60], [4, 45], [5, 170], [6, 60], [7, 60], [13, 60], [8, 60], [9, 60], [10, 75]]) fight(round, secs, (r, ev) => { for (const e of ev) { tags.add(e.tag); if (e.tag === 40) { const k = r.s.foes[e.who].kind; met.add(k); assert.ok(k === 0 || r.world.round >= [0, 3, 4, 6, 7, 8, 5, 10][k], `kind ${k} in round ${r.world.round}`) } if (e.tag === 33) acts.add(r.s.foes[e.who].kind + ':' + e.kind) } }, { fire: ![5, 6, 8, 9].includes(round) })
  assert.deepEqual([...met].sort(), [0, 1, 2, 3, 4, 5, 6, 7]); for (const a of ['0:1', '0:2', '1:4', '2:5', '3:6', '4:7']) assert.ok(acts.has(a), `nobody did ${a}: ${[...acts]}`); for (const t of [34, 35, 37, 39, 44]) assert.ok(tags.has(t), `no event ${t}`)
})
test('no blow lands without a warning of at least half a second, and never two on one tick', () => {
  const warned = new Map(); let bare = 0, both = 0, blows = 0
  fight(9, 60, (r, ev, i) => { for (const e of ev) if (e.tag === 33) warned.set(e.who, i); const hurt = ev.filter(e => e.tag === 50 && e.kind === 0); blows += hurt.length; if (hurt.length > 1) both++; if (hurt.length && ![...warned.values()].some(t => i - t >= 30 && i - t < 140)) bare++ }, { fire: false, walk: false })
  assert.ok(blows > 5); assert.equal(bare, 0); assert.equal(both, 0)
})
test('a net or a pair of hands lets go again in under two seconds', () => {
  let held = 0, most = 0, times = 0
  for (const seed of [7, 17, 27]) { held = 0; fight(7, 60, r => { if (r.me.held_by) { if (!held) times++; held++; most = Math.max(most, held) } else held = 0 }, { seed, fire: false, walk: false }) }
  assert.ok(times > 0, 'somebody takes hold'); assert.ok(most <= 125, `${most} ticks`)
})
test('running rounds in a circle is learned', () => {
  const r = start(4); r.world.open = 0; r.ask(3, 6); let told = 0, stood = 0; r.me.x = 6; r.me.z = 8
  for (let i = 0; i < 60 * 60; i++) { r.me.hp = 100; const a = i / 60 * .62, x = 1.5 + 6.5 * Math.cos(a), z = 8.6 + 4 * Math.sin(a); r.me.x = x; r.me.z = z; for (const e of r.tick()) if (e.tag === 45) told++; stood = Math.max(stood, r.foes().filter(f => f.role === 2).length) }
  assert.ok(told >= 1, 'they learn it'); assert.ok(stood >= 1 && stood <= 4, `${stood} go to stand in the way`)
})
test('the Diver warns, commits and lands blows in the middle of a full round-ten crowd', () => {
  const r = start(10)
  r.world.open = 511
  Object.assign(r.me, { x: 6, z: 6 })
  r.ask(3, 10)
  let peak = 0, hands = 0, sent = 0, released = 0, damage = 0
  let warning = null
  const moves = new Set()
  for (let t = 0; t < 60 * 60; t++) {
    r.me.hp = 100
    const events = r.tick()
    const i = r.world.boss - 1
    if (i < 0) continue
    const b = r.s.foes[i]
    peak = Math.max(peak, r.world.alive)
    for (const e of events) {
      if (e.tag === 33 && e.who !== i) hands++
      if (e.tag === 33 && e.who === i) {
        assert.ok(!warning && e.kind >= 10 && e.kind <= 12)
        warning = { act: e.kind, release: t + Math.round(60 * e.value) }
        moves.add(e.kind)
        sent++
      }
      // The escort consists of Hands and one Crier. Only her three
      // moves inflict these amounts in the first phase.
      if (e.tag === 50 && [28, 30, 45].includes(e.value)) {
        assert.ok(warning && Math.abs(t - warning.release) <= 1)
        damage++
      }
    }
    if (warning && b.state === 3) {
      assert.equal(b.act, warning.act)
      assert.ok(Math.abs(t - warning.release) <= 1)
      warning = null
      released++
    }
  }
  assert.ok(peak >= 24 && hands > 10)
  assert.ok(sent >= 3 && released >= 3 && moves.size >= 2 && damage > 0)
})

test('a revolver can cut the hose, hurt the exposed Diver and see her return on a fresh line', () => {
  const r = start(10)
  r.world.open = 511
  Object.assign(r.me, { x: 6, z: 6 })
  r.ask(3, 10)
  // Watch owns a copy of its deck after boot. Clear escorts only
  // after landing so the real entrance and boss schedule still run.
  function tick(keys) {
    r.me.hp = 100
    const events = r.tick(keys)
    for (const f of r.foes()) if (f.state && f.kind !== 7) { f.on = 0; f.state = 8 }
    return events
  }
  let b
  for (let t = 0; !b && t < 60 * 30; t++) {
    tick()
    const f = r.s.foes[r.world.boss - 1]
    if (f?.state) b = f
  }
  assert.ok(b && b.hp === b.hp_max)
  const line = r.s.cables[1]
  const shoot = t => {
    r.s.arms[0].mag = 6
    return tick(t % 24 === 0 ? ['aim', 'fire'] : ['aim'])
  }
  let suit = 0
  for (let t = 0; t < 60 * 12 && !suit; t++) {
    const [x,y,z] = r.head(b)
    r.face(x,z,y)
    for (const e of shoot(t)) if (e.tag === 30 && e.who === r.world.boss - 1 && e.kind !== 4) suit = e.value
  }
  assert.ok(suit > 0 && suit < 10, 'an uncut suit must stop almost all of a shot')
  let cut = false
  for (let t = 0; t < 60 * 60 && !cut; t++) {
    // Follow a point on the deck away from the suit and shoot it.
    let node = -1, gap = 99
    for (let n = 3; n < 28; n++) {
      const d = Math.hypot(line.node[n*3]-b.x, line.node[n*3+2]-b.z)
      if (d < gap && d > 1.8) { gap = d; node = n*3 }
    }
    if (node < 0) { tick(); continue }
    const x = line.node[node], z = line.node[node+2]
    r.me.x += (x + 1.5 - r.me.x) * .2
    r.me.z += (z + .4 - r.me.z) * .2
    r.face(x,z,line.node[node+1])
    cut = shoot(t).some(e => e.tag === 43)
  }
  assert.ok(cut && line.state === 1 && b.act === 14 && b.state === 2)
  assert.ok(b.hp > b.hp_max * .8)
  const before = b.hp
  r.me.x = b.x + Math.sin(b.yaw) * 4
  r.me.z = b.z + Math.cos(b.yaw) * 4
  let elapsed = 0
  for (; elapsed < 60 * 5; elapsed++) {
    assert.equal(b.act, 14)
    const [x,y,z] = r.head(b)
    r.face(x,z,y)
    shoot(elapsed)
  }
  assert.ok(b.hp < before - 300, 'shots through the open helmet must count')
  for (; elapsed < 60 * 11 && line.state; elapsed++) tick()
  assert.ok(elapsed >= 60 * 7 - 1 && elapsed < 60 * 11)
  assert.ok(r.world.boss > 0 && r.world.boss_phase >= 2)
  assert.equal(line.state, 0)
  assert.equal(line.tension, 1)
})
test('a Plater stops rounds in front and not behind', () => {
  let front = 0, back = 0, nf = 0, nb = 0
  for (const seed of [6, 16, 26, 36]) fight(6, 60, (r, ev) => { for (const e of ev) if (e.tag === 30 && e.kind === 0 && e.a === 1 && r.s.foes[e.who].kind === 3) { if (e.b) { front += e.value; nf++ } else { back += e.value; nb++ } } }, { seed })
  if (nf && nb) assert.ok(front / nf < back / nb * .5, `${front / nf} against ${back / nb}`); assert.ok(nf + nb > 0, 'somebody shot one')
})
test('the same fight twice is the same fight', () => { const a = fight(8, 30).r.hash(), b = fight(8, 30).r.hash(); assert.equal(a, b) })
