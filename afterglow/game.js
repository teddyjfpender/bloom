import { createView, shoulderCamera, colorPipeline } from './render.js'
import { createArena, cover } from './arena.js'
import { createHero, createEnemy } from './actors.js'
import { buildAssets,bakeStation } from './studio/assets.js'
import { compileStudio } from './studio/generate.js'
import { createMotion } from './studio/motion.js'
import { createSim } from './sim/sim.js'
import { controls } from './input.js'
import { createHud } from './hud.js'
import { audioBus, effects } from './fx.js'

const el = id => document.getElementById(id)
const start = el('start'), description = el('description')
el('steady').checked=matchMedia('(prefers-reduced-motion: reduce)').matches
const sound = audioBus()
el('audio').onclick = () => el('audio').setAttribute('aria-pressed',String(sound.toggle()))
el('guide').onclick = () => el('manual').showModal()
el('back').onclick = () => el('manual').close()
el('full').hidden = !document.fullscreenEnabled
el('full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()

const step = 1/60
const lerp = (a,b,t) => a + (b-a)*t
const mode = () => document.body.dataset.view
const playing = () => mode()==='play'
const storageKey = 'bloom.afterglow.best'
let best = 0
try { best=Number(localStorage.getItem(storageKey))||0 } catch {}
function record(score) {
  if (score>best) {
    best=score
    try { localStorage.setItem(storageKey,String(best)) } catch {}
  }
  if (best) el('record').textContent='Solo   /   Best   '+best.toLocaleString('en-US')
}

async function run() {
  const studio=compileStudio()
  const [kit,sim,code,motion] = await Promise.all([studio.then(buildAssets),createSim(cover),studio,studio.then(createMotion)])
  const canvas=el('world')
  const view=createView(canvas,kit)
  const { scene, camera }=view
  const arena=createArena(scene,kit,view.uniforms,code,sim.enemies)
  const hero=createHero(motion)
  const chart=bakeStation(scene,hero.guns,code)
  view.freeze()
  hero.pack.add(kit.pack)
  scene.add(hero.root)
  const actors=sim.enemies.map(()=>({ x:0,z:0,alive:false,kind:-1,rig:null }))
  const free=[[],[],[]]
  function take(kind) {
    if (free[kind].length) {
      const rig=free[kind].pop()
      rig.reset()
      return rig
    }
    const rig=createEnemy(kind,motion)
    scene.add(rig.root)
    return rig
  }
  // Build each strain once before combat instead of compiling meshes mid-wave.
  for (let kind=0;kind<3;kind++) {
    const rig=take(kind)
    rig.root.visible=false
    free[kind].push(rig)
  }
  const fx=effects(scene,kit,hero,sim,cover,code,view.uniforms)
  const grading=colorPipeline(kit,view.uniforms)
  scene.traverse(grading.bind)
  const [{ transfer, light, direction, mirror, map, cards }]=await Promise.all([chart,view.warm(scene)])
  view.uniforms.transport.value=transfer
  view.uniforms.irradiance.value=light
  view.uniforms.bent.value=direction
  view.uniforms.mirrors.value=mirror
  const hud=createHud(el('hud'),sim,arena.floor.material.map.image,map,cards)
  const input=controls(canvas,pause,playing)
  const keys=input.state
  const jump=document.querySelector('[data-key="Space"]')
  const melee=document.querySelector('[data-key="KeyE"]')
  function action(button,enabled,base,alternate) {
    if (enabled===button.classList.contains('ready')) return
    button.classList.toggle('ready',enabled)
    button.textContent=enabled?alternate:base
  }
  const climb=document.querySelector('[data-key="KeyH"]')
  const repair=document.querySelector('[data-key="KeyG"]')
  const p=sim.player
  const pose={}, prev={}
  const boom=shoulderCamera(camera,cover,code)
  let time=0, last=0, debt=0, frames=0, sample=0, stats=''
  let redraw=true
  el('steady').onchange=()=>{
    boom.amount=el('steady').checked?0:1
    redraw=true
  }
  el('steady').onchange()
  el('weather').onchange=()=>{
    view.uniforms.storm.value=el('weather').value==='squall'?1:0
    view.cut()
    redraw=true
  }
  el('quality').onchange=()=>{
    view.setQuality(el('quality').value)
    redraw=true
  }
  // Menu controls are interactive while the station is baking.
  if (el('weather').value!=='clear') el('weather').onchange()
  if (el('quality').value!=='auto') el('quality').onchange()
  addEventListener('resize',()=>{redraw=true})
  function setMode(name) {
    document.body.dataset.view=name
    el('menu').hidden=playing()
    el('title').hidden=name!=='intro'
    el('headline').hidden=name==='intro'
    el('restart').hidden=name!=='pause'
    start.disabled=false
    if (!playing()) input.release()
    if (name==='intro') {
      start.textContent='Play solo'
      description.textContent='Hold the station against five waves of infected. Scavenge scrap and build your defenses.'
    } else if (name==='pause') {
      el('headline').textContent='Paused'
      start.textContent='Resume'
      description.textContent='Wave '+p.wave+' of 5  ·  '+p.kills+' eliminations  ·  '+p.score+' points'
    } else if (name==='end') {
      el('headline').textContent=p.status===2?'Station secured':'Station lost'
      start.textContent='Play again'
      description.textContent='Wave '+p.wave+' of 5  ·  '+p.kills+' eliminations  ·  '+p.score+' points'
      record(p.score)
    }
  }
  function pause() {
    if(playing()) setMode('pause')
  }
  function begin(restart) {
    if (playing()) return
    view.cut()
    if (restart) {
      sim.reset()
      hero.reset()
      fx.reset()
      hud.reset()
      boom.reset()
      for(const a of actors) a.alive=false
      Object.assign(prev,p)
      debt=0
    }
    setMode('play')
    input.activate(restart)
    sound.start()
    last=performance.now()
  }
  start.onclick=()=>begin(mode()!=='pause')
  el('restart').onclick=()=>begin(true)
  record(0)
  Object.assign(prev,p)

  function advance() {
    input.sample()
    if(!playing()) return
    boom.follow(p,keys,sim.walls,step)
    Object.assign(prev,p)
    for(let i=0;i<actors.length;i++){
      const a=actors[i],e=sim.enemies[i]
      a.alive=e.active
      a.x=e.x
      a.z=e.z
    }
    sim.step(keys)
    // A scattergun volley emits nine physical rays in one simulation
    // step, with one recoil impulse, report and muzzle flare.
    let volley=false
    for(const event of sim.events) {
      const pellet=event.type==='shot' && event.kind===1
      const secondary=pellet && volley
      if(pellet) volley=true
      if(!secondary) boom.event(event,p,keys.yaw,keys.side)
      fx.event(event,secondary)
      hud.event(event)
      if(!secondary) {
        sound.cue(event)
        input.feedback(event,el('steady').checked)
      }
    }
  }

  function cast(dt,alpha,intro) {
    for (let i=0;i<actors.length;i++) {
      const a=actors[i],e=sim.enemies[i]
      if (a.rig && (!e.active||e.kind!==a.kind)) {
        a.rig.root.visible=false
        free[a.kind].push(a.rig)
        a.rig=null
      }
      if (!e.active) continue
      if (!a.rig) {
        a.kind=e.kind
        a.rig=take(e.kind)
        a.rig.root.visible=true
      }
      const root=a.rig.root
      const blend=a.alive?alpha:1
      root.position.set(lerp(a.x,e.x,blend),0,lerp(a.z,e.z,blend))
      root.rotation.y=e.yaw
      e.distance=root.position.distanceTo(camera.position) * (view.scale<=.73?1.35:1)
      a.rig.update(e,dt)
      grading.bind(root)
    }
    hero.root.position.set(pose.x,pose.y,pose.z)
    hero.root.rotation.y=intro?2.55:keys.yaw
    hero.update(pose,dt)
    grading.bind(hero.root)
  }

  function present(dt,elapsed,intro) {
    const alpha=intro?1:Math.min(1,debt/step)
    Object.assign(pose,p)
    pose.x=lerp(prev.x,p.x,alpha)
    pose.y=lerp(prev.y,p.y,alpha)
    pose.z=lerp(prev.z,p.z,alpha)
    pose.side=keys.side
    pose.fast=view.scale<=.73
    pose.pitch=keys.pitch
    if (intro) {
      const portrait=camera.aspect<1
      const shift=Math.min(.5,camera.aspect*.28)
      camera.position.set(portrait?-.07:-shift,portrait?1.46:1.43,portrait?14.85:14.64)
      camera.rotation.set(portrait?-.28:-.052,portrait?0:.168+Math.sin(time*.27)*.019,0,'YXZ')
      camera.fov=portrait?53:40
      camera.updateProjectionMatrix()
      hero.root.visible=true
    } else hero.root.visible=boom.follow(pose,keys,sim.walls,0,alpha)
    pose.aim=boom.aim
    cast(dt,alpha,intro)
    arena.update(time,pose,view.uniforms.storm.value)
    grading.wind.value=time
    fx.update(dt,time,keys.preview,el("steady").checked)
    if (keys.coarse) {
      repair.hidden=!sim.repair.active
      climb.hidden=!p.canMantle
      action(jump,p.canKick,'Jump','Kick')
      action(melee,p.canDive,'Melee','Dive')
    }
    view.render(time,elapsed,playing(),p.wave,boom.shutter,sim)
    if (!intro) {
      frames++
      sample+=elapsed
      if(sample>.6) {
        const {calls,triangles}=view.renderer.info.render
        stats=Math.round(frames/sample)+' FPS   '+calls+' draws   '+Math.round(triangles/1000)+'k tris   '+Math.round(view.scale*100)+'%'
        frames=sample=0
      }
      hud.draw(keys,camera,dt,stats)
    }
  }

  function frame(now) {
    requestAnimationFrame(frame)
    if(document.hidden) return
    if(!playing() && input.menu() && !el('manual').open && !start.disabled) begin(mode()!=='pause')
    const elapsed=Math.max(0,(now-last)/1000)
    const intro=mode()==='intro'
    if (!redraw && !playing() && !intro) return
    if (!redraw && intro && elapsed<1/31) return
    redraw=false
    last=now
    const dt=Math.min(.1,elapsed)
    if (playing()) {
      debt+=dt
      while (debt>=step && !p.status) {
        advance()
        if(!playing()) return
        debt-=step
      }
    }
    if(playing()||intro) time+=dt
    present(dt, elapsed, intro)
    if(p.status && playing()) setMode('end')
  }
  setMode('intro')
  frame(performance.now())
}

run().catch(error=>{
  console.error(error)
  description.textContent='Unable to start. Check WebGL 2 and the game files. '+error.message
  start.textContent='Retry'
  start.disabled=false
  start.onclick=()=>location.reload()
})
