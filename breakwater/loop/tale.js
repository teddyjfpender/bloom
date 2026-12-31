// The story as it can be seen: pages, parts, prisms, what the tide leaves, the
// bell on its wire, the boat, the great light, and how a night ends. Everything
// is built while loading and only shown and hidden in play.
import * as T from 'three'
import { mergeGeometries } from './merge.js'
import { heightAt } from '../data/map.js'
import { posts } from '../data/runs.js'
import { ranks } from '../data/lines.js'
const brass = 0xb98a3c, copper = 0xb5653a, iron = 0x3f474a, paper = 0xe9dfc3, glass = 0x9fe0d0, rope = 0x8d7a56, wood = 0x6a4a2e, red = 0xb23a22, dark = 0x15191b
// One lump from several simple ones: [geometry, colour, x, y, z, turn x, turn y, turn z, stretch].
function lump(list) { return mergeGeometries(list.map(([g, hue, x = 0, y = 0, z = 0, a = 0, b = 0, c = 0, s = [1, 1, 1]]) => { const o = (g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(a, b, c)), new T.Vector3(...s))), n = o.attributes.position.count, col = new Float32Array(n * 3), k = new T.Color(hue); for (let i = 0; i < n; i++) k.toArray(col, i * 3); o.setAttribute('color', new T.BufferAttribute(col, 3)); return o })) }
const box = (w, h, d) => new T.BoxGeometry(w, h, d), tube = (r, R, h, n = 14, open = false) => new T.CylinderGeometry(r, R, h, n, 1, open), ring = (r, t, a = Math.PI * 2) => new T.TorusGeometry(r, t, 7, 22, a), ball = (r, n = 12) => new T.SphereGeometry(r, n, 8), turned = list => new T.LatheGeometry(list.map(([x, y]) => new T.Vector2(x, y)), 26)
const bellShape = [[0, 1.02], [.1, 1], [.2, .92], [.25, .72], [.29, .42], [.38, .16], [.52, 0], [.49, 0], [.34, .18], [.25, .42], [.21, .72], [0, .86]]
// A high wheelhouse and twin lamps keep the launch visible over the
// parapet, even at ebb. All the hull fittings share the deck material.
const launch = () => {
  const s = new T.Shape()
  s.moveTo(-4,0)
  s.quadraticCurveTo(-4,1.44,-3.2,1.48)
  s.lineTo(1.9,1.4)
  s.quadraticCurveTo(3.6,1.3,4.9,0)
  s.quadraticCurveTo(3.6,-1.3,1.9,-1.4)
  s.lineTo(-3.2,-1.48)
  s.quadraticCurveTo(-4,-1.44,-4,0)
  const hull = new T.ExtrudeGeometry(s,{ depth:1.6,bevelEnabled:true,bevelSize:.12,bevelThickness:.21,bevelSegments:3,curveSegments:10 })
  const deck = new T.ShapeGeometry(s,10), flat=-Math.PI/2, cream=0xc4ba92, orange=0xef6623
  const parts = [
    [hull,0x223b42,0,-.54,0,flat],
    [deck,wood,0,1.29,0,flat],
    [box(2.68,1.27,2.06),cream,.26,1.93],
    [box(2.74,.84,2.04),0x0d2022,.26,2.91],
    [box(3.13,.16,2.35),0xb4381c,.26,3.43],
    [box(3.09,.055,2.3),cream,.26,3.54],
    [box(1.12,.92,1.84),0x2a4640,-1.96,1.77],
    [tube(.22,.24,1.82),iron,-2.11,3.08],
    [tube(.26,.26,.17),dark,-2.11,3.95],
    [tube(.11,.13,.48),brass,.97,3.74],
    [tube(.21,.23,.29),iron,.97,4.05,0,0,0,Math.PI/2],
    [tube(.043,.092,2.58),wood,-.51,4.68],
    [box(.058,.06,2.2),brass,-.51,5.23],
    [tube(.026,.026,1.56),iron,-.24,4.21,0,0,0,-.34],
    [tube(.086,.11,.24),brass,-.51,5.98],
    [box(.88,.33,.05),orange,-1,5.66,0,0,.21,-.08],
    [box(.1,.35,.06),paper,-.83,5.68,.04,0,.21,-.08],
    [tube(.09,.09,1.6),iron,3.42,2.09],
    [tube(.09,.12,1),iron,-3.55,1.8],
    [tube(.46,.46,1.4),dark,2.4,1.55,0,Math.PI/2]
  ]
  for(const side of [-1,1]) {
    parts.push([box(6,.15,.12),cream,-.75,1.12,side*1.48],
      [box(6,.075,.14),orange,-.75,.88,side*1.48],
      [box(1.52,.065,.065),iron,-2.8,2,side*1.33],
      [box(4.6,.065,.065),cream,.47,2.07,side*1.3],
      [ring(.29,.089),orange,.98,2.04,side*1.06],
      [ring(.37,.023),rope,.98,2.04,side*1.06],
      [tube(.056,.078,.21),side===1 ? 0x34bb93 : red,-.51,5.32,side],
      [tube(.016,.016,1.7),iron,-.51,4.44,side*.48,side*.56],
      [box(.72,1.11,.068),0x47534e,-.54,1.91,side*1.04],
      [box(.07,.58,.045),brass,-.3,1.93,side*1.092])
    for (let i=0;i<4;i++) {
      const angle=i*Math.PI/2
      parts.push([box(.2,.16,.205),paper,.98+Math.sin(angle)*.29,2.04+Math.cos(angle)*.29,side*1.062,0,0,-angle])
      if(side===1) parts.push([box(.082,.89,2.12),cream,-1.06+.88*i,2.94])
    }
    for (const x of [-3.56,-2.83,-2.1,-1.83,-.31,1.21,2.75]) parts.push([box(.042,.79,.042),iron,x,1.68,side*1.3])
    for (const x of [-3,-1,.9,2.2]) parts.push([ring(.285,.104),dark,x,.68,side*1.55])
    for (const z of [.04,.55,.96]) parts.push([box(2.8,.97,.08),cream,.27,2.89,side*z])
  }
  return parts
}

function wheelhouse() {
  const panes = [[ball(.18),0xffebbf,1.15,4.05],[ball(.095),0xffddae,-.51,6.13]]
  for (const side of [-1,1]) {
    for(const x of [-.62,.26,1.14]) panes.push([box(.73,.66,.034),x>0?0xfcb152:0xd68938,x,2.91,side*1.028])
    for(const z of [-.75,-.29,.29,.75]) panes.push([box(.036,.66,.35),side>0?0xffcb78:0xd98a36,.26+side*1.404,2.91,z])
    panes.push([ball(.082), side>0?0x5bfacc:0xff5232,-.51,5.44,side])
  }
  return new T.Mesh(lump(panes),new T.MeshBasicMaterial({vertexColors:true}))
}
const shapes = {
  // The three markers are recognisable from both approaches. The can and
  // medical case sit low on cork floats when the lower rooms flood.
  fuel: () => [
    [box(.38,.46,.19),0xb77c29,0,.24], [box(.4,.026,.2),iron,0,.02],
    [box(.4,.022,.2),brass,0,.46], [tube(.05,.045,.05),dark,-.123,.49],
    [box(.2,.03,.045),brass,.06,.55],
    ...[-1,1].flatMap(s=>[
      [box(.027,.072,.04),iron,.06+s*.085,.51],
      [box(.34,.025,.015),brass,0,.24,s*.1,0,0,.81],
      [box(.34,.025,.015),brass,0,.24,s*.1,0,0,-.81],
      [box(.09,.022,.015),paper,0,.405,s*.1]
    ])
  ],
  medical: () => [
    [box(.52,.34,.24),0x197262,0,.19], [box(.54,.045,.25),iron,0,.04],
    [box(.54,.04,.25),dark,0,.33], [box(.18,.03,.034),rope,0,.425],
    ...[-1,1].flatMap(s=>[
      [box(.026,.08,.034),iron,.078*s,.39],
      [box(.04,.36,.255),rope,.19*s,.19],
      [box(.058,.07,.267),brass,.19*s,.3],
      [box(.072,.2,.014),paper,0,.19,.125*s], [box(.19,.072,.014),paper,0,.19,.125*s]
    ])
  ],
  relay: () => [
    [box(.48,.27,.3),0x364a48,0,.155],[box(.5,.04,.32),dark,0,.04],
    [tube(.023,.023,.1),brass,-.176,.33],[tube(.007,.013,.77),iron,-.176,.76],
    [ball(.025),copper,-.176,1.15],
    ...[-1,1].flatMap(s=>[
      [box(.022,.29,.31),iron,s*.22,.156],
      [box(.18,.074,.32),dark,.014,.206],
      [box(.15,.042,.326),glass,.014,.206],
      [tube(.038,.034,.05),brass,.148,.127,s*.164,Math.PI/2],
      [tube(.028,.024,.05),brass,-.139,.11,s*.164,Math.PI/2]
    ])
  ],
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
  boat: launch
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
// Mark only the traversable part of a station boundary. A dashed strip
// stays readable against both rain and waves. All dashes share one draw.
function stationEdge(p, material) {
  const flat=heightAt(p.x,p.z), a=[], r=p.radius, count=Math.ceil(7*r)
  for (let i=0;i<count;i++) {
    const step=Math.PI*2/count, lo=i*step, hi=lo+step*.82
    const x=p.x+r*Math.cos(lo), z=p.z+r*Math.sin(lo)
    if (!(Math.abs(heightAt(x,z)-flat)<.15)) continue
    const corner=(q,d)=>[Math.cos(q)*d,0,Math.sin(q)*d]
    const A=corner(lo,r), B=corner(hi,r), C=corner(lo,r-.1), D=corner(hi,r-.1)
    a.push(...A,...C,...B,...B,...C,...D)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(a,3))
  const line=new T.Mesh(g,material)
  line.visible=false
  line.position.set(p.x,flat+.034,p.z)
  return line
}
function stations(root,piece,spark) {
  const paint=new T.MeshBasicMaterial({color:0x77f6d1,transparent:true,opacity:.84,depthWrite:false,side:T.DoubleSide})
  const circles=posts.map((p,i)=>{
    if(i<3) return null
    const ring=stationEdge(p,paint)
    root.add(ring)
    return ring
  })
  const fuel=piece('fuel'), medical=piece('medical'), relay=piece('relay')
  const light=spark(0x91f6d0,.56), cap=spark(0xffc37a,.67)
  let prior=0, feedback=0
  function reset() {
    if (circles[prior]) circles[prior].visible=false
    prior=feedback=0
    fuel.visible=medical.visible=relay.visible=light.visible=cap.visible=false
  }
  return {
    reset,
    step(state,clock,calm,events,dt) {
      const w=state.world, m=state.mission
      const id=w.over || (m.mode===2 && m.progress===m.target && !m.charge) ? 0 : m.post
      if(prior!==id) { reset(); prior=id }
      if(!id) return
      const p=posts[id], y=heightAt(p.x,p.z), float=Math.max(y,w.water+.022)
      const wet=float>y, ripple=calm ? 0 : Math.sin(clock*2.25)
      if (id>=4 && feedback<=0 && events.some(e=>e.tag===102 && (e.kind===5 || e.kind===7))) feedback=.7
      if(circles[id]) {
        const line=circles[id]
        line.visible=id!==3 || w.boat===2
        line.position.y=float+(wet ? .09:.034)
        feedback=Math.max(0,feedback-dt)
        paint.color.setHex(feedback>0 ? 0xeaf5cf : m.charge && m.inside ? 0x92dbff : m.inside ? 0x83f5d4 : 0xffbd5e)
        paint.opacity=.8+feedback*.2
      }
      if(id===3) {
        cap.visible=true
        cap.material.color.setHex(0xffc37a)
        cap.position.set(p.x,y+.45,p.z)
        cap.material.opacity=.65
        return
      }
      const radio=id>=4, item=radio ? relay : id===1 ? fuel : medical
      item.visible=true
      item.position.set(p.x,float+(wet ? .025*ripple:0),p.z)
      item.rotation.set(0,id===1 ? 1.12 : id===2 ? .51 : -.33,wet ? .036*ripple:0)
      const glow=radio ? light : cap
      glow.visible=true
      if (!radio) glow.material.color.setHex(id===2 ? 0x8affe1 : 0xffc37a)
      glow.position.set(radio?-.176:0,radio?1.15:.58,0).applyQuaternion(item.quaternion).add(item.position)
      const d=Math.hypot(state.me.x-p.x,state.me.z-p.z)
      glow.material.opacity=(.56+.05*ripple)*Math.min(1,.25+d*.13)
    }
  }
}
const titles = { 1: 'The sea has the island', 2: 'Relieved', 3: 'They are home', 5:'Transmission sent', 6:'Bell silenced', 7:'Roll complete', 8:'Mailboat away' }
const soft = () => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(.25, '#ffffff90'); r.addColorStop(1, '#fff0'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c) }
export function createTale({ scene, flares, lens, sea }) {
  // Nothing here has been dry or clean for years: paint gone dark, rust in blotches, bare metal where it is handled.
  const worn = (m, rust) => { m.onBeforeCompile = s => { s.vertexShader = 'varying vec3 own_;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nown_=position;')
    s.fragmentShader = `varying vec3 own_; float wornH(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); } float wornN(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(wornH(i),wornH(i+vec3(1,0,0)),f.x),mix(wornH(i+vec3(0,1,0)),wornH(i+vec3(1,1,0)),f.x),f.y),mix(mix(wornH(i+vec3(0,0,1)),wornH(i+vec3(1,0,1)),f.x),mix(wornH(i+vec3(0,1,1)),wornH(i+vec3(1,1,1)),f.x),f.y),f.z); } float wornA,wornB;\n` + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>\n{ wornA=wornN(own_*13.)*.6+wornN(own_*37.)*.4; wornB=wornN(own_*90.); float r=smoothstep(.52,.70,wornA)*${rust.toFixed(2)}; diffuseColor.rgb*=.30+.34*wornB+.16*wornA; diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.10,.036,.014),vec3(.030,.016,.010),wornB),r); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+.45*(wornA-.42)+.18*(wornB-.5),.08,1.);') }; return m }
  const root = new T.Group(), made = {}, dull = worn(new T.MeshStandardMaterial({ vertexColors: true, roughness: .62, metalness: .25 }), .75), bright = worn(new T.MeshStandardMaterial({ vertexColors: true, roughness: .34, metalness: .8 }), .35), clear = worn(new T.MeshStandardMaterial({ vertexColors: true, roughness: .12, metalness: .3, emissive: 0x1d6a5c, emissiveIntensity: .16 }), 0); scene.add(root)
  const skin = { fuel:dull, medical:dull, relay:dull, page: dull, key: bright, part5: bright, part6: bright, part7: clear, part8: clear, part9: bright, part10: bright, prism: clear, left1: dull, left2: bright, left3: clear, left4: dull, net: dull, long: bright, bell: bright, frame: dull, boat: dull }
  const geo = k => made[k] ??= lump(shapes[k]()), piece = k => { const m = new T.Mesh(geo(k), skin[k]); m.castShadow = true; m.visible = false; root.add(m); return m }
  const slots = new Map(), pool = new Map(), take = k => { const free = pool.get(k)?.pop(); return free ?? piece(k) }; for (const k in shapes) { const m = piece(k); if (!['bell', 'frame', 'boat'].includes(k)) pool.set(k, [m]); else made['the ' + k] = m }
  // A glint over what can be taken, so that it is found in the dark.
  const glow = soft(), hue = { page: 0xfff0c4, key: 0xffcf70, prism: 0x8ff5dd, net: 0xffd9a0, left1: 0xffcf70, left2: 0xff6a4e, left3: 0x6ff0dc, left4: 0xffd23e }, spark = (c, size) => { const s = new T.Sprite(new T.SpriteMaterial({ map: glow, color: c, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); s.scale.setScalar(size); s.visible = false; root.add(s); return s }
  const markers = stations(root,piece,spark)
  const glints = pickupLights()
  root.add(glints.mesh)
  const hut = spark(0xffc266, 1.4), flare = spark(0xff4a30, 3), lampSpark = spark(0xfff0cc, 9), bow = spark(0xffd9a0, .9)
  const bell = made['the bell'], frame = made['the frame'], ship = made['the boat']; frame.position.set(30.5, 1.2, 8.9); const held = piece('prism'); held.scale.setScalar(.8)
  ship.add(wheelhouse(),bow)
  bow.position.set(1.24,4.05,0)
  bow.material.opacity = .88
  function steer(w, gap, t, time) {
    sea.pilot(gap,t,time,w.storm)
    const l = sea.pack.launch
    ship.position.set(l[0],w.water + .08 + l[2],l[1])
    ship.rotation.set(l[5],l[3],l[4],'YXZ')
  }
  // The great light: a long cone, brightest at the glass, seen from inside and out.
  const cone = new T.Mesh(new T.ConeGeometry(1, 1, 40, 1, true).translate(0, -.5, 0).rotateX(-Math.PI / 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { k: { value: 0 }, t: { value: 0 } }, vertexShader: 'varying float a,q;varying vec3 n,e;void main(){a=clamp(position.z,0.,1.);vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);e=-normalize(p.xyz);q=smoothstep(1.,14.,-p.z);gl_Position=projectionMatrix*p;}', fragmentShader: 'uniform float k,t;varying float a,q;varying vec3 n,e;void main(){float r=pow(abs(dot(normalize(n),normalize(e))),1.6);gl_FragColor=vec4(vec3(1.,.88,.62)*k*r*q*(1.-a*.8)*(.92+.08*sin(a*60.-t*9.)),1.);}' })); cone.visible = false; cone.frustumCulled = false; root.add(cone)
  const from = new T.Vector3(27, 20.4, 3), to = new T.Vector3(), sky = new T.Color(), v = new T.Vector3(), eyeAt = new T.Vector3(), eyeTo = new T.Vector3(); let clock = 0, ended = 0, fired = 9, shipAt = 60, lit = 0
  const aim = (x, y, z, wide, k) => { to.set(x, y, z); cone.visible = k > .01; const d = from.distanceTo(to); cone.position.copy(from); cone.up.set(0, 1, 0); cone.lookAt(to); cone.scale.set(wide, wide, d); cone.material.uniforms.k.value = k; cone.material.uniforms.t.value = clock }
  return {
    over: how => ({ title: titles[how] ?? titles[1], ranks }),
    // How long the end is looked at before the page comes up.
    hold: how => ({ 1: 2.6, 2: 9, 3: 16, 5:5.8, 6:6, 7:6.6, 8:6.4 })[how] ?? 2.6,
    reset() { markers.reset(); ended = 0; fired = 9; shipAt = 60; lit = 0 },
    step({ dt, state, me, events, camera, calm, clock: time }) {
      const rollComplete=state.world.over===8 || (state.world.over===7 && state.mission.route===1)
      const w = state.world, over = w.over
      clock += dt
      markers.step(state,clock,calm,events,dt)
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
      const want = w.boat === 3 || over === 2 ? 0 : w.boat === 2 ? 54 * w.boat_t / (state.mission.target/60 || 75) : 60
      shipAt = w.boat === 3 ? 0 : shipAt + (want - shipAt) * (1 - Math.exp(-dt * 2.5))
      ship.visible = bow.visible = shipAt < 56 || over === 2 || rollComplete
      if (!ship.visible) sea.pack.launch[6] = 0
      else if (!rollComplete && over !== 2) steer(w,shipAt,0,time)
      // The light. In the last hour it goes where you look; after the bell it turns for them all.
      const land = state.things[79], burns = w.phase === 3 && w.spare[5] === 3, done = w.quest_bits & 1 << 17 && !w.night; lit += ((burns || done || over === 3 ? 1 : 0) - lit) * (1 - Math.exp(-dt * 2)); if (burns && land.on) aim(land.x, heightAt(land.x, land.z), land.z, 2.6, .30 * lit); else if (done || over === 3) { const a = clock * .5; aim(27 + Math.sin(a) * 60, 6, 3 + Math.cos(a) * 60, 5, .30 * lit) } else cone.visible = false
      if (burns && land.on && dt) flares.add({ x: land.x, y: land.y + 2.6, z: land.z, hue: 0xffe0a8, power: 90, life: .05, far: 11 }); lampSpark.visible = lit > .02; lampSpark.position.copy(from); lampSpark.material.opacity = lit
      if (over > 1) ended += dt
    },
    // Morning comes up over whatever the light says.
    dawn(over) { if (over !== 3) return; const k = Math.min(1, ended / 12); lens.air.fog.value.lerp(sky.setRGB(.46, .31, .22), k * .7); lens.air.glare.value.lerp(sky.setRGB(.7, .38, .14), k * .8) },
    // The endings that are watched from outside. True when the camera has been taken.
    camera(cam, over, w, time, route) {
      if (over < 2) return false
      const t = ended
      // The last shot can come from a magnified sight. Establish a fixed
      // frame for the cut, even if that shot used the marksman's optic.
      cam.fov = Math.max(51, 360/Math.PI*Math.atan(.76/cam.aspect))
      cam.updateProjectionMatrix()
      if (over===5) {
        // The broadcast ends at the rooftop aerial.
        eyeAt.set(34+t*.85,8+t*.5,-20-t)
        eyeTo.set(21.5,6+t*.45,-11)
      } else if (over===6) {
        // The Diver's last bubbles drift towards the light.
        eyeAt.set(44+t,3.5+t*1.2,27-t*1.2)
        eyeTo.set(27,8+t,3)
      } else if (over===8) {
        // Stay on the pier as the mailboat turns into open water.
        const k=Math.min(1,t/6.4)
        steer(w,0,t+1,time)
        const {x,z}=ship.position
        eyeAt.set(x+10+k*7,4+k*4,z+13-k*2)
        eyeTo.set(x-1,1.7+k*1.4,z-2)
      } else if (over===7) {
        const k=Math.min(1,t/6.6)
        if (route===1) {
          // Stay abeam as the boat passes the reef.
          steer(w,0,t+1.7,time)
          const {x,z}=ship.position
          eyeAt.set(x-13.4+k*2.2,5.6+5.2*k,z+8.5+k*4)
          eyeTo.set(x+1,2.2+1.7*k,z-2-k*2)
        } else {
          // The ledger is empty. Hold on the vacant slip.
          eyeAt.set(-47-k*5,4.5+k*5,39+k*6)
          eyeTo.set(-34,2.6+k*4,27-k*7)
        }
      } else if (over === 2) {
        // The camera leaves with the launch. Keep the island in sight.
        steer(w,0,t,time)
        const k = Math.min(1,t / 9), {x,z} = ship.position
        eyeAt.set(x-10-k*3,4.3+k*5,z+11+k*4)
        eyeTo.set(x+k*5,.7+k*4,z-1-k*7)
      } else { const a = 1.1 + t * .035, r = 46 - t * .5; eyeAt.set(27 + Math.sin(a) * r, 9 + t * .7, 3 + Math.cos(a) * r); eyeTo.set(24, 11, 3) }
      cam.position.copy(eyeAt); cam.up.set(0, 1, 0); cam.lookAt(eyeTo); cam.updateMatrixWorld(); return true
    }
  }
}
