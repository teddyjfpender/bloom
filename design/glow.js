// The light of the hall, worked out ahead of time. tools/light.mjs sends paths
// through the real castings with Bloodshot's ray tree and keeps, for every fire
// and for the sky, what reaches each point of a grid: light off the stone round
// about, and how clearly the source is seen. Here a tiny pass adds those up
// each frame by how brightly each source burns now, and every surface reads the
// sum, so a lamp that catches lights the vault, the suit and the dead alike.
import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { flareLit, flareReach, flares } from './flares.js'
// The grid: metres across, along and up. Rows are closer together near the floor.
export const grid = { nx: 38, nz: 60, ny: 7, x: -18.5, z: -32, step: 1, low: .3, unit: .8, rate: .62 }
export const heightOf = i => grid.low + grid.unit * (2 ** (i * grid.rate) - 1)
const { nx, nz, ny } = grid, ROWS = 5, wide = nx * ny
export const FIRES = 4
// Read by every material below. `on` is 0 wherever there is no hall (the studio).
export const hall = {
  hallLight: { value: null }, hallOn: { value: 0 }, fireAt: { value: Array.from({ length: FIRES }, () => new T.Vector4(0, -99, 0, 1)) }, fireHue: { value: Array.from({ length: FIRES }, () => new T.Color(0)) },
  treadAt: { value: new T.Vector4(0, 0, 1, 0) }, tread: { value: null }
}
const flat = v => { const t = new T.DataTexture(new Uint8Array(4).fill(v), 1, 1); t.needsUpdate = true; return t }; hall.hallLight.value = flat(0); hall.tread.value = flat(255)
export const reach = `
uniform highp sampler2D hallLight,tread; uniform float hallOn; uniform vec4 fireAt[${FIRES}],treadAt; uniform vec3 fireHue[${FIRES}];
vec4 hallRow(vec2 q,float layer,float row){ return textureLod(hallLight,vec2((layer+q.x)/${ny}.,(row+q.y)/${ROWS}.),0.); }
// Light arriving from every side at a point: a mean and a slope along each axis.
struct Air { vec3 mean,x,y,z; vec4 seen; float open; };
Air airAt(vec3 p){ Air a; float up=clamp(log2(max(p.y-${grid.low},0.)/${grid.unit}+1.)/${grid.rate},0.,${ny - 1}.),lo=min(floor(up),${ny - 2}.),k=up-lo;
  vec2 q=(clamp((p.xz-vec2(${grid.x.toFixed(1)},${grid.z.toFixed(1)}))/${grid.step.toFixed(1)},vec2(0.),vec2(${nx - 1}.,${nz - 1}.))+.5)/vec2(${nx}.,${nz}.);
  vec4 r0=mix(hallRow(q,lo,0.),hallRow(q,lo+1.,0.),k),r1=mix(hallRow(q,lo,1.),hallRow(q,lo+1.,1.),k),r2=mix(hallRow(q,lo,2.),hallRow(q,lo+1.,2.),k),r3=mix(hallRow(q,lo,3.),hallRow(q,lo+1.,3.),k);
  a.mean=r0.rgb; a.open=r0.a; a.x=r1.rgb; a.y=r2.rgb; a.z=r3.rgb; a.seen=mix(hallRow(q,lo,4.),hallRow(q,lo+1.,4.),k); return a; }
vec3 airFrom(Air a,vec3 n){ return max(a.mean+a.x*n.x+a.y*n.y+a.z*n.z,a.mean*.12); }
float fireFade(float d,float r){ float k=clamp(1.-pow(d/r,4.),0.,1.); return k*k/max(pow(d,1.7),.06); }
`
// Patches a standard material to be lit by the hall. `here` is a varying that
// holds the point in the world; `feet` lets bodies
// shade the ground they stand on. `lift` brightens what must stand out.
export function bask(s, here, { feet = false, lift = 1 } = {}) {
  Object.assign(s.uniforms, hall, flares)
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + reach + flareReach)
    .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
      vec3 worldN=normalize((vec4(normal,0.)*viewMatrix).xyz); Air air;
      if(hallOn>.5){ air=airAt(${here}+worldN*.5); ${feet ? `vec2 tq=(${here}.xz-treadAt.xy)/treadAt.z+.5; vec4 trod=all(lessThan(abs(tq-.5),vec2(.49)))?texture2D(tread,tq):vec4(1.);` : 'vec4 trod=vec4(1.);'}
        for(int i=0;i<${FIRES};i++){ vec3 to=fireAt[i].xyz-${here}; float d=length(to); if(d>fireAt[i].w||fireHue[i].r+fireHue[i].g+fireHue[i].b<.001) continue;
          float seen=air.seen[i]*trod[i]; directLight.direction=normalize((viewMatrix*vec4(to,0.)).xyz); directLight.color=fireHue[i]*fireFade(d,fireAt[i].w)*mix(1.,seen,smoothstep(.5,1.8,d)); directLight.visible=true;
          RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight); }
        irradiance=vec3(0.); }
      ${flareLit(here)}`)
    .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      if(hallOn>.5){ irradiance=airFrom(air,worldN)*${lift.toFixed(2)}; vec3 back=normalize((vec4(reflect(-geometryViewDir,normal),0.)*viewMatrix).xyz);
        // A reflection sees sky only where the sky is open; elsewhere it sees lit stone.
        float clear_=clamp(air.open*(.55+.6*back.y)+.10,0.,1.); radiance=radiance*clear_+airFrom(air,back)*(.55*(1.15-clear_)); }`)
}
export function createGlow(renderer) {
  const target = new T.WebGLRenderTarget(wide, nz * ROWS, { type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false })
  let quad = null, sources = 0
  // The shadows bodies throw across the floor away from each fire, seen from above:
  // one colour channel a fire, longer the farther a body stands from it.
  const span = 34, plan = new T.WebGLRenderTarget(384, 384, { depthBuffer: false, generateMipmaps: false }), over = new T.Scene(), above = new T.Camera(), most = 160, laid = new T.InstancedBufferAttribute(new Float32Array(most * 4), 4), lay = new T.InstancedBufferAttribute(new Float32Array(most * 4), 4)
  const strip = new T.InstancedBufferGeometry(); strip.setAttribute('position', new T.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); strip.setIndex([0, 1, 2, 0, 2, 3]); strip.setAttribute('laid', laid); strip.setAttribute('lay', lay)
  const shades = new T.Mesh(strip, new T.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendEquation: T.MinEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor, uniforms: { plan: hall.treadAt },
    vertexShader: 'attribute vec4 laid,lay; uniform vec4 plan; varying vec2 u; varying float r,far,which; void main(){ u=position.xy; r=lay.x; far=lay.y; which=lay.z; vec2 way=laid.zw,at=laid.xy+way*(position.x*(far+2.*r)-r)+vec2(-way.y,way.x)*position.y*r*(1.35+.9*position.x); gl_Position=vec4((at-plan.xy)/plan.z*2.,0.,1.); }',
    fragmentShader: 'varying vec2 u; varying float r,far,which; void main(){ float along=u.x*(far+2.*r)-r,off=abs(u.y)*r*(1.35+.9*u.x),soft=.10+.16*max(along,0.),wide=r*(1.+.25*u.x); float d=along<0.?length(vec2(along,off)):off,s=smoothstep(wide+soft,wide-soft,d)*(1.-smoothstep(.35,1.,u.x))*.86; vec4 c=vec4(1.); int w=int(which+.5); if(w==0) c.r-=s; else if(w==1) c.g-=s; else if(w==2) c.b-=s; else c.a-=s; gl_FragColor=c; }' }))
  shades.frustumCulled = false; over.add(shades)
  return {
    target,
    // bodies: { x, z, r, h } of everything that stands.
    tread(bodies, x, z) {
      let n = 0; hall.fireAt.value.forEach((f, i) => { const c = hall.fireHue.value[i]; if (c.r + c.g + c.b < .01) return; for (const b of bodies) { const dx = b.x - f.x, dz = b.z - f.z, d = Math.hypot(dx, dz); if (d > f.w * .9 || d < .05 || n >= most) continue; const lift = Math.max(.5, f.y - b.h), long = Math.min(5, Math.max(.8, b.h * d / lift)); laid.setXYZW(n, b.x, b.z, dx / d, dz / d); lay.setXYZW(n++, b.r, long, i, 0) } })
      strip.instanceCount = n; laid.needsUpdate = lay.needsUpdate = true; hall.treadAt.value.set(x, z, span, 0); const was = renderer.getRenderTarget(), old = renderer.getClearColor(new T.Color()), alpha = renderer.getClearAlpha(); renderer.setClearColor(0xffffff, 1); renderer.setRenderTarget(plan); renderer.clear(); if (n) { const auto = renderer.autoClear; renderer.autoClear = false; renderer.render(over, above); renderer.autoClear = auto } renderer.setRenderTarget(was); renderer.setClearColor(old, alpha); hall.tread.value = plan.texture
    },
    // data: { sources: [{ at: [x, y, z], range }], texels: Uint8Array } from light.bin.
    load(data) {
      sources = data.sources.length; const paths = new T.DataArrayTexture(data.texels, wide, nz * 2, sources); paths.format = T.RGBAFormat; paths.minFilter = paths.magFilter = T.NearestFilter; paths.needsUpdate = true
      quad = new FullScreenQuad(new T.ShaderMaterial({ depthTest: false, depthWrite: false, glslVersion: T.GLSL3, uniforms: { paths: { value: paths }, hue: { value: data.sources.map(() => new T.Color(0)) }, far: { value: data.sources.map(() => 0) }, scale: { value: data.sources.map(s => s.scale) }, at: { value: data.sources.map(s => new T.Vector4(...s.at, s.range)) }, slot: { value: new T.Vector4(-1, -1, -1, -1) }, lift: { value: 1 } },
        vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }',
        // Row 0 holds the mean and the open sky, rows 1 to 3 the slopes, row 4 which of the live fires is in sight.
        fragmentShader: `precision highp sampler2DArray; uniform sampler2DArray paths; uniform vec3 hue[${sources}]; uniform float far[${sources}],scale[${sources}],lift; uniform vec4 at[${sources}],slot; out vec4 c;
          void main(){ ivec2 t=ivec2(gl_FragCoord.xy); int row=t.y/${nz}; ivec2 cell=ivec2(t.x,t.y%${nz}); int layer=t.x/${nx};
            if(row==4){ vec4 seen; for(int k=0;k<4;k++){ int s=int(slot[k]); seen[k]=s<0?1.:texelFetch(paths,ivec3(cell,s),0).a; } c=seen; return; }
            vec3 p=vec3(${grid.x.toFixed(1)}+float(t.x%${nx}),${grid.low}+${grid.unit}*(exp2(float(layer)*${grid.rate})-1.),${grid.z.toFixed(1)}+float(cell.y)),sum=vec3(0.);
            for(int s=0;s<${sources};s++){ if(hue[s].r+hue[s].g+hue[s].b<.0005) continue; vec4 a=texelFetch(paths,ivec3(cell,s),0); vec3 b=a.rgb*a.rgb*scale[s]*hue[s]*lift;
              if(row==0) sum+=b; else sum+=b*(texelFetch(paths,ivec3(cell.x,cell.y+${nz},s),0)[row-1]*4.-2.);
              // A fire too far off to be one of the live four still lights its own corner.
              if(far[s]>0.){ vec3 to=at[s].xyz-p; float d=length(to),k=clamp(1.-pow(d/at[s].w,4.),0.,1.); vec3 e=hue[s]*(far[s]*a.a*k*k/max(pow(d,1.7),.5)); if(row==0) sum+=e*.25; else sum+=e*.5*(to[row-1]/d); } }
            c=vec4(sum,row==0?texelFetch(paths,ivec3(cell,0),0).a:1.); }` }))
    },
    // hues: colour times power of every source; held: index of the source each live fire follows, or -1, and how strongly.
    render(hues, held, lift = 1) {
      if (!quad) return; const u = quad.material.uniforms; u.lift.value = lift; hues.forEach((h, i) => { u.hue.value[i].copy(h); u.far.value[i] = 1 }); held.forEach(({ source, k }, i) => { u.slot.value.setComponent(i, source); if (source >= 0) u.far.value[source] = 1 - k }); for (let i = 0; i < 3; i++) u.far.value[i] = 0
      const was = renderer.getRenderTarget(); renderer.setRenderTarget(target); quad.render(renderer); renderer.setRenderTarget(was); hall.hallLight.value = target.texture
    },
    dispose() { target.dispose(); plan.dispose(); strip.dispose(); shades.material.dispose(); quad?.material.uniforms.paths.value.dispose(); quad?.material.dispose() }
  }
}
// light.bin: a line of JSON, then the texels, all packed with gzip. Each channel
// is kept apart as the change from one point to the next, which packs far smaller.
export function pack(t) { const n = t.length / 4, out = new Uint8Array(t.length); for (let c = 0; c < 4; c++) for (let i = 0, was = 0; i < n; i++) { const v = t[i * 4 + c]; out[c * n + i] = v - was; was = v } return out }
export function unfold(p) { const n = p.length / 4, out = new Uint8Array(p.length); for (let c = 0; c < 4; c++) for (let i = 0, v = 0; i < n; i++) out[i * 4 + c] = v = v + p[c * n + i] & 255; return out }
export async function unpack(response) {
  const raw = new Uint8Array(await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), end = raw.indexOf(10), head = JSON.parse(new TextDecoder().decode(raw.subarray(0, end)))
  return { ...head, texels: unfold(raw.subarray(end + 1)) }
}
