// Muzzle flash, tracers and the light they throw. BLOCKOUT.
import * as T from 'three'
export function createSparks({ scene, flares, calm }) {
  const n = 24, pos = new Float32Array(n * 6), age = new Float32Array(n).fill(9), g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3).setUsage(T.DynamicDrawUsage)); const fade = new Float32Array(n * 2); g.setAttribute('fade', new T.BufferAttribute(fade, 1).setUsage(T.DynamicDrawUsage)); let next = 0
  const lines = new T.LineSegments(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexShader: 'attribute float fade; varying float f; void main(){ f=fade; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float f; void main(){ gl_FragColor=vec4(vec3(3.,1.9,.8)*f,1.); }' })); lines.frustumCulled = false; scene.add(lines)
  const star = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, uniforms: { k: { value: 0 }, turn: { value: 0 } }, vertexShader: 'varying vec2 v; void main(){ v=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 v; uniform float k,turn; void main(){ float a=atan(v.y,v.x)+turn,r=length(v),s=(.35+.65*pow(abs(cos(a*2.5)),3.)); float f=smoothstep(s,0.,r); gl_FragColor=vec4(vec3(7.,3.6,1.2)*f*f*k,1.); }' })); star.visible = false; scene.add(star); let flash = 9
  return { step({ dt, events, camera, muzzle, state }) {
    for (const e of events) if (e.tag === 1) {
      pos.set([muzzle.x, muzzle.y, muzzle.z, e.nx, e.ny, e.nz], next * 6); age[next] = 0; next = (next + 1) % n
      if (!e.a) { flash = 0; star.material.uniforms.turn.value = Math.random() * 6; flares.add({ x: muzzle.x, y: muzzle.y + .1, z: muzzle.z, power: calm() ? 9 : 26, life: .07 }) }
    } else if (e.tag === 58) flares.add({ x: e.x + e.nx * .1, y: e.y + e.ny * .1, z: e.z + e.nz * .1, power: 2.5, life: .08, far: 4 })
    for (let i = 0; i < n; i++) { age[i] += dt; const k = Math.max(0, 1 - age[i] / .055); fade[i * 2] = k * .1; fade[i * 2 + 1] = k * .8 } g.attributes.position.needsUpdate = g.attributes.fade.needsUpdate = true
    flash += dt; star.visible = flash < .045; if (star.visible) { star.position.copy(muzzle); star.quaternion.copy(camera.quaternion); star.scale.setScalar(.34 * (1 + flash * 6) * (state.arms[state.me.slot].id === 3 ? 1.7 : 1) * (1 - .4 * state.me.aim)); star.material.uniforms.k.value = 1 - flash / .06 }
  } }
}
