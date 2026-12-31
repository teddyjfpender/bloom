import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { load, rooms } from '../abi.js'
import test from 'node:test'
import { capacity, guns, modern, EXTENDED, RAPID, PENETRATOR, BRAKE } from '../data/guns.js'
import { mastery, refitEffects } from '../data/shop.js'
import { yard } from './yard.js'

// Actual 60 Hz Watch input, recoil, cover, health and projectile tests.
// Tall health pools isolate interrupts and impulse from ordinary deaths.
function setup(id, mods = 0, x = 3, refit = 1) {
  const r = yard(id, { x, z: 14, refit })
  r.world.round = 12
  r.a = r.s.arms[0]
  r.a.mods = mods
  r.a.mag = capacity(r.a)
  r.target = (x = 3, z = 10, hp = 5000) => r.foe(x, z, { hp, hp_max: hp })
  r.trigger = (f, keys = [], stick = [0, 0], head = false) => {
    const [x, y, z] = head ? r.head(f) : [f.x, f.y + 1.14, f.z]
    r.face(x, z, y)
    r.input.pitch -= r.me.kick_y
    r.input.yaw -= r.me.kick_x
    return r.tick([...keys, 'fire'], stick)
  }
  return r
}

function award(r, events, expected) {
  const notes = events.filter(e => e.tag === 101)
  assert.equal(notes.length, expected ? 1 : 0, guns[r.a.id].name)
  if (!expected) return
  const [note] = notes
  assert.equal(note.kind, r.a.id)
  assert.equal(note.value, expected)
  assert.ok(events.some(e => e.tag === 30 && e.who === note.who &&
    e.x === note.x && e.y === note.y && e.z === note.z), 'cue must coincide with an impact')
}
const aim = ['aim']

test('a refit award requires an actual effect, never a miss or a stock gun', () => {
  for (const id of modern) {
    assert.ok(mastery[id] && refitEffects[id])
    const miss = setup(id)
    miss.run(18, aim)
    award(miss, miss.run(22, ['aim','fire']), 0)
    const r = setup(id, 0, 3, 0)
    const f = r.target()
    r.target(3, 9)
    r.run(18, aim)
    const shots = r.trigger(f, aim, undefined, true)
    assert.ok(shots.some(e => e.tag === 30))
    award(r, shots, 0)
  }
})

test('Double Take transfers only one reserve round on a through-shot and steadies the pistol', () => {
  for (const mods of [PENETRATOR, PENETRATOR | RAPID | EXTENDED]) {
    const results = []
    for (const [head, reserve] of [[false,1], [true,1], [true,0]]) {
      const r = setup(21, mods)
      r.run(12, aim)
      r.a.reserve = reserve
      const f = r.target()
      r.target(3, 8.8)
      const events = r.trigger(f, aim, undefined, head)
      assert.equal(events.filter(e => e.tag === 30 && e.kind === +head).length, 2)
      const fed = head && reserve
      award(r, events, +fed)
      assert.equal(r.a.mag, capacity(r.a) - 1 + Number(fed))
      assert.equal(r.a.reserve + r.a.mag, capacity(r.a) + reserve - 1)
      r.run(3, ['aim', 'fire'])
      results.push([r.me.act_len, r.me.kick_y])
      // A held trigger never gets a free second shot.
      const held = r.run(20, ['aim', 'fire'])
      assert.equal(held.filter(e => e.tag === 1).length, 0)
      r.tick(aim)
      assert.ok(r.trigger(f, aim).some(e => e.tag === 1))
    }
    for (const [cycle, kick] of [results[0], results[2]]) {
      assert.ok(results[1][0] < cycle * .8)
      assert.ok(results[1][1] < kick * .6)
    }
  }
})

test('Hush interrupts at most two nearby neighbours on the sixth shot while moving', () => {
  for (const mods of [0, RAPID | EXTENDED]) for (const moving of [false, true]) {
    const r = setup(22, mods, 0)
    const stick = moving ? [1, 0] : [0, 0]
    r.run(12, aim, stick)
    const target = r.target(0), near = [r.target(0, 9), r.target(1)], far = r.target(-1.4)
    let shots = 0
    for (let t = 0; t < 25 && shots < 6; t++) {
      const events = r.trigger(target, aim, stick)
      if (events.some(e => e.tag === 1)) shots++
      award(r, events, moving && shots === 6 ? 2 : 0)
    }
    assert.equal(shots, 6)
    assert.equal(target.state, 4)
    for (const n of near) assert.equal(n.state, moving ? 4 : 1)
    assert.equal(far.state, 1)
    assert.ok(near.every(f => f.hp === f.hp_max))
  }
})

test('Hush requires actual movement and skips pierced or protected neighbours', () => {
  for (const mode of ['start', 'plate', 'pierced']) {
    const r = setup(22, mode === 'pierced' ? PENETRATOR : 0), stick = [1, 0]
    r.run(12, aim, mode === 'start' ? undefined : stick)
    r.a.mag -= 5
    const f = r.target(r.me.x), n = r.target(r.me.x, 9)
    if (mode === 'plate') Object.assign(n, { kind: 3, plate: 1 })
    const events = r.trigger(f, aim, stick)
    assert.equal(events.filter(e => e.tag === 30).length, mode === 'pierced' ? 2 : 1)
    assert.equal(n.state === 4, mode === 'pierced')
    award(r, events, 0)
  }
})

test('the moving Hush interrupt cannot reach through a closed door', () => {
  for (const open of [false, true]) {
    const r = setup(22, 0, 0)
    if (open) r.world.open |= 1 << 8
    const stick = [-1, 0]
    r.input.yaw = Math.PI
    r.run(12, aim, stick)
    r.a.mag -= 5
    const f = r.target(0, 16.38), other = r.target(0, 17.52)
    const events = r.trigger(f, aim, stick)
    award(r, events, +open)
    assert.equal(other.state, open ? 4 : 1)
  }
})

test('Zenith spends the next two real cartridges, stacks with penetration and never chains itself', () => {
  for (const mods of [0, EXTENDED | RAPID | PENETRATOR]) {
    const r = setup(23, mods), n = mods & PENETRATOR ? 2 : 1
    r.run(12, aim)
    const f = r.target()
    r.target(3, 8.9)
    r.target(3, 7.8)
    r.target(3, 6.7)
    const first = r.trigger(f, aim, undefined, true)
    award(r, first, 2)
    const counts = [first.find(e => e.tag === 1).value]
    for (let t = 0; t < 24 && counts.length < 4; t++) {
      const events = r.trigger(f, aim)
      award(r, events, 0)
      const shot = events.find(e => e.tag === 1)
      if (shot) counts.push(shot.value)
    }
    assert.deepEqual(counts, [n, n+1, n+1, n])
    assert.equal(r.a.mag, capacity(r.a)-4)
    assert.equal(r.a.state, 0)
  }
})

test('Zenith rewards the first body and never refreshes itself on a rested follow-up', () => {
  const r = setup(23, PENETRATOR)
  r.run(16, aim)
  const f = r.target(), rear = r.target(3, 8.9)
  rear.y -= .55
  const pass = r.trigger(f, aim)
  assert.deepEqual(pass.filter(e => e.tag === 30).map(e => e.kind), [0, 1])
  award(r, pass, 0)
  r.run(16, aim)
  award(r, r.trigger(f, aim, undefined, true), 2)
  r.run(16, aim)
  const follow = r.trigger(f, aim, undefined, true)
  assert.ok(follow.some(e => e.tag === 30 && e.kind === 1))
  award(r, follow, 0)
  assert.equal(r.a.state, 1)
})

test('Zenith has a brief uninterrupted window, counts misses and respects the end of a magazine', () => {
  for (const action of ['reload', 'swap', 'jump', 'lower', 'expire', 'miss']) {
    const r = setup(23)
    r.run(12, aim)
    const first = r.trigger(r.target(), aim, undefined, true)
    award(r, first, 2)
    if (action === 'swap') Object.assign(r.s.arms[1], { id: 21, mag: 6 })
    if (action === 'miss') {
      r.face(8, 14, 1.5)
      r.run(12, ['aim', 'fire'])
    } else if (action === 'expire') r.run(22, aim)
    else r.run(8, action === 'lower' ? [] : ['aim', action])
    assert.equal(r.a.state, 0, action)
    assert.equal(r.a.a, 0, action)
  }
  for (const mag of [1, 2, 3]) {
    const r = setup(23)
    r.a.mag = mag
    r.run(12, aim)
    award(r, r.trigger(r.target(), aim, undefined, true), mag-1)
    assert.equal(r.a.state, mag-1)
  }
})

test('Sightline cuts recoil only on an aimed hit through at least two bodies', () => {
  let normal
  for (const [count, keys] of [[1,aim], [3,aim], [3,[]]]) {
    const r = setup(24, PENETRATOR)
    r.run(18, keys)
    const f = r.target()
    for (let j = 1; j < count; j++) r.target(3,10-j)
    const shots = r.trigger(f,keys)
    const steady = count > 1 && keys.length
    award(r, shots, steady ? count : 0)
    r.run(3, keys)
    if (count === 1) normal = r.me.kick_y
    else if (steady) assert.ok(r.me.kick_y < normal * .4)
    else assert.ok(r.me.kick_y >= normal)
  }
})

// Use the real state transfer into Hands. Reduced recoil must leave the
// slide / bolt stroke and the eventual idle inspection intact in both views.
const hands = new WebAssembly.Module(readFileSync(new URL('../wasm/hands.wasm', import.meta.url)))
async function action(arm, third) {
  const e = await load(hands), [p] = rooms(e, ['HandsPack'])
  Object.assign(p.me, { hp: 100, hp_max: 100, eye: 1.62, aim: 1, slot: 0 })
  p.arms[0].copy(arm)
  p.third = third
  p.water = -3
  p.parts[25] = 1
  p.eye.set([0, 0, 9, 9, 9, 0])
  p.dt = 1/60
  for (let i = 0; i < 35; i++) e.hands(p.ptr)
  const z = b => p.bones[b*12+11]
  const rest = z(56)
  p.eye[2] = 1/60
  e.hands(p.ptr)
  const kick = z(56)-rest
  p.eye[2] = .032
  e.hands(p.ptr)
  const stroke = z(57)-z(56)
  p.me.aim = 0
  p.eye[2] = 12
  p.parts[7] = 12
  e.hands(p.ptr)
  assert.ok(p.parts[41] > .9, 'idle inspection was blocked')
  return { kick, stroke }
}
test('the hands absorb only the earned shot without dampening the action or suppressing idle motion', async () => {
  for (const id of [21, 24]) for (const mods of [0, RAPID | BRAKE]) {
    const r = setup(id, mods), f = r.target()
    if (id === 24) r.target(3, 8.8)
    r.run(15, aim)
    award(r, r.trigger(f, aim, undefined, id === 21), id === 21 ? 1 : 2)
    const soft = await Promise.all([0, 1].map(v => action(r.a, v)))
    r.run(22, aim)
    r.face(8, 14, 1.5)
    const miss = r.tick(['aim', 'fire'])
    assert.ok(miss.some(e => e.tag === 1 && !e.value))
    for (const view of [0, 1]) {
      const normal = await action(r.a, view)
      assert.ok(soft[view].kick > 0 && soft[view].kick < normal.kick * .84)
      assert.ok(normal.stroke > .03 && Math.abs(soft[view].stroke - normal.stroke) < .00001)
    }
  }
})

test('Cinder Belt ignites earlier when braced, cannot light wet targets or award ongoing burns', () => {
  for (const [crouch, wet] of [[false,false],[true,false],[true,true]]) {
    const r = setup(25), keys = crouch ? ['aim','slide'] : aim
    r.run(22, keys)
    const f = r.target(), rear = r.target(3, 8.9)
    let shots = 0
    for (let t = 0; t < 51; t++) {
      if (wet) f.wet = rear.wet = 1
      const events = r.trigger(f, keys)
      const fired = events.some(e => e.tag === 1)
      if (fired) shots++
      award(r, events, fired && shots === (crouch ? 5 : 8) && !wet ? 2 : 0)
    }
    assert.equal(shots, 11)
    assert.equal(f.burn > 0, !wet)
    assert.equal(rear.burn > 0, !wet)
  }
})

test('Barrage keeps two pellets near the sight and six spread around it, with a new rotation per shell', () => {
  const turns = new Set()
  for (let seed=1;seed<=24;seed++) {
    const r = yard(26,{ x:3,z:14,seed,refit:seed%2 })
    r.run(20,aim)
    const [a] = r.s.arms, before=a.mag
    const impacts = r.tick(['aim','fire']).filter(e=>e.tag===1)
    assert.equal(impacts.length,8)
    assert.equal(a.mag,before-1)
    const angles = []
    for (const e of impacts) {
      const x=e.nx-r.me.x, y=e.ny-r.me.y-r.me.eye
      const d=Math.hypot(x,y)/(r.me.z-e.nz)/r.me.spread
      if (e.a<2) assert.ok(d<=.221)
      else {
        assert.ok(d>=.404 && d<=.806)
        angles.push(Math.atan2(x,y))
      }
    }
    turns.add(angles[0])
    angles.sort((a,b)=>a-b)
    for (let i=0;i<6;i++) {
      const arc = i===5 ? angles[0]+2*Math.PI-angles[i] : angles[i+1]-angles[i]
      assert.ok(arc>.72 && arc<1.38)
    }
  }
  assert.ok(turns.size>20)
})

test('Break Point hurls a close hip-shot survivor once and the wall can finish it', () => {
  const r = setup(26)
  const f = r.target(3, 16.2, 680)
  const shots = r.trigger(f)
  assert.equal(shots.filter(e => e.tag === 1).length, 8)
  assert.equal(shots.filter(e => e.tag === 30).length, 8)
  award(r, shots, 1)
  assert.ok(f.hp > 0 && f.vz > 8)
  assert.ok(r.run(32).some(e => e.tag === 31 && e.kind === 7))
  for (const [z, hp, keys] of [[8, 5000, []], [10, 100, []], [10, 5000, aim]]) {
    const s = setup(26)
    s.run(12, keys)
    award(s, s.trigger(s.target(3, z, hp), keys), 0)
  }
})

test('a Hush or Zenith stagger cannot cancel the Diver’s open helmet window', () => {
  for (const id of [22, 23]) {
    const r = setup(id)
    r.run(18, aim)
    r.a.mag -= id === 22 ? 5 : 2
    const f = r.target()
    Object.assign(f, { kind: 7, state: 2, act: 14, k: .3 })
    r.world.boss = 1
    Object.assign(r.s.cables[1], { on: 1, state: 1 })
    const damage = () => r.trigger(f, aim, undefined, true).find(e => e.tag === 30 && e.kind === 1).value
    const first = damage()
    r.run(8, aim)
    assert.equal(f.act, 14)
    assert.ok(f.k > .3)
    assert.ok(first > 180)
    assert.equal(damage(), first)
  }
})

test('a close Break Point kill can launch one body behind it along the shot without a free hit', () => {
  for (const hp of [306, 310]) {
    const r = setup(26)
    const lead = r.target(3, 10, hp)
    const last = r.target(3, 8), caught = r.target(2.5, 8.6)
    const shots = r.trigger(lead)
    assert.equal(shots.filter(e => e.tag === 30 && !e.who).length, Math.ceil(hp / 76.5))
    award(r, shots, 1)
    assert.equal(lead.hp, 0)
    assert.equal(caught.hp, caught.hp_max)
    assert.ok(Math.abs(caught.vx) < .02 && caught.vz < -7.5)
    assert.ok(Math.abs(last.vz) < 7)
  }
  for (const [x, z] of [[3.75, 8.6], [3, 7.5], [3.6, 10.7]]) {
    const r = setup(26)
    const lead = r.target(3, 10, 310)
    r.target(x, z)
    award(r, r.trigger(lead), 0)
  }
})

test('Break Point transfers stop at a shield or a closed doorway', () => {
  const blocked = setup(26), lead = blocked.target(3, 10, 306)
  const shield = blocked.target(3, 9.1), behind = blocked.target(3, 8.3)
  Object.assign(shield, { kind: 3, plate: 1 })
  award(blocked, blocked.trigger(lead), 0)
  assert.ok(shield.plate > 0 && Math.abs(shield.vz) < 1)
  assert.equal(behind.hp, behind.hp_max)
  assert.ok(Math.abs(behind.vz) < .1)
  for (const open of [false, true]) {
    const r = setup(26, 0, 0)
    if (open) r.world.open |= 1 << 8
    r.input.yaw = Math.PI
    r.run(15)
    const f = r.target(0, 16.38, 306), other = r.target(0, 17.52)
    award(r, r.trigger(f), +open)
    assert.equal(other.vz > 7.5, open)
  }
})
