// The story as it can be seen: pages, parts, prisms, what the tide leaves, the
// bell on its wire, the boat, the great light, and how a night ends. Everything
// is built while loading and only shown and hidden in play.
import * as T from 'three'
import { mergeGeometries } from './merge.js'
import { heightAt } from '../data/map.js'
import { ranks } from '../data/lines.js'
const brass = 0xb98a3c, copper = 0xb5653a, iron = 0x3f474a, paper = 0xe9dfc3, glass = 0x9fe0d0, rope = 0x8d7a56, wood = 0x6a4a2e, red = 0xb23a22, dark = 0x15191b
// One lump from several simple ones: [geometry, colour, x, y, z, turn x, turn y, turn z, stretch].
function lump(list) { return mergeGeometries(list.map(([g, hue, x = 0, y = 0, z = 0, a = 0, b = 0, c = 0, s = [1, 1, 1]]) => { const o = (g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(a, b, c)), new T.Vector3(...s))), n = o.attributes.position.count, col = new Float32Array(n * 3), k = new T.Color(hue); for (let i = 0; i < n; i++) k.toArray(col, i * 3); o.setAttribute('color', new T.BufferAttribute(col, 3)); return o })) }
const box = (w, h, d) => new T.BoxGeometry(w, h, d), tube = (r, R, h, n = 14, open = false) => new T.CylinderGeometry(r, R, h, n, 1, open), ring = (r, t, a = Math.PI * 2) => new T.TorusGeometry(r, t, 7, 22, a), ball = (r, n = 12) => new T.SphereGeometry(r, n, 8), turned = list => new T.LatheGeometry(list.map(([x, y]) => new T.Vector2(x, y)), 26)
const bellShape = [[0, 1.02], [.1, 1], [.2, .92], [.25, .72], [.29, .42], [.38, .16], [.52, 0], [.49, 0], [.34, .18], [.25, .42], [.21, .72], [0, .86]]
const shapes = {
  page: () => [[box(.23, .006, .31), paper, 0, .02, 0, .04, .3], [box(.22, .004, .30), 0xd5c79f, .05, .012, .03, 0, -.2], [ball(.07, 7), 0x555a58, .07, .06, -.09, 0, 0, 0, [1, .7, 1.2]], ...[...Array(8)].map((_, i) => [box(.15 - (i % 3) * .03, .002, .006), 0x3b3a4a, -.012 + (i % 2) * .008, .026, -.11 + i * .028, .04, .3])],
  key: () => [[ring(.10, .012), brass, 0, .03, 0, Math.PI / 2], [tube(.014, .014, .22), brass, .16, .04, 0, 0, 0, Math.PI / 2], [box(.05, .012, .06), brass, .25, .04, .03], [box(.02, .012, .04), brass, .20, .04, .025], [box(.20, .02, .28), 0x2b3436, -.18, .015, .05, 0, .4], ...[0, 1, 2, 3].map(i => [box(.13, .004, .006), 0xc9d2cc, -.18, .028, -.03 + i * .05, 0, .4])],
  part5: () => [[tube(.16, .16, .22, 18), 0x5c656a, 0, .18, 0, 0, 0, Math.PI / 2], [tube(.24, .24, .03, 20), iron, -.13, .24, 0, 0, 0, Math.PI / 2], [tube(.24, .24, .03, 20), iron, .13, .24, 0, 0, 0, Math.PI / 2], ...[-2, -1, 0, 1, 2].map(i => [ring(.175, .018), 0x8c969a, i * .04, .21, 0, 0, Math.PI / 2])],
  part6: () => [...[0, 1, 2, 3, 4].map(i => [ring(.17 + (i % 2) * .008, .026), copper, 0, .05 + i * .045, 0, Math.PI / 2]), [tube(.10, .10, .28), dark, 0, .15, 0], [box(.05, .05, .16), brass, .19, .08, 0]],
  part7: () => [[new T.OctahedronGeometry(.16, 0), glass, 0, .22, 0, 0, .4, 0, [.8, 1.4, .8]], [ring(.12, .015), brass, 0, .10, 0, Math.PI / 2], [ring(.09, .015), brass, 0, .36, 0, Math.PI / 2]],
  part8: () => [[tube(.13, .15, .32, 16), 0x6fa3a8, 0, .17, 0], [tube(.155, .155, .14, 16), 0x8f9698, 0, .10, 0], [tube(.05, .06, .07), dark, 0, .36, 0], [tube(.012, .012, .16), brass, 0, .45, 0], [ball(.035), brass, 0, .54, 0]],
  part9: () => [[turned([[.05, 0], [.06, .12], [.09, .22], [.17, .32], [.26, .38], [.25, .39], [.15, .34], [.07, .22], [.04, .12], [.03, 0]]), brass, -.1, .14, 0, 0, 0, -1.2], [ring(.10, .02), copper, -.16, .12, 0, 0, .4]],
  part10: () => [[turned([[0, 0], [.11, .02], [.12, .10], [.08, .28], [.035, .40], [0, .41]]), 0x6d7277, 0, .03, 0, 0, 0, .25], [ring(.045, .012), iron, -.115, .44, 0], [ring(.15, .016), rope, .1, .02, .06, Math.PI / 2], [ring(.12, .016), rope, .12, .05, .05, Math.PI / 2]],
  prism: () => [[new T.CylinderGeometry(.20, .26, .50, 3), glass, 0, .30, 0, 0, .3], [ring(.25, .02), brass, 0, .05, 0, Math.PI / 2], [ring(.20, .02), brass, 0, .56, 0, Math.PI / 2]],
  left1: () => [[box(.34, .20, .22), 0x59624a, 0, .10, 0], [box(.36, .03, .24), 0x454d3a, 0, .21, 0], ...[...Array(8)].map((_, i) => [tube(.014, .014, .10, 8), brass, -.13 + i * .037, .27, i % 2 ? .04 : -.03])],
  left2: () => [[turned([[0, 0], [.10, .01], [.11, .05], [.11, .22], [.05, .30], [.035, .33], [.035, .42], [0, .42]]), 0x0e1613, 0, 0, 0], [tube(.036, .036, .06), rope, 0, .45, 0], [box(.13, .09, .01), paper, 0, .15, .106]],
  left3: () => [[ring(.18, .035), 0x2f6d66, 0, .05, 0, Math.PI / 2], [ring(.14, .035), 0x3b8076, 0, .11, 0, Math.PI / 2], [ring(.09, .03), 0x4c9a8c, 0, .16, 0, Math.PI / 2], [ball(.06), glass, 0, .22, 0]],
  left4: () => [[ball(.17), 0x8a7348, 0, .15, 0, 0, 0, 0, [1, .95, 1]], [tube(.05, .09, .10), 0x8a7348, 0, .33, 0], [ring(.06, .015), rope, 0, .31, 0, Math.PI / 2], ...[0, 1, 2, 3, 4].map(i => [tube(.035, .035, .008, 12), brass, .16 + (i % 2) * .05, .01 + i * .009, -.1 + i * .03])],
  net: () => [[ball(.34, 9), 0x35423c, 0, .14, 0, 0, .5, 0, [1.2, .55, 1]], [ring(.36, .03), rope, 0, .06, 0, Math.PI / 2], ...[0, 1, 2, 3].map(i => [ring(.33, .012), rope, 0, .10, 0, 0, i * .8, 0, [1.15, .62, 1.15]]), [ball(.06, 7), 0xc07a34, .36, .08, .1], [ball(.06, 7), 0xc07a34, -.3, .08, -.2]],
  long: () => [[box(.09, .10, .62), 0x2b3032, 0, .40, 0, -.25, .5], [tube(.022, .022, .5), 0x3f474a, -.19, .53, -.34, Math.PI / 2 - .25, .5], [box(.06, .16, .24), wood, .15, .30, .28, -.35, .5]],
  bell: () => [[turned(bellShape), brass, 0, 0, 0], [ring(.10, .03), iron, 0, 1.08, 0], [ball(.075), iron, 0, .04, 0], [tube(.02, .02, .7), iron, 0, .4, 0]],
  frame: () => [[box(.12, 2.6, .12), 0x4f3c28, -.75, 1.3, 0], [box(.12, 2.6, .12), 0x4f3c28, .75, 1.3, 0], [box(1.8, .14, .16), 0x4f3c28, 0, 2.6, 0], [box(.09, 1, .09), 0x4f3c28, -.42, 2.2, 0, 0, 0, -.7], [box(.09, 1, .09), 0x4f3c28, .42, 2.2, 0, 0, 0, .7]],
  boat: () => { const s = new T.Shape(); s.moveTo(-3, 0); s.quadraticCurveTo(-3, 1.1, -2.4, 1.15); s.lineTo(1.6, 1.05); s.quadraticCurveTo(3, .8, 3.8, 0); s.quadraticCurveTo(3, -.8, 1.6, -1.05); s.lineTo(-2.4, -1.15); s.quadraticCurveTo(-3, -1.1, -3, 0); const hull = new T.ExtrudeGeometry(s, { depth: 1.1, bevelEnabled: true, bevelSize: .12, bevelThickness: .2, bevelSegments: 2, curveSegments: 10 }), deck = new T.ShapeGeometry(s, 10)
    return [[hull, 0x27424a, 0, -.45, 0, -Math.PI / 2, 0, 0, [1, 1, 1]], [deck, 0x7a6243, 0, .87, 0, -Math.PI / 2], [box(1.5, 1.35, 1.4), 0xb9b19a, -.9, 1.5, 0], [box(1.7, .1, 1.6), red, -.9, 2.2, 0], [box(.05, .5, 1.1), 0x1b2a2e, -.13, 1.75, 0], [tube(.05, .06, 2.4), wood, .6, 2, 0], [tube(.13, .13, .5), dark, -1.5, 2.5, 0], ...[-1, 1].flatMap(z => [0, 1, 2].map(i => [ring(.22, .08), dark, -1.6 + i * 1.7, .55, z * 1.24])) ] }
}
// Slots 88–95 can also be occupied by projectiles. Never put a pickup
// model or a light on one of those, or on a prism that is being carried.
export function pickupName(slot, t) {
  if (!t.on || t.link > 0) return null
  if (t.kind === 14) return 'prism'
  if (t.kind !== 13) return null
  if (slot >= 70 && slot <= 75) return 'part' + (t.state - 10)
  if (slot >= 80 && slot <= 83) return 'page'
  if (slot === 87) return 'key'
  if (slot === 88 || slot === 89) return 'net'
  if (slot >= 92 && t.state > 0 && t.state < 5) return 'left' + t.state
  return null
}

// A patch reflected on the wet floor and a glint just above the object,
// depth tested against walls and actors. One draw for all visible objects,
// no real lights, scene copies, per-item materials or hot-path allocations.
export function pickupLights() {
  const g = new T.InstancedBufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute([
    -1,-1,0, 1,-1,0, 1,1,0, -1,1,0,
    -1,-1,1, 1,-1,1, 1,1,1, -1,1,1
  ], 3))
  g.setIndex([0,1,2, 2,3,0, 4,5,6, 6,7,4])
  const slot = n => new T.InstancedBufferAttribute(new Float32Array((96 - 65) * n), n).setUsage(T.DynamicDrawUsage)
  const spot = slot(4), hue = slot(3), color = new T.Color()
  g.setAttribute('spot', spot)
  g.setAttribute('hue', hue)
  const material = new T.ShaderMaterial({
    transparent: true, blending: T.AdditiveBlending, depthWrite: false,
    vertexShader: `
      attribute vec4 spot;
      attribute vec3 hue;
      varying vec3 mark, radiance;
      void main() {
        mark = position;
        radiance = hue.rgb;
        vec4 center = modelViewMatrix * vec4(spot.xyz, 1.);
        if (position.z < .5) {
          center += modelViewMatrix * vec4(position.x * .70, .028, -position.y * .70, 0.);
        } else {
          center += modelViewMatrix * vec4(0., spot.w, 0., 0.);
          center.xy += position.xy * (.47 + .018 * clamp(-center.z, 0., 16.));
        }
        gl_Position = projectionMatrix * center;
      }`,
    fragmentShader: `
      varying vec3 mark, radiance;
      void main() {
        float r = dot(mark.xy, mark.xy);
        float light = max(0., 1. - r);
        light *= light;
        if (mark.z < .5) {
          light *= .31 * light;
        } else {
          vec2 axes = abs(mark.xy);
          float streak = max(0., 1. - (min(axes.x, axes.y) * 45. + max(axes.x, axes.y) * 2.8));
          float core = max(0., 1. - r * 96.);
          light = light * light * .20 + .9 * streak * streak + 1.45 * core * core;
        }
        gl_FragColor = vec4(radiance * light, 1.);
      }`
  })
  const mesh = new T.Mesh(g, material)
  mesh.name = 'Pickup glints'
  mesh.frustumCulled = false
  mesh.visible = false
  let count = 0
  return {
    mesh,
    add(t, high, tint, gain) {
      color.setHex(tint)
      spot.setXYZW(count, t.x, t.y, t.z, high)
      hue.setXYZ(count++, color.r * gain, color.g * gain, color.b * gain)
    },
    finish() {
      mesh.visible = count > 0
      if (count) spot.needsUpdate = hue.needsUpdate = true
      g.instanceCount = count
      count = 0
    }
  }
}
// The sign on the lamp: long, short, then three long. Seconds lit and dark.
const sign = [.9, .35, .3, .35, .9, .35, .9, .35, .9, 2.2], signLong = sign.reduce((a, b) => a + b); const signOn = t => { t %= signLong; for (let i = 0; i < sign.length; i++) { if (t < sign[i]) return i % 2 === 0; t -= sign[i] } return false }
const titles = { 1: 'The sea has the island', 2: 'Relieved', 3: 'They are home' }
const soft = () => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(.25, '#ffffff90'); r.addColorStop(1, '#fff0'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c) }
export function createTale({ scene, flares, lens }) {
  // Nothing here has been dry or clean for years: paint gone dark, rust in blotches, bare metal where it is handled.
  const worn = (m, rust) => { m.onBeforeCompile = s => { s.vertexShader = 'varying vec3 own_;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nown_=position;')
    s.fragmentShader = `varying vec3 own_; float wornH(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); } float wornN(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(wornH(i),wornH(i+vec3(1,0,0)),f.x),mix(wornH(i+vec3(0,1,0)),wornH(i+vec3(1,1,0)),f.x),f.y),mix(mix(wornH(i+vec3(0,0,1)),wornH(i+vec3(1,0,1)),f.x),mix(wornH(i+vec3(0,1,1)),wornH(i+vec3(1,1,1)),f.x),f.y),f.z); } float wornA,wornB;\n` + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>\n{ wornA=wornN(own_*13.)*.6+wornN(own_*37.)*.4; wornB=wornN(own_*90.); float r=smoothstep(.52,.70,wornA)*${rust.toFixed(2)}; diffuseColor.rgb*=.30+.34*wornB+.16*wornA; diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.10,.036,.014),vec3(.030,.016,.010),wornB),r); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+.45*(wornA-.42)+.18*(wornB-.5),.08,1.);') }; return m }
  const root = new T.Group(), made = {}, dull = worn(new T.MeshStandardMaterial({ vertexColors: true, roughness: .62, metalness: .25 }), .75), bright = worn(new T.MeshStandardMaterial({ vertexColors: true, roughness: .34, metalness: .8 }), .35), clear = worn(new T.MeshStandardMaterial({ vertexColors: true, roughness: .12, metalness: .3, emissive: 0x1d6a5c, emissiveIntensity: .16 }), 0); scene.add(root)
  const skin = { page: dull, key: bright, part5: bright, part6: bright, part7: clear, part8: clear, part9: bright, part10: bright, prism: clear, left1: dull, left2: bright, left3: clear, left4: dull, net: dull, long: bright, bell: bright, frame: dull, boat: dull }
  const geo = k => made[k] ??= lump(shapes[k]()), piece = k => { const m = new T.Mesh(geo(k), skin[k]); m.castShadow = true; m.visible = false; root.add(m); return m }
  const slots = new Map(), pool = new Map(), take = k => { const free = pool.get(k)?.pop(); return free ?? piece(k) }; for (const k in shapes) { const m = piece(k); if (!['bell', 'frame', 'boat'].includes(k)) pool.set(k, [m]); else made['the ' + k] = m }
  // A glint over what can be taken, so that it is found in the dark.
  const glow = soft(), hue = { page: 0xfff0c4, key: 0xffcf70, prism: 0x8ff5dd, net: 0xffd9a0, left1: 0xffcf70, left2: 0xff6a4e, left3: 0x6ff0dc, left4: 0xffd23e }, spark = (c, size) => { const s = new T.Sprite(new T.SpriteMaterial({ map: glow, color: c, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); s.scale.setScalar(size); s.visible = false; root.add(s); return s }
  const glints = pickupLights()
  root.add(glints.mesh)
  const hut = spark(0xffc266, 1.4), flare = spark(0xff4a30, 3), lampSpark = spark(0xfff0cc, 9), bow = spark(0xffd9a0, .9)
  const bell = made['the bell'], frame = made['the frame'], ship = made['the boat']; frame.position.set(30.5, 1.2, 8.9); const held = piece('prism'); held.scale.setScalar(.8)
  // The great light: a long cone, brightest at the glass, seen from inside and out.
  const cone = new T.Mesh(new T.ConeGeometry(1, 1, 40, 1, true).translate(0, -.5, 0).rotateX(-Math.PI / 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { k: { value: 0 }, t: { value: 0 } }, vertexShader: 'varying float a,q;varying vec3 n,e;void main(){a=clamp(position.z,0.,1.);vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);e=-normalize(p.xyz);q=smoothstep(1.,14.,-p.z);gl_Position=projectionMatrix*p;}', fragmentShader: 'uniform float k,t;varying float a,q;varying vec3 n,e;void main(){float r=pow(abs(dot(normalize(n),normalize(e))),1.6);gl_FragColor=vec4(vec3(1.,.88,.62)*k*r*q*(1.-a*.8)*(.92+.08*sin(a*60.-t*9.)),1.);}' })); cone.visible = false; cone.frustumCulled = false; root.add(cone)
  const from = new T.Vector3(27, 20.4, 3), to = new T.Vector3(), sky = new T.Color(), v = new T.Vector3(), eyeAt = new T.Vector3(), eyeTo = new T.Vector3(); let clock = 0, ended = 0, fired = 9, shipAt = 60, lit = 0
  const aim = (x, y, z, wide, k) => { to.set(x, y, z); cone.visible = k > .01; const d = from.distanceTo(to); cone.position.copy(from); cone.up.set(0, 1, 0); cone.lookAt(to); cone.scale.set(wide, wide, d); cone.material.uniforms.k.value = k; cone.material.uniforms.t.value = clock }
  return {
    over: how => ({ title: titles[how] ?? titles[1], ranks }),
    // How long the end is looked at before the page comes up.
    hold: how => ({ 1: 2.6, 2: 9, 3: 16 })[how] ?? 2.6,
    reset() { ended = 0; fired = 9; shipAt = 60; lit = 0 },
    step({ dt, state, me, events, camera, calm }) {
      const w = state.world, over = w.over
      clock += dt
      for (const e of events) if (e.tag === 96 && e.kind === 2) fired = 0
      for (let i = 65; i < 96; i++) {
        const t = state.things[i], k = pickupName(i, t)
        let s = slots.get(i)
        if (s && s.k !== k) {
          s.m.visible = false
          pool.get(s.k).push(s.m)
          slots.delete(i)
          s = null
        }
        if (!k || !shapes[k]) continue
        if (!s) slots.set(i, s = { k, m: take(k), born: clock })
        const m = s.m, left = k.startsWith('left'), up = left ? .25 + (calm ? 0 : Math.sin(clock * 2.4 + i) * .05) : 0
        const d = Math.hypot(t.x - me.x, t.z - me.z)
        m.visible = d < 45
        m.position.set(t.x, t.y + up, t.z)
        m.rotation.y = left && !calm ? clock * 1.4 : i * 1.7
        m.scale.setScalar(left ? 1.25 * Math.min(1, (clock - s.born) * 4 + .1) : 1.25)
        if (d >= 26 || k === 'prism' && state.me.carry) continue
        const high = k === 'page' || k === 'key' ? .135 : k === 'prism' ? .72 : .4
        const pulse = calm ? .86 : .88 + .18 * Math.sin(clock * 2.6 + i)
        glints.add(t, high + up, hue[k] ?? 0xffc976, pulse * Math.min(1, (26 - d) / 8))
      }
      glints.finish()
      // A prism under one arm.
      held.visible = state.me.carry > 0 && !over; if (held.visible) { v.set(-.34, -.42, -.62).applyQuaternion(camera.quaternion).add(camera.position); held.position.copy(v); held.quaternion.copy(camera.quaternion) }
      // The bell comes up out of the sea by the wreck, and then hangs in the court.
      const up = w.spare[5] === 2 ? w.quest_t : 0, home = w.quest_bits & 1 << 11; bell.visible = up > .05 || !!home; frame.visible = !!home; if (home) { bell.position.set(30.5, 2.45, 8.9); bell.rotation.z = w.quest_bits & 1 << 17 ? Math.sin(clock * 5) * .35 : Math.sin(clock * .7) * .03; bell.scale.setScalar(1) } else { bell.position.set(-24, -3 + up * 5.5, 21.9); bell.rotation.z = Math.sin(clock * 1.3) * .08; bell.scale.setScalar(1.6) }
      // Somebody in the hut keys his name, over and over.
      const waits = w.quest >= 2 && !(w.quest_bits & 1 << 16) && w.phase === 0 || w.quest === 5; hut.visible = waits && signOn(clock); hut.position.set(20.75, 6, -13.2); hut.material.opacity = .9
      // The flare, and the boat that answers it.
      fired += dt; flare.visible = fired < 7; if (flare.visible) { const h = Math.min(34, fired * 24) - Math.max(0, fired - 1.5) * 1.6; flare.position.set(-31 + fired * .6, 2 + h, 28); flare.material.opacity = Math.min(1, (7 - fired) * .7); if (dt) flares.add({ x: flare.position.x, y: Math.min(12, flare.position.y), z: 28, hue: 0xff5236, power: calm ? 60 : 170, life: .05, far: 46 }) }
      const want = w.boat === 3 || over === 2 ? 0 : w.boat === 2 ? 8 + 46 * w.boat_t / 75 : 60; shipAt += (want - shipAt) * (1 - Math.exp(-dt * .8)); ship.visible = bow.visible = shipAt < 56; if (ship.visible && over !== 2) { ship.position.set(-37.6 - shipAt, w.water - .1 + Math.sin(clock * 1.1) * .10, 30 + shipAt * .4); ship.rotation.set(Math.sin(clock * .9) * .05, -.35, Math.sin(clock * 1.3) * .03) } bow.position.copy(ship.position); bow.position.y += 3.1; bow.material.opacity = .8
      // The light. In the last hour it goes where you look; after the bell it turns for them all.
      const land = state.things[79], burns = w.phase === 3 && w.spare[5] === 3, done = w.quest_bits & 1 << 17 && !w.night; lit += ((burns || done || over === 3 ? 1 : 0) - lit) * (1 - Math.exp(-dt * 2)); if (burns && land.on) aim(land.x, heightAt(land.x, land.z), land.z, 2.6, .30 * lit); else if (done || over === 3) { const a = clock * .5; aim(27 + Math.sin(a) * 60, 6, 3 + Math.cos(a) * 60, 5, .30 * lit) } else cone.visible = false
      if (burns && land.on && dt) flares.add({ x: land.x, y: land.y + 2.6, z: land.z, hue: 0xffe0a8, power: 90, life: .05, far: 11 }); lampSpark.visible = lit > .02; lampSpark.position.copy(from); lampSpark.material.opacity = lit
      if (over > 1) ended += dt
    },
    // Morning comes up over whatever the light says.
    dawn(over) { if (over !== 3) return; const k = Math.min(1, ended / 12); lens.air.fog.value.lerp(sky.setRGB(.46, .31, .22), k * .7); lens.air.glare.value.lerp(sky.setRGB(.7, .38, .14), k * .8) },
    // The two ends that are watched from outside. True when the camera has been taken.
    camera(cam, over) {
      if (over < 2) return false; const t = ended; if (over === 2) { const k = t / 9; eyeAt.set(-39 - k * 26, 2.6 + k * 1.8 + Math.sin(t * 1.1) * .12, 30.5 + k * 9); eyeTo.set(-6, 5 + k * 3, 8); ship.position.set(-41.5 - k * 26, -1.3 + Math.sin(t * 1.1) * .12, 31.2 + k * 9.4); ship.rotation.set(Math.sin(t * .9) * .05, -.32, 0) } else { const a = 1.1 + t * .035, r = 46 - t * .5; eyeAt.set(27 + Math.sin(a) * r, 9 + t * .7, 3 + Math.cos(a) * r); eyeTo.set(24, 11, 3) }
      cam.position.copy(eyeAt); cam.up.set(0, 1, 0); cam.lookAt(eyeTo); cam.updateMatrixWorld(); return true
    }
  }
}
