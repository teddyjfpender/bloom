// How the station tells you what can be used. One language everywhere, painted
// and hung in the place itself:
//   a dark enamel plate, always the same: a lamp, what it is, what it costs.
//   The lamp's shape and colour say how it stands (looks, in data/uses.js).
//   White bands round an opening: that is a way through, shut or not.
//   Warm light under a shut door: you can pay for it now.
//   A chalk line round a gun: it is for sale. A chalk drawing: it can be built.
//   A ring of light on the ground and a glint: pick it up.
// Four draws: plates, plain ironwork, chalk and paper, and light.
import * as T from 'three'
import { heightAt } from '../data/map.js'
import { DARK, DONE, LACKS, OFF, OPEN, READY, SHORT, beckonOf, createKnown, uses } from '../data/uses.js'
import { assemble, build, kits } from '../arms/weapons.js'
import { createSkin } from '../arms/skin.js'
import { inkMarks } from '../loop/signs.js'
// The colour of each look: dead, amber, dull amber, cold blue, bone, sea green, ash.
export const hues = [[0, 0, 0], [1, .56, .13], [.95, .42, .10], [.34, .62, 1], [.82, .78, .66], [.26, .92, .66], [.40, .42, .40]]
const power = [0, 5.2, .42, .95, .70, 1.5, .10], PLATE = [1.2, .48], CELL = [512, 80], COLS = 4, SHEET = 2048, TALL = 3072
// ---- the lettering: every name and word, the figures and the tattoos, on one grey sheet ----
const lines = [], lineOf = t => { let i = lines.indexOf(t); if (i < 0) i = lines.push(t) - 1; return i }
const figuresAt = 2560, marksAt = 2720, chalkCells = [2, 3, 4, 5, 6, 7, 8, 9, 10, 'hook', 'tin']
function sheet() {
  const card = document.createElement('canvas'); card.width = SHEET; card.height = TALL; const c = card.getContext('2d', { willReadFrequently: true }); c.fillStyle = '#000'; c.fillRect(0, 0, SHEET, TALL); c.fillStyle = '#fff'; c.textBaseline = 'middle'
  const data = new Uint8Array(SHEET * TALL), map = new T.DataTexture(data, SHEET, TALL, T.RedFormat); map.magFilter = T.LinearFilter; map.minFilter = T.LinearMipmapLinearFilter; map.generateMipmaps = true; map.anisotropy = 8; map.unpackAlignment = 1
  const take = () => { const d = c.getImageData(0, 0, SHEET, TALL).data; for (let i = 0; i < data.length; i++) data[i] = d[i * 4]; map.needsUpdate = true }
  const face = '"Avenir Next Condensed", "Arial Narrow", "Roboto Condensed", sans-serif'
  function write() { lines.forEach((t, i) => { let size = 74; do c.font = `700 ${size}px ${face}`; while (c.measureText(t).width > CELL[0] - 14 && --size > 20); c.fillText(t, i % COLS * CELL[0] + 6, Math.floor(i / COLS) * CELL[1] + 42) }); c.textAlign = 'center'; for (let n = 0; n < 10; n++) { c.font = `700 134px ${face}`; c.fillText(n, n * 96 + 48, figuresAt + 72) } c.textAlign = 'left'; take() }
  // The tattoos are drawn as the page draws them, and come a moment later.
  const ready = Promise.all(inkMarks.map((svg, i) => new Promise(ok => { const img = new Image(); img.onload = () => { c.drawImage(img, i * 256 + 16, marksAt + 16, 224, 224); ok() }; img.onerror = ok; img.src = 'data:image/svg+xml,' + encodeURIComponent(svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg" width="224" height="224"').replace('currentColor', '#fff').replace('stroke-width="2"', 'stroke-width="1.5"')) }))).then(take)
  return { map, write, ready }
}
// The lamp's shapes: a round light, a ring, a bolt, a diamond, a bar, a stroke.
const shapes = `
  float seg(vec2 p,vec2 a,vec2 b){ vec2 q=p-a,d=b-a; return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.)); }
  float shapeOf(float look,vec2 p){ float d=9.;
    if(look<.5) return 0.; if(look<1.5) d=length(p)-.78; else if(look<2.5) d=abs(length(p)-.66)-.13;
    else if(look<3.5) d=min(seg(p,vec2(.22,.82),vec2(-.34,-.02)),min(seg(p,vec2(-.34,-.02),vec2(.34,.06)),seg(p,vec2(.34,.06),vec2(-.20,-.82))))-.15;
    else if(look<4.5) d=abs(abs(p.x)+abs(p.y)-.74)*.7-.12; else if(look<5.5) d=max(abs(p.x)-.80,abs(p.y)-.20); else d=seg(p,vec2(-.55,-.55),vec2(.55,.55))-.10;
    float w=max(fwidth(p.x),.02); return smoothstep(w,-w,d); }`
const noise = 'float grit_(vec2 p){ return fract(sin(dot(floor(p),vec2(12.99,78.23)))*43758.55); } float soft_(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return mix(mix(grit_(i),grit_(i+vec2(1.,0.)),f.x),mix(grit_(i+vec2(0.,1.)),grit_(i+1.),f.x),f.y); }'
const keepWet = { blending: T.CustomBlending, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }
const Q = new T.Quaternion(), M = new T.Matrix4(), P = new T.Vector3(), S = new T.Vector3(), UP = new T.Vector3(0, 1, 0), E = new T.Euler(), nil = new T.Matrix4().makeScale(0, 0, 0), yawOf = u => Math.atan2(u.nx, u.nz)
// Where a weapon's moving parts rest, by bone: [x, y, z, about x, y, z], as blood/hands/hands.blood lays them.
const rest = { 2: { 57: [0, .0185, .01] }, 3: { 57: [0, 0, -.3] }, 4: { 57: [-.022, .0185, -.15], 58: [.016, .026, -.04] }, 5: { 57: [0, .045, -.02], 58: [0, -.004, -.235], 59: [-.058, .045, -.02] }, 6: { 57: [0, .01, -.205], 58: [0, .066, .052, -.55], 59: [0, .066, .052, -.55] }, 7: { 57: [0, .02, -.08], 66: [0, .02, .016], 67: [0, .02, .016] }, 8: { 57: [-.085, -.03, .06, .3, 0, .42], 58: [.085, -.03, .06, .3, 0, -.42] }, 9: { 57: [0, .1, .01], 58: [-.034, .052, .02, -.35, .35], 59: [-.034, .052, .02, -.35, .35] }, 10: { 57: [0, -.03, -.108], 58: [0, .02, -.168] } }
const settled = (id, bone, out) => { const [x = 0, y = 0, z = 0, a = 0, b = 0, c = 0] = rest[id]?.[bone] ?? []; if (id === 7 && bone > 57 && bone < 66) return out.makeRotationZ((bone - 58) * .7854).setPosition(0, .02, -.196).multiply(M.makeTranslation(0, .082, 0)); return out.makeRotationFromEuler(E.set(a, b, c, 'YXZ')).setPosition(x, y, z) }

export function createMarks({ scene, renderer, foundry, flares, sound, calm }) {
  const root = new T.Group(), known = createKnown(); scene.add(root)
  // ---- what is written: names now, and every word a sign could come to say ----
  const words = ['OPEN', 'SHUT', 'ROUNDS', 'ROUNDS FULL', 'IN HAND', 'TAKE', 'WINCH DRUM', 'COPPER COIL', 'GLASS PRISM', 'STORM JAR', 'BRASS THROAT', 'SOUNDING LEAD', 'ON YOU', 'NO BARE SKIN', 'ON YOUR BELT', 'BELT FULL', 'WINDING', 'RUNNING', 'NO CURRENT', 'SPENT', 'START', 'STAY CLOSE', 'REFITTED', 'STORM STRIKE', 'GET ABOARD', 'COMING', 'FIRE THE FLARE', 'SLACK WATER', 'ROUND 10', 'ROUND 12', 'SOUND', '1 LOOSE', '2 LOOSE', '3 LOOSE', '4 LOOSE', '5 LOOSE', 'OVER THE WRECK', 'HER SLATE', 'AT EBB TIDE', 'SWING IT', 'ALIGHT', 'SET THE PRISM', '1 PRISM', '2 PRISMS', '3 PRISMS', 'BELL FIRST', 'TAM FIRST', 'LIGHT IT', 'SIGNED OFF', 'TOWER KEY', 'TAP HIS SIGN', 'UNLOCK', 'RUNG', 'LAMP FIRST', 'RING IT', 'WAIT FOR EDDA', 'BROKEN', 'BREAK IT', 'USED', 'BULKHEAD', 'IN A FIGHT']
  for (const u of uses) lineOf(u.name.toUpperCase()); for (const w of words) lineOf(w); const paper = sheet(); paper.write()
  // ---- plates ----
  // k: how large. leaf: it rides on a door. over: the plate above a doorway. back: seen from behind as well.
  const plates = [], hang = (u, k, o = {}) => plates.push({ u, k, x: u.x, y: u.y, z: u.z, yaw: yawOf(u), line: lineOf(u.name.toUpperCase()), was: '', glow: 0, ...o })
  for (const u of uses) {
    if (u.sort === 'door') { hang(u, 1.62, { leaf: true }); hang(u, .92, { over: true, y: u.base + 3.17, x: u.x - u.nx * .02, z: u.z - u.nz * .02 }); continue }
    if (u.sort === 'bulkhead') { hang(u, .5); continue }
    hang(u, u.sort === 'window' ? .62 : u.kind === 50 ? .8 : 1); if (u.both) hang(u, 1, { x: u.x - u.nx * .12, z: u.z - u.nz * .12, yaw: yawOf(u) + Math.PI })
  }
  const size = plates.length, face = new T.PlaneGeometry(1, 1), text = new T.InstancedBufferAttribute(new Float32Array(size * 4), 4).setUsage(T.DynamicDrawUsage), state_ = new T.InstancedBufferAttribute(new Float32Array(size * 4), 4).setUsage(T.DynamicDrawUsage); face.setAttribute('says', text); face.setAttribute('stands', state_)
  const enamel = new T.MeshStandardMaterial({ roughness: .5, metalness: 0 }), own = { letters: { value: paper.map }, hueOf: { value: hues.map(h => new T.Vector3(...h)) }, powerOf: { value: power }, clock: { value: 0 }, dim: { value: 1 } }
  enamel.onBeforeCompile = s => { Object.assign(s.uniforms, own)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 says,stands; flat varying vec4 vSays,vStands; varying vec2 lay;').replace('#include <begin_vertex>', `#include <begin_vertex>\n vSays=says; vStands=stands; lay=position.xy*vec2(${PLATE[0].toFixed(2)},${PLATE[1].toFixed(2)});`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      flat varying vec4 vSays,vStands; varying vec2 lay; uniform sampler2D letters; uniform vec3 hueOf[7]; uniform float powerOf[7],clock,dim; vec3 shine_; float gloss_; ${noise} ${shapes}
      float dot_; // How much of the plate one point of the picture covers, taken once: a figure's edge must not upset it.
      float cellAt(vec2 q,vec2 at,vec2 size,float tall){ if(any(lessThan(q,vec2(0.)))||any(greaterThan(q,vec2(1.)))) return 0.; return textureLod(letters,(at+vec2(q.x,1.-q.y)*size)/vec2(${SHEET}.,${TALL}.),max(0.,log2(dot_*size.y/tall)-.35)).r; }
      float lineAt(float n,vec2 p,vec2 low,float tall){ return n<0.?0.:cellAt((p-low)/vec2(tall*${(CELL[0] / CELL[1]).toFixed(3)},tall),vec2(mod(n+.5,${COLS}.)-.5,floor((n+.5)/${COLS}.))*vec2(${CELL[0]}.,${CELL[1]}.),vec2(${CELL[0]}.,${CELL[1]}.),tall); }
      float figures(float v,vec2 p,vec2 low,float tall){ float wide=tall*.62,n=v<9.5?1.:v<99.5?2.:v<999.5?3.:v<9999.5?4.:5.,i=floor((p.x-low.x)/wide); if(v<.5||i<0.||i>=n) return 0.; float digit=mod(floor(v/pow(10.,n-1.-i)+.001),10.); return cellAt(vec2((p.x-low.x)/wide-i,(p.y-low.y)/tall),vec2(digit*96.+4.,${figuresAt}.),vec2(88.,142.),tall); }`)
      .replace('#include <color_fragment>', `
      { vec2 p=lay; dot_=max(length(dFdx(p)),length(dFdy(p))); vec2 h=vec2(${(PLATE[0] / 2).toFixed(3)},${(PLATE[1] / 2).toFixed(3)}),e=h-abs(p); float edge=min(e.x,e.y),look=vStands.x,wear=soft_(p*31.+vStands.z*17.),fine=soft_(p*140.+vStands.z); int k=int(look+.5); vec3 hue=hueOf[k],cream=vec3(.62,.58,.47),base=vec3(.0105,.021,.024)*(.8+.5*wear); shine_=vec3(0.); gloss_=.52;
        float line=smoothstep(.007,.004,abs(edge-.022)); vec2 c=p-vec2(-.375,0.); float r=length(c),price=vSays.z;
        float top=lineAt(vSays.x,p,vec2(-.165,price>.5||vSays.y>=0.?.050:-.06),.114),low=price>.5?0.:lineAt(vSays.y,p,vec2(-.165,-.150),.114),cost=figures(price,p,vec2(-.055,-.205),.235);
        // Salvage is a nut: six sides and a hole, before every price.
        if(price>.5){ vec2 q=abs(p-vec2(-.115,-.088)); float nut=max(q.x*.866+q.y*.5,q.y)-.044; cost=max(cost,smoothstep(.004,-.004,nut)*smoothstep(.016,.022,length(q))); }
        vec3 ink=k==${DONE}?cream*.45:cream,warm=k==${READY}?vec3(.95,.60,.20):k==${SHORT}?vec3(.46,.36,.25):cream; float lit=vStands.y*(k==${READY}?.62:k==${DONE}?.040:k==${OPEN}?.30:.13);
        vec3 colour=mix(base,ink,max(line,top)); colour=mix(colour,k==${LACKS}||k==${DARK}||k==${OPEN}?mix(cream,hue,.45):warm,max(low,cost));
        // Chips to bare iron at the rim, and four screws.
        float chip=smoothstep(.70,.76,wear*.55+.42*smoothstep(.040,.0,edge)+(fine-.5)*.16)*smoothstep(.06,.02,edge); colour=mix(colour,vec3(.10,.045,.022)*(.5+fine),chip*.9); vec2 z=h-abs(p)-.045; float screw=smoothstep(.017,.013,length(z)); colour=mix(colour,vec3(.16,.15,.13),screw);
        shine_=(ink*top+mix(cream,warm,.7)*low+warm*cost*1.5+cream*line*.35)*lit*(1.-chip);
        // The lamp: a brass rim, a dark glass, and the shape burning in it.
        float rim=smoothstep(.010,0.,abs(r-.176)-.014); colour=mix(colour,vec3(.30,.19,.075)*(.6+.6*wear),rim); if(r<.166){ colour=vec3(.006,.009,.010); gloss_=.12; float s=shapeOf(look,c/.150),beat=k==${READY}?.86+.14*sin(clock*2.1+vStands.z*6.):1.; shine_=hue*powerOf[k]*vStands.y*beat*dim*(s+.05*(1.-r/.166)); }
        gloss_=mix(gloss_,.8,chip); diffuseColor.rgb=colour; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gloss_;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=shine_;') }
  enamel.customProgramCacheKey = () => 'enamel'
  const board = new T.InstancedMesh(face, enamel, size); board.frustumCulled = false; board.receiveShadow = true; board.name = 'plates'; root.add(board)
  // ---- plain ironwork: what the plates hang on, posts, slates, hoods, and the white bands of a doorway ----
  const irons = [], iron = (x, y, z, yaw, w, h, d, { hue = [.020, .024, .024], band = 0, plate = null, tilt = 0, swing = 0 } = {}) => irons.push({ x, y, z, yaw, w, h, d, hue, band, plate, tilt, swing }), shift = (u, across, out) => [u.x + u.nx * out + u.nz * across, u.z + u.nz * out - u.nx * across]
  const slate = [.016, .021, .022], timber = [.085, .052, .028], white = [.60, .58, .50]
  plates.forEach((p, i) => { const s = Math.sin(p.yaw), c = Math.cos(p.yaw), [w, h] = PLATE.map(v => v * p.k + .03); iron(p.x - s * .021, p.y, p.z - c * .021, p.yaw, w, h, .034, { plate: p }); if (!p.leaf) iron(p.x + s * .05, p.y + h / 2 + .012, p.z + c * .05, p.yaw, w + .02, .016, .17, { plate: p, tilt: .22 }) })
  for (const u of uses) {
    const yaw = yawOf(u)
    if (u.sort === 'door') { for (const side of [-1, 1]) { const [x, z] = shift(u, side * (u.wide / 2 + .055), -.05); iron(x, u.base + 1.53, z, yaw, .17, 3.06, .20, { band: 1, hue: white }) } const [x, z] = shift(u, 0, -.05); iron(x, u.base + 2.99, z, yaw, u.wide + .28, .15, .20, { band: 2, hue: white }) }
    if (u.post) for (const side of u.free ? [0] : [-.42, .42]) { const [x, z] = shift(u, side, u.free ? -.06 : -.055); iron(x, u.base + (u.y - u.base) / 2 - .1, z, yaw, .055, u.y - u.base + .2, .055) }
    if (u.sort === 'bench') { const [x, z] = shift(u, 0, .02); iron(x, u.base + 1.55, z, yaw, 1.42, .74, .03, { hue: slate }); for (const s of [-1, 1]) { const [a, b] = shift(u, s * .73, .025); iron(a, u.base + 1.55, b, yaw, .05, .80, .045, { hue: timber }) } for (const s of [-1, 1]) iron(x, u.base + 1.55 + s * .39, z, yaw, 1.5, .05, .045, { hue: timber }) }
    // A davit with a line over it, and the net's bag hanging: the winch.
    if (u.sort === 'haul') { const inside = u.at[1] < 20, [x, z] = shift(u, .72, 0), [bx, bz] = shift(u, .72, inside ? .32 : -.55); iron(x, u.base + 1.5, z, yaw, .11, 3.0, .11, { band: 1, hue: [.42, .23, .07] }); iron((x + bx) / 2, u.base + 2.96, (z + bz) / 2, yaw, .09, .09, Math.hypot(bx - x, bz - z) + .3, { hue: [.30, .16, .05] }); iron(bx, u.base + 2.2, bz, yaw, .022, 1.5, .022, { hue: [.30, .24, .15], swing: 1 }); iron(bx, u.base + 1.36, bz, yaw + .5, .34, .30, .30, { hue: [.055, .085, .070], swing: 1 }); iron(bx, u.base + 1.60, bz, yaw + .2, .20, .24, .20, { hue: [.075, .105, .085], swing: 1 }); const [a, b] = shift(u, .72, .15); iron(a, u.base + .98, b, yaw, .30, .22, .22, { hue: [.05, .09, .075] }) }
    // The flare locker by the landing.
    if (u.sort === 'boat') { const part = (across, y, out, w, h, d, hue) => { const [x, z] = shift(u, across, out); iron(x, u.base + y, z, yaw, w, h, d, { hue }) }, red = [.115, .022, .012]; part(0, 1.38, .04, .56, .52, .24, red); part(0, 1.67, .05, .62, .07, .29, [.085, .016, .010]); part(0, 1.50, .17, .11, .15, .03, [.26, .20, .10]); for (const s of [-1, 1]) part(s * .20, 1.38, .165, .045, .52, .02, slate); part(0, 1.24, .165, .30, .055, .012, white) }
  }
  const box = new T.BoxGeometry(1, 1, 1), band = new T.InstancedBufferAttribute(new Float32Array(irons.map(o => o.band)), 1), bare = new T.MeshStandardMaterial({ roughness: .62, metalness: .1 }), work = new T.InstancedMesh(box, bare, irons.length); box.setAttribute('band', band)
  bare.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float band; flat varying float vBand; varying vec3 own_;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vBand=band; own_=position*vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nflat varying float vBand; varying vec3 own_; float shine_; ' + noise).replace('#include <color_fragment>', '#include <color_fragment>\n { float w=soft_(own_.xy*23.+own_.z*11.),f=soft_(own_.xy*120.+own_.z*70.); shine_=0.; if(vBand>.5){ float run=vBand>1.5?own_.x:own_.y,on=smoothstep(.49,.51,abs(fract(run/.62)-.5)*2.); float chip=smoothstep(.80,.88,w+(f-.5)*.25); vec3 paint=mix(vec3(.012,.014,.014),diffuseColor.rgb,on); shine_=on*(1.-chip)*.045; diffuseColor.rgb=mix(paint,vec3(.09,.045,.022),chip); } diffuseColor.rgb*=.72+.5*w; }').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=vec3(.95,.92,.80)*shine_;') }; bare.customProgramCacheKey = () => 'ironwork'
  work.frustumCulled = false; work.castShadow = work.receiveShadow = true; work.name = 'ironwork'; const tint = new T.Color(); irons.forEach((o, i) => work.setColorAt(i, tint.setRGB(...o.hue))); root.add(work)
  // ---- chalk and paper ----
  const sheets = []; for (const u of uses) { const kind = u.sort === 'gun' ? 0 : u.sort === 'bench' ? 1 : u.sort === 'ink' ? 2 : u.key === 'shop line' ? 0 : -1; if (kind < 0) continue; const cell = kind === 2 ? u.id - 1 : chalkCells.indexOf(u.key === 'shop line' ? 'hook' : u.id), [x, z] = shift(u, 0, kind === 1 ? .042 : kind === 0 ? .015 : .035); sheets.push({ u, kind, cell, x, z, y: u.base + (kind === 2 ? 1.43 : kind === 1 ? 1.55 : 1.42), w: kind === 2 ? .66 : kind === 1 ? 1.40 : 1.5, h: kind === 2 ? .82 : kind === 1 ? .70 : .75 }) }
  const chalkGeo = new T.PlaneGeometry(1, 1), chalkOn = new T.InstancedBufferAttribute(new Float32Array(sheets.length * 4), 4).setUsage(T.DynamicDrawUsage); chalkGeo.setAttribute('says', chalkOn)
  const cw = 1024, ch = 512, shade = new T.WebGLRenderTarget(cw * 3, ch * 4, { samples: 4, depthBuffer: false, format: T.RedFormat, generateMipmaps: false }), dust = new T.MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: .95, polygonOffset: true, polygonOffsetFactor: -2, ...keepWet }), drawn = { shades: { value: shade.texture }, chalked: { value: 0 }, letters: own.letters, clock: own.clock }
  dust.onBeforeCompile = s => { Object.assign(s.uniforms, drawn); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 says; flat varying vec4 vSays; varying vec2 lay;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vSays=says; lay=position.xy+.5;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      flat varying vec4 vSays; varying vec2 lay; uniform sampler2D shades,letters; uniform float chalked,clock; vec3 shine_; ${noise}
      float inside_(vec2 q){ if(any(lessThan(q,vec2(0.)))||any(greaterThan(q,vec2(1.)))) return 0.; return texture2D(shades,(vec2(mod(vSays.y+.5,3.)-.5,floor((vSays.y+.5)/3.))+q)/vec2(3.,4.)).r; }
      float swell(vec2 q,float px){ float m=0.; for(int i=0;i<12;i++){ float a=float(i)*.5236; m=max(m,inside_(q+vec2(cos(a),sin(a)*2.)*px/512.)); } return m; }`)
      .replace('#include <color_fragment>', `
      { float look=vSays.z,lit=vSays.w,g=soft_(lay*vec2(260.,130.)),b=soft_(lay*vec2(18.,9.)+vSays.y*3.); vec3 colour; float a; shine_=vec3(0.);
        if(vSays.x>1.5){ // A tattooist's sheet: old paper, the design in blue-black.
          vec2 e=min(lay,1.-lay); float rag=(b-.5)*.018; a=smoothstep(0.,.006,min(e.x*.66,e.y*.82)-.012+rag); vec2 q=vec2((lay.x-.5)/.86+.5,(lay.y-.5)/.70+.5); float m=any(lessThan(q,vec2(0.)))||any(greaterThan(q,vec2(1.)))?0.:texture2D(letters,(vec2(vSays.y*256.,${marksAt}.)+vec2(q.x,1.-q.y)*256.)/vec2(${SHEET}.,${TALL}.)).r;
          colour=vec3(.52,.44,.29)*(.75+.35*b+.12*g); colour=mix(colour,vec3(.25,.16,.07),smoothstep(.07,0.,min(e.x,e.y))*.6); colour=mix(colour,vec3(.018,.035,.060),m*.93); if(look>5.5) colour*=.45; shine_=colour*lit*.42; }
        else { // Chalk: a line a finger's width outside the thing itself, hatched when it is only a drawing.
          float rough_=.62+.38*g; if(vSays.x>.5){ float in_=inside_(lay); a=clamp(swell(lay,5.5)-swell(lay,1.5),0.,1.)*rough_; a=max(a,in_*(.12+.34*smoothstep(.35,.5,abs(fract((lay.x*2.+lay.y)*19.)-.5)*2.-.2))*rough_); }
          else { float near_=0.; for(int i=0;i<30;i++){ float r=sqrt((float(i)+.5)/30.),t=float(i)*2.39996; near_+=inside_(lay+vec2(cos(t),sin(t)*2.)*r*21./512.); } near_/=30.; a=smoothstep(.015,.07,near_)*smoothstep(.30,.17,near_)*rough_; } a*=chalked*smoothstep(.12,.45,b+.42);
          colour=look>5.5?vec3(.30):vec3(.80,.78,.70); vec3 warm=look<1.5?vec3(1.,.70,.34):vec3(.80,.82,.78); shine_=warm*lit*(look<1.5?.85:look>5.5?.05:.30); }
        diffuseColor=vec4(colour,a); }`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=shine_;') }; dust.customProgramCacheKey = () => 'chalk'
  const chalk = new T.InstancedMesh(chalkGeo, dust, sheets.length); chalk.frustumCulled = false; chalk.receiveShadow = true; chalk.renderOrder = 1; chalk.name = 'chalk'; sheets.forEach((o, i) => chalk.setMatrixAt(i, M.compose(P.set(o.x, o.y, o.z), Q.setFromAxisAngle(UP, yawOf(o.u)), S.set(o.w, o.h, 1)))); root.add(chalk)
  // ---- light: pools under doors, seams, washes, rings, glints, dust ----
  const MOST = 220, strip = new T.InstancedInterleavedBuffer(new Float32Array(MOST * 16), 16).setUsage(T.DynamicDrawUsage), glowGeo = new T.InstancedBufferGeometry(); glowGeo.setAttribute('position', new T.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); glowGeo.setIndex([0, 1, 2, 0, 2, 3]); ['at', 'across', 'along', 'burn'].forEach((n, i) => glowGeo.setAttribute(n, new T.InterleavedBufferAttribute(strip, 4, i * 4))); glowGeo.instanceCount = 0
  // at.w kind: 0 wash down a wall, 1 pool on a floor, 2 seam, 3 ring, 4 glint, 5 chevron, 6 dust.
  const glowing = new T.Mesh(glowGeo, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, ...keepWet, blendSrc: T.OneFactor, blendDst: T.OneFactor, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: { clock: own.clock }, vertexShader: `attribute vec4 at,across,along,burn; varying vec2 p; flat varying float kind; flat varying vec4 hue; void main(){ p=position.xy*2.; kind=at.w; hue=burn; vec3 w=at.xyz+across.xyz*position.x+along.xyz*position.y; vec4 q=viewMatrix*vec4(w,1.); if(kind>3.5&&(kind<4.5||kind>5.5)){ q=viewMatrix*vec4(at.xyz,1.); q.xy+=position.xy*across.w; q.z+=.12; } gl_Position=projectionMatrix*q; }`,
    fragmentShader: `varying vec2 p; flat varying float kind; flat varying vec4 hue; uniform float clock; ${noise} void main(){ float a=0.; vec2 q=abs(p);
      if(kind<.5) a=pow(max(0.,1.-q.x*q.x),2.)*exp(-1.6*(1.-p.y))*smoothstep(1.,.86,p.y)*smoothstep(-1.,-.4,p.y);
      else if(kind<1.5){ float far=(1.-p.y)*.5; a=smoothstep(1.,.35,q.x+far*.25)*exp(-far*4.2)*smoothstep(0.,.02,far)*(.7+.5*soft_(p*vec2(9.,5.)))*smoothstep(1.,.7,far); }
      else if(kind<2.5) a=smoothstep(1.,.2,q.y)*smoothstep(1.,.9,q.x)*(.65+.5*soft_(vec2(p.x*14.,clock*.4)));
      else if(kind<3.5){ float r=length(p); a=smoothstep(.10,0.,abs(r-.80))*.9+smoothstep(1.,.2,r)*.22; }
      else if(kind<4.5){ float r=length(p); a=exp(-q.x*22.)*exp(-q.y*3.4)+exp(-q.y*22.)*exp(-q.x*3.4)+exp(-r*r*46.)*1.4; a*=smoothstep(1.,.6,r); }
      else if(kind<5.5){ float d=abs(p.y-.55+q.x*.9)-.20; a=smoothstep(.05,-.05,d)*smoothstep(1.,.9,q.x)*(.55+.5*soft_(p*13.)); }
      else a=exp(-dot(p,p)*3.)*smoothstep(1.,.7,length(p))*(.5+.6*soft_(p*3.+hue.w*7.))*.5;
      gl_FragColor=vec4(hue.rgb*a,0.); }` })); glowing.frustumCulled = false; glowing.renderOrder = 2; glowing.name = 'marks light'; root.add(glowing); let lit = 0
  const beam = (kind, x, y, z, ax, ay, az, bx, by, bz, h, k, wide = 0, seed = 0) => { if (lit >= MOST || k < .004) return; strip.array.set([x, y, z, kind, ax, ay, az, wide, bx, by, bz, 0, h[0] * k, h[1] * k, h[2] * k, seed], lit++ * 16) }
  // ---- the guns themselves, and the drawings, once the weapons have come ----
  const joints = new Float32Array(3 * 80 * 4), pose = new T.DataTexture(joints, 3, 80, T.RGBAFormat, T.FloatType); const guns = []
  const lay = (bone, m) => { const e = m.elements; for (let a = 0; a < 3; a++) for (let b = 0; b < 4; b++) joints[bone * 12 + a * 4 + b] = e[b * 4 + a] }
  async function arm() {
    await foundry.pack('hands'); await foundry.pack('arms'); const pause = () => new Promise(ok => setTimeout(ok, 16)), get = (form, layer) => { const m = form > 346 && form < 350 ? null : foundry.get(form, layer); return m && { ...m, index: m.lean ?? m.index } }
    // Every weapon seen from the side, white on black, for the chalk to follow.
    const flat = new T.Scene(), from = new T.OrthographicCamera(-.75, .75, .375, -.375, -9, 9), snow = new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide }), mids = {}; from.position.set(4, 0, 0); from.lookAt(0, 0, 0); let n = 0
    const table = [], hung = uses.filter(u => u.sort === 'gun' || u.key === 'shop line')
    for (const id of chalkCells) {
      const kit = kits[id], a = assemble(kit, get, false), parts = [...a.solid, ...a.glass], span = new T.Box3(), one = new T.Matrix4(), v = new T.Vector3(), group = new T.Group(), big = { hook: 3.2, tin: 4 }[id] ?? 1
      for (const o of parts) { settled(id, o.bone, one); const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(o.mesh.position, 3)); g.setIndex(new T.BufferAttribute(o.mesh.index, 1)); const m = new T.Mesh(g, snow), k = o.scale ?? 1; m.matrixAutoUpdate = false; m.matrix.copy(one); if (o.at) m.matrix.multiply(M.makeTranslation(...o.at)); m.matrix.scale(v.setScalar(k)); m.frustumCulled = false; group.add(m); g.computeBoundingBox(); span.union(g.boundingBox.clone().applyMatrix4(m.matrix)) }
      if (!span.isEmpty()) { const mid = span.getCenter(new T.Vector3()), grow = id > 4 ? Math.min(1.28 / (span.max.z - span.min.z), .60 / (span.max.y - span.min.y)) : big; mids[id] = { mid, big }; group.scale.setScalar(grow); group.position.copy(mid).multiplyScalar(-grow); flat.add(group)
        const was = renderer.getRenderTarget(), auto = renderer.autoClear, sun = renderer.shadowMap.autoUpdate, i = n; renderer.shadowMap.autoUpdate = false; renderer.autoClear = false; shade.viewport.set(i % 3 * cw, Math.floor(i / 3) * ch, cw, ch); shade.scissor.copy(shade.viewport); shade.scissorTest = true; renderer.setRenderTarget(shade); renderer.render(flat, from); renderer.setRenderTarget(was); renderer.autoClear = auto; renderer.shadowMap.autoUpdate = sun; flat.remove(group); for (const m of group.children) m.geometry.dispose() }
      n++; await pause()
    }
    shade.scissorTest = false; drawn.chalked.value = 1
    // And three of them, with the line's hook, really there on their pegs.
    let bone = 0; const racked = []; for (const u of hung) { const id = u.sort === 'gun' ? u.id : 'hook', a = assemble(kits[id], get, false); if (!mids[id]) continue; const { mid, big } = mids[id], [x, z] = shift(u, 0, .085), stand = new T.Matrix4().makeBasis(new T.Vector3(u.nx, 0, u.nz), UP, new T.Vector3(-u.nz, 0, u.nx)).scale(S.setScalar(big)); stand.setPosition(x, u.base + 1.42, z).multiply(M.makeTranslation(-mid.x, -mid.y, -mid.z)); const at = new Map(), solid = []
      for (const o of a.solid) { if (!at.has(o.bone)) { at.set(o.bone, bone); lay(bone, stand.clone().multiply(settled(id, o.bone, new T.Matrix4()))); bone++ } const s = a.table[o.stuff]; let i = table.indexOf(s); if (i < 0) i = table.push(s) - 1; solid.push({ ...o, bone: at.get(o.bone), stuff: Math.min(15, i), tag: 1 }) } racked.push({ u, solid }) }
    pose.needsUpdate = true; const skin = createSkin({ joints: pose, table }); for (const { u, solid } of racked) { await pause(); const m = new T.Mesh(build(solid), skin.face); m.frustumCulled = false; m.receiveShadow = true; m.visible = false; m.name = 'for sale'; m.of = u; root.add(m); guns.push(m) }
  }
  // ---- each frame ----
  const flash = new Map(), rattles = new Map(), touch = new Map(); let clock = 0, first = true, beckon = null, dots = []
  const puffs = []
  const marks = {
    root, plates, known, uses, looks: new Map(), arm, get beckon() { return beckon },
    // The door leaf's own movement this frame, read by world.js: how far it shakes.
    rattle: edge => { const r = rattles.get(edge); return r ? Math.sin(r.t * 62) * .020 * Math.exp(-r.t * 7) * r.k : 0 },
    // leaves: for each door edge how far its leaf has gone, 0 shut to 1 open.
    step({ dt, state, me, events, camera, look }, leaves) {
      clock += dt; own.clock.value = calm?.() ? 0 : clock; const beat = calm?.() ? 0 : Math.sin(clock * 3.4); const w = state.world; known.watch(state); lit = 0; const dead = w.special === 1 && w.phase !== 0; own.dim.value = dead ? .30 : 1
      for (const e of events) {
        if (e.tag === 87) for (const u of uses) if (u.kind === 30 && u.id === e.kind) { flash.set(u.key, 1); if (Math.hypot(u.x - me.x, u.z - me.z) < 5) flares?.add({ x: u.x - u.nx * 1.6, y: u.base + 1.7, z: u.z - u.nz * 1.6, hue: 0xffb866, power: 26, life: 2.4, far: 13 }); for (let i = 0; i < 5; i++) puffs.push({ x: u.x + u.nz * (i / 4 - .5) * u.wide, z: u.z - u.nx * (i / 4 - .5) * u.wide, y: u.base + .2 + Math.random() * .4, nx: u.nx, nz: u.nz, t: -.32 - Math.random() * .2, s: Math.random() }) }
        if (e.tag === 85 && e.kind === 30) { const u = nearest(u => u.kind === 30 && u.id === state.me.use_id, me); if (u) knock(u.edge, 1) } if ([86, 89, 91, 92, 90].includes(e.tag)) { const u = nearest(u => u.sort !== 'door' && u.sort !== 'bulkhead', me, 2.6); if (u) flash.set(u.key, 1) }
      }
      // Leaning on a shut door makes it knock on its bolts, once each time it is met.
      for (const u of uses) { if (u.sort !== 'door') continue; const across = (me.x - u.x) * u.nz - (me.z - u.z) * u.nx, out = (me.x - u.x) * u.nx + (me.z - u.z) * u.nz, near = Math.abs(across) < u.wide / 2 && out > -.1 && out < .55 && Math.abs(me.y - u.base) < 1; if (near && !touch.get(u.edge) && (leaves.get(u.edge)?.k ?? 0) < .02) { knock(u.edge, .6); sound?.play?.('chain', { to: 'place', loud: .16, rate: .8 }) } touch.set(u.edge, near || out < 1 && out > 0 && touch.get(u.edge)) }
      for (const [k, r] of rattles) if ((r.t += dt) > .9) rattles.delete(k); for (const [k, v] of flash) { const n = v - dt / 1.6; n > 0 ? flash.set(k, n) : flash.delete(k) }
      // How everything stands, once for all: the prompt and the map read it here too.
      for (const u of uses) marks.looks.set(u.key, u.now(state, known)); beckon = beckonOf(state, marks.looks)
      let moved = first; plates.forEach((p, i) => {
        const { u } = p, now = marks.looks.get(u.key), leaf = leaves.get(u.edge), gone = p.leaf ? leaf?.k ?? 0 : 0, hide = now.look === OFF || p.leaf && gone > .9 || p.over && now.look !== OPEN && gone < .5 && !leaf?.k
        // Over a doorway: the name of the place beyond, always. On the leaf: the price.
        const look = hide && !p.over ? OFF : p.over ? now.look === OPEN || now.look === LACKS ? now.look : now.look : now.look, price = p.over ? 0 : now.price ?? 0, top = price && now.word ? lineOf(now.word) : p.line, low = price || p.over ? -1 : now.word ? lineOf(now.word) : -1, near = Math.hypot(p.x - me.x, p.z - me.z), want = hide && !p.over ? 0 : (p.over && look !== OPEN ? .55 : 1) + 2.2 * (flash.get(u.key) ?? 0) + (beckon === u && !p.over ? .55 + .45 * beat : 0); p.glow += (want - p.glow) * (first ? 1 : 1 - Math.exp(-dt * 7))
        text.setXYZW(i, top, low, price, 0); state_.setXYZW(i, look, p.glow, i * .37 % 1, 0); const off = p.leaf ? leaf?.off ?? 0 : 0, key = `${hide && !p.over}|${gone.toFixed(3)}|${off}`; if (key !== p.was) { p.was = key; moved = true; const s = p.k * (hide && !p.over ? 0 : 1); p.px = p.x + Math.abs(u.nz) * off; p.pz = p.z + Math.abs(u.nx) * off; p.sx = p.leaf ? 1 - gone : 1; p.on = s > 0; board.setMatrixAt(i, s ? M.compose(P.set(p.px, p.y, p.pz), Q.setFromAxisAngle(UP, p.yaw), S.set(PLATE[0] * s * p.sx, PLATE[1] * s, 1)) : nil) }
        // What the lamp throws on the wall under it.
        if (p.on && !p.leaf && !p.over && near < 26 && look !== DONE && u.sort !== 'bulkhead') { const s = Math.sin(p.yaw), c = Math.cos(p.yaw), k = (look === READY ? .13 : look === OPEN ? .05 : .035) * p.glow * own.dim.value; beam(0, p.x - s * .035, p.y - .62 * p.k, p.z - c * .035, c * 1.9 * p.k, 0, -s * 1.9 * p.k, 0, 1.75 * p.k, 0, hues[look], k) } })
      if (moved) { irons.forEach((o, i) => { const p = o.plate; if (p && !p.on) { work.setMatrixAt(i, nil); return } const lean = o.swing ? Math.sin(clock * 1.1 + i) * .02 : 0; work.setMatrixAt(i, M.compose(P.set(o.x + (p ? p.px - p.x : 0) + lean, o.y, o.z + (p ? p.pz - p.z : 0)), Q.setFromEuler(E.set(o.tilt, o.yaw, 0, 'YXZ')), S.set(o.w * (p?.sx ?? 1), o.h, o.d))) }); work.instanceMatrix.needsUpdate = board.instanceMatrix.needsUpdate = true }
      text.needsUpdate = state_.needsUpdate = true; sheets.forEach((o, i) => { const now = marks.looks.get(o.u.key); chalkOn.setXYZW(i, o.kind, o.cell, now.look, (.75 + (beckon === o.u ? .5 + .35 * beat : 0) + 1.5 * (flash.get(o.u.key) ?? 0)) * own.dim.value) }); chalkOn.needsUpdate = true
      for (const m of guns) { const dx = m.of.x - camera.position.x, dz = m.of.z - camera.position.z; m.visible = Math.hypot(dx, dz) < 24 && (dx * dx + dz * dz < 9 || -dx * Math.sin(look.yaw) - dz * Math.cos(look.yaw) > 0) }
      // Light through the seams of a shut door, and a pool on the ground before it.
      for (const u of uses) { if (u.sort !== 'door') continue; const now = marks.looks.get(u.key), k = leaves.get(u.edge)?.k ?? 0, burst = flash.get(u.key) ?? 0, d = Math.hypot(u.x - me.x, u.z - me.z); if (d > 34 || now.look === OPEN && !burst) continue
        const h = now.look === READY || burst ? hues[READY] : hues[now.look], on = (now.look === READY ? 1 : .22) * own.dim.value * (beckon === u ? 1.35 + .3 * beat : 1), ax = u.nz, az = -u.nx, [x, z] = shift(u, 0, -.12), wide = u.wide - .1
        beam(1, x + u.nx * 1.15, u.base + .02, z + u.nz * 1.15, ax * (wide + .4), 0, az * (wide + .4), -u.nx * 2.3, 0, -u.nz * 2.3, h, .55 * on + 2.2 * burst); if (k > .5) continue
        const f = .10; beam(2, x + u.nx * f, u.base + .035, z + u.nz * f, ax * wide, 0, az * wide, 0, .09, 0, h, 2.6 * on + 5 * burst); for (const s of [-1, 1]) { const [sx, sz] = shift(u, s * (u.wide / 2 - .045), -.12 + f); beam(2, sx, u.base + 1.45, sz, 0, 2.9, 0, ax * .05, 0, az * .05, h, 1.6 * on + 4 * burst) } }
      // What lies about to be taken: a ring on the ground, and a glint now and then.
      for (let i = 65; i < 96; i++) { const t = state.things[i]; if (!t.on || t.link > 0 || t.kind !== 13 && t.kind !== 14 || i === 79) continue; const d = Math.hypot(t.x - me.x, t.z - me.z); if (d > 30 || t.kind === 14 && state.me.carry) continue; const left = i >= 92, h = hues[READY], fade = Math.min(1, (30 - d) / 8) * (left ? Math.min(1, t.ttl / 3) : 1), r = left ? 1.0 : .82, turn = (clock * (left ? 1.1 : .42) + i * .37) % 1, wink = Math.max(0, 1 - Math.abs(turn - .5) * 7), tall = t.kind === 14 ? .62 : i < 80 ? .42 : .22
        beam(3, t.x, heightAt(t.x, t.z) + .025, t.z, r, 0, 0, 0, 0, r, h, (.30 + .10 * Math.sin(clock * 2 + i)) * fade * (left ? 1.6 : 1)); beam(4, t.x, t.y + tall + (left ? .3 : 0), t.z, 0, 0, 0, 0, 0, 0, [1, .82, .5], (.25 + 2.6 * wink) * fade, .5 + .35 * wink) }
      // The first nights' guide: chevrons on the ground that run towards what is worth having first.
      if (beckon) { if (dots.of !== beckon) { dots = trail(beckon); dots.of = beckon } dots.forEach((p, i) => { const k = calm?.() ? .5 : .5 + .5 * Math.sin(clock * 3.4 + i * .9); beam(5, p.x, heightAt(p.x, p.z) + .022, p.z, beckon.nz * .62, 0, -beckon.nx * .62, -beckon.nx * .5, 0, -beckon.nz * .5, hues[READY], (.10 + .42 * k * k) * own.dim.value) }) }
      for (let i = puffs.length; i--;) { const p = puffs[i]; p.t += dt; if (p.t > 1.7) { puffs.splice(i, 1); continue } if (p.t < 0) continue; const k = p.t / 1.7, out = 1.4 * (1 - (1 - k) ** 2); beam(6, p.x + p.nx * out, p.y + .35 * k, p.z + p.nz * out, 0, 0, 0, 0, 0, 0, [.62, .44, .26], .30 * (1 - k), .9 + 1.6 * k, p.s) }
      glowGeo.instanceCount = lit; strip.needsUpdate = true; first = false
    }
  }
  const knock = (edge, k) => rattles.set(edge, { t: 0, k }), nearest = (want, me, most = 9) => { let best = null, near = most; for (const u of uses) { if (!want(u)) continue; const d = Math.hypot(u.at[0] - me.x, u.at[1] - me.z); if (d < near) { near = d; best = u } } return best }
  marks.ready = paper.ready
  return marks
}
// Four places on the floor before a sign, a pace apart.
export const trail = u => [1.5, 2.5, 3.5, 4.5].map(d => ({ x: u.x + u.nx * d, z: u.z + u.nz * d })).filter(p => Number.isFinite(heightAt(p.x, p.z)))
