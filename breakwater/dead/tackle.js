// What belongs to the dead but is not a body: thrown nets, mooring blocks, the
// Diver's hose, and the brine a Buoy lets go. All made at the start, so that
// nothing is compiled in the middle of a fight.
import * as T from 'three'
const NETS = 4, SIDE = 15, NODES = 32, STEPS = 4, ROUND = 9, DROPS = 220
const wet = (m, body, uniforms = {}) => { m.onBeforeCompile = s => { Object.assign(s.uniforms, uniforms); s.vertexShader = 'varying vec2 vAt; varying vec3 vRaw;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt=uv; vRaw=position;'); s.fragmentShader = `varying vec2 vAt; varying vec3 vRaw;
  float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); } float soft(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }\n` + s.fragmentShader.replace('#include <roughnessmap_fragment>', `float roughnessFactor=roughness; ${body}`) }; m.customProgramCacheKey = () => body; return m }
export function createTackle({ scene }) {
  const root = new T.Group(); root.name = 'tackle'; scene.add(root); const add = (g, m, shadow = true) => { const o = new T.Mesh(g, m); o.frustumCulled = false; o.castShadow = shadow; o.receiveShadow = true; o.raycast = () => {}; root.add(o); return o }
  // One hidden warm-up draw precompiles the depth and colour materials.
  // After that, inactive props need neither a colour nor a shadow pass.
  let warming = true
  const far = o => { o.position.y = -500; o.visible = warming }
  // Nets: a round sheet of knotted cord with leads round the hem.
  const cord = () => wet(new T.MeshStandardMaterial({ color: 0x8a7a58, roughness: .6, side: T.DoubleSide }), `
    vec2 c=vAt*2.-1.; float r=length(c); vec2 q=vec2(c.x+c.y,c.x-c.y)*6.5,g=abs(fract(q)-.5),w=fwidth(q); float thin=.055,line=min((.5-g.x-thin)/max(w.x,.001),(.5-g.y-thin)/max(w.y,.001)); float knot=length(.5-g)-.13; float hem=abs(r-.96)-.035,lead=length(vec2(fract(atan(c.y,c.x)*4.456)-.5,(r-.96)*9.))-.30;
    if(r>1.03||min(min(line,knot/max(w.x,.001)),min(hem,lead)/max(fwidth(r),.001))>.6) discard; diffuseColor.rgb*=.55+.6*soft(vec3(q*9.,1.)); if(lead<0.) diffuseColor.rgb=vec3(.20,.21,.22); if(soft(vec3(c*5.,7.))>.66) diffuseColor.rgb*=vec3(.35,.45,.22); roughnessFactor=.45;`)
  const netM = cord(), nets = Array.from({ length: NETS }, () => { const g = new T.PlaneGeometry(2, 2, SIDE, SIDE), o = add(g, netM); o.name = 'net'; far(o); return { o, g, at: g.attributes.position, age: 0, spin: 0 } })
  const rest = Float32Array.from(nets[0].at.array)
  function drape(n, t, me, dt) {
    const p = n.at.array, v = Math.hypot(t.vx, t.vy, t.vz) || 1, fx = t.vx / v, fy = t.vy / v, fz = t.vz / v, l = Math.hypot(fx, fz) || 1, rx = fz / l, rz = -fx / l, ux = -fy * rz * -1, uy = fz * rx - fx * rz, uz = -fy * rx; n.spin += dt * 5; n.age += dt
    const open = .28 + .72 * Math.min(1, t.a / .38), cs = Math.cos(n.spin), sn = Math.sin(n.spin), fall = Math.min(1, n.age / .22), held = t.state === 2
    for (let i = 0; i < p.length; i += 3) {
      const a = rest[i], b = rest[i + 1], r = Math.min(1.42, Math.hypot(a, b)), w = Math.atan2(b, a), ripple = Math.sin(w * 5 + n.spin * 2) * .06 * r
      if (t.state === 0) { const x = (a * cs - b * sn) * open, y = (a * sn + b * cs) * open, z = (r * r * .42 - .25) * open + ripple; p[i] = rx * x + ux * y + fx * z; p[i + 1] = uy * y + fy * z; p[i + 2] = rz * x + uz * y + fz * z }
      else if (held) { // Over head and shoulders and down to the shins.
        const out = r < .3 ? r * .75 : .22 + .42 * Math.min(1, (r - .3) * 1.4) + .05 * Math.sin(w * 7), down = r < .3 ? r * .25 : .08 + (r - .3) * 1.55, k = 1 - fall; p[i] = Math.cos(w) * out * (1 + k); p[i + 1] = .98 - Math.min(1.8, down) + k * .5 + .02 * Math.sin(w * 9 + n.age * 14); p[i + 2] = Math.sin(w) * out * (1 + k) }
      else { const lump = .05 + .10 * Math.max(0, Math.sin(a * 5.1 + n.spin) * Math.cos(b * 4.3)) * (1.2 - r * .7); p[i] = a * (.92 + .1 * Math.sin(w * 3)); p[i + 1] = lump * fall + (1 - fall) * .4 * (1 - r); p[i + 2] = b * (.92 + .1 * Math.cos(w * 4)) }
    }
    n.at.needsUpdate = true; n.g.computeVertexNormals(); n.o.visible = true; n.o.position.set(t.x, t.y, t.z)
  }
  // Mooring blocks: a lump of concrete, an iron ring, a tail of chain.
  const stone = new T.BoxGeometry(.72, .56, .62, 5, 5, 5); { const p = stone.attributes.position; for (let i = 0; i < p.count; i++) { const v = new T.Vector3().fromBufferAttribute(p, i), n = v.clone().normalize().multiplyScalar(.46); v.lerp(n, .28); v.multiplyScalar(1 + .035 * Math.sin(v.x * 23 + v.y * 17) * Math.cos(v.z * 19)); p.setXYZ(i, v.x, v.y, v.z) } stone.computeVertexNormals() }
  const stoneM = wet(new T.MeshStandardMaterial({ color: 0x8b8a80, roughness: .85 }), `{ float a=soft(vRaw*9.),b=soft(vRaw*38.); diffuseColor.rgb*=.45+.6*a+.25*b; float weed=smoothstep(.5,.7,soft(vRaw*5.+3.)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.05,.08,.03),weed*.7); roughnessFactor=mix(.85,.25,weed*.8+.2*a); }`)
  const iron = new T.MeshStandardMaterial({ color: 0x5a3422, roughness: .7, metalness: .5 }), blocks = Array.from({ length: 3 }, () => { const o = add(stone, stoneM), ring = new T.Mesh(new T.TorusGeometry(.13, .028, 7, 18), iron); ring.position.y = .34; ring.castShadow = true; o.add(ring); for (let k = 0; k < 4; k++) { const c = new T.Mesh(new T.TorusGeometry(.062, .020, 6, 12), iron); c.scale.y = 1.5; c.position.set(.02 * k, .50 + .14 * k, .03 * Math.sin(k * 2)); c.rotation.y = k * Math.PI / 2; c.castShadow = true; o.add(c) } o.name = 'mooring block'; far(o); return o })
  // The hose: ribbed rubber and canvas, one tube run through every node.
  const rings = (NODES - 1) * STEPS + 1, hg = new T.BufferGeometry(), hp = new Float32Array(rings * ROUND * 3), hn = new Float32Array(rings * ROUND * 3), hu = new Float32Array(rings * ROUND * 2), hi = []
  for (let i = 0; i < rings; i++) for (let k = 0; k < ROUND; k++) { hu.set([i / (rings - 1), k / (ROUND - 1)], (i * ROUND + k) * 2); if (i && k) { const a = i * ROUND + k; hi.push(a, a - 1, a - ROUND, a - 1, a - ROUND - 1, a - ROUND) } }
  hg.setAttribute('position', new T.BufferAttribute(hp, 3).setUsage(T.DynamicDrawUsage)); hg.setAttribute('normal', new T.BufferAttribute(hn, 3).setUsage(T.DynamicDrawUsage)); hg.setAttribute('uv', new T.BufferAttribute(hu, 2)); hg.setIndex(hi)
  // Reflective sleeves identify the section the sight can catch. Keep the
  // weave on the same mesh, behind scenery and unlit while she climbs in.
  const worn = { wear: { value:0 }, liveHose: { value:0 } }
  const rubber = wet(new T.MeshStandardMaterial({color:0xa8542a,roughness:.42}), `{
    float along=vAt.x*29.14;
    float rib=mix(.5+.5*sin(along*110.),.5,smoothstep(.2,1.2,fwidth(along*17.5)));
    diffuseColor.rgb*=.35+.75*rib;
    float slime=smoothstep(.45,.7,soft(vec3(along*3.,vAt.y*4.,2.)));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.05,.065,.03),slime*.7);
    roughnessFactor=mix(.5,.2,slime);
    float hurt=smoothstep(1.-wear,1.05-wear,soft(vec3(along*1.7,vAt.y*2.,9.)));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.75,.80,.78),hurt*.46);
    float seam=abs(fract(along*.5)-.5),width=clamp(fwidth(along*.5),.003,.19);
    float wrap=1.-smoothstep(.115-width,.115+width,seam);
    float cord=soft(vec3(along*40.,vAt.y*30.,1.));
    vec3 band=mix(vec3(.42,.36,.24),vec3(.24,.79,.62),liveHose);
    diffuseColor.rgb=mix(diffuseColor.rgb,band*(.58+.55*cord),wrap);
    totalEmissiveRadiance+=vec3(.11,.46,.32)*wrap*liveHose*(.74+.26*cord);
  }`,worn)
  const compile = rubber.onBeforeCompile
  rubber.onBeforeCompile = s => { compile(s); s.fragmentShader='uniform float wear,liveHose;\n'+s.fragmentShader }
  const hose=add(hg,rubber)
  hose.name='hose'
  far(hose)
  const cosine = Float64Array.from({length:ROUND}, (_,k) => Math.cos(k/(ROUND-1)*Math.PI*2))
  const sine = Float64Array.from({length:ROUND}, (_,k) => Math.sin(k/(ROUND-1)*Math.PI*2))
  const p = [0,0,0], d = [0,0,0]
  function lay(c) {
    const at = (i, k) => c.node[Math.max(0, Math.min(NODES - 1, i)) * 3 + k]; let sx = 1, sy = 0, sz = 0
    for (let i = 0; i < rings; i++) { const n = Math.min(NODES - 2, i / STEPS | 0), t = i / STEPS - n
      for (let k = 0; k < 3; k++) { const a = at(n - 1, k), b = at(n, k), e = at(n + 1, k), f = at(n + 2, k); p[k] = .5 * (2 * b + (e - a) * t + (2 * a - 5 * b + 4 * e - f) * t * t + (3 * b - a - 3 * e + f) * t * t * t); d[k] = .5 * (e - a + 2 * (2 * a - 5 * b + 4 * e - f) * t + 3 * (3 * b - a - 3 * e + f) * t * t) }
      const l = Math.hypot(...d) || 1, x = d[0] / l, y = d[1] / l, z = d[2] / l; let j = sx * x + sy * y + sz * z; sx -= j * x; sy -= j * y; sz -= j * z; let q = Math.hypot(sx, sy, sz); if (q < .01) { sx = z; sy = 0; sz = -x; q = Math.hypot(sx, sz) || 1 } sx /= q; sy /= q; sz /= q; const ox = y * sz - z * sy, oy = z * sx - x * sz, oz = x * sy - y * sx
      for (let k=0; k<ROUND; k++) {
        const u=cosine[k], v=sine[k], o=(i*ROUND+k)*3
        hn[o]=sx*u+ox*v
        hn[o+1]=sy*u+oy*v
        hn[o+2]=sz*u+oz*v
        hp[o]=p[0]+hn[o]*.058
        hp[o+1]=p[1]+hn[o+1]*.058
        hp[o+2]=p[2]+hn[o+2]*.058
      }
    }
    hg.attributes.position.needsUpdate = hg.attributes.normal.needsUpdate = true
  }
  // Brine: drops that are thrown out, fall, and are gone.
  const drop = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), new T.MeshStandardMaterial({ color: 0x9aa04a, roughness: .06, emissive: 0x2a3208 }), DROPS), fly = Array.from({ length: DROPS }, () => ({ t: 0 })), M = new T.Matrix4(), Q = new T.Quaternion(), V = new T.Vector3(), S = new T.Vector3(), Y = new T.Vector3(0, 1, 0); drop.frustumCulled = false; drop.raycast = () => {}; drop.count = 1; drop.setMatrixAt(0, M.makeTranslation(0, -500, 0)); root.add(drop); let next = 0, alive = 0
  function splash(x, y, z, n, v) { for (let k = 0; k < n; k++) { const f = fly[next = (next + 1) % DROPS], a = Math.random() * 6.283, u = Math.random() * 1.5 - .5, s = v * (.4 + .8 * Math.random()), w = Math.sqrt(Math.max(0, 1 - u * u * .8)); Object.assign(f, { t: .5 + .6 * Math.random(), x, y, z, vx: Math.cos(a) * w * s, vy: u * s + 1.5, vz: Math.sin(a) * w * s, r: .012 + .045 * Math.random() ** 3 }) } alive = 1.2 }
  return {
    owns: o => o === root, root,
    reset() {
      for (const net of nets) { far(net.o); net.link = null }
      for (const block of blocks) far(block)
      far(hose)
      for (const f of fly) f.t = 0
      next = alive = 0
      drop.visible = warming
    },
    step({ dt, state, hits = [] }) {
      if (!state) return; let n = 0, b = 0
      for (let i = 88; i < 96; i++) { const t = state.things[i]; if (!t.on) continue; if (t.kind === 8 && n < NETS) { const net = nets[n++]; if (net.link !== i || net.state !== t.state) { net.age = 0; net.link = i; net.state = t.state } drape(net, t, state.me, dt) } else if (t.kind === 12 && b < 3) { const o = blocks[b++]; o.visible = true; if (t.state) o.position.set(t.x, t.y + .22, t.z); else { o.position.set(t.x, t.y, t.z); o.rotation.set(t.a * 6, t.a * 2.3, t.a * 3.1) } } }
      for (; n < NETS; n++) { far(nets[n].o); nets[n].link = null }
      for (; b < 3; b++) far(blocks[b])
      const c = state.cables[1]
      if (c.on && c.kind===2) {
        hose.visible=true
        hose.position.y=0
        worn.wear.value=c.state ? .1 : 1-c.tension
        const wearer=state.foes[state.world.boss-1]
        worn.liveHose.value=+(!c.state && !!wearer?.on && wearer.state!==0)
        lay(c)
      } else far(hose)
      for (const e of hits) { if (e.tag === 38) splash(e.x, e.y, e.z, 150, 6.5); if (e.tag === 43) splash(e.x, e.y, e.z, 50, 3.5); if (e.tag === 30 && e.kind === 4) splash(e.x, e.y, e.z, 5, 2.2) }
      if (alive > 0) { alive -= dt; let k = 0; for (const f of fly) { if (f.t <= 0) continue; f.t -= dt; f.vy -= 9.8 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; const v = Math.hypot(f.vx, f.vy, f.vz) || 1, r = f.r * Math.min(1, f.t * 5); Q.setFromUnitVectors(Y, V.set(f.vx / v, f.vy / v, f.vz / v)); drop.setMatrixAt(k++, M.compose(V.set(f.x, f.y, f.z), Q, S.set(r, r * (1 + v * .28), r))) } drop.count = k; if (k) drop.instanceMatrix.needsUpdate = true }
      drop.visible = warming || alive > 0 && drop.count > 0
      warming = false
    }
  }
}
