// The night's story, drawn in the hall: lamps that catch and are snuffed, two
// doors, the bell that asks to be rung, and what comes up from under the altar.
// The rules decide all of it (s.tale, design/campaign.js); this file only eases
// the picture towards what they say, so a stage can be joined at any point.
import * as T from 'three'
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }, mix = (a, b, k) => a + (b - a) * k
export const LIGHTS = 7
// Several shapes as one, so they are drawn together.
const join = list => { const flat = list.map(g => g.toNonIndexed()), g = new T.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) { const size = flat[0].attributes[k].itemSize, all = new Float32Array(flat.reduce((n, f) => n + f.attributes[k].array.length, 0)); let at = 0; for (const f of flat) { all.set(f.attributes[k].array, at); at += f.attributes[k].array.length } g.setAttribute(k, new T.BufferAttribute(all, size)) } return g }
// Where each light from the crypt comes to rest: two lines either side of
// whoever stands at the altar, and the last at its head.
export const places = ([x, z]) => Array.from({ length: LIGHTS }, (_, i) => { const row = i >> 1, side = i % 2 ? 1 : -1; return i === LIGHTS - 1 ? [x, 2.35, z - .95] : [x + side * (2.1 + .8 * row), 1.55 + .09 * (i % 3), z - .3 + 1.1 * row] })
export function createStory({ map, spot, put, braziers }) {
  const [ax, az] = map.stones.at(-1), bell = map.props.find(p => p.kind === 'bell'), rest = [...places([ax, az]), [ax + 4.4, 1.62, az + 2.3]]
  // The eighth comes in by the great door, on a night when somebody was let in,
  // and waits just inside it until the morning.
  const EIGHTH = LIGHTS, porch = [3.3, 1.62, (map.hall?.[2] ?? 22) - 2.6]
  const now = { burn: braziers.map(() => 0), flare: braziers.map(() => 0), door: 0, seal: 0, slab: 0, bell: 0, dawn: 0, rise: rest.map(() => 0) }
  // The great door in the west front, and the slab over the way down.
  const great = [spot('door', -2.42, 32.4, { y: 0 }), spot('door', 2.42, 32.4, { y: 0, yaw: Math.PI })], sealed = [spot('leaf', -1.67, -37.4, { y: .72, s: .72 }), spot('leaf', 1.67, -37.4, { y: .72, s: .72, yaw: Math.PI })], slab = spot('slab', ax, az, { y: 0, tint: [1.25, 1.12, .98] })
  const ease = (from, to, dt, up, down = up) => to > from ? Math.min(to, from + dt * up) : Math.max(to, from - dt * down)
  const was = { door: -1, seal: -1, slab: -1 }, moved = (name, k) => was[name] !== k && (was[name] = k, true)
  let halo, lamps, cages; const frame = new T.Matrix4()
  return {
    now,
    // Lights that take their turn with the hall's own; `on` runs 0 to 1.
    sources: [
      { at: new T.Vector3(bell.x, 3.6, bell.z + .5), c: 0xffb347, p: 70, r: 11, on: () => now.bell },
      { at: new T.Vector3(ax - .45, 1.5, az), c: 0xffa552, p: 26, r: 7, on: () => smooth(.25, 1, now.slab), live: true },
      { at: new T.Vector3(ax, 4.2, az - .8), c: 0xffb468, p: 70, r: 15, on: () => now.rise.slice(0, LIGHTS).reduce((a, b) => a + smooth(.4, 1, b), 0) / LIGHTS, live: true }
    ],
    // Soft light round a flame, and the small lamps themselves.
    draw(cards, flame) {
      const list = [...braziers.map(b => ({ at: [b.x, b.y + .5, b.z, 2.6] })), { at: [bell.x, 4.0, bell.z - .3, 3.4] }, { at: [ax - .45, 1.35, az, 1.8] }, ...rest.map(([x, y, z]) => ({ at: [x, y, z, 1.6] }))]
      const glow = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { hot: { value: new T.Color(0xff9a42) } },
        vertexShader: 'attribute vec4 spot; attribute float live; varying vec2 u; varying float l; void main(){ u=uv*2.-1.; l=live; vec4 q=viewMatrix*vec4(spot.xyz,1.); q.xy+=(position.xy-vec2(0.,.5))*spot.w; gl_Position=live<.01?vec4(2.,2.,2.,1.):projectionMatrix*q; }',
        fragmentShader: 'varying vec2 u; varying float l; uniform vec3 hot; void main(){ float r=length(u); if(r>1.) discard; float a=pow(1.-r,2.4)*l; gl_FragColor=vec4(hot*a*.8,a); }' })
      halo = cards(list, glow, 'halo'); lamps = cards(rest.map(([x, y, z]) => ({ at: [x, y, z, .46] })), flame, 'lamps')
      // Each is a lantern on a watchman's staff: ash wood, thicker at the foot, shod
      // and banded with iron, bound where the hand goes, and crooked over at the top
      // so the lantern hangs from it.
      const crook = new T.TorusGeometry(.115, .016, 5, 12, Math.PI * 1.08).rotateZ(-.08).translate(.115, .60, 0)
      const bits = [[.019, .024, 1.30, 7, .228, -.05, 0], [.024, .029, 1.30, 7, .232, -1.32, .006], [.030, .006, .16, 7, .234, -2.03, .006], [.031, .031, .05, 8, .229, -.68, 0], [.026, .026, .04, 8, .228, .56, 0], [.034, .036, .30, 8, .230, -.98, .003], [.030, .030, .04, 8, .230, .10, 0], [.007, .007, .13, 4, 0, .53, 0], [.032, .032, .012, 6, 0, .475, 0], [.012, .012, .46, 4, .085, -.02, .085], [.012, .012, .46, 4, -.085, -.02, .085], [.012, .012, .46, 4, .085, -.02, -.085], [.012, .012, .46, 4, -.085, -.02, -.085], [.13, .15, .05, 6, 0, -.25, 0], [.035, .17, .16, 6, 0, .28, 0], [.010, .010, .14, 4, 0, .41, 0]].map(([a, b, h, n, x, y, z]) => new T.CylinderGeometry(a, b, h, n).translate(x, y, z)); bits.push(crook)
      cages = new T.InstancedMesh(join(bits), new T.MeshStandardMaterial({ color: 0x2a2420, roughness: .6, metalness: .7 }), rest.length); cages.name = 'lanterns'; cages.frustumCulled = false; cages.visible = false; cages.castShadow = true; for (let i = 0; i < rest.length; i++) cages.setMatrixAt(i, frame.makeTranslation(0, -60, 0)); return [halo, lamps, cages]
    },
    // tale is s.tale; without one the hall stands as the arena alone has it.
    step(dt, clock, state, tale) {
      const lit = i => (state.burning ? state.burning.includes(i + 1) : state.lit > i) && !state.snuffed?.includes(i + 1)
      now.burn.forEach((k, i) => {
        // It catches with a leap that settles, and goes out more slowly than a blink.
        const on = lit(i); if (on && k === 0 && dt < 1) now.flare[i] = 1; now.burn[i] = ease(k, +on, dt, 2.6, 1.5); now.flare[i] = Math.max(0, now.flare[i] - dt * .7) })
      now.door = ease(now.door, tale?.door ?? 0, dt, .55); now.seal = ease(now.seal, +(tale ? tale.lamps >= 6 || state.stage >= 7 : state.stage >= 7), dt, .3); now.slab = ease(now.slab, +(tale?.dawn > .02), dt, .42)
      now.bell = ease(now.bell, tale?.risk ? 1 : 0, dt, 1.2); now.dawn = tale?.dawn ?? 0; now.rise.forEach((k, i) => { now.rise[i] = ease(k, i === EIGHTH ? +!!(tale?.guest && (tale.phase !== 'dawn' || tale.risen >= LIGHTS)) : +((tale?.risen ?? 0) > i), dt, .42, 9) })
      // The last hand's breadth shuts slowest: it is heavy.
      if (moved('door', now.door)) { const a = 1.3 * (1 - now.door) ** 1.4; put(great[0], -2.42, 0, 32.4, [0, a, 0]); put(great[1], 2.42, 0, 32.4, [0, Math.PI - a, 0]) }
      if (moved('seal', now.seal)) { const a = 1.25 * smooth(0, 1, now.seal); put(sealed[0], -1.67, .72, -37.4, [0, a, 0], .72); put(sealed[1], 1.67, .72, -37.4, [0, Math.PI - a, 0], .72) }
      if (moved('slab', now.slab)) { const k = smooth(0, 1, now.slab); put(slab, ax + 1.02 * k, 0, az + .10 * k, [0, -.20 * k, 0]) }
      if (!halo) return
      const set = (o, i, v) => { const a = o.geometry.attributes.live; v = Math.fround(v); if (a.array[i] !== v) { a.array[i] = v; a.needsUpdate = true } }, spots = [halo, lamps].map(o => o.geometry.attributes.spot), n = braziers.length
      now.burn.forEach((k, i) => set(halo, i, k * (.45 + .8 * now.flare[i]))); set(halo, n, now.bell * (.62 + .22 * Math.sin(clock * 2.1))); set(halo, n + 1, smooth(.2, .8, now.slab))
      now.rise.forEach((k, i) => {
        if (i === EIGHTH) {
          const [x, y, z] = tale?.phase === 'dawn' ? rest[i] : porch, sway = .04 * Math.sin(clock * 1.3 + 4), up = y - 1.4 * (1 - smooth(0, .6, k))
          for (const [o, at, dy] of [[spots[0], n + 2 + i, .16], [spots[1], i, 0]]) o.setXYZ(at, x + sway, up + dy, z); cages.setMatrixAt(i, frame.makeRotationZ(sway * .8).setPosition(x + sway, k > .02 ? up : -60, z)); set(halo, n + 2 + i, .75 * smooth(0, .4, k)); set(lamps, i, smooth(0, .3, k)); return
        }
        // Up out of the dark, then across to its place, as if carried.
        const [x, y, z] = rest[i], up = smooth(0, .45, k), over = smooth(.3, 1, k), sway = .05 * Math.sin(clock * 1.7 + i * 2.1), px = mix(ax - .45, x, over) + sway * .6, py = mix(.5, 1.9, up) + (y - 1.9) * over + sway * .5, pz = mix(az, z, over)
        for (const [o, at, dy] of [[spots[0], n + 2 + i, .16], [spots[1], i, 0]]) o.setXYZ(at, px, py + dy, pz); cages.setMatrixAt(i, frame.makeRotationZ(sway * .8).setPosition(px, k > .02 ? py : -60, pz)); set(halo, n + 2 + i, .75 * smooth(0, .2, k)); set(lamps, i, smooth(0, .2, k)) })
      cages.visible = now.rise.some(k => k > 0); if (cages.visible) cages.instanceMatrix.needsUpdate = true
      if (cages.visible) for (const o of spots) o.needsUpdate = true
    }
  }
}
