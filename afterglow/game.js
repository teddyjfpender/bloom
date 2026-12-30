import { Group } from 'three'
import { createMenu } from './menu.js'
import { themeFor } from './themes.js'
import { createView, frameClock, frameMeter, shoulderCamera, colorPipeline } from './render.js'
import { createArena } from './arena.js'
import { createCrowd } from './crowd.js'
import { createHero, createEnemy } from './actors.js'
import { buildAssets,buildEra,bakeStation } from './studio/assets.js'
import { compileStudio } from './studio/generate.js'
import { createMotion } from './studio/motion.js'
import { createSim } from './sim/sim.js'
import { controls } from './input.js'
import { createHud } from './hud.js'
import { audioBus, effects } from './fx.js'

const el = id => document.getElementById(id)
const start = el('start'), description = el('description')
const sound = audioBus()
let apply
const menu=createMenu((cfg,id)=>apply?.(cfg,id))

const step = 1/60
const lerp = (a,b,t) => a + (b-a)*t
const mode = () => document.body.dataset.view
const playing = () => mode()==='play'

async function run() {
  let cfg=menu.settings(), theme=themeFor(cfg.theme)
  // Physics, sparks, camera and shock waves share this list. A world change
  // refills it with the next theme's map.
  const cover=[...theme.map.cover]
  const studio=compileStudio()
  let steps=0
  // Every wait before the first frame moves the same loading figure.
  const loaded=job=>Promise.resolve(job).then(result=>{
    start.textContent='Loading '+Math.round(100*++steps/7)+'%'
    return result
  })
  const [kit,sim,code,motion,initial] = await Promise.all([
    loaded(studio.then(buildAssets)),loaded(createSim(cover)),loaded(studio),loaded(studio.then(createMotion)),
    loaded(theme.era ? studio.then(code=>buildEra(code,theme.era)) : null)
  ])
  const canvas=el('world')
  const view=createView(canvas,kit)
  const { scene, camera }=view
  const world=new Group()
  scene.add(world)
  const arena=createArena(world,kit,view.uniforms,code,sim.enemies)
  const hero=createHero(motion,theme.era)
  scene.add(hero.root)
  const art=[kit],charts=[]
  if(initial) art[theme.era]=initial
  description.textContent='Lighting '+theme.place+'…'
  arena.dress(theme,art[theme.era])
  view.freeze(world,theme)
  const chart=bakeStation(world,hero.guns,code)
  hero.pack.add(art[theme.era].pack)
  const actors=sim.enemies.map(()=>({ x:0,z:0,yaw:0,alive:false,kind:-1,rig:null }))
  const free=[[],[],[]]
  function take(kind) {
    const rig=free[kind].pop() ?? createEnemy(kind,motion,theme.era)
    rig.reset()
    return rig
  }
  // Build each strain once before combat instead of compiling meshes mid-wave.
  for (let kind=0;kind<3;kind++) {
    const rig=take(kind)
    free[kind].push(rig)
  }
  const crowd=createCrowd(scene,actors.length,free[0][0].root.skeleton.bones.length)
  for(const pool of free) crowd.prepare(pool[0])
  const fx=effects(scene,kit,hero,sim,cover,code,view.uniforms)
  const grading=colorPipeline(kit,view.uniforms)
  function materials(t) {
    const active=art[t.era]
    fx.dress(active)
    grading.cube.value=active.grade
    scene.traverse(grading.bind)
  }
  function illuminate(data) {
    view.uniforms.transport.value=data.transfer
    view.uniforms.irradiance.value=data.light
    view.uniforms.bent.value=data.direction
    view.uniforms.mirrors.value=data.mirror
  }
  materials(theme)
  const [first]=await Promise.all([loaded(chart),loaded(view.warm(scene))])
  charts[theme.era]=first
  illuminate(first)
  const hud=createHud(el('hud'),sim)
  hud.dress(arena.floor.material.map.image,first.map,first.cards,theme)
  let disconnected=false
  function progress(){
    return 'Wave '+p.wave+' of 5  ·  '+p.kills+' eliminations  ·  '+p.score+' points'
  }
  const input=controls(canvas,pause,playing,cfg,{
    navigate:menu.navigate, debug:menu.debug,
    resume(e) {
      if(mode()==='pause' && !menu.currentDialog() && !start.disabled) {
        e.preventDefault()
        begin(false)
      }
    },
    disconnect() {
      pause()
      disconnected=true
      description.textContent='Controller disconnected. Reconnect or resume with keyboard and mouse.'
    },
    reconnect() {
      if(disconnected && mode()==='pause' && !loading) description.textContent=progress()
      disconnected=false
    }
  })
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
  // Interpolate the moving fields and inherit all other current values.
  const pose=Object.create(p), prev={}
  const boom=shoulderCamera(camera,cover,code)
  let time=0, last=0, lastPoll=0, debt=0
  const clock=frameClock(), meter=frameMeter()
  const stats={timing:'Measuring…',work:''}
  let redraw=true, loading=false, refresh=60, stepped=false
  // Theme swaps are serialized at the menu. Each world has its own map, so
  // arriving in one always starts a new run.
  function dress(t) {
    arena.dress(t,art[t.era])
    hero.equip(t.era)
    crowd.clear()
    for(const pool of free) for(const rig of pool) {
      rig.equip(t.era)
      crowd.prepare(rig)
    }
    for(const a of actors) if(a.rig) {
      a.rig.equip(t.era)
      crowd.prepare(a.rig)
    }
    hero.pack.remove(art[theme.era].pack)
    hero.pack.add(art[t.era].pack)
    materials(t)
    view.freeze(world,t)
    cover.splice(0,cover.length,...t.map.cover)
    fx.place(cover)
    sim.place(cover)
    resetRun()
  }
  async function changeWorld(next) {
    loading=true
    menu.busy(true)
    description.textContent='Lighting '+next.place+'…'
    try {
      art[next.era] ??= await buildEra(code,next.era)
      dress(next)
      const [data]=await Promise.all([
        charts[next.era] ?? bakeStation(world,hero.guns,code),view.warm(scene)
      ])
      charts[next.era]=data
      illuminate(data)
      hud.dress(arena.floor.material.map.image,data.map,data.cards,next)
      theme=next
      setMode('intro')
    } catch(error) {
      console.error(error)
      if(art[next.era]) hero.pack.remove(art[next.era].pack)
      dress(theme)
      menu.revert(theme)
      setMode('intro')
      description.textContent='Could not load that world. You are back in '+theme.name+'.'
    } finally {
      loading=false
      menu.busy(false)
      last=performance.now()
      redraw=true
    }
  }
  apply=(options,id)=>{
    cfg=options
    input.configure(cfg)
    sound.configure(cfg)
    boom.amount=cfg.steady?0:1
    boom.fov=cfg.fov
    view.uniforms.storm.value=cfg.weather==='squall'?1:0
    if(id==='debug') meter.reset()
    if(!id || ['quality','profile','reset','target','cap'].includes(id)) view.setQuality(cfg.quality,cfg.target,cfg.cap)
    if(!loading && theme.id!==cfg.theme) changeWorld(themeFor(cfg.theme))
    view.cut()
    redraw=true
  }
  sound.prepare()
  apply(menu.settings())
  addEventListener('resize',()=>{redraw=true})
  function setMode(name) {
    document.body.dataset.view=name
    el('menu').hidden=playing()
    el('title').hidden=name!=='intro'
    el('headline').hidden=name==='intro'
    el('restart').hidden=name!=='pause'
    menu.mode(name)
    if (!playing()) input.release()
    if (name==='intro') {
      start.textContent='Play solo'
      description.textContent=theme.description
    } else if (name==='pause') {
      el('headline').textContent='Paused'
      start.textContent='Resume'
      description.textContent=progress()
    } else if (name==='end') {
      el('headline').textContent=p.status===2?'Victory':'Defeat'
      start.textContent='Play again'
      description.textContent=progress()
      menu.record(p.score)
    }
  }
  function pause() {
    if(playing()) setMode('pause')
  }
  function resetRun() {
    sim.reset()
    Object.assign(keys,{yaw:0,pitch:-.045,side:1,weapon:0})
    hero.reset()
    fx.reset()
    hud.reset()
    boom.reset()
    for(const a of actors) a.alive=false
    Object.assign(prev,p)
    debt=0
  }
  function begin(restart) {
    if (playing() || loading || menu.currentDialog()) return
    view.cut()
    if (restart) resetRun()
    disconnected=false
    setMode('play')
    input.activate(restart)
    sound.start()
    clock.reset()
    meter.reset()
    last=lastPoll=performance.now()
    redraw=true
  }
  start.onclick=()=>begin(mode()!=='pause')
  el('restart').onclick=()=>begin(true)
  el('lobby').onclick=()=>menu.confirm('Leave run?','Progress in this run will be lost.','Leave',()=>{
    resetRun()
    setMode('intro')
    view.cut()
    redraw=true
  })
  Object.assign(prev,p)

  function advance() {
    stepped=true
    input.sample(true)
    boom.follow(p,keys,sim.walls,step)
    prev.x=p.x
    prev.y=p.y
    prev.z=p.z
    prev.recoil=p.recoil
    for(let i=0;i<actors.length;i++){
      const a=actors[i],e=sim.enemies[i]
      a.alive=e.active
      a.x=e.x
      a.z=e.z
      a.yaw=e.yaw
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
        input.feedback(event,cfg.steady || !cfg.rumble)
      }
    }
  }

  function cast(dt,alpha,intro) {
    crowd.begin(camera)
    for (let i=0;i<actors.length;i++) {
      const a=actors[i],e=sim.enemies[i]
      if (a.rig && (!e.active||e.kind!==a.kind)) {
        free[a.kind].push(a.rig)
        a.rig=null
      }
      if (!e.active) continue
      if (!a.rig) {
        a.kind=e.kind
        a.rig=take(e.kind)
      }
      const root=a.rig.root
      const blend=a.alive?alpha:1
      root.position.set(lerp(a.x,e.x,blend),0,lerp(a.z,e.z,blend))
      // Choose the short arc at the ±π seam, including a 60 Hz turn
      // presented across several high-refresh frames.
      let turn=e.yaw-a.yaw
      if(turn>Math.PI) turn-=2*Math.PI
      if(turn< -Math.PI) turn+=2*Math.PI
      root.rotation.y=a.yaw+turn*blend
      e.distance=root.position.distanceTo(camera.position) * (view.scale<=.73?1.35:1)
      a.rig.update(e,dt)
      crowd.add(i,a.rig)
    }
    crowd.finish()
    hero.root.position.set(pose.x,pose.y,pose.z)
    hero.root.rotation.y=intro?2.55:keys.yaw
    hero.update(pose,dt)
    grading.bind(hero.root)
  }

  function present(dt,elapsed,intro) {
    const alpha=intro?1:Math.min(1,debt/step)
    pose.x=lerp(prev.x,p.x,alpha)
    pose.y=lerp(prev.y,p.y,alpha)
    pose.z=lerp(prev.z,p.z,alpha)
    pose.recoil=lerp(prev.recoil,p.recoil,alpha)
    pose.side=keys.side
    pose.fast=view.scale<=.73
    pose.pitch=keys.pitch
    if (intro) {
      const portrait=camera.aspect<1
      const shift=Math.min(.5,camera.aspect*.28)
      camera.position.set(portrait?-.07:-shift,portrait?1.57:1.43,portrait?15.15:14.64)
      camera.rotation.set(portrait?-.234:-.052,portrait?0:.168+Math.sin(time*.27)*.019,0,'YXZ')
      camera.fov=portrait?53:40
      camera.updateProjectionMatrix()
      hero.root.visible=true
    } else hero.root.visible=boom.follow(pose,keys,sim.walls,0,alpha)
    pose.aim=boom.aim
    cast(dt,alpha,intro)
    arena.update(time,pose,view.uniforms.storm.value)
    grading.wind.value=time
    fx.update(dt,time,keys.preview,cfg.steady)
    if (keys.coarse) {
      repair.hidden=!sim.repair.active
      climb.hidden=!p.canMantle
      action(jump,p.canKick,'Jump','Kick')
      action(melee,p.canDive,'Melee','Dive')
    }
    view.render(time,elapsed,playing(),p.wave,boom.shutter*cfg.blur*.01,sim,intro?0:hud.vignette)
    if (!intro) {
      if(keys.debug && playing()) {
        const timing=meter.tick(elapsed)
        if(timing) {
          const {calls,triangles}=view.renderer.info.render
          stats.timing=timing
          stats.work=canvas.width+'×'+canvas.height+'   '+calls+' draws   '+Math.round(triangles/1000)+'k tris'
        }
      }
      hud.draw(keys,camera,dt,stats,stepped || !playing())
      stepped=false
    }
  }

  function frame(now) {
    requestAnimationFrame(frame)
    if(document.hidden) return
    if(!playing() && input.menu() && !start.disabled) begin(mode()!=='pause')
    if(loading) return
    const rate=clock.observe(now,!playing())
    if(rate!==refresh) view.setRefresh(refresh=rate)
    const elapsed=Math.max(0,(now-last)/1000)
    const intro=mode()==='intro'
    if (!redraw && !playing() && !intro) return
    if (!redraw && intro && (elapsed<1/31 || cfg.steady || menu.currentDialog())) return
    // A presentation limit shouldn't throw away a quick controller tap.
    if(playing()) {
      input.frame(Math.max(0,Math.min(.1,(now-lastPoll)/1000)))
      lastPoll=now
      if(!playing() || !clock.due(now,cfg.cap)) return
    }
    redraw=false
    last=now
    const dt=playing() || intro?Math.min(.1,elapsed):0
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
  menu.busy(false)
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
