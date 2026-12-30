// The light of the place, worked out ahead of time. tools/light.mjs sends paths
// through the rooms with Bloodshot's ray tree and keeps, for the sky, the low
// sun, the moon and every lamp, what reaches each point of a grid by way of the
// walls, and how clearly the lamp itself is seen. Here a small pass adds those
// up by how brightly each burns now, and EVERY standard material in the game
// reads the sum: importing this file is enough. So one lamp going out darkens
// the wall, the hands and the dead alike. Adapted from design/glow.js.
import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { floors, map } from '../data/map.js'
// Metres. Points lie at the half metre, so that walls on whole metres fall between them.
export const grid = { nx: 72, nz: 58, ny: 7, x: -35.5, z: -23.5, step: 1, low: -1.7, unit: 2.2, rate: .46 }
export const heightOf = i => grid.low + grid.unit * (2 ** (i * grid.rate) - 1)
const { nx, nz, ny } = grid, ROWS = 5, wide = nx * ny
export const FIRES = 4, SPECIAL = 3, WEDGES = 8
// ---- which room a point is in ----
// Two small plans at half a metre: the span of grid points that belong to the
// same room (so no light leaks through a wall), then the roof over a point, how
// wet it gets, the floor, and how high in the room the grid may be read.
export const plan = { nx: 144, nz: 116, x: -36, z: -24, step: .5 }
const roofTop = 60
export const rooms = (() => {
  const a = new Float32Array(plan.nx * plan.nz * 4), b = new Float32Array(plan.nx * plan.nz * 4), up = f => Math.ceil(f + .25 - .5) + .5, down = f => Math.floor(f - .25 - .5) + .5
  for (let j = 0; j < plan.nz; j++) for (let i = 0; i < plan.nx; i++) { const x = plan.x + (i + .5) * plan.step, z = plan.z + (j + .5) * plan.step, k = (j * plan.nx + i) * 4, f = floors.find(f => !f.reach && x > f.box[0] && x < f.box[2] && z > f.box[1] && z < f.box[3])
    a.set([-35.5, 35.5, -23.5, 33.5], k); b.set([0, 1, f ? (f.axis ? (f.axis === 1 ? f.h0 + (f.h1 - f.h0) * (x - f.box[0]) / (f.box[2] - f.box[0]) : f.h0 + (f.h1 - f.h0) * (z - f.box[1]) / (f.box[3] - f.box[1])) : f.h0) : -9, 9], k)
    if (f?.roof) { const x0 = up(f.box[0]), x1 = Math.max(x0, down(f.box[2])), z0 = up(f.box[1]), z1 = Math.max(z0, down(f.box[3])); a.set([x0, x1, z0, z1], k); let top = 0; while (top < ny - 1 && heightOf(top + 1) < Math.max(f.h0, f.h1) + f.roof + (f.roof > 4.9 ? 1.6 : 0)) top++; b[k] = Math.max(f.h0, f.h1) + f.roof + (f.roof > 4.9 ? 2.6 : .2); b[k + 1] = 0; b[k + 3] = top } }
  const make = d => { const t = new T.DataTexture(d, plan.nx, plan.nz, T.RGBAFormat, T.FloatType); t.needsUpdate = true; return t }; return { spans: make(a), roofs: make(b), raw: b }
})()
// Height of the roof over a point, or 0 under the open sky.
export const roofOver = (x, z) => { const i = Math.floor((x - plan.x) / plan.step), j = Math.floor((z - plan.z) / plan.step); return i < 0 || j < 0 || i >= plan.nx || j >= plan.nz ? 0 : rooms.raw[(j * plan.nx + i) * 4] }
// Read by every material. hallOn is 0 until light.bin has come.
const flat = v => { const t = new T.DataTexture(new Uint8Array(4).fill(v), 1, 1); t.needsUpdate = true; return t }
export const hall = {
  handLamp: { value: 0 },
  hallLight: { value: flat(0) }, hallOn: { value: 0 }, hallSpan: { value: rooms.spans }, hallRoof: { value: rooms.roofs }, fireAt: { value: Array.from({ length: FIRES }, () => new T.Vector4(0, -99, 0, 1)) }, fireHue: { value: Array.from({ length: FIRES }, () => new T.Color(0)) },
  treadAt: { value: new T.Vector4(0, 0, 1, 0) }, tread: { value: flat(255) }, skyHigh: { value: new T.Color(.05, .08, .1) }, skyLow: { value: new T.Color(.1, .12, .12) }, skyGlow: { value: new T.Color(.3, .15, .05) }, skyDir: { value: new T.Vector3(-.8, .2, .5).normalize() }, storm: { value: .3 }, now: { value: 0 }, tideAt: { value: -1.6 }, tideMark: { value: -.3 }
}
export const reach = `
#ifndef HALL_READ
#define HALL_READ
uniform highp sampler2D hallLight,tread,hallSpan,hallRoof; uniform float hallOn,handLamp,storm,now,tideAt,tideMark; uniform vec4 fireAt[${FIRES}],treadAt; uniform vec3 fireHue[${FIRES}],skyHigh,skyLow,skyGlow,skyDir;
vec4 hallRow(vec2 q,float layer,float row){ return textureLod(hallLight,vec2((layer+q.x)/${ny}.,(row+q.y)/${ROWS}.),0.); }
ivec2 planCell(vec2 p){ return clamp(ivec2(floor((p-vec2(${plan.x.toFixed(1)},${plan.z.toFixed(1)}))/${plan.step})),ivec2(0),ivec2(${plan.nx - 1},${plan.nz - 1})); }
// Roof height (0 where there is none), 1 under the sky, floor height, highest layer to read.
vec4 roofAt(vec2 p){ return any(greaterThan(abs(p-vec2(0.,5.)),vec2(36.,29.)))?vec4(0.,1.,-9.,9.):texelFetch(hallRoof,planCell(p),0); }
struct Air { vec3 mean,x,y,z; vec4 seen; float open; };
Air airAt(vec3 p){ Air a; vec4 span=texelFetch(hallSpan,planCell(p.xz),0),lid=roofAt(p.xz); bool in_=p.y<lid.x+.2; if(!in_){ span=vec4(-35.5,35.5,-23.5,33.5); lid.w=9.; }
  float up=clamp(log2(max(p.y-(${grid.low.toFixed(1)}),0.)/${grid.unit}+1.)/${grid.rate},0.,min(lid.w,${ny - 1}.)),lo=min(floor(up),${ny - 2}.),k=up-lo;
  vec2 q=(clamp(p.xz,span.xz,span.yw)-vec2(${grid.x.toFixed(1)},${grid.z.toFixed(1)})+.5)/vec2(${nx}.,${nz}.);
  vec4 r0=mix(hallRow(q,lo,0.),hallRow(q,lo+1.,0.),k),r1=mix(hallRow(q,lo,1.),hallRow(q,lo+1.,1.),k),r2=mix(hallRow(q,lo,2.),hallRow(q,lo+1.,2.),k),r3=mix(hallRow(q,lo,3.),hallRow(q,lo+1.,3.),k);
  a.mean=r0.rgb; a.open=r0.a; a.x=r1.rgb; a.y=r2.rgb; a.z=r3.rgb; a.seen=mix(hallRow(q,lo,4.),hallRow(q,lo+1.,4.),k); return a; }
vec3 airFrom(Air a,vec3 n){ return max(a.mean+a.x*n.x+a.y*n.y+a.z*n.z,a.mean*.12); }
float fireFade(float d,float r){ float k=clamp(1.-pow(d/r,4.),0.,1.); return k*k/max(pow(d,1.7),.06); }
// What the sky looks like that way, without its clouds.
vec3 skyThat(vec3 d){ float s=max(dot(d,skyDir),0.); return mix(skyLow,skyHigh,smoothstep(-.02,.55,d.y))+skyGlow*(exp(-abs(d.y-.03)*7.)*(.30+1.7*s*s*s)); }
#endif
`
// Lights a standard material by the place. Where it stands is found from the
// picture itself, so nothing else about the material need change. userData:
// lift brightens what must stand out; feet lets bodies shade it.
function lay(s, own) {
  Object.assign(s.uniforms, hall); const lift = own.lift ?? 1
  if (!s.fragmentShader.includes('#include <lights_fragment_begin>') || s.fragmentShader.includes('HALL_LAID')) return
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n#define HALL_LAID\n' + reach)
    .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
      vec3 hereW=((vec4(-vViewPosition,1.)-viewMatrix[3])*viewMatrix).xyz,worldN=normalize((vec4(normal,0.)*viewMatrix).xyz); Air air;
      if(hallOn>.5){ air=airAt(hereW+worldN*.5); ${own.feet ? 'vec2 tq=(hereW.xz-treadAt.xy)/treadAt.z+.5; vec4 trod=all(lessThan(abs(tq-.5),vec2(.49)))?texture2D(tread,tq):vec4(1.);' : 'vec4 trod=vec4(1.);'}
        for(int i=0;i<${FIRES};i++){ vec3 to=fireAt[i].xyz-hereW; float d=length(to); if(d>fireAt[i].w||fireHue[i].r+fireHue[i].g+fireHue[i].b<.001) continue;
          float seen=air.seen[i]*trod[i]; directLight.direction=normalize((viewMatrix*vec4(to,0.)).xyz); directLight.color=fireHue[i]*fireFade(d,fireAt[i].w)*mix(1.,seen,smoothstep(.4,1.4,d)); directLight.visible=true;
          RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight); }
        // The Keeper's torch is at the eye so its footprint and the
        // visible surface share the same occlusion test.
        if(handLamp>.005){
          float cone=smoothstep(.885,.988,geometryViewDir.z);
          float d=length(geometryPosition);
          directLight.color=vec3(1.,.86,.64)*handLamp*cone*smoothstep(.45,1.15,d)*3.8/(1.+.058*d*d);
          directLight.direction=geometryViewDir; directLight.visible=true;
          RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
        }
        irradiance=vec3(0.); }`)
    .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      if(hallOn>.5){ // Cool skylight leaking into the timber keeps unpowered rooms legible.
        vec3 fill=vec3(.22,.31,.36)*(.70+.30*worldN.y)*(1.-.96*clamp(air.open,0.,1.));
        irradiance=(airFrom(air,worldN)+fill)*${lift.toFixed(2)}; vec3 back=normalize((vec4(reflect(-geometryViewDir,normal),0.)*viewMatrix).xyz);
        // A reflection sees sky only where the sky is open; elsewhere it sees lit walls.
        float clear_=clamp(air.open*(.55+.6*back.y)+.06,0.,1.)*step(.02,air.open); radiance=skyThat(back)*clear_+airFrom(air,back)*(.50*(1.12-clear_))+fill*.086; }`)
}
// Every standard material, whoever made it and whatever it does to its own
// shader first, goes through lay().
Object.defineProperty(T.MeshStandardMaterial.prototype, 'onBeforeCompile', { configurable: true,
  get() { const m = this; if (m._laid) return m._laid; const first = m._first, f = function (s, r) { first?.call(m, s, r); lay(s, m.userData) }; f.toString = () => 'laid' + (m.userData.lift ?? 1) + (m.userData.feet ? 'f' : '') + (first ? first.toString() : ''); return m._laid = f },
  set(f) { this._laid = null; this._first = f } })

export function createGlow(renderer) {
  const target = new T.WebGLRenderTarget(wide, nz * ROWS, { type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false })
  let quad = null
  // The shadows bodies throw across the floor away from each lamp, seen from above.
  const reachOf = 34, plot = new T.WebGLRenderTarget(384, 384, { depthBuffer: false, generateMipmaps: false }), over = new T.Scene(), above = new T.Camera(), most = 160, laid = new T.InstancedBufferAttribute(new Float32Array(most * 4), 4), long_ = new T.InstancedBufferAttribute(new Float32Array(most * 4), 4)
  const strip = new T.InstancedBufferGeometry(); strip.setAttribute('position', new T.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); strip.setIndex([0, 1, 2, 0, 2, 3]); strip.setAttribute('laid', laid); strip.setAttribute('lay', long_)
  const shades = new T.Mesh(strip, new T.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendEquation: T.MinEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor, uniforms: { plan: hall.treadAt },
    vertexShader: 'attribute vec4 laid,lay; uniform vec4 plan; varying vec2 u; varying float r,far,which; void main(){ u=position.xy; r=lay.x; far=lay.y; which=lay.z; vec2 way=laid.zw,at=laid.xy+way*(position.x*(far+2.*r)-r)+vec2(-way.y,way.x)*position.y*r*(1.35+.9*position.x); gl_Position=vec4((at-plan.xy)/plan.z*2.,0.,1.); }',
    fragmentShader: 'varying vec2 u; varying float r,far,which; void main(){ float along=u.x*(far+2.*r)-r,off=abs(u.y)*r*(1.35+.9*u.x),soft=.10+.16*max(along,0.),wide=r*(1.+.25*u.x); float d=along<0.?length(vec2(along,off)):off,s=smoothstep(wide+soft,wide-soft,d)*(1.-smoothstep(.35,1.,u.x))*.86; vec4 c=vec4(1.); int w=int(which+.5); if(w==0) c.r-=s; else if(w==1) c.g-=s; else if(w==2) c.b-=s; else c.a-=s; gl_FragColor=c; }' }))
  shades.frustumCulled = false; over.add(shades); const old = new T.Color()
  const glow = {
    target, ready: false, quad: () => quad,
    // bodies: { x, y, z, r, h } of everything that stands.
    tread(bodies, x, z) {
      let n = 0; hall.fireAt.value.forEach((f, i) => { const c = hall.fireHue.value[i]; if (c.r + c.g + c.b < .01) return; for (const b of bodies) { const dx = b.x - f.x, dz = b.z - f.z, d = Math.hypot(dx, dz); if (d > f.w * .9 || d < .05 || n >= most) continue; const lift = Math.max(.5, f.y - b.y - b.h), long = Math.min(5, Math.max(.8, b.h * d / lift)); laid.setXYZW(n, b.x, b.z, dx / d, dz / d); long_.setXYZW(n++, b.r, long, i, 0) } })
      strip.instanceCount = n; laid.needsUpdate = long_.needsUpdate = true; hall.treadAt.value.set(x, z, reachOf, 0); const was = renderer.getRenderTarget(); renderer.getClearColor(old); const alpha = renderer.getClearAlpha(), auto = renderer.autoClear, sun = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.setClearColor(0xffffff, 1); renderer.setRenderTarget(plot); renderer.clear(); if (n) { renderer.autoClear = false; renderer.render(over, above); renderer.autoClear = auto } renderer.shadowMap.autoUpdate = sun; renderer.setRenderTarget(was); renderer.setClearColor(old, alpha); hall.tread.value = plot.texture
    },
    // data: { sources: [{ at: [x, y, z], range, scale }], texels } from light.bin.
    load(data) {
      const sources = data.sources.length, paths = new T.DataArrayTexture(data.texels, wide, nz * 2, sources); paths.format = T.RGBAFormat; paths.minFilter = paths.magFilter = T.NearestFilter; paths.needsUpdate = true
      quad = new FullScreenQuad(new T.ShaderMaterial({ depthTest: false, depthWrite: false, glslVersion: T.GLSL3, uniforms: { paths: { value: paths }, hue: { value: data.sources.map(() => new T.Color(0)) }, far: { value: data.sources.map(() => 0) }, scale: { value: data.sources.map(s => s.scale) }, at: { value: data.sources.map(s => new T.Vector4(...s.at, s.range)) }, slot: { value: new T.Vector4(-1, -1, -1, -1) } },
        vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }',
        // Row 0 holds the mean and the open sky, rows 1 to 3 the slopes, row 4 which of the live lamps is in sight.
        fragmentShader: `precision highp float; precision highp sampler2DArray; uniform sampler2DArray paths; uniform vec3 hue[${sources}]; uniform float far[${sources}],scale[${sources}]; uniform vec4 at[${sources}],slot; out vec4 c;
          void main(){ ivec2 t=ivec2(gl_FragCoord.xy); int row=t.y/${nz}; ivec2 cell=ivec2(t.x,t.y%${nz}); int layer=t.x/${nx};
            if(row==4){ vec4 seen; for(int k=0;k<4;k++){ int s=int(slot[k]); seen[k]=s<0?1.:texelFetch(paths,ivec3(cell,s),0).a; } c=seen; return; }
            vec3 p=vec3(${grid.x.toFixed(1)}+float(t.x%${nx}),${grid.low.toFixed(1)}+${grid.unit}*(exp2(float(layer)*${grid.rate})-1.),${grid.z.toFixed(1)}+float(cell.y)),sum=vec3(0.);
            for(int s=0;s<${sources};s++){ if(hue[s].r+hue[s].g+hue[s].b<.0005) continue; vec4 a=texelFetch(paths,ivec3(cell,s),0); vec3 b=a.rgb*a.rgb*scale[s]*hue[s];
              if(row==0) sum+=b; else sum+=b*(texelFetch(paths,ivec3(cell.x,cell.y+${nz},s),0)[row-1]*4.-2.);
              // A lamp too far off to be one of the live four still lights its own corner.
              if(far[s]>0.){ vec3 to=at[s].xyz-p; float d=length(to),k=clamp(1.-pow(d/at[s].w,4.),0.,1.); vec3 e=hue[s]*(far[s]*a.a*k*k/max(pow(d,1.7),.5)); if(row==0) sum+=e*.25; else sum+=e*.5*(to[row-1]/d); } }
            c=vec4(sum,row==0?texelFetch(paths,ivec3(cell,0),0).a:1.); }` })); glow.ready = true; hall.hallOn.value = 1
    },
    // hues: colour times power of every source; held: index of the source each live lamp follows, or -1, and how strongly.
    render(hues, held) {
      if (!quad) return; const u = quad.material.uniforms; hues.forEach((h, i) => { u.hue.value[i].copy(h); u.far.value[i] = i >= SPECIAL && i < hues.length - WEDGES ? 1 : 0 }); held.forEach(({ source, k }, i) => { u.slot.value.setComponent(i, source); if (source >= 0) u.far.value[source] = 1 - k })
      const was = renderer.getRenderTarget(); renderer.setRenderTarget(target); quad.render(renderer); renderer.setRenderTarget(was); hall.hallLight.value = target.texture
    }
  }
  return glow
}
// light.bin: a line of JSON, then the texels, all packed with gzip. Each channel
// is kept apart as the change from one point to the next, which packs far smaller.
export function pack(t) { const n = t.length / 4, out = new Uint8Array(t.length); for (let c = 0; c < 4; c++) for (let i = 0, was = 0; i < n; i++) { const v = t[i * 4 + c]; out[c * n + i] = v - was; was = v } return out }
export function unfold(p) { const n = p.length / 4, out = new Uint8Array(p.length); for (let c = 0; c < 4; c++) for (let i = 0, v = 0; i < n; i++) out[i * 4 + c] = v = v + p[c * n + i] & 255; return out }
