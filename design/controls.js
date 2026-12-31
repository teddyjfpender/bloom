// Mouse, keyboard and controller for the Vigil. The studio and the game share it.
// All four face buttons have their own attack. Pass the dash and the blade
// through together so a dash cut never has to wait for a chord timeout.
import { executions } from './motion.js'
import { buttonNames } from '../afterglow/preferences.js'
import { readPad } from '../afterglow/input.js'
export { readPad }
const walk = { KeyW: [0, 1], KeyS: [0, -1], KeyA: [-1, 0], KeyD: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }
const presses = { KeyE: 'slash', KeyV: 'slash', Space: 'charge', KeyC: 'charge', KeyX: 'charge', KeyQ: 'burst', KeyR: 'parry', KeyZ: 'special', KeyG: 'cast', KeyH: 'collect' }
const typing = e => /^(INPUT|SELECT|BUTTON)$/.test(e.target.tagName)
const bit = i => 1 << i
const DASH = bit(0), CAST = bit(1), STRIKE = bit(2), SPECIAL = bit(3), PARRY = bit(4), BURST = bit(5), AIM = bit(6), FIRE = bit(7), SPRINT = bit(10)
// Right looks right and down looks down. Azimuth is the camera's bearing from
// the body, so it grows as the view swings right.
export function steer(view, x, y, invert = false) { view.azimuth += x; view.elevation = Math.min(38, Math.max(-12, view.elevation + (invert ? -y : y))) }
export function labels(pad, id = '') {
  if (!pad) return { pad, move: 'W A S D', look: 'Mouse', strike: 'E', parry: 'R', fire: 'Left click', aim: 'Right click', dash: 'Space', dashStrike: 'Space + E', special: 'Z', cast: 'G', burst: 'Q', sprint: 'Shift', pause: 'Esc', collect: 'H' }
  const n = buttonNames('auto', id)
  return { pad, move: 'Left stick', look: 'Right stick', strike: n[2], parry: n[4], fire: n[7], aim: n[6], dash: n[0], dashStrike: n[0] + ' + ' + n[2], special: n[3], cast: n[1], burst: n[5], sprint: n[10], pause: n[9], collect: '↓' }
}
export function takeControls(canvas, { stage, live, onLock = () => {}, onLost = () => {}, look = () => ({ mouse: 1, stick: 1, invert: false, rumble: true }) }) {
  const held = new Set(), rest = new Map(); let once = {}, was = 0, blocked = 0, onPad = false, name = '', device = null, mine = null, running = false, rested = 9, words = labels(false)
  let freeLook = false
  const aiming = () => document.pointerLockElement === canvas
  const refused = () => { if (live() && !aiming()) freeLook = true }
  // Embedded browsers can withhold pointer lock. In that case the
  // canvas still accepts aim, fire and camera motion within its bounds.
  const canLook = e => live() && (aiming() || freeLook && e.target === canvas)
  const use = (pad, id = '') => { if (pad !== onPad || id !== name) { onPad = pad; name = id; words = labels(pad, id) } }
  const clear = () => { held.clear(); once = {}; blocked = was; running = false }
  addEventListener('keydown', e => {
    if (!live() || typing(e) || e.metaKey || e.ctrlKey) return
    if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault()
    use(false); if (!e.repeat && presses[e.code]) once[presses[e.code]] = true; held.add(e.code)
  })
  addEventListener('keyup', e => held.delete(e.code)); addEventListener('blur', clear)
  addEventListener('mousemove', e => { if (canLook(e)) { use(false); steer(stage().view, e.movementX * .13 * look().mouse, e.movementY * .08 * look().mouse, look().invert) } })
  addEventListener('mousedown', e => { if (canLook(e)) { use(false); held.add('mouse' + e.button) } }); addEventListener('mouseup', e => held.delete('mouse' + e.button))
  document.addEventListener('pointerlockchange', () => { freeLook = false; clear(); onLock(aiming()) })
  document.addEventListener('pointerlockerror', refused)
  canvas.addEventListener('contextmenu', e => { if (live()) e.preventDefault() })
  function pad(dt) {
    // The pad last touched is the one listened to, so an idle one plugged in
    // first cannot shut out the one in the player's hands.
    const all = [...navigator.getGamepads?.() ?? []].map((p, i) => p?.connected && { p, id: p.index ?? i, raw: readPad(p) }).filter(o => o?.raw)
    for (const o of all) { const now = [...o.raw.axes, ...o.raw.buttons]; if (!rest.has(o.id)) rest.set(o.id, now); o.busy = rest.get(o.id).some((v, i) => Math.abs(now[i] - v) > .3) }
    let at = all.find(o => o.id === mine); const other = all.find(o => o !== at && o.busy)
    // Pulled out or out of charge in the middle of a fight: say so before anything lands.
    if (!at && mine !== null) { rest.delete(mine); mine = null; was = blocked = 0; device = null; if (onPad) { use(false); onLost(); return { down: 0, edge: 0, x: 0, y: 0 } } }
    if (other && !at?.busy || !at) { at = other ?? all[0]; mine = at?.id ?? null; was = blocked = 0 }
    const raw = at?.raw; device = at?.p ?? null; if (!raw) { was = 0; return { down: 0, edge: 0, x: 0, y: 0 } }
    const stick = (x, y, dead) => { const d = Math.hypot(x, y); return d < dead ? [0, 0, 0] : [x / d, y / d, Math.min(1, (d - dead) / (.95 - dead))] }
    const [mx, my, m] = stick(raw.axes[0], raw.axes[1], .18), [lx, ly, l] = stick(raw.axes[2], raw.axes[3], .12)
    let down = 0; raw.buttons.forEach((v, i) => { if (i < 16 && v > (was & 1 << i ? .15 : .3)) down |= 1 << i })
    if (!live() && m > .6) down |= bit(Math.abs(mx) > Math.abs(my) ? mx > 0 ? 15 : 14 : my > 0 ? 13 : 12)
    const edge = down & ~was; was = down; if (down || m || l) use(true, device.id)
    if (!live()) { blocked = down; return { down: 0, edge, x: 0, y: 0 } }
    // A held confirm or reroll must not become an attack. Other buttons
    // should work immediately, even when the player keeps holding confirm.
    blocked &= down
    down &= ~blocked
    // Slow near the middle for aim, quick at the rim for turning round.
    const s = stage().play.state, gain = l * (.30 + .70 * l * l) * look().stick * (down & AIM ? .55 : 1) * (s.sight ? .7 : 1)
    steer(stage().view, lx * gain * 230 * dt, ly * gain * 120 * dt, look().invert)
    // Running with no hand on the camera lets it drift round behind.
    rested = l ? 0 : rested + dt; if (rested > .6 && m > .4 && !(down & (AIM | FIRE)) && !executions.includes(s.clip)) stage().view.azimuth += mx * m * 42 * dt
    if (edge & SPRINT) running = !running; if (m < .5) running = false
    return { down, edge, x: mx * m, y: -my * m }
  }
  return {
    aiming, clear, labels: () => words, padName: () => onPad ? name : '',
    grab: () => {
      if (onPad || aiming()) return
      try { canvas.requestPointerLock()?.catch?.(refused) } catch { refused() }
    },
    rumble(time, strong, weak) { if (onPad && look().rumble) try { device?.vibrationActuator?.playEffect?.('dual-rumble', { duration: time, strongMagnitude: strong, weakMagnitude: weak })?.catch(() => {}) } catch { } },
    // Call once a frame, before the stage ticks. Returns the pad's new presses.
    sample(dt) {
      const p = pad(dt); if (!live()) { once = {}; return p }
      if ((once.collect || p.edge & bit(13)) && stage().play.collect?.()) { once = {}; return p }
      const i = stage().input; let x = p.x, y = p.y; for (const c of held) { x += walk[c]?.[0] ?? 0; y += walk[c]?.[1] ?? 0 } const k = Math.max(1, Math.hypot(x, y)); i.x = x / k; i.y = y / k
      i.fire = held.has('KeyF') || held.has('mouse0') || !!(p.down & FIRE); i.hold = held.has('mouse2') || !!(p.down & AIM); i.sprint = held.has('ShiftLeft') || held.has('ShiftRight') || running
      i.slash = !!once.slash || held.has('KeyE') || held.has('KeyV') || held.has('mouse1') || !!(p.down & STRIKE)
      i.charge ||= !!once.charge || !!(p.edge & DASH)
      i.special ||= !!once.special || !!(p.edge & SPECIAL)
      i.cast ||= !!once.cast || !!(p.edge & CAST)
      i.burst ||= !!once.burst || !!(p.edge & BURST)
      i.parry ||= !!once.parry || !!(p.edge & PARRY)
      once = {}
      return p
    }
  }
}
