// Combat effects as pure functions of clip time, so a scrubbed frame always
// matches the played one. sampleAt(t) poses a hidden rig and returns points.
import * as T from 'three'
import { noise as grainy } from './surface.js'
import { brush } from './impact.js'
import { createMotes, glare, MOTE } from './cinders.js'
import { keepLit } from './flares.js'
// The bump helper needs screen derivatives, which vertex shaders lack.
const field = grainy.replace(/vec3 bump.*\n/, '')
const V = T.Vector3, noise = n => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x) }
export function createVfx(doc) {
  const root = new T.Group(); root.name = 'effects'; const hot = new T.Color(doc.palette.ember), v = doc.vfx
  const glow = (color, opacity = 1) => new T.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false })
  const tag = (o, part, setting) => { o.name = part; o.userData = { part, joint: 'effects', material: 'vfx', settings: [setting], source: 'design/vfx.js' }; o.frustumCulled = false; root.add(o); return o }
  // Crossed cards of torn flame, a star seen end on and a tongue seen from the side.
  const flash = tag(new T.Group(), 'muzzle flash', 'vfx.muzzle'), burn = side => new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { hot: { value: hot }, k: { value: 0 }, seed: { value: 0 } }, vertexShader: 'varying vec2 p; void main(){ p=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: field + `varying vec2 p; uniform vec3 hot; uniform float k,seed; void main(){ ${side ? 'float x=(p.x+1.)*.5,n=fbm(vec3(x*5.-seed,p.y*3.,seed)); float w=.42*sin(3.14*pow(x,.55))*(.55+.8*n); float v=smoothstep(w,w*.15,abs(p.y))*(1.-x*x);' : 'float r=length(p),a=atan(p.y,p.x),n=fbm(vec3(cos(a)*2.,sin(a)*2.,seed)); float v=smoothstep(.25+.95*n*n*1.6,.0,r);'} gl_FragColor=vec4(mix(hot,vec3(1.,.85,.6),v*v)*v*k*5.,1.); }` })
  for (let i = 0; i < 4; i++) { const card = new T.Mesh(i ? new T.PlaneGeometry(.95, .5).translate(.44, 0, 0).rotateY(Math.PI / 2).rotateZ(i * Math.PI / 3) : new T.PlaneGeometry(.7, .7).translate(0, 0, -.03), burn(i > 0)); flash.add(card) }
  const spill = new V(), shotHue = new T.Color(0xffb060)
  const tracer = tag(new T.Mesh(new T.CylinderGeometry(.012, .03, 1, 6).rotateX(Math.PI / 2), glow(0xffd9a0)), 'tracer', 'vfx.tracer')
  // The blade's path is molten metal: a crescent, thickest at the edge, white
  // where it is newest, torn into streaks as it ages. Few poses are asked for;
  // a smooth curve is run through them.
  const POSES = 20, FINE = 4, STEPS = (POSES - 1) * FINE + 1, SPAN = .18, trailGeo = new T.BufferGeometry(), tp = new T.BufferAttribute(new Float32Array(STEPS * 12), 3).setUsage(T.DynamicDrawUsage), tl = new T.BufferAttribute(new Float32Array(STEPS * 16), 4).setUsage(T.DynamicDrawUsage); trailGeo.setAttribute('position', tp); trailGeo.setAttribute('look', tl)
  const idx = []; // Three blades of fire meet at the edge: one lies in the plane of the cut, two
  // stand off it, so the arc has body from behind as well as from above.
  for (let i = 0; i < STEPS - 1; i++) for (let k = 1; k < 4; k++) idx.push(4 * i, 4 * i + k, 4 * i + 4, 4 * i + k, 4 * i + 4 + k, 4 * i + 4); trailGeo.setIndex(idx)
  // look: age 0..1, across 0 (inner) to 1 (edge), strength, metres swept.
  const trail = tag(new T.Mesh(trailGeo, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { hot: { value: hot }, seed: { value: 0 }, glare },
    // Swept low past the lens, the arc would fill half the picture with light, so it cools as it comes near.
    vertexShader: 'attribute vec4 look; varying vec4 c; varying float far; void main(){ c=look; vec4 q=modelViewMatrix*vec4(position,1.); far=smoothstep(2.,5.2,-q.z); gl_Position=projectionMatrix*q; }',
    fragmentShader: brush + `varying vec4 c; varying float far; uniform vec3 hot; uniform float seed,glare; void main(){ float u=c.x,v=c.y,n=tear(vec2(c.w*1.5+seed,v*8.+c.w*.3)),fine=n2(vec2(c.w*5.,v*34.+seed)); float in_=1.-v,left=1.10-u*1.05-in_*in_*.75-in_*u*.7,torn=smoothstep(0.,.20,left-(1.-n)*.95-(fine-.5)*.28*(u+in_));
      float edge=smoothstep(.76+.20*u,.97,v)*smoothstep(1.,.985,v),heat=clamp(torn*(1.15-u*.9)*(.35+.65*v),0.,1.); vec3 glow=hot*heat*heat*1.15+vec3(1.,.42,.10)*pow(heat,4.)*.75+vec3(1.,.86,.66)*edge*pow(1.-u,1.6)*torn*2.4;
      glow*=smoothstep(0.,.03,v)*mix(.16,1.,far)*mix(.45,1.,glare); gl_FragColor=vec4(glow*c.z,torn*c.z*(1.-heat*.6)*.45*smoothstep(0.,.1,v)); }` })), 'blade trail', 'vfx.trail'); trail.renderOrder = 3
  const cloud = (n, part, setting, additive) => {
    const g = new T.BufferGeometry(); for (const [k, s] of [['position', 3], ['tone', 4]]) g.setAttribute(k, new T.BufferAttribute(new Float32Array(n * s), s))
    const p = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? T.AdditiveBlending : T.NormalBlending, uniforms: { px: { value: 800 } },
      vertexShader: 'attribute vec4 tone; varying vec4 c; uniform float px; void main(){ c=vec4(tone.rgb,abs(tone.a)-floor(abs(tone.a))); vec4 q=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*q; gl_PointSize=clamp(floor(abs(tone.a))*.01*px/-q.z,1.,220.); }',
      fragmentShader: 'varying vec4 c; void main(){ float r=length(gl_PointCoord-.5)*2.; if(r>1.||c.a<.004) discard; float s=1.-r; gl_FragColor=vec4(c.rgb,c.a*s*s*(3.-2.*s)); }' }))
    return tag(p, part, setting)
  }
  const smoke = cloud(40, 'furnace smoke', 'vfx.smoke'), dust = cloud(36, 'boot dust', 'vfx.dust')
  const SPARKS = 190, flying = new Float32Array(SPARKS * MOTE), sparks = createMotes(flying); tag(sparks.mesh, 'sparks', 'vfx.sparks')
  const fly = (i, x, y, z, vx, vy, vz, k, size) => { const o = i * MOTE; flying[o] = x; flying[o + 1] = y; flying[o + 2] = z; flying[o + 3] = size; flying[o + 4] = (hot.r + .5 * k) * k; flying[o + 5] = (hot.g + .35 * k) * k; flying[o + 6] = (hot.b + .12 * k) * k; flying[o + 8] = vx; flying[o + 9] = vy; flying[o + 10] = vz }
  // Size in centimetres is packed above the decimal point, opacity below it.
  const put = (p, i, x, y, z, r, g, b, size, alpha) => { p.geometry.attributes.position.setXYZ(i, x, y, z); p.geometry.attributes.tone.setXYZW(i, r, g, b, Math.max(1, Math.round(size * 100)) + Math.min(.98, Math.max(0, alpha))) }
  // A burial shell bursts: a hot core, then a dust ring rolling outwards. It is
  // thin near the lens and in comfort mode, where it would light half the picture.
  const ball = new T.IcosahedronGeometry(1, 24), blasts = Array.from({ length: 5 }, () => { const g = tag(new T.Group(), 'shell blast', 'vfx.sparks'); g.add(new T.Mesh(ball, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { u: { value: 0 }, glare, hot: { value: hot } }, vertexShader: field + 'uniform float u; varying vec3 q; varying float edge,away; void main(){ q=position; float n=fbm(position*2.6+u*1.7); vec3 p=position*(.72+.62*n); vec4 v=modelViewMatrix*vec4(p,1.); edge=abs(dot(normalize(normalMatrix*normal),normalize(v.xyz))); away=smoothstep(1.5,4.5,-v.z); gl_Position=projectionMatrix*v; }', fragmentShader: field + 'uniform float u,glare; uniform vec3 hot; varying vec3 q; varying float edge,away; void main(){ float n=fbm(q*3.4+vec3(0.,-u*2.4,0.)),burn=smoothstep(.95,.1,u+(1.-n)*.75-.25); float gone=smoothstep(u*1.15-.12,u*1.15+.10,n+.12)*smoothstep(.02,.45,edge); vec3 fire=mix(hot*.16,mix(hot,vec3(1.,.74,.40),pow(burn,4.)*.7)*(.5+1.5*burn),burn*burn); gl_FragColor=vec4(mix(vec3(.018,.014,.012),fire*glare,burn)*gone,gone*mix(.75,.35,burn))*mix(.15,1.,away)*mix(.3,1.,smoothstep(.16,.28,glare)); }' }))); return g })
  const done = p => { p.geometry.attributes.position.needsUpdate = p.geometry.attributes.tone.needsUpdate = true }
  const at = new V(), dir = new V(), SHED = .008, tips = Array.from({ length: POSES }), curve = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t)
  // Lay the ribbon along the last SPAN seconds of the swing. False when the edge was cold throughout.
  function sweep(time, sampleAt) {
    let lit = false; for (let i = 0; i < POSES; i++) { tips[i] = sampleAt(Math.max(0, time - i * SPAN / (POSES - 1))); if (tips[i].pose.trail > .01) lit = true } if (!lit) return false
    let far = 0, px = 0, py = 0, pz = 0
    for (let i = 0; i < STEPS; i++) {
      const j = Math.min(POSES - 2, Math.floor(i / FINE)), t = i / FINE - j, a = tips[Math.max(0, j - 1)], b = tips[j], c = tips[j + 1], d = tips[Math.min(POSES - 1, j + 2)], u = i / (STEPS - 1), o = i * 12, q = i * 16
      const x = curve(a.tip.x, b.tip.x, c.tip.x, d.tip.x, t), y = curve(a.tip.y, b.tip.y, c.tip.y, d.tip.y, t), z = curve(a.tip.z, b.tip.z, c.tip.z, d.tip.z, t), hx = b.hilt.x + (c.hilt.x - b.hilt.x) * t, hy = b.hilt.y + (c.hilt.y - b.hilt.y) * t, hz = b.hilt.z + (c.hilt.z - b.hilt.z) * t
      if (i) far += Math.hypot(x - px, y - py, z - pz); px = x; py = y; pz = z
      // The crescent runs past the tip and thins to a thread behind.
      const thick = .06 + .60 * (1 - u) ** .7, strength = (b.pose.trail + (c.pose.trail - b.pose.trail) * t) * v.trail * Math.min(1, far * 6 + (i ? 0 : .3))
      tp.array[o] = hx + (x - hx) * 1.05; tp.array[o + 1] = Math.max(.03, hy + (y - hy) * 1.05); tp.array[o + 2] = hz + (z - hz) * 1.05
      tp.array[o + 3] = x + (hx - x) * thick; tp.array[o + 4] = Math.max(.03, y + (hy - y) * thick); tp.array[o + 5] = z + (hz - z) * thick
      // Straight off the plane of the cut: across both the blade and its travel.
      const bx = x - hx, by = y - hy, bz = z - hz, vx = b.tip.x - c.tip.x, vy = b.tip.y - c.tip.y, vz = b.tip.z - c.tip.z; let nx = by * vz - bz * vy, ny = bz * vx - bx * vz, nz = bx * vy - by * vx; const h = .48 * thick / (Math.hypot(nx, ny, nz) || 1); nx *= h; ny *= h; nz *= h
      for (let k = 2; k < 4; k++) { const w = k * 2 - 5, p = o + k * 3; tp.array[p] = x - bx * thick * .30 + nx * w; tp.array[p + 1] = Math.max(.03, y - by * thick * .30 + ny * w); tp.array[p + 2] = z - bz * thick * .30 + nz * w }
      for (let k = 0; k < 4; k++) { const p = q + k * 4; tl.array[p] = u; tl.array[p + 1] = k ? 0 : 1; tl.array[p + 2] = k > 1 ? strength * .8 : strength; tl.array[p + 3] = far + k * 3.7 * (k > 1) }
    }
    return true
  }
  function update({ pose, time, clock, sampleAt, edgeAt = sampleAt, strikes, px, bursts = [] }) {
    for (const p of [smoke, dust]) p.material.uniforms.px.value = px
    const now = sampleAt(time), f = pose.flash * v.muzzle * (.4 + .6 * glare.value)
    flash.visible = f > .02; for (const c of flash.children) { c.material.uniforms.k.value = Math.min(1.4, f); c.material.uniforms.seed.value = Math.floor(time * doc.gun.rate) * 3.7 } flash.position.copy(now.muzzle); flash.quaternion.copy(now.aim); flash.rotateZ(Math.floor(time * doc.gun.rate) * 1.9); flash.scale.setScalar((.35 + .8 * f) * Math.sqrt(doc.gun.bore / .055))
    if (f > .02) { root.localToWorld(spill.copy(now.muzzle)); keepLit(spill.x, spill.y, spill.z, shotHue, 26 * f * glare.value, 9) }
    // The slug covers 60 m/s here: slow enough to read, quick enough to hit.
    const age = pose.flash > 0 ? -Math.log(Math.max(1e-6, pose.flash)) / 38 : 9, travel = 60 * age
    tracer.visible = age < .3 && v.tracer > 0; dir.set(0, 0, -1).applyQuaternion(now.aim)
    tracer.position.copy(now.muzzle).addScaledVector(dir, travel + .8); tracer.quaternion.copy(now.aim); tracer.scale.set(1, 1, 1.6); tracer.material.opacity = Math.min(1, v.tracer * (1 - age / .3))
    let n = 0; trail.visible = v.trail > 0 && sweep(time, edgeAt)
    if (trail.visible) { trail.material.uniforms.seed.value = Math.floor(time * 24) * .37; tp.needsUpdate = tl.needsUpdate = true }
    // Drops of the edge are flung off along the swing. Each leaves at a fixed
    // moment of the clip, so a scrubbed frame has the same drops in the same places.
    if (v.sparks > 0) for (let j = 0, slot = Math.floor(time / SHED); j < 44; j++) { const born = (slot - j) * SHED, age = time - born; if (born < SHED) break; const s = edgeAt(born), power = s.pose.trail; if (power < .3) continue
      const old = edgeAt(born - SHED); at.subVectors(s.tip, old.tip).divideScalar(SHED); const quick = at.length(); if (quick < 7) continue; if (quick > 26) at.multiplyScalar(26 / quick)
      for (let k = 0; k < 3; k++, n++) { const h = noise(slot - j + k * 71.3), h2 = noise((slot - j) * 1.7 + k * 13.1), h3 = noise((slot - j) * 2.3 + k * 5.9), life = .13 + .22 * h2, left = 1 - age / life; if (left <= 0) continue; dir.lerpVectors(s.hilt, s.tip, .72 + .32 * h)
        const carry = .16 + .34 * h3, vx = at.x * carry + (h2 - .5) * 2.4, vy = at.y * carry + (h - .3) * 2.6, vz = at.z * carry + (h3 - .5) * 2.4
        fly(n, dir.x + vx * age, Math.max(.03, dir.y + vy * age - 4.9 * age * age), dir.z + vz * age, vx, vy - 9.8 * age, vz, left * v.sparks * power, .030 + .030 * h2) } }
    for (let i = 0; i < 40; i++) {
      const life = (clock * .42 + i / 40) % 1, a = noise(i) * 6.28
      put(smoke, i, now.chimney.x + Math.sin(a + life * 3) * .22 * life, now.chimney.y + 1.5 * life, now.chimney.z + .5 * life + Math.cos(a) * .15 * life, .10, .09, .09, .10 + .45 * life, .30 * v.smoke * (.4 + pose.heat) * Math.min(1, life * 6) * (1 - life))
    }
    const puff = pose.dust, r0 = 1 - puff
    for (let i = 0; i < 36; i++) { const a = i * 2.4, r = .16 + (.25 + .5 * noise(i)) * r0; put(dust, i, now.boot.x + Math.cos(a) * r, .05 + .28 * r0 * noise(i + 50), now.boot.z + Math.sin(a) * r, .33, .29, .26, .10 + .26 * r0, .34 * v.dust * puff) }
    blasts.forEach((g, i) => { const b = bursts[i], u = b ? b.age / .6 : 1; g.visible = u < 1 && v.sparks > 0; if (!g.visible) return
      const R = b.radius ?? doc.combat.splash, grow = 1 - (1 - u) ** 3; g.position.set(b.x, .4 + .5 * u, b.z); g.children[0].scale.setScalar(R * .62 * (.25 + .75 * grow)); g.children[0].material.uniforms.u.value = u; if (!i && u < .5) { root.localToWorld(spill.set(b.x, 1, b.z)); keepLit(spill.x, spill.y, spill.z, hot, 26 * R * glare.value * (1 - u * 2), 12) } })
    for (const hit of strikes) { const s = time - hit.time; if (s < 0 || s > .6) continue
      for (let i = 0; i < 26; i++) { const a = noise(i + 3) * 6.28, u = 2 + 5 * noise(i * 3 + 1), up = 1 + 3.4 * noise(i * 5 + 2), vx = Math.cos(a) * u * .7, vz = Math.sin(a) * u * .7 - 1.5
        if (n < SPARKS) fly(n++, hit.at.x + vx * s, Math.max(.02, hit.at.y + up * s - 4.9 * s * s), hit.at.z + vz * s, vx, up - 9.8 * s, vz, v.sparks * (1 - s / .6), .04) } }
    sparks.show(n, px)
    for (const p of [smoke, dust]) done(p)
  }
  return { root, update, dispose() { root.traverse(o => { o.geometry?.dispose(); o.material?.dispose() }) } }
}
