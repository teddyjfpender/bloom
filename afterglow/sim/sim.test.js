import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { cover } from '../arena.js'
import { createSim } from './sim.js'

const bytes = readFileSync(new URL('./sim.wasm', import.meta.url))
const battle = (boxes = cover) => createSim(boxes, bytes)
const ticks = (s, n, input) => { for (let i = 0; i < n; i++) s.step(input) }
const event = (s, type) => s.events.find(e => e.type === type)

test('snapshot ABI uses 32-bit words, fits the reserved page and requires no imports', () => {
  const module = new WebAssembly.Module(bytes)
  assert.deepEqual(WebAssembly.Module.imports(module), [])
  const src = readFileSync(new URL('./sim.blood', import.meta.url), 'utf8')
    .replace(/ = Point {[^}]*}/g, '')
  const words = { f32: 1, u32: 1 }
  // Check the layout that sim.js indexes. Unsupported field types fail closed.
  for (const [,name,body] of src.matchAll(/@repr\(C\)[^{]*?pub struct (\w+) \{([\s\S]*?)\n?\}(?=\n)/g)) {
    words[name] = 0
    for (const [,type,n = 1] of body.matchAll(/\w+: \[?(\w+)(?:; (\d+))?/g)) {
      assert.ok(words[type], type)
      words[name] += n * words[type]
    }
  }
  assert.deepEqual([words.Input, words.Player, words.Enemy, words.Drop,
    words.Wall, words.Event, words.Box, words.Placement, words.Repair],
    [12,35,14,4,10,15,5,8,4])
  assert.ok(words.State > 9000 && words.State * 4 <= 65536)
})

test('bad cover cannot write into game state', async () => {
  await assert.rejects(battle(Array(65).fill([1,2,3,4,5])), RangeError)
  await assert.rejects(battle([[0,0,-2,3,2]]), RangeError)
})

test('local sprint, slide, jump, ground collision and vaulting', async () => {
  const s = await battle([[0,8,3,3,1.35]])
  ticks(s, 40, { forward: 1 })
  assert.ok(s.player.z > 9.8 && s.player.z < 10)
  s.reset()
  ticks(s, 3, { forward: 1 })
  ticks(s, 35, { jump: true, forward: 1 })
  ticks(s, 17, { jump: true })
  assert.ok(!s.player.air && Math.abs(s.player.y-1.35) < 1e-5)
  s.reset()
  const k = { forward: 1, yaw: Math.PI/2, sprint: true }
  ticks(s, 25, k)
  assert.ok(s.player.vx < -8 && s.player.forward > 8)
  s.step({ ...k, crouch: true })
  assert.ok(s.player.slide === 1 && s.player.vx < -12)
  ticks(s, 180, k)
  assert.equal(s.player.x, -24)
})

test('the crosshair sees a head around a corner but the barrel is obstructed', async () => {
  const shot = { fire: true, camera: { x: .5, y: 1.57, z: 14.8 } }
  const s = await battle([[0,9,.6,1,2]])
  s.step(shot)
  assert.equal(event(s,'shot').value, 1)
  assert.equal(event(s,'shot').z, 9.5)
  assert.equal(s.enemies[0].hp, 84)
  const open = await battle()
  open.step(shot)
  assert.equal(event(open,'crit').value, 60)
  ticks(open, 6, shot)
  assert.ok(event(open,'kill'))
  assert.equal(open.player.ammo, 28)
  assert.equal(open.player.scrap, 12)
  assert.ok(open.enemies[0].death > 0 && open.drops[0].active)
  ticks(open, 40)
  assert.equal(open.enemies[0].active, false)
})

test('spread costs one shell, switching cancels reload, magazines remain independent', async () => {
  const s = await battle()
  ticks(s, 6, { weapon: 1, fire: true })
  assert.equal(s.events.filter(e => e.type === 'shot').length, 9)
  assert.equal(s.player.ammo, 5)
  ticks(s, 12, { reload: true })
  assert.ok(s.player.reload > 0)
  s.step({ weapon: 0 })
  assert.equal(s.player.reload, 0)
  assert.equal(s.player.ammo, 30)
  s.step({ weapon: 1 })
  assert.equal(s.player.ammo, 5)
  ticks(s, 109, { reload: true })
  assert.equal(s.player.ammo, 6)
  assert.equal(s.player.reserve, 35)
})

test('plasma hits the aimed creature and splashes nearby attackers', async () => {
  const s = await battle()
  ticks(s, 245)
  ticks(s, 6, { weapon: 2, fire: true, camera: { x: .15, y: 1, z: 14 } })
  assert.equal(event(s,'shot').value, 2)
  assert.equal(s.player.ammo, 7)
  assert.ok(s.events.filter(e => e.type === 'hit').length >= 2)
})

test('barricades block enemies and reject overlaps, then break under attack', async () => {
  const s = await battle()
  s.step({ build: true })
  assert.equal(s.player.scrap, 5)
  assert.equal(s.walls[0].hp, 100)
  s.step()
  s.step({ build: true })
  assert.equal(event(s,'blocked').value, 2)
  assert.equal(s.player.scrap, 5)
  let telegraph = false, destroyed = false
  for (let i = 0; i < 600; i++) {
    s.step()
    if (s.enemies.some(e => e.attack > 0 && e.attack < .69)) telegraph = true
    if (event(s,'break')) {
      assert.ok(telegraph)
      destroyed = true
      break
    }
  }
  assert.ok(destroyed && !s.walls[0].active)
})

test('turret tracks visible targets and respects opaque cover', async () => {
  const s = await battle()
  s.step({ turret: true })
  assert.equal(s.player.scrap, 0)
  assert.equal(event(s,'shot').kind, 3)
  assert.equal(event(s,'shot').fromZ, s.walls[0].z)
  s.step({ build: true })
  assert.equal(event(s,'blocked').value, 1)
  const hidden = await battle([[0,6,36,1,4]])
  hidden.step({ turret: true })
  assert.ok(hidden.walls[0].active)
  assert.equal(event(hidden,'shot'), undefined)
})

test('a pulse in a crowd kills, collects useful loot and goes on cooldown', async () => {
  const s = await battle()
  for (let i = 0; i < 900 && s.player.hp === 100; i++) s.step()
  assert.ok(s.player.hp < 100 && s.player.shield === 0)
  const wounded = s.player.hp
  s.step({ pulse: true })
  assert.equal(s.player.cooldown, 12)
  assert.ok(s.player.hp > wounded && s.player.shield > 0 && s.player.kills > 1)
  assert.ok(event(s,'pulse') && event(s,'pickup'))
  s.step()
  s.step({ pulse: true })
  assert.equal(event(s,'pulse'), undefined)
})

test('horde routes around cover, can defeat the player, and resets deterministically', async () => {
  const s = await battle([[0,6,12,.8,2]])
  const snapshot = () => structuredClone([s.player, s.enemies, s.events, s.drops, s.walls])
  const initial = snapshot()
  let detour = false
  for (let i = 0; i < 2000; i++) {
    s.step()
    if (Math.abs(s.enemies[0].x) > 6) detour = true
  }
  assert.ok(detour)
  assert.equal(s.player.status, 1)
  assert.equal(s.player.hp, 0)
  const final = snapshot()
  s.step({ jump: true, fire: true })
  assert.deepEqual(snapshot(), final)
  s.reset()
  assert.deepEqual(snapshot(), initial)
})

test('real arena can be defended through all five waves using normal inputs', async () => {
  const s = await battle()
  const p = s.player
  const seen = new Set()
  for (let i = 0; i < 16000 && !p.status; i++) {
    let closest, range = 16
    for (const e of s.enemies) {
      if (!e.hp) continue
      const d = Math.hypot(e.x-p.x,e.z-p.z)
      if (d < range) { closest = e; range = d }
    }
    if (!closest) { s.step(); continue }
    seen.add(closest.kind)
    const x = closest.x-p.x, z = closest.z-p.z
    const y = [1.57,1.20,2.21][closest.kind]-1.37
    s.step({ yaw: Math.atan2(-x,-z), fire: true, aim: true,
      direction: {x,y,z}, pulse: range < 3 && p.cooldown === 0 })
  }
  assert.equal(p.status, 2)
  assert.equal(p.wave, 5)
  assert.equal(p.kills, 82)
  assert.equal(p.remaining, 0)
  assert.equal(seen.size, 3)
})

test('upgrades consume scrap once per press, scale damage and persist per weapon', async () => {
  const s = await battle()
  const p = s.player
  assert.equal(p.level, 0)
  s.step({ upgrade: true, fire: true, camera: {x:.5, y:1.57, z:14.8} })
  assert.equal(event(s,'upgrade').value, 1)
  assert.equal(event(s,'crit').value, 75)
  assert.equal(p.scrap, 2)
  s.step({ upgrade: true })
  assert.equal(event(s,'blocked'), undefined)
  s.step({ weapon: 1 })
  assert.equal(p.level, 0)
  s.step({ weapon: 0, upgrade: true })
  assert.equal(p.level, 1)
  assert.equal(event(s,'blocked').value, 1)
  s.reset()
  assert.equal(p.level, 0)
  ticks(s, 550)
  s.step({ pulse:true })
  assert.ok(p.scrap >= 24)
  for (let level=1; level<=3; level++) {
    const before = p.scrap
    s.step({ weapon:2, upgrade:true })
    assert.equal(event(s,'upgrade').value, level)
    assert.equal(p.level, level)
    assert.equal(p.scrap, before-8)
    s.step()
  }
  const balance = p.scrap
  s.step({ upgrade:true })
  assert.equal(event(s,'blocked').value, 3)
  assert.equal(p.scrap, balance)
  assert.equal(p.level, 3)
})

test('a held melee swings in a forward arc every 24 ticks and consumes no rounds', async () => {
  const s = await battle()
  ticks(s, 331)
  ticks(s, 7, { melee:true, fire:true })
  assert.equal(event(s,'slash'), undefined)
  s.step({ melee:true, fire:true })
  assert.equal(s.player.melee, 1/3)
  assert.ok(event(s,'slash'))
  assert.equal(s.events.filter(e => e.type === 'hit').length, 2)
  ticks(s, 24, { melee:true })
  assert.equal(s.player.kills, 2)
  assert.equal(s.player.ammo, 30)
  ticks(s, 17)
  assert.equal(s.player.melee, 0)
  s.reset()
  ticks(s, 331)
  ticks(s, 8, { melee:true, yaw:Math.PI })
  assert.ok(event(s,'slash'))
  assert.equal(event(s,'hit'), undefined)
  s.reset()
  ticks(s, 300)
  ticks(s, 8, { melee:true })
  assert.equal(event(s,'hit'), undefined)
})

test('a slash dismantles a nearby build once and refunds its scrap', async () => {
  for (const key of ['build', 'turret']) {
    const s = await battle()
    s.step({ [key]:true })
    const cost = 10 - s.player.scrap
    ticks(s, 3, { forward:1 })
    ticks(s, 8, { melee:true })
    assert.equal(event(s,'break').value, cost)
    assert.equal(event(s,'pickup').kind, 3)
    assert.equal(s.player.scrap, 10)
    assert.equal(s.walls[0].active, false)
    ticks(s, 24, { melee:true })
    assert.equal(s.player.scrap, 10)
  }
})

test('dash commits to a direction for 12 ticks, collides with cover and recovers', async () => {
  const s = await battle()
  s.step({ dash:true, strafe:1 })
  assert.ok(event(s,'dash'))
  assert.equal(s.player.dashCooldown, 2.5)
  ticks(s, 11, { yaw:Math.PI })
  assert.equal(s.player.dash, 1)
  assert.ok(Math.abs(s.player.x-4.2) < 1e-4 && s.player.z === 12)
  s.step({ dash:true })
  assert.equal(s.player.dash, 0)
  assert.equal(event(s,'dash'), undefined)
  ticks(s, 138)
  assert.equal(s.player.dashCooldown, 0)
  s.step({ dash:true })
  assert.ok(event(s,'dash'))
  assert.ok(s.player.vz < -20)
  const wall = await battle([[0,10,2,.1,4]])
  ticks(wall, 20, { dash:true })
  assert.ok(wall.player.z > 10.37 && wall.player.z < 11)
})

test('live reticle distinguishes the body, head and leg gap using the firing ray', async () => {
  const s = await battle()
  for (const [x,y,expected] of [[.5,1.57,3],[.5,1.2,2],[.5,.15,0],[.35,.2,2],[.5,1.9,0]]) {
    s.reset()
    const camera = { x, y, z:14.8 }
    s.step({camera})
    assert.equal(s.player.target, expected)
    s.step({camera, fire:true})
    const shot = event(s,'shot')
    assert.equal(s.player.target,expected)
    assert.equal(shot.headshot, expected === 3)
    const distance = Math.hypot(shot.x-shot.fromX,shot.y-shot.fromY,shot.z-shot.fromZ)
    assert.ok(Math.abs(distance - s.player.targetDistance) < .0001)
    if (expected) assert.ok(Math.abs(Math.hypot(shot.nx,shot.ny,shot.nz) - 1) < .0001)
  }
})

test('parallel, vertical and occluded shots return surface normals without shooting through cover', async () => {
  const s = await battle([[0,9,.6,1,2]])
  s.step({fire:true,camera:{x:.5,y:1.57,z:14.8}})
  const wall = event(s,'shot')
  assert.ok(s.player.blocked && wall.blocked)
  assert.equal(s.player.target, 1)
  assert.deepEqual([wall.nx,wall.ny,wall.nz], [0,0,1])
  s.reset()
  s.step({fire:true,direction:{x:0,y:-1,z:0}})
  const ground = event(s,'shot')
  assert.ok(!ground.blocked)
  assert.deepEqual([ground.nx,ground.ny,ground.nz],[0,1,0])
  assert.ok(Math.abs(ground.y) < .0001)
  const thin = await battle([[0,10,1,.005,3]])
  thin.step({fire:true,camera:{x:.5,y:1.57,z:14.8}})
  assert.equal(event(thin,'shot').value,1)
  assert.equal(thin.enemies[0].hp,84)
})

test('precision kills raise the bonus, cap the chain and expire after four seconds', async () => {
  const s = await battle()
  const p = s.player
  for (let tick = 0; tick < 220 && p.kills < 6; tick++) {
    const e = s.enemies.find(enemy => enemy.hp)
    if (!e) { s.step(); continue }
    const x = e.x-p.x, z = e.z-p.z
    s.step({fire:true, direction:{x,y:.17,z}, yaw:Math.atan2(-x,-z)})
    const kill = event(s,'kill')
    if (!kill) continue
    const chain = Math.min(p.kills,5)
    assert.equal(p.chain,chain)
    assert.equal(kill.value,100+chain*50)
    assert.equal(kill.chain,chain)
    assert.equal(p.chainTime,4)
    assert.ok(kill.headshot && event(s,'crit').headshot)
  }
  assert.equal(p.kills,6)
  ticks(s,239)
  assert.equal(p.chain,5)
  s.step()
  assert.equal(p.chain,0)
  assert.equal(p.chainTime,0)
})

test('a precision shot interrupts the attacker before its strike lands', async () => {
  const s = await battle()
  for(let i=0; i<500 && !s.enemies.some(e=>e.attack>.3); i++) s.step()
  const e = s.enemies.find(e=>e.attack>.3)
  assert.ok(e)
  s.step({fire:true, direction:{x:e.x,y:.2,z:e.z-s.player.z}})
  assert.ok(event(s,'crit'))
  assert.ok(e.hp > 0)
  assert.equal(e.attack,0)
})

test('one plasma charge can cross three bodies with falloff and never double-counts splash', async () => {
  const s = await battle()
  ticks(s,400,{weapon:2})
  const camera = {x:0,y:1.37,z:12}
  s.step({fire:true,camera,direction:{x:Math.sin(-.08),y:0,z:-Math.cos(-.08)}})
  const rays = s.events.filter(e=>e.type === 'shot' || e.type === 'pierce')
  assert.deepEqual(rays.map(e=>e.type),['shot','pierce','pierce'])
  assert.equal(s.player.ammo,7)
  for (let i=1; i<rays.length; i++) {
    const a = rays[i-1], b = rays[i]
    assert.deepEqual([a.x,a.y,a.z],[b.fromX,b.fromY,b.fromZ])
    assert.ok(b.z < a.z)
    assert.equal(b.value, i+1)
  }
  const damage = s.events.filter(e=>e.type==='hit').map(e=>e.value)
  assert.deepEqual(damage.slice(0,3),[108,81,54])
  assert.ok(s.enemies.some(e=>e.hp===3))
  assert.ok(s.enemies.some(e=>e.hp===30))
})

test('plasma never continues through an opaque wall', async () => {
  for (const covered of [false,true]) {
    const s = await battle(covered ? [[0,-4,7,.18,2]] : [])
    ticks(s,30,{weapon:2,strafe:1})
    ticks(s,10)
    const p=s.player,e=s.enemies[0]
    s.step({fire:true,camera:{x:p.x,y:1.17,z:p.z},direction:{x:e.x-p.x,y:0,z:e.z-p.z}})
    assert.equal(event(s,'hit').value,108)
    assert.equal(!!event(s,'pierce'),!covered)
    assert.equal(s.enemies[3].hp,covered?84:3)
  }
})

test('animated head bones align with the Blood precision volumes for all three rigs', async () => {
  const { createEnemy } = await import('../actors.js')
  const { Vector3 } = await import('three')
  const s = await battle()
  const p = s.player, head = new Vector3()
  const rigs = [0,1,2].map(k => createEnemy(k))
  const hits = [0,0,0], misses = [0,0,0]
  // Sample the nearest attacker across a whole run, including animation and
  // recoil. The independent target here comes from the live skeleton.
  for (let i=0; i<16000 && !p.status; i++) {
    let e, distance = 16
    for (const enemy of s.enemies) {
      const d = Math.hypot(enemy.x-p.x, enemy.z-p.z)
      if (enemy.hp && d < distance) { e = enemy; distance = d }
    }
    if (!e) { s.step(); continue }
    const k = e.kind, rig = rigs[k]
    rig.root.position.set(e.x,0,e.z)
    rig.root.rotation.y = e.yaw
    rig.update(e, 1/60)
    rig.root.getObjectByName('head').getWorldPosition(head)
    const x = head.x-p.x, y = head.y-1.4, z = head.z-p.z
    s.step({ fire:true, aim:true, direction:{x,y,z}, yaw:Math.atan2(-x,-z),
      pulse:Math.hypot(x,z)<3 && !p.cooldown })
    if (p.target === 3) hits[k]++
    else if (p.target !== 1) misses[k]++
  }
  assert.equal(p.status,2)
  for (let k=0; k<3; k++) {
    assert.ok(hits[k] > 100, 'insufficient samples for rig ' + k)
    assert.ok(hits[k] / (hits[k]+misses[k]) > .98, 'head pose mismatch on rig ' + k)
  }
})

test('replaying input reproduces every contact and score through a reset', async () => {
  const s = await battle()
  function replay() {
    const frames = []
    s.reset()
    for (let i=0; i<1200; i++) {
      s.step({ yaw:Math.sin(i*.021), weapon:Math.floor(i/170)%3,
        dash:i%179===8, fire:i%41<30, melee:i%131===18, turret:i%251===99,
        pulse:i%499===200, jump:i%211===86, strafe:Math.cos(i*.01) })
      if (s.events.length || i%60===0) {
        frames.push([i, {...s.player}, s.events.map(e => ({...e}))])
      }
    }
    return frames
  }
  const first = replay()
  assert.ok(first.some(([, , events])=>events.some(e=>e.type==='kill')))
  assert.deepEqual(replay(), first)
})

test('both previews match committed dimensions, orientation, location, slot and cost', async () => {
  const s = await battle([])
  for (const kind of [0,1]) {
    for (const yaw of [0,Math.PI/2,-.39,-1.25]) {
      s.reset()
      s.step({yaw})
      const q = {...s.previews[kind]}
      assert.ok(q.valid && q.code===0)
      assert.equal(q.yaw, kind ? Math.atan2(Math.fround(Math.sin(yaw)),Math.fround(Math.cos(yaw)))
        : q.depth>q.width ? Math.PI/2 : 0)
      const balance = s.player.scrap
      s.step({yaw, build:!kind, turret:!!kind})
      const w = s.walls[q.index]
      for (const key of ['x','z','width','depth','height','kind']) assert.equal(w[key],q[key])
      assert.equal(s.player.scrap,balance-q.cost)
      assert.equal(event(s,'build').cost,q.cost)
      assert.ok(!s.previews[kind].valid)
    }
  }
})

test('preview rejects blocked ground and resource shortages before charging scrap', async () => {
  const s = await battle([[0,9.2,1,1,2.5]])
  for (const q of s.previews) assert.equal(q.code,2)
  s.step({build:true})
  assert.equal(event(s,'blocked').value,2)
  assert.equal(s.player.scrap,10)
  s.step({yaw:Math.PI,upgrade:true})
  for (const q of s.previews) assert.equal(q.code,1)
  s.step({yaw:Math.PI,turret:true})
  assert.equal(event(s,'blocked').value,1)
  assert.equal(s.player.scrap,2)
  s.reset()
  ticks(s,170,{forward:-1,yaw:0})
  s.step({yaw:Math.PI})
  assert.equal(s.player.z,24)
  assert.ok(s.previews.every(q=>!q.valid && q.code===2))
})

function waitForDamage(s) {
  for (let i=0; i<550 && s.walls[0].hp===100; i++) s.step()
  assert.ok(s.walls[0].hp>0 && s.walls[0].hp<100)
}

test('repair quotes on damaged walls and sentries match the debit and restored health', async () => {
  for (const kind of [0,1]) {
    const s = await battle()
    s.step({build:!kind, turret:!!kind})
    assert.equal(s.repair.active,false)
    waitForDamage(s)
    const q = {...s.repair}, balance = s.player.scrap
    assert.ok(q.active && q.valid)
    assert.equal(q.kind,kind)
    assert.equal(q.hp+q.amount,100)
    assert.equal(q.cost,Math.ceil(q.amount*(kind?6:3)/100))
    const camera = {x:.7,y:1.9,z:14.5}
    const direction = {x:q.x-camera.x,y:q.y-camera.y,z:q.z-camera.z}
    s.step({camera,direction,repair:true})
    assert.equal(s.walls[q.index].hp,100)
    assert.equal(s.player.scrap,balance-q.cost)
    assert.equal(event(s,'repair').value,q.amount)
    assert.equal(event(s,'repair').cost,q.cost)
    assert.ok(!s.repair.active && !s.repair.valid)
    s.step({repair:true})
    assert.equal(event(s,'blocked'),undefined)
    assert.equal(s.player.scrap,balance-q.cost)
  }
})

test('repair rechecks distance, visibility, direction and affordability on the action tick', async () => {
  for (const mode of ['distance','cover','direction','scrap']) {
    const s = await battle(mode==='cover' ? [[0,10.5,1.3,.2,2]] : cover)
    s.step({build:true})
    if (mode==='scrap') {
      s.step()
      s.step({build:true,yaw:Math.PI})
    }
    waitForDamage(s)
    if (mode==='distance') ticks(s,14,{forward:-1,dash:true})
    if (mode==='scrap') assert.ok(s.repair.active && !s.repair.valid)
    const balance=s.player.scrap, hp=s.walls[0].hp
    s.step({repair:true,yaw:mode==='direction'?Math.PI:0})
    assert.equal(event(s,'blocked').value,mode==='scrap'?1:4)
    assert.equal(s.player.scrap,balance)
    assert.equal(s.walls[0].hp,hp)
  }
})
