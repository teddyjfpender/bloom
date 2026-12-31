// node afterglow/studio/bench.js
// One 60 Hz frame of the live JS bridges and Blood kernels. Setup, synthetic
// inputs, gameplay, scene graph updates, GPU uploads and rendering are excluded.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { cpus } from 'node:os'
import { performance } from 'node:perf_hooks'
import { cover, createGarden } from '../arena.js'
import { createMotion } from './motion.js'
import { createCarriage } from './mount.js'
import { createSparks } from './particles.js'

const bytes=readFileSync(new URL('./studio.wasm',import.meta.url))
const module=await WebAssembly.compile(bytes)
const dt=1/60, warmup=600, frames=3600

function quantiles(times) {
  times.sort()
  const at=q=>+times[Math.ceil(q*times.length)-1].toFixed(2)
  return {p50:at(.5),p95:at(.95)}
}

async function run(full) {
  const motion=await createMotion(module)
  // Include the production static collision set and, under saturation,
  // all live wall slots around the test impacts.
  const walls=Array.from({length:12},(_,i)=>({
    active:full,x:3*Math.sin(i*Math.PI/6),z:3*Math.cos(i*Math.PI/6),
    width:i%2?1.4:.28,depth:i%2?.28:1.4,height:1.3
  }))
  const mount=createCarriage(module), sparks=createSparks(module,cover,walls), garden=createGarden(module)
  garden.roots.set(cover.slice(2,6).flatMap(([x,z,,,height])=>[x,height,z]))
  const count=full ? 32 : 6
  const player={yaw:0,crouch:0,dash:0,slide:0,side:1}
  const hero=motion.allocate(0), root={position:player,rotation:{y:0}}
  const enemies=Array.from({length:32},(_,i)=>({active:i<count,kind:i%3,speed:3}))
  const rigs=enemies.slice(0,count).map((e,i)=>({
    drive:motion.allocate(e.kind+1,(i*.618034)%1),position:e,rotation:{y:0},
  }))
  const shot={type:'shot',kind:0}, slam={type:'slam'}
  const impact={x:0,y:.02,z:0,nx:0,ny:1,nz:0}
  const sample=()=>new Float64Array(frames)
  const times={mount:sample(),motion:sample(),particles:sample(),garden:sample(),total:sample()}
  let peak=0, sum=0
  for(let i=0;i<warmup+frames;i++) {
    // Six nearby infected, rifle bursts and a landing every three seconds.
    // The saturation case keeps every rig near, all eight camera impulse
    // slots busy and the particle pool full by repeating the 74-spark slam.
    const time=i*dt, cycle=i%180, fire=!full && cycle<90 && cycle%6===0
    const land=full || cycle===120
    player.sprint=+(cycle>=135)
    player.aim=+(cycle<90)
    player.forward=player.aim ? 3.45 : player.sprint ? 8.5 : 5.65
    const angularSpeed=player.forward/3
    player.yaw+=dt*angularSpeed
    root.rotation.y=player.yaw
    player.x=impact.x=3*Math.cos(player.yaw)
    player.z=impact.z=-3*Math.sin(player.yaw)
    player.vx=angularSpeed*player.z
    player.vz=-angularSpeed*player.x
    player.air=!full && cycle>=90 && cycle<120
    player.y=player.air ? .0045*(cycle-90)*(120-cycle) : 0
    player.vy=player.air ? .27*(210-2*cycle) : 0
    player.landedSpeed=land ? 8.1 : 0
    player.recoil=fire ? 1 : 0
    player.slam=full ? 1 : cycle<120 ? 0 : Math.max(0,1-(cycle-120)/16)
    for(let j=0;j<count;j++) {
      const rig=rigs[j], e=rig.position, r=4+.8*e.kind
      const a=rig.rotation.y=time*e.speed/r+j*2*Math.PI/count
      e.x=r*Math.cos(a)
      e.z=-r*Math.sin(a)
      e.attack=Math.max(0,1-(i+31*j)%120/32)
      e.ranged=e.kind===2 && e.attack>0
    }

    const start=performance.now()
    if(fire || land) mount.event(fire ? shot : slam,player,player.yaw,player.side)
    mount.step(player,player,dt,1)
    const mounted=performance.now()
    // Match actors.js: one pose per rig, two leg solves per character,
    // both arm solves and the constrained scarf on the player.
    hero.step(player,root,dt)
    for(const boot of hero.boots) hero.solve(.83-boot.y,.437,.422,.011)
    hero.solve(.52,.316,.28,.011)
    hero.solve(.55,.316,.28,.011)
    for(const rig of rigs) {
      rig.drive.step(rig.position,rig,dt)
      for(const boot of rig.drive.boots) rig.drive.solve(.79-boot.y,.411,.398,.011)
    }
    const posed=performance.now()
    if(fire) {
      sparks.spray(player,5,0xffe473,2.5)
      sparks.spray(impact,6,0xffe473,3)
    }
    if(land) sparks.spray(impact,74,0xff9c28,11)
    const live=sparks.step(dt)
    const sprayed=performance.now()
    garden.step(dt,time,+full,player,enemies)
    const end=performance.now()

    const k=i-warmup
    if(k<0) continue
    times.mount[k]=(mounted-start)*1000
    times.motion[k]=(posed-mounted)*1000
    times.particles[k]=(sprayed-posed)*1000
    times.garden[k]=(end-sprayed)*1000
    times.total[k]=(end-start)*1000
    peak=Math.max(live,peak)
    sum+=live
  }
  assert.ok(full ? sum===384*frames : peak>=74 && peak<384)
  for(const values of [hero.cloth,mount.pose,sparks.gpu,garden.angles]) assert.ok(values.every(Number.isFinite))
  return {
    poses:count+1,ikSolves:count*2+4,liveSparks:{mean:+(sum/frames).toFixed(1),peak},
    frameMicroseconds:Object.fromEntries(Object.entries(times).map(([key,t])=>[key,quantiles(t)])),
  }
}

console.log(JSON.stringify({
  cpu:cpus()[0].model,node:process.version,wasmBytes:bytes.length,hz:60,warmup,frames,
  combat:await run(false),fullPools:await run(true),
},null,2))
