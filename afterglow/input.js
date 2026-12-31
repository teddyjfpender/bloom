import { bindings, buttonNames, keyName, physicalKey, preferences } from './preferences.js'

// Browser standard layout in Gamepad.buttons order. Only devices with
// the standard mapping have reliable labels and axis assignments.
const [A,B,X,Y,LB,RB,LT,RT,VIEW,MENU,L3,R3,UP,DOWN,LEFT,RIGHT] =
  Array.from({length:16},(_,i)=>1<<i)
const buildButtons = LEFT|RIGHT

// Some browsers hand over a PlayStation pad unsorted. Read it in the standard
// order: buttons as 0 to 1, axes as left x, left y, right x, right y. Any
// other device without the standard mapping has no reliable layout.
export function readPad(p) {
  if(!p?.axes || !p.buttons) return null
  const value=b=>typeof b==='number'?b:b?.pressed?Math.max(1,b.value||0):b?.value??0
  const b=Array.from(p.buttons,value)
  if(p.mapping==='standard') return p.axes.length>=4 && b.length>=16 ? {axes:p.axes.slice(0,4),buttons:b} : null
  if(!/054c|dualsense|dualshock|wireless controller/i.test(p.id) || p.axes.length<6 || b.length<12) return null
  // The d-pad is one axis that steps clockwise from up. At rest it is above 1.
  const hat=p.axes[9], way=hat===undefined || hat>1.1 ? -1 : Math.round((hat+1)*3.5)
  const on=(...list)=>list.includes(way)?1:0
  return {
    axes:[p.axes[0],p.axes[1],p.axes[2],p.axes[5]],
    buttons:[b[1],b[2],b[0],b[3],...b.slice(4,12),on(7,0,1),on(3,4,5),on(5,6,7),on(1,2,3)]
  }
}

// Remove the inner circle, then remap the remaining travel to the full
// range. The right stick has a shallow response around the sight line.
function stickGain(x,y,camera,deadzone) {
  const r = Math.hypot(x,y), zone = camera ? deadzone : deadzone+.04
  if (!Number.isFinite(r) || r<=zone) return 0
  const v = Math.min(1,(r-zone)/(.98-zone))
  return (camera ? v*(.3+.7*v) : v)/r
}

const rumble = {
  shot:[36,.06,.27], heavy:[65,.24,.39], hurt:[105,.36,.21],
  kick:[73,.25,.45], slam:[134,.56,.44], headshot:[52,.18,.39]
}

function standardPad() {
  let device, previous=0, suppressed=0, recent=0
  let disconnected=false, denied=false, selected=-1
  let deadzone
  const physical=new Uint16Array(16)
  function configure(options) {
    for(let i=0;i<16;i++) physical[options.pad[i]]=1<<i
    deadzone=options.deadzone*.01
  }
  const pad = { id:'',index:-1,status:'waiting',raw:0,edge:0,held:0, pressed:0, changed:false, x:0, y:0, dx:0, dy:0 }

  function supported(p) {
    return p && p.connected!==false && readPad(p)
  }

  function devices() {
    if (denied) return
    try {
      return globalThis.navigator?.getGamepads?.()
    } catch (error) {
      denied=error?.name==='SecurityError'
    }
  }

  function find() {
    const list=devices()
    if(!list) {
      pad.status=denied?'blocked':'unavailable'
      return null
    }
    pad.status='connected'
    if(supported(list[selected])) return list[selected]
    if(device && supported(list[device.index])) return list[device.index]
    let unknown=false
    for(const p of list) {
      if(supported(p)) return p
      if(p?.connected!==false && p) unknown=true
    }
    pad.status=unknown?'unsupported':'waiting'
    return null
  }

  function choose(index=-1) {
    selected=index
    device=null
    disconnected=true
    poll(true)
  }

  function testRumble() {
    try {
      const result=device?.vibrationActuator?.playEffect?.('dual-rumble',
        {duration:200,strongMagnitude:.36,weakMagnitude:.4})
      return result ? Promise.resolve(result).then(v=>v!=='preempted',()=>false) : Promise.resolve(false)
    } catch { return Promise.resolve(false) }
  }

  function poll(sync=false,seconds=1/60) {
    if (sync) denied=false
    const next=find()
    pad.changed=disconnected || next?.index!==device?.index || next?.id!==device?.id
    disconnected=false
    if (pad.changed || sync) previous=recent=0
    device=next
    pad.index=next?.index ?? -1
    pad.id=next?.id || ''
    pad.raw=pad.edge=pad.held=pad.pressed=pad.x=pad.y=pad.dx=pad.dy=0
    if (!next) return
    let mask=0
    const now=readPad(next)
    for(let i=0;i<16;i++) {
      const value=now.buttons[i], bit=1<<i
      // Separate press and release levels stop noisy triggers chattering.
      const threshold=bit===LT || bit===RT ? (previous & bit ? .14 : .27) : .5
      if (value>=threshold) mask |= bit
    }
    // On a hot plug or resume, held buttons must go neutral first. A
    // Start press can itself be what first exposes a pad to the browser.
    if (sync || pad.changed) suppressed=sync ? mask : mask & ~MENU
    suppressed &= mask
    pad.raw=mask & ~suppressed
    pad.edge=pad.raw & ~previous
    for(let bits=pad.raw;bits;bits&=bits-1) {
      const i=31-Math.clz32(bits & -bits)
      pad.held|=physical[i]
      if(pad.edge & (1<<i)) pad.pressed|=physical[i]
    }
    previous=mask
    if (sync) return

    const [x,y,u,v]=now.axes
    const move=stickGain(x,y,false,deadzone), turn=stickGain(u,v,true,deadzone)
    if (move) { pad.x=x*move; pad.y=-y*move }
    if (turn) { pad.dx=u*turn; pad.dy=v*turn }
    // Rumble only when this pad was used in the last 1.5 s of play.
    if (move || turn || pad.held) recent=1.5
    else if (recent) recent=Math.max(0,recent-seconds)
  }

  function feedback(event,steady) {
    if (steady || !recent || !device) return
    let type=event.type
    if (type==='shot') {
      if (event.kind===3) return // Automatic sentry
      if (event.headshot) type='headshot'
      else if (event.kind) type='heavy'
    }
    const effect=rumble[type]
    if (!effect) return
    const [duration,strongMagnitude,weakMagnitude]=effect
    try {
      device.vibrationActuator?.playEffect?.('dual-rumble',
        {duration,strongMagnitude,weakMagnitude})?.catch(()=>{})
    } catch {}
  }

  addEventListener('gamepadconnected',()=>{denied=false})
  addEventListener('gamepaddisconnected',e=>{
    if (device && device.index===e.gamepad?.index) {
      device=null
      previous=recent=0
      disconnected=true
    }
  })
  return { pad, poll, feedback, configure, choose, testRumble, list:()=>Array.from(devices()??[]).filter(supported) }
}

// Pointer lock is optional. Dragging, keyboard aiming and touch remain
// available when a browser blocks capture, or the game is embedded.
export function controls(canvas, pause, playing, options=preferences(), hooks={}) {
  const controller=standardPad()
  const { pad, feedback } = controller
  const codes=new Map(), keysDown=new Map(), labels={}, padLabels={}
  const held = new Set(), tapped = new Set(), fingers = new Map()
  const coarse = matchMedia('(pointer:coarse)').matches
  const stick = document.querySelector('#stick'), knob = stick.firstElementChild
  const touch = document.querySelector('#touch')
  let x = 0, y = 0, lookId, moveId, mouseX, mouseY, captured = false
  let waitingForPad=false
  let placement = -1, place = -1, padBuild = 0, pending=0
  const state = { preview:-1, yaw:0, pitch:-.045, side:1, weapon:0, aim:false, debug:false, coarse }

  let labelledDevice
  function labelPad() {
    labelledDevice=pad.id
    const names=buttonNames(options.prompts,pad.id)
    for(const [key,,button] of bindings) {
      if(button!==undefined) padLabels[key]=names[options.pad[button]]
    }
    state.bindingVersion=(state.bindingVersion||0)+1
  }
  function poll(sync,dt) {
    controller.poll(sync,dt)
    if(pad.id!==labelledDevice) labelPad()
  }
  function configure(config) {
    options=config
    controller.configure(config)
    codes.clear()
    for(const [key] of bindings) {
      const code=config.keys[key]
      codes.set(code,key)
      labels[key]=keyName(code)
    }
    labelPad()
    state.debug=config.debug
    state.labels=labels
    state.padLabels=padLabels
  }
  configure(options)
  function reset() {
    placement = place = state.preview = -1
    keysDown.clear()
    held.clear()
    tapped.clear()
    fingers.clear()
    moveId = lookId = undefined
    knob.style.transform = ''
    x = y = 0
    pending = padBuild = 0
    poll(true)
    Object.assign(state,{forward:0,strafe:0,sprint:false,jump:false,mantle:false,crouch:false,
      fire:false,aim:false,reload:false,build:false,turret:false,repair:false,pulse:false,
      dash:false,melee:false,upgrade:false})
  }
  function press(code) {
    state.gamepad=false
    if (code === 'KeyB' || code === 'KeyT') {
      padBuild=0
      placement = code === 'KeyB' ? 0 : 1
    }
    if (code === 'Aim' || code === 'KeyZ') {
      padBuild=0
      placement=place=-1
    }
    if (code === 'next') state.weapon = (state.weapon+1)%3
    if (code === 'KeyV') state.side *= -1
    if (/^Digit[123]$/.test(code)) state.weapon = Number(code[5])-1
    if (code === 'F3') {
      options.debug=state.debug=!state.debug
      hooks.debug?.(state.debug)
    }
    held.add(code)
    tapped.add(code)
  }
  function releaseKey(code,cancel=false) {
    if (placement>=0 && code === (placement===0?'KeyB':'KeyT')) {
      if (!cancel) place=placement
      placement=-1
    }
    held.delete(code)
  }
  function look(dx,dy,speed) {
    const k = speed * (state.aim ? options.ads*.01 : 1)
    state.yaw -= dx*k
    state.pitch = Math.max(-1.12, Math.min(.96, state.pitch-dy*k*(options.invert?-1:1)))
  }
  function capture() {
    if (!state.coarse && !state.gamepad && !document.pointerLockElement) {
      try { canvas.requestPointerLock?.()?.catch(() => {}) } catch {}
    }
  }
  document.addEventListener('pointerlockchange', () => {
    const was = captured
    captured = document.pointerLockElement === canvas
    if (captured && !playing()) document.exitPointerLock()
    if (was && !captured && playing()) pause()
  })
  addEventListener('blur', pause)
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause() })
  addEventListener('keydown', e => {
    if (e.defaultPrevented || e.isComposing || e.metaKey || e.altKey || e.ctrlKey) return
    const action=codes.get(physicalKey(e.code))
    if (!playing()) {
      state.gamepad=false
      // Leave native button activation and text entry alone, even if
      // Space or Enter has been assigned to pause.
      if(e.target?.tagName==='INPUT' || ((e.code==='Space' || e.code==='Enter') && e.target?.tagName==='BUTTON')) return
      if(!e.repeat && action==='KeyP') hooks.resume?.(e)
      return
    }
    if (action==='KeyP' || e.code==='Escape') {
      e.preventDefault()
      if(!e.repeat) pause()
      return
    }
    if(!action) return
    e.preventDefault()
    if (!e.repeat && !keysDown.has(e.code)) {
      keysDown.set(e.code,action)
      if(!held.has(action)) press(action)
    }
  })
  addEventListener('keyup', e => {
    const action=keysDown.get(e.code)
    if(!action) return
    keysDown.delete(e.code)
    for(const other of keysDown.values()) if(other===action) return
    for(const other of fingers.values()) if(other===action) return
    releaseKey(action)
  })
  canvas.addEventListener('contextmenu', e => e.preventDefault())
  canvas.addEventListener('mousedown', e => {
    if (!playing() || state.coarse || e.sourceCapabilities?.firesTouchEvents) return
    state.gamepad=false
    capture()
    if (e.button === 0) press('Fire')
    if (e.button === 2) press('Aim')
  })
  addEventListener('mouseup', e => {
    if(e.button===0 || e.button===2) held.delete(e.button===2?'Aim':'Fire')
  })
  addEventListener('mousemove', e => {
    if (playing() && (captured || e.buttons)) {
      state.gamepad=false
      look(e.movementX, e.movementY, .0025*options.mouse*.01)
    }
  })
  addEventListener('wheel', e => {
    if (playing() && e.deltaY && !e.ctrlKey && !e.metaKey) {
      state.gamepad=false
      state.weapon = (state.weapon + Math.sign(e.deltaY)+3)%3
    }
  })
  // Hide the touchscreen controls when playing with a pad or a mouse
  // on a hybrid device. A touch brings them back without pausing.
  function touchMode(enabled) {
    state.coarse=enabled
    touch.hidden=!enabled || !playing()
  }
  document.querySelector('#hold').onclick = pause
  addEventListener('pointerdown', e => {
    state.gamepad=false
    touchMode(e.pointerType!=='mouse')
    if (!playing() || e.pointerType==='mouse' || e.target.closest?.('#hold')) return
    const key = e.target.dataset.key
    if (key) {
      fingers.set(e.pointerId,key)
      if(!held.has(key)) press(key)
    } else if (stick.contains(e.target) || e.clientX < innerWidth*.36) {
      state.gamepad=false
      moveId = e.pointerId
      move(e)
    } else {
      state.gamepad=false
      lookId = e.pointerId
      mouseX = e.clientX
      mouseY = e.clientY
    }
  })
  function move(e) {
    if (e.pointerId === moveId) {
      const {left, top, width} = stick.getBoundingClientRect()
      const radius = width*.36
      x = (e.clientX-left-width*.5)/radius
      y = (top+width*.5-e.clientY)/radius
      const norm = Math.max(1,Math.hypot(x,y))
      x /= norm
      y /= norm
      knob.style.transform = 'translate('+x*radius+'px,'+(-y*radius)+'px)'
    } else if (e.pointerId === lookId) {
      look(e.clientX-mouseX, e.clientY-mouseY, 3.6*options.mouse*.01/Math.max(480,innerWidth))
      mouseX = e.clientX
      mouseY = e.clientY
    }
  }
  function up(e) {
    if (e.pointerId === moveId) { moveId = undefined; knob.style.transform = ''; x = y = 0 }
    if (e.pointerId === lookId) lookId = undefined
    const key=fingers.get(e.pointerId)
    if(!key) return
    fingers.delete(e.pointerId)
    for(const other of fingers.values()) if(other===key) return
    for(const other of keysDown.values()) if(other===key) return
    releaseKey(key,e.type==='pointercancel')
  }
  addEventListener('pointermove',move)
  addEventListener('pointerup',up)
  addEventListener('pointercancel',up)
  const down = (code,button=0) => held.has(code) || tapped.has(code) || !!((pad.held | pending) & button)
  // Blood detects keyboard edges and supports holding melee. The pad
  // supplies a fresh press for context actions such as vault or repair.
  const action = (code,button) => down(code) || !!(pending & button)

  function menu() {
    if (playing()) return false
    poll()
    if(waitingForPad && pad.index>=0) {
      waitingForPad=false
      hooks.reconnect?.()
    }
    if(pad.changed) state.gamepad=false
    if(pad.edge || pad.x || pad.y) state.gamepad=true
    if(!document.hidden && hooks.navigate?.(pad,controller)) return false
    if(!(pad.pressed & MENU) || document.hidden) return false
    state.gamepad=true
    return true
  }

  // Integrate aim at the display rate. Button edges accumulate until the
  // next fixed Blood tick, including a tap shorter than 1/60 second.
  function frame(dt) {
    if(!playing()) return
    poll(false,dt)
    if(pad.changed) {
      pending=padBuild=0
      if(state.gamepad && hooks.disconnect) {
        state.gamepad=false
        waitingForPad=true
        hooks.disconnect()
        return
      }
      state.gamepad=false
    }
    if(pad.pressed || pad.x || pad.y || pad.dx || pad.dy) {
      state.gamepad=true
      if(state.coarse && !fingers.size && moveId===undefined && lookId===undefined) touchMode(false)
    }
    if(pad.pressed & MENU) {
      pause()
      return
    }
    pending |= pad.pressed
    if(pad.pressed & VIEW) state.side *= -1
    if(pad.pressed & Y) state.weapon=(state.weapon+1)%3
    state.aim = down('Aim',LT) || down('KeyZ')
    const scale=dt*60
    // Arrow taps get one display interval, even on a tickless frame.
    look(down('ArrowRight')-down('ArrowLeft'),down('ArrowDown')-down('ArrowUp'),.035*scale)
    if(pad.dx || pad.dy) look(pad.dx,.78*pad.dy,.058*options.stickSpeed*.01*scale)

    if(state.aim) { padBuild=0; placement=place=-1 }
    else if(pad.pressed & buildButtons) {
      const side=pad.held & buildButtons
      padBuild=side===buildButtons ? 0 : side
      placement=place=-1
    }
    if(padBuild && !(pad.held & padBuild)) {
      place=padBuild===LEFT ? 0 : 1
      padBuild=0
    }
    state.preview = padBuild ? (padBuild===LEFT ? 0 : 1) : placement
  }

  function sample(polled=false) {
    if(!polled) frame(1/60)
    if(!playing()) return state
    state.forward = y + down('KeyW')-down('KeyS') + pad.y
    state.strafe = x + down('KeyD')-down('KeyA') + pad.x
    state.sprint = down('ShiftLeft',L3) || Math.hypot(x,y)>.93
    state.jump = down('Space',A)
    state.mantle = action('KeyH',A)
    state.crouch = down('KeyC',B)
    state.fire = down('Fire',RT) || down('KeyF')
    state.reload = action('KeyR',X)
    state.build = place===0
    state.turret = place===1
    state.repair = action('KeyG',UP)
    place = -1
    state.pulse = action('KeyQ',RB)
    state.dash = action('KeyX',LB)
    state.melee = action('KeyE',R3)
    state.upgrade = action('KeyU',DOWN)
    tapped.clear()
    pending=0
    return state
  }

  function activate(restart) {
    reset()
    waitingForPad=false
    if (restart) Object.assign(state,{yaw:0,pitch:-.045,side:1,weapon:0})
    touchMode(!state.gamepad && state.coarse)
    capture()
  }
  function release() {
    reset()
    touch.hidden = true
    captured=false
    if (document.pointerLockElement) document.exitPointerLock()
  }
  return { state, frame, sample, activate, release, menu, feedback, controller, configure }
}
