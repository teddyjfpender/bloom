// Combat effects as pure functions of clip time, so a scrubbed frame always
// matches the played one. sampleAt(t) poses a hidden rig and returns points.
import * as T from 'three'
import { noise as grainy } from './surface.js'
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
  const light = new T.PointLight(0xffb060, 0, 9, 1.8); root.add(light)
  const tracer = tag(new T.Mesh(new T.CylinderGeometry(.012, .03, 1, 6).rotateX(Math.PI / 2), glow(0xffd9a0)), 'tracer', 'vfx.tracer')
  const STEPS = 28, trailGeo = new T.BufferGeometry(); trailGeo.setAttribute('position', new T.BufferAttribute(new Float32Array(STEPS * 6), 3)); trailGeo.setAttribute('color', new T.BufferAttribute(new Float32Array(STEPS * 6), 3))
  const idx = []; for (let i = 0; i < STEPS - 1; i++) idx.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2); trailGeo.setIndex(idx)
  const trailMat = glow(0xffffff); trailMat.vertexColors = true; const trail = tag(new T.Mesh(trailGeo, trailMat), 'blade trail', 'vfx.trail')
  const cloud = (n, part, setting, additive) => {
    const g = new T.BufferGeometry(); for (const [k, s] of [['position', 3], ['tone', 4]]) g.setAttribute(k, new T.BufferAttribute(new Float32Array(n * s), s))
    const p = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? T.AdditiveBlending : T.NormalBlending, uniforms: { px: { value: 800 } },
      vertexShader: 'attribute vec4 tone; varying vec4 c; uniform float px; void main(){ c=vec4(tone.rgb,abs(tone.a)-floor(abs(tone.a))); vec4 q=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*q; gl_PointSize=clamp(floor(abs(tone.a))*.01*px/-q.z,1.,220.); }',
      fragmentShader: 'varying vec4 c; void main(){ float r=length(gl_PointCoord-.5)*2.; if(r>1.||c.a<.004) discard; float s=1.-r; gl_FragColor=vec4(c.rgb,c.a*s*s*(3.-2.*s)); }' }))
    return tag(p, part, setting)
  }
  const smoke = cloud(40, 'furnace smoke', 'vfx.smoke'), dust = cloud(36, 'boot dust', 'vfx.dust'), sparks = cloud(90, 'sparks', 'vfx.sparks', true)
  // Size in centimetres is packed above the decimal point, opacity below it.
  const put = (p, i, x, y, z, r, g, b, size, alpha) => { p.geometry.attributes.position.setXYZ(i, x, y, z); p.geometry.attributes.tone.setXYZW(i, r, g, b, Math.max(1, Math.round(size * 100)) + Math.min(.98, Math.max(0, alpha))) }
  // A burial shell bursts: a hot core, then a dust ring rolling outwards.
  const ball = new T.IcosahedronGeometry(1, 24), blasts = Array.from({ length: 5 }, () => { const g = tag(new T.Group(), 'shell blast', 'vfx.sparks'); g.add(new T.Mesh(ball, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { u: { value: 0 }, hot: { value: hot } }, vertexShader: field + 'uniform float u; varying vec3 q; varying float edge; void main(){ q=position; float n=fbm(position*2.6+u*1.7); vec3 p=position*(.72+.62*n); vec4 v=modelViewMatrix*vec4(p,1.); edge=abs(dot(normalize(normalMatrix*normal),normalize(v.xyz))); gl_Position=projectionMatrix*v; }', fragmentShader: field + 'uniform float u; uniform vec3 hot; varying vec3 q; varying float edge; void main(){ float n=fbm(q*3.4+vec3(0.,-u*2.4,0.)),burn=smoothstep(.95,.1,u+(1.-n)*.75-.25); float gone=smoothstep(u*1.15-.12,u*1.15+.10,n+.12)*smoothstep(.02,.45,edge); vec3 fire=mix(hot*.16,mix(hot,vec3(1.,.74,.40),pow(burn,4.)*.7)*(.5+1.5*burn),burn*burn); gl_FragColor=vec4(mix(vec3(.018,.014,.012),fire,burn)*gone,gone*mix(.75,.35,burn)); }' }))); return g })
  const burst = new T.PointLight(hot, 0, 12, 1.8); root.add(burst)
  const done = p => { p.geometry.attributes.position.needsUpdate = p.geometry.attributes.tone.needsUpdate = true }
  const at = new V(), dir = new V()
  function update({ pose, time, clock, sampleAt, strikes, px, bursts = [] }) {
    for (const p of [smoke, dust, sparks]) p.material.uniforms.px.value = px
    const now = sampleAt(time), f = pose.flash * v.muzzle
    flash.visible = f > .02; for (const c of flash.children) { c.material.uniforms.k.value = Math.min(1.4, f); c.material.uniforms.seed.value = Math.floor(time * doc.gun.rate) * 3.7 } flash.position.copy(now.muzzle); flash.quaternion.copy(now.aim); flash.rotateZ(Math.floor(time * doc.gun.rate) * 1.9); flash.scale.setScalar((.35 + .8 * f) * Math.sqrt(doc.gun.bore / .055))
    light.position.copy(now.muzzle); light.intensity = 26 * f
    // The slug covers 60 m/s here: slow enough to read, quick enough to hit.
    const age = pose.flash > 0 ? -Math.log(Math.max(1e-6, pose.flash)) / 38 : 9, travel = 60 * age
    tracer.visible = age < .3 && v.tracer > 0; dir.set(0, 0, -1).applyQuaternion(now.aim)
    tracer.position.copy(now.muzzle).addScaledVector(dir, travel + .8); tracer.quaternion.copy(now.aim); tracer.scale.set(1, 1, 1.6); tracer.material.opacity = Math.min(1, v.tracer * (1 - age / .3))
    trail.visible = pose.trail > .01 && v.trail > 0
    if (trail.visible) for (let i = 0; i < STEPS; i++) {
      const s = sampleAt(Math.max(0, time - i * .0045)), fade = (1 - i / (STEPS - 1)) ** 2.4 * pose.trail * v.trail * .6
      at.lerpVectors(s.hilt, s.tip, .80); trailGeo.attributes.position.setXYZ(2 * i, s.tip.x, s.tip.y, s.tip.z); trailGeo.attributes.position.setXYZ(2 * i + 1, at.x, at.y, at.z)
      trailGeo.attributes.color.setXYZ(2 * i, hot.r * fade * .9, hot.g * fade * .8, hot.b * fade * .7); trailGeo.attributes.color.setXYZ(2 * i + 1, 0, 0, 0)
    }
    trailGeo.attributes.position.needsUpdate = trailGeo.attributes.color.needsUpdate = true
    for (let i = 0; i < 40; i++) {
      const life = (clock * .42 + i / 40) % 1, a = noise(i) * 6.28
      put(smoke, i, now.chimney.x + Math.sin(a + life * 3) * .22 * life, now.chimney.y + 1.5 * life, now.chimney.z + .5 * life + Math.cos(a) * .15 * life, .10, .09, .09, .10 + .45 * life, .30 * v.smoke * (.4 + pose.heat) * Math.min(1, life * 6) * (1 - life))
    }
    const puff = pose.dust, r0 = 1 - puff
    for (let i = 0; i < 36; i++) { const a = i * 2.4, r = .16 + (.25 + .5 * noise(i)) * r0; put(dust, i, now.boot.x + Math.cos(a) * r, .05 + .28 * r0 * noise(i + 50), now.boot.z + Math.sin(a) * r, .33, .29, .26, .10 + .26 * r0, .34 * v.dust * puff) }
    burst.intensity = 0
    blasts.forEach((g, i) => { const b = bursts[i], u = b ? b.age / .6 : 1; g.visible = u < 1 && v.sparks > 0; if (!g.visible) return
      const R = b.radius ?? doc.combat.splash, grow = 1 - (1 - u) ** 3; g.position.set(b.x, .4 + .5 * u, b.z); g.children[0].scale.setScalar(R * .62 * (.25 + .75 * grow)); g.children[0].material.uniforms.u.value = u; if (!i) { burst.position.set(b.x, 1, b.z); burst.intensity = 26 * R * Math.max(0, 1 - u * 2) } })
    let n = 0
    for (const hit of strikes) { const s = time - hit.time; if (s < 0 || s > .6) continue
      for (let i = 0; i < 30 && n < 90; i++, n++) { const a = noise(i + n) * 6.28, u = 2 + 4 * noise(i * 3 + 1), up = 1 + 3.4 * noise(i * 5 + 2)
        put(sparks, n, hit.at.x + Math.cos(a) * u * s * .6, Math.max(.02, hit.at.y + up * s - 4.9 * s * s), hit.at.z + Math.sin(a) * u * s * .6, hot.r * 1.6, hot.g * 1.5, hot.b, .035, v.sparks * (1 - s / .6)) } }
    for (; n < 90; n++) put(sparks, n, 0, -9, 0, 0, 0, 0, .01, 0)
    for (const p of [smoke, dust, sparks]) done(p)
  }
  return { root, update, dispose() { root.traverse(o => { o.geometry?.dispose(); o.material?.dispose() }) } }
}
