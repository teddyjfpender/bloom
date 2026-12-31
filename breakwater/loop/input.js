// The DOM, mouse and each gamepad are sampled together at the display rate.
// Preserve a rising edge until main has actually run a 60 Hz simulation tick.
import { held } from '../abi.js'
import { readPad } from '../../afterglow/input.js'
import { physicalKey } from '../../afterglow/preferences.js'
import { initial, labels } from './bindings.js'
export { labels }

const aliases = { ArrowUp:'forward', ArrowDown:'back', ArrowLeft:'left', ArrowRight:'right', ControlLeft:'slide', KeyE:'gaff', mouse1:'gaff' }
const pads = ['jump', 'slide', 'reload', 'swap', 'belt', 'use', 'aim', 'fire', 'inspect', 'pause', 'run', 'gaff', 'view', 'log', 'torch', 'change', null, 'log']
const busy = raw => raw.buttons.some(v => v > .3) || raw.axes.some(v => Math.abs(v) > .4)
function stick(x, y, dead) {
  const d = Math.hypot(x,y)
  if (d <= dead) return [0,0,0]
  const k = Math.min(1,(d-dead)/(.96-dead))
  return [x/d,y/d,k]
}

export function takeControls(canvas, { live, settings, layout, onPage, onLost, onRead }) {
  const down = new Map(), look = { yaw: 0, pitch: 0 }
  let latched = 0, slot = null, was = 0, suppress = 0, onPad = false, id = '', mine = null
  let running = false, earlyRun = 0, device = null, lock = false, gripped = 0, words = null
  const keys = () => layout?.keys ?? initial, padMap = () => layout?.pad ?? settings().pad
  const say = (pad, name = '') => { if (onPad !== pad || id !== name) words = null; onPad = pad; id = name }
  const clear = () => { down.clear(); slot = null; latched = 0; running = false; earlyRun = 0; suppress = was; gripped = 0; words = null }
  const turn = (x, y) => { look.yaw -= x; look.pitch = Math.max(-1.45, Math.min(1.45, look.pitch + (settings().invert ? y : -y))) }
  const action = code => {
    const map = keys(), key = physicalKey(code)
    for (const name in map) if (map[name] === key) return name
    return aliases[key]
  }
  const press = (code, name) => {
    say(false)
    if (name === 'view' || name === 'log' || name === 'pause') return onPage(name)
    if (name === 'first' || name === 'second') { slot = +(name === 'second'); return }
    if (name) { down.set(code, name); latched |= held[name] ?? 0 }
  }
  // The remapped inspection control is a toggle at stations, including
  // mouse buttons and arrows. Keep the prompt on the most recent device.
  const reading = (e,name) => {
    if (document.body.dataset.view !== 'details') return false
    say(false)
    if (name === 'inspect') {
      e.preventDefault()
      if (!e.repeat) onPage('details')
    }
    return true
  }
  addEventListener('keydown', e => {
    if (e.defaultPrevented || e.metaKey || e.altKey) return
    const name = e.code === 'Escape' ? 'pause' : action(e.code)
    if (!live() && document.body.dataset.view === 'log' && onRead?.(e,name)) {
      e.preventDefault()
      say(false)
      return
    }
    if (!live() && reading(e,name)) return
    if (!name || !live() && !(name === 'log' && document.body.dataset.view === 'log')) return
    e.preventDefault()
    if (!e.repeat) press(e.code, name)
  })
  addEventListener('keyup', e => down.delete(e.code))
  addEventListener('blur', () => { clear(); if (live()) onLost() })
  // If the browser declines pointer lock the player can still drag to turn.
  const grab = () => { if (!onPad && !lock) try { canvas.requestPointerLock()?.catch?.(() => {}) } catch { } }
  document.addEventListener('pointerlockchange', () => {
    const had = lock; lock = document.pointerLockElement === canvas
    if (had && !lock && live()) onLost()
  })
  addEventListener('mousemove', e => {
    if (!live() || !lock && !e.buttons || !e.movementX && !e.movementY) return
    const s = settings(), aim = [...down.values()].includes('aim')
    const gain = .0022 * s.mouse / 100 * (aim ? s.ads / 100 : 1)
    say(false); turn(e.movementX * gain, e.movementY * gain)
  })
  addEventListener('mousedown', e => {
    const code = 'mouse' + e.button, name = action(code)
    if (!live()) { reading(e,name); return }
    press(code,name); if (live()) grab()
  })
  addEventListener('mouseup', e => down.delete('mouse' + e.button))
  addEventListener('wheel', e => { if (live() && Math.abs(e.deltaY) > 3) { say(false); latched |= held.swap } }, { passive: true })
  canvas.addEventListener('contextmenu', e => e.preventDefault())

  function pad() {
    let pick, raw, active = false
    for (const p of navigator.getGamepads?.() ?? []) {
      if (!p || p.connected === false) continue
      const input = readPad(p)
      if (!input) continue
      const touched = busy(input)
      if (!pick || touched && !active || touched === active && p.index === mine) { pick = p; raw = input; active = touched }
    }
    if (!pick) {
      const lost = mine !== null && onPad
      device = mine = null; was = suppress = 0
      if (lost) { say(false); clear(); if (live()) onLost() }
      return null
    }
    if (mine !== pick.index) { mine = pick.index; was = suppress = 0; running = false; earlyRun = 0; gripped = 0 }
    device = pick; if (active) say(true,pick.id)
    return raw
  }
  return {
    look, clear, grab, get onPad() { return onPad }, get device() { return device?.id ?? '' },
    // The log, like all menus, uses the physical face buttons and bumpers.
    logLabels() { return labels(onPad,id,keys(),undefined,settings().prompts) },
    labels() { return words ??= labels(onPad,id,keys(),padMap(),settings().prompts) },
    rumble(ms, strong, weak) { if (onPad && settings().rumble) try { device?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => {}) } catch { } },
    sample(dt, target = {}, help = 1) {
      const s = settings(), raw = pad(), playing = live()
      let bits = 0, x = 0, y = 0, edge = 0
      if (raw) {
        let now = 0
        raw.buttons.forEach((v,i) => { if (v > (was & 1 << i ? .15 : .3)) now |= 1 << i })
        const [mx,my,m] = stick(raw.axes[0],raw.axes[1],s.deadzone / 100 + .04)
        const [lx,ly,l] = stick(raw.axes[2],raw.axes[3],s.deadzone / 100)
        if (!playing && m > .5) now |= 1 << (Math.abs(mx) > Math.abs(my) ? mx > 0 ? 15 : 14 : my > 0 ? 13 : 12)
        suppress &= now
        edge = now & ~was; was = now; now &= ~suppress
        if (playing) {
          // Menus use the standard physical buttons. In play only the
          // buttons still held from the menu are suppressed, one by one.
          const map = padMap()
          earlyRun = Math.max(0, earlyRun - dt)
          for (let i = 0; i < pads.length; i++) {
            const mask = 1 << (map[i] ?? i), name = pads[i]
            if (!(now & mask) || !name || name === 'swap' && target.slack) continue
            if (held[name]) { bits |= held[name]; if (edge & mask) latched |= held[name] }
            else if (edge & mask) {
              if (name === 'run') {
                earlyRun = running || earlyRun > 0 ? 0 : .12
                running = false
              } else { onPage(name); if (!live()) break }
            }
          }
          // A slack-water grip is either a tap or a hold, never both.
          const triangle = 1 << map[3]
          if (target.slack && now & triangle) {
            if (gripped || edge & triangle) gripped += dt
            if (gripped >= .18) bits |= held.tide
          } else { if (target.slack && gripped > 0 && gripped < .18) latched |= held.swap; gripped = 0 }
          // The thumb can click before the stick has travelled far enough.
          // Give it the same short buffer as a jump. Once moving, a return
          // to centre or a step backwards still ends the sprint immediately.
          if (m < .4) running = false
          else {
            running = my <= .15 && (running || earlyRun > 0)
            earlyRun = 0
          }
          if (running) bits |= held.sprint
          x = mx*m; y = -my*m
          // Keep low-speed tracking precise. The last quarter of travel
          // lets go of aim assist for a quick reversal in a crowd.
          const rim = Math.min(1, Math.max(0,(l-.72)/.26)), assist = target.on ? help * (1-rim) : 0
          const gain = l * (.22 + .78*l*l) * (s.stickSpeed/100) * (bits & held.aim ? s.ads/100 : 1) * (1-.34*assist)
          const across = lx*gain*(4.6+2*rim)
          turn(across*dt,ly*gain*(2.9+.75*rim)*dt)
          if (assist && (l || m)) {
            let follow = Math.max(-.21, Math.min(.21,(target.slip || 0)*.55)) * assist
            // turn subtracts across. When the player steers away, keep
            // at least half the slowed turn. Ease in near the vertical
            // axis so stick noise while looking up cannot cut tracking.
            if (across * follow > 0) {
              const k = Math.min(1, Math.abs(lx) * 8)
              const cap = Math.sign(follow) * Math.min(Math.abs(follow), Math.abs(across) * .5)
              follow += (cap - follow) * k*k*(3 - 2*k)
            }
            look.yaw += follow * dt
          }
        }
      }
      if (!live()) return { edge: playing ? 0 : edge, raw, bits: 0, x: 0, y: 0 }
      for (const action of down.values()) {
        if (action === 'forward') y++; else if (action === 'back') y--
        else if (action === 'left') x--; else if (action === 'right') x++
        else bits |= held[action]
      }
      if (slot !== null && slot !== (target.slot ?? 0)) latched |= held.swap
      const k = Math.max(1,Math.hypot(x,y)), taps = latched
      slot = null; latched = 0
      return { edge, bits, taps, x:x/k, y:y/k }
    }
  }
}
