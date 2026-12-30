import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from '../schema.js'
import { arsenal, createArms, ease, identity, pinDrag, pinned, press, splashOn, touches, trace } from '../arsenal.js'
import { createBrass } from '../armfx.js'

const file = JSON.parse(readFileSync(new URL('../vigil.json', import.meta.url))), classes = Object.keys(arsenal), docs = Object.fromEntries(classes.map(c => [c, resolve(file, c)]))
const dice = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647, dt = 1 / 60
const make = (c, seed = 7) => createArms(docs[c], { rnd: dice(seed) }), me = { x: 0, z: 0, yaw: 0, room: .8 }
// Hold or work the trigger for some seconds with the gun already up.
const pull = (arms, seconds, input = { fire: true, up: true }) => { const out = []; for (let t = 0; t < seconds - 1e-9; t += dt) out.push(...arms.step(dt, typeof input === 'function' ? input(t) : input)); return out }
const rest = (arms, seconds) => pull(arms, seconds, {}), sum = (list, f) => list.reduce((n, x) => n + f(x), 0), told = (arms, type) => arms.state.events.filter(e => e.type === type)

test('every class has its own gun and strike, told in short plain words', () => {
  const names = classes.flatMap(c => [arsenal[c].gun.name, arsenal[c].strike.name]); assert.equal(new Set(names).size, 8)
  for (const c of classes) { const id = identity(docs[c]); assert.equal(id.gun, arsenal[c].gun); assert.equal(id.strike, arsenal[c].strike); assert.ok(id.skill); for (const part of [id.gun, id.strike]) for (const k of ['line', 'strength', 'weakness']) assert.ok(part[k].length > 8 && part[k].length < 75, `${c} ${k}`) }
})
test('a borrowed weapon fights its own way', () => {
  const odd = { ...docs.warden, kit: { ...docs.warden.kit, gun: 'longgun', weapon: 'fist' } }, id = identity(odd); assert.equal(id.gun, arsenal.vesper.gun); assert.equal(id.strike, arsenal.stoker.strike)
  for (const weapon of ['cleaver', 'glaive', 'maul', 'fist']) for (const gun of ['rotary', 'mortar', 'longgun']) { const a = createArms({ ...docs.warden, kit: { ...docs.warden.kit, weapon, gun } }); pull(a, 1); for (const n of ['slash', 'return', 'cleave', 'whirl']) { const b = a.blow(n); assert.ok(b.damage > 0 && b.reach > 0 && ['arc', 'line', 'ring'].includes(b.shape)); a.landed(b, 1) } }
})
test('the same pulls give the same rounds', () => { for (const c of classes) { const go = () => { const a = make(c); pull(a, 2); return JSON.stringify([a.state.heat, a.state.events]) }; assert.equal(go(), go()) } })
test('frame rate does not change how much a gun fires', () => {
  for (const c of classes) { const count = rate => { const a = make(c); let n = 0; for (let i = 0; i < 2.5 * rate; i++) n += a.step(1 / rate, { fire: true, up: true }).length; return n }, a = count(60), b = count(144); assert.ok(Math.abs(a - b) <= Math.max(1, a * .12), `${c}: ${a} at 60, ${b} at 144`) }
})
test('every gun locks when held, and works again once cool', () => {
  for (const c of classes) { const a = make(c); let t = 0; while (!a.state.locked && t < 14) { pull(a, .1); t += .1 } assert.ok(a.state.locked, c); assert.ok(t > 1.5, `${c} locked in ${t.toFixed(1)} s`); assert.equal(pull(a, .3).length, 0); assert.equal(a.wants(true), false); rest(a, 5); assert.equal(a.state.locked, false); assert.ok(pull(a, 2).length) }
})
test('Warden: the gun spins up, and rounds hold a foe in place', () => {
  const a = make('warden'), first = pull(a, .5).length, later = (rest(a, 0), pull(a, .5).length); assert.ok(later > first, `${first} then ${later}`); assert.ok(a.state.drag < 1)
  const spin = a.state.spin; rest(a, .5); assert.ok(a.state.spin > spin * .6, 'the barrels coast'); const f = {}; for (let i = 0; i < 4; i++) press(f, arsenal.warden.gun.pin); assert.ok(pinned(f)); assert.ok(pinDrag(f) < .6); const slab = {}; for (let i = 0; i < 4; i++) press(slab, arsenal.warden.gun.pin, 6); assert.ok(!pinned(slab), 'a brute shrugs it off'); for (let i = 0; i < 60; i++) ease(f, dt); assert.ok(pinned(f), 'no time to walk over and cut it'); for (let i = 0; i < 180; i++) ease(f, dt); assert.equal(f.pin, 0)
})
test('Warden: cuts that land grow wider and longer, a miss halves it and a heavy strike spends it', () => {
  const a = make('warden'), cold = a.blow('slash'); for (let i = 0; i < 4; i++) a.landed(a.blow('slash'), 1); const hot = a.blow('slash'); assert.ok(hot.reach > cold.reach && hot.damage > cold.damage)
  const beside = { x: 1.9, z: .5 }; assert.ok(!touches(cold, me, beside)); assert.ok(touches(hot, me, beside)); const f = { pin: 1 }; assert.ok(a.share(hot, 0, f) > a.share(hot, 0, {}))
  const heavy = a.blow('cleave'); a.landed(heavy, 2); assert.equal(a.state.run, 0); assert.ok(heavy.damage > make('warden').blow('cleave').damage); for (let i = 0; i < 4; i++) a.landed(a.blow('slash'), 1); a.landed(a.blow('slash'), 0); assert.equal(a.state.run, 2); a.landed(a.blow('slash'), 1); rest(a, 3); assert.equal(a.state.run, 0)
})
const land = (arms, foes, seconds = 3, where) => { const out = []; for (let t = 0; t < seconds; t += dt) out.push(...arms.fly(dt, foes, where)); return out }
const lob = (arms, foe, far = 8) => { const [shot] = pull(arms, .1); return arms.launch(shot, { x: 0, y: 1.3, z: -1 }, 0, far) }
test('Sexton: a shell sticks to a body and hurts its bearer most', () => {
  const a = make('sexton'), f = { x: 0, z: -9, body: .4, tall: 1.2 }, near = { x: 1.3, z: -9 }, away = { x: 9, z: -9 }; lob(a, f); const [b] = land(a, [f]); assert.equal(b.on, f); assert.ok(told(a, 'stuck').length); assert.ok(splashOn(b, f) > splashOn(b, near)); assert.ok(splashOn(b, near) > 0); assert.equal(splashOn(b, away), 0); assert.equal(a.state.shells.length, 0)
})
test('Sexton: a miss bounces, stays in the hall, and still goes off', () => {
  const a = make('sexton'); lob(a); const [b] = land(a, [], 4, { hall: [6, -24, 20], stones: [[0, -11]] }); assert.ok(told(a, 'shellhop').length); assert.ok(Math.abs(b.x) < 7 && b.z > -25); for (let i = 0; i < 20; i++) a.launch({ damage: 1, splash: 1 }, { x: 0, y: 1, z: 0 }, i, 9); assert.ok(a.state.shells.filter(s => !s.dead).length <= 8)
})
test('Sexton: point blank it only thumps, and a thrust into a live shell sets it off bigger', () => {
  const a = make('sexton'); lob(a); a.fly(dt, [{ x: 0, z: -1.3, body: .4 }]); assert.equal(told(a, 'thump').length, 1)
  const b = make('sexton'), s = lob(b); Object.assign(s, { x: 0, y: .3, z: -1.8, vx: 0, vz: 0, vy: 0 }); assert.equal(b.strikeShells(b.blow('slash'), me), 1); const [burst] = b.fly(dt, []); assert.ok(burst.struck); assert.ok(burst.damage > s.damage && burst.radius > s.splash)
})
test('Sexton: the glaive goes through a whole line and nothing beside it', () => { const b = make('sexton').blow('slash'); for (const z of [-1.4, -2, -2.4]) assert.ok(touches(b, me, { x: 0, z })); assert.ok(!touches(b, me, { x: 1.9, z: -1 })); assert.ok(!touches(b, me, { x: 0, z: 2 })) })
test('Vesper: tapping on the beat hits harder than mashing', () => {
  const tapping = gap => { const a = make('vesper'); let next = 0; return pull(a, 3, t => { const fire = t >= next; if (fire) next += gap; return { fire, up: true } }) }, beat = tapping(.4), mash = tapping(.1), slow = tapping(.8)
  const worth = list => sum(list, s => s.damage); assert.ok(beat.some(s => s.beat)); assert.ok(worth(beat) > worth(mash) * 1.3, `${worth(beat)} against ${worth(mash)}`); assert.ok(worth(beat) > worth(slow) * 1.3); assert.ok(!slow.some(s => s.beat))
})
test('Vesper: a full charge goes through everyone, best let go on the wink', () => {
  const charge = (held, after = 0) => { const a = make('vesper'); pull(a, .1); rest(a, 1); const all = pull(a, held); all.push(...pull(a, .05, { fire: false, up: true })); return { a, lance: all.find(s => s.lance) } }
  const { lance, a } = charge(.86); assert.equal(told(a, 'charged').length, 1); assert.ok(lance.pierce > 9); const row = [-4, -7, -10].map(z => ({ x: -.4, z })); assert.equal(trace(lance, me, row).length, 3); assert.equal(trace(pull(make('vesper'), .05)[0], me, row).length, 1)
  const late = charge(1.4).lance; assert.ok(late, 'held too long it goes by itself'); assert.ok(lance.damage > late.damage)
})
test('Vesper: a thrust that lands loads the gun, and a tap or a heavy thrust lets it go', () => {
  const a = make('vesper'); a.landed(a.blow('slash'), 1); assert.ok(a.state.loaded > 0); assert.ok(a.blow('cleave').lance); assert.equal(pull(a, .05)[0].lance, 1); assert.equal(a.state.loaded, 0); a.landed(a.blow('slash'), 0); assert.equal(a.state.loaded, 0); a.landed(a.blow('slash'), 1); assert.ok(a.volley().pierce > 9); assert.ok(!a.blow('cleave').lance)
})
test('Vesper: only your own aim earns a head shot', () => { const [shot] = pull(make('vesper'), .05), foe = [{ x: -.4, z: -8 }], on = Math.atan2(.4, 8); assert.ok(trace(shot, me, foe, { aim: on })[0].head); assert.ok(!trace(shot, me, foe, { aim: on + .1 })[0].head); assert.ok(!trace(shot, me, foe)[0].head) })
test('Stoker: hotter is harder, distance is weaker', () => {
  const a = make('stoker'), list = pull(a, 2); assert.ok(list.at(-1).damage > list[0].damage * 1.2); const at = z => trace({ ...list[0], stray: 0 }, me, [{ x: -.4, z }])[0].damage; assert.ok(at(-4) > at(-12) * 1.5)
})
test('Stoker: the fist lets the heat out, most of all in the red, least once locked', () => {
  const at = (heat, locked = false) => { const a = make('stoker'); Object.assign(a.state, { heat, locked }); return a.blow('slash') }, cold = at(0), warm = at(.6), red = at(.85), shut = at(1, true); assert.ok(cold.damage < warm.damage && warm.damage < red.damage && shut.damage < warm.damage); assert.ok(red.reach > cold.reach); assert.equal(red.shape, 'ring'); assert.equal(cold.shape, 'arc')
  const a = make('stoker'); a.state.heat = .9; a.landed(a.blow('slash'), 1); assert.equal(a.state.heat, 0); assert.ok(told(a, 'vented')[0].red)
})
test('only skilled use wins armour back', () => {
  const w = make('warden'), three = [{ pin: 1 }, { pin: 1 }, {}]; assert.equal(w.earned(w.blow('slash'), [{}, {}]), 0); assert.ok(w.earned(w.blow('slash'), three) > 0); for (let i = 0; i < 4; i++) w.landed(w.blow('slash'), 1); assert.ok(w.earned(w.blow('cleave'), [{}, {}]) > 0); assert.equal(w.earned(w.blow('cleave'), Array(4).fill({})), w.earned(w.blow('cleave'), Array(20).fill({})))
  const x = make('sexton'); assert.equal(x.earned(x.blow('slash'), three), 0); assert.ok(x.earned(x.blow('slash'), three, 1) > 0); const k = make('stoker'); assert.equal(k.earned(k.blow('slash'), three), 0); k.state.heat = .9; assert.ok(k.earned(k.blow('slash'), three) > 0)
  const v = make('vesper'); assert.ok(!pull(v, .05)[0].mend); assert.ok(v.volley().mend > 0); assert.equal(v.earned(v.blow('slash'), three), 0)
})
test('a blade that lands always cools the gun', () => { for (const c of classes) { const a = make(c); a.state.heat = .9; a.landed(a.blow('slash'), 1); assert.ok(a.state.heat < .72, c) } })

// A yard of bodies that shuffle in at one speed. It stands in for the real rules,
// which are not ours to wire here: does fighting as the class asks beat mashing?
function yard(c, act, seed) {
  const arms = make(c, seed), rnd = dice(seed * 31 + 5), foes = Array.from({ length: 40 }, (_, i) => ({ x: (rnd() - .5) * 5, z: -6 - i * .55 - rnd() * 2, hp: 24, body: .4, tall: 1.2 })); let t = 0, swing = 0, felled = 0, hurt = 0
  const harm = (f, n) => { if (f.out) return; f.hp -= n; if (f.hp <= 0) { f.out = true; felled++ } }
  for (; t < 40 && felled < 40; t += dt) {
    const live = foes.filter(f => !f.out), near = Math.min(...live.map(f => Math.hypot(f.x, f.z))), a = act(arms.state, near, t, rnd); if (swing <= 0 && a.slash) { swing = .5; const b = arms.blow(a.heavy ? 'cleave' : 'slash'); arms.strikeShells(b, me); const met = live.filter(f => touches(b, me, f)); met.forEach((f, n) => { harm(f, arms.share(b, n, f)); f.z -= .7 }); arms.landed(b, met.length) } swing -= dt
    const target = live.reduce((p, q) => Math.hypot(q.x, q.z) < Math.hypot(p.x, p.z) ? q : p), yaw = Math.atan2(-target.x, -target.z)
    for (const shot of arms.step(dt, { fire: !!a.fire, up: swing <= 0 })) { if (shot.shell) arms.launch(shot, { x: 0, y: 1.3, z: -1 }, yaw, near - 1.1); else for (const { foe, damage } of trace(shot, { ...me, yaw }, live)) { harm(foe, damage); if (shot.pin) press(foe, shot.pin) } }
    for (const b of arms.fly(dt, live)) for (const f of live) harm(f, splashOn(b, f))
    for (const f of live) { const d = Math.hypot(f.x, f.z), v = 1.5 * pinDrag(f) * dt; ease(f, dt); if (d > 1.2) { f.x -= f.x / d * v; f.z -= f.z / d * v } else hurt += dt }
  }
  return { t, felled, hurt }
}
const mash = (m, near) => near < 2.6 ? { slash: true } : { fire: true }
const taught = {
  warden: (m, near) => near < 2.6 ? { slash: true, heavy: m.run >= 4 } : { fire: true },
  sexton: (m, near) => m.shells.some(s => s.on && Math.hypot(s.x, s.z) < 2.6) || near < 2.2 ? { slash: true } : { fire: true },
  vesper: (m, near) => near < 2.4 ? { slash: true } : m.loaded > 0 ? { fire: !m.down } : { fire: !(m.charge >= 1 && m.crest > 0) },
  stoker: (m, near) => m.heat > .8 ? { slash: near < 4.4 } : near < 1.7 ? { slash: true } : { fire: true }
}
test('no class is left behind, and each one fought its own way clears the yard', () => {
  const time = Object.fromEntries(classes.map(c => { const all = [1, 2, 3, 4, 5, 6].map(seed => yard(c, taught[c], seed)); return [c, sum(all, r => r.t) / 6] })), best = Math.min(...Object.values(time)), worst = Math.max(...Object.values(time)); assert.ok(worst < 40, JSON.stringify(time)); assert.ok(worst / best < 2, JSON.stringify(time))
})
test('gun and blade together beat either alone, for every class', () => {
  const go = (c, act) => sum([1, 2, 3, 4, 5, 6], seed => { const r = yard(c, act, seed); return r.t + r.hurt * 2 + (40 - r.felled) }); for (const c of classes) { const both = go(c, taught[c]), gun = go(c, () => ({ fire: true })), blade = go(c, () => ({ slash: true })); assert.ok(both < gun && both < blade, `${c}: both ${both.toFixed(0)}, gun ${gun.toFixed(0)}, blade ${blade.toFixed(0)}`) }
})

test('a shell whose host dies drops at its feet, and does not fly on', () => {
  const a = make('sexton'), foe = { x: 0, z: -5, body: .4, tall: 1.2, out: false }, [shot] = pull(a, .05); a.launch(shot, { x: 0, y: 1.3, z: 0 }, 0, 5); let s = a.state.shells.at(-1), i = 0; while (!s.on && !s.dead && i++ < 120) a.fly(dt, [foe]); assert.equal(s.on, foe, 'never stuck'); const at = s.z; foe.out = true
  while (!s.dead) { a.fly(dt, []); assert.ok(Math.abs(s.z - at) < .6, `flew on to ${s.z}`) } assert.ok(!s.on)
})
test('a shot tells where it went, for the tracer to follow', () => { const a = make('vesper'), [shot] = pull(a, .05); shot.told.to = { x: 1, y: 1, z: -4 }; assert.equal(told(a, 'shot').at(-1).to.x, 1) })

// The Blood half of the effects: cases that fall, bounce, lie down and go away.
const code = new WebAssembly.Module(readFileSync(new URL('../../afterglow/studio/studio.wasm', import.meta.url))), brass = () => createBrass(code, [[0, -3]], .0425, .0166)
test('a spent case bounces, lies flat on the floor and later goes', () => {
  const b = brass(), at = i => b.matrix.subarray(i * 16, i * 16 + 16); let loud = 0, low = 9; for (let i = 0; i < 12; i++) b.eject({ x: 0, y: 1.3, z: 0 }, 2, 2, .3)
  for (let i = 0; i < 60 * 5; i++) { b.step(dt); loud = Math.max(loud, b.clink); for (let k = 0; k < 12; k++) low = Math.min(low, at(k)[13]) } assert.ok(loud > 2); assert.ok(low > 0, `sank to ${low}`); assert.equal(b.moving, 0, 'still rattling')
  for (let k = 0; k < 12; k++) { const m = at(k); assert.ok(Math.abs(m[13] - .0166) < .004, `rests at ${m[13]}`); assert.ok(Math.abs(m[5]) < .01, 'left standing') } for (let i = 0; i < 60 * 6; i++) b.step(dt); assert.ok(at(0).slice(0, 12).every(v => v === 0)); assert.equal(b.moving, 0)
})
test('the pools are full at most, never broken, and empty again', () => {
  const b = brass(); for (let i = 0; i < 300; i++) { b.puff(9, { x: 0, y: 1, z: 0 }, 0, 2, 0, 1, .5, .1, i % 2 ? 9.8 : -.9, i % 2 ? 0 : .7); b.eject({ x: 0, y: 1, z: 0 }, 1, 2, 1); b.step([dt, .1, 0, .004][i % 4]) } assert.ok(b.live <= 480); assert.ok(b.gpu.subarray(0, b.live * 8).every(Number.isFinite)); assert.ok(b.matrix.every(Number.isFinite)); for (let i = 0; i < 90; i++) b.step(dt); assert.equal(b.live, 0)
  const t = performance.now(); for (let i = 0; i < 600; i++) { b.puff(9, { x: 0, y: 1, z: 0 }, 0, 2, 0, 1, .9, .1, -.9, .7); if (i % 3 === 0) b.eject({ x: 0, y: 1, z: 0 }, 1, 2, 1); b.step(dt) } assert.ok((performance.now() - t) / 600 < .5, 'too slow for one frame')
})
