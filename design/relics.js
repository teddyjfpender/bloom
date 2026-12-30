// The things a move leaves standing in the hall for a while: the ring on the
// floor and the chains that hold whoever is in it, the chain the cleaver flies
// on, and headstones broken up through the paving. Sprays and light belong to
// cinders.js; this only draws what play.js says is there, so it keeps no clock.
import * as T from 'three'
import { noise } from './surface.js'
import { keepLit } from './flares.js'
import { kinds } from './foes.js'
const V = T.Vector3, LINKS = 220, STONES = 14, turn = Math.PI * 2, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), pale = { r: .50, g: .66, b: 1 }
// Out on its chain the weapon is where the rules say it strikes, on the rig that
// is seen and on the hidden one its trail is read from.
export function throwBlade(rig, s) {
  const blade = rig.joints.blade, k = rig.root.scale.x, o = s.haul, u = s.bell ?? 0; let x, z, out, y, roll
  if (o) { const dx = o.x - s.x, dz = o.z - s.z, c = Math.cos(s.yaw), n = Math.sin(s.yaw); x = c * dx - n * dz; z = n * dx + c * dz; out = Math.atan2(-x, -z); y = 1.18; roll = o.d * 1.7 }
  else if (u > 0 && u < 1) { const d = (s.girth ?? .7) + 4.2 * clamp(u / .14) * clamp((1 - u) / .10); out = -1.1 + (turn + .3) * u; x = -Math.sin(out) * d; z = -Math.cos(out) * d; y = 1.12 + .12 * Math.sin(u * turn); roll = Math.PI / 2 }
  else return false
  blade.position.set(x / k, y / k, z / k); blade.rotation.set(-.06, out, roll, 'YXZ'); blade.updateMatrixWorld(true); return true
}
export function createRelics(ember) {
  const root = new T.Group(), hot = new T.Color(ember); root.name = 'relics'
  // The ring: iron laid in the paving, pale where it is yours and at rest, and
  // furnace red as a burst is charged. Its rim burns away as its time runs out.
  const floor = new T.Mesh(new T.PlaneGeometry(2.3, 2.3).rotateX(-Math.PI / 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
    uniforms: { hot: { value: hot }, r0: { value: 3.5 }, age: { value: 0 }, left: { value: 1 }, heat: { value: 0 }, ready: { value: 0 }, clock: { value: 0 } },
    vertexShader: 'varying vec2 p; void main(){ p=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: noise + `varying vec2 p; uniform vec3 hot; uniform float r0,age,left,heat,ready,clock;
      float line(float d,float w){ return smoothstep(w,w*.35,abs(d)); }
      void main(){ float r=length(p),m=1./r0,a=atan(p.y,p.x)/6.2831853+.5,grown=smoothstep(0.,.16,age); if(r>1.12) discard; float R=mix(.25,1.,grown);
        float worn=.55+.45*fbm(vec3(p*r0*2.2,3.)),gone=smoothstep(left-.03,left,a),x=a*floor(r0*9.),f=fract(x)-.5,odd=mod(floor(x),2.);
        // A chain run round the rim, every other link seen edge on.
        float across=(r-R+.075*m)/m,link=odd>.5?line(across,.030)*step(abs(f),.46):line(length(vec2(f*1.15,across*3.6))-.46,.13);
        float rim=line((r-R)/m,.035)+.5*line((r-R+.17*m)/m,.018),b=fract(a*8.+clock*.02)-.5,spoke=line(b*r*r0*.785,.022)*smoothstep(.20,.34,r)*step(r,.93*R),inner=line((r-.30)/m,.028)+line((r-.36)/m,.012);
        float hooks=line(abs(b*r*r0*.785)-(R-r)*r0*.55,.026)*step(R-.30*m,r)*step(r,R);
        float fill=smoothstep(.15,1.,r)*step(r,R),smoulder=fbm(vec3(p*r0*1.3,clock*.6));
        float v=(rim*1.3+link*.95)*(1.-.72*gone)+spoke*.26+inner*.45+hooks*.7+fill*.05+exp(-age*7.)*fill*.45;
        vec3 cool=vec3(.36,.52,1.),tint=mix(cool,hot*1.25,heat); v+=heat*(fill*(.10+.55*smoulder*heat)+line((r-R*heat)/m,.10)*.8)+ready*(rim*1.1+fill*.18);
        float fade=smoothstep(0.,.06,left),dark=smoothstep(1.02,.97,r)*step(r,1.02)*(.34+.22*fill); gl_FragColor=vec4(tint*v*worn*fade*1.25,clamp(dark,0.,.7)*fade*grown); }` }))
  floor.renderOrder = 2; floor.frustumCulled = false; floor.visible = false; floor.raycast = () => {}; root.add(floor)
  // Every chain is one draw of the same forged link.
  const link = new T.TorusGeometry(.5, .17, 5, 10).scale(.62, 1, 1), iron = new T.MeshStandardMaterial({ color: 0xffffff, roughness: .42, metalness: .9, emissive: 0x2c3c66, emissiveIntensity: .35 }), links = new T.InstancedMesh(link, iron, LINKS); links.instanceMatrix.setUsage(T.DynamicDrawUsage); links.frustumCulled = false; links.castShadow = true; links.count = 1; links.visible = false; links.raycast = () => {}; root.add(links)
  // A headstone: round shouldered, chipped, thicker at the foot.
  const arch = new T.Shape(); arch.moveTo(-.40, -.9); arch.lineTo(-.40, .62); arch.absarc(0, .62, .40, Math.PI, 0, true); arch.lineTo(.40, -.9); arch.closePath()
  const slab = new T.ExtrudeGeometry(arch, { depth: .17, bevelEnabled: true, bevelThickness: .035, bevelSize: .035, bevelSegments: 1, curveSegments: 7 }).translate(0, 0, -.085), sp = slab.attributes.position; for (let i = 0; i < sp.count; i++) { const x = sp.getX(i), y = sp.getY(i), z = sp.getZ(i), h = Math.sin(x * 41.3 + y * 27.7) * 9173.1, n = h - Math.floor(h) - .5; sp.setXYZ(i, x + n * .035, y + n * .05, z * (1.25 - .25 * y)) } slab.computeVertexNormals()
  const heads = new T.InstancedMesh(slab, new T.MeshStandardMaterial({ color: 0x5a544d, roughness: .94, flatShading: true }), STONES); heads.instanceMatrix.setUsage(T.DynamicDrawUsage); heads.frustumCulled = false; heads.castShadow = heads.receiveShadow = true; heads.count = 1; heads.visible = false; heads.raycast = () => {}; root.add(heads)
  const M = new T.Matrix4(), Q = new T.Quaternion(), R = new T.Quaternion(), S = new V(), A = new V(), B = new V(), D = new V(), up = new V(0, 1, 0), axis = new V(0, 1, 0), E = new T.Euler(), dark = new T.Color(.20, .185, .18), lit = new T.Color(.42, .50, .72), red = new T.Color(); let n = 0
  // A run of links from a to b, sagging a little, turned quarter about by turns.
  function chain(a, b, size, sag, hue) {
    const long = D.subVectors(b, a).length(), count = Math.min(LINKS - n, Math.ceil(long / (size * .72))); if (!(long > .05)) return
    D.divideScalar(long); for (let i = 0; i < count; i++) { const u = (i + .5) / count; S.copy(a).addScaledVector(D, long * u); S.y -= sag * 4 * u * (1 - u); Q.setFromUnitVectors(up, D); R.setFromAxisAngle(axis, i % 2 ? Math.PI / 2 : 0); Q.multiply(R); M.compose(S, Q, B2.setScalar(size)); links.setMatrixAt(n, M); links.setColorAt(n++, hue) }
  }
  const B2 = new V(), hand = new V()
  links.setColorAt(0, dark); links.setMatrixAt(0, M.makeScale(0, 0, 0)); heads.setMatrixAt(0, M)
  return {
    root,
    // s: the state of play. warden: the rig as it is posed this frame.
    update(clock, s, warden, playing) {
      const o = playing ? s.ring : null, u = floor.material.uniforms, w = s.winding?.slot === 'ring' ? s.winding : null, about = o ?? (w ? { x: s.x, z: s.z, r: 3.5, age: w.t, life: 9 } : null); floor.visible = playing && !!about; n = 0
      if (floor.visible) { floor.position.set(about.x, .028, about.z); floor.scale.set(about.r, 1, about.r); u.r0.value = about.r; u.age.value = about.age; u.left.value = clamp(1 - about.age / about.life); u.clock.value = clock; u.heat.value += ((w ? .15 + .85 * w.k : 0) - u.heat.value) * .35; u.ready.value = w?.ready ? .6 + .4 * Math.sin(clock * 9) : 0; red.copy(lit).lerp(hot, u.heat.value)
        keepLit(about.x, .5, about.z, w ? red : pale, 5 + 7 * u.heat.value, about.r + 1.2) }
      // Three chains to each body the ring holds, from the floor round its feet to its middle.
      if (o) for (const f of s.foes) { if (!(f.bound > 0) || f.out || n > LINKS - 40) continue; const k = kinds[f.kind], tall = k.tall ?? 1, strain = .05 * Math.sin(clock * 17 + f.x * 3); for (let i = 0; i < 3; i++) { const a = i * turn / 3 + f.z; A.set(f.x + Math.cos(a) * (k.body + .75), .02, f.z + Math.sin(a) * (k.body + .75)); B.set(f.x + Math.cos(a + 2.4) * k.body * .55 + strain, (.75 + .28 * i) * tall, f.z + Math.sin(a + 2.4) * k.body * .55); chain(A, B, .15, .04, red) } }
      if (playing && (s.haul || s.bell > 0 && s.bell < 1)) { warden.joints.handR.getWorldPosition(hand); warden.joints.blade.getWorldPosition(A); chain(hand, A, .19, s.haul?.back === false ? .10 : .02, dark) }
      links.visible = n > 0; links.count = Math.max(1, n); if (n) { links.instanceMatrix.needsUpdate = true; links.instanceColor.needsUpdate = true }
      // Up in a tenth of a second, past where it settles; down again slowly.
      let m = 0; if (playing) for (const g of s.graves ?? []) { if (g.age < 0 || m >= STONES) continue; const t = g.age, rise = t < .10 ? 1 - (1 - t / .10) ** 3 : 1, over = .16 * Math.exp(-t * 9) * Math.sin(t * 26), sink = clamp((t - 1.15) / .55), big = .92 + .30 * ((g.n * .618) % 1) + (g.last ? .25 : 0)
        E.set(-.16 - .10 * ((g.n * .37) % 1), g.yaw, (g.n % 2 ? 1 : -1) * .10, 'YXZ'); heads.setMatrixAt(m++, M.compose(A.set(g.x, -1.05 * big + 1.72 * big * rise + over - 1.9 * sink * sink, g.z), Q.setFromEuler(E), S.setScalar(big))) }
      heads.visible = m > 0; heads.count = Math.max(1, m); if (m) heads.instanceMatrix.needsUpdate = true
    },
    dispose() { root.traverse(o => { o.geometry?.dispose(); o.material?.dispose() }) }
  }
}
