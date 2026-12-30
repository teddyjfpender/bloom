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
  assert.deepEqual([...met].sort(), [0, 1, 2, 3, 4, 5, 6, 7]); for (const a of ['0:1', '0:2', '1:4', '2:5', '3:6', '4:7']) assert.ok(acts.has(a), `nobody did ${a}: ${[...acts]}`); assert.ok(['7:10', '7:11', '7:12'].some(a => acts.has(a)), 'the Diver strikes'); for (const t of [34, 35, 37, 39, 44]) assert.ok(tags.has(t), `no event ${t}`)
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
test('the Diver: bullets do nothing, her hose can be cut, then she can be hurt, and she can be stopped', () => {
  const r = start(10); r.world.open = 511; r.me.x = 6; r.me.z = 6; r.ask(3, 10); r.deck.tally[9].alive = 1; let boss = null
  for (let i = 0; i < 60 * 30 && !boss; i++) { r.me.hp = 100; r.tick(); if (r.world.boss && r.s.foes[r.world.boss - 1].state !== 0) boss = r.s.foes[r.world.boss - 1] } assert.ok(boss, 'she comes'); const full = boss.hp; assert.equal(full, boss.hp_max)
  const cut = () => { let i = 0; for (; i < 60 * 60; i++) { r.me.hp = 100; const b = r.world.boss && r.s.foes[r.world.boss - 1]; if (!b) return 'over'; if (b.act === 14 && b.state === 2) return 'cut'; const c = r.s.cables[1]; let k = 0, d = 99; for (let n = 3; n < 28; n++) { const e = Math.hypot(c.node[n * 3] - b.x, c.node[n * 3 + 2] - b.z); if (e < d && e > 1.8) { d = e; k = n } } const X = c.node[k * 3], Z = c.node[k * 3 + 2]; r.me.x += (X + 1.5 - r.me.x) * .2; r.me.z += (Z + .4 - r.me.z) * .2; r.face(X, Z, c.node[k * 3 + 1]); r.s.arms[0].mag = 6; r.tick(i % 24 < 4 ? ['aim', 'fire'] : ['aim']) } return 'no' }
  assert.equal(cut(), 'cut', 'the hose can be cut with the first gun'); const b = r.s.foes[r.world.boss - 1]; assert.ok(b.hp > full * .8, `she lost ${full - b.hp} before that`)
  const was = b.hp; r.me.x = b.x + Math.sin(b.yaw) * 4; r.me.z = b.z + Math.cos(b.yaw) * 4; for (let i = 0; i < 60 * 5; i++) { r.me.hp = 100; r.s.arms[0].mag = 6; r.face(b.x, b.z, b.y + 1.5); r.tick(i % 20 < 4 ? ['aim', 'fire'] : ['aim']) } assert.ok(b.hp < was - 300, `only ${was - b.hp}`)
  for (let i = 0; i < 60 * 6; i++) { r.me.hp = 100; r.tick() } assert.ok(r.world.boss > 0 && r.world.boss_phase >= 2, 'she goes under and comes up again'); assert.equal(r.s.cables[1].state, 0, 'with a new hose')
})
test('a Plater stops rounds in front and not behind', () => {
  let front = 0, back = 0, nf = 0, nb = 0
  for (const seed of [6, 16, 26, 36]) fight(6, 60, (r, ev) => { for (const e of ev) if (e.tag === 30 && e.kind === 0 && e.a === 1 && r.s.foes[e.who].kind === 3) { if (e.b) { front += e.value; nf++ } else { back += e.value; nb++ } } }, { seed })
  if (nf && nb) assert.ok(front / nf < back / nb * .5, `${front / nf} against ${back / nb}`); assert.ok(nf + nb > 0, 'somebody shot one')
})
test('the same fight twice is the same fight', () => { const a = fight(8, 30).r.hash(), b = fight(8, 30).r.hash(); assert.equal(a, b) })
