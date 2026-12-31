import assert from 'node:assert/strict'
import { test } from 'node:test'
import { preferences, remap } from '../preferences.js'
import { controls } from '../input.js'

function target() {
  const events=new Map()
  return {
    addEventListener(type,fn){ events.set(type,fn) },
    send(type,data={}){ events.get(type)?.(data) }
  }
}

function gamepad(index=0) {
  return {
    index,id:'Test '+index,mapping:'standard',connected:true,axes:[0,0,0,0],
    buttons:Array.from({length:16},()=>({pressed:false,value:0})),
    hold(...buttons){
      this.buttons.forEach((b,i)=>{
        b.pressed=buttons.includes(i)
        b.value=Number(b.pressed)
      })
    }
  }
}

// Run the normal controls API with mutable browser snapshots. No renderer,
// timers, pointer lock or physical controller required.
function fixture(t,hooks={}) {
  const pad=gamepad(), list=[pad], nav={getGamepads:()=>list}
  const win=target(), doc=target(), canvas=target()
  const stick={dataset:{},firstElementChild:{style:{}},contains:o=>o===stick,
    getBoundingClientRect:()=>({left:0,top:0,width:100})}
  const nodes={'#hold':{},'#touch':{},'#stick':stick}
  doc.querySelector=id=>nodes[id]
  for(const [key,value] of Object.entries({navigator:nav,document:doc,
    matchMedia:()=>({matches:false}),addEventListener:win.addEventListener})){
    const original=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{value,configurable:true})
    t.after(()=>{
      if(original) Object.defineProperty(globalThis,key,original)
      else delete globalThis[key]
    })
  }
  let active=true
  const input=controls(canvas,()=>{active=false;input.release()},()=>active,preferences(),hooks)
  input.activate(true)
  const key=(code,held=true)=>win.send(held?'keydown':'keyup',{code,preventDefault(){}})
  return {input,pad,nav,list,win,key,stick,canvas,doc,touch:nodes['#touch'],read:()=>({...input.sample()}),
    pause(){active=false;input.release()},
    resume(){active=true;input.activate(false)}}
}

test('radial centers reject drift and preserve analog direction, precision and full reach',t=>{
  const {read,pad}=fixture(t)
  pad.axes=[.12,-.11,.08,.1]
  const rest=read()
  assert.deepEqual([rest.strafe,rest.forward,rest.yaw,rest.pitch],[0,0,0,-.045])
  pad.axes=[.3,-.4,.3,-.2]
  const mid=read()
  assert.ok(Math.abs(mid.strafe-.24)<1e-6 && Math.abs(mid.forward-.32)<1e-6)
  assert.ok(mid.yaw<0 && mid.yaw>-.01 && mid.pitch>rest.pitch)
  pad.axes=[.96,-.96,1,-1]
  const full=read()
  assert.ok(Math.abs(Math.hypot(full.strafe,full.forward)-1)<1e-6)
  assert.equal(full.strafe,full.forward)
  assert.equal(full.sprint,false)
  for(let i=0;i<120;i++) read()
  assert.equal(read().pitch,.96)
  pad.axes=[NaN,0,Infinity,-1]
  const bad=read()
  assert.ok(Number.isFinite(bad.yaw) && bad.forward===0 && bad.strafe===0)
})

test('aim slows the right stick on its first tick and noisy triggers have hysteresis',t=>{
  const {read,pad}=fixture(t)
  pad.axes[2]=1
  const hip=read()
  pad.buttons[6].value=.32
  pad.buttons[7].value=.23
  const ads=read()
  assert.equal(ads.aim,true)
  assert.equal(ads.fire,false)
  assert.ok(Math.abs((ads.yaw-hip.yaw)/hip.yaw-.54)<1e-6)
  pad.buttons[7].value=.35
  assert.equal(read().fire,true)
  pad.buttons[6].value=pad.buttons[7].value=.18
  const held=read()
  assert.ok(held.aim && held.fire)
  pad.buttons[6].value=pad.buttons[7].value=.10
  const up=read()
  assert.ok(!up.aim && !up.fire)
})

test('jump, crouch and sprint hold while single actions and swaps need a fresh edge',t=>{
  const {read,pad}=fixture(t)
  pad.hold(0,1,2,3,4,5,8,10,11,12,13)
  const first=read(), held=read()
  for(const name of ['jump','crouch','sprint']) assert.ok(first[name] && held[name],name)
  for(const name of ['mantle','reload','dash','pulse','melee','repair','upgrade']) {
    assert.ok(first[name] && !held[name],name)
  }
  assert.equal(held.weapon,1)
  assert.equal(held.side,-1)
  pad.hold()
  assert.equal(read().jump,false)
  pad.hold(0,2,3,8)
  const again=read()
  assert.ok(again.jump && again.mantle && again.reload)
  assert.equal(again.weapon,2)
  assert.equal(again.side,1)
})

test('defense previews commit on release once, cancel on aim, and reject ambiguous directions',t=>{
  const {read,pad,key}=fixture(t)
  for(const id of [0,1]){
    pad.hold(14+id)
    assert.equal(read().preview,id)
    assert.equal(read().build,false)
    pad.hold()
    const place=read()
    assert.equal(place.build,id===0)
    assert.equal(place.turret,id===1)
    assert.equal(place.preview,-1)
    const next=read()
    assert.ok(!next.turret && !next.build)
  }
  pad.hold(15)
  read()
  pad.hold(6,15)
  assert.equal(read().preview,-1)
  pad.hold()
  assert.equal(read().turret,false)
  pad.hold(14)
  read()
  key('KeyZ')
  key('KeyZ',false)
  pad.hold()
  assert.equal(read().build,false)
  pad.hold(14,15)
  assert.equal(read().preview,-1)
  pad.hold()
  const idle=read()
  assert.ok(!idle.build && !idle.turret)
})

test('disconnect and immediate replacement cancel pad actions without losing other input',t=>{
  const {read,pad,key,win,list,stick}=fixture(t)
  pad.hold(7,14)
  pad.axes[1]=-1
  const armed=read()
  assert.ok(armed.fire && armed.forward===1 && armed.preview===0)
  key('KeyD')
  list[0]=null
  const lost=read()
  assert.ok(!lost.fire && !lost.build && lost.preview===-1)
  assert.equal(lost.forward,0)
  assert.equal(lost.strafe,1)
  list[0]=pad
  assert.equal(read().preview,-1)
  pad.hold()
  assert.equal(read().build,false)
  pad.hold(15)
  assert.equal(read().preview,1)
  win.send('gamepaddisconnected',{gamepad:pad})
  list[0]=gamepad()
  assert.equal(read().turret,false)
  key('KeyD',false)
  win.send('pointerdown',{pointerId:8,pointerType:'touch',target:stick,clientX:50,clientY:10})
  assert.equal(read().forward,1)
  win.send('pointerup',{pointerId:8})
  assert.equal(read().forward,0)
})

test('unsupported, sparse or permission-blocked pads do not interfere with keyboard controls',t=>{
  const {read,pad,key,nav,list}=fixture(t)
  pad.mapping=''
  pad.axes[1]=-1
  pad.hold(2,7)
  assert.ok(!read().fire && read().forward===0)
  const second=gamepad(2)
  list.push(null,second)
  read()
  second.hold(7,15)
  assert.equal(read().preview,1)
  let calls=0
  nav.getGamepads=()=>{
    calls++
    throw new DOMException('Access denied','SecurityError')
  }
  const denied=read()
  assert.ok(!denied.turret && !denied.fire && denied.preview===-1)
  read()
  assert.equal(calls,1)
  delete nav.getGamepads
  key('KeyF')
  key('KeyW')
  key('KeyT')
  const keyboard=read()
  assert.ok(keyboard.fire && keyboard.forward===1 && keyboard.preview===1)
  key('KeyT',false)
  assert.equal(read().turret,true)
})

test('Menu is edge triggered across pause and resume, with held actions disarmed',t=>{
  const {input,read,pad,resume}=fixture(t)
  pad.hold(7,14)
  assert.equal(read().preview,0)
  pad.hold(7,9,14)
  const paused=read()
  assert.ok(!paused.fire && !paused.build && paused.preview===-1)
  assert.equal(input.menu(),false)
  pad.hold(7,14)
  assert.equal(input.menu(),false)
  pad.hold(7,9,14)
  assert.equal(input.menu(),true)
  assert.equal(input.menu(),false)
  resume()
  const resumed=read()
  assert.ok(!resumed.fire && resumed.preview===-1)
  pad.hold()
  assert.equal(read().build,false)
  pad.hold(7)
  assert.equal(read().fire,true)
})

test('rumble is optional, respects comfort mode and tolerates rejected effects',async t=>{
  const {input,read,pad}=fixture(t)
  const effects=[]
  pad.vibrationActuator={playEffect:(type,detail)=>{effects.push({type,...detail})}}
  input.feedback({type:'hurt'},false)
  pad.hold(7)
  read()
  input.feedback({type:'slam'},true)
  input.feedback({type:'shot',kind:3},false)
  assert.equal(effects.length,0)
  input.feedback({type:'shot',kind:0},false)
  input.feedback({type:'slam'},false)
  assert.equal(effects[0].type,'dual-rumble')
  assert.ok(effects[1].strongMagnitude>effects[0].strongMagnitude)
  pad.vibrationActuator.playEffect=()=>Promise.reject(new Error('Unavailable'))
  input.feedback({type:'kick'},false)
  await Promise.resolve()
  pad.vibrationActuator.playEffect=()=>{throw new Error('Denied')}
  input.feedback({type:'hurt'},false)
  delete pad.vibrationActuator
  input.feedback({type:'shot',kind:0,headshot:true},false)
})

test('a missing browser API leaves mouse, keyboard and touch gestures usable',t=>{
  const {input,nav,read,key,win}=fixture(t)
  delete nav.getGamepads
  input.activate(false)
  win.send('mousemove',{buttons:1,movementX:12,movementY:-4})
  key('KeyV')
  win.send('pointerdown',{pointerId:2,pointerType:'touch',target:{dataset:{key:'Fire'}}})
  const active=read()
  assert.ok(active.yaw<0 && active.pitch>-.045 && active.fire)
  assert.equal(active.side,-1)
  win.send('pointercancel',{pointerId:2})
  assert.equal(read().fire,false)
})

test('keyboard actions follow rebinds, preserve both shift keys and keep touch independent',t=>{
  const {input,read,key,win,canvas}=fixture(t)
  const cfg=preferences()
  remap(cfg.keys,'KeyW','KeyF')
  remap(cfg.keys,'KeyB','KeyN')
  remap(cfg.keys,'KeyP','KeyO')
  input.configure(cfg)
  assert.equal(input.state.labels.KeyW,'F')
  key('KeyF')
  assert.equal(read().forward,1)
  assert.equal(read().fire,false)
  key('KeyF',false)
  key('KeyW')
  assert.equal(read().fire,true)
  canvas.send('mousedown',{button:0})
  key('KeyW',false)
  assert.ok(read().fire)
  win.send('mouseup',{button:0})
  assert.ok(!read().fire)
  key('ShiftLeft')
  key('ShiftRight')
  key('ShiftLeft',false)
  assert.ok(read().sprint)
  key('ShiftRight',false)
  assert.ok(!read().sprint)
  key('KeyN')
  assert.equal(read().preview,0)
  win.send('pointerdown',{pointerId:2,pointerType:'touch',target:{dataset:{key:'KeyB'}}})
  key('KeyN',false)
  assert.equal(read().preview,0)
  win.send('pointerup',{pointerId:2})
  assert.equal(read().build,true)
  assert.equal(read().build,false)
  key('KeyP')
  key('KeyF')
  assert.equal(read().forward,1)
  key('KeyO')
  assert.equal(read().forward,0)
})

test('every default keyboard action reaches the combat state',t=>{
  const {input,read,key,win}=fixture(t)
  for(const [code,action] of Object.entries({KeyF:'fire',KeyZ:'aim',KeyH:'mantle',KeyC:'crouch',
    KeyX:'dash',KeyR:'reload',KeyE:'melee',KeyQ:'pulse',KeyU:'upgrade',KeyG:'repair',Space:'jump'})) {
    key(code)
    key(code,false)
    assert.ok(read()[action],code)
    assert.ok(!read()[action],code)
  }
  for(const [code,axis,value] of [['KeyA','strafe',-1],['KeyD','strafe',1],['KeyW','forward',1],['KeyS','forward',-1]]) {
    key(code)
    assert.equal(read()[axis],value)
    key(code,false)
    assert.equal(read()[axis],0)
  }
  for(const code of ['Digit3','Digit1','Digit2']){
    key(code)
    assert.equal(read().weapon,Number(code[5])-1)
    key(code,false)
  }
  key('KeyY')
  assert.equal(read().weapon,2)
  win.send('wheel',{deltaY:3})
  assert.equal(read().weapon,0)
  key('KeyT')
  assert.equal(read().preview,1)
  key('KeyT',false)
  assert.ok(read().turret)
  key('KeyV')
  assert.equal(read().side,-1)
  key('F3')
  assert.equal(input.state.debug,true)
})

test('a tap between Blood ticks survives until exactly one sample, including a remapped pad',t=>{
  const {input,pad,key}=fixture(t)
  const cfg=preferences()
  remap(cfg.pad,4,7)
  input.configure(cfg)
  assert.equal(input.state.padLabels.KeyX,'RT')
  pad.hold(7)
  key('KeyQ')
  input.frame(1/144)
  pad.hold()
  key('KeyQ',false)
  input.frame(1/144)
  const first=input.sample(true)
  assert.ok(first.dash && first.pulse && !first.fire)
  const second=input.sample(true)
  assert.ok(!second.dash && !second.pulse && !second.fire)
  pad.hold(4)
  assert.equal(input.sample().fire,true)
})

test('stick and arrow look speed are independent of display refresh, with inversion and dead zone',t=>{
  const {input,key,pad}=fixture(t)
  key('ArrowRight')
  pad.axes[2]=.76
  let goal
  for(const hz of [30,60,120,144,240]) {
    input.state.yaw=0
    for(let i=0;i<hz;i++) input.frame(1/hz)
    goal??=input.state.yaw
    assert.ok(Math.abs(input.state.yaw-goal)<1e-9)
  }
  input.configure(preferences({invert:true,deadzone:28}))
  pad.axes[3]=.25
  pad.axes[2]=0
  assert.equal(input.sample().pitch,-.045)
  key('ArrowUp')
  assert.ok(input.sample().pitch<-.045)
})

test('active device selection, reconnection and hot replacement disarm held controls',t=>{
  let pauses=0
  const {input,list,pad,read}=fixture(t,{disconnect(){pauses++;input.release()}})
  const second=gamepad(1)
  list.push(second)
  second.hold(7)
  input.controller.choose(1)
  assert.equal(input.controller.pad.id,'Test 1')
  assert.ok(!read().fire)
  second.hold()
  read()
  second.hold(7)
  assert.ok(read().fire)
  pad.hold(7)
  list[1]=null
  assert.equal(read().fire,false)
  assert.equal(pauses,1)
  assert.equal(input.controller.pad.index,0)
  assert.equal(read().fire,false)
})

test('an active disconnect pauses once and a replacement updates the menu without firing or resuming',t=>{
  let lost=0,restored=0
  const {input,list,pad,read,pause,resume}=fixture(t,{
    disconnect(){lost++;pause()},
    reconnect(){restored++}
  })
  pad.hold(7)
  assert.ok(read().fire)
  list[0]=null
  assert.ok(!read().fire)
  assert.equal(lost,1)
  assert.equal(input.menu(),false)
  assert.equal(restored,0)
  list[0]=pad
  assert.equal(input.menu(),false)
  assert.equal(input.menu(),false)
  assert.equal(restored,1)
  resume()
  assert.equal(read().fire,false)
})

test('prompts follow a changed device and manual selection without changing its button positions',t=>{
  const {input,pad,read}=fixture(t)
  assert.equal(read().padLabels.KeyF,'RT')
  pad.id='Wireless Controller (STANDARD GAMEPAD Vendor: 054c)'
  assert.equal(read().padLabels.KeyF,'R2')
  assert.equal(read().padLabels.Space,'×')
  input.configure(preferences({prompts:'bayx'}))
  pad.hold(0,7)
  const active=read()
  assert.equal(active.padLabels.Space,'B')
  assert.equal(active.padLabels.KeyF,'ZR')
  assert.ok(active.fire && active.jump)
})

test('hybrid screen controls yield to the active pad and return on the next touch',t=>{
  const {read,pad,touch,win,stick}=fixture(t)
  const contact={pointerId:1,pointerType:'touch',target:stick,clientX:50,clientY:10}
  win.send('pointerdown',contact)
  assert.equal(read().forward,1)
  assert.equal(touch.hidden,false)
  win.send('pointerup',contact)
  pad.hold(7)
  assert.equal(read().fire,true)
  assert.equal(touch.hidden,true)
  pad.hold()
  win.send('pointerdown',contact)
  assert.equal(read().coarse,true)
  assert.equal(touch.hidden,false)
})

test('a delayed pointer lock after pause is released so the menu remains usable',t=>{
  const {doc,canvas,pause}=fixture(t)
  let exits=0
  doc.exitPointerLock=()=>{exits++}
  pause()
  doc.pointerLockElement=canvas
  doc.send('pointerlockchange')
  assert.equal(exits,1)
})
