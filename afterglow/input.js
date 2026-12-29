// Pointer lock is optional. Dragging, keyboard aiming and touch remain
// available when a browser blocks capture, or the game is embedded.
export function controls(canvas, pause, playing) {
  const held = new Set(), tapped = new Set(), fingers = new Map()
  const coarse = matchMedia('(pointer:coarse)').matches
  const stick = document.querySelector('#stick'), knob = stick.firstElementChild
  let x = 0, y = 0, lookId, moveId, mouseX, mouseY, captured = false
  let placement = -1, place = -1
  const state = { preview:-1, yaw:0, pitch:-.045, side:1, weapon:0, aim:false, debug:false, coarse }

  function reset() {
    placement = place = state.preview = -1
    held.clear()
    tapped.clear()
    fingers.clear()
    moveId = lookId = undefined
    knob.style.transform = ''
    x = y = 0
    state.aim = false
  }
  function press(code) {
    if (code === 'KeyB' || code === 'KeyT') placement = code === 'KeyB' ? 0 : 1
    if (code === 'Aim' || code === 'KeyZ') placement = place = -1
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
  const down = code => held.has(code) || tapped.has(code)
  function sample() {
    look(down('ArrowRight')-down('ArrowLeft'),down('ArrowDown')-down('ArrowUp'),.035)
    state.forward = y + down('KeyW')-down('KeyS')
    state.strafe = x + down('KeyD')-down('KeyA')
    state.sprint = down('ShiftLeft') || down('ShiftRight') || Math.hypot(x,y)>.93
    state.jump = down('Space')
    state.mantle = down('KeyH')
    state.crouch = down('KeyC')
    state.fire = down('Fire') || down('KeyF')
    state.aim = down('Aim') || down('KeyZ')
    state.reload = down('KeyR')
    state.preview = placement
    state.build = place===0
    state.turret = place===1
    state.repair = down('KeyG')
    place = -1
    state.pulse = down('KeyQ')
    state.dash = down("KeyX")
    state.melee = down("KeyE")
    state.upgrade = down("KeyU")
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
  return { state, sample, activate, release }
}
