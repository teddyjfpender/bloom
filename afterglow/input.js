// Browser standard layout in Gamepad.buttons order. Only devices with
// the standard mapping have reliable labels and axis assignments.
const [A,B,X,Y,LB,RB,LT,RT,VIEW,MENU,L3,R3,UP,DOWN,LEFT,RIGHT] =
  Array.from({length:16},(_,i)=>1<<i)
const buildButtons = LEFT|RIGHT

// Remove the inner circle, then remap the remaining travel to the full
// range. The right stick has a shallow response around the sight line.
function stickGain(x,y,camera) {
  const r = Math.hypot(x,y), zone = camera ? .14 : .18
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
  let disconnected=false, denied=false
  const pad = { held:0, pressed:0, changed:false, x:0, y:0, dx:0, dy:0 }

  function supported(p) {
    return p && p.connected!==false && p.mapping==='standard' &&
      p.axes?.length>=4 && p.buttons?.length>=16
  }

  function find() {
    // Embedded pages may deny access, even if getGamepads is present.
    // Retry on activation instead of raising an exception every tick.
    if (denied) return null
    try {
      const list=globalThis.navigator?.getGamepads?.()
      if (list) {
        if (device && supported(list[device.index])) return list[device.index]
        for (const p of list) if (supported(p)) return p
      }
    } catch (error) {
      denied=error?.name==='SecurityError'
    }
    return null
  }

  function poll(sync=false) {
    if (sync) denied=false
    const next=find()
    pad.changed=disconnected || next?.index!==device?.index || next?.id!==device?.id
    disconnected=false
    if (pad.changed || sync) previous=recent=0
    device=next
    pad.held=pad.pressed=pad.x=pad.y=pad.dx=pad.dy=0
    if (!next) return
    let mask=0
    for(let i=0;i<16;i++) {
      const b=next.buttons[i], bit=1<<i
      // Separate press and release levels stop noisy triggers chattering.
      const threshold=bit===LT || bit===RT ? (previous & bit ? .14 : .27) : .5
      if (b?.pressed || b?.value>=threshold) mask |= bit
    }
    // On a hot plug or resume, held buttons must go neutral first. A
    // Start press can itself be what first exposes a pad to the browser.
    if (sync || pad.changed) suppressed=sync ? mask : mask & ~MENU
    suppressed &= mask
    pad.held=mask & ~suppressed
    pad.pressed=pad.held & ~previous
    previous=mask
    if (sync) return

    const [x,y,u,v]=next.axes
    const move=stickGain(x,y,false), turn=stickGain(u,v,true)
    if (move) { pad.x=x*move; pad.y=-y*move }
    if (turn) { pad.dx=u*turn; pad.dy=v*turn }
    // Rumble only when this pad was used in the last 1.5 s of play.
    if (move || turn || pad.held) recent=90
    else if (recent) recent--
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

  addEventListener('gamepaddisconnected',e=>{
    if (device && device.index===e.gamepad?.index) {
      device=null
      previous=recent=0
      disconnected=true
    }
  })
  return { pad, poll, feedback }
}

// Pointer lock is optional. Dragging, keyboard aiming and touch remain
// available when a browser blocks capture, or the game is embedded.
export function controls(canvas, pause, playing) {
  const { pad, poll, feedback } = standardPad()
  const held = new Set(), tapped = new Set(), fingers = new Map()
  const coarse = matchMedia('(pointer:coarse)').matches
  const stick = document.querySelector('#stick'), knob = stick.firstElementChild
  let x = 0, y = 0, lookId, moveId, mouseX, mouseY, captured = false
  let placement = -1, place = -1, padBuild = 0
  const state = { preview:-1, yaw:0, pitch:-.045, side:1, weapon:0, aim:false, debug:false, coarse }

  function reset() {
    placement = place = state.preview = -1
    held.clear()
    tapped.clear()
    fingers.clear()
    moveId = lookId = undefined
    knob.style.transform = ''
    x = y = 0
    padBuild = 0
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
    if (code === 'F3') state.debug = !state.debug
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
    const k = speed * (state.aim ? .54 : 1)
    state.yaw -= dx*k
    state.pitch = Math.max(-1.12, Math.min(.96, state.pitch-dy*k))
  }
  function capture() {
    if (!coarse && !document.pointerLockElement) {
      try { canvas.requestPointerLock?.()?.catch(() => {}) } catch {}
    }
  }
  document.addEventListener('pointerlockchange', () => {
    const was = captured
    captured = document.pointerLockElement === canvas
    if (was && !captured && playing()) pause()
  })
  addEventListener('blur', pause)
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause() })
  addEventListener('keydown', e => {
    if (!playing() || e.metaKey || e.altKey || e.ctrlKey) return
    if (e.code === 'KeyP' || e.code === 'Escape') { pause(); return }
    if (!/^(Key[WASDFRCQZBTVEXUGH]|Arrow\w+|Space|Shift(Left|Right)|Digit[123]|F3)$/.test(e.code)) return
    e.preventDefault()
    if (!e.repeat) press(e.code)
  })
  addEventListener('keyup', e => releaseKey(e.code))
  canvas.addEventListener('contextmenu', e => e.preventDefault())
  canvas.addEventListener('mousedown', e => {
    if (!playing() || coarse) return
    capture()
    if (e.button === 0) press('Fire')
    if (e.button === 2) press('Aim')
  })
  addEventListener('mouseup', e => held.delete(e.button === 2 ? 'Aim' : 'Fire'))
  addEventListener('mousemove', e => {
    if (playing() && (captured || e.buttons)) look(e.movementX, e.movementY, .0025)
  })
  addEventListener('wheel', e => {
    if (playing()) state.weapon = (state.weapon + Math.sign(e.deltaY)+3)%3
  })
  const touch = document.querySelector('#touch')
  document.querySelector('#hold').onclick = pause
  addEventListener('pointerdown', e => {
    if (!playing() || e.pointerType === 'mouse') return
    const key = e.target.dataset.key
    if (key) {
      fingers.set(e.pointerId,key)
      press(key)
    } else if (stick.contains(e.target) || e.clientX < innerWidth*.36) {
      moveId = e.pointerId
      move(e)
    } else {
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
      look(e.clientX-mouseX, e.clientY-mouseY, 3.6/Math.max(480,innerWidth))
      mouseX = e.clientX
      mouseY = e.clientY
    }
  }
  function up(e) {
    if (e.pointerId === moveId) { moveId = undefined; knob.style.transform = ''; x = y = 0 }
    if (e.pointerId === lookId) lookId = undefined
    releaseKey(fingers.get(e.pointerId),e.type==='pointercancel')
    fingers.delete(e.pointerId)
  }
  addEventListener('pointermove',move)
  addEventListener('pointerup',up)
  addEventListener('pointercancel',up)
  const down = (code,button=0) => held.has(code) || tapped.has(code) || !!(pad.held & button)
  const once = (code,button) => down(code) || !!(pad.pressed & button)

  function menu() {
    if (playing()) return false
    poll()
    if(pad.changed) state.gamepad=false
    if(!(pad.pressed & MENU) || document.hidden) return false
    state.gamepad=true
    return true
  }

  function sample() {
    if (!playing()) return state
    poll()
    if (pad.changed) state.gamepad=false
    if (pad.pressed || pad.x || pad.y || pad.dx || pad.dy) state.gamepad=true
    if (pad.pressed & MENU) {
      reset()
      pause()
      return state
    }
    if (pad.pressed & VIEW) state.side *= -1
    if (pad.pressed & Y) state.weapon=(state.weapon+1)%3
    state.aim = down('Aim',LT) || down('KeyZ')
    look(down('ArrowRight')-down('ArrowLeft'),down('ArrowDown')-down('ArrowUp'),.035)
    // Sampled once per 60 Hz Blood step, independent of display refresh.
    if (pad.dx || pad.dy) look(pad.dx,.78*pad.dy,.058)
    state.forward = y + down('KeyW')-down('KeyS') + pad.y
    state.strafe = x + down('KeyD')-down('KeyA') + pad.x
    state.sprint = down('ShiftLeft',L3) || down('ShiftRight') || Math.hypot(x,y)>.93
    state.jump = down('Space',A)
    state.mantle = once('KeyH',A)
    state.crouch = down('KeyC',B)
    state.fire = down('Fire',RT) || down('KeyF')
    state.reload = once('KeyR',X)

    // Never interpret a disconnected pad, focus loss or canceled preview
    // as a button release. Keyboard and touch have their own release events.
    if (pad.changed || state.aim) padBuild=0
    if (pad.held & LT) placement=place=-1
    if (!state.aim && (pad.pressed & buildButtons)) {
      const side=pad.held & buildButtons
      padBuild=side===buildButtons ? 0 : side
      placement=place=-1
    }
    if (padBuild && !(pad.held & padBuild)) {
      place=padBuild===LEFT ? 0 : 1
      padBuild=0
    }
    state.preview = padBuild ? (padBuild===LEFT ? 0 : 1) : placement
    state.build = place===0
    state.turret = place===1
    state.repair = once('KeyG',UP)
    place = -1
    state.pulse = once('KeyQ',RB)
    state.dash = once('KeyX',LB)
    state.melee = once('KeyE',R3)
    state.upgrade = once('KeyU',DOWN)
    tapped.clear()
    return state
  }

  function activate(restart) {
    reset()
    if (restart) Object.assign(state,{yaw:0,pitch:-.045,side:1,weapon:0})
    touch.hidden = !coarse
    capture()
  }
  function release() {
    reset()
    touch.hidden = true
    if (document.pointerLockElement) document.exitPointerLock()
  }
  return { state, sample, activate, release, menu, feedback }
}
