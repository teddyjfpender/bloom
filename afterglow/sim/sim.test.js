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
    words.Wall, words.Event, words.Box], [12,35,14,4,10,9,5])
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
