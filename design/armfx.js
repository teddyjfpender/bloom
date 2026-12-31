// What the weapons themselves give off: muzzle blasts, brass, shells in flight,
// tracers and beams, barrels that glow and spin, steam, and a blade that heats
// with the combo. Blows landing belong to vfx.js and cinders.js.
//
// A batch of cards and ribbons, one of points for sparks and steam, one of
// brass and one of shells. Only the solid sunwheel draws separately. Blood
// moves the points and the brass (brass.blood) and writes what is drawn. Everything is made up front, so the first shot never stutters.
import * as T from 'three'
import { noise } from './surface.js'
import { keepLit } from './flares.js'
import { cutArc } from './motion.js'
import { lightningHeight } from './powers.js'
import { suitRadius } from './play.js'
const V = T.Vector3, PARTICLES = 128, CARDS = PARTICLES + 192, BRASS = 64, SHELLS = 8, STONES = 21, GPU = STONES + 64, MATRIX = GPU + 480 * 8, WORDS = MATRIX + BRASS * 16 + 480 * 12 + BRASS * 14, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), rnd = (a = 0, b = 1) => a + Math.random() * (b - a)
// The last two take explicit vectors, for a ribbon or a rigid plane in space.
const FACE = 0, ALONG = 1, ACROSS = 2, STRIP = 3, PLANE = 4
// What is drawn on it.
const GLINT = 0, TONGUE = 1, STAR = 2, TRACER = 3, BEAM = 4, RING = 5, GATHER = 6, SEAL = 7, SWORD = 8, ARC = 9, ICE = 10
const SUN = 11, SIGIL = 12, CHAIN = 13, WAKE = 14, SWEEP = 15, STAKE = 16, EMBERS = 17

const cardVertex = `attribute vec3 at,axis,tint,span; attribute vec4 shape,look; varying vec2 p; varying vec3 c; varying vec4 l; varying float len;
  void main(){ p=position.xy; c=tint; l=look; vec3 w; float s=sin(shape.w),k=cos(shape.w); len=length(axis);
    if(shape.z<.5){ vec2 q=vec2(k*p.x-s*p.y,s*p.x+k*p.y)*shape.xy; vec4 v=viewMatrix*vec4(at,1.); v.xy+=q; gl_Position=projectionMatrix*v; return; }
    vec3 d=axis/max(len,1e-5);
    if(shape.z<1.5){ vec3 mid=at+axis*(p.x*.5+.5),eye=normalize(cameraPosition-mid),side=cross(d,eye); side/=max(length(side),.004); w=mid+side*p.y*shape.y; }
    else if(shape.z<2.5){ vec3 u=normalize(abs(d.y)<.9?cross(d,vec3(0.,1.,0.)):vec3(1.,0.,0.)),v=cross(d,u); vec2 q=vec2(k*p.x-s*p.y,s*p.x+k*p.y)*shape.x; w=at+u*q.x+v*q.y; }
    else if(shape.z<3.5){ float f=.5+.5*p.x; w=at+axis*f+p.y*mix(shape.xyw,span,f); }
    else w=at+axis*p.x+shape.xyw*p.y;
    gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`
// look: kind, age 0 to 1, seed, one number each kind reads its own way.
const cardFragment = noise + `uniform float relicGlare; varying vec2 p; varying vec3 c; varying vec4 l; varying float len;
  // Hottest in the middle, but never plain white: the class keeps its colour.
  vec3 heat(float v){ return mix(c,vec3(1.,.93,.84)*.62+c*.45,clamp(v*v*.7,0.,1.))*v; }
  // Piecewise straight, like a broken wire. Change the small kinks faster
  // than the main bends so the lightning crawls between fixed endpoints.
  float kink(float x,float s){
    float i=floor(x); return mix(h31(vec3(i,s,.8)),h31(vec3(i+1.,s,.8)),fract(x))*2.-1.;
  }
  void main(){ float k=l.x,u=l.y,seed=l.z,e=l.w,r=length(p),v=0.; vec3 col=vec3(0.); float solid=0.;
    if(k<.5){ v=pow(max(0.,1.-r),3.)*1.6; float a=max(0.,1.-abs(p.x))*exp(-abs(p.y)*26.),b=max(0.,1.-abs(p.y))*exp(-abs(p.x)*26.); v+=(a*a+b*b)*e; col=heat(v)*(1.-u); }
    else if(k<1.5){ float x=p.x*.5+.5,n=fbm(vec3(x*3.2-seed-u*3.,p.y*1.7,seed)),m=n31(vec3(x*11.-u*9.,p.y*6.,seed+4.)); float body=sin(3.1416*pow(x,.42))*(.30+.95*n)*(.8+.3*e); v=smoothstep(body,body*.10,abs(p.y)+m*.12); float tail=smoothstep(1.02,.30,x+u*.55+m*.25); v*=tail*(1.-u*u); float core=smoothstep(.5,.0,abs(p.y)/(body+.01)+x*.9); col=heat(v*.75+core*.85)*v*1.55; }
    else if(k<2.5){ float a=atan(p.y,p.x),n=fbm(vec3(cos(a)*2.3,sin(a)*2.3,seed)),lobes=pow(.5+.5*cos(a*e+seed),5.); float edge=.20+.80*lobes*(.45+.75*n)+.10*n; v=smoothstep(edge,edge*.08,r*(1.+u*.5)); float bore=smoothstep(.0,.16,r); col=heat(v*1.0+exp(-r*r*30.)*.8)*v*mix(1.,bore,.25)*(1.-u*u)*1.25; }
    else if(k<3.5){ float x=p.x*.5+.5,w=.10+.90*pow(x,1.6); v=exp(-pow(abs(p.y)/w*2.1,2.))*pow(x,1.4)*smoothstep(1.,.97,x); col=heat(v*1.5)*(1.-u)*2.4; }
    else if(k<4.5){ float x=(p.x*.5+.5)*len,n=fbm(vec3(x*1.6,p.y*1.2+seed,u*2.2+seed)),thin=mix(1.,.10,smoothstep(0.,.55,u)); float core=exp(-pow(p.y/(.10*thin+.012),2.)),wave=sin(x*3.3-u*7.)*.42*u,wave2=-wave; float wisp=exp(-pow((p.y-wave)/.075,2.))+exp(-pow((p.y-wave2)/.075,2.)); float sheath=exp(-pow(p.y/(.42*thin+.05),2.))*(.25+.9*n);
      float ends=smoothstep(0.,.5,x)*smoothstep(0.,1.2,len-x); col=(heat(core*1.35)*1.9*pow(1.-u,1.6)+c*sheath*1.35*pow(1.-u,1.7)+c*wisp*(.35+.9*n)*u*pow(1.-u,1.4)*2.2)*ends*e; }
    else if(k<5.5){ float at=mix(.30,.86,1.-pow(1.-u,2.6)),n=fbm(vec3(p*3.4,seed+u*1.4)),w=mix(.05,.17,u); v=exp(-pow((r-at-(n-.5)*.26)/w,2.)); col=heat(v)*pow(1.-u,2.4)*1.9; solid=e*v*(.25+.75*n)*(1.-u)*smoothstep(.02,.25,u)*.55; col+=vec3(.060,.055,.052)*solid; }
    else if(k<6.5){ float a=atan(p.y,p.x),n=n31(vec3(cos(a)*5.,sin(a)*5.,seed)),at=1.-fract(u+n*.55); v=smoothstep(.05,.0,abs(fract(a*2.546+n)-.5)*r)*smoothstep(.22,.0,abs(r-at))*smoothstep(1.,.7,r); v=v*e+exp(-r*r*26.)*e*e*1.3; col=heat(v)*1.7; }
    else if(k<7.5){
      // The hammer wave, brass rim and twelve points of the bell. The
      // quieter, inward stroke tells how long until the second impact.
      float a=atan(p.y,p.x+.0001), folded=abs(fract(a*1.90986+.5)-.5);
      float sweep=e<0.?1.-u:1.-pow(1.-u,3.), front=.12+.81*sweep;
      float d=r-front, edge=abs(d)-.008;
      float rim=exp(-max(0.,edge)*95.), wash=exp(-abs(d)*12.);
      float rays=exp(-folded*22.)*(1.-smoothstep(.0,.27,abs(d+.07)));
      float etch=abs(fract(a*7.6394+u*.85)-.5);
      float band=(1.-smoothstep(.006,.024,abs(d+.068)))*smoothstep(.1,.18,etch);
      float soot=n31(vec3(p*6.,seed+u*2.));
      float tail=exp(-abs(d+.17)*8.)*smoothstep(.24,.79,soot)*.6;
      float fade=e<0.?.22+.54*u:1.-smoothstep(.28,1.,u);
      col=(heat(.9*rim+1.1*rays+.65*band)+c*(.52*wash+tail))*fade;
    }
    else if(k<8.5){
      // A sword in flight. Measure behind its tip in metres so a longer
      // throw leaves a longer trail, without stretching the blade or hilt.
      float x=.5+.5*p.x, tip=.16+.84*pow(u,1.38), d=(tip-x)*max(1.65,len);
      float y=p.y*.6-.13*sin(x*3.14159), w=abs(y), a=fwidth(y)*.7+.004;
      float width=min(.083,.32*d)*(.78+.22*smoothstep(.12,.90,d));
      float steel=max(w-width,max(-d,d-.94));
      float guard=max(abs(d-.94-w*.36)-.040,w-.28);
      float hilt=min(max(w-.03,abs(d-1.07)-.16),abs(d-1.25)+w-.080);
      float body=1.-smoothstep(-a,a,min(steel,min(guard,hilt)));
      float spine=exp(-w*118.)*(1.-smoothstep(.78,.93,d));
      float shine=.74+.5*step(0.,y)+spine+exp(-abs(d-.94)*24.);
      float mist=exp(-w*9.)*exp(-abs(d-.5)*1.15);
      float wisp=exp(-abs(w-.06-.095*sin(d*3.-u*7.))*78.)*exp(-abs(d)*.77);
      col=(heat(body*shine)+c*(1.3*mist+wisp)*(1.-smoothstep(.94,1.,x)))*smoothstep(.0,.15,u+.06);
    }
    else if(k<9.5){
      float x=.5+.5*p.x, m=x*max(2.,len), tick=floor(u*4.);
      // Measure the final metres of a cloud strike from the victim.
      // Normalising by the entire column hides every bend above the frame.
      bool sky=len>50.;
      if(sky) m=(1.-x)*len;
      float bends=sky ? (.40*kink(m*.64,seed)+.22*kink(m*2.3,seed+tick)+.09*kink(m*6.,seed*2.-tick))*smoothstep(0.,.72,m)
        : (.46*kink(m*2.6,seed)+.22*kink(m*6.,seed+tick)+.12*kink(m*14.,seed*2.-tick))*sin(x*3.14159);
      float y=p.y-bends, d=abs(y), w=max(sky ? .029 : .038,fwidth(y)*.72);
      float trunk=1.-smoothstep(.0,w+.025,d);
      if(sky) x=fract((m+.35)*.21);
      float twig=abs(y-1.52*(x-.32)-.13*kink(m*8.,seed+3.)*smoothstep(.31,.5,x));
      float fork=(1.-smoothstep(.0,w+.014,twig))*smoothstep(.31,.36,x)*(1.-smoothstep(.40,.91,x));
      col=(heat(trunk*2.1+1.15*fork)+c*(1.4*exp(-d*8.)+.38*exp(-abs(p.y)*3.)))*pow(1.-u,1.33)*e;
    }
    else if(k<10.5){
      // A faceted spear of ice, growing from the ground.
      float x=p.x*.5+.5, y=abs(p.y), w=min(.36+x*.92,(1.-x)*1.4);
      float edge=1.-smoothstep(w-.06,w,y), ridge=exp(-y*13.)+exp(-abs(y-w)*28.);
      float glint=exp(-abs(x-u*2.+.4)*20.), shade=.32+.33*step(p.y,0.);
      float fade=1.-smoothstep(.58,1.,u);
      solid=.32*edge*fade; col=heat((shade+ridge*.7+glint)*edge)*fade;
    }
    else if(k<11.5){
      // The edge of each sickle sheds a short curved tongue of light.
      float a=atan(p.y,p.x+.0001), rays=fract(a*.95493+.46);
      float flame=smoothstep(.0,.85,rays)*(1.-smoothstep(.85,1.,rays));
      float rim=exp(-abs(r-.81+.05*rays)*35.)*flame;
      float edge=exp(-abs(r-.465)*105.)+.37*exp(-abs(r-.515)*73.);
      float spark=exp(-abs(r-.765)*8.)*flame*flame;
      col=heat(.94*edge+rim*1.6)+c*(.7*spark+.64*exp(-(r-.45)*(r-.45)*8.)+1.6*exp(-r*r*36.));
      col*=1.-smoothstep(.85,.995,r);
    }
    else if(k<12.5){
      // Twelve paired arches inscribed in the stone. The outer rim holds
      // the true damage radius while the second ring winds down to zero.
      if(e<0.) u=1.;
      float a=atan(p.y,p.x+.0001), sector=fract(a*1.90986+.5)-.5;
      float d=abs(sector), side=.5236*sector;
      vec2 q=r*vec2(cos(side),abs(sin(side)));
      float arch=abs(length(q-vec2(.535,.27))-.407);
      float vine=abs(length(q-vec2(.59,.25))-.363);
      float point=abs(abs(q.x-.814)+q.y*.58-.07);
      float crown=min(min(arch,vine),point);
      float tick=abs(fract(a*9.5493+.5)-.5);
      float rim=abs(r-.92), counter=abs(r-.705*(1.-u)-.08);
      float inner=min(abs(r-.216),abs(r-.274));
      float marks=exp(-tick*17.)*smoothstep(.856,.88,r);
      float fade=1.-smoothstep(.92,.993,r);
      float etch=(.6*exp(-crown*170.)+.75*exp(-inner*165.)+marks)*fade;
      float lock=exp(-abs(r-.805)*175.)*(.5+smoothstep(.32,.4,d));
      float wave=exp(-counter*64.)*(.8+.8*u);
      float glow=exp(-rim*20.)+.55*exp(-crown*19.)+.46*exp(-counter*18.);
      float mist=n31(vec3(p*7.+sin(a)*.2,u*3.));
      float lit=.86*exp(-rim*177.)+etch+wave+lock;
      solid=(.30+.14*mist)*fade;
      col=(heat(lit)+c*(glow*.44+mist*.10))*(.7+.56*u*u)*fade;
    }
    else if(k<13.5){
      // Crossed iron links. Separate the bright moving join from the
      // slower glow so a chain is still legible across a dark silhouette.
      float x=(p.x*.5+.5)*len, phase=x*4.25;
      float ring=abs(length(vec2((fract(phase)-.5)*1.55,p.y))-.46);
      float join=abs(length(vec2((fract(phase+.5)-.5)*1.16,p.y*2.65))-.41);
      float width=clamp(fwidth(phase),.048,.18);
      float wire=1.-smoothstep(.075,.09+width,min(ring,join));
      float pulse=exp(-abs(fract(phase*.13-u*1.7+seed)-.5)*9.);
      solid=wire*.56;
      col=heat(wire*(.92+pulse)) + c*.68*exp(-abs(p.y)*2.9);
    }
    else if(k<14.5){
      // A strip between successive poses of the actual weapon. Continuity
      // across the joins comes from interpolating the age of each end.
      float age=mix(u,seed,.5+.5*p.x), fade=(1.-age)*(1.-age);
      float y=e>0.?abs(p.y):abs(p.y-.64+.18*age);
      float edge=exp(-abs(y-.77)*19.);
      float thread=exp(-abs(y-.53+.18*sin(age*11.))*59.);
      float body=exp(-abs(y-.47)*3.5);
      if(e<0.){ edge=exp(-y*16.); thread=exp(-abs(p.y-.28+.24*age)*47.); body=exp(-y*3.2); }
      col=(heat(1.5*edge+thread)+c*body*.85)*fade*(1.-smoothstep(.80,1.,abs(p.y)));
    }
    else if(k<15.5){
      // The dash cuts from the right shoulder to the left hip. Two thin
      // trailing filaments hang in the inside of the cutting edge.
      float a=atan(p.y,p.x+.0001), h=fract((e-a)*.159155)*6.28318;
      float tail=smoothstep(.0,.18,h)*(1.-smoothstep(.28,2.95,h));
      tail*=1.-smoothstep(e-.24,e+.05,h);
      float d=r-.85+.047*h, width=.015+.115*tail;
      float edge=exp(-abs(d)*110.)*tail;
      float body=exp(-abs(d+width*.42)/width*1.54)*tail;
      float fine=exp(-abs(d+width*1.6)*230.)+.6*exp(-abs(d-.063)*177.);
      col=(heat(1.55*edge+body*.72)+c*tail*(fine+.34*exp(-abs(d)*11.)))*(1.-u);
    }
    else if(k<16.5){
      // The split diamond on each stake rises as the bind closes.
      float x=.5+.5*p.x, y=abs(p.y);
      float tooth=abs(abs(x-.67)*3.4+y-.58);
      float shaft=exp(-y*18.)*(1.-smoothstep(.44,.66,x));
      float gem=exp(-tooth*13.)+.45*exp(-tooth*3.5);
      float ash=exp(-abs(x-.68)*7.)*exp(-y*3.7);
      col=(heat(shaft+gem)+c*ash)*(1.-smoothstep(.8,1.,y));
    }
    else {
      // Embers give the true footprint of a live fire, even after the
      // initial blast has faded. The last coals go out at the damage cutoff.
      float breaks=n31(vec3(p*6.1,seed+u*3.));
      float flares=n31(vec3(p*14.+breaks,seed-u*6.));
      float rim=abs(r-.88+.095*(breaks-.5));
      float coal=smoothstep(.54,.84,.54*breaks+.46*flares);
      float edge=exp(-rim*45.)*(.22+.95*breaks);
      float fade=(1.-smoothstep(.88,.99,r))*(1.-smoothstep(.75,1.,u));
      solid=fade*(.17+.55*breaks);
      col=fade*(heat(1.22*coal+edge)+c*(.09+.42*breaks));
    }
    if(k>6.5) col*=relicGlare;
    if(max(max(col.r,col.g),max(col.b,solid))<.003) discard; gl_FragColor=vec4(col,solid); }`

// A recessed boss, a ring and six swept blades. Each blade has a thick
// spine, two bevels and a sharp edge, so it still reads as it banks away.
function sunwheel() {
  const positions = [], colors = [], copper = [.48, .12, .018], bronze = [.91, .39, .044], gold = [1.5, .83, .21], edge = [2.1, 1.75, .75]
  const polar = (r, a, h) => [r * Math.cos(a), r * Math.sin(a), h]
  function strip(a, b, c, d, hue) {
    positions.push(...a, ...b, ...c, ...a, ...c, ...d)
    for (let j = 0; j < 6; j++) colors.push(...hue)
  }
  const hub = [[.001, .092, gold], [.082, .072, edge], [.112, .04, copper], [.15, .035, bronze],
    [.302, .033, copper], [.334, .053, gold], [.368, .047, bronze], [.396, .015, edge]]
  for (let i = 0; i < 60; i++) {
    const a = i * Math.PI / 30, b = a + Math.PI / 30
    for (let j = 1; j < hub.length; j++) {
      if (j === 4) continue // opening between the hub and the outer ring
      const [r, h] = hub[j - 1], [s, t, hue] = hub[j]
      for (const k of [1, -1]) {
        const l = k === 1 ? a : b, m = k === 1 ? b : a
        strip(polar(r, l, k * h), polar(s, l, k * t), polar(s, m, k * t), polar(r, m, k * h), hue)
      }
    }
    for (const j of [3, 4, 7]) {
      const [r, h] = hub[j], k = j === 4 ? -1 : 1
      strip(polar(r, a, h * k), polar(r, a, -h * k), polar(r, b, -h * k), polar(r, b, h * k), copper)
    }
  }
  // Radius, trailing edge angle, cutting edge angle and spine thickness.
  const blade = [[.12, -.14, .28, .044], [.31, -.16, .16, .054], [.404, -.12, .58, .056], [.53, -.03, .51, .034], [.62, .13, .45, .019], [.675, .394, .395, .003]]
  for (let i = 0; i < 6; i++) for (const k of [-1, 1]) {
    let prev
    for (const [r, lo, hi, h] of blade) {
      const a = i * Math.PI / 3 + lo, d = hi - lo
      const row = [polar(r, a, 0), polar(r, a + .24 * d, h * k), polar(r, a + .72 * d, h * k * .55), polar(r, a + d, 0)]
      if (prev) for (let j = 0; j < 3; j++) {
        const l = k === 1 ? j : j + 1, m = k === 1 ? j + 1 : j
        strip(prev[l], row[l], row[m], prev[m], j === 0 ? bronze : j === 1 ? gold : edge)
      }
      prev = row
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3)); g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals(); return g
}

// A round case, and a shell with a nose, bands and a tail.
function turned(list, sides, stripes) {
  const g = new T.LatheGeometry(list.map(([r, y]) => new T.Vector2(r, y)), sides), n = g.attributes.position.count, c = new Float32Array(n * 3), rows = list.length
  for (let i = 0; i < n; i++) c.set(stripes[Math.min(stripes.length - 1, i % rows)], i * 3); g.setAttribute('color', new T.BufferAttribute(c, 3)); return g
}
// The Blood side: one block of memory that both languages read, laid out as VigilBrass.
export function createBrass(code, stones, long, round) {
  const e = new WebAssembly.Instance(code).exports; e.__wasm_call_ctors?.()
  const base = e.blood_alloc(WORDS * 4, 16); if (!base) throw Error('Could not allocate the brass')
  const f = new Float32Array(e.memory.buffer, base, WORDS), u = new Uint32Array(e.memory.buffer, base, 6); f.fill(0)
  u[3] = Math.min(32, stones.length); f[7] = long; f[8] = round; stones.slice(0, 32).forEach(([x, z], i) => { f[STONES + i * 2] = x; f[STONES + i * 2 + 1] = z }); e.brass(base, 3, 0, 0)
  const from = (at, wx, wy, wz, spread, loose) => { f[9] = at.x; f[10] = at.y; f[11] = at.z; f[12] = spread; f[13] = wx; f[14] = wy; f[15] = wz; f[16] = loose }
  return {
    gpu: f.subarray(GPU, MATRIX), matrix: f.subarray(MATRIX, MATRIX + BRASS * 16), get live() { return u[0] }, get moving() { return u[5] }, get clink() { return f[6] },
    puff(n, at, wx, wy, wz, loose, life, size, fall, smoke, spread = .05) { if (n < .5) return; from(at, wx, wy, wz, spread, loose); f[17] = life; f[18] = size; f[19] = fall; f[20] = smoke; e.brass(base, 1, Math.round(n), 0) },
    eject(at, wx, wy, wz) { from(at, wx, wy, wz, 0, .9); e.brass(base, 2, 0, 0) },
    step(dt) { e.brass(base, 0, 0, dt) }, clear() { e.brass(base, 3, 0, 0) }
  }
}
export function createArmFx({ doc, code, map }) {
  const root = new T.Group(); root.name = 'arm effects'; const hot = new T.Color(doc.palette.ember), brassy = new T.Color(doc.palette.trim), v = doc.vfx, big = doc.body.height / 2.34
  const quiet = o => { o.frustumCulled = false; root.add(o); return o }
  // ---- Cards
  const quad = new T.PlaneGeometry(2, 2), cards = new T.InstancedBufferGeometry(); cards.index = quad.index; cards.setAttribute('position', quad.attributes.position)
  const lanes = Object.fromEntries([['at', 3], ['axis', 3], ['span', 3], ['tint', 3], ['shape', 4], ['look', 4]].map(([n, s]) => { const a = new T.InstancedBufferAttribute(new Float32Array(CARDS * s), s).setUsage(T.DynamicDrawUsage); cards.setAttribute(n, a); return [n, a] })); cards.instanceCount = 0
  const fire = quiet(new T.Mesh(cards, new T.ShaderMaterial({ vertexShader: cardVertex, fragmentShader: cardFragment, uniforms: { relicGlare: { value: 1 } }, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor }))); fire.renderOrder = 6
  const pool = Array.from({ length: PARTICLES }, () => ({ life: 0, at: new V(), axis: new V(), vel: new V(), tint: new T.Color() })); let turn = 0
  // One card. life in seconds, grow: size gained over its life.
  function card(kind, lay, at, { axis, life = .06, wide = .3, tall = wide, roll = rnd(0, 6.28), tint = hot, power = 1, extra = 1, grow = 0, vel, seed = rnd(0, 60), wait = 0, tag = '', track = null } = {}) {
    const o = pool[turn = (turn + 1) % PARTICLES]; Object.assign(o, { kind, lay, life, fresh: true, age: -wait, wide, tall, roll, power, extra, grow, seed, tag, track }); o.at.copy(at); axis ? o.axis.copy(axis) : o.axis.set(0, 0, 0); vel ? o.vel.copy(vel) : o.vel.set(0, 0, 0); o.tint.copy(tint); return o
  }
  // Persistent weapons and their trails have reserved space at the end
  // of the batch. Bursts of gunfire can never evict the field or the blade.
  let n = 0
  function stamp(kind, lay, at, axis, tint, wide, tall, roll, age, seed, extra, power = 1, span) {
    if (n >= CARDS) return
    lanes.at.setXYZ(n, at.x, at.y, at.z); lanes.axis.setXYZ(n, axis.x, axis.y, axis.z)
    if (span) lanes.span.setXYZ(n, span.x, span.y, span.z)
    lanes.tint.setXYZ(n, tint.r * power, tint.g * power, tint.b * power)
    lanes.shape.setXYZW(n, wide, tall, lay, roll); lanes.look.setXYZW(n++, kind, age, seed, extra)
  }
  // A new card is drawn once before it ages, so a slow frame cannot swallow a muzzle flash.
  function lay(dt, foes, calm, p) {
    fire.material.uniforms.relicGlare.value = calm ? .35 : 1
    n = 0
    for (const o of pool) { if (!(o.life > 0)) continue; const h = o.fresh ? 0 : dt; o.fresh = false; o.age += h; if (o.age < 0) continue; if (o.age >= o.life) { o.life = 0; continue }
      const u = o.age / o.life, k = 1 + o.grow * u; o.at.addScaledVector(o.vel, h)
      if (o.track) {
        const f = foes[o.track.target]
        if (f && !f.out && f.seed === o.track.seed) o.axis.set(f.x - o.at.x, o.track.to.y - o.at.y, f.z - o.at.z)
        const tip = .16 + .84 * u ** 1.38
        keepLit(o.at.x + o.axis.x * tip, o.at.y + o.axis.y * tip, o.at.z + o.axis.z * tip, o.tint, calm ? 2 : 7, 3.4)
      } else if (o.kind === SEAL && o.extra > 0) keepLit(o.at.x, .7, o.at.z, o.tint, (calm ? 6 : 23) * (1 - u) ** 2, 6)
      const dim = calm && o.tag === 'flare' ? .29 : 1
      stamp(o.kind, o.lay, o.at, o.axis, o.tint, o.wide * k, o.tall * k, o.roll, u, o.seed, o.extra, o.power * dim)
    }
    actions(dt, p, foes, calm)
    cards.instanceCount = n; fire.visible = n > 0; if (n) for (const a of Object.values(lanes)) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true }
  }
  // ---- Sparks and steam, and brass that bounces and stays where it falls
  const long = doc.kit.gun === 'mortar', caseLong = (long ? .15 : .085) * big, caseWide = (long ? .040 : .0148) * big, dark = [.08, .05, .03], full = [1, 1, 1]
  const metal = createBrass(code, map.stones, caseLong * .5, caseWide * 1.12), stream = new T.InterleavedBuffer(metal.gpu, 8).setUsage(T.DynamicDrawUsage), cloud = new T.BufferGeometry(); cloud.setAttribute('position', new T.InterleavedBufferAttribute(stream, 3, 0)); cloud.setAttribute('size', new T.InterleavedBufferAttribute(stream, 1, 3)); cloud.setAttribute('look', new T.InterleavedBufferAttribute(stream, 4, 4)); cloud.setDrawRange(0, 0)
  const points = quiet(new T.Points(cloud, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { px: { value: 800 }, clock: { value: 0 }, hue: { value: hot } },
    // look: above nothing a spark's strength, below it how thick the steam is; seed; life left.
    vertexShader: 'attribute vec4 look; attribute float size; uniform float px; varying vec4 c; void main(){ c=look; vec4 q=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*q; gl_PointSize=clamp(size*px/-q.z,1.,200.); }',
    // Steam is torn, pale and lit from above. Sparks are small and hard, white while young.
    fragmentShader: noise + 'uniform float clock; uniform vec3 hue; varying vec4 c; void main(){ vec2 p=(gl_PointCoord-.5)*2.; float r=length(p); if(r>1.) discard; if(c.x<0.){ float n=fbm(vec3(p*1.5+c.y*40.,clock*.7+c.y*9.)),a=smoothstep(1.,.15,r+(n-.5)*1.1)*-c.x*.55; if(a<.004) discard; gl_FragColor=vec4(vec3(.26,.255,.25)*(.72-.38*p.y)*a,a*.70); } else { float k=(1.-r)*(1.-r); gl_FragColor=vec4((hue+vec3(.5,.35,.12)*c.x)*c.x*k*2.8,0.); } }' }))); points.renderOrder = 5
  // Steam: how thick, 0 to 1. It rises.
  const steam = (n, at, dir, speed, size = .22, life = .9, thick = .7) => metal.puff(n, at, dir.x * speed, Math.max(.2, dir.y * speed), dir.z * speed, speed * .22, life, size, -.9, thick)
  const sparks = (n, at, dir, speed, size = .022, life = .4) => metal.puff(n, at, dir.x * speed, 1.2 + dir.y * speed, dir.z * speed, speed * .45, life, size, 9.8, 0, .04)
  const brass = quiet(new T.InstancedMesh(turned([[0, -.5], [1, -.5], [1.12, -.48], [1.12, -.42], [.96, -.40], [1, -.36], [.94, .30], [.80, .36], [.80, .5], [.62, .5], [.58, .1], [0, .1]].map(([r, y]) => [r * caseWide, y * caseLong]), 9, [dark, full, full, full, full, full, full, full, full, dark, dark, dark]), new T.MeshStandardMaterial({ color: brassy.clone().lerp(new T.Color(0xd9a659), .6), roughness: .33, metalness: 1, vertexColors: true }), BRASS)); brass.castShadow = true
  brass.instanceMatrix = new T.InstancedBufferAttribute(metal.matrix, 16).setUsage(T.DynamicDrawUsage)
  const M = new T.Matrix4(), none = new T.Matrix4().makeScale(0, 0, 0), Q = new T.Quaternion(), R = new T.Quaternion(), S = new V(), A = new V(), B = new V(), C = new V(), C2 = new V(), up = new V(0, 1, 0)
  const eject = () => { const k = rnd(1.6, 2.8), b = -rnd(.1, .9); metal.eject(port, side.x * k + aim.x * b, rnd(1.6, 2.6), side.z * k + aim.z * b) }
  // ---- Shells in flight
  const bone = new T.Color(doc.palette.bone).toArray(), trim = brassy.toArray(), soot = [.03, .03, .03]
  const flying = quiet(new T.InstancedMesh(turned([[0, -.150], [.030, -.150], [.034, -.128], [.046, -.120], [.046, -.092], [.042, -.088], [.044, .02], [.047, .024], [.047, .050], [.043, .054], [.036, .098], [.020, .130], [0, .142]].map(([r, y]) => [r * 1.35, y * 1.35]), 14, [soot, soot, soot, trim, trim, bone, bone, trim, trim, bone, bone, trim, trim]), new T.MeshStandardMaterial({ roughness: .5, metalness: .35, vertexColors: true }), SHELLS)); flying.castShadow = true; flying.count = SHELLS; for (let i = 0; i < SHELLS; i++) flying.setMatrixAt(i, none)
  const wakes = new Map(); let had = 0
  function shells(dt, list) {
    list.length ? 0 : wakes.clear(); if (!list.length && !had) return; had = list.length
    for (let i = 0; i < SHELLS; i++) { const s = list[i]; if (!s) { flying.setMatrixAt(i, none); continue }
      let w = wakes.get(s.id); if (!w) wakes.set(s.id, w = { puff: 0, tick: 0, turn: rnd(0, 6) }); A.set(s.vx, s.vy, s.vz); const speed = A.length()
      if (s.on) A.set(-s.dx, .35, -s.dz); if (A.lengthSq() < .01) A.set(1, .1, 0); w.turn += dt * speed * (s.bounced ? 1.4 : .35); Q.setFromUnitVectors(up, A.normalize()); if (s.bounced && !s.on) Q.premultiply(R.setFromAxisAngle(B.set(-A.z, 0, A.x).normalize(), w.turn))
      A.set(s.x, s.y, s.z); flying.setMatrixAt(i, M.compose(A, Q, S.setScalar(big * .85)))
      // Smoke while it moves; then a pulse that quickens until it goes.
      if (!s.on && speed > 2 && (w.puff -= dt) <= 0) { w.puff = .022; steam(1, A, C.set(-s.vx, .3, -s.vz).normalize(), .4, .15, .75, .8); sparks(1, A, C, 1.2, .018, .28) }
      if (!s.on && speed > 2) { if ((w.tick -= dt) <= 0) { w.tick = .03; card(GLINT, FACE, A.set(s.x, s.y, s.z), { life: .13, wide: .34 * big, extra: .35, power: 1.5, roll: 0 }) } }
      else if ((w.tick -= dt) <= 0) { w.tick = (.17 - .125 * s.hot); card(GLINT, FACE, A, { life: .085 + .02 * s.hot, wide: .22 + .34 * s.hot, extra: .5 + s.hot, power: 1 + 1.6 * s.hot, roll: 0 }) } }
    flying.instanceMatrix.needsUpdate = true
  }
  // ---- Hot metal. The barrels and blade get their own copy of the steel, which can glow.
  const warmth = { barrel: { value: 0 }, wire: { value: 0 }, coals: { value: 1 }, blade: { value: 0 }, sweat: { value: 0 }, clock: { value: 0 }, hue: { value: hot }, span: { value: new T.Vector2(.2, doc.gun.length) }, cut: { value: new T.Vector2(doc.blade.width, doc.blade.length) } }
  const glowing = { // each adds light to `totalEmissiveRadiance` at q, the point on the part in metres
    barrel: `float x=clamp((-q.z-span.x)/(span.y-span.x),0.,1.),g=barrel*barrel*(.10+.90*smoothstep(.05,1.,x*x))*(.65+.6*fbm(q*vec3(30.,30.,7.)-vec3(0.,0.,clock*.4))); g=min(g,1.); totalEmissiveRadiance+=mix(vec3(1.,.085,.008),vec3(1.,.30,.05),g*g)*g*g*(.42*mix(.25,1.,smoothstep(.05,.45,dot(normal,normalize(vViewPosition)))))+hue*wire*wire*.10*smoothstep(.2,1.,x);`,
    blade: `float d=clamp(-q.z/cut.y,0.,1.),low=smoothstep(.10,-.62,(q.y+.05*cut.x)/cut.x),n=fbm(q*vec3(1.,16.,9.)-vec3(0.,0.,-clock*.5)),g=blade*(.07+low*low)*(.45+1.*n)*smoothstep(.06,.35,d); totalEmissiveRadiance+=mix(hue*vec3(.9,.55,.45),vec3(1.,.72,.42),clamp(g*g*.35,0.,.55))*g*g*1.05;`,
    // Coals: never one flat colour, and they breathe.
    coals: `float n=fbm(q*vec3(24.,24.,15.)+vec3(clock*.13,-clock*.35,clock*.21)),m=n31(q*70.-vec3(0.,clock*.8,0.)); float lump=smoothstep(.22,.74,n*.8+m*.28); totalEmissiveRadiance*=(.16+1.55*lump*lump)*coals; totalEmissiveRadiance=mix(totalEmissiveRadiance,totalEmissiveRadiance*vec3(1.,.55,.35),smoothstep(.6,.2,lump));`,
    // The long gun's wire carries the charge toward the muzzle in pulses.
    wire: `float x=clamp((-q.z-span.x)/(span.y-span.x),0.,1.),run=pow(.5+.5*sin((x*7.-clock*(3.+wire*16.))*6.283*.5),4.); totalEmissiveRadiance*=.22+coals*.35*barrel+wire*(1.1+2.2*run)*step(x,wire*1.15+.05);`
  }
  const made = []; let worn = null
  function dress(warden) {
    worn = warden; for (const m of made.splice(0)) m.dispose(); const copies = new Map()
    // A plain clone would write the shared pictures in userData out as PNG, and take half a second.
    const copy = (material, kind) => { const id = material.uuid + kind; if (copies.has(id)) return copies.get(id); const extra = material.userData; material.userData = {}; const m = material.clone(); material.userData = extra; const base = material.onBeforeCompile, key = material.customProgramCacheKey?.() ?? ''; if (material.userData.own) m.userData.own = material.userData.own
      m.onBeforeCompile = (s, r) => { base?.call(material, s, r); Object.assign(s.uniforms, warmth); const has = s.fragmentShader.includes('varying vec3 vAt')
        if (!has && !s.fragmentShader.includes(',vAt')) { s.vertexShader = 'varying vec3 vAt;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvAt=position;'); s.fragmentShader = 'varying vec3 vAt;\n' + noise + s.fragmentShader }
        s.fragmentShader = 'uniform float barrel,wire,coals,blade; uniform vec3 hue; uniform vec2 span,cut;\n' + (/uniform float[^;]*\bclock\b/.test(s.fragmentShader) ? '' : 'uniform float clock;\n') + s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n{ vec3 q=vAt; ${glowing[kind]} }`) }
      m.customProgramCacheKey = () => key + '-hot-' + kind; copies.set(id, m); made.push(m); return m }
    for (const [name, joint] of [['barrels', 'barrel'], ['blade', 'blade'], ['gun', 'gun']]) for (const o of warden.joints[name].children) { if (!o.isMesh) continue; const kind = o.userData.material; o.userData.plain ??= o.material
      if (kind === 'ember' || kind === 'edge') o.material = copy(o.userData.plain, name === 'barrels' && doc.kit.gun === 'longgun' ? 'wire' : 'coals')
      else if (kind === 'steel' && joint !== 'gun' || kind === 'trim' && joint === 'barrel') o.material = copy(o.userData.plain, joint) }
  }
  // ---- Muzzles
  const muzzle = new V(), aim = new V(), side = new V(), port = new V(), tip = new V(), heel = new V(), pipe = new V(), turnTo = new T.Quaternion(), white = new T.Color(1, .86, .66), warmTint = new T.Color()
  // How far a round goes before stone, the wall or a body stops it.
  let ends = 0, met = false
  function far(from, dir, foes, through) {
    if (ends && met && !through) return ends
    const [half, near, end] = map.hall, wall = half + .8; let d = 34; if (dir.x) d = Math.min(d, ((dir.x > 0 ? wall : -wall) - from.x) / dir.x); if (dir.z) d = Math.min(d, ((dir.z > 0 ? end + 1 : near - 1) - from.z) / dir.z)
    const meet = (x, z, r) => { const dx = x - from.x, dz = z - from.z, a = dx * dir.x + dz * dir.z, off = Math.abs(dx * dir.z - dz * dir.x); if (a > 0 && off < r) d = Math.min(d, a - Math.sqrt(r * r - off * off)) }
    // Walls are boxes turned by yaw: where the line first enters one.
    for (const [x, z, w, h, yaw = 0] of map.walls ?? []) {
      const c = Math.cos(yaw), e = Math.sin(yaw), ox = from.x - x, oz = from.z - z, u = c * ox - e * oz, v = e * ox + c * oz, du = c * dir.x - e * dir.z || 1e-6, dv = e * dir.x + c * dir.z || 1e-6
      const a = Math.max(Math.min((-w - u) / du, (w - u) / du), Math.min((-h - v) / dv, (h - v) / dv)), b = Math.min(Math.max((-w - u) / du, (w - u) / du), Math.max((-h - v) / dv, (h - v) / dv)); if (b > a && a > .3) d = Math.min(d, a)
    }
    if (map.field || from.y < 1.35) for (const [x, z] of map.stones) meet(x, z, .95); if (!through && !ends) for (const f of foes) if (!f.out) meet(f.x, f.z, .62); return Math.max(.6, ends && !through ? Math.min(d, ends) : d)
  }
  const small = Math.sqrt(doc.gun.bore / .055)
  const blast = {
    // A chattering star, never twice the same, with jets from the ported brake.
    rotary(e, foes) {
      const m = v.muzzle, fat = e.heat > 0 && e.warm, k = fat ? .8 + .7 * e.heat : .75 + .45 * e.spin; warmTint.copy(hot).lerp(white, fat ? e.heat * .45 : .12)
      card(STAR, FACE, muzzle, { life: .045, wide: .40 * k * small * big, extra: fat ? 5 : 6, power: 1.2 * m, tint: warmTint })
      card(TONGUE, ALONG, muzzle, { axis: A.copy(aim).multiplyScalar((fat ? 1.25 : .85) * k * rnd(.75, 1.2) * big), tall: (fat ? .30 : .17) * k * big, life: fat ? .075 : .05, power: 1.15 * m, extra: fat ? 1.4 : .8, tint: warmTint })
      for (const s of [-1, 1]) card(TONGUE, ALONG, B.copy(muzzle).addScaledVector(aim, -.05), { axis: A.copy(side).multiplyScalar(s * .34 * k * rnd(.6, 1.2)).addScaledVector(aim, -.06).setY(rnd(-.12, .2)), tall: .075 * k, life: .04, power: .9 * m, extra: .6, tint: hot })
      // The suit stands between the player and this gun, so the glow has to spill
      // round it, and the round has to show on its way and where it stops.
      card(GLINT, FACE, muzzle, { life: .06, wide: 1.15 * k * big, extra: .5, roll: 0, power: .55 * m, tint: hot })
      const d = far(muzzle, aim, foes); streak(d, fat ? .075 : .060, 1.25 * v.tracer, 95, 3.4); smack(d, 95, fat ? .30 + .14 * e.heat : .26, v.tracer)
      if (fat) sparks(3 + 4 * e.heat, muzzle, aim, 7, .020, .34); else if (Math.random() < .35) sparks(2, muzzle, aim, 6)
      if (Math.random() < .3) steam(1, muzzle, aim, 1.4, .16, .7, .45)
    },
    // A cough: a fat ball of fire, a ring of smoke rolling off the rim, and a shove of dust.
    mortar() {
      const m = v.muzzle; card(STAR, FACE, muzzle, { life: .10, wide: .60 * big, extra: 3, power: .55 * m, tint: hot }); card(TONGUE, ALONG, muzzle, { axis: A.copy(aim).multiplyScalar(1.15 * big), tall: .46 * big, life: .13, power: .65 * m, extra: 1.6, tint: warmTint.copy(hot).lerp(white, .25) })
      card(RING, ACROSS, B.copy(muzzle).addScaledVector(aim, .08), { axis: aim, wide: .32 * big, grow: 1.1, life: .50, extra: 1, power: .45 * m, vel: A.copy(aim).multiplyScalar(2.6) }); card(RING, ACROSS, muzzle, { axis: aim, wide: .30 * big, grow: 1.4, life: .20, extra: 0, power: .6 * m, vel: A.copy(aim).multiplyScalar(5) })
      steam(14, muzzle, aim, 3.4, .30, 1.3, .8); steam(4, port, A.copy(up), 1.4, .2, .9, .6); sparks(16, muzzle, aim, 8, .028, .5)
    },
    // Two hard spears of light from twin barrels and a cross of gas from the brake.
    longgun(e, foes) {
      const m = v.muzzle, k = e.beat ? 1.35 : 1, l = e.lance ?? 0; warmTint.copy(hot).lerp(white, .15 + (e.beat ? .25 : 0))
      const gas = (long, tall, life) => { for (const s of [-1, 1]) card(TONGUE, ALONG, B.copy(muzzle).addScaledVector(aim, -.06), { axis: A.copy(side).multiplyScalar(s * long).addScaledVector(aim, -long * .35), tall, life, power: m, extra: .5, tint: hot }); card(TONGUE, ALONG, B, { axis: A.copy(up).multiplyScalar(long * .8).addScaledVector(aim, -long * .3), tall: tall * .8, life, power: .8 * m, extra: .5, tint: hot }) }
      if (!l) { card(TONGUE, ALONG, muzzle, { axis: A.copy(aim).multiplyScalar(1.25 * k * big), tall: .085 * k * big, life: .06, power: 1.3 * m, extra: .4, tint: warmTint }); card(STAR, FACE, muzzle, { life: .05, wide: .30 * k * big, extra: 4, power: 1.1 * m, tint: warmTint, roll: .785 }); gas(.36 * k, .06, .055); const d = far(muzzle, aim, foes); streak(d, e.beat ? .075 : .055, (e.beat ? 1.6 : 1.2) * v.tracer, 130, 4.2); smack(d, 130, e.beat ? .46 : .32, v.tracer); steam(2, muzzle, aim, 1.6, .13, .6, .4); return }
      // The big one: a line of light that stays a moment, curls apart and goes.
      const d = Math.min(34, far(muzzle, aim, foes, l > .9)), w = .10 + .26 * l; card(BEAM, ALONG, muzzle, { axis: A.copy(aim).multiplyScalar(d), tall: w * big, life: .22 + .40 * l, extra: .55 + .75 * l + (e.crest ? .35 : 0), power: v.tracer, tint: hot })
      for (let i = 0; i < 1 + 2 * l; i++) card(RING, ACROSS, B.copy(muzzle).addScaledVector(aim, .25 + i * i * .22 + i * .5), { axis: aim, wide: (.13 + .045 * i) * (1 + l), grow: 1.8, life: .20 + .05 * i, wait: i * .012, extra: 0, power: (1.5 - i * .16) * m })
      card(STAR, FACE, muzzle, { life: .10, wide: (.36 + .42 * l) * big, extra: 4, power: 1.25 * m, tint: warmTint, roll: .785 }); card(GLINT, FACE, muzzle, { life: .16, wide: .9 * l * big, extra: 1.6, roll: 0, power: 1.2 * m }); gas(.55 + .45 * l, .10, .12)
      for (let i = 0; i < 9 * l; i++) steam(1, B.copy(muzzle).addScaledVector(aim, .4 + i * d / 16), A.set(rnd(-1, 1), .4, rnd(-1, 1)), .35, .12, 1.1, .4); steam(6 * l, muzzle, aim, 2.4, .2, .9, .6); sparks(18 * l, B.copy(muzzle).addScaledVector(aim, d - .1), A.copy(aim).multiplyScalar(-1), 4, .026, .5)
    }
  }
  // Where a round stops: a small star on the armour or the stone, and chips thrown back.
  function smack(d, speed, wide, power) { if (power <= 0 || d > 30) return; B.copy(muzzle).addScaledVector(aim, d - .1); card(STAR, FACE, B, { wait: d / speed, life: .07, wide: wide * big, extra: 5, power: 1.1 * power, tint: warmTint.copy(hot).lerp(white, .45) }); sparks(2, B, A.copy(aim).multiplyScalar(-1).addScaledVector(up, .5), 3.5, .024, .35) }
  // A round you can follow: a short bright dash that covers the ground to d.
  function streak(d, wide, power, speed, length) { if (power <= 0) return; const o = card(TRACER, ALONG, muzzle, { axis: A.copy(aim).multiplyScalar(Math.min(length, d)), tall: wide * big, life: Math.max(.03, (d - Math.min(length, d)) / speed), power: 1.5 * power, tint: warmTint.copy(hot).lerp(white, .3) }); o.vel.copy(aim).multiplyScalar(speed) }

  // The pilgrimage relics keep their own colours against each class's fire.
  // They share the existing card and spark batches, even during chain kills.
  const brassLight = new T.Color(1, .37, .048), gold = new T.Color(1, .75, .26)
  const ghost = new T.Color(.044, 1, .63), bolt = new T.Color(.25, .40, 1.27), ice = new T.Color(.14, .76, 1)
  const swordTint = e => e.fusion === 'cinderchoir' ? hot : e.fusion === 'procession' ? gold : e.fusion === 'lastword' ? ice : ghost
  // The trail follows the simulation path through turns, including a
  // returning throw when the hero has dashed away from the launch point.
  const amethyst = new T.Color(.49, .105, 1.09), lilac = new T.Color(.66, .39, 1.12)
  const jade = new T.Color(.055, .91, .84), pearl = new T.Color(.53, 1.1, .92)
  const wheel = quiet(new T.InstancedMesh(sunwheel(), new T.MeshStandardMaterial({
    vertexColors: true, roughness: .28, metalness: .45, emissive: 0x9c4108
  }), 1))
  wheel.name = 'Sunblade'; wheel.visible = false
  const flight = new V(0, 0, -1), right = new V(), across = new V(), normal = new V(), delta = new V(), localZ = new V(0, 0, 1)
  function ribbon(tint, life, edge) {
    const samples = Array.from({ length: 24 }, () => ({ at: new V(), width: new V(), age: 0 }))
    let count = 0
    return {
      clear() { count = 0 },
      draw(dt, at, width) {
        for (let i = 0; i < count; i++) samples[i].age += dt / life
        while (count && samples[count - 1].age >= 1) count--
        if (at) {
          if (count && at.distanceToSquared(samples[0].at) > 16) count = 0
          if (!count || dt > 0) {
            samples.unshift(samples.pop())
            count = Math.min(count + 1, samples.length)
          }
          const head = samples[0]
          head.at.copy(at); head.width.copy(width); head.age = 0
        }
        for (let i = 1; i < count; i++) {
          const a = samples[i - 1], b = samples[i], w = a.width
          stamp(WAKE, STRIP, a.at, delta.subVectors(b.at, a.at), tint, w.x, w.y, w.z, a.age, b.age, edge, 1, b.width)
        }
      }
    }
  }
  const anchors = new Map(), bladeWake = ribbon(brassLight, .16, 1), cutWake = ribbon(jade, .17, -1)
  function actions(dt, p, foes, calm) {
    const g = p?.gravebind, b = p?.sunblade, dim = calm ? .32 : 1
    if (g) {
      const t = clamp(g.age / g.life), wind = t * t * t, lift = clamp(g.age * 6)
      stamp(SIGIL, ACROSS, A.set(g.x, .067, g.z), up, amethyst, g.r / .92, 0, 0, t, 0, 0, lift)
      keepLit(g.x, .74, g.z, amethyst, dim * (6 + 9 * wind), 6.6)
      for (let i = 0; i < 12; i++) {
        const angle = Math.PI * i / 6, dx = Math.cos(angle), dz = Math.sin(angle)
        const h = lift * (.72 + .76 * wind + .12 * Math.sin(angle * 3 + t * 7))
        A.set(g.x + dx * g.r, .05, g.z + dz * g.r)
        stamp(STAKE, ALONG, A, B.set(-dx * .15 * wind, h, -dz * .15 * wind), lilac, 0, .21, 0, t, 0, 1, lift)
      }
      // Fix each shackle to the paving where the enemy first stepped in.
      // The far end follows the chest, so a shove stretches the chains.
      for (const f of foes) if (f.snared && !f.out) {
        const anchor = anchors.get(f.i) ?? f, h = anchor.y ?? (f.tall ?? 1.16) * (f.size ?? 1)
        for (let i = 0; i < 3; i++) {
          const angle = (f.seed ?? 0) + i * Math.PI * 2 / 3, dx = Math.cos(angle) * h, dz = Math.sin(angle) * h
          A.set(anchor.x + dx, .05, anchor.z + dz)
          stamp(GLINT, FACE, A, up, lilac, .32, .16, 0, .26, 0, .62, dim)
          B.set(f.x + dx * .09, h * (1 + .1 * wind), f.z + dz * .09).sub(A)
          stamp(CHAIN, ALONG, A, B, amethyst, 0, .105, 0, t, i / 3, 1)
        }
      }
    }
    wheel.visible = !!b
    if (b) {
      // Face the near side of the same plane on both passes. Reversing
      // the flight vector at the turn must not flip the blade over.
      const bank = Math.sin(b.age * 7) * .34
      A.set(b.dx, 0, b.dz)
      if (b.returning && A.dot(flight) < 0) A.negate()
      flight.copy(A)
      right.set(-flight.z, bank, flight.x).normalize()
      normal.set(-flight.x * .61, .78, -flight.z * .61)
      across.crossVectors(normal, right).normalize(); normal.crossVectors(right, across)
      Q.setFromRotationMatrix(M.makeBasis(right, across, normal)).multiply(R.setFromAxisAngle(localZ, b.age * 21))
      // Clear the throwing shoulder, then settle into the swept hit path.
      // The lateral bias and lift together stay inside the .63 m hit radius.
      const release = 1 / (1 + (b.age / .24) ** 3)
      A.copy(b).addScaledVector(right, .53 * release)
      A.y = b.y + .22 * release + .29 * Math.sin(Math.PI * clamp(b.age / .81))
      wheel.setMatrixAt(0, M.compose(A, Q, S.setScalar(1))); wheel.instanceMatrix.needsUpdate = true
      bladeWake.draw(dt, A, B.copy(right).multiplyScalar(.68))
      B.set(.83, 0, 0).applyQuaternion(Q); C.set(0, .83, 0).applyQuaternion(Q)
      stamp(SUN, PLANE, A, B, brassLight, C.x, C.y, C.z, 0, 0, 1)
      stamp(GLINT, FACE, A, up, gold, 1.13, .67, bank, .41, 0, .88, dim)
      keepLit(A.x, A.y, A.z, brassLight, dim * (b.returning ? 14 : 10), 5.5)
    } else bladeWake.draw(dt)
    const t = p?.dashCut && p.clip === 'charge' ? p.time - (p.cutStart ?? 0) : 2
    if (t >= 0 && t < cutArc.recover) {
      const dx = Math.sin(p.dash), dz = Math.cos(p.dash), force = clamp((t - .02) * 18) * clamp((cutArc.recover - t) / (cutArc.recover - cutArc.end))
      const reach = (suitRadius(doc) + .25 + Math.min(2.4, p.cutBlow?.reach ?? 2.1)) / .85
      const angle = Math.PI / 2 - 1.44 + 2.94 * clamp((t - cutArc.wind) / (cutArc.end - cutArc.wind))
      // The moving front of the cut, banked down toward the left hip.
      right.set(dz, .24, -dx).normalize().multiplyScalar(reach)
      across.set(-dx, .035, -dz).multiplyScalar(reach)
      A.set(p.x, 1.11 * big, p.z)
      stamp(SWEEP, PLANE, A, right, jade, across.x, across.y, across.z, 1 - force, 0, angle + .13)
      cutWake.draw(dt, B.lerpVectors(heel, tip, .73), C.subVectors(tip, heel).multiplyScalar(.53))
      stamp(GLINT, FACE, tip, up, pearl, .93, .45, .28, 1 - force * .68, 0, 1.4, dim)
      keepLit(tip.x, tip.y, tip.z, jade, dim * force * 11, 4.4)
    } else cutWake.draw(dt)
    // Stay in the existing instanced weapon batch. Old patches cannot
    // displace the live blade, chains or stakes during a crowded fight.
    for (const patch of p?.fires ?? []) {
      const age = patch.age / 2.6, seed = patch.x * .79 + patch.z * .47
      stamp(EMBERS, ACROSS, A.set(patch.x, .059, patch.z), up, brassLight, patch.r / .88, 0, 0, age, seed, 1)
      if (patch.r > 2) {
        keepLit(patch.x, .7, patch.z, brassLight, dim * (1 - age) * 11, patch.r + 2)
        for (let j = 0; j < 12; j++) {
          const phase = age * 4 + j * .61
          const u = phase - Math.floor(phase), a = seed + j * 2.4
          const r = patch.r * (.28 + .56 * (j % 4) / 3)
          A.set(patch.x + Math.cos(a) * r, .05, patch.z + Math.sin(a) * r)
          stamp(TONGUE, ALONG, A, B.set(.13 * u, .38 + .82 * u, -.14), brassLight, 0, .26, 0, u, seed + j, 1, dim * .86)
        }
      }
    }
  }

  const later = []
  function flare(kind, lay, at, options) { card(kind, lay, at, options).tag = 'flare' }
  const reacts = {
    sunblade(e) {
      bladeWake.clear(); flight.set(e.dx, 0, e.dz)
      right.set(-e.dz, 0, e.dx)
      A.copy(e).addScaledVector(right, .53); A.y += .22
      bladeWake.draw(0, A, B.copy(right).multiplyScalar(.68))
      flare(GLINT, FACE, A, { tint: gold, life: .19, wide: 1.28, roll: .16 })
      flare(RING, ACROSS, A, { axis: flight, tint: brassLight, life: .26, wide: .8, grow: .35, extra: 0 })
      sparks(12, A, flight, 4, .022, .36)
    },
    sunhit(e) {
      const k = e.amplified ? 1.45 : 1
      flare(GLINT, FACE, e, { tint: gold, life: .19, wide: 1.63 * k, tall: .74 * k, roll: e.returning ? -.37 : .28 })
      flare(STAR, FACE, e, { tint: brassLight, life: .14, wide: .88 * k, extra: 6 })
      if (e.amplified) card(SEAL, ACROSS, e, { axis: B.set(.25, .88, .41), tint: lilac, life: .32, wide: 1.6 })
      sparks(14 * k, e, B.set(0, .27, 0), 6, .029, .46)
    },
    catch(e) {
      if (e.blocked) { sparks(24, e, up, 3, .027, .55); return }
      flare(GATHER, FACE, e, { tint: gold, life: .24, wide: 1.14, extra: .63 })
      flare(GLINT, FACE, e, { tint: gold, life: .16, wide: .85, extra: 1.14, wait: .079 })
    },
    gravebind(e) {
      anchors.clear()
      card(SEAL, ACROSS, A.set(e.x, .09, e.z), { axis: up, tint: amethyst, life: .41, wide: e.r / .93, power: .69 })
      flare(RING, ACROSS, A, { axis: up, tint: lilac, life: .39, wide: e.r, vel: B.set(0, .75, 0), power: .48, extra: 0 })
    },
    bound(e) {
      anchors.set(e.i, e)
      flare(GLINT, FACE, e, { tint: lilac, life: .23, wide: .79, extra: .8, roll: .79 })
      flare(RING, ACROSS, A.set(e.x, .1, e.z), { axis: up, tint: amethyst, life: .35, wide: .96, vel: B.set(0, 3.75, 0), extra: 0 })
    },
    gravebreak(e) {
      anchors.clear()
      // Pull the exact footprint of the field in to the point of collapse.
      card(SIGIL, ACROSS, A.set(e.x, .085, e.z), { axis: up, tint: amethyst, life: .28, wide: e.r / .92, grow: -.995, roll: 0, extra: -1 })
      card(SEAL, ACROSS, A, { axis: up, tint: lilac, life: .49, wide: e.r / .93, power: .56 })
      flare(GLINT, FACE, A.setY(.86), { tint: lilac, life: .32, wide: 2.36, tall: 3.32, roll: 0, wait: .11 })
      for (let i = 0; i < 12; i++) {
        const angle = i * Math.PI / 6, dx = Math.cos(angle), dz = Math.sin(angle)
        A.set(e.x + dx * e.r, .05, e.z + dz * e.r)
        card(ICE, ALONG, A, { axis: B.set(-dx * .58, rnd(1.15, 2.36), -dz * .58), tint: amethyst, life: .37, tall: .21, vel: C.set(-dx * 2, .57, -dz * 2) })
        flare(TRACER, ALONG, A, { axis: B.set(-dx * 1.7, .55, -dz * 1.7), tint: lilac, life: .28, tall: .15, vel: C.set(-dx * 11, .84, -dz * 11) })
      }
    },
    dashcut(e) {
      cutWake.clear()
      flare(GLINT, FACE, tip, { tint: pearl, life: .21, wide: 1.07, tall: .62, roll: .36 })
      flare(RING, ACROSS, e, { axis: B.set(-Math.sin(e.yaw), .2, -Math.cos(e.yaw)), tint: jade, life: .25, wide: 1.32, extra: 0, power: .66 })
    },
    cutHit(e) {
      flare(GLINT, FACE, e, { tint: pearl, life: .24, wide: 1.74, tall: .76, roll: .27, extra: 1.3 })
      B.set(-Math.cos(e.yaw), -.25, Math.sin(e.yaw))
      flare(TONGUE, ALONG, e, { axis: B.multiplyScalar(1.56), tint: jade, life: .19, tall: .18, extra: .72 })
      sparks(8, e, B, 3.3, .025, .43)
    },
    undertow(e) {
      const axis = A.subVectors(e.to, e)
      card(BEAM, ALONG, e, { axis, tint: brassLight, life: .28, tall: .20, extra: .6 })
      card(TRACER, ALONG, e, { axis: axis.multiplyScalar(.45), vel: B.copy(axis).multiplyScalar(6.4), tall: .09, tint: gold, life: .19 })
    },
    bellfall(e) {
      const tint = e.echo ? gold : brassLight, wide = e.radius / .93
      card(SEAL, ACROSS, e, { axis: up, tint, life: .59, wide, extra: 1, roll: 0 })
      card(RING, ACROSS, e, { axis: up, tint, life: .58, wide: wide * 1.03, power: .46, extra: 1.3 })
      if (e.delay) card(SEAL, ACROSS, e, { axis: up, tint: gold, life: e.delay, wide, extra: -1, power: .7 })
      for (let i = 0; i < 12; i++) {
        const angle = i * Math.PI / 6, dx = Math.cos(angle), dz = Math.sin(angle)
        A.set(e.x + dx * .7, e.y, e.z + dz * .7)
        const v = e.radius * 3.3
        card(TONGUE, ALONG, A, { axis: B.set(dx * .5, rnd(.42, .92), dz * .5), vel: C.set(dx * v, .3, dz * v), life: .26, tall: .27, tint, power: .78 })
        // The ground is mostly below the shoulder camera during a dash.
        // Carry the twelve rays up through the crowd at the wave front.
        card(TRACER, ALONG, A, { axis: B.set(dx * 1.02, rnd(.76, 1.55), dz * 1.02), vel: C.set(dx * v * .78, 1.8, dz * v * .78), tint: gold, tall: .125, life: .33, power: 1.75 })
        sparks(5, A, B.set(dx, .54, dz), 6.6, .039, .54)
      }
    },
    bloodrush(e) {
      card(RING, ACROSS, e, { axis: up, tint: gold, life: .34, wide: 1.25, vel: B.set(0, 3.4, 0), power: 1.5 })
      card(GATHER, FACE, e, { tint: gold, life: .22, wide: 1.55, extra: .75 })
    },
    requiem(e) {
      const tint = swordTint(e), close = e.fusion === 'procession'
      card(SWORD, ALONG, e, { axis: A.subVectors(e.to, e), track: e, tint, life: e.life, tall: .60, power: e.execution ? 1.3 : 1 })
      card(GLINT, FACE, e, { tint, life: .28, wide: close ? .54 : .93, extra: 1, roll: .79 })
      card(RING, ACROSS, e, { axis: A, tint, life: .27, wide: close ? .38 : .62, grow: .5, extra: 0 })
    },
    swordhit(e) {
      card(STAR, FACE, e, { tint: swordTint(e), life: .21, wide: 1.05, extra: 4, roll: .79 })
      card(GLINT, FACE, e, { tint: swordTint(e), life: .29, wide: 1.28, extra: .52 })
      sparks(11, e, up, 2, .03, .4)
    },
    stormglass(e) {
      const power = (e.jump ? 1.04 : 1.32) + .38 * e.power
      if (e.sky) {
        const target = e.jump ? e.to : e
        const top = e.jump ? e : B.set(e.x + .25, e.y + lightningHeight, e.z)
        card(ARC, ALONG, top, { axis: A.subVectors(target, top), tint: bolt, life: .25, tall: 1.06, extra: power })
      }
      if (!e.sky || !e.jump) card(ARC, ALONG, e, { axis: A.subVectors(e.to, e), tint: bolt, life: .22, tall: .52 + e.power * .16, extra: power })
      if (!e.jump) card(GLINT, FACE, e, { tint: bolt, life: .13, wide: .52, extra: .47, power: .7 })
      card(GLINT, FACE, e.to, { tint: ice, life: .15, wide: .58 + .32 * e.power, extra: .78, power })
    },
    coldfront(e) {
      card(SEAL, ACROSS, A.set(e.x, .08, e.z), { axis: up, tint: ice, life: .65, wide: e.radius / .93, extra: 1 })
      card(GLINT, FACE, e, { tint: ice, life: .38, wide: 1.35, extra: 1 })
      for (const at of e.caught) for (let i = 0; i < 5; i++) {
        const angle = i * 1.2566, dx = Math.sin(angle), dz = Math.cos(angle)
        A.set(at.x + dx * .3, .03, at.z + dz * .3)
        card(ICE, ALONG, A, { axis: B.set(dx * .28, rnd(.46, 1.14), dz * .28), tint: ice, life: 1.06, tall: .20, grow: .3, wait: i * .012 })
      }
    },
    shot(e, foes) {
      // A round leaves the barrel for the spot the rules say it hit, and stops there.
      const barrel = C2.copy(aim); ends = 0; met = !!e.met; if (e.to) { A.set(e.to.x, e.to.y, e.to.z).sub(muzzle); const d = A.length(); A.normalize(); if (A.dot(aim) > .2) { aim.copy(A); ends = d } }
      (blast[e.gun] ?? blast.rotary)(e, foes); flash = Math.max(flash, .35 + .65 * (e.power ?? .5))
      // The mortar throws its case out a moment later, once the breech has opened.
      aim.copy(barrel); ends = 0; if (e.gun === 'mortar') later.push(.26); else eject()
    },
    locked() { venting = 1.4; steam(10, pipe, A.copy(side).setY(1.2), 3, .24, .9, .9); card(RING, ACROSS, pipe, { axis: A.copy(side).multiplyScalar(.6).setY(1), wide: .16, grow: 2, life: .3, extra: 1 }) },
    // The wink: let go now.
    charged() { card(GLINT, FACE, muzzle, { life: .20, wide: .62 * big, extra: 2.2, roll: 0, power: 1.8, tint: warmTint.copy(hot).lerp(white, .3) }); card(RING, FACE, muzzle, { life: .24, wide: .20 * big, grow: 1.6, extra: 0, power: 1.4 }) },
    loaded() { card(GLINT, FACE, port, { life: .22, wide: .42, extra: 1.6, roll: 0, power: 1.4 }); steam(3, port, side, 1.5, .10, .5, .5) },
    onbeat() { card(RING, ACROSS, B.copy(muzzle).addScaledVector(aim, .12), { axis: aim, wide: .16 * big, grow: 1.6, life: .16, extra: 0, power: 1.4 }) },
    reloaded() { card(GLINT, FACE, port, { life: .2, wide: .34, extra: 1.2, roll: 0 }) },
    momentum(e) { if (e.n > 1) card(GLINT, FACE, tip, { life: .16, wide: .16 + .07 * e.n, extra: 1.4, power: .9 + .2 * e.n }) },
    vented(e) { const k = e.power; cuff = .10 + .30 * k; card(RING, ACROSS, tip, { axis: A.subVectors(tip, heel).normalize(), wide: .34 * big * (.6 + k), grow: 3.2 * k, life: .16 + .22 * k, extra: .7, power: .7 + 1.2 * k }); if (k > .4) { card(TONGUE, ALONG, heel, { axis: A.subVectors(tip, heel).multiplyScalar(1.6 + 1.6 * k), tall: .40 * k * big, life: .13, power: 1.3 * k, extra: 1.6, tint: warmTint.copy(hot).lerp(white, .3 * k) }); sparks(26 * k, tip, A.subVectors(tip, heel).normalize(), 9, .03, .6) } },
    stuck(e) { A.set(e.x, e.y, e.z); card(GLINT, FACE, A, { life: .12, wide: .34, extra: 1.2 }); sparks(8, A, up, 1.5, .02, .4) },
    shellhop(e) { A.set(e.x, e.y, e.z); sparks(5, A, up, 1, .018, .3); steam(2, A, up, .5, .16, .7, .5) }
  }
  let heard = [], flash = 0, venting = 0, vent = 0, wisp = 0, drip = 0, ring = 0, blade = 0, coil = 0, cuff = 0
  return {
    root, dress,
    hear(events) { for (const e of events) if (e.type in reacts) heard.push(e) },
    // Warden is already posed. The simulation supplies active techniques
    // in p, weapon heat in arms, and the bodies caught in Gravebind.
    update(dt, { warden, p, arms, clock, px, foes = [], calm = false }) {
      if (worn !== warden) dress(warden); points.material.uniforms.px.value = px; points.material.uniforms.clock.value = warmth.clock.value = clock
      const gun = warden.joints.gun, kind = doc.kit.gun; warden.muzzle.getWorldPosition(muzzle); aim.set(0, 0, -1).applyQuaternion(gun.getWorldQuaternion(turnTo)); side.set(-1, 0, 0).applyQuaternion(turnTo)
      port.set(-.13, .06, kind === 'longgun' ? -.05 : -.02); gun.localToWorld(port); pipe.set(-.16, .17, .05); gun.localToWorld(pipe); warden.tip.getWorldPosition(tip); warden.joints.blade.getWorldPosition(heel)
      const heat = arms?.heat ?? 0, locked = !!arms?.locked, charge = arms?.charge ?? 0, loaded = (arms?.loaded ?? 0) > 0, run = arms?.run ?? 0, e = heard; heard = []
      for (const x of e) reacts[x.type](x, foes, arms)
      for (let i = later.length; i--;) if ((later[i] -= dt) <= 0) { later.splice(i, 1); eject(); steam(3, port, side, 1.6, .12, .7, .6) }
      // Barrels take a while to warm and longer to cool.
      const want = locked ? 1 : kind === 'rotary' ? Math.max(heat * .95, (arms?.spin ?? 0) * .35) : kind === 'mortar' ? heat * .8 : heat * .55, b = warmth.barrel; b.value += (want - b.value) * (1 - Math.exp(-dt * (want > b.value ? 5 : .9)))
      coil += ((loaded ? 1 : charge) - coil) * (1 - Math.exp(-dt * 22)); warmth.wire.value = coil; warmth.coals.value = .75 + .9 * heat + .15 * Math.sin(clock * 5.3) * Math.sin(clock * 2.1)
      // The blade: momentum for the cleaver, banked heat for the fist, a loaded gun for the glaive.
      const edge = doc.kit.weapon === 'fist' ? heat * 1.15 : loaded ? .7 : run / 4; blade += (edge - blade) * (1 - Math.exp(-dt * (edge > blade ? 12 : 2.2))); warmth.blade.value = blade * 1.5
      if (blade > .45 && (drip -= dt) <= 0) { drip = .10 / blade; sparks(1, A.lerpVectors(heel, tip, rnd(.45, 1)), B.set(0, -.3, 0), .5, .020, .6) }
      // Charging draws light in to the muzzle, and winks when it is ready to let go.
      if (charge > .02 && (ring -= dt) <= 0) { ring = .05; card(GATHER, FACE, muzzle, { life: .16, wide: (.42 - .14 * charge) * big, extra: .35 + .75 * charge, power: .8 + .7 * charge }) }
      // Overheated: three pipes shriek until it cools. Hot barrels go on smoking after.
      if (locked && venting < 1) venting = 1; if (!locked) venting = Math.max(0, venting - dt * 3)
      if (venting > 0 && (vent -= dt) <= 0) { vent = .024; const k = locked ? .45 + .55 * heat : venting * .3; steam(3, pipe, A.copy(side).multiplyScalar(.55).addScaledVector(aim, -.45).setY(1), 5.2 * k, .15 + .10 * k, .8, k); steam(1, B.copy(muzzle).addScaledVector(aim, -rnd(.1, .7)), up, 1.1, .16, .9, .6 * k) }
      if (b.value > .35 && (wisp -= dt) <= 0) { wisp = .10 / b.value; steam(1, A.copy(muzzle).addScaledVector(aim, -rnd(0, .55)), up, .7, .09, 1.1, .32 * b.value) }
      if (cuff > 0) { cuff -= dt; steam(2, heel, A.set(rnd(-1, 1), .8, rnd(-1, 1)), 3.2, .2, .8, .75) }
      shells(dt, arms?.shells ?? []); lay(dt, foes, calm, p); metal.step(dt); if (metal.moving) brass.instanceMatrix.needsUpdate = true; const live = metal.live; cloud.setDrawRange(0, live); points.visible = live > 0; if (live) { stream.clearUpdateRanges(); stream.addUpdateRange(0, live * 8); stream.needsUpdate = true }
      // Fast guns light the floor as a steady glow that shivers, not as a strobe.
      flash = Math.max(0, flash - dt * (kind === 'longgun' ? 12 : 6.5)); A.copy(muzzle).addScaledVector(aim, .25); const steady = coil * 5 + b.value ** 3 * 3 + 0; keepLit(A.x, A.y, A.z, hot, (calm ? .4 : 1) * flash * (kind === 'mortar' ? 9 : kind === 'rotary' ? 15 : 20) + steady, 9)
      // A hot edge and a lit shell carry their light with them.
      if (blade > .3) { A.lerpVectors(heel, tip, .75); keepLit(A.x, A.y, A.z, hot, 7 * (blade - .2), 3.2) } for (const s of arms?.shells ?? []) keepLit(s.x, s.y + .1, s.z, hot, 6 + 8 * (s.hot ?? 0), 4)
      return { clink: metal.clink, barrel: b.value }
    },
    // A new run starts with a clean floor.
    clear() { metal.clear(); brass.instanceMatrix.needsUpdate = true; for (const o of pool) o.life = 0; wakes.clear(); anchors.clear(); wheel.visible = false; bladeWake.clear(); cutWake.clear(); heard = []; later.length = 0; venting = cuff = flash = 0 },
    // What is alive, for the tests and the curious.
    get count() { return { cards: cards.instanceCount, moving: metal.moving, puffs: metal.live } },
    dispose() { for (const m of made.splice(0)) m.dispose(); root.traverse(o => { o.geometry?.dispose(); o.material?.dispose() }); quad.dispose(); brass.dispose(); flying.dispose(); wheel.dispose(); if (worn) for (const n of ['barrels', 'blade', 'gun']) for (const o of worn.joints[n].children) if (o.userData.plain) o.material = o.userData.plain }
  }
}
