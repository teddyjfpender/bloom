// What is seen when a weapon works, each unlike the others: flash, tracer, smoke
// and spent cases for the guns, and the machines' own cable, light, lightning,
// sound and water. It listens to the rules' events and draws nothing the rules
// have not said. Lightning, beams and shapes are drawn by gear.js, drops by gore.js.
import * as T from 'three'
import { burst } from './gore.js'
import { createGear } from './gear.js'
import { strike } from './impact.js'
import { air, room } from './skin.js'
// flash: how big, how long, how many points, how much smoke, tracer, light.
const guns = { 1: { size: .30, life: .045, points: 5, smoke: .30, width: .010, hue: [1.5, .9, .42], light: 24, plume: .26 }, 2: { size: .36, life: .055, points: 4, smoke: .55, width: .014, hue: [1.8, 1.5, 1.05], light: 42, plume: .62, trail: 1 }, 3: { size: .46, life: .06, points: 7, smoke: 1, width: .007, hue: [1.6, .75, .26], light: 60, plume: .42 }, 4: { size: .20, life: .03, points: 4, smoke: .10, width: .007, hue: [1.7, 1.1, .4], light: 15, plume: .16 }, 11: { size: .40, life: .032, points: 6, smoke: .18, width: .012, hue: [1.9, .8, .25], light: 34, plume: .40 },
  13: { size: .27, life: .034, points: 6, smoke: .24, width: .010, hue: [1.8,1.1,.45], light: 26, plume: .22 },
  14: { size: .33, life: .04, points: 4, smoke: .31, width: .012, hue: [1.8,1.4,.82], light: 35, plume: .42 },
  15: { size: .45, life: .053, points: 8, smoke: 1.2, width: .006, hue: [1.9,.86,.32], light: 54, plume: .46 },
  16: { size: .38, life: .053, points: 5, smoke: .5, width: .016, hue: [1.8,1.65,1.2], light: 46, plume: .67, trail: 1 },
  17: { size: .26, life: .029, points: 6, smoke: .16, width: .012, hue: [1.8,.97,.34], light: 19, plume: .29 },
  18: { size: .24, life: .09, points: 4, smoke: .76, width: .032, hue: [1.8,.66,.25], light: 30, plume: .30, trail: 1 },
  19: { size: .19, life: .028, points: 3, smoke: .72, width: .018, hue: [.57,.83,.92], light: 14, plume: .22, trail: 1 },
  20: { size: .21, life: .028, points: 4, smoke: .12, width: .008, hue: [1.43,1.17,.58], light: 17, plume: .20 },
  // Case index, delay and rearward speed follow the action in hands.blood.
  // The suppressed gun only leaks a small puff. Space the fast tracers
  // and keep a shotgun salvo to a few short streaks and a single flash.
  21: { size: .19, life: .029, points: 5, smoke: .14, width: .007, hue: [1.57,1.03,.55], light: 15, plume: .15, heat: .12, shell: [3,.022,.42] },
  22: { size: .072, life: .017, points: 3, smoke: .047, width: .005, hue: [1.13,.89,.56], light: 3, plume: .061, heat: .038, shell: [3,.021,.56], every: 4 },
  23: { size: .17, life: .024, points: 4, smoke: .096, width: .008, hue: [1.51,1.26,.72], light: 14, plume: .21, heat: .074, shell: [5,.016,-1.68], every: 2 },
  24: { size: .28, life: .039, points: 6, smoke: .31, width: .012, hue: [1.63,1.42,1.05], light: 31, plume: .46, heat: .19, shell: [1,.034,.62], trail: .18 },
  25: { size: .235, life: .026, points: 5, smoke: .13, width: .011, hue: [1.74,1.08,.43], light: 17, plume: .31, heat: .071, shell: [4,.024,.12], every: 3 },
  26: { size: .34, life: .043, points: 7, smoke: .59, width: .006, hue: [1.59,.85,.38], light: 28, plume: .36, heat: .21, shell: [2,.055,.71] }
}
const none = { size: 0, life: .01, points: 4, smoke: 0, width: .01, hue: [1, 1, 1], light: 0, plume: 0 }
export function createSparks({ scene, camera, flares, foundry, calm }) {
  const gear = createGear({ scene, foundry }), later = [], v = new T.Vector3(), port = new T.Vector3(), glow = new T.Color()
  const star = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, uniforms: { ...room, k: { value: 0 }, turn: { value: 0 }, points: { value: 5 }, hue: { value: new T.Color() } }, vertexShader: 'varying vec2 v; void main(){ v=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: air + 'varying vec2 v; uniform float k,turn,points; uniform vec3 hue; void main(){ float r=length(v); if(r>1.) discard; float a=atan(v.y,v.x)+turn,jag=sp(vec3(cos(a)*3.+turn,sin(a)*3.,turn*3.)),arm=.24+.50*pow(abs(cos(a*points*.5+jag*1.6)),3.)*jag*1.5,n=fb(vec3(v*3.+turn,turn)); float f=smoothstep(arm,0.,r*(1.35-.75*n)),core=smoothstep(.30,.0,r); vec3 c=mix(hue*2.6,vec3(5.,3.6,2.2),core)*f*f*(1.2+n)+vec3(5.)*core*core; gl_FragColor=vec4(c*k,1.); }' })); star.visible = false; star.frustumCulled = false; star.renderOrder = 9; scene.add(star)
  let flash = 9, style = none, beat = 0, noisy = 0, spin = 0, previous, lastClock = 0
  const ring = b => { if (!calm()) gear.orb(b.x, b.y, b.z, .4, 1, .45, 5 * b.power, 1.6) }
  const lamp = (x, y, z, hue, power, life, far = 12) => flares.add({ x, y, z, hue, power, life, far }), arc = (ax, ay, az, bx, by, bz, w = .10, life = .27) => { for (let i = 0; i < 2; i++) gear.line(ax, ay, az, bx, by, bz, w * (i ? .5 : 1), 2, [.35, .75, 2.4], life) }
  // Wait for extraction, then use the moving port as it is on that
  // frame. Case velocity is local to the receiver plus the keeper's
  // velocity. The Meridian sends its cases forward past the sight.
  const drop = (kind, at, me, look, wait = 0, back = .3) => later.push({ t: wait, go: () => {
    const out = 1.5 + Math.random() * .8, up = 1.7 + Math.random() * .8
    if (at.axes) v.set(out, up, back).applyMatrix3(at.axes)
    else {
      const c = Math.cos(look.yaw), s = Math.sin(look.yaw)
      v.set(c * out + s * back, up, -s * out + c * back)
    }
    burst(6, at.x, at.y, at.z, v.x + me.vx, v.y + (at.axes ? me.vy || 0 : 0), v.z + me.vz, kind, 1)
  } })
  let contact = false
  return { gear, step(f) {
    const { dt, events, muzzle, state, me, look, view, clock } = f, gun = state.arms[state.me.slot], mx = muzzle.x, my = muzzle.y, mz = muzzle.z, dx = -Math.sin(look.yaw) * Math.cos(look.pitch), dy = Math.sin(look.pitch), dz = -Math.cos(look.yaw) * Math.cos(look.pitch), hand = f.port ?? port.copy(muzzle).addScaledVector(v.set(dx, dy, dz), -.35)
    if (clock < lastClock) later.length = 0
    if (clock < lastClock || previous !== gun.id) {
      noisy = spin = 0
      flash = 9
      previous = gun.id
    }
    lastClock = clock
    for (let i = later.length; i--;) if ((later[i].t -= dt) <= 0) later.splice(i, 1)[0].go()
    for (const e of events) {
      if (e.tag === 1) {
        if (e.kind === 6) { gear.line(mx, my, mz, e.nx, e.ny, e.nz, .012, 0, [.9, 1.1, 1.4], .12); if (e.a < 3) lamp(mx, my, mz, 0x88bbff, 12, .09, 6); if (e.b === 1) burst(3, e.nx, e.ny, e.nz, -dx, .3, -dz, .25, 2.4); continue }
        const g = guns[e.kind] ?? guns[1]
        // Aimed hands have a compressed depth range. At arm's length
        // the sight ray can hit the wall before reaching the barrel.
        // Leave the surface impact alone there. Never trail back from
        // behind the wall or shine a muzzle lamp into the next room.
        const axes = g.shell && muzzle.axes?.elements
        const ax = axes ? -axes[6] : dx, ay = axes ? -axes[7] : dy, az = axes ? -axes[8] : dz
        const gap = g.shell ? (e.nx - mx)*ax + (e.ny - my)*ay + (e.nz - mz)*az : Infinity
        const streak = g.every ? gun.mag % g.every === 0 : e.kind === 26 ? e.a % 3 === 0 :
          e.kind !== 4 && e.kind !== 17 || gun.mag % 3 !== 1
        if (!calm() && streak && gap > .09) gear.line(mx, my, mz, e.nx, e.ny, e.nz, g.width, 0, g.hue, Math.min(.12, .045 + Math.hypot(e.nx - mx, e.nz - mz) * .0016))
        if (e.a) continue
        contact = gap <= .09
        flash = 0; style = g; star.material.uniforms.turn.value = Math.random() * 6; star.material.uniforms.points.value = g.points
        if (!contact) {
          const sight = g.shell ? 1 - .43 * state.me.aim : 1
          if (!calm()) {
            const along = Math.min(.38, gap * .38), plume = Math.min(g.plume, gap * .72)
            const power = g.light * sight * Math.min(1, gap * gap)
            flares.muzzle(mx + ax * along, my + Math.min(.10, along * .3) + ay * along, mz + az * along, power)
            gear.line(mx, my, mz, mx + ax * plume, my + ay * plume, mz + az * plume, plume * .16 * sight, 1, [2.2, .95, .28], g.life * 1.2)
            if (g.trail) gear.line(mx, my, mz, e.nx, e.ny, e.nz, .05, 3, [.8, .8, .78], Math.min(.9, g.trail))
          }
          burst(8, mx, my, mz, ax, ay + .1, az, g.smoke * .7 * sight, 1.6)
          if (e.kind !== 4 && e.kind !== 22 && !calm()) burst(11, mx, my, mz, ax, ay, az, g.smoke * .5, 3.2)
        }
        if (e.kind === 3) { if (gun.refit) { burst(7, mx, my, mz, dx, dy, dz, .12, 5); gear.orb(mx + dx * .6, my, mz + dz * .6, .2, 1, .28, 1.7, 1.4); burst(4, mx + dx * .5, my, mz + dz * .5, dx, .1, dz, .5, 3) } drop(2, hand, me, look, .20) }
        if (g.shell) {
          const [kind, delay, back] = g.shell
          drop(kind, hand, me, look, gun.mods & 2 ? delay * .8 : delay, back)
        }
        if (e.kind === 13) drop(3,hand,me,look,.03)
        if (e.kind === 14 || e.kind === 16) drop(1,hand,me,look,e.kind === 14 ? .11 : .31)
        if (e.kind === 17) { drop(4,hand,me,look); drop(3,hand,me,look,.026,.14) }
        if (e.kind === 18 && e.b) {
          burst(7,e.nx,e.ny,e.nz,0,1,0,.8,3)
          lamp(e.nx,e.ny+.18,e.nz,0xff8c32,35,.38,10)
        }
        if (e.kind === 19 && e.b) {
          // The ferrule sinks in, the line trails back down to the deck.
          gear.line(e.nx,e.ny,e.nz,e.nx-dx*.35,e.ny-dy*.35,e.nz-dz*.35,.038,0,[.42,.57,.6],.45)
          burst(3,e.nx,e.ny,e.nz,-dx,.3,-dz,.45,2.6)
        }
        // The rear port deflects short cases forward, clear of the sight.
        if (e.kind === 20) drop(5,hand,me,look,.016,-1.65)
        if (e.kind === 2) { drop(1, hand, me, look, .30); if (gun.refit) lamp(mx, my, mz, 0x77e0ff, 30, .25) } if (e.kind === 4) drop(3, hand, me, look); if (e.kind === 11) { drop(4, f.ports?.[0] ?? hand, me, look); drop(4, f.ports?.[1] ?? hand, me, look) } if (e.kind === 1 && gun.refit && gun.mag === 0) { burst(7, e.nx, e.ny, e.nz, 0, 1, 0, .9, 3); lamp(e.nx, e.ny + .3, e.nz, 0xff5a30, 70, .5, 16) }
      } else if (e.tag === 3) {
        if (e.kind === 0 && (gun.id === 15 || gun.id === 18)) {
          const count = gun.id === 15 ? 2 : 1
          for (let i = gun.mag; i < count; i++) drop(2,f.ports?.[i] ?? hand,me,look,.27+i*.045,.78)
        }
        if (e.kind === 0 && gun.id === 1) for (let i = 0; i < 6 - Math.min(6, gun.mag); i++) drop(0, f.ports?.[gun.mag + i] ?? hand, me, look, .10 + i * .012, .7) }
      else if (e.tag === 6) { if (e.kind === 9) { burst(3, e.x, e.y + .1, e.z, 0, 1, 0, .6, 2.6) } else { burst(8, mx, my, mz, dx, dy, dz, .5, 1.6); burst(3, e.x, e.y, e.z, -dx, .4, -dz, .9, 3.4); lamp(e.x, e.y, e.z, 0xffb060, 14, .1, 6); burst(9, e.x, e.y, e.z, -dx, .2, -dz, .8, 0) } }
      else if (e.tag === 7) { // The loop goes tight: a hot line along the floor, sparks where it bites, and the ink.
        const c = state.cables[0]; for (let i = 0; i + 1 < c.count; i += 1) { const a = i * 3, b = a + 3, y = c.node[a + 1]; if (i < 26) gear.line(c.node[a], y + .06, c.node[a + 2], c.node[b], c.node[b + 1] + .06, c.node[b + 2], .10, 1, [2.6, .8, .12], .30); if (i % 2 === 0) burst(3, c.node[a], y + .1, c.node[a + 2], 0, .7, 0, .3, 2.8) } lamp(e.x, e.y + .6, e.z, 0xff9040, 60, .22, 14); burst(8, mx, my, mz, 0, 1, 0, .7, .8); if (e.value >= 5) strike(Math.min(1, .5 + e.value * .05), e.x, e.y + 1, e.z, e.value >= 9 ? 1 : 0)
      } else if (e.tag === 8) { if (e.kind === 3) { burst(3, e.x, e.y, e.z, 0, 1, 0, 1, 4); burst(1, e.x, e.y, e.z, 0, .8, 0, .4, 3); gear.orb(e.x, e.y, e.z, .3, 1, .3, 1.4, 1.5) } else if (e.kind === 2) { burst(3, e.x, e.y, e.z, -dx, .2, -dz, .8, 3); lamp(e.x, e.y, e.z, 0xffc080, 12, .08, 5) } else if (e.kind === 1) gear.line(e.x, e.y + .1, e.z, mx, my, mz, .02, 1, [.3, .7, 1.4], .16) }
      else if (e.tag === 9) { if (e.kind === 11) { gear.orb(mx, my, mz, .25, 1, .25, 1.6, 2); lamp(mx, my, mz, 0x88c0ff, 30, .12); burst(12, mx, my, mz, dx, dy, dz, .5, 3) } else if (e.kind === 3) { flash = 0; style = { ...guns[3], hue: [.4, 1.6, 1.5], light: 20 }; star.material.uniforms.turn.value = Math.random() * 6; star.material.uniforms.points.value = 7; burst(4, mx, my, mz, dx, dy, dz, .8, 3.4); burst(8, mx, my, mz, dx, dy, dz, .9, 2, 1); lamp(mx, my, mz, 0x60ffe0, 24, .12) } else if (e.kind === 12) gear.line(e.x, e.y, e.z, e.nx, e.ny, e.nz, .20, 0, [1.4, 1.6, 2], .16); else if (e.kind === 55) burst(3, e.x, e.y, e.z, 0, 1, 0, .1, 1.5) }
      else if (e.tag === 10) { const wide = e.kind === 1 ? .34 : .16; gear.line(mx, my, mz, e.nx, e.ny, e.nz, wide, 1, [2.6, 2.0, 1.0], .55); if (e.kind === 2) gear.line(e.x, e.y, e.z, e.nx, e.ny, e.nz, .12, 1, [2.6, 1.9, .9], .4); lamp(mx, my, mz, 0xffe2a8, 90, .3, 20); lamp(e.nx - dx * .4, e.ny, e.nz - dz * .4, 0xffe2a8, 60, .35, 14); burst(11, e.nx - dx * .2, e.ny, e.nz - dz * .2, -dx, .3, -dz, 1, 3); burst(10, e.nx, e.ny, e.nz, -dx, 0, -dz, .1, 0); if (e.value >= 4) strike(.8, e.nx, e.ny, e.nz, 1) }
      else if (e.tag === 11) { burst(3, e.x, e.y + .05, e.z, 0, 1, 0, e.kind === 20 ? .1 : .8, 3); lamp(e.x, e.y + .8, e.z, 0x7fb0ff, 18, .15, 7) }
      else if (e.tag === 12) {
        if (e.kind === 0) { arc(e.x, e.y + .06, e.z, e.nx, e.ny + .06, e.nz, .16); arc(e.x, e.y - .45, e.z, e.nx, e.ny - .3, e.nz, .07); const n = Math.min(4, e.value); burst(12, e.x, e.y, e.z, 0, .3, 0, .3, 2.4); burst(12, e.nx, e.ny, e.nz, 0, .3, 0, .3 + n * .1, 2.4); lamp((e.x + e.nx) / 2, e.y + .3, (e.z + e.nz) / 2, 0x7fa8ff, 26 + 8 * n, .2, 13) }
        else if (e.kind === 1) { for (let i = 0; i < 6; i++) { const a = Math.random() * 6.3, b = a + 1 + Math.random(), r = 1 + Math.random() * 6; arc(e.x + Math.sin(a) * r * .4, e.y + .04, e.z + Math.cos(a) * r * .4, e.x + Math.sin(b) * r, e.y + .05, e.z + Math.cos(b) * r, .08, .2); if (i < 3) burst(4, e.x + Math.sin(b) * r, e.y, e.z + Math.cos(b) * r, 0, 1, 0, .2, 2.6) } lamp(e.x, e.y + .7, e.z, 0x86b4ff, 60, .22, 16) }
        else { arc(e.x + 3, e.y + 34, e.z - 2, mx, my + .2, mz, .5, .35); lamp(e.x, e.y + 2, e.z, 0xaac8ff, 140, .3, 26); burst(12, mx, my, mz, 0, 1, 0, 1, 5); strike(1, mx + dx, my + dy, mz + dz, 1) }
      } else if (e.tag === 13) { // Pressure: rings that race out along the note, and the wet knocked off everything in the way.
        const big = e.kind === 1, n = big ? 6 : 3; if (e.kind === 2) { gear.orb(e.nx, e.ny, e.nz, .3, 1, .6, 3, 2); gear.line(mx, my, mz, e.nx, e.ny, e.nz, .10, 1, [.2, .8, .6], .3) } else { for (let i = 0; i < n; i++) later.push({ t: i * .035, go: () => gear.orb(mx + dx * (.5 + i * 1.3), my + dy * (.5 + i * 1.3), mz + dz * (.5 + i * 1.3), .25 + i * .16, 1, big ? .5 : .32, (big ? 1.7 : 1.1) + i * .30, big ? 2.4 : 1.7) }); burst(4, mx, my, mz, dx, dy, dz, .7, 5); burst(8, mx + dx, my - .7, mz + dz, dx, .1, dz, 1, big ? 5 : 3.4, 2); if (big && e.value >= 5) strike(.7, mx + dx * 5, my, mz + dz * 5) } }
      else if (e.tag === 14) { burst(4, e.x, e.y, e.z, 0, 1, 0, 1, 4.6); gear.orb(e.x, e.y, e.z, .4, 1, .45, 2.2, 2); lamp(e.x, e.y + .5, e.z, 0x3fe0d0, 30, .4, 12) }
      else if (e.tag === 15) { for (let i = 0; i < 4; i++) burst(4, e.x, e.y + .2, e.z, Math.sin(i * 1.57), .8, Math.cos(i * 1.57), 1, 6.5); gear.orb(e.x, e.y, e.z, 1.4, 1, .5, 3.5, 3); gear.orb(e.x, e.y, e.z, .3, 1, .35, 4.5, 2); burst(0, e.x, e.y + .3, e.z, 0, .8, 0, Math.min(2.4, e.value * .28), 6); burst(1, e.x, e.y + .3, e.z, 0, .9, 0, Math.min(2, e.value * .22), 6); burst(5, e.x, e.y, e.z, 0, 1, 0, Math.min(1.5, e.value * .15), 2.4); lamp(e.x, e.y + .4, e.z, 0x50f0e0, 60, .3, 14); if (e.value >= 8) strike(1, e.x, e.y, e.z, 1) }
      else if (e.tag === 16) { if (e.kind) burst(4, e.x, e.y, e.z, 0, 1, 0, .8, 3.4); else { burst(7, e.x, e.y + .15, e.z, 0, .8, 0, 1.6, 6); burst(3, e.x, e.y + .1, e.z, 0, .9, 0, 1.6, 7); burst(8, e.x, e.y + .3, e.z, 0, 1, 0, 1.6, 2.2); burst(10, e.x, e.y + .02, e.z, 0, 1, 0, .5, 0); lamp(e.x, e.y + .6, e.z, 0xffa040, 160, .22, 18); gear.orb(e.x, e.y + .2, e.z, .3, 1, .3, 3, 2) } }
      else if (e.tag === 17) { const r = Math.max(1, e.value); for (let i = 0; i < 5; i++) burst(7, e.x + Math.sin(i * 1.26) * r * .5, e.y + .5, e.z + Math.cos(i * 1.26) * r * .5, Math.sin(i * 1.26) * .5, .9, Math.cos(i * 1.26) * .5, 2.2, 4.2); burst(8, e.x, e.y + 1, e.z, 0, 1, 0, 2.4, 2.4); lamp(e.x, e.y + 1.2, e.z, 0xff8a30, 220, .45, 26); gear.orb(e.x, e.y + .6, e.z, .6, 1, .4, r * 1.3, 2.4); if (r > 2) strike(.75, e.x, e.y + 1, e.z) }
      else if (e.tag === 18) { if (e.kind === 1) burst(3, e.x, e.y, e.z, -dx, .2, -dz, .5, 2.4); else burst(0, e.x, e.y, e.z, -dx, .3, -dz, .5, 3) }
      else if (e.tag === 20) { gear.orb(mx, my, mz, .12, 3, .7, .5, .8); lamp(mx, my, mz, e.kind === 8 ? 0x8fb8ff : 0xffdf9f, 26, .4, 7) }
      else if (e.tag === 30) { // On top of what the dead throw themselves: what this weapon in particular does to meat.
        const x = e.x, y = e.y, z = e.z, id = gun.id, d = Math.hypot(x - me.x, z - me.z), head = e.kind === 1
        if (id === 7) { burst(11, x, y, z, 0, 1, 0, .25, 1.4); burst(8, x, y, z, 0, 1, 0, .1, .7) } else if (id === 8) burst(12, x, y, z, 0, .6, 0, .35, 2.4); else { const big = id === 2 || (id === 3 || id === 15) && d < 6 || id === 5 || id === 11 || id === 16 || id === 19; burst(5, x, y, z, e.nx, e.ny, e.nz, (big ? .9 : .45) * (head ? 1.4 : 1), 1.8); burst(0, x, y, z, e.nx, e.ny + .1, e.nz, (big ? .7 : .3) + (head ? .4 : 0), big ? 6.5 : 4.2); if (big && (head || id !== 2)) burst(1, x, y, z, e.nx, e.ny + .3, e.nz, .35, 4.6) } }
      else if (e.tag === 32) { burst(0, e.x, e.y, e.z, 0, 1, 0, 1, 4.4); burst(1, e.x, e.y, e.z, 0, .8, 0, .35, 3.4); const id = e.who, side = e.value; for (let i = 1; i < 26; i++) later.push({ t: i * .045, go: () => { const o = state.foes[id]; if (!o?.on) return; const c = Math.cos(o.yaw), s = Math.sin(o.yaw), k = side === 1 ? .22 : side === 2 ? -.22 : 0, up = o.state === 8 ? .3 : side ? 1.32 : 1.52; burst(13, o.x + c * k, o.y + up * (o.size || 1), o.z - s * k, c * k * 3 + s * .2, side ? .5 : 1, -s * k * 3 + c * .2, .5, (2.6 - i * .07) * (.65 + .35 * Math.sin(i * 1.4))) } }) }
      else if (e.tag === 43) { burst(4, e.x, e.y, e.z, 0, 1, 0, 1, 6); strike(.9, e.x, e.y, e.z) } else if (e.tag === 36) { burst(3, e.x, e.y + 1, e.z, 0, .5, 0, 1.6, 5); strike(.6, e.x, e.y + 1, e.z) }
    }
    // What goes on burning, sparking and smoking between events.
    beat += dt; if (beat > .05) { beat = 0; for (const o of state.foes) if (o.on && o.state !== 0) { if (o.burn > 0) { burst(7, o.x, o.y + .5 + Math.random() * 1.1, o.z, 0, 1, 0, .10, .8); if (Math.random() < .3) burst(8, o.x, o.y + 1.7, o.z, 0, 1, 0, .2, .8) } if (o.shock > 0) { const a = Math.random() * 6.3; arc(o.x + Math.sin(a) * .25, o.y + .3, o.z + Math.cos(a) * .25, o.x - Math.sin(a) * .25, o.y + 1.6, o.z - Math.cos(a) * .25, .045, .09); burst(12, o.x, o.y + 1 + Math.random() * .6, o.z, 0, .5, 0, .12, 1.8) } }
      for (const t of state.things) if (t.on) { if (t.kind === 7) { burst(8, t.x, t.y + .1, t.z, 0, 1, 0, .25, 1.1); burst(11, t.x, t.y + .1, t.z, 0, 1, 0, .2, 2.2); lamp(t.x, t.y + .35, t.z, 0xff4a28, 30, .11, 12) } else if (t.kind === 4) { burst(4, t.x + (Math.random() - .5) * 2, t.y - .4, t.z + (Math.random() - .5) * 2, 0, .6, 0, .05, 1.6); lamp(t.x, t.y, t.z, 0x2fd0c4, 12, .1, 7) } else if (t.kind === 5) burst(11, t.x, t.y + .1, t.z, 0, 1, 0, .05, .8) }
      if (gun.id === 7 && gun.b > .1) lamp(mx + dx * 2, my + dy * 2, mz + dz * 2, 0xffd99a, 26 * gun.b, .11, 16) }
    // The barrel smokes for a while after a burst.
    noisy = Math.max(0, noisy - dt * .5); if (flash === 0) noisy = Math.min(1, noisy + (style.heat ?? (gun.id === 4 || gun.id === 11 || gun.id === 17 || gun.id === 20 ? .06 : .3))); spin += dt; if (noisy > .25 && flash > .2 && spin > .07) { spin = 0; burst(8, mx, my, mz, 0, .4, 0, .02, .4) }
    // Even at 30 Hz a short flash gets its first frame. The optic
    // and the character occlude it like the plume and the tracer.
    const modern = !!style.shell
    if (!modern) flash += dt
    star.material.depthTest = modern
    star.visible = !calm() && (!modern || !contact) && flash < style.life
    if (star.visible) {
      const w = style.size * (.75 + Math.random() * .35) * (view.body ? 1.3 : 1) * (1 - .45 * state.me.aim) * .5
      const core = modern ? (style === guns[22] ? .29 : .71) * (1 - .57 * state.me.aim) : 1
      star.position.copy(muzzle)
      star.quaternion.copy(camera.quaternion)
      star.scale.setScalar(w)
      star.material.uniforms.hue.value.copy(glow.setRGB(...style.hue))
      star.material.uniforms.k.value = (1 - flash / style.life * .6) * core
    }
    if (modern) flash += dt
    gear.step({ dt, state, me, muzzle, lineHook: f.lineHook, clock, look, camera, view }); f.impact?.step(f.real, f.slow, calm(), ring)
  } }
}
