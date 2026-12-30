// Everything a fight throws into the air: sparks that bounce, coals that rise
// from the fallen, warning rings and shock rings. Only play uses it.
import * as T from 'three'
import { noise } from './surface.js'
export function createCinders(ember) {
  const root = new T.Group(), N = 900, g = new T.BufferGeometry(), at = new Float32Array(N * 3), tone = new Float32Array(N * 4), p = Array.from({ length: N }, () => ({ life: 0 })), hot = new T.Color(ember); let next = 0
  root.name = 'cinders'; g.setAttribute('position', new T.BufferAttribute(at, 3)); g.setAttribute('tone', new T.BufferAttribute(tone, 4))
  const points = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { px: { value: 800 } },
    vertexShader: 'attribute vec4 tone; uniform float px; varying vec4 c; void main(){ c=tone; vec4 q=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*q; gl_PointSize=clamp(tone.w*px/-q.z,1.,260.); }',
    fragmentShader: 'varying vec4 c; void main(){ float r=length(gl_PointCoord-.5)*2.; if(r>1.) discard; float s=(1.-r)*(1.-r); bool smoke=c.r<0.; gl_FragColor=smoke?vec4(vec3(.050,.045,.043)*-c.r*s*2.,-c.r*s):vec4(c.rgb*s*2.4,0.); }' }))
  points.frustumCulled = false; root.add(points)
  const spray = (n, x, y, z, { speed = 4, up = 3, life = .7, size = .035, spread = .15, fall = 9.8, smoke = 0, heat = 1, vx = 0, vz = 0 } = {}) => { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, k = speed * (.3 + .7 * Math.random()), q = p[next = (next + 1) % N]; Object.assign(q, { x: x + (Math.random() - .5) * spread, y: y + (Math.random() - .5) * spread, z: z + (Math.random() - .5) * spread, vx: vx + Math.cos(a) * k, vy: up * (.3 + Math.random()), vz: vz + Math.sin(a) * k, life: life * (.5 + .7 * Math.random()), full: life, size: size * (.6 + .8 * Math.random()), fall, smoke, heat }) } }
  // Rings hug the paving: a filling warning, or a wave running outward.
  const plane = new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), rings = Array.from({ length: 8 }, () => { const m = new T.Mesh(plane, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { k: { value: 0 }, wave: { value: 0 }, hot: { value: hot }, clock: { value: 0 } }, vertexShader: 'varying vec2 p; void main(){ p=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: noise + `varying vec2 p; uniform float k,wave,clock; uniform vec3 hot; void main(){ float r=length(p),a=atan(p.y,p.x),n=fbm(vec3(p*5.,clock*1.5)); if(r>1.) discard; float v;
      if(wave>.5){ float w=abs(r-k); v=smoothstep(.16,.0,w+n*.10)*(1.-k)*2.4; }
      else { float edge=smoothstep(.035,.0,abs(r-.965)),teeth=smoothstep(.02,.0,abs(r-.90))*step(.5,fract(a*7.64)); v=edge*1.1+teeth*.8+smoothstep(k,k-.25,r)*(.10+.34*n)*smoothstep(1.,.96,r); }
      gl_FragColor=vec4(hot*v,1.); }` })); m.visible = false; m.renderOrder = 3; root.add(m); return m })
  return {
    root, spray,
    hear(events, tipAt) { for (const e of events) {
      if (e.type === 'struck') { const y = e.kind === 'bearer' ? 1.5 : 1.15; spray(e.by === 'shot' ? 9 : 26, e.x, y, e.z, { speed: 4.5, up: 3.2, life: .55 }); spray(3, e.x, y, e.z, { speed: .8, up: .8, life: .8, size: .5, fall: -.5, smoke: 1 }) }
      if (e.type === 'felled') { const big = e.kind === 'bearer' ? 2.2 : 1; spray(50 * big, e.x, 1, e.z, { speed: 2.6 * big, up: 3.6, life: 1.3, size: .05, spread: .5, fall: 3 }); spray(8 * big, e.x, .8, e.z, { speed: 1, up: 1.1, life: 1.5, size: .8 * big, fall: -.6, smoke: 1, spread: .5 }) }
      if (e.type === 'blast' || e.type === 'burst') { const r = e.radius; spray(90, e.x, .6, e.z, { speed: r * 3.2, up: 5, life: .8, size: .06 }); spray(22, e.x, .5, e.z, { speed: r * 1.3, up: 1.4, life: 1.4, size: 1.1, fall: -.7, smoke: 1 }) }
      if (e.type === 'slam') { spray(40, e.x, .1, e.z, { speed: 6, up: 2.6, life: .7, size: .05 }); spray(18, e.x, .15, e.z, { speed: 4, up: .6, life: 1.1, size: .9, fall: -.2, smoke: 1 }) }
      if (e.type === 'charge') spray(14, e.x ?? tipAt.x, .15, e.z ?? tipAt.z, { speed: 2.4, up: .8, life: .8, size: .7, fall: -.3, smoke: .8 })
    } },
    update(dt, clock, px, state) {
      points.material.uniforms.px.value = px
      p.forEach((q, i) => {
        if (q.life > 0) { q.life -= dt; q.vy -= q.fall * dt; const drag = Math.exp(-dt * (q.smoke ? 2.4 : 1.3)); q.vx *= drag; q.vz *= drag; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.y < .02 && q.vy < 0) { q.y = .02; q.vy *= -.35; q.vx *= .6; q.vz *= .6 } if (q.smoke) q.size += dt * .7 }
        const u = Math.max(0, q.life / (q.full || 1)), on = q.life > 0; at.set(on ? [q.x, q.y, q.z] : [0, -50, 0], i * 3); if (!on) return tone.set([0, 0, 0, 0], i * 4)
        q.smoke ? tone.set([-.34 * q.smoke * Math.min(1, u * 1.4) * Math.min(1, (1 - u) * 6 + .2), 0, 0, q.size], i * 4) : tone.set([(hot.r + .5 * u) * u, (hot.g + .35 * u) * u, (hot.b + .12 * u) * u, q.size], i * 4)
      }); g.attributes.position.needsUpdate = g.attributes.tone.needsUpdate = true
      let n = 0; const lay = (x, z, r, k, wave) => { const o = rings[n++]; if (!o) return; o.visible = true; o.position.set(x, .035 + n * .002, z); o.scale.setScalar(r); const u = o.material.uniforms; u.k.value = k; u.wave.value = wave; u.clock.value = clock }
      if (state) { for (const f of state.foes) if (f.wind && !f.out && !f.dead) lay(f.x, f.z, state.kinds[f.kind].ring, f.wind / state.kinds[f.kind].windup, 0); for (const b of state.blasts) lay(b.x, b.z, b.radius * 1.15, 1 - (1 - Math.min(1, b.age / .6)) ** 2, 1) }
      for (; n < rings.length; n++) rings[n].visible = false
    },
    dispose() { g.dispose(); points.material.dispose(); plane.dispose(); rings.forEach(r => r.material.dispose()) }
  }
}
