// Everything a fight throws into the air and does to the floor: sparks that
// streak and bounce, chips and dust, slivers of light left by a cut, warning and
// shock rings, paving that cracks, glows and cools, and the scars a fight leaves
// on it. What burns lights what is near it (flares.js). Only play uses it.
// Every pool is made once and each is one draw call.
import * as T from 'three'
import { brush, createFractures, slabCount, webQuads } from './impact.js'
import { maps } from '../afterglow/maps.js'
import { brazier } from './lookout.js'
import { FIRES, hall, reach } from './glow.js'
import { FLARES, burn, flareReach, flares, ignite, keepLit } from './flares.js'
import { glass, smokeMaterial } from './smoke.js'
// Blood moves the sparks, chips and smoke (the end of afterglow/studio/vigil.blood).
// This packet is shared with it: header, tombs, then twelve numbers per live ember.
export const MOTE = 12
const LIVE = 1400, HEAD = 28, STONES = 256, GPU = LIVE * MOTE, LAMPS = HEAD + STONES + GPU + LIVE * 16, WORDS = LAMPS + 48
const plain = {}, around = { ax: 1, ay: 0, az: 0, bx: 0, by: 0, bz: 1, arc: Math.PI, stray: 0, vx: 0, vy: 0, vz: 0 }
export function createEmbers(code, stones, hot) {
  const e = new WebAssembly.Instance(code).exports; e.__wasm_call_ctors?.()
  const base = e.blood_alloc(WORDS * 4, 16); if (!base) throw Error('Could not allocate the embers')
  const f = new Float32Array(e.memory.buffer, base, WORDS), u = new Uint32Array(e.memory.buffer, base, 4)
  f.fill(0); u[3] = stones.length; stones.forEach(([x, z, yaw], i) => f.set([x, z, Math.cos(yaw), Math.sin(yaw), .85, 1.55, 1.1], HEAD + i * 8))
  return {
    gpu: f.subarray(HEAD + STONES, HEAD + STONES + GPU),
    // Six beds of embers, brightest first: x, y, z, how bright, then their colour.
    lamps: f.subarray(LAMPS, LAMPS + 48),
    // look says what flies, aim which way: a fan from axis a towards b.
    spray(n, x, y, z, { speed = 4, up = 3, life = .7, size = .035, spread = .15, fall = 9.8, smoke = 0, hue = hot } = plain, aim = around) {
      f[4] = x; f[5] = y; f[6] = z; f[7] = spread; f[8] = aim.vx; f[9] = aim.vz; f[10] = speed; f[11] = up; f[12] = life; f[13] = size; f[14] = fall; f[15] = smoke; f[16] = hue.r; f[17] = hue.g; f[18] = hue.b
      f[19] = aim.arc; f[20] = aim.ax; f[21] = aim.ay; f[22] = aim.az; f[23] = aim.stray; f[24] = aim.bx; f[25] = aim.by; f[26] = aim.bz; f[27] = aim.vy; e.embers(base, Math.round(n), 0)
    },
    step(dt) { if (u[0]) e.embers(base, 0, dt); return u[0] }
  }
}
// How bright a sudden light may be. Comfort mode turns it down for every star,
// blast and shower of sparks, here and in vfx.js.
export const glare = { value: 1 }
const paint = { transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor }
const card = () => { const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0; return g }
// Motes drawn as cards: a spark is drawn out along the way it flies, as a shutter
// would see it; smoke is a torn puff; a chip is a dark angular scrap.
export function createMotes(data) {
  const g = card(), stream = new T.InstancedInterleavedBuffer(data, MOTE).setUsage(T.DynamicDrawUsage); for (const [name, at] of [['spot', 0], ['tone', 4], ['going', 8]]) g.setAttribute(name, new T.InterleavedBufferAttribute(stream, 4, at))
  const m = new T.Mesh(g, new T.ShaderMaterial({ ...paint, uniforms: { px: { value: 800 }, glare, ...hall, ...flares },
    vertexShader: `attribute vec4 spot,tone,going; uniform float px; varying vec2 p; varying vec4 c; varying float kind,seed,blunt; flat varying vec3 lit; ${reach}${flareReach} void main(){ p=position.xy; blunt=0.; c=tone; lit=vec3(.3); kind=floor(going.w); seed=fract(going.w); if(kind==1.){ gl_Position=vec4(2.,2.,2.,1.); return; }
      if(kind>1.5&&hallOn>.5){ Air a=airAt(spot.xyz); lit=a.mean+max(a.y,vec3(0.))*.6; for(int i=0;i<${FIRES};i++) lit+=fireHue[i]*min(fireFade(length(fireAt[i].xyz-spot.xyz),fireAt[i].w),.5)*a.seen[i]*.35; for(int i=0;i<${FLARES};i++){ if(i>=flareCount) break; vec3 to=flareAt[i].xyz-spot.xyz; lit+=flareHue[i]*flareFade(dot(to,to),flareAt[i].w)*.3; } }
      vec4 q=modelViewMatrix*vec4(spot.xyz,1.); float grain=-q.z/px;
      if(kind<.5){ vec2 v=(modelViewMatrix*vec4(going.xyz,0.)).xy; float s=length(v); vec2 way=s>.02?v/s:vec2(0.,1.); float w=max(spot.w*.60,grain*1.25),span=w+min(1.1,s*.034); blunt=smoothstep(3.5,1.2,span/w); q.xy+=way*(p.x*span-span+w)+vec2(-way.y,way.x)*p.y*w; c.rgb*=min(1.,spot.w*.60/w+.2); }
      else { float a=dot(spot.xyz,vec3(9.,11.,7.))+seed*6.2832,cs=cos(a),sn=sin(a); // A chip that flies past the lens would black out half the picture, so it shrinks away there.
        q.xy+=mat2(cs,sn,-sn,cs)*p*spot.w*.5*smoothstep(1.2,3.2,-q.z); }
      gl_Position=projectionMatrix*q; }`,
    fragmentShader: brush + `varying vec2 p; varying vec4 c; varying float kind,seed,blunt; flat varying vec3 lit; uniform float glare; void main(){
      if(kind<.5){ float t=p.x*.5+.5,w=mix(.12,1.,t*t),v=max(0.,1.-abs(p.y)/w); v*=v*t*smoothstep(1.,.86,t); float dot_=max(0.,1.-length(p)); v=mix(v,dot_*dot_,blunt); gl_FragColor=vec4((c.rgb*2.1+vec3(1.,.70,.36)*v*v*v*max(c.r,c.b)*1.5)*v*mix(.4,1.,glare),0.); }
      else { float a=atan(p.y,p.x),r=length(p),edge=1.; for(int i=0;i<5;i++){ float b=float(i)*1.2566+seed*9.+h2(vec2(seed*50.,float(i)))*.9; edge=min(edge,.42+.40*h2(vec2(float(i),seed*70.))-dot(p,vec2(cos(b),sin(b)))); } if(edge<0.||r>1.) discard; vec3 face=vec3(.24,.21,.185)*(lit/(1.+.6*max(lit.r,max(lit.g,lit.b))))*(p.y+p.x*.6>.1?1.5:.45); gl_FragColor=vec4(face*(1.+c.r)+c.rgb*1.1*smoothstep(.12,.0,edge)*step(.45,fract(seed*7.)),1.); } }` }))
  m.frustumCulled = false; m.renderOrder = 4; m.raycast = () => {}
  return { mesh: m, stream, card: g, show(n, px) { m.material.uniforms.px.value = px; g.instanceCount = Math.max(1, n); m.visible = n > 0; if (n) { stream.clearUpdateRanges(); stream.addUpdateRange(0, n * MOTE); stream.needsUpdate = true } }, dispose() { g.dispose(); m.material.dispose() } }
}
// A pool of cards with plain numbers a slot; the oldest makes way for a new one.
// An empty pool is hidden but keeps one card, so warming up can draw it.
function pool(count, names, material, g = card()) {
  const list = names.map(n => { const a = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(T.DynamicDrawUsage); g.setAttribute(n, a); return a }), m = new T.Mesh(g, material); m.frustumCulled = false; m.raycast = () => {}
  return { mesh: m, list, show(n) { g.instanceCount = Math.max(1, n); m.visible = n > 0; if (n) for (const a of list) a.needsUpdate = true }, dispose() { g.dispose(); material.dispose() } }
}
// Smoke out of the same packet, for the lens to draw after everything solid.
export function createSmoke(motes, tick) {
  const g = card(); for (const [name, at] of [['spot', 0], ['tone', 4], ['going', 8]]) g.setAttribute(name, new T.InterleavedBufferAttribute(motes.stream, 4, at))
  const m = new T.Mesh(g, smokeMaterial(tick)), scene = new T.Scene(); m.frustumCulled = false; m.raycast = () => {}; scene.matrixWorldAutoUpdate = false; scene.add(m); g.instanceCount = 1; m.visible = false
  return { scene, show(n) { g.instanceCount = Math.max(1, n); m.visible = n > 0 }, dispose() { g.dispose(); m.material.dispose() } }
}
// ---- What each thing looks like in flight. Named once, so an event makes nothing new.
const rgb = (r, g, b) => ({ r, g, b }), soot = rgb(.085, .072, .068), dust = rgb(.46, .40, .34), powder = rgb(.60, .56, .50), scuffed = rgb(.120, .076, .066), white = rgb(1, .70, .40), gold = rgb(1, .40, .085), steel = rgb(.62, .72, 1), ghost = rgb(.06, .95, .72), sick = rgb(.10, .19, .17), blood = rgb(1, .16, .05)
// smoke above one burns inside: the part over one is how hot it starts.
const looks = {
  spatter: { speed: 8.5, up: 1.6, life: .42, size: .040, spread: .16 }, drops: { speed: 3.6, up: 2.4, life: 1.5, size: .052, spread: .25, fall: 9 }, puff: { speed: .9, up: .8, life: .9, size: .22, fall: -.5, smoke: .5, hue: soot },
  nick: { speed: 7, up: 1, life: .26, size: .030, spread: .06 }, needle: { speed: 17, up: .4, life: .20, size: .034, spread: .05, fall: 3, hue: white },
  gush: { speed: 3, up: 4.4, life: 1.6, size: .055, spread: .55, fall: 6 }, pyre: { speed: .9, up: 1.5, life: 1.7, size: .30, fall: -.8, smoke: 1.5, spread: .5, hue: soot }, drift: { speed: .5, up: 1.5, life: 2.2, size: .038, spread: .8, fall: -.5 },
  fan: { speed: 15, up: .3, life: .62, size: .060, spread: .12, fall: 6 }, melt: { speed: 5.5, up: .9, life: 1.5, size: .088, spread: .2, fall: 9 },
  ring: { speed: 13, up: .1, life: .32, size: .034, spread: .05, fall: 2, hue: white }, glitter: { speed: 4.5, up: 3, life: .75, size: .032, spread: .1, hue: white }, shower: { speed: 5, up: 5.2, life: 1.5, size: .034, spread: .12, hue: white },
  chips: { speed: 5, up: 4.6, life: 1.5, size: .15, spread: .4, smoke: -1 }, shards: { speed: 6.5, up: 2.6, life: 1.2, size: .19, spread: .4, smoke: -1, hue: gold }, crumbs: { speed: 3, up: 2.4, life: 1, size: .08, spread: .3, smoke: -1 }, blocks: { speed: 5.5, up: 5.5, life: 1.9, size: .34, spread: .7, smoke: -1 }, planks: { speed: 7, up: 3.6, life: 1.7, size: .30, spread: .5, smoke: -1 },
  roll: { speed: 5.6, up: .15, life: 1.5, size: .30, spread: .5, fall: -.05, smoke: .42, hue: dust }, haze: { speed: 1.6, up: .7, life: 1.4, size: .28, spread: .4, fall: -.2, smoke: .32, hue: dust }, plume: { speed: 2.4, up: 2.6, life: 2.4, size: .48, spread: .8, fall: -.15, smoke: .5, hue: powder }, jet: { speed: 7.5, up: .4, life: 1.0, size: .24, spread: .25, fall: -.2, smoke: .45, hue: dust },
  scuff: { speed: 2.6, up: .5, life: .85, size: .24, spread: .22, fall: -.1, smoke: .30, hue: dust }, grit: { speed: 2.4, up: 2.6, life: .7, size: .055, spread: .2, smoke: -1 }, spark: { speed: 3.4, up: 2.4, life: .5, size: .034, spread: .12, fall: 9 },
  fountain: { speed: 3.2, up: 9, life: 1.2, size: .060, spread: .5, fall: 11 }, blaze: { speed: 11, up: 5, life: .8, size: .065, spread: .4, fall: 8 }, thick: { speed: 3.4, up: 2.2, life: 2.1, size: .44, spread: .7, fall: -.9, smoke: 1.4, hue: soot }, fireball: { speed: 4.4, up: 2.4, life: .85, size: .36, spread: .5, fall: -1.6, smoke: 2.0, hue: soot }, wave: { speed: 13, up: .5, life: .8, size: .40, spread: .3, fall: -.6, smoke: 1.9, hue: soot },
  torn: { speed: 1.4, up: 1.1, life: .7, size: .045, spread: .55, fall: 1.5 }, inward: { speed: .3, up: .4, life: .5, size: .045, spread: .2, fall: 0 }, wisp: { speed: .3, up: 2.4, life: 1.2, size: .036, spread: .7, fall: -1, hue: gold }
}
// Marks: light that hangs for an instant where something happened.
const MARKS = 40, sliver = 0, star = 1, plates = 2, front = 3, wisp = 4
// The last three are for footprints, so a run never wipes out the mark of a slam.
const SLOTS = 15, STEPS = 3, CORNERS = webQuads * 4, RINGS = 20
// How long broken paving stays broken after it has cooled, in seconds.
const KEEP = 42
// Marks that stay on the floor: soot, a blade's groove, burning blood, a skid.
const SCARS = 64, scorch = 0, groove = 1, splash = 2, skid = 3
export function createCinders(ember, code) {
  const root = new T.Group(), hot = new T.Color(ember), embers = createEmbers(code, maps.necropolis.stones, hot), { spray } = embers, motes = createMotes(embers.gpu), crack = createFractures(code); root.name = 'cinders'; root.add(motes.mesh)
  const smokeClock = { value: 0 }, smoke = createSmoke(motes, smokeClock)
  const now = { value: 0 }, me = { x: 0, y: 0, z: 0 }, last = { x: 0, z: 0 }; let wake = 0, seed = 1
  // A fan leaves along (ax, ay, az) and opens towards n x a; stray thickens it.
  const aim = { ...around }, fan = (ax, ay, az, nx, ny, nz, arc, stray, vx = 0, vy = 0, vz = 0) => { aim.ax = ax; aim.ay = ay; aim.az = az; aim.bx = ny * az - nz * ay; aim.by = nz * ax - nx * az; aim.bz = nx * ay - ny * ax; aim.arc = arc; aim.stray = stray; aim.vx = vx; aim.vy = vy; aim.vz = vz; return aim }

  const marks = pool(MARKS, ['spot', 'along', 'wide', 'tone'], new T.ShaderMaterial({ ...paint, uniforms: { glare },
    vertexShader: `attribute vec4 spot,along,wide,tone; varying vec2 p; varying vec4 c; varying float kind,k,low,away; void main(){ p=position.xy; c=tone; kind=along.w; k=wide.w; low=9.; vec4 q;
      if(dot(along.xyz,along.xyz)<.0001){ float a=tone.w*6.2832,cs=cos(a),sn=sin(a); q=modelViewMatrix*vec4(spot.xyz,1.); q.xy+=mat2(cs,sn,-sn,cs)*p*spot.w; low=spot.y+dot(vec3(viewMatrix[1]),q.xyz-(modelViewMatrix*vec4(spot.xyz,1.)).xyz); q.z+=.35; } else q=modelViewMatrix*vec4(spot.xyz+(along.xyz*p.x+wide.xyz*p.y)*spot.w,1.); away=-q.z; gl_Position=projectionMatrix*q; }`,
    fragmentShader: brush + `varying vec2 p; varying vec4 c; varying float kind,k,low,away; uniform float glare; void main(){ vec3 v=vec3(0.); float a=0.,r=length(p),s=c.w*37.;
      if(kind<.5){ float w=max(.0005,1.-p.x*p.x)*(.050+.15*k),n=tear(vec2(p.x*7.+s,p.y*3.)),body=smoothstep(w,w*.2,abs(p.y)+n*.12*k),gone=smoothstep(k*1.25-.25,k*1.25,n+.12*(1.-abs(p.x))); body*=gone; float core=smoothstep(w*.45,0.,abs(p.y))*(1.-k); v=c.rgb*body*2.6*(1.-k)+vec3(1.,.84,.62)*core*3.4*(1.-k)*(1.-k); a=body*k*(1.-k)*.7; }
      else if(kind<1.5){ float grow=1.-k*k,cross_=.010/(abs(p.x*p.y)*10.+.010),thin=pow(max(0.,cos(atan(p.y,p.x)*7.+s)),30.)*.8; float m=max(0.,1.-r/max(.05,grow)); v=(c.rgb*(cross_+thin)*2.2+vec3(1.,.95,.86)*smoothstep(.22,.0,r)*3.)*m*(1.-k); }
      // Struck glass: cells with lit edges that fly apart and wink out one by one.
      else if(kind<2.5){ float grow=.30+.70*(1.-(1.-k)*(1.-k)); vec2 q=p/grow*3.1+s,cell=floor(q),f=fract(q),near=vec2(0.),id=vec2(0.); float d=9.; for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec2 g=vec2(x,y),o=g+.15+.7*vec2(h2(cell+g),h2(cell+g+31.))-f; float m=dot(o,o); if(m<d){ d=m; near=o; id=cell+g; } }
        float e=9.; for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec2 g=vec2(x,y),o=g+.15+.7*vec2(h2(cell+g),h2(cell+g+31.))-f; if(dot(o-near,o-near)>.001) e=min(e,dot(.5*(near+o),normalize(o-near))); } float luck=h2(id+7.),far=length((id-s+.5)/3.1),gap=.02+k*.34; float shard=smoothstep(gap,gap+.03,e)*step(k*1.05,.25+luck*.8)*step(far,.92)*step(k*.55,far+.12); v=c.rgb*shard*(.16+3.0*smoothstep(gap+.10,gap,e)+1.2*step(.80,luck)*(1.-k))*(1.-k*.8); a=shard*.10; }
      // Air pushed out of the way: a hard thin lip, and streaks dragged along behind it.
      else if(kind<3.5){ float R=.10+.86*(1.-pow(1.-k,3.2)),q=atan(p.y,p.x),wide=.016+.03*(1.-k),off=r-R-(tear(vec2(cos(q)*3.+s,sin(q)*3.))-.5)*.05,lip=smoothstep(wide,0.,abs(off)),ray=n2(vec2(q*19.+s,r*2.))*n2(vec2(q*47.-s,r*3.+s)),tail=smoothstep(-.42*(1.-k)-.04,0.,off)*step(off,0.)*smoothstep(.22,.62,ray); float gap=smoothstep(.22,.5,n2(vec2(q*2.5+s,3.))+.25*(1.-k)); v=c.rgb*(lip*1.5*gap+tail*.42)*(1.-k)*(.55+.45*smoothstep(.0,.25,k))*(1.-k); a=0.; }
      else { float x=p.x*.5+.5,n=tear(vec2(x*4.-s-k*2.,p.y*2.6+s)),w=.85*sin(3.14*pow(x,.6))*(.35+.9*n),b=smoothstep(w,w*.25,abs(p.y))*smoothstep(k*1.2-.2,k*1.2,n+.10); v=mix(c.rgb,vec3(1.,.55,.18),b*b*(1.-k))*b*(1.-k)*1.7*x; a=b*k*(1.-k)*.6; }
      // Fade into the floor rather than being sliced off by it.
      float rest=smoothstep(.02,.45,low)*smoothstep(.9,2.6,away); gl_FragColor=vec4(v*rest*glare,a*rest); }` })); marks.mesh.renderOrder = 5; root.add(marks.mesh)
  const [mSpot, mLong, mWide, mTone] = marks.list.map(a => a.array), mAge = new Float32Array(MARKS).fill(9), mLife = new Float32Array(MARKS).fill(1), mGrow = new Float32Array(MARKS); let mNext = 0, starred = -9
  function mark(kind, x, y, z, size, life, hue, ux = 0, uy = 0, uz = 0, vx = 0, vy = 0, vz = 0, grow = 0) {
    // Two parries in a breath must not blink twice.
    if (kind === star && glare.value < 1) { if (now.value - starred < .8 && now.value >= starred) return; starred = now.value }
    const i = mNext, o = i * 4; mNext = (mNext + 1) % MARKS; seed = (seed + 1) % 4999; mAge[i] = 0; mLife[i] = life; mGrow[i] = grow
    mSpot[o] = x; mSpot[o + 1] = y; mSpot[o + 2] = z; mSpot[o + 3] = size; mLong[o] = ux; mLong[o + 1] = uy; mLong[o + 2] = uz; mLong[o + 3] = kind; mWide[o] = vx; mWide[o + 1] = vy; mWide[o + 2] = vz; mWide[o + 3] = 0; mTone[o] = hue.r; mTone[o + 1] = hue.g; mTone[o + 2] = hue.b; mTone[o + 3] = (seed * .618) % 1
  }

  // Rings lie on the paving. A warning fills; a shock runs outward; the ground to
  // be held is marked in pale gold. Each darkens the stone it lies on, so it reads
  // on lit slabs as well as black ones.
  const lay = { uniforms: { clock: now }, ...paint }, flat = card(); flat.rotateX(-Math.PI / 2)
  const rings = pool(RINGS, ['spot', 'look'], new T.ShaderMaterial({ ...lay, vertexShader: 'attribute vec4 spot,look; varying vec2 p; varying vec4 c; varying float k,r0; void main(){ p=position.xz*1.12; c=look; k=spot.w; r0=spot.z; gl_Position=projectionMatrix*modelViewMatrix*vec4(spot.x+p.x*spot.z,.036+look.w*.003,spot.y+p.y*spot.z,1.); }',
    fragmentShader: brush + `varying vec2 p; varying vec4 c; varying float k,r0; uniform float clock; void main(){ float r=length(p),a=atan(p.y,p.x),turn=a/6.2831853+.5,m=1./r0,v=0.,dark=0.,n=tear(p*r0*1.6+vec2(clock*.7,-clock*.4)); if(r>1.12) discard; vec3 tint=c.g>.5?vec3(1.,.035,.012):vec3(1.,.36,.06),glow; float wear=smoothstep(.16,.42,tear(p*r0*4.3+3.));
      if(c.r>1.5){ tint=vec3(1.,.52,.17); float edge=smoothstep(.045*m,.0,abs(r-1.)),inner=smoothstep(.022*m,.0,abs(r-1.+.34*m)),ticks=floor(r0*4.),f=abs(fract(turn*ticks+clock*.02)-.5),rune=step(1.-.27*m,r)*step(r,1.-.07*m)*step(.30,f)*step(.35,h2(vec2(floor(turn*ticks+clock*.02),3.)));
        float done=step(turn,k); v=edge*(.55+1.5*done)+inner*.4+rune*(.18+1.0*done)+smoothstep(1.,.55,r)*0.+smoothstep(.75,1.,r)*step(r,1.)*(.05+.10*n); dark=.35*smoothstep(1.05,.94,r)*smoothstep(1.-.6*m,1.-.1*m,r); }
      else if(c.r>.5){ float w=(r-k)*r0,front=smoothstep(.16,.0,abs(w)),wake=smoothstep(-1.5,0.,w)*step(w,0.)*smoothstep(.30,.75,n+.35*smoothstep(-1.2,0.,w)); float fade=smoothstep(1.,.72,k); v=(front*2.8+wake*.95)*fade; dark=(front*.8+wake*.5)*fade; }
      else { float near=k*k,edge=smoothstep(.055*m,.0,abs(r-1.)),run=smoothstep(.10*m,.0,abs(r-k))*.9,f=abs(fract(turn*floor(8.+r0*4.))-.5),teeth=step(r,.985)*step(1.-.42*m*(1.-2.*f),r),fill=step(r,k)*(.10+.42*n*smoothstep(k-.8*m-.2,k,r)+.12*near);
        v=edge*(.9+1.0*near)*(.45+.55*wear)+teeth*(.24+.55*near)*wear+run*(.45+.7*near)*(.3+.7*wear)+fill*.8; dark=smoothstep(1.03,.98,r)*(.42+.2*near); }
      glow=tint*v*1.5+vec3(1.,.62,.36)*max(0.,v-1.5)*.5; gl_FragColor=vec4(glow,clamp(dark,0.,.8)); }` }), flat); rings.mesh.renderOrder = 2; root.add(rings.mesh)
  const ringAt = rings.list[0].array, ringLook = rings.list[1].array
  // Low walls of flame stand on a running shock and on the edge of held ground.
  const hoop = new T.CylinderGeometry(1, 1, 1, 72, 1, true).translate(0, .5, 0), tube = new T.InstancedBufferGeometry(); tube.index = hoop.index; tube.setAttribute('position', hoop.attributes.position); tube.setAttribute('uv', hoop.attributes.uv); tube.instanceCount = 0
  const walls = pool(RINGS, ['spot', 'look'], new T.ShaderMaterial({ ...lay, vertexShader: 'attribute vec4 spot,look; varying vec2 p; varying vec4 c,s; varying float away; void main(){ p=uv; c=look; s=spot; float r=spot.z*(look.r>1.5?1.:spot.w); vec4 q=modelViewMatrix*vec4(spot.x+position.x*r,.02+position.y*look.b,spot.y+position.z*r,1.); away=-q.z; gl_Position=projectionMatrix*q; }',
    fragmentShader: brush + 'varying vec2 p; varying vec4 c,s; varying float away; uniform float clock; void main(){ float R=s.z*(c.r>1.5?1.:s.w),x=p.x*floor(max(3.,R*6.)),n=n2(vec2(x*2.2,p.y*1.6-clock*3.2))*.6+n2(vec2(x*5.1,p.y*3.4-clock*5.))*.4; float v; vec3 tint; if(c.r>1.5){ tint=vec3(1.,.48,.15); v=pow(max(0.,1.-p.y),2.6)*(.16+.30*n); } else { tint=c.g>.5?vec3(1.,.07,.03):vec3(1.,.42,.10); v=smoothstep(p.y,p.y+.30,n*1.05*(1.-p.y*.25))*max(0.,1.6-p.y)*smoothstep(1.,.72,s.w); } v*=smoothstep(1.2,4.5,away); gl_FragColor=vec4(tint*v*1.5+vec3(1.,.7,.4)*max(0.,v-1.1)*.8,v*.12); }' }), tube); walls.mesh.renderOrder = 3; root.add(walls.mesh)
  const wallAt = walls.list[0].array, wallLook = walls.list[1].array

  // Broken paving. Eight webs share one mesh; each cools on its own clock.
  const web = new T.BufferGeometry(), spots = new T.BufferAttribute(new Float32Array(SLOTS * CORNERS * 4), 4).setUsage(T.DynamicDrawUsage), join = new Uint16Array(SLOTS * webQuads * 6), slots = Array.from({ length: SLOTS }, () => new T.Vector4(-99, 1, 0, 0))
  for (let q = 0; q < SLOTS * webQuads; q++) for (let j = 0; j < 6; j++) join[q * 6 + j] = q * 4 + [0, 1, 2, 1, 3, 2][j]
  web.setAttribute('corner', spots); web.setIndex(new T.BufferAttribute(join, 1))
  const cracks = new T.Mesh(web, new T.ShaderMaterial({ ...lay, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { clock: now, glare, slots: { value: slots }, hot: { value: hot } },
    vertexShader: `attribute vec4 corner; uniform vec4 slots[${SLOTS}]; uniform float clock; varying vec2 v,g; varying vec4 s; void main(){ s=slots[gl_VertexID/${CORNERS}]; s.x=clock-s.x; v=corner.zw; g=corner.xy; gl_Position=s.x>s.y+${KEEP}.?vec4(2.,2.,2.,1.):projectionMatrix*modelViewMatrix*vec4(corner.x,.022,corner.y,1.); }`,
    fragmentShader: brush + `varying vec2 v,g; varying vec4 s; uniform vec3 hot; uniform float clock,glare; void main(){ float age=s.x,x=abs(v.x),d=v.y,n=tear(g*5.+s.z),fine=n2(g*31.); float open_=smoothstep(0.,.10,age-d*.13); if(open_<=0.) discard;
      float rag=.34+.16*(n-.5)-.10*(fine-.5),core=smoothstep(rag+.05,rag-.05,x); float cool=min(age/s.y,1.),left=smoothstep(${KEEP}.,${KEEP - 12}.,age-s.y);
      // Cools from the tips and the lips inward; the root of the web stays hot longest.
      float heat=clamp(1.30-cool*(1.25+1.35*d)-x*(.55+1.6*cool)+(n-.5)*.65,0.,1.)*open_,flash=exp(-age*5.)*glare;
      vec3 melt=mix(vec3(.10,.008,.002),hot*1.5,smoothstep(.05,.45,heat)); melt=mix(melt,vec3(1.,.44,.11)*2.1,smoothstep(.70,1.10,heat)); melt+=vec3(1.,.62,.30)*flash*2.2; float crust=smoothstep(.30,.66,n2(g*13.+s.z)+.45*(1.-heat)*x/rag+.35*cool-.12); melt*=1.-.80*crust*(1.-flash);
      float out_=1.,lip=smoothstep(rag+.34,rag,x)*(1.-core),halo=pow(max(0.,1.-x),2.6)*heat*heat;
      vec3 c=melt*core*smoothstep(.02,.16,heat)+hot*halo*(.42+1.2*flash)+hot*lip*smoothstep(.5,1.,heat)*.35; float cover=max(core*mix(.92,.80,cool),lip*.55*(1.-heat*.5))*left; gl_FragColor=vec4(c*(1.-smoothstep(.90,1.,cool)),cover); }` })); cracks.frustumCulled = false; cracks.renderOrder = 1; cracks.visible = false; cracks.raycast = () => {}; root.add(cracks)
  // The slabs the web heaves up: real stone, lit by the scene.
  const block = new T.CylinderGeometry(.50, .58, .26, 5).toNonIndexed(), bp = block.attributes.position; for (let i = 0; i < bp.count; i++) { const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i), h = Math.sin(x * 12.9 + z * 78.2) * 43758.5; bp.setXYZ(i, x * (1 + .3 * (h - Math.floor(h) - .5)), y + (y > 0 ? .08 * Math.sin(x * 9 + z * 5) : 0), z * .78) } block.computeVertexNormals()
  const slabs = new T.InstancedMesh(block, new T.MeshStandardMaterial({ color: 0x4a443f, roughness: .92 }), SLOTS * slabCount); slabs.frustumCulled = false; slabs.castShadow = slabs.receiveShadow = true; slabs.count = 0; slabs.raycast = () => {}; root.add(slabs)
  const lift = new Float32Array(SLOTS * slabCount * 6), spot = new T.Object3D(); spot.rotation.order = 'YXZ'; let slot = 0, step = 0, heaving = false, laid = 0; slabs.visible = cracks.visible = false
  function fracture(x, z, span, life = 4.5, foot = false) {
    const i = foot ? SLOTS - 1 - step : slot; if (foot) step = (step + 1) % STEPS; else slot = (slot + 1) % (SLOTS - STEPS); seed = (seed + 1) % 4999; const made = crack(span, seed), from = i * CORNERS * 4, a = spots.array
    a.set(made.web, from); for (let j = 0; j < CORNERS; j++) { a[from + j * 4] += x; a[from + j * 4 + 1] += z } spots.addUpdateRange(from, CORNERS * 4); spots.needsUpdate = true
    slots[i].set(now.value, life, seed % 97, span); lift.set(made.slabs, i * slabCount * 6); for (let j = 0; j < slabCount; j++) { lift[(i * slabCount + j) * 6] += x; lift[(i * slabCount + j) * 6 + 1] += z } heaving = true; laid = now.value
    if (!foot) for (const [far, power] of [[0, 3 * span], [.45, 1.6 * span]]) { const w = Math.random() * 6.28; ignite(x + Math.cos(w) * far * span, .25, z + Math.sin(w) * far * span, { hue: hot, power, range: 1.5 + span, life: life * .8 }) }
  }
  function heave() {
    // Settled stone needs no work: only a web still rising or on its way down does.
    if (!heaving || now.value - laid > 1.2 && !slots.some(({ x, y }) => { const age = now.value - x - y; return age > KEEP - 6 && age < KEEP + .5 })) return
    let n = 0; for (let i = 0; i < SLOTS; i++) { const age = now.value - slots[i].x, life = slots[i].y + KEEP; if (age > life || age < 0) continue
      for (let j = 0; j < slabCount; j++) { const o = (i * slabCount + j) * 6, t = age - lift[o + 5], up = t <= 0 ? 0 : Math.min(1, t / .07), rest = 1 - .45 * Math.min(1, Math.max(0, t - .3) * 2), kick = up * rest * (1 + .9 * Math.exp(-t * 9) * Math.sin(Math.min(t * 16, 3.14))), sink = Math.max(0, age - life + 6) / 6, size = lift[o + 4], k = kick * (1 - sink * sink); if (k <= .01) continue
        spot.position.set(lift[o], -.16 * size + size * .30 * lift[o + 3] * k - .1 * size * (1 - k), lift[o + 1]); spot.rotation.set(-lift[o + 3] * k, lift[o + 2], 0); spot.scale.setScalar(size * 1.5); spot.updateMatrix(); slabs.setMatrixAt(n++, spot.matrix) } }
    if (!n) heaving = slots.some(s => now.value - s.x < s.y + KEEP); slabs.count = n; slabs.visible = n > 0; if (n) slabs.instanceMatrix.needsUpdate = true; cracks.visible = heaving
  }
  // ---- Scars. Flat on the paving, drawn in one go, hot at first and then only dark.
  const scars = pool(SCARS, ['spot', 'look', 'tint'], new T.ShaderMaterial({ ...lay, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, uniforms: { clock: now, glare }, vertexShader: 'attribute vec4 spot,look,tint; varying vec2 p,g; varying vec4 l; varying vec3 c; uniform float clock; void main(){ float age=clock-look.y; p=position.xz; l=vec4(look.x,age,look.z,look.w); c=tint.rgb; float cs=cos(spot.w),sn=sin(spot.w); vec2 q=p*vec2(tint.w,1.)*spot.z; q=vec2(cs*q.x+sn*q.y,-sn*q.x+cs*q.y); g=spot.xy+q; gl_Position=age>look.z||age<0.||spot.z<=0.?vec4(2.,2.,2.,1.):projectionMatrix*modelViewMatrix*vec4(g.x,.012,g.y,1.); }',
    fragmentShader: brush + `varying vec2 p,g; varying vec4 l; varying vec3 c; uniform float glare; void main(){ float age=l.y,seed=l.w*61.,r=length(p),a=atan(p.y,p.x),n=tear(g*2.1+seed),fine=n2(g*24.),left=smoothstep(l.z,l.z*.72,age),dark=0.,heat=0.,s=0.; vec3 stain=vec3(0.);
      // Soot, thrown out in tongues and flecked with cinders that go on winking.
      if(l.x<.5){ float ray=n2(vec2(a*5.+seed,seed))*.5+n2(vec2(a*13.-seed,2.))*.3,edge=.42+.55*ray; s=smoothstep(edge,edge*.25,r+(n-.5)*.30); dark=s*(.55+.40*n)*.92; float fleck=step(.86,n2(g*19.+seed))*step(.4,fine); heat=s*(exp(-age*1.6)*smoothstep(.75,.15,r+n*.35)*.9+fleck*exp(-age*.28)*(.5+.5*sin(age*5.+n*40.))*.9); }
      // A groove: bright metal-hot down the middle, with burrs on both lips.
      else if(l.x<1.5){ float w=(.13+.20*(1.-p.x*p.x))*(.75+.5*n),off=abs(p.y+(n2(vec2(p.x*4.,seed))-.5)*.22),end=smoothstep(1.,.80,abs(p.x)); s=smoothstep(w,w*.55,off)*end; float burr=smoothstep(w*2.4,w,off)*(1.-s)*end*step(.42,n2(vec2(p.x*22.+seed,p.y*5.))); dark=max(s*.94,burr*.5); heat=s*exp(-age*(.55+.9*abs(p.x)))*(1.2-.5*fine)+burr*exp(-age*3.)*.5; }
      // Burning blood, thrown one way: a torn body of it, long tongues, then drops
      // that landed on their own. It cools to a dark stain the paving shows through.
      else if(l.x<2.5){ vec2 q=p+vec2(tear(g*2.4+seed)-.5,tear(g*2.4+seed+31.)-.5)*.62+vec2(n2(g*13.+seed)-.5,n2(g*13.+seed+7.)-.5)*.10; float f=0.;
        for(int k=0;k<2;k++){ vec2 grid=k==0?vec2(1.7,5.):vec2(3.2,9.),e=q*grid+seed*(1.+float(k)),cell=floor(e); for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec2 h=cell+vec2(x,y),o=h+.15+.7*vec2(h2(h),h2(h+17.)),at=(o-seed*(1.+float(k)))/grid; float far=length(vec2(at.x*.95+.12,at.y*(1.9-.7*at.x))),R=(k==0?.62:.40)*h2(h+5.)*smoothstep(k==0?.78:1.02,k==0?.05:.35,far); R*=k==0?1.:step(.45,h2(h+9.)); vec2 d=(e-o)*vec2(mix(.45,1.,h2(h+3.)),1.); f+=R*R/(dot(d,d)+.006); } }
        f*=smoothstep(1.,.86,max(abs(p.x),abs(p.y))); s=smoothstep(.80,1.02,f); float deep=smoothstep(1.,3.6,f),rim_=smoothstep(.80,1.,f)*smoothstep(1.7,1.05,f); dark=s*(.54+.14*deep+.10*rim_)*(.82+.25*n); heat=s*exp(-age*mix(1.9,.55,deep*n*1.4))*(.18+1.1*deep*n)*(.5+.9*fine);
        // Wet: broken lights lie on the deep of it, and dull as it dries.
        stain=vec3(.030,.0060,.0035)*(.6+.8*n)+vec3(.085,.060,.050)*deep*smoothstep(.70,.86,n2(g*7.+seed*3.)+.12*(fine-.5))*mix(.25,1.,exp(-age*.09)); }
      // Two iron heels dragged through the grit.
      else { float off=min(abs(p.y-.45),abs(p.y+.45)),grit=n2(vec2(p.x*3.+seed,p.y*46.)); s=smoothstep(.30,.12,off+(n-.5)*.12)*smoothstep(1.,.55,abs(p.x))*smoothstep(.25,.6,grit); dark=s*.62; heat=s*exp(-age*2.6)*smoothstep(-.6,1.,p.x)*.75; }
      vec3 glow=mix(c*vec3(.55,.16,.10),c,smoothstep(.05,.45,heat)); glow=mix(glow,mix(c,vec3(1.,.80,.46),.55)*1.9,smoothstep(.55,1.1,heat)); float cover=clamp(dark*left,0.,.95); if(cover<.004) discard; gl_FragColor=vec4(glow*heat*mix(.6,1.,glare)*left*2.+stain*cover,cover); }` }), card().rotateX(-Math.PI / 2)); scars.mesh.renderOrder = 0; scars.mesh.visible = false; root.add(scars.mesh)
  const [sSpot, sLook, sTint] = scars.list.map(a => a.array); let sNext = 0, scarred = -1
  // long: how much longer than wide. A new mark near an old one of its kind takes
  // its place, so one spot fought over all night does not turn to solid black.
  function scar(kind, x, z, size, { yaw = Math.random() * 6.28, long = 1, life = 55, hue = hot } = {}) {
    let i = -1; for (let j = 0; j < SCARS; j++) if (sLook[j * 4] === kind && now.value - sLook[j * 4 + 1] < sLook[j * 4 + 2] && sSpot[j * 4 + 2] && Math.hypot(sSpot[j * 4] - x, sSpot[j * 4 + 1] - z) < .30 * size) { i = j; size = Math.max(size, Math.min(sSpot[j * 4 + 2] * 1.06, size * 1.4)); break }
    if (i < 0) { i = sNext; sNext = (sNext + 1) % SCARS } const o = i * 4; seed = (seed + 1) % 4999
    sSpot[o] = x; sSpot[o + 1] = z; sSpot[o + 2] = size; sSpot[o + 3] = yaw; sLook[o] = kind; sLook[o + 1] = now.value; sLook[o + 2] = life; sLook[o + 3] = (seed * .618) % 1; sTint[o] = hue.r; sTint[o + 1] = hue.g; sTint[o + 2] = hue.b; sTint[o + 3] = long
    scarred = Math.max(scarred, now.value + life); scars.show(SCARS)
  }

  const tall = kind => kind === 'prior' ? 2 : kind === 'bearer' ? 1.5 : kind === 'vastling' ? .8 : 1.15, bulk = kind => kind === 'prior' ? 3 : kind === 'bearer' ? 2.1 : 1, coal = kind => kind === 'vastling' ? ghost : hot
  // Light and heat by kind of body: the dead burn, the pack bleeds a cold glow.
  const tinted = new Map(); const dye = (look, hue) => { if (hue === hot) return look; let own = tinted.get(look); if (!own) tinted.set(look, own = { ...look, hue: look.smoke > 0 ? sick : hue }); return own }
  // Straight out from the player: most blows travel that way.
  let ox = 0, oz = 1; const away = (x, z) => { const dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz); if (d > .05) { ox = dx / d; oz = dz / d } }
  function sever(x, y, z, plane, hue) {
    let nx = 0, ny = 1, nz = 0; if (plane) { const d = Math.hypot(plane[0], plane[1], plane[2]) || 1; nx = plane[0] / d; ny = plane[1] / d; nz = plane[2] / d }
    away(x, z); let k = ox * nx + oz * nz, ax = ox - nx * k, ay = -ny * k, az = oz - nz * k, d = Math.hypot(ax, ay, az); if (d < .1) { ax = -oz; ay = 0; az = ox; k = ax * nx + az * nz; ax -= nx * k; ay -= ny * k; az -= nz * k; d = Math.hypot(ax, ay, az) || 1 } ax /= d; ay /= d; az /= d
    spray(110, x, y, z, dye(looks.fan, hue), fan(ax, ay, az, nx, ny, nz, 1.25, .035)); spray(34, x, y, z, dye(looks.melt, hue), fan(ax, ay, az, nx, ny, nz, 1.6, .16)); spray(6, x, y, z, dye(looks.puff, hue)); bleed(x, z, 1.05, hue, 1); lamp(x - ox * .4, y, z - oz * .4, hue, 20, 5.5, .4)
    // The sliver lies across the fan, in the plane of the blade.
    mark(sliver, x, y, z, 1.6, .24, hue, aim.bx, aim.by, aim.bz, ax, ay, az, .5)
  }
  // A lamp's fire hangs clear of the wall it is fixed to; the last stands on the altar.
  const perch = (x, z) => Math.abs(x) < 1 ? [x, 1.7, z - .62] : [x - Math.sign(x) * .62, brazier + .3, z]
  const along = (e, x, z, put) => { const b = e.harm?.box; if (!b) return put(x, z); const n = Math.ceil(b[2]); for (let i = 0; i <= n; i++) { const d = b[2] * (2 * i / n - 1); put(b[0] + Math.cos(b[4] ?? 0) * d, b[1] - Math.sin(b[4] ?? 0) * d) } }
  const stave = (x, z, big = 1) => { spray(12 * big, x, .5, z, looks.chips); spray(16 * big, x, .5, z, looks.crumbs); spray(9 * big, x, .3, z, looks.roll) }
  // Light thrown by a blow, and the ways air and dust are thrown by one.
  const lamp = (x, y, z, hue, power, range, life, hold = 0) => ignite(x, y, z, { hue, power: power * .5, range, life, hold })
  const allRound = () => fan(1, 0, 0, 0, -1, 0, Math.PI, .05), ahead = (arc, up = .15, stray = .2) => fan(ox, up, oz, 0, 1, 0, arc, stray), back = (arc, up = .15, stray = .3) => fan(-ox, up, -oz, 0, 1, 0, arc, stray)
  // Blood on the floor, thrown on past the body the way the blow went.
  const bleed = (x, z, size, hue, far = .7) => { const a = Math.random() * .8 - .4, c = Math.cos(a), s = Math.sin(a), dx = ox * c - oz * s, dz = ox * s + oz * c; scar(splash, x + dx * far, z + dz * far, size, { yaw: Math.atan2(-dz, dx), long: 1.75, life: 48, hue }) }
  // Which finish is under way, and which way the last great cut ran.
  let ending = 'rend', struckAt = 0
  // Each way of ending a body has its own shape: opened from shoulder to hip,
  // driven into the floor, taken round the neck, or run through.
  const finish = {
    rend(x, y, z, hue) { const rx = -oz, rz = ox; mark(sliver, x, y, z, 2.7, .34, white, rx * .82, .57, rz * .82, -rx * .57, .82, -rz * .57, .5); spray(120, x, y, z, dye(looks.fan, hue), fan(rx * .6 + ox * .5, .62, rz * .6 + oz * .5, ox, 0, oz, .9, .05)); spray(50, x, y, z, dye(looks.melt, hue), fan(-rx * .5 + ox * .6, -.25, -rz * .5 + oz * .6, ox, 0, oz, .9, .12)); bleed(x, z, 1.5, hue, 1.1); scar(groove, x + ox * .5, z + oz * .5, .34, { yaw: Math.atan2(-oz, ox) + .5, long: 4.4 }) },
    crush(x, y, z, hue) { fracture(x, z, 2.9, 6); spray(90, x, .3, z, dye(looks.fountain, hue)); spray(26, x, .2, z, looks.roll, allRound()); spray(18, x, .4, z, looks.chips); spray(10, x, .4, z, looks.blocks); mark(front, x, .14, z, 3.4, .42, dust, 1, 0, 0, 0, 0, 1); scar(scorch, x, z, 1.9); bleed(x, z, 1.7, hue, .1) },
    reap(x, y, z, hue) { const h = y * 1.25; mark(sliver, x, h, z, 2.4, .30, white, -oz, .08, ox, ox, 0, oz, .6); mark(sliver, x, h, z, 1.6, .22, hue, ox, .05, oz, -oz, 0, ox, .8); spray(110, x, h, z, dye(looks.fan, hue), fan(-oz, .06, ox, 0, 1, 0, 1.0, .05)); spray(60, x, h, z, dye(looks.gush, hue)); bleed(x, z, 1.3, hue, .9) },
    skewer(x, y, z, hue) { mark(sliver, x + ox * .9, y, z + oz * .9, 2.8, .30, white, ox, .06, oz, 0, 1, 0, .4); spray(100, x + ox * .3, y, z + oz * .3, dye({ ...looks.fan, speed: 20 }, hue), ahead(.26, .08, .06)); spray(40, x, y, z, dye(looks.melt, hue), ahead(.5, .1, .1)); spray(12, x + ox * .4, y, z + oz * .4, dye(looks.pyre, hue), fan(ox, .1, oz, 0, 1, 0, .3, .2, ox * 5, 0, oz * 5)); mark(front, x + ox * .8, y, z + oz * .8, 1.6, .28, hue, -oz, 0, ox, 0, 1, 0, .5); bleed(x, z, 1.5, hue, 2) }
  }
  // The Prior's three great calls. He comes: the floor lifts round him and the
  // dust goes out in rings. He breaks open: fire out of every seam. He ends: all
  // of it at once, and the paving stays black.
  const calls = {
    1(x, z) { fracture(x, z, 4.6, 6); spray(26, x, .15, z, looks.chips); spray(40, x, .15, z, looks.fountain); spray(60, x, .2, z, { ...looks.wave, smoke: .5, hue: dust, speed: 10, life: 1.4 }, allRound()); spray(12, x, .8, z, looks.plume); spray(40, x, 1.6, z, looks.drift); for (const [size, life] of [[5, .5], [9, .9]]) mark(front, x, .14, z, size, life, hot, 1, 0, 0, 0, 0, 1); scar(scorch, x, z, 2.4, { life: 90 }); lamp(x, 2.6, z, hot, 44, 11, 1.5, .2) },
    2(x, z) { fracture(x, z, 4.6, 6); spray(26, x, .15, z, looks.chips); spray(10, x, .4, z, looks.blocks); spray(90, x, 1.7, z, looks.blaze); spray(16, x, 1.5, z, looks.fireball); spray(26, x, 1.6, z, looks.melt); spray(40, x, .15, z, looks.fountain); spray(24, x, .2, z, looks.roll, allRound()); mark(front, x, 1.6, z, 3.2, .4, hot); mark(front, x, .14, z, 6, .6, hot, 1, 0, 0, 0, 0, 1); scar(scorch, x, z, 2.8, { life: 90 }); lamp(x, 2.0, z, hot, 52, 11, 1.2, .12) },
    3(x, z) { fracture(x, z, 6, 7); spray(30, x, .15, z, looks.chips); spray(16, x, .4, z, looks.blocks); spray(110, x, 1.2, z, furnace, fan(1, 0, 0, 0, -1, 0, Math.PI, .16)); spray(70, x, .15, z, looks.fountain); spray(44, x, .4, z, looks.wave, allRound()); spray(14, x, 2, z, looks.pyre); spray(14, x, .8, z, looks.thick); spray(70, x, 2.4, z, looks.drift); for (const [size, life] of [[5, .4], [8, .7], [12, 1.1]]) mark(front, x, .14, z, size, life, hot, 1, 0, 0, 0, 0, 1); scar(scorch, x, z, 3.6, { life: 90 }); lamp(x, 2.4, z, hot, 60, 12, 1.8, .2) }
  }
  const hear1 = {
    // ---- The building
    chip(e, x, z) { away(x, z); spray(8, x, 1.3, z, looks.crumbs, back(1.2, .3, .4)); spray(8, x, 1.3, z, looks.nick, back(1.2, .3)); spray(4, x, 1.2, z, looks.haze, back(.9, .1)); lamp(x - ox, 1.3, z - oz, gold, 5, 3, .14) },
    crack(e, x, z) { spray(18, x, 1.6, z, looks.chips); spray(16, x, 1.8, z, looks.crumbs); spray(12, x, 1.4, z, looks.haze); spray(6, x, 3.6, z, looks.plume); fracture(x, z, 1.7, 1.2) },
    topple(e, x, z) { spray(20, x, 3.4, z, looks.crumbs); spray(12, x, .4, z, looks.roll); spray(5, x, 3.2, z, looks.haze) },
    // Tons of stone along its whole length: a wall of dust that hangs, blocks that bounce out of it.
    crash(e, x, z) { along(e, x, z, (a, b) => { spray(7, a, .5, b, looks.blocks); spray(8, a, .5, b, looks.chips); spray(9, a, .3, b, looks.roll, allRound()); spray(5, a, .5, b, looks.plume); spray(8, a, .2, b, looks.nick); if (Math.random() < .6) scar(scorch, a, b, 1.1, { life: 40 }) }); fracture(x, z, 3.2, 1.6); mark(front, x, .2, z, 5, .6, dust, 1, 0, 0, 0, 0, 1) },
    shatter(e, x, z) { stave(x, z, 1.6); spray(9, x, .6, z, looks.blocks); spray(10, x, 1, z, looks.plume) },
    breach(e, x, z) { stave(x, z, 2); spray(12, x, .8, z, looks.blocks); spray(14, x, 1.4, z, looks.plume); fracture(x, z, 2, 1.4) },
    loosed(e, x, z) { mark(star, x, 2.6, z, .9, .2, gold); spray(14, x, 2.6, z, looks.nick); lamp(x, 2.5, z, gold, 10, 5, .25) },
    swept(e, x, z) { mark(front, x, 1.3, z, 1.8, .3, gold); spray(24, x, 1.2, z, looks.blaze); spray(8, x, .3, z, looks.haze); lamp(x, 1.4, z, hot, 22, 5, .35) },
    omen(e, x, z) { spray(14, x, .1, z, looks.wisp); spray(6, x, .2, z, looks.haze); lamp(x, .4, z, hot, 7, 4, 1.1, .3) },
    flare(e, x, z) { along(e, x, z, (a, b) => { spray(10, a, .2, b, looks.fountain); spray(3, a, .5, b, looks.fireball) }); spray(26, x, .2, z, looks.fountain); lamp(x, 1.2, z, hot, 34, 8, 2.2, .5) },
    // Bronze has no fire in it: the sound itself lifts the dust off the floor, ring after ring.
    toll(e, x, z) { for (const [size, life] of [[4, .55], [8, .9], [12, 1.3]]) mark(front, x, .12, z, size, life, gold, 1, 0, 0, 0, 0, 1); mark(front, x, 3.2, z, 3.4, .5, gold); spray(46, x, .1, z, { ...looks.wave, smoke: .55, hue: dust, speed: 11, life: 1.5, size: .42 }, allRound()); spray(30, x, 3, z, looks.shower); lamp(x, 3.4, z, gold, 44, 11, 1.1) },
    // ---- The story
    lamp(e, x, z) { const [a, y, b] = perch(x, z); spray(46, a, y, b, looks.wisp); spray(26, a, y, b, looks.fountain); mark(star, a, y + .3, b, 1.3, .4, gold); spray(5, a, y + .2, b, looks.fireball); lamp(a, y + .6, b, gold, 40, 10, 1.6, .2)
      // The fire runs along the wall.
      if (Math.abs(x) > 1) for (const s of [-1, 1]) spray(26, a, y - .1, b, looks.torn, fan(0, .15, s, 0, 1, 0, .3, .12, 0, 0, s * 4)) },
    relight(e, x, z) { hear1.lamp(e, x, z) },
    snuff(e, x, z) { const [a, y, b] = perch(x, z); spray(16, a, y, b, { ...looks.thick, smoke: 1 }); spray(16, a, y, b, looks.crumbs) },
    knock(e, x, z) { mark(front, x, .12, z, 1.3, .4, dust, 1, 0, 0, 0, 0, 1); spray(5, x, .05, z, looks.crumbs); spray(4, x, .08, z, looks.haze) },
    answer(e, x, z) { mark(front, x, .12, z, 1.8, .7, gold, 1, 0, 0, 0, 0, 1); spray(12, x, .1, z, looks.wisp); lamp(x, .3, z, gold, 9, 4, .8) },
    doorshut(e) { for (const a of [-2, 0, 2]) stave(a, 31, 1.2); spray(24, 0, .4, 30, looks.roll); spray(16, 0, 1, 30, looks.plume) },
    unsealed(e, x, z) { for (const a of [-1.2, 1.2]) { spray(12, x + a, .3, z, looks.roll); spray(10, x + a, 3, z, looks.crumbs) } spray(10, x, .6, z, looks.plume) },
    trouble(e, x, z) { hear1.toll(e, x, z) },
    hollow(e, x, z) { spray(8, x, 1.2, z, looks.wisp) },
    tombcrack(e, x, z) { stave(x, z, 1.8); spray(8, x, .9, z, looks.blocks); spray(50, x, .9, z, looks.wisp); mark(front, x, 1, z, 2.6, .6, gold); fracture(x, z, 2); lamp(x, 1, z, gold, 26, 6, 1.4) },
    pound(e, x, z) { fracture(x, z, 3, 5); for (let i = 0; i < 6; i++) { const a = i * 1.047; stave(x + Math.cos(a) * 2.6, z + Math.sin(a) * 2.6, .6) } lamp(x, .4, z, gold, 30, 7, 1.2) },
    slab(e, x, z) { spray(14, x + .8, 1.2, z, looks.haze); spray(16, x + .8, 1.1, z, looks.crumbs); spray(8, x + .8, .8, z, looks.plume) },
    climb(e, x, z) { spray(10, x - .45, 1.2, z, looks.wisp); lamp(x - .45, 1.4, z, gold, 8, 4, 1) },
    // The Prior brought down: the floor under him gives, and what he was burning goes up. Greater each time.
    laid(e, x, z) { const f = boss ?? { x, z }, n = e.phase ?? 1; fracture(f.x, f.z, 2.4 + .7 * n, 7); for (let i = 0; i < 3; i++) spray(30 + 10 * n, f.x, .3 + i, f.z, looks.fountain); spray(14 + 4 * n, f.x, .3, f.z, looks.wave, allRound()); spray(8 * n, f.x, 2, f.z, looks.pyre); spray(24, f.x, .2, f.z, looks.chips); spray(70, f.x, 2.4, f.z, looks.drift); for (const [size, life] of [[4, .5], [7, .9]]) mark(front, f.x, .14, f.z, size, life, hot, 1, 0, 0, 0, 0, 1); scar(scorch, f.x, f.z, 2.6 + .5 * n, { life: 90 }); lamp(f.x, 2.2, f.z, hot, 50, 11, 1.8, .2) },
    // ---- What a blow does to a body that lives through it
    floored(e, x, z) { spray(12, x, .15, z, looks.roll, allRound()); spray(8, x, .1, z, looks.crumbs) },
    maimed(e, x, z) { away(x, z); const y = tall(e.kind) * (e.limb > 2 ? .5 : 1), hue = coal(e.kind); spray(34, x, y, z, dye(looks.gush, hue), ahead(1, .3, .3)); spray(18, x, y, z, dye(looks.drops, hue)); mark(sliver, x, y, z, 1, .2, hue, -oz, .3, ox, ox, .2, oz, .4); bleed(x, z, .8, hue); lamp(x, y, z, hue, 9, 3.5, .3) },
    // ---- Blows
    struck(e, x, z) { const y = tall(e.kind), hue = coal(e.kind); away(x, z)
      if (e.by === 'shot') { spray(8, x, y, z, dye(looks.nick, hue), back(.7, .25, .35)); mark(star, x, y, z, .34, .10, white); lamp(x - ox * .4, y, z - oz * .4, hue, 4, 2.6, .12); return }
      if (e.by === 'execute') { if (e.n < 9) { spray(40, x, y * .9, z, dye(looks.spatter, hue), ahead(1.0, .2)); spray(26, x, y, z, dye(looks.nick, hue), allRound()); spray(5, x, .3, z, looks.roll, ahead(1)); mark(star, x, y, z, 1.1, .16, white); mark(front, x, y, z, 1.3, .24, hue, -oz, 0, ox, 0, 1, 0); lamp(x - ox * .5, y, z - oz * .5, hue, 22, 5, .28); return }
        finish[ending]?.(x, y * 1.05, z, hue); spray(9, x, y, z, dye(looks.pyre, hue)); spray(30, x, y, z, dye(looks.drift, hue)); lamp(x - ox * .3, y + .3, z - oz * .3, hue, 46, 8, .7, .05); return }
      // A cut goes across: sparks leave along the blade, and what it opened follows them.
      const side = (struckAt ^= 1) ? 1 : -1; spray(24, x, y, z, dye(looks.spatter, hue), fan(ox * .5 - oz * side, .12, oz * .5 + ox * side, 0, 1, 0, .55, .18)); spray(9, x, y, z, dye(looks.drops, hue)); spray(2, x, y, z, dye(looks.puff, hue)); mark(star, x, y, z, .58, .12, hue); lamp(x - ox * .5, y, z - oz * .5, hue, 9, 3.6, .20); if (e.n > 14) bleed(x, z, .7, hue) },
    felled(e, x, z) { const b = bulk(e.kind), y = tall(e.kind), hue = coal(e.kind), torn = e.fate === 'burst'; away(x, z); spray(26 * b, x, y * .85, z, dye(looks.gush, hue), fan(1, 0, 0, 0, -1, 0, Math.PI, 0, ox * 1.6, 0, oz * 1.6)); spray(5 * b, x, y * .7, z, dye(looks.pyre, hue)); spray(12 * b, x, y * .6, z, dye(looks.drift, hue)); if (e.by !== 'execute') bleed(x, z, .8 + .2 * b, hue)
      if (torn) { spray(56 * b, x, y, z, dye(looks.blaze, hue)); spray(12 * b, x, y, z, looks.chips); spray(5 * b, x, y, z, dye(looks.fireball, hue)); mark(front, x, y, z, 1.7 * Math.sqrt(b), .26, hue); scar(scorch, x, z, .9 * Math.sqrt(b), { life: 40 }); lamp(x, y, z, hue, 22 * Math.sqrt(b), 5.5, .45) } else lamp(x, y, z, hue, 10 * Math.sqrt(b), 4, .5)
      if (heavy_(e.kind)) { fracture(x, z, 2, 2); spray(20, x, .2, z, looks.roll, allRound()); spray(10, x, .5, z, looks.plume) } },
    severed(e, x, z) { sever(x, e.y ?? 1.1, z, e.plane, coal(e.kind)) },
    // The hold is taken here; both blows of the finish arrive as `struck`.
    execute(e, x, z) { ending = e.clip ?? 'rend'; away(x, z); spray(8, x, .2, z, looks.roll, allRound()); spray(10, x, tall(e.kind), z, looks.wisp); lamp(x - ox * .6, 1.3, z - oz * .6, gold, 10, 4, .35); if (!e.clip) finish.rend(x, 1.3, z, hot) },
    // Steel on steel: the only white light in the fight, and a shower that rings out round it and bounces.
    parried(e, x, z) { const y = e.y ?? 1.55; away(x, z); const px = me.x + (x - me.x) * .6, pz = me.z + (z - me.z) * .6; mark(star, px, y, pz, 2.2, .22, white); mark(front, px, y, pz, 1.9, .26, white); spray(60, px, y, pz, looks.needle, fan(-oz, 0, ox, 0, -1, 0, Math.PI, .07)); spray(46, px, y, pz, looks.shower, fan(-oz, .5, ox, 0, 1, 0, Math.PI, .2)); spray(3, px, y, pz, looks.puff); lamp(px, y + .35, pz, pale, 60, 8, .42) },
    returned(e, x, z) { const y = e.y ?? 1.35; away(x, z); mark(star, x, y, z, 1.1, .18, steel); mark(sliver, x, y, z, 1.5, .18, steel, ox, .05, oz, 0, 1, 0, .6); mark(front, x, y, z, 1.2, .22, steel, -oz, 0, ox, 0, 1, 0); spray(40, x, y, z, coolRing, ahead(.34, .08, .08)); lamp(x, y, z, steel, 26, 6, .30) },
    // A shield bursts like the door it was: boards, iron and a sheet of dust, away from the blow.
    guard(e, x, z) { away(x, z); mark(plates, x, 1.15, z, 1.8, .42, gold, -oz, 0, ox, 0, 1, 0, .35); mark(star, x, 1.15, z, .9, .15, white); spray(26, x, 1.15, z, looks.planks, ahead(1.2, .25, .4)); spray(20, x, 1.1, z, looks.shards, ahead(1.3, .15, .4)); spray(34, x, 1.1, z, looks.glitter); spray(8, x, .9, z, looks.jet, ahead(1.1, .1, .3)); lamp(x - ox * .4, 1.3, z - oz * .4, gold, 34, 6.5, .38) },
    blocked(e, x, z) { away(x, z); mark(star, x - ox * .4, 1.2, z - oz * .4, .6, .11, gold); spray(20, x, 1.2, z, looks.nick, back(1.3, .4)); spray(8, x - ox * .4, 1.2, z - oz * .4, looks.crumbs, back(.9)); spray(3, x - ox * .4, 1.1, z - oz * .4, looks.haze); lamp(x - ox * .7, 1.2, z - oz * .7, gold, 9, 3.2, .16) },
    staggered(e, x, z) { spray(20, x, tall(e.kind) * 1.35, z, looks.wisp); mark(front, x, tall(e.kind), z, 1.1, .32, gold); lamp(x, tall(e.kind), z, gold, 9, 3.4, .6, .1) },
    evaded(e, x, z) { mark(front, me.x, 1, me.z, 1.5, .30, steel); spray(22, me.x, 1, me.z, coolRing, allRound()); lamp(me.x, 1.1, me.z, steel, 16, 5, .35) },
    bolt(e, x, z) { away(x, z); mark(star, x, e.y ?? 1.7, z, .75, .16, hot); spray(12, x, e.y ?? 1.7, z, looks.nick, back(.6, 0, .25)); spray(2, x, e.y ?? 1.7, z, looks.puff); lamp(x, e.y ?? 1.7, z, hot, 12, 4.5, .25) },
    boltHit(e, x, z) { const y = e.y ?? 1.1; mark(star, x, y, z, .95, .16, hot); mark(front, x, y, z, 1, .22, hot); spray(34, x, y, z, looks.blaze, fan(1, 0, 0, 0, -1, 0, Math.PI, .5)); spray(5, x, y, z, looks.fireball); spray(4, x, y, z, looks.crumbs); scar(scorch, x, z, .8, { life: 30 }); lamp(x, y, z, hot, 24, 5.5, .4) },
    // Two tons at a run: the air goes first, then the body, then the dust off the floor after it.
    rammed(e, x, z) { away(x, z); mark(front, x, 1.05, z, 1.9, .24, white, -oz, 0, ox, 0, 1, 0, .5); mark(star, x, 1.1, z, .7, .10, gold); spray(26, x, 1, z, looks.spatter, ahead(1.0, .2, .3)); spray(16, x, .5, z, looks.jet, ahead(.7, .05, .2)); spray(12, x, .2, z, looks.roll, ahead(1.3)); spray(8, x, .2, z, looks.crumbs, ahead(1)); lamp(x - ox * .3, 1, z - oz * .3, hot, 20, 5, .28) },
    wallhit(e, x, z) { away(x, z); mark(front, x, 1.1, z, 2.1, .34, dust, -oz, 0, ox, 0, 1, 0); spray(18, x, 1.1, z, looks.chips, back(1.2, .2, .4)); spray(6, x, 1.4, z, looks.blocks, back(1, .2, .4)); spray(18, x, 1.1, z, looks.crumbs, back(1.4, .2, .4)); spray(18, x, 1, z, looks.jet, fan(-oz, .1, ox, 0, 1, 0, Math.PI, .4)); spray(7, x, 1.4, z, looks.plume, back(1.2, 0, .5)); spray(14, x, 1.1, z, looks.nick, back(1.4, .1)); fracture(x, z, 1.4, 1.3); lamp(x - ox * .6, 1.1, z - oz * .6, hot, 14, 4.5, .24) },
    slam(e, x, z) { const r = e.radius ?? 2.4; fracture(x, z, r * .95); spray(18, x, .15, z, looks.chips); spray(18, x, .1, z, looks.crumbs); spray(6 * (r > 2 ? 2 : 1), x, .3, z, looks.blocks); spray(34, x, .15, z, looks.fountain); spray(14 + 6 * r, x, .2, z, looks.roll, allRound()); spray(6, x, .4, z, looks.plume); mark(front, x, .14, z, r * 1.7, .40, dust, 1, 0, 0, 0, 0, 1); lamp(x, .7, z, hot, 14 + 7 * r, 4 + r, .45) },
    blast(e, x, z) { const r = e.radius ?? 2, k = Math.sqrt(r / 2); if (r > 1.4) { fracture(x, z, r * .7, 3.8); scar(scorch, x, z, r * .85) } spray(60, x, .6, z, looks.blaze); spray(12 * k, x, .6, z, looks.fireball); spray(12 * k, x, .5, z, looks.thick); spray(12, x, .3, z, looks.crumbs); spray(14 * k, x, .2, z, looks.roll, allRound()); mark(front, x, .8, z, r * 1.2, .26, hot); lamp(x, 1, z, hot, 34 * k, 6 + r, .6) },
    // The furnace: a wall of fire rolls out to the edge of its reach and leaves the floor black.
    burst(e, x, z) { const r = e.radius ?? 6; fracture(x, z, r * .72, 5.5); scar(scorch, x, z, r * .62, { life: 80 }); spray(140, x, 1, z, furnace, fan(1, 0, 0, 0, -1, 0, Math.PI, .16)); spray(60, x, .8, z, looks.fountain); spray(64, x, .5, z, looks.wave, allRound()); spray(30, x, .2, z, looks.roll, allRound()); spray(12, x, .8, z, looks.thick); spray(22, x, .2, z, looks.chips); for (const [size, life] of [[r * .8, .34], [r * 1.25, .55]]) mark(front, x, .14, z, size, life, hot, 1, 0, 0, 0, 0, 1); lamp(x, 1.7, z, hot, 60, 12, .9, .08) },
    gather(e, x, z) { for (let i = 0; i < 18; i++) { const a = i * .349, c = Math.cos(a), s = Math.sin(a), r = 2.2 + (i % 3) * .5; spray(3, x + c * r, .3 + (i % 4) * .4, z + s * r, looks.inward, fan(1, 0, 0, 0, 1, 0, Math.PI, 0, -c * r * 2.6, 1.4, -s * r * 2.6)) } lamp(x, 1.4, z, hot, 12, 5, .5, .3) },
    charge(e, x, z) { wake = .34; last.x = x; last.z = z; kicked = false; spray(10, x, .15, z, looks.haze); spray(5, x, .1, z, looks.crumbs) },
    landed(e, x, z) { if (!e.heavy || e.x === undefined) return; const dx = x - me.x, dz = z - me.z, yaw = Math.atan2(-dz, dx); scar(groove, x - dx * .15, z - dz * .15, .42, { yaw, long: 3.4, life: 60 }); fracture(x, z, 1.9, 3.6); spray(34, x, .3, z, looks.fountain); spray(8, x, .15, z, looks.crumbs); spray(12, x, .2, z, looks.roll, allRound()) },
    // The floor answers every boot: dust rolls out from under a run, and a sprint
    // breaks the paving and strikes the furnace's own fire from it.
    boot(e, x, z) { const n = e.n ?? 0; if (n < .55) { spray(2, x, .05, z, looks.scuff); return }
      const c = Math.sin(e.side ?? 0) * .2; spray(3 + 3 * n, x, .06, z, looks.scuff); spray(4 + 5 * n, x, .05, z, looks.grit); if (n > .9) mark(front, x, .06, z, .55 + .45 * n, .28, scuffed, 1, 0, 0, 0, 0, 1, .7)
      if (n > 1.12) { fracture(x, z, .62, 1.5, true); spray(12, x + c, .06, z, looks.spark); lamp(x + c, .2, z, hot, 3, 1.8, .16) } },
    wounded(e) { spray(18, me.x, 1.4, me.z, hurt); spray(2, me.x, 1.3, me.z, looks.puff); lamp(me.x, 1.5, me.z, blood, 8 + Math.min(14, (e.n ?? 8) * .5), 3.5, .22) },
    howl(e, x, z) { if (e.show) return calls[e.show](x, z)
      mark(front, x, tall(e.kind) * 1.4, z, e.kind === 'prior' ? 3 : 1.2, .4, coal(e.kind)); spray(10, x, .15, z, looks.roll, allRound()); if (e.kind === 'prior') lamp(x, 2.4, z, hot, 26, 8, .9, .2) },
    chosen(e, x, z) { spray(50, x, .3, z, looks.wisp); mark(front, x, .12, z, 2.4, .5, gold, 1, 0, 0, 0, 0, 1); lamp(x, 1.2, z, gold, 22, 6, .9) },
    // ---- The moves of the suit. What is yours is pale steel; what a coal paid for is fire.
    ringlaid(e, x, z) { const r = e.radius ?? 3.5; spray(26, x, .12, z, coolRing, allRound()); spray(16, x, .1, z, looks.roll, allRound()); for (let i = 0; i < 10; i++) { const a = i * .628; spray(3, x + Math.cos(a) * r, .1, z + Math.sin(a) * r, cold) } mark(front, x, .10, z, r * 1.15, .34, steel, 1, 0, 0, 0, 0, 1); lamp(x, .6, z, steel, 16, r + 2, .5) },
    ringend(e, x, z) { spray(16, x, .2, z, cold) },
    caught(e, x, z) { const y = tall(e.kind); spray(12, x, .15, z, looks.crumbs); spray(14, x, y * .7, z, cold); mark(front, x, y * .6, z, .9, .24, steel, 1, 0, 0, 0, 0, 1) },
    shackled(e, x, z) { spray(20, x, 1, z, looks.glitter); mark(star, x, 1.1, z, .8, .14, steel) },
    haul(e, x, z) { spray(8, x, .15, z, looks.haze) },
    hauled(e, x, z) { spray(12, x, .2, z, looks.roll, allRound()); spray(12, x, 1.1, z, looks.nick) },
    stamp(e, x, z) { const r = e.radius ?? 3; fracture(x, z, r * .8, 2.6); spray(16, x, .15, z, looks.chips); spray(30, x, .15, z, looks.crumbs, allRound()); spray(40, x, .15, z, looks.roll, allRound()); mark(front, x, .12, z, r * 1.2, .34, dust, 1, 0, 0, 0, 0, 1); mark(front, x, .9, z, r * .8, .26, steel, 1, 0, 0, 0, 0, 1); lamp(x, .6, z, steel, 15, r + 2, .35) },
    grave(e, x, z) { spray(10, x, .15, z, looks.chips); spray(12, x, .15, z, looks.crumbs); spray(8, x, .2, z, looks.roll, allRound()); spray(10, x, .2, z, looks.fountain); if (!(e.n % 2)) fracture(x, z, 1, 1.8); lamp(x, .4, z, hot, 12, 3.4, .4) },
    backcut(e, x, z) { const s = Math.sin(e.yaw ?? 0), c = Math.cos(e.yaw ?? 0), px = x - s * 1.6, pz = z - c * 1.6; mark(sliver, px, .55, pz, 1.7, .20, steel, c, .10, -s, -s, 0, -c, .4); spray(26, px, .35, pz, looks.shower, fan(c, .4, -s, 0, 1, 0, 1.4, .2)); spray(10, x, .1, z, looks.jet, fan(-s, .1, -c, 0, 1, 0, .8, .2)); scar(groove, px, pz, .34, { yaw: (e.yaw ?? 0), long: 3.4, life: 40 }); lamp(px, .6, pz, steel, 9, 3.6, .2) },
    leapt(e, x, z) { fracture(x, z, 1.2, 1.6); spray(20, x, .12, z, looks.roll, allRound()); spray(22, x, .2, z, looks.fountain); lamp(x, .5, z, hot, 14, 4, .3) },
    starfall(e, x, z) { const r = e.radius ?? 2.6; fracture(x, z, r, 4); spray(20, x, .15, z, looks.chips); spray(44, x, .2, z, looks.fountain); spray(30, x, .2, z, looks.roll, allRound()); spray(30, x, .5, z, looks.glitter); mark(sliver, x, 1.8, z, 2.6, .26, white, 0, 1, 0, 1, 0, 0, .3); mark(front, x, .14, z, r * 1.5, .34, hot, 1, 0, 0, 0, 0, 1); lamp(x, .9, z, hot, 34, 7, .45) },
    seized(e, x, z) { spray(12, x, tall(e.kind), z, looks.nick); spray(4, x, .2, z, looks.haze) },
    hurled(e, x, z) { away(x, z); spray(16, x, 1, z, looks.jet, ahead(.4, .1)); spray(24, x, 1.1, z, looks.spatter, ahead(.35, .15)); mark(front, x, 1.1, z, 1.2, .24, dust, -oz, 0, ox, 0, 1, 0, .4); lamp(x, 1, z, hot, 14, 4.5, .28) },
    bell(e, x, z) { spray(26, x, .12, z, looks.roll, allRound()); spray(20, x, .1, z, looks.crumbs, allRound()) },
    blaze(e, x, z) { fracture(x - Math.sin(e.yaw) * 1.2, z - Math.cos(e.yaw) * 1.2, 1.4, 3); spray(14, x, .2, z, looks.roll, allRound()) },
    coal(e, x, z) { spray(5 + 3 * e.n, x, 1.3, z, looks.drift) },
    silence(e, x, z) { spray(40, x, .3, z, looks.wisp) }
  }
  const pale = rgb(1, .80, .52), heavy_ = kind => kind === 'prior' || kind === 'bearer'
  const cold = { ...looks.wisp, hue: steel, life: .8, size: .030 }, pour = { ...looks.blaze, speed: 12, up: .6, life: .55, size: .085, spread: .22, fall: 1 }, tongue = { ...looks.fireball, speed: 8, up: 1.6, life: .70, size: .46, spread: .40 }, coolRing = { ...looks.ring, hue: steel }, furnace = { ...looks.blaze, speed: 19, up: 1.2, life: .75, size: .075, fall: 5 }, hurt = { ...looks.spatter, speed: 5, life: .5, hue: blood }
  let poured = 0, stood = 0, kicked = false, boss = null, drawn = 0
  const lampHue = rgb(1, .4, .1)
  return {
    root, ember, spray, fracture, mark, scar, smoke: smoke.scene,
    // tipAt is where the player stands; anything without a place of its own happens there.
    hear(events, tipAt) {
      if (tipAt) { me.x = tipAt.x; me.y = tipAt.y; me.z = tipAt.z }
      for (const e of events) hear1[e.type]?.(e, e.x ?? me.x, e.z ?? me.z)
    },
    // state is { rings: [{ x, z, r, k, wave, red }], goal }.
    // bolts are fire on its way; boss is where the Prior stands. calm: see flares.js.
    update(dt, clock, px, state) {
      now.value = smokeClock.value = clock; if (clock < stood) { for (const s of slots) s.x = -99; sLook.fill(0); sSpot.fill(0); heaving = false; scarred = -1 } stood = clock; boss = state?.boss ?? null
      if (scars.mesh.visible && clock > scarred) scars.show(0)
      // The dash leaves torn flame behind it, laid by distance rather than by frame.
      if (wake > 0) { wake -= dt; let dx = me.x - last.x, dz = me.z - last.z, d = Math.hypot(dx, dz); if (d > 4) { last.x = me.x; last.z = me.z; d = 0 } dx /= d || 1; dz /= d || 1; if (!kicked && d > .05) { kicked = true; scar(skid, me.x + dx * 1.1, me.z + dz * 1.1, .46, { yaw: Math.atan2(-dz, dx), long: 3.6, life: 40 }) }
        for (; d > .34; d -= .34) { last.x += dx * .34; last.z += dz * .34; const h = .35 + ((seed * .618) % 1) * 1.25; mark(wisp, last.x - dx * .3, h, last.z - dz * .3, .62, .34, hot, dx, .05, dz, 0, .42, 0, .25); spray(7, last.x, .9, last.z, looks.torn, fan(1, 0, 0, 0, -1, 0, Math.PI, .2, dx * 2.2, 0, dz * 2.2)); spray(1, last.x, .2, last.z, looks.haze) } }
      // The open door: fire pours out ahead for as long as it stands open, and lights the hall as one steady glow.
      const m = state?.mouth; if (m) { const sn = -Math.sin(m.yaw), cs = -Math.cos(m.yaw); poured += dt * 60; for (; poured > 1; poured--) { spray(5, m.x + sn * .7, 1.15, m.z + cs * .7, pour, fan(sn, -.02, cs, 0, 1, 0, .42, .16)); spray(2, m.x + sn * 1.2, 1.0, m.z + cs * 1.2, tongue, fan(sn, .10, cs, 0, 1, 0, .62, .18)); if (seed % 5 === 0) spray(1, m.x + sn * 4, .15, m.z + cs * 4, looks.thick) } const k = state.calm ? .4 : 1; keepLit(m.x + sn * 2.2, 1.2, m.z + cs * 2.2, hot, 16 * k, 6); keepLit(m.x + sn * 5, .9, m.z + cs * 5, hot, 9 * k, 5) } else poured = 0
      const live = embers.step(dt); motes.show(live, px); smoke.show(live)
      // Beds of embers, and fire in flight, light the ground they pass over.
      for (let i = 0; i < 6; i++) { const o = i * 8, q = embers.lamps, k = q[o + 3]; if (k < 1.2) break; lampHue.r = q[o + 4]; lampHue.g = q[o + 5]; lampHue.b = q[o + 6]; keepLit(q[o], Math.max(.25, q[o + 1]), q[o + 2], lampHue, Math.min(15, k * .75) * (.92 + .08 * Math.sin(clock * 23 + i * 9)), 4) }
      for (const b of state?.bolts ?? []) keepLit(b.x, b.y ?? 1.2, b.z, b.mine ? steel : hot, 9, 4.5)
      // While the Prior draws breath for a great call, everything loose is dragged in to him and he lights the floor brighter and brighter.
      if (boss?.move?.show && !boss.landed && !boss.out) { const k = Math.min(1, boss.t / (boss.move.wind * boss.pace)); keepLit(boss.x, 2, boss.z, hot, (state?.calm ? 5 : 24) * k * k, 9); drawn += dt * (14 + 30 * k)
        for (; drawn > 1; drawn--) { const a = (seed = (seed + 1) % 4999) * 2.399, c = Math.cos(a), s = Math.sin(a), r = 2.4 + seed % 3 * .5; spray(2, boss.x + c * r, .2 + seed % 4 * .35, boss.z + s * r, looks.inward, fan(1, 0, 0, 0, 1, 0, Math.PI, 0, -c * r * 2, 2.6, -s * r * 2)) } }
      // Comfort mode: fire stays, but it lights little, and the smoke is thin.
      const calm = !!state?.calm; glass.burning.value = calm ? .15 : .3 + .7 * glare.value; glass.calmer.value = calm ? .5 : 1; burn(dt, me.x, me.z, calm ? .10 : glare.value)
      let n = 0; for (let i = 0; i < MARKS; i++) { mAge[i] += dt; const k = mAge[i] / mLife[i], o = i * 4; if (k >= 1) mSpot[o + 3] = 0; else { mWide[o + 3] = k; mSpot[o + 3] *= 1 + mGrow[i] * dt / mLife[i]; n = i + 1 } } marks.show(n)
      n = 0; let w = 0; const list = state?.rings, goal = state?.goal
      if (list) for (const o of list) { if (n >= RINGS - 1) break; if (o.box) continue; const i = n * 4, wave = o.wave ? 1 : 0; ringAt[i] = o.x; ringAt[i + 1] = o.z; ringAt[i + 2] = o.r; ringAt[i + 3] = o.k; ringLook[i] = wave; ringLook[i + 1] = o.red ? 1 : 0; ringLook[i + 2] = 0; ringLook[i + 3] = n % 6; n++
        if (wave && o.k > .02) { const j = w++ * 4; wallAt[j] = o.x; wallAt[j + 1] = o.z; wallAt[j + 2] = o.r; wallAt[j + 3] = o.k; wallLook[j] = 1; wallLook[j + 1] = o.red ? 1 : 0; wallLook[j + 2] = .62; wallLook[j + 3] = 0 } }
      if (goal?.type === 'hold' && goal.r > 0) { const i = n++ * 4, j = w++ * 4; ringAt[i] = wallAt[j] = goal.x; ringAt[i + 1] = wallAt[j + 1] = goal.z; ringAt[i + 2] = wallAt[j + 2] = goal.r; ringAt[i + 3] = wallAt[j + 3] = goal.progress ?? 0; ringLook[i] = wallLook[j] = 2; ringLook[i + 1] = wallLook[j + 1] = 0; ringLook[i + 2] = 0; wallLook[j + 2] = 1.5; ringLook[i + 3] = -2 }
      rings.show(n); walls.show(w); heave()
    },
    dispose() { motes.dispose(); smoke.dispose(); scars.dispose(); marks.dispose(); rings.dispose(); walls.dispose(); hoop.dispose(); web.dispose(); cracks.material.dispose(); block.dispose(); slabs.dispose(); slabs.material.dispose() }
  }
}
