// Keyboard, mouse and pad, one job a button (DESIGN.md section 6). Up looks up on
// every device unless the player turns that round. yaw 0 looks along -z and
// grows to the left, as the rules want it.
import { held } from '../abi.js'
import { readPad } from '../../afterglow/input.js'
import { buttonNames } from '../../afterglow/preferences.js'
const walk = { KeyW: [0, 1], KeyS: [0, -1], KeyA: [-1, 0], KeyD: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }
const keys = { KeyF: 'use', KeyQ: 'belt', Space: 'jump', KeyC: 'slide', ControlLeft: 'slide', KeyR: 'reload', KeyX: 'tide', ShiftLeft: 'sprint', ShiftRight: 'sprint', KeyV: 'gaff', KeyE: 'gaff', KeyG: 'change', KeyL: 'torch', Digit1: 'swap', Digit2: 'swap', mouse0: 'fire', mouse2: 'aim', mouse1: 'gaff' }
// Standard order: cross circle square triangle L1 R1 L2 R2 create options L3 R3 up down left right touchpad.
const pads = ['jump', 'slide', 'reload', 'swap', 'belt', 'use', 'aim', 'fire', 'log', 'pause', 'run', 'gaff', 'view', 'log', 'torch', 'change', null, 'log']
const page = { KeyT: 'view', Tab: 'log' }
export function labels(onPad, id = '') {
  if (!onPad) return { move: 'W A S D', look: 'Mouse', fire: 'Left click', aim: 'Right click', use: 'F', jump: 'Space', slide: 'C', reload: 'R', swap: '1 / 2', tide: 'X', sprint: 'Shift', gaff: 'V', view: 'T', log: 'Tab', pause: 'Esc', belt: 'Q' }
  const n = buttonNames('auto', id); return { move: 'Left stick', look: 'Right stick', fire: n[7], aim: n[6], use: n[5], jump: n[0], slide: n[1], reload: n[2], swap: n[3], tide: n[3], sprint: n[10], gaff: n[11], view: 'D-pad up', log: 'D-pad down', pause: n[9], belt: n[4] }
}
// live(): the game is running. settings(): the player's saved ones. onPage(name): view, log or pause was pressed.
export function takeControls(canvas, { live, settings, onPage, onLost }) {
  const down = new Set(), look = { yaw: 0, pitch: 0 }; let latched = 0, spun = 0, wheel = false, was = 0, onPad = false, id = '', mine = null, running = false, quiet = true, device = null, lock = false, gripped = 0
  const say = (pad, name = '') => { onPad = pad; id = name }, clear = () => { down.clear(); latched = 0; running = false; quiet = true }
  const turn = (x, y) => { const s = settings(); look.yaw -= x; look.pitch = Math.max(-1.45, Math.min(1.45, look.pitch - (s.invert ? -y : y))) }
  addEventListener('keydown', e => { if (e.metaKey) return; if (page[e.code] && (live() || e.code === 'Tab' && document.body.dataset.view === 'log')) { e.preventDefault(); if (!e.repeat) onPage(page[e.code]); return } if (!live()) return
    if (keys[e.code] || walk[e.code]) e.preventDefault(); if (e.repeat) return; say(false); down.add(e.code); if (keys[e.code]) latched |= held[keys[e.code]] })
  addEventListener('keyup', e => down.delete(e.code)); addEventListener('blur', clear)
  addEventListener('mousemove', e => { if (!lock || !live()) return; const s = settings(), k = .0022 * s.mouse / 100 * (down.has('mouse2') ? s.ads / 100 + .2 : 1); say(false); turn(e.movementX * k, e.movementY * k) })
  addEventListener('mousedown', e => { if (!live()) return; if (!lock) { grab(); return } const name = keys['mouse' + e.button]; down.add('mouse' + e.button); if (name) latched |= held[name] }); addEventListener('mouseup', e => down.delete('mouse' + e.button))
  addEventListener('wheel', e => { if (live() && Math.abs(e.deltaY) > 3) wheel = true }, { passive: true }); canvas.addEventListener('contextmenu', e => e.preventDefault())
  const grab = () => { if (!onPad) try { canvas.requestPointerLock()?.catch?.(() => {}) } catch { } }
  document.addEventListener('pointerlockchange', () => { const had = lock; lock = document.pointerLockElement === canvas; if (had && !lock && live()) onLost() })
  function pad() {
    const all = [...navigator.getGamepads?.() ?? []].filter(p => p?.connected !== false && p).map(p => ({ p, raw: readPad(p) })).filter(o => o.raw), busy = o => o.raw.buttons.some(v => v > .3) || o.raw.axes.some(v => Math.abs(v) > .4)
    // The pad last touched is the one listened to.
    let at = all.find(o => o.p.index === mine); const other = all.find(o => o !== at && busy(o)); if (other && !(at && busy(at))) at = other; at ??= all[0]
    if (!at) { if (mine !== null && onPad) { say(false); mine = null; clear(); if (live()) onLost() } return null }
    if (mine !== at.p.index) { mine = at.p.index; was = 0 } device = at.p; if (busy(at)) say(true, at.p.id); return at
  }
  const stick = (x, y, dead) => { const d = Math.hypot(x, y); if (d <= dead) return [0, 0, 0]; const k = Math.min(1, (d - dead) / (.92 - dead)); return [x / d, y / d, k] }
  return {
    look, clear, grab, labels: () => labels(onPad, id), get onPad() { return onPad },
    rumble(ms, strong, weak) { if (onPad && settings().rumble) try { device?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => {}) } catch { } },
    // Once a frame. target: what the crosshair is on, for the pad's aim help:
    // { on, slip } where slip is how fast it crosses the view, radians a second.
    sample(dt, target = { on: false, slip: 0 }, help = 1) {
      const s = settings(), o = pad(), playing = live(); let bits = 0, x = 0, y = 0, edge = 0
      if (o) {
        const b = o.raw.buttons, logic = s.pad.map(i => b[i] ?? 0); let now = 0; b.forEach((v, i) => { const k = i < 16 ? logic[i] : v; // The triggers answer in the first fifth of their travel.
          if (k > (was & 1 << i ? .10 : i === 6 || i === 7 ? .18 : .3)) now |= 1 << i })
        const [mx, my, m] = stick(o.raw.axes[0], o.raw.axes[1], s.deadzone / 100 + .04), [lx, ly, l] = stick(o.raw.axes[2], o.raw.axes[3], s.deadzone / 100)
        if (!live() && m > .5) now |= 1 << (Math.abs(mx) > Math.abs(my) ? mx > 0 ? 15 : 14 : my > 0 ? 13 : 12)
        edge = now & ~was; was = now
        if (live()) {
          // Buttons still down from the menu wait to be let go; the sticks do not.
          if (quiet && now) now = 0; else quiet = false
          pads.forEach((name, i) => { if (!(now & 1 << i) || !name) return; if (name === 'swap' && target.slack) return; if (held[name]) bits |= held[name]; else if (edge & 1 << i) { if (name === 'run') running = !running; else if (name !== 'pause' && name !== 'log' && name !== 'view') return; else onPage(name) } })
          // △ does one thing in a fight. In slack water a tap still changes weapon, and holding it calls the tide.
          if (target.slack) { if (now & 8) { gripped += dt; if (gripped > .18) bits |= held.tide } else { if (gripped > 0 && gripped < .3) latched |= held.swap; gripped = 0 } } else gripped = 0
          if (m < .5 || my > -.2) running = false; if (running) bits |= held.sprint; const fast = Math.min(1, m * 1.12); x += mx * fast; y -= my * fast
          // Slow near the middle to aim, quick at the rim to turn round, and quicker still
          // when it is held there: a whole turn about takes six tenths of a second.
          spun = l > .93 && Math.abs(lx) > .6 && !(bits & held.aim) ? Math.min(1, spun + dt / .14) : 0
          const gain = l * (.30 + .70 * l ** 1.7) * s.stickSpeed / 100 * (bits & held.aim ? s.ads / 100 : 1) * (target.on ? 1 - .35 * help : 1); turn(lx * gain * (4.1 + 1.7 * spun) * dt, ly * gain * 2.5 * dt)
          // The view goes a little with whoever is in the crosshair, only while a stick is in use.
          if (target.on && (l || m)) look.yaw += Math.max(-.21, Math.min(.21, target.slip * .55)) * help * dt
        }
      }
      // A press that opened a menu is not also a press in it.
      if (!live()) return { edge: playing ? 0 : edge, bits: 0, x: 0, y: 0 }
      for (const c of down) { if (walk[c]) { x += walk[c][0]; y += walk[c][1] } if (keys[c]) bits |= held[keys[c]] } if (wheel) latched |= held.swap; wheel = false
      const k = Math.max(1, Math.hypot(x, y)), tap = latched; latched = 0; return { edge, bits, taps: tap, x: x / k, y: y / k }
    }
  }
}
