import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { cover } from '../arena.js'
import { createSim } from './sim.js'

const bytes = readFileSync(new URL('./sim.wasm', import.meta.url))
const battle = (boxes = cover) => createSim(boxes, bytes)
const ticks = (s, n, input) => { for (let i = 0; i < n; i++) s.step(input) }
const event = (s, type) => s.events.find(e => e.type === type)

function layout() {
  const src = readFileSync(new URL('./sim.blood', import.meta.url), 'utf8')
    .replace(/ = Point {[^}]*}/g, '')
  const words = { f32: 1, u32: 1, u64: 2 }
  const offset = {}
  // Check the layout that sim.js indexes. Unsupported field types fail closed.
  for (const [,name,body] of src.matchAll(/@repr\(C\)[^{]*?pub struct (\w+) \{([\s\S]*?)\n?\}(?=\n)/g)) {
    words[name] = 0
    for (const [,field,type,n = 1] of body.matchAll(/(\w+): \[?(\w+)(?:; (\d+))?/g)) {
      assert.ok(words[type], type)
      if (type==='u64' && words[name]%2) words[name]++
      if (name==='State') offset[field]=words[name]
      words[name] += n * words[type]
    }
  }
  return {words,offset}
}

test('snapshot ABI fits the reserved page and requires no imports', () => {
  const module = new WebAssembly.Module(bytes)
  assert.deepEqual(WebAssembly.Module.imports(module), [])
  const {words,offset}=layout()
  assert.deepEqual([words.Input, words.Player, words.Enemy, words.Drop,
    words.Wall, words.Event, words.Box, words.Placement, words.Repair, words.Spore, words.Climb],
    [12,35,16,4,10,15,5,8,4,8,13])
  assert.equal(offset.lanes,Math.ceil((offset.dist+2401)/2)*2)
  assert.deepEqual([offset.slots,offset.built_slots,offset.spore_slots],
    [offset.lip+11,offset.lip+12,offset.lip+13])
  assert.ok(words.State*4<=65536)
})

test('49-bit navigation rows agree cell-for-cell with scalar shortest paths',async()=>{
  const {offset}=layout()
  const {instance}=await WebAssembly.instantiate(bytes)
  const {memory,tick}=instance.exports
  const page=memory.grow(1)*65536
  const f=new Float32Array(memory.buffer,page)
  const u=new Uint32Array(memory.buffer,page)
  const closed=65534, unseen=65535
  // A narrow partition forces a detour. A full-width one disconnects
  // the north. The planter puts the spawn inside pathfinding clearance
  // while leaving enough space for the ranger's narrower footprint.
  for(const width of [12,52]){
    u.fill(0)
    const boxes=[[0,3,width,.1,3],[0,10.5,5,1.8,1.35],[-4,-8,3,10,1.35]]
    u[offset.size]=boxes.length
    f.set(boxes.flat(),offset.cover)
    tick(page)
    const grid=Array.from({length:49*49},(_,i)=>{
      const x=i%49-24,z=Math.floor(i/49)-24
      return boxes.some(([cx,cz,w,d])=>Math.abs(cx-x)<w/2+.72 && Math.abs(cz-z)<d/2+.72)?closed:unseen
    })
    // The first two positions share a walkable destination. The flood
    // subsequently splits around obstacles and rejoins at several depths.
    for(const [x,z] of [[0,12],[0,13],[1.5,12],[-1.5,12],[4,12],[-4,12]]){
      f[offset.player]=x
      f[offset.player+2]=z
      tick(page)
      const dist=grid.slice()
      let goal=-1,nearest=Infinity
      for(let i=0;i<dist.length;i++){
        if(dist[i]===closed) continue
        const d=(i%49-24-x)**2+(Math.floor(i/49)-24-z)**2
        if(d<nearest){nearest=d;goal=i}
      }
      const queue=[goal]
      dist[goal]=0
      for(const i of queue){
        const visit=j=>{
          if(dist[j]===unseen){dist[j]=dist[i]+1;queue.push(j)}
        }
        if(i%49) visit(i-1)
        if(i%49<48) visit(i+1)
        visit(i-49)
        visit(i+49)
      }
      assert.deepEqual([...u.subarray(offset.dist,offset.dist+2401)],dist)
    }
  }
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

test('temporary cover contacts identify the same slot, face normal and health lost', async () => {
  const s=await battle()
  s.step({build:true,fire:true,direction:{x:0,y:-.24,z:-1}})
  const shot=event(s,'shot')
  assert.equal(event(s,'build').wall,0)
  assert.equal(shot.wall,0)
  assert.deepEqual([shot.nx,shot.ny,shot.nz], [0,0,1])
  const wall=s.walls[0]
  near(shot.z,wall.z+wall.depth/2)
  ticks(s,6,{fire:true,direction:{x:0,y:-1,z:0}})
  assert.equal(event(s,'shot').wall,-1)
  let loss=0
  for(let i=0;i<600 && wall.active;i++){
    s.step()
    for(const e of s.events) if(e.type==='dent'){
      assert.equal(e.wall,0)
      assert.equal(e.kind,0)
      assert.equal(Math.abs(e.nx)+Math.abs(e.nz),1)
      if(e.nx) near(e.x,wall.x+e.nx*wall.width/2)
      else near(e.z,wall.z+e.nz*wall.depth/2)
      assert.ok((e.fromX-e.x)*e.nx + (e.fromZ-e.z)*e.nz>0)
      loss+=e.value
    }
    assert.equal(loss,100-wall.hp)
  }
  assert.equal(event(s,'break').wall,0)
  assert.equal(loss,100)
})

test('a slot written and dismantled in one tick is still refreshed by the bridge', async()=>{
  const s=await battle([]), wall=s.walls[0]
  ticks(s,7,{melee:true,yaw:Math.PI/5})
  s.step({melee:true,yaw:Math.PI/5,build:true})
  assert.equal(event(s,'build').wall,0)
  assert.equal(event(s,'break').wall,0)
  assert.ok(!wall.active && wall.width===4)
  s.reset()
  assert.ok(!wall.active && wall.width===0)
})

test('bit 63 can block the last sector at world edges without wrapping to bit zero',async()=>{
  const filler=Array.from({length:63},()=>[20,-13,1,1,1])
  const s=await battle([...filler,[0,21,5,.05,4]])
  ticks(s,170,{forward:-1})
  near(s.player.z,20.6448)
  assert.equal(s.player.vz,0)
  const east=await battle([...filler,[23.5,12,.05,4,4]])
  ticks(east,300,{strafe:1})
  near(east.player.x,23.1448)
  assert.equal(east.player.vx,0)
})

// Drive a second state with all static slots enabled as a reference. Test
// a 64th blocker, parallel rays, off-deck cameras and both sides of the
// sector boundaries without changing the shot, placement or steering code.
test('directional and nearby masks match exhaustive cover queries across the whole arena',async()=>{
  const {offset}=layout()
  const {instance}=await WebAssembly.instantiate(bytes)
  const {memory,tick}=instance.exports
  const page=memory.grow(2)*65536
  const states=[page,page+65536].map(base=>{
    const u=new Uint32Array(memory.buffer,base,16384)
    const f=new Float32Array(memory.buffer,base,16384)
    u[offset.size]=64
    for(let i=0;i<64;i++) f.set([6*(i%8)-21,6*(i>>3)-21,.4+(i%3),.75,2],offset.cover+5*i)
    tick(base)
    u[offset.invulnerable]=2000
    return {base,u,f}
  })
  const [filtered,full]=states
  full.u.fill(0xffffffff,offset.quadrants,offset.quadrants+256*2)
  full.u.fill(0xffffffff,offset.nearby,offset.nearby+64*2)
  let hits=0
  for(let i=0;i<64;i++) for(let j=0;j<8;j++) {
    const angle=Math.PI*j/4
    const dx=Math.round(Math.sin(angle)),dz=Math.round(Math.cos(angle))
    const x=6*(i%8)-21-dx*2.99,z=6*(i>>3)-21-dz*2.99
    for(const {f,base} of states) {
      f.set([x,0,z],offset.player)
      f.set([-Math.sin(angle),-Math.cos(angle),x+.5*dz,1.4,z-.5*dx,dx,0,dz],2)
      tick(base)
    }
    if(filtered.u[offset.focus]===1) hits++
    assert.deepEqual(filtered.u.subarray(0,offset.nearby),full.u.subarray(0,offset.nearby))
  }
  assert.ok(hits>100)
})

test('separation preserves the same pushes through gaps and the final enemy slot',async()=>{
  const {offset,words}=layout()
  const {instance}=await WebAssembly.instantiate(bytes)
  const {memory,tick}=instance.exports
  const page=memory.grow(1)*65536
  const u=new Uint32Array(memory.buffer,page),f=new Float32Array(memory.buffer,page)
  function crowd(ids) {
    u.fill(0)
    tick(page)
    u[offset.pending]=0
    u.fill(0,offset.enemies,offset.drops)
    u[offset.slots]=ids.at(-1)+1
    const starts=ids.map(id=>offset.enemies+words.Enemy*id)
    starts.forEach((a,i)=>{
      f[a]=(i-1)*.21
      u[a+8]=i
      u[a+9]=100
    })
    for(let i=0;i<24;i++) tick(page)
    assert.ok(f[starts[0]]<-.21 && f[starts[2]]>.21)
    return starts.map(a=>u.slice(a,a+words.Enemy))
  }
  assert.deepEqual(crowd([0,16,31]),crowd([0,1,2]))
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

test('a dash or slide hits the exact barricade face and permits a directed kick for twelve ticks', async () => {
  for(const slide of [false,true]){
    const s=await battle([]),p=s.player
    s.step({build:true})
    const wall=s.walls[0], face=wall.z+wall.depth/2
    const input=slide?{forward:1,sprint:true,crouch:true}:{dash:true}
    for(let i=0;i<20 && !event(s,'bump');i++) s.step(input)
    const bump=event(s,'bump')
    assert.ok(bump.value>8 && p.brace===1 && p.canKick)
    assert.deepEqual([bump.wall,bump.nx,bump.nz],[0,0,1])
    near(bump.z,face)
    near(p.z,face+.3302)
    assert.equal(p.dash+p.slide,0)
    ticks(s,11)
    assert.ok(p.canKick)
    s.step({jump:true,strafe:-1})
    assert.ok(event(s,'kick') && p.air && !p.canKick && !p.brace)
    assert.ok(p.vz>9 && p.vy>8 && p.vx < -5.9 && p.kick===1)
    assert.equal(event(s,'kick').wall,0)
    ticks(s,60,{jump:true})
    assert.ok(!p.air && !p.kick)
  }
})

test('oblique sweeps transfer unspent travel along a face and resolve a second wall',async()=>{
  const a=[0,11,12,.005,4], b=[2,12,.005,8,4]
  for(const boxes of [[a],[a,b],[b,a]]){
    const s=await battle(boxes),p=s.player
    s.step({forward:1,strafe:1,dash:true})
    ticks(s,11)
    near(p.z,11.3327)
    near(p.x,boxes.length===1?4.2/Math.sqrt(2):1.6673)
    assert.equal(p.vz,0)
    if(boxes.length>1) assert.equal(p.vx,0)
  }
})

test('a fresh jump kicks off an airborne wall once, never a boundary or a held jump',async()=>{
  const box=[0,9.5,3,3,5.5]
  const s=await battle([box]),p=s.player
  ticks(s,18,{forward:1,jump:true})
  assert.ok(p.canKick && !p.kick)
  s.step({forward:1})
  s.step({forward:1,jump:true})
  assert.ok(event(s,'kick') && p.vz>9 && p.y>1.8)
  let apex=p.y
  for(let i=0;i<70 && p.air;i++){
    s.step({forward:1,jump:i===52})
    assert.ok(!event(s,'kick') && !p.canKick && !p.mantle)
    apex=Math.max(apex,p.y)
  }
  assert.ok(apex>3.3 && apex<3.5 && !p.air)
  const edge=await battle([])
  ticks(edge,140,{forward:-1})
  ticks(edge,25,{forward:-1,jump:true})
  assert.ok(edge.player.z===24 && edge.player.vz===0 && !edge.player.canKick)
})

test('dash and slide ram each body once, and its stagger keeps going after we pass',async()=>{
  for(const dash of [false,true]){
    const s=await battle([]),e=s.enemies[0]
    ticks(s,53,{forward:1,sprint:true})
    let count=0, x=0
    for(let i=0;i<30;i++){
      s.step({forward:1,sprint:true,dash:dash && i===0,crouch:!dash && i===0})
      for(const hit of s.events) if(hit.type==='ram'){
        assert.equal(hit.value,dash?60:38)
        near(Math.hypot(hit.nx,hit.nz),1)
        assert.ok(e.stagger>.9 && e.hp===84-hit.value && e.attack===0)
        x=e.x
        count++
      }
    }
    assert.ok(count===1 && s.player.z<e.z && e.x>x+.7)
  }
})

test('a dash cannot strike an infected through a thin wall',async()=>{
  // At this narrow partition the two footprints can be closer than ram reach.
  const s=await battle([[0,5,52,.005,3]])
  ticks(s,68,{forward:1})
  ticks(s,155)
  const e=s.enemies[0],p=s.player
  assert.ok(Math.hypot(e.x-p.x,e.z-p.z)>.78)
  for(let i=0;i<20;i++){
    s.step({dash:i===0,forward:1})
    if(i===0) assert.ok(event(s,'bump') && Math.hypot(e.x-p.x,e.z-p.z)<.78)
    assert.ok(!event(s,'ram') && p.z>5.33)
  }
  assert.ok(s.enemies.every(e=>!e.active || e.hp===84))
})

test('throwing an infected into cover rewards a hard hit once and leaves friendly builds intact',async()=>{
  for(const scenario of ['near','build','far']){
    const boxes=scenario==='build'?[]:[[scenario==='near'?1.56:2.2,1.5,.2,4,2.7]]
    const s=await battle(boxes), e=s.enemies[0]
    let impacts=0, damage=0, rebound=0
    for(let i=0;i<80;i++){
      // Turn during the dash to put a barricade across the knockback.
      const build=scenario==='build' && i===57
      s.step({forward:1,sprint:true,dash:i===53,build,yaw:build?-.79:0})
      for(const hit of s.events){
        if(hit.type==='hit') damage+=hit.value
        if(hit.type!=='dent') continue
        impacts++
        assert.equal(hit.wall,scenario==='build'?0:-1)
        assert.deepEqual([hit.nx,hit.nz,hit.value],[-1,0,0])
        const wall=s.walls[0]
        near(hit.x,wall.active?wall.x-wall.width/2:1.46)
        near(e.x,hit.x-.3502)
        rebound=e.x
      }
    }
    if(scenario==='far'){
      assert.deepEqual([impacts,damage,e.hp],[0,60,24])
    } else {
      assert.ok(impacts===1 && damage>60 && e.x<rebound)
      if(scenario==='near') assert.ok(!e.hp && s.player.kills===1)
      else assert.ok(e.hp>0 && e.hp===84-damage && s.walls[0].hp===100)
    }
  }
})

test('wall kick chains into a single diving strike and consumes the held melee until released',async()=>{
  const s=await battle([]),p=s.player
  s.step({build:true})
  s.step({dash:true})
  ticks(s,10)
  assert.equal(p.canKick,true)
  s.step({jump:true})
  ticks(s,16)
  assert.ok(p.canDive && p.kick>0)
  let dives=0,slams=0
  for(let i=0;i<50;i++){
    s.step({melee:true})
    if(event(s,'dive')){
      dives++
      assert.ok(p.dive>0 && p.kick===0 && p.dash===0 && !p.canDive)
    }
    if(event(s,'slam')){
      slams++
      assert.ok(event(s,'land') && p.slam===1 && p.dive===0)
      assert.equal(event(s,'slam').value,4)
      assert.equal(p.y,0)
    }
    assert.ok(!event(s,'slash') && p.melee===0)
  }
  assert.ok(dives===1 && slams===1 && p.slam===0 && p.ammo===30)
  s.step()
  ticks(s,8,{melee:true})
  assert.ok(event(s,'slash'))
})

test('the ground strike hits exposed enemies with falloff and cover blocks it',async()=>{
  for(const covered of [true,false]){
    const s=await battle(covered?[[0,3,10,.05,2.7]]:[])
    for(let i=0;i<=80;i++){
      s.step({forward:1,sprint:true,jump:i===47,melee:i===67,fire:i>=67})
      assert.ok(!event(s,'shot'))
    }
    const e=s.enemies[0],p=s.player
    const hits=s.events.filter(e=>e.type==='hit')
    assert.ok(event(s,'slam') && Math.hypot(p.x-e.x,p.z-e.z)<4)
    if(covered) assert.ok(hits.length===0 && e.hp===84)
    else {
      assert.ok(hits.length>=2 && hits[0].value>hits[1].value)
      assert.ok(!e.hp && event(s,'kill') && p.scrap===12)
    }
  }
})

test('a dive can be cancelled by dashing and contacts a raised platform at its actual top',async()=>{
  for(const cancel of [true,false]){
    const s=await battle([[0,9,6,3,1.35]]),p=s.player
    ticks(s,20,{jump:true,forward:1})
    assert.ok(p.canDive)
    s.step({melee:true})
    assert.ok(event(s,'dive'))
    s.step({dash:cancel,strafe:cancel?1:0})
    if(cancel) assert.ok(!p.dive && event(s,'dash'))
    for(let i=0;i<60 && p.air;i++) s.step()
    assert.equal(!!event(s,'slam'),!cancel)
    if(!cancel) near(p.y,1.35)
  }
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

async function animatedRigs() {
  const { createEnemy } = await import('../actors.js')
  const { createMotion } = await import('../studio/motion.js')
  const motion = await createMotion(readFileSync(new URL('../studio/studio.wasm',import.meta.url)))
  const { Vector3 } = await import('three')
  return { rigs:[0,1,2].map(k => createEnemy(k,motion)), head:new Vector3() }
}

test('animated head bones align with the Blood precision volumes for all three rigs', async () => {
  const {rigs,head} = await animatedRigs()
  const s = await battle()
  const p = s.player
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

test('precision rays follow the animated skull during recoil, wind-up and release from every side',async()=>{
  const {rigs,head}=await animatedRigs()
  const {offset}=layout()
  const {instance}=await WebAssembly.instantiate(bytes)
  const {memory,tick}=instance.exports
  const page=memory.grow(1)*65536
  const f=new Float32Array(memory.buffer,page), u=new Uint32Array(memory.buffer,page)
  // Hold a single creature 12 m from the muzzle. Inject each pose before
  // the ray query so the chase cannot turn it to face the shooter.
  tick(page)
  u[offset.slots]=1
  u[offset.pending]=0
  const i=offset.enemies
  u.fill(0,i,offset.drops)
  for(const [k,rig] of rigs.entries()){
    const bone=rig.root.getObjectByName('head')
    let n=0, hits=0
    function sample({speed=0,attack=0,ranged=false,stagger=0,hit=0}){
      rig.root.rotation.y=0
      rig.update({speed,attack,ranged,stagger,hit},1/60)
      for(let angle=0;angle<12;angle++){
        const yaw=angle*Math.PI/6
        rig.root.rotation.y=yaw
        bone.getWorldPosition(head)
        f.set([0,0,-Math.sin(yaw),-Math.cos(yaw),speed,attack,hit,0],i)
        u.set([k,100,0,ranged?65533:65535,0],i+8)
        f.set([0,0,stagger],i+13)
        f.set([0,1.37,12,head.x,head.y-1.37,head.z-12],4)
        tick(page)
        n++
        if(u[offset.focus]===3) hits++
      }
    }
    const frames=[52,38,66][k]
    for(let j=0;j<60;j++) sample({speed:[1.9,4.6,1.55][k]})
    for(const ranged of [false,true]){
      for(let j=0;j<frames;j++) sample({attack:j/frames,ranged})
    }
    for(let j=1;j<17;j++) sample({stagger:1-.06*j,hit:Math.max(0,1-.14*j)})
    assert.ok(hits/n>.995,rig.root.name+' hit '+hits+' of '+n+' poses')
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
    assert.equal(event(s,'repair').wall,q.index)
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

const stack = [0, 9.5, 3, 3, 2.7]
const near = (v, target, tolerance = 1e-5) =>
  assert.ok(Math.abs(v-target) <= tolerance, `${v} expected near ${target}`)

test('jump preserves running momentum, follows gravity and buffers a late press only once', async () => {
  const s = await battle([]), p = s.player
  ticks(s, 15, {forward:1, sprint:true})
  const speed = -p.vz, z = p.z
  s.step({jump:true})
  assert.ok(event(s,'jump') && p.air && p.vy > 8)
  ticks(s, 24)
  near(p.y, 1.77, .01)
  assert.ok(-p.vz > speed*.8 && p.z < z-3 && p.floor === 0)
  s.step({jump:true}) // Too early to buffer or double jump.
  assert.ok(!event(s,'jump') && p.vy < 0)
  ticks(s, 19)
  s.step({jump:true})
  ticks(s, 4, {jump:true})
  assert.ok(event(s,'land') && !p.air)
  near(p.landedSpeed, 8.7)
  s.step({jump:true})
  assert.ok(event(s,'jump') && p.air && p.landedSpeed === 0)
  ticks(s, 55, {jump:true})
  assert.ok(!p.air && p.y === 0)
})

test('mantle holds the same lip through a camera turn and never clips either walkable height', async () => {
  for (const [h, duration, vault] of [[1.35,25,true], [2.7,35,false]]) {
    const s = await battle([[0,9.5,3,3,h]]), p = s.player
    assert.ok(p.canMantle)
    near(p.mantleHeight,h)
    for (let i = 1; i <= duration; i++) {
      const y = p.y, z = p.z
      s.step({mantle:i===1, fire:true, yaw:i===1 ? 0 : Math.PI/2})
      if (i===1) {
        assert.equal(event(s,'mantle').kind, +vault)
        assert.equal(event(s,'mantle').value, duration)
      }
      near(p.mantle,i/duration)
      near(p.gripX,0)
      near(p.gripY,h)
      near(p.gripZ,11)
      near(p.mantleHeight,h-p.y)
      assert.equal(p.vault,vault)
      assert.ok(Math.abs(p.y-y)<.24 && Math.abs(p.z-z)<.16)
      if (p.z < 11.33) assert.ok(p.y >= h)
      assert.ok(!p.canMantle && p.ammo===30)
    }
    assert.ok(!p.air && p.vy===0 && p.y===p.floor && p.z<11)
    s.step({fire:true})
    assert.ok(event(s,'shot') && p.mantle===0 && !p.vault)
  }
})

test('forward jump grabs a high stack automatically, while a tap or a roof cannot', async () => {
  const s = await battle([stack])
  ticks(s, 45, {forward:1, jump:true})
  ticks(s, 5)
  near(s.player.y,2.7)
  assert.ok(!s.player.air)
  for (const h of [2.7, 5.5]) {
    const wall = await battle([[0,9.5,3,3,h]]), p = wall.player
    for (let i=0; i<65; i++) {
      wall.step({forward:1, jump:i===0 || h===5.5, mantle:h===5.5})
      if (h===5.5) assert.ok(!p.canMantle)
      assert.equal(p.mantle,0)
      assert.ok(p.z >= 11.33)
    }
    assert.equal(p.y,0)
  }
})

test('walk off, jump within five grace ticks, or cancel a climb into a dash', async () => {
  for (const delay of [4, 6]) {
    const s = await battle([stack]), p = s.player
    ticks(s, 35, {mantle:true})
    let off = 0
    while (!p.air && off++ < 40) s.step({forward:1})
    assert.ok(p.air && p.floor===0 && p.vy<0)
    ticks(s,delay-1,{forward:1})
    s.step({jump:true})
    assert.equal(!!event(s,'jump'), delay===4)
    if (delay===4) assert.ok(p.vy>8)
    else {
      for (let i=0; i<35 && p.air; i++) s.step()
      assert.ok(event(s,'land') && p.y===0 && p.landedSpeed>10)
    }
  }
  const s = await battle([stack]), p = s.player
  ticks(s,10,{mantle:true})
  const y = p.y
  s.step({dash:true, forward:-1})
  assert.ok(event(s,'dash') && p.mantle===0 && p.y<y)
  ticks(s,25)
  assert.ok(!p.air && p.y===0 && p.z>16)
})

test('vault over a deployed wall, reject obstructed exits and respect arena bounds', async () => {
  const s = await battle([])
  s.step({build:true,forward:1})
  ticks(s,20,{forward:1})
  assert.ok(s.player.canMantle)
  ticks(s,25,{mantle:true})
  assert.ok(s.player.vault && s.player.air && s.player.z<s.walls[0].z-.55)
  ticks(s,24)
  assert.ok(!s.player.air && s.player.y===0 && s.walls[0].active)
  const blocked = await battle([[0,10.7,3,.45,1.25],[0,9.5,3,1.2,2.7]])
  blocked.step({mantle:true})
  assert.ok(!blocked.player.canMantle && !blocked.player.mantle)
  const edge = await battle([[0,-23.75,3,.45,1.25]])
  ticks(edge,265,{forward:1,sprint:true})
  edge.step({mantle:true})
  assert.ok(edge.player.z < -23 && !edge.player.canMantle && !edge.player.mantle)
})

test('elevated firing origin clears the lip, while a steep downward shot hits the top face', async () => {
  const s = await battle([stack]), p = s.player, e = s.enemies[0]
  ticks(s,35,{mantle:true})
  s.step({fire:true, direction:{x:e.x-p.x,y:1.57-p.y-1.4,z:e.z-p.z}})
  assert.ok(event(s,'crit') && p.target===3)
  near(event(s,'shot').fromY,4.07)
  ticks(s,5)
  s.step({fire:true, direction:{x:0,y:-1,z:0}})
  const shot = event(s,'shot')
  assert.ok(shot && p.target===1 && shot.ny===1 && e.hp===24)
  near(shot.y,2.7)
})

test('losing a barricade during the pull interrupts the vault without launching the player', async () => {
  const s = await battle([]), p = s.player
  // Begin the vault during the wind-up of the two attacks that finish the wall.
  s.step({build:true,forward:1})
  ticks(s,19,{forward:1})
  ticks(s,339)
  assert.ok(s.walls[0].hp>0 && p.canMantle)
  s.step({mantle:true})
  for (let i=0; i<15 && s.walls[0].active; i++) s.step()
  assert.ok(event(s,'break') && p.mantle>0 && p.y>0)
  const y = p.y
  s.step()
  assert.ok(p.air && p.y<y && !p.mantle)
  ticks(s,20)
  assert.ok(!p.air && p.y===0)
})

test('perching draws telegraphed ballistic fire, and replaying restores every projectile', async () => {
  const s = await battle([stack])
  const slots = s.spores.slice()
  const replay = () => {
    s.reset()
    const frames = []
    let peak=0, launch=-1, burst=-1
    for (let i=0; i<170; i++) {
      s.step({mantle:i===0})
      if (event(s,'spore') && launch<0) {
        launch = i
        assert.ok(s.enemies.some(e=>e.ranged && e.attack>.65 && e.attack<.75))
      }
      if (event(s,'hurt')) {
        burst = i
        assert.equal(event(s,'burst').value,9)
        assert.equal(s.player.shield,41)
      }
      const flying = s.spores.filter(a=>a.active).map(a=>({...a}))
      for (const a of flying) peak=Math.max(peak,a.y)
      frames.push([flying,s.events.map(e=>({...e}))])
    }
    assert.ok(peak>7 && launch>=50 && burst-launch>50)
    assert.ok(s.spores.every((a,i)=>a===slots[i]))
    return frames
  }
  const first = replay()
  assert.deepEqual(replay(),first)
  s.reset()
  assert.ok(s.spores.every(a=>!a.active))
  ticks(s,170)
  assert.ok(s.spores.every(a=>!a.active))
})

test('lob arcs collide with intervening geometry and miss a player who dodges after launch', async () => {
  for (const dodge of [false,true]) {
    const s = await battle(dodge ? [stack] : [stack,[0,5,20,1,10]])
    let released = -1, miss = false
    for (let i=0; i<170; i++) {
      const evade = dodge && released>=0 && i===released+3
      s.step({mantle:i===0,dash:evade,strafe:evade?1:0})
      if (event(s,'spore') && released<0) released=i
      const burst = event(s,'burst')
      if (!burst) continue
      assert.equal(burst.value,0)
      if (dodge) {
        assert.ok(s.player.x>5 && s.player.y===0)
        near(burst.y,2.7)
      } else {
        near(burst.z,4.5)
        assert.ok(burst.y>6)
      }
      miss=true
    }
    assert.ok(released>0 && miss && s.player.shield===50)
  }
})

test('seeded traversal of the live arena respects every solid and the arena bounds', async () => {
  const s = await battle(), p = s.player
  let seed=771323, climbs=0, jumps=0, slams=0, kicks=0
  const rand = () => ((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
  const radius = [.35,.32,.62]
  function clear(x,z,w,d,h) {
    // Leave .1 mm for the difference between Wasm and JavaScript precision.
    if (p.y+.0001 < h) assert.ok(Math.abs(p.x-x) >= w/2+.3299 || Math.abs(p.z-z) >= d/2+.3299)
    for(const e of s.enemies){
      if(!e.hp) continue
      const r=radius[e.kind]-.0001
      assert.ok(Math.abs(e.x-x)>=w/2+r || Math.abs(e.z-z)>=d/2+r)
    }
  }
  let k
  for (let i=0; i<15000; i++) {
    if (p.status) s.reset()
    if (i%58===0) k={forward:rand()>.15?1:-1, yaw:rand()*2*Math.PI, sprint:rand()<.70}
    k.jump=i%91<32 || p.canKick
    k.melee=p.canDive && i%61===0
    k.mantle=p.canMantle && rand()<.65
    k.crouch=rand()<.012
    k.dash=rand()<.010
    k.pulse=i%741===10
    k.build=i%307===0
    k.turret=i%1081===97
    const y = p.y
    s.step(k)
    if (event(s,'jump')) jumps++
    if (event(s,'mantle')) climbs++
    if (event(s,'kick')) kicks++
    if (event(s,'slam')) slams++
    assert.ok(Math.abs(p.y-y)<.25 && p.y>=p.floor && p.floor>=0)
    assert.ok(Math.abs(p.x)<=24 && Math.abs(p.z)<=24)
    for (const b of cover) clear(...b)
    for (const b of s.walls) if (b.active) clear(b.x,b.z,b.width,b.depth,b.height)
  }
  assert.ok(climbs>10 && jumps>100 && slams>10 && kicks>0)
})
