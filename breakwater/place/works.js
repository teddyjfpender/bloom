// What moves by itself: the harbour lamp's head, the engines' wheels, the crane,
// the lifeboat on its run, arcs in the hall, and what the storm carries off.
import * as T from 'three'
const TAU = 2 * Math.PI, ease = t => t * t * (3 - 2 * t)
// The same sums as blood/watch/traps.blood.
export const boatRun = t => { const u = t % 10; return u < 2.4 ? 13.5 * (u / 2.4) ** 2 : u < 4 ? 13.5 : 13.5 * (1 - Math.min(1, (u - 4) / 5)) }
export const hookOut = t => 5.9 + 2.7 * Math.sin(t * 1.05)
export function createWorks({ flares, flash }, { place }) {
  const root = new T.Group(), ARCS = 6, KNOTS = 14, strip = new Float32Array(ARCS * KNOTS * 2 * 3), idx = []
  for (let a = 0; a < ARCS; a++) for (let i = 0; i < KNOTS - 1; i++) { const n = (a * KNOTS + i) * 2; idx.push(n, n + 1, n + 2, n + 2, n + 1, n + 3) }
  const g = new T.BufferGeometry(), at = new T.BufferAttribute(strip, 3).setUsage(T.DynamicDrawUsage); g.setAttribute('position', at); g.setIndex(idx); const glow = new T.MeshBasicMaterial({ color: new T.Color(5, 7.5, 9), side: T.DoubleSide, transparent: true, blending: T.AdditiveBlending, depthWrite: false }), arcs = new T.Mesh(g, glow); arcs.frustumCulled = false; arcs.visible = false; arcs.name = 'arcs'; root.add(arcs)
  let spin = 0, speed = 0, beat = 0, seen = -1, jib = 0, stator = 0; const gone = [0, 0, 0], dice = () => Math.random() - .5
  function strike(eye) { for (let a = 0; a < ARCS; a++) { const z = -17 + 6.4 * (a + .5) / ARCS + dice() * .9, y0 = 1 + Math.random() * 1.2, y1 = 1 + Math.random() * 1.2; for (let i = 0; i < KNOTS; i++) { const k = i / (KNOTS - 1), wild = Math.sin(k * Math.PI), x = -2.45 + 4.9 * k, y = y0 + (y1 - y0) * k + dice() * .5 * wild + .25 * wild, w = .012 + .018 * Math.random(), zz = z + dice() * .5 * wild, n = (a * KNOTS + i) * 6; strip.set([x, y - w, zz, x, y + w, zz], n) } } at.needsUpdate = true }
  return {
    root,
    step({ dt, state, camera, calm, events }, count) {
      const w = state.world, fresh = seen !== count; seen = count
      for (const e of events) { if (e.tag === 63 && !e.kind) flares.add({ x: e.x, y: e.y + 2.4, z: e.z, hue: 0xbfe4ff, power: calm ? 40 : 260, life: calm ? .5 : .22, far: 30 }) }
      place('harbour', c => { c.turn = [0, w.trap[0] === 1 && w.spare[7] ? Math.atan2((w.spare[7] - 20000) / 100, (w.spare[8] - 20000) / 100 - 8.5) : w.sweep, 0] })
      const running = w.power && !(w.special === 1 && w.phase) ? 1 : 0; speed += (running * 7 - speed) * (1 - Math.exp(-dt * .5)); spin = (spin + speed * dt) % TAU; if (speed > .01 || fresh) { place('wheel0', c => { c.turn[0] = spin }); place('wheel1', c => { c.turn[0] = -spin }) }
      // The crane turns as the rules say; the hook hangs from a trolley and trails the swing.
      const lively = w.trap[4] === 1, out = lively ? hookOut(w.trap_t[4]) : 9.05, turn = w.crane; let vel = dt ? Math.atan2(Math.sin(turn - jib), Math.cos(turn - jib)) / dt : 0; jib = turn; if (lively || vel || fresh) { place('jib', c => { c.turn[1] = turn }); const swing = Math.max(-.35, Math.min(.35, vel * .16)); place('hook', c => { c.at[0] = -1.5 + Math.sin(turn) * out; c.at[2] = 30 + Math.cos(turn) * out; c.turn = [0, turn, -swing]; c.s = lively ? [1.35, 1, 1.35] : [1, 1, 1] }) }
      const t = 30 - w.trap_t[2], run = w.trap[2] === 1 ? boatRun(t) : 0; place('boat', c => { c.at[2] += run; const z = c.at[2]; c.at[1] = -1.2 - .8 * Math.min(1, Math.max(0, (z - 15) / 3)); c.turn[0] = run > .1 && z > 13.5 && z < 19 ? .20 * Math.sin((z - 13.5) / 5.5 * Math.PI) : 0; if (run > 9) c.turn[2] = .03 * Math.sin(t * 9) })
      if (w.trap[1] === 1) { stator -= dt; if (stator <= 0) { stator = calm ? .17 : .085; strike(camera); if (Math.random() < .5) flares.add({ x: dice() * 2, y: 1.7, z: -14 + dice() * 6, hue: 0x9fdcff, power: calm ? 18 : 34, life: .16, far: 15 }) } arcs.visible = true } else arcs.visible = false;
      // What the storm has taken by now: sheets off the boathouse, the hall's west chimney, the aerial.
      ;[4, 7, 10].forEach((round, i) => { const down = w.round > round || w.round === round && w.phase > 0; if (gone[i] >= 1 && down && !fresh || gone[i] === 0 && !down && !fresh) return; gone[i] = down ? Math.min(1, gone[i] + (fresh && w.round > round ? 1 : dt / [2.2, 2.4, 1.8][i])) : 0; const k = gone[i]
        if (i === 0) for (const id of ['sheet4.0', 'sheet5.0', 'sheet5.1']) place(id, c => { const u = k * (1 + .15 * (id.charCodeAt(5) + id.charCodeAt(7)) % .3); c.at[0] += 26 * u * u; c.at[1] += 7 * u * (1.25 - u); c.at[2] -= 9 * u; c.turn[0] += 7 * u; c.turn[2] += 5 * u; if (k >= 1) c.s = [0, 0, 0] })
        if (i === 1) place('stack', c => { c.turn[0] = -1.42 * k * k * k; c.at[1] -= .4 * k })
        if (i === 2) place('aerial', c => { c.turn[2] = -1.25 * k * k; c.at[1] -= .1 * k }) })
    }
  }
}
