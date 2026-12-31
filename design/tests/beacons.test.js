import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createBeacons } from '../beacons.js'
import { fieldRules as rules, fronts, gunshipAt, keelAt } from '../fronts.js'
import { parting } from '../surface.js'

function state(front = fronts.shoals) {
  const field = structuredClone(front)
  field.strikes = []
  for (const site of field.sites) site.status = 'open'
  return { x: front.start[0], z: front.start[1], clock: 1, boons: [], field }
}
function scene(t) {
  const rig = createBeacons()
  t.after(rig.dispose)
  return { ...rig, get: name => rig.root.getObjectByName(name) }
}
function uniforms(material) {
  const s = { uniforms: {}, vertexShader: '', fragmentShader: '' }
  material.onBeforeCompile(s)
  return s.uniforms
}
// Inspect what is actually uploaded in the single transparent pass.
const names = ['shaft','glint','rim','dial','thread','helix','cinder','smoke']
function signals(rig, kind, at) {
  const { instanceCount: n, attributes: { origin, hue, size_, path_ } } = rig.get('Signals').geometry
  assert.ok(n < origin.count, 'signals should not exhaust the batch')
  const result = []
  for (let i = 0; i < n; i++) {
    const x = origin.getX(i), y = origin.getY(i), z = origin.getZ(i), mode = origin.getW(i)
    if (names[mode] !== kind || at && (x !== at.x || z !== at.z)) continue
    result.push({ x, y, z, radius: size_.getX(i), height: size_.getY(i), energy: hue.getW(i),
      dx: path_.getX(i), dy: path_.getY(i), dz: path_.getZ(i), progress: path_.getW(i) })
  }
  return result
}
const near = (a, b) => assert.ok(Math.abs(a-b)<.0001, a + ' vs ' + b)
const stand = (s, at) => Object.assign(s, { x: at.x, z: at.z })

test('each post fits its solid in all three regions and the moving lift stays overhead', t => {
  const b = scene(t), pos = new T.Vector3()
  const layout = b.root.children.map(c => c.geometry)
  assert.ok(layout.length <= 10, 'five posts, cargo, lift, two ships and one signal batch')
  for (const [climate, front] of [fronts.shoals, fronts.caldera, fronts.pines].entries()) {
    const s = state(front)
    b.update(s)
    assert.ok(!b.get('keel').visible)
    assert.ok(b.root.children.filter(o => o.visible).length <= 9)
    let faces = 0
    for (const site of [...s.field.sites, { kind: 'lift' }, { kind: 'cache' }]) {
      const body = b.get(site.kind), g = body.geometry, values = uniforms(body.material)
      assert.equal(values.weather.value, climate)
      assert.equal(values.posts, parting.posts)
      assert.equal(values.drive, uniforms(body.customDepthMaterial).drive)
      for (const a of Object.values(g.attributes)) assert.ok(a.array.every(Number.isFinite))
      assert.ok(g.index.array.every(i => i < g.attributes.position.count))
      faces += (body.count ?? 1) * g.index.count / 3
      if (site.kind === 'cache') {
        assert.equal(body.count, front.caches.length)
        continue
      }
      if (site.kind === 'lift') {
        assert.deepEqual(body.position.toArray(), [front.exit.x, 0, front.exit.z])
        continue
      }
      assert.deepEqual([body.position.x,body.position.z],front.stones[s.field.sites.indexOf(site)])
      const { position } = g.attributes
      let extent = 0
      for (let i = 0; i < position.count; i++) {
        pos.fromBufferAttribute(position, i)
        if (pos.y <= 2.9) extent = Math.max(extent, Math.hypot(pos.x,pos.z))
      }
      near(extent, 1.1)
    }
    assert.ok(faces < 35000)
    const lift = b.get('lift'), drive = uniforms(lift.material).drive.value
    const { position, details } = lift.geometry.attributes
    for (let frame = 0; frame < 23; frame++) {
      Object.assign(s.field.exit, { open: true, hot: frame > 2, progress: frame / 22 })
      s.clock += .45
      b.update(s)
      let low = Infinity
      for (let i = 0; i < position.count; i++) {
        const joint = details.getY(i)
        pos.fromBufferAttribute(position, i)
        if (joint) pos.applyMatrix4(drive[joint - 1])
        low = Math.min(low, pos.y)
      }
      assert.ok(low > 3.75, 'low extraction part ' + low)
    }
    layout.forEach((g,i) => assert.equal(b.root.children[i].geometry, g))
  }
})

test('a relay lights one pad at a time, reverses current, then settles to a cool short plume', t => {
  const b = scene(t), s = state(), site = s.field.sites[0], [left,right] = site.pads
  const post = b.get(site.kind), lamp = uniforms(post.material).lamp.value
  const centre = { x: site.x, z: site.z - 4 }
  b.update(s)
  const open = lamp.clone()
  assert.ok(open.r > open.g && open.g > open.b)
  near(signals(b,'rim',site)[0].radius,rules.approach)
  s.field.active = site
  site.status = 'active'
  stand(s,left)
  left.progress = .58
  b.update(s)
  assert.ok(lamp.r/lamp.g > open.r/open.g)
  const tall = signals(b,'shaft',centre)[0].height
  near(signals(b,'dial',left)[0].radius,rules.pad)
  near(signals(b,'rim',left)[0].progress,left.progress)
  assert.ok(signals(b,'thread',left)[0].progress < 0)
  left.lit = true
  b.update(s)
  const [arc] = signals(b,'thread',left)
  assert.ok(arc.progress > 0 && signals(b,'thread',right)[0].progress < 0)
  near(left.x+arc.dx,centre.x)
  near(left.z+arc.dz,centre.z)
  right.lit = true
  site.status = 'cleared'
  b.update(s)
  const burst = signals(b,'cinder')[0].energy
  b.update(s,true)
  assert.ok(signals(b,'cinder')[0].energy < burst/2)
  assert.ok(lamp.g > lamp.r && lamp.b > lamp.r)
  s.clock += 2
  b.update(s)
  assert.equal(signals(b,'thread').length,0)
  assert.equal(signals(b,'cinder').length,0)
  assert.ok(signals(b,'shaft',centre)[0].height < tall/2)
})

test('convoy boarding appears only after shield break and the exit tracks evacuation progress', t => {
  const b = scene(t), s = state(), { sites, exit } = s.field
  const convoy = sites.find(o => o.kind === 'convoy')
  stand(s,convoy)
  convoy.status = 'active'
  for (const goal of [{ type:'slay',r:3.2 },{ type:'hold',r:rules.approach }]) {
    s.goal = goal
    b.update(s)
    assert.equal(signals(b,'dial',convoy).length,0)
  }
  s.goal = { type:'hold',r:3.2 }
  b.update(s)
  near(signals(b,'dial',convoy)[0].radius,s.goal.r)
  stand(s,exit)
  b.update(s)
  assert.equal(signals(b,'helix').length,0)
  exit.open = true
  b.update(s)
  s.clock += 1.1
  b.update(s)
  assert.equal(signals(b,'helix').length,3)
  Object.assign(exit,{hot:true,progress:.73})
  b.update(s)
  near(signals(b,'dial',exit)[0].radius,rules.extraction)
  near(signals(b,'rim',exit)[0].progress,exit.progress)
  assert.equal(signals(b,'helix').length,6)
  for (const attr of Object.values(b.get('Signals').geometry.attributes)) assert.ok(attr.array.every(Number.isFinite))
})

test('four cache instances retire individually and a boon burst cannot leak across a reset', t => {
  const b = scene(t), s = state(), cache = b.get('cache'), point = s.field.caches[0]
  stand(s,point)
  b.update(s)
  near(signals(b,'rim',point)[0].radius,rules.cache)
  point.taken = true
  b.update(s)
  s.clock += .48
  b.update(s)
  assert.equal(cache.count,3)
  s.clock += 1
  b.update(s)
  assert.equal(signals(b,'rim',point).length,0)
  s.boons.push('requiem')
  b.update(s)
  assert.ok(signals(b,'cinder').length)
  b.update(null)
  assert.equal(b.root.visible,false)
  assert.equal(b.get('Signals').geometry.instanceCount,0)
  b.update(s)
  assert.equal(cache.count,3)
  assert.equal(signals(b,'cinder').length,0)
  b.update(state(fronts.pines))
  assert.equal(cache.count,4)
})

test('fleet trails arrive in the final 400 ms, converge on the ring and shed sparks once on removal', t => {
  const b = scene(t), s = state(), shots = s.field.strikes
  const shell = { x: 8,z: 4,life: .88,k: .54,r: 4.6 }
  shots.push(shell)
  b.update(s)
  assert.equal(signals(b,'cinder').length,0)
  shell.k = .78
  b.update(s)
  assert.equal(signals(b,'cinder').length,2)
  shell.k = .999999
  b.update(s)
  for (const hit of signals(b,'cinder')) {
    assert.ok(hit.dy < -4)
    near(hit.x + hit.dx, shell.x)
    near(hit.z + hit.dz, shell.z)
    near(hit.y + hit.dy, .15)
  }
  shots.pop()
  b.update(s)
  assert.ok(signals(b,'cinder',shell).length > 2)
  s.clock += 1.4
  b.update(s)
  assert.equal(signals(b,'cinder').length,0)
  shots.push(shell)
  b.update(s)
  shots.pop()
  s.clock = 0
  b.update(s)
  assert.equal(signals(b,'cinder').length,0)
})

test('the fleet tender stays aloft and the shot remembers the keel at launch', t => {
  const rig = scene(t), s = state(), tender = rig.get('tender')
  s.field.deployment = { ship: 'pines' }
  const g = tender.geometry
  assert.ok(g.index.count / 3 < 8000)
  assert.ok(g.attributes.position.array.every(Number.isFinite))
  for (let second=0; second<60; second++) {
    s.clock = second
    rig.update(s)
    assert.equal(tender.visible, true)
    const keel = gunshipAt(second)
    assert.deepEqual(tender.position.toArray(), [keel.x, keel.y, keel.z])
    assert.ok(tender.position.y > 15)
    const drives = uniforms(tender.material).drive.value
    assert.ok(drives.every(m => Math.abs(m.determinant() - 1) < .00001))
    assert.equal(tender.geometry, g)
  }
  const from = gunshipAt(60)
  const shot = { from, x: 4, z: 23, k: .05, life:.88, r:4.6 }
  s.field.strikes.push(shot)
  s.clock = 60 + .88 * shot.k
  rig.update(s)
  const trail = signals(rig,'cinder')
  assert.equal(trail.length, 2)
  near(trail[0].x, from.x)
  near(trail[0].y, from.y)
  near(trail[0].z, from.z)
  assert.ok(Math.abs(tender.position.x - from.x) > .02)
  s.clock = 60.88; shot.k = 1
  rig.update(s)
  for (const c of signals(rig, 'cinder')) {
    near(c.x + c.dx, shot.x)
    near(c.y + c.dy, .15)
    near(c.z + c.dz, shot.z)
  }
})

test('Black Keel fires at the ground lock and a returned shell intercepts the moving ship', t => {
  const b = scene(t), s = state(), hull = b.get('keel')
  const battle = s.field.blockade = { ...s.field.exit, start: 1, bearing: 0 }
  const from = keelAt(battle, 1)
  const shot = battle.shot = { ...s.field.exit, from, y: .2, start: 1, due: 2.5, r: 3.8 }
  b.update(s)
  assert.equal(hull.visible, true)
  assert.deepEqual(hull.position.toArray(), [from.x, from.y, from.z])
  assert.ok(hull.geometry.index.count / 3 < 7500)
  assert.ok(hull.geometry.attributes.position.array.every(Number.isFinite))
  near(signals(b, 'rim', shot)[0].radius, 3.8)
  s.clock = 2.5
  b.update(s)
  const at = signals(b, 'glint', shot).find(v => Math.abs(v.y - shot.y) < .01)
  assert.ok(at)
  battle.shot = null
  const to = keelAt(battle, 3.19)
  battle.returning = { start: 2.5, due: 3.19, from: shot, to }
  s.clock = 3.19
  b.update(s)
  assert.ok(signals(b, 'glint').some(v => Math.hypot(v.x - to.x, v.y - to.y, v.z - to.z) < .001 && v.energy > 1.5))
  battle.returning = null
  battle.hitAt = s.clock
  s.clock += .7
  b.update(s)
  assert.ok(signals(b, 'smoke').some(v => v.y > 8))
  assert.ok(hull.rotation.x > .25)
  s.clock += 6
  b.update(s)
  assert.equal(hull.visible, false)
  b.update(state())
  assert.equal(hull.visible, false)
})
