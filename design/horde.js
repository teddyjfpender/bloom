// The Cinderkin on screen. Blood poses the living and tumbles the dead
// (afterglow/studio/kin.blood) and hands back bone matrices; each build is one
// mesh drawn once for every body wearing it. A blade's plane is carried per
// bone, so a body really does part where it was cut.
import * as T from 'three'
import { forms, layers } from './forge.js'
import { jog, noise, surface } from './surface.js'
import { pathFragment, pathVertex, paths } from './trace.js'
export const builds = ['pilgrim', 'wick', 'warder', 'cantor', 'bearer', 'prior', 'vastling']
export const acts = ['roam', 'claw', 'pounce', 'slam', 'rush', 'throw', 'reel', 'sweep', 'roar', 'gripped', 'bash'], fates = ['alive', 'fall', 'part', 'burst', 'behead']
export const statures = { pilgrim: 1.16, wick: .96, warder: 1.24, cantor: 1.30, bearer: 1.62, prior: 2.30, vastling: 1.22 }
const FOES = 24, FOE = 36, ROWS = 56, ROW = 336, BONES = 20, HEAD = 20, STONES = HEAD + FOES * FOE, MARKS = STONES + 212, OUT = MARKS + FOES * 6, WORDS = OUT + ROWS * ROW + FOES * 286 + 32 * 404 + FOES * (51 + 404)
// What a foe can lose and live: an arm (it strikes with the other) or a leg (it crawls).
export const limbs = { rightArm: 1, leftArm: 2, rightLeg: 4, leftLeg: 8 }
export function createKin(code, half = 6, stones = [], walls = []) {
  const e = new WebAssembly.Instance(code).exports; e.__wasm_call_ctors?.()
  const base = e.blood_alloc(WORDS * 4, 16); if (!base) throw Error('Could not allocate the horde')
  const f = new Float32Array(e.memory.buffer, base, WORDS), u = new Uint32Array(e.memory.buffer, base, MARKS); f.fill(0); f[2] = half + .2
  // Tombs as [x, z, radius, height], so the thrown fetch up against them.
  // Tombs as the map lists them, x and z first. All are the same size to a body.
  const lay = (list, blocks = []) => {
    list.slice(0, 32).forEach(([x, z], i) => f.set([x, z, .95, 1.05], STONES + i * 4)); blocks.slice(0, 16).forEach(([x, z, w, d, yaw = 0], i) => f.set([x, z, w, d, yaw], STONES + 128 + i * 5))
    u[STONES + 208] = Math.min(32, list.length); u[STONES + 209] = Math.min(16, blocks.length)
  }
  lay(stones, walls)
  return {
    lay, rows: f.subarray(OUT, OUT + ROWS * ROW), first: b => u[4 + b], many: b => u[12 + b],
    head: i => f.subarray(MARKS + i * 6, MARKS + i * 6 + 3), hand: i => f.subarray(MARKS + i * 6 + 3, MARKS + i * 6 + 6),
    // Where a hand closes on one that is gripped.
    neck: i => f.subarray(MARKS + i * 6 + 3, MARKS + i * 6 + 6),
    // Forget the dead as well as the living.
    clear() { f.fill(0, HEAD, STONES); f.fill(0, MARKS); u[3] = 0; f[2] = half + .2 },
    // foe: kind, act, u, x, z, yaw, fwd, side, heat, rise, glow, seed, fresh, bare, blow [x, y, z], fell { fate, blow, plane [x, y, z, height] }.
    // Also hit { push [x, y, z], high 0..1, side -1..1 } and shy [x, z], used up here; and limp -1..1, lost (see limbs), down 1..0, which stay.
    // pull [x, y, z]: how far a hand has moved it from where the rules have it, in metres (grip.js).
    step(dt, foes) {
      if (foes.length > FOES) throw RangeError('Too many foes'); u[0] = foes.length; f[1] = dt
      foes.forEach((o, i) => {
        const at = HEAD + i * FOE, fell = o.fell, on = !o.out || !!fell; f[at] = on ? 1 : 0; if (!on) return
        const blow = fell?.blow ?? o.blow ?? [0, 0, 0], plane = fell?.plane ?? [0, 1, 0, 0]
        f.set([1, builds.indexOf(o.kind), acts.indexOf(o.act ?? 'roam'), fell ? fates.indexOf(fell.fate) : 0, o.x + (o.pull?.[0] ?? 0), o.z + (o.pull?.[2] ?? 0), o.yaw, (o.size ?? 1) * statures[o.kind], o.u ?? 0, o.fwd ?? 0, o.side ?? 0, o.fresh ? 1 : 0, o.heat ?? .3, o.rise ?? 0, o.glow ?? 0, o.seed ?? i, blow[0], blow[1], blow[2], o.bare ? 1 : 0, ...plane, ...(o.hit?.push ?? [0, 0, 0]), o.hit ? o.hit.high ?? .74 : 0, o.hit?.side ?? 0, o.limp ?? 0, o.lost ?? 0, o.down ?? 0, o.shy?.[0] ?? 0, o.shy?.[1] ?? 0, o.act === 'roar' ? o.move?.show ?? o.show ?? 0 : o.act === 'gripped' ? o.pull?.[1] ?? 0 : 0, o.phase ?? 1], at)
        o.fresh = false; o.fell = o.hit = o.shy = null; if (o.blow) o.blow = [0, 0, 0]
      })
      e.kin(base)
    }
  }
}
// Bones in the order Blood writes them; limbs are cast once and mirrored. Each
// piece is [form, bone, variant, part, mirrored, choice]. Hands close round a
// burden. dye, hide: cloth and skin. mail: how much of the cloth is ringed iron.
// gilt: how much gold is left on the iron.
const suits = {
  pilgrim: { body: 0, limb: 0, skull: 0, jaw: 0, robe: 0, heads: true, dye: 0x857b72, hide: 0x46342c },
  wick: { body: 3, limb: 0, skull: 5, jaw: 5, robe: 0, dye: 0x6b4030, hide: 0x55301f },
  warder: { body: 0, limb: 0, skull: 2, robe: 0, burden: 0, grip: 1, mail: 1, dye: 0x5a5a60, hide: 0x40322c },
  cantor: { body: 0, limb: 0, skull: 1, jaw: 1, robe: 0, cowl: true, burden: 1, grip: 1, gilt: .7, dye: 0x7c2a22, hide: 0x4a2c26 },
  bearer: { body: 1, limb: 1, skull: 6, robe: 1, burden: 2, grip: 2, dye: 0x6e5a40, hide: 0x5a3626 },
  prior: { body: 4, limb: 1, skull: 3, jaw: 3, robe: 4, burden: 3, grip: 2, gilt: 1, dye: 0x4a2030, hide: 0x3c2620 },
  vastling: { body: 2, limb: 2, skull: 4, dye: 0x1d2b33, hide: 0x24353c, hot: 0x25e6c2 }
}
const used = ['plate', 'under', 'steel', 'bone', 'ember', 'glass'] // here plate is cloth, under is skin and glass is membrane
// Grain in metres by form, part and material. Folds, hands and faces need a
// fine one; broad flesh and anything under cloth does not.
const grain = {
  husk: { plate: .0190, under: .0200, steel: .0170, bone: .0165, ember: .030 }, skull: { under: .0190, steel: .0165, bone: .0115, ember: .0125 }, skull1: { bone: .0125 },
  skull2: { plate: .0145 }, skull3: { plate: .0145 }, skull4: { plate: .0145 },
  loin: { plate: .0190, under: .026, steel: .0190 }, loin1: { plate: .0165, steel: .018 }, loin2: { plate: .0170 }, arm: { plate: .0160, under: .0190, steel: .020, bone: .021 },
  claw: { plate: .0155, under: .0170, steel: .019, bone: .015 }, claw1: { under: .021, bone: .0128 }, claw2: { under: .021, bone: .0128 }, thew: { under: .0205, steel: .019, bone: .019 },
  shank: { plate: .0165, under: .0180, steel: .018, bone: .018 }, shank1: { under: .021, bone: .0145 }, burden: { under: .021, steel: .0195, bone: .030, ember: .024 }, burden1: { under: .019, bone: .015 }, burden2: { under: .017, bone: .015 }
}
// Exceptions, by form, part and kind: slabs and flames look the same far
// coarser, and a Vastling is all blades and thin skin.
const plain = { 'burden@0': { steel: .025, bone: .040 }, 'skull@5': { ember: .018 }, 'skull@4': { under: .0140, bone: .0105, glass: .0125 }, 'skull1@4': { under: .0135, bone: .0098, glass: .0125 }, 'skull@3': { ember: .0145 }, 'husk@2': { under: .0165, bone: .0135, glass: .0125, ember: .030 }, 'shank@2': { under: .0165, bone: .016, glass: .0125 }, 'claw@2': { under: .0165, bone: .016, glass: .0125 }, 'husk@4': { plate: .0215, under: .026, steel: .0200 }, 'husk@1': { plate: .0215 } }
const grainOf = (form, part, kind) => ({ ...grain[form + (part || '')] ?? grain[form], ...plain[form + (part || '') + '@' + kind] })
// Choices: 1 to 3 are the heads, of which each body wears one; a body has each
// of the rest or goes without.
const pieces = s => {
  const beast = s.limb === 2, list = [['loin', 0, s.body === 3 ? 0 : s.body, 0], ['husk', 1, s.body, 0], ['skull', 2, s.skull, 0]]
  for (const [form, bone, end] of [['arm', 3], ['claw', 4, 14], ['thew', 7], ['shank', 8, 12]]) for (const side of [0, 1]) {
    list.push([form, bone + side * 2, s.limb, 0, !!side, 0, 4 + side + 2 * ['arm', 'claw', 'thew', 'shank'].indexOf(form)]); if (end) list.push([form, end + side, s.limb, form === 'claw' && !beast && (side ? s.grip === 2 : s.grip) ? 2 : 1, !!side])
  }
  if (beast) list.push(['skull', 16, 4, 1], ['skull', 19, 4, 1, true], ['burden', 11, 4, 0], ['burden', 17, 4, 1], ['burden', 18, 4, 2])
  else {
    list.push(['loin', 17, s.robe, 1], ['loin', 18, s.robe, 2]); if (s.jaw !== undefined) list.push(['skull', 16, s.jaw, 1, false, s.heads ? 12 : 0]); if (s.burden !== undefined) list.push(['burden', 11, s.burden, 0])
    if (s.heads) for (const n of [1, 2, 3]) list.push(['skull', 2, 0, n + 1, false, n]); else if (s.cowl) list.push(['skull', 2, 0, 2])
  }
  return list
}
const request = (form, layer, a, b) => ({ form: forms[form], layer: layers.indexOf(layer), voxel: grainOf(form, b, a)[layer], a, b, c: 0 })
// Rags on an arm or leg may be missing; the limb under them never is.
const wanted = s => pieces(s).flatMap(([form, bone, a, b, mirror, choice = 0, rag = 0]) => used.filter(l => grainOf(form, b, a)[l]).map(l => ({ r: request(form, l, a, b), bone, mirror, choice: l === 'plate' && rag ? rag : choice, layer: layers.indexOf(l) })))
export const foeCastings = () => { const seen = new Map(); for (const s of Object.values(suits)) for (const { r } of wanted(s)) seen.set(JSON.stringify(r), r); return [...seen.values()] }
// One body, near, middling and far: three lists of triangles over one set of points.
function sew(foundry, suit) {
  const parts = [], lists = ['index', 'lean', 'far']; let v = 0
  for (const { r, ...rest } of wanted(suit)) { const g = foundry.take(r); if (!g) continue; parts.push({ g, ...rest }); v += g.attributes.position.count }
  const position = new Float32Array(v * 3), normal = new Int8Array(v * 4), wear = new Uint8Array(v * 2), made = new Uint8Array(v * 4), order = lists.map(() => []); let at = 0
  for (const { g, bone, mirror, layer, choice } of parts) {
    const p = g.attributes.position.array, q = g.attributes.normal.array, w = g.attributes.wear.array, c = p.length / 3
    position.set(p, at * 3); normal.set(q, at * 4); wear.set(w, at * 2); for (let j = 0; j < c; j++) { made.set([bone, layer, choice, q[j * 4 + 3]], (at + j) * 4); if (mirror) { position[(at + j) * 3] *= -1; normal[(at + j) * 4] *= -1 } }
    // The forge knows how shut in each point is; what nothing can see is left out.
    lists.forEach((name, n) => { const k = n ? g.userData[name] ?? g.index.array : g.index.array, out = order[n]; for (let j = 0; j < k.length; j += 3) { const a = k[j], b = k[j + (mirror ? 2 : 1)], d = k[j + (mirror ? 1 : 2)]; if (w[a * 2] + w[b * 2] + w[d * 2] < 6) continue; out.push(at + a, at + b, at + d) } }); at += c
  }
  const shared = { position: new T.BufferAttribute(position, 3), normal: new T.BufferAttribute(normal, 4, true), wear: new T.BufferAttribute(wear, 2, true), made: new T.BufferAttribute(made, 4) }
  return order.map(list => { const g = new T.InstancedBufferGeometry(); g.instanceCount = 0; for (const k in shared) g.setAttribute(k, shared[k]); g.setIndex(new T.BufferAttribute(v < 65536 ? Uint16Array.from(list) : Uint32Array.from(list), 1)); return g })
}
// A row of the bone texture is 80 texels of bones, then: 80 heat, glow, fade and
// cool; 81 the seed; 82 and 83 which rows each level of detail draws, and how
// far each has faded into the next.
const FLAMES = 5, burns = { pilgrim: .35, wick: 1.5, warder: .3, cantor: 1, bearer: .7, prior: 1.6, vastling: .4 }
const LEVELS = 4, near = 7.2, middle = 15, band = .9
const dice = 'float dice(float seed,float n){ return fract(sin(seed*12.9898+n*78.233+.37)*4375.85); }'
const skin = { head: `attribute vec4 made; uniform highp sampler2D bones; uniform int base,level; varying float vCut,vFade,vPart,vBlend; varying vec3 vOwn; flat varying float vSeed;
  ${dice}
  ivec2 lot; vec4 texel(int x){ return texelFetch(bones,ivec2(x,lot.x),0); }
  void draw(){ vec4 a=texelFetch(bones,ivec2(82+level/2,base+gl_InstanceID),0); vec2 b=level%2==0?a.xy:a.zw; lot=ivec2(int(b.x+.5),0); vBlend=b.y; }
  // No two bodies are cut alike: girth, hang of the cloth and set of the cowl.
  vec3 shaped(vec3 p,float seed,int bone,float kind){ float a=dice(seed,21.)-.5,b=dice(seed,22.)-.5,c=dice(seed,23.)-.5;
    if(bone>2&&bone<11){ p.xz*=1.+.22*a; } if(kind<.5&&bone==1){ float fall=max(0.,.36-p.y); p.y-=fall*(.42*b+.05); p.y+=.10*c*p.x; p.xz*=1.+.10*a; }
    if(kind<.5&&bone==2){ float up=max(0.,p.y-.14); p.z-=up*up*(1.4+4.5*b); p.y+=up*.55*c; p.x*=1.+.16*a; } if(kind<.5&&bone>16&&bone<19){ p.y*=1.+.34*c; p.x*=1.+.16*b; } return p; }\n`,
  place: `int j=int(made.x+.5)*4; vec4 rx=texel(j),ry=texel(j+1),rz=texel(j+2),plane=texel(j+3),state=texel(${BONES * 4}); vec4 own=vec4(mix(shaped(transformed,vSeed,int(made.x+.5),made.y),transformed,alien),1.); vOwn=own.xyz;
    vCut=dot(plane,own); vPart=dot(plane.xyz,plane.xyz)>0.?1.:0.; vFade=state.z; transformed=vec3(dot(rx,own),dot(ry,own),dot(rz,own)); if(plane.w<-.5&&vPart<.5) transformed=vec3(0.,-60.,0.);
    if(made.z>.5&&(made.z<3.5?floor(dice(vSeed,11.)*2.999)!=made.z-1.:dice(vSeed,made.z)>.68)) transformed=vec3(0.,-60.,0.);\n` }
// Bodies cross from one level of detail to the next through a screen of dots.
const blend = `if(vBlend!=0.){ vec2 c=floor(mod(gl_FragCoord.xy+jog,4.)),d=floor(c*.5),e=mod(c,2.); float o=(4.*mod(2.*e.x+3.*e.y,4.)+mod(2.*d.x+3.*d.y,4.)+.5)/16.; if(vBlend>0.?o<vBlend:o>=-vBlend) discard; }\n`
const gone = 'if(vCut<0.||vFade>0.&&fbm(vAt*11.)*1.15<vFade) discard;'
// Fire has eaten holes in the cloth. burnt runs from 0 to 1 at the lip of one.
const holes = `float burnt=0.; if(vLayer<.5&&mail<.5){ vec3 h=vAt*vec3(13.,8.5,13.); float bite=fbm(h); if(bite>.50) bite+=.10*n31(vAt*70.); bite-=.07*step(.9,gilt); burnt=smoothstep(.640,.755,bite); if(bite>.755) discard; }\n`
// Light the body makes or lets through, and the edge that lifts it off the dark.
const glow = `{ vec3 q=vAt,V=normalize(vViewPosition),N=normalize(vNormal); bool ember=vLayer>4.5&&vLayer<5.5,skinned=vLayer>1.5&&vLayer<2.5,lip=vPart>.5&&vCut<.016||burnt>.8;
    // Noise is the dear part of this, so each kind of matter works out only its own.
    float coal=ember||lip?.40+1.1*fbm(q*26.+vec3(0.,-clock*.5,0.)):0.,wide=length(fwidth(q))*8.;
    float beat=.86+.14*sin(clock*7.+vSeed*3.)*sin(clock*11.3+vSeed); vec3 fire=mix(hot,mix(vec3(1.,.72,.32),vec3(.75,1.,.92),alien),smoothstep(.85,1.3,coal));
    if(ember) totalEmissiveRadiance+=fire*coal*mix(.05,1.,smoothstep(.40,.56,fbm(q*15.+2.))*mix(1.,cavity,.5))*(1.3+4.6*vHeat);
    else if(skinned){ float where=smoothstep(.58,.70,fbm(q*3.6+1.)); if(where>0.) totalEmissiveRadiance+=hot*smoothstep(.020,.0,abs(fbm(q*8.+4.)-.5))*where*min(1.,.030/max(wide,.0001))*(.04+2.4*vHeat*vHeat+.25*vHeat); }
    if(burnt>.8) totalEmissiveRadiance+=hot*smoothstep(.80,1.,burnt)*(.12+1.6*vHeat*vHeat)*coal;
    // Its own coals light the folds and bones around them; so do its neighbours'.
    vec3 warmth=hot*vLit*vLit*beat*(1.6+5.*vHeat+4.5*max(0.,vGlow)); for(int i=0;i<${FLAMES};i++){ vec3 to=flames[i].xyz-vGround; float d=dot(to,to); if(d<9.) warmth+=hot*flames[i].w*1.5*max(0.,.35+.65*dot(normalize(vUp)*faceDirection,to/sqrt(d+1e-4)))/(1.+2.6*d)*smoothstep(.05,.5,d)*smoothstep(9.,4.,d); }
    totalEmissiveRadiance+=(diffuseColor.rgb*.9+.012)*warmth*mix(.35,1.,cavity);
    float face=abs(dot(N,V)),rim=pow(1.-face,2.6);
    #if NUM_DIR_LIGHTS > 1
      // Skin and web let the sun through from behind.
      if(vLayer>6.5){ float back=max(0.,-dot(N*faceDirection,directionalLights[0].direction)),side=max(0.,-dot(N*faceDirection,directionalLights[1].direction)); float net=smoothstep(.045,.0,abs(fbm(q*13.)-.5)); totalEmissiveRadiance+=mix(mix(vec3(.17,.40,.33),vec3(.36,.12,.17),smoothstep(.42,.62,fbm(q*5.))),vec3(.20,.03,.05),net)*(.05+.16*back*directionalLights[0].color+.14*side*directionalLights[1].color)*(1.-.45*net)+hot*(.020+.10*vHeat)*(1.-net); }
      float behind=smoothstep(-.2,.9,-dot(V,directionalLights[0].direction)); vec3 edge=mix(vec3(.26,.38,.52)*hour,directionalLights[1].color*.22+directionalLights[0].color*.05,.35+.5*behind);
      totalEmissiveRadiance+=edge*rim*(.30+.70*clamp(vUp.y*faceDirection*.6+.5,0.,1.))*mix(.35,1.,cavity)*(vLayer>4.5&&vLayer<5.5?0.:1.5)*(1.-.75*vDead);
    #endif
    // Off its balance, a body burns from the inside: its own coals flare and light
    // the ribs and arms, with a thin edge on skin and bone. Cloth has too many
    // folds to carry an edge, so it only catches the light.
    rim=pow(1.-face,3.); float drum_=.78+.22*sin(clock*9.4+vSeed); totalEmissiveRadiance+=(vGlow>0.?vec3(1.,.40,.085):vec3(1.,.10,.04))*abs(vGlow)*(min(.8,rim*1.5)*(vLayer<.5?.22:vLayer>4.5?.0:2.)*(vGlow>0.?drum_:1.)+(vGlow>0.?(.055+dot(diffuseColor.rgb,vec3(1.1)))*(1.6*vLit+.45)*mix(.4,1.,cavity)*drum_*3.4:0.));
    // Far off, the sky behind the hall edges them and lifts their cloth off the haze.
    { float off_=smoothstep(2.5,13.,vViewPosition.z)*(1.-.8*vDead); totalEmissiveRadiance+=off_*hour*(vec3(.20,.29,.40)*pow(1.-face,2.)*.85*mix(.4,1.,cavity)*(vLayer>4.5&&vLayer<5.5?0.:1.)+(diffuseColor.rgb+.014)*vec3(.22,.26,.32)); }
    // A fresh cut is white-hot at the lip, and the heat runs a hand's breadth into the body. It dulls to red, then goes out.
    if(vPart>.5){ float left=pow(vCool,.42),lip_=smoothstep(.010+.012*left,.0,vCut),soak=smoothstep(.02+.15*left,.0,vCut); totalEmissiveRadiance+=mix(hot*vec3(.8,.45,.35),mix(hot,mix(vec3(1.,.74,.36),vec3(.75,1.,.92),alien),left),left)*(lip_*(.12+4.2*left*left)+soak*soak*left*left*.75)*coal; } if(vFade>0.) totalEmissiveRadiance+=hot*4.*smoothstep(.14,.0,fbm(q*11.)*1.15-vFade); }`
// Where the blade went through, the body is solid: the picture there is worked
// out on the cutting plane itself, not on the far wall of the skin.
const inside = `if(vPart>.5&&!gl_FrontFacing){ vec3 way=vOwn-vEye,P=vEye-way*(dot(vPlane.xyz,vEye)+vPlane.w)/dot(vPlane.xyz,way),m=P+vShift; bool limb=vBone>2.5&&vBone<15.5; float r=length(P.xz),grit=fbm(m*46.),strand=fbm(vec3(m.x*60.,m.y*60.,m.z*60.));
    vec3 meat=mix(vec3(.115,.030,.022),vec3(.040,.014,.012),smoothstep(.35,.65,fbm(m*22.)))*(.6+.9*strand); vec3 fat=vec3(.30,.19,.12);
    float seam=smoothstep(.030,.0,abs(fbm(m*15.+3.)-.5)); meat=mix(meat,fat*.55,seam*.6); float bony=0.,glowing=0.;
    if(vLayer>4.5) glowing=1.; else if(vLayer>3.5) bony=1.; else if(vLayer>2.5) meat=vec3(.20,.19,.18)*(.6+.6*grit); else if(vLayer<.5) meat=vec3(.030,.024,.020)*(.5+grit);
    else if(limb){ bony=smoothstep(.0215,.0185,r+.004*(grit-.5)); glowing=smoothstep(.0105,.0060,r); }
    else if(vBone<1.5){ vec2 c=P.xz-vec2(0.,vBone<.5?-.01:.02+.13*clamp((P.y-.02)*1.7,0.,1.)); float d=length(c*vec2(.8,1.)),a=atan(c.x,c.y); bony=max(smoothstep(.031,.026,length(c+vec2(0.,.092))),smoothstep(.0125,.0095,length(vec2(d-.128,(fract(a*1.9)-.5)*.066)))); glowing=smoothstep(.075,.035,d+.03*(grit-.5)); }
    if(alien>.5){ meat=mix(vec3(.055,.105,.105),vec3(.17,.20,.165),seam)*(.55+.9*strand); fat=vec3(.35,.44,.38); }
    vec3 c=mix(meat,mix(vec3(.50,.41,.30),vec3(.13,.05,.03),smoothstep(.45,.75,grit)),bony); c=mix(c,vec3(.012),smoothstep(.030,.0,vCutEdge)*.6);
    float lit=.42+.9*max(0.,dot(normalize(vFace),directionalLights[0].direction)); vec3 light=ambientLightColor+vec3(.55,.60,.70)*.55; c*=light+directionalLights[0].color*lit*.30;
    float wet=pow(max(0.,dot(normalize(vFace+.35*(vec3(grit,strand,grit)-.5)),normalize(directionalLights[0].direction+normalize(vViewPosition)))),40.); c+=directionalLights[0].color*wet*.10*(1.-bony);
    float vein=smoothstep(.045,.0,abs(fbm(m*19.+7.)-.5)); vec3 fire=mix(hot,mix(vec3(1.,.70,.28),vec3(.7,1.,.9),alien),.35+.5*grit); c+=fire*(glowing*(.35+3.2*vHeat)*(.5+grit)+vein*(1.-bony)*(.04+1.1*vHeat*vHeat)); float left=pow(vCool,.42); c+=mix(hot*vec3(.7,.3,.2),fire,left)*left*left*(.25+1.5*smoothstep(.055,.0,vCutEdge)+.7*vein+.5*grit); gl_FragColor=vec4(c,1.); }`
// Whoever stands between the camera and the suit thins to a screen of dots, so
// the fight behind them can be read. Their outline and their glow stay whole,
// until they are so near the lens that even an outline hides the fight.
// hero: where the suit is on the glass, and how far off.
const thin = `if(hero.z>0.){ float front=vViewPosition.z,gap=hero.z-front,off=length((-vViewPosition.xy/front-hero.xy)*vec2(1.,.72))*hero.z;
  float k=max(smoothstep(1.85,1.0,off)*smoothstep(.75,1.5,gap),smoothstep(1.7,.9,front)),gone=smoothstep(1.75,1.05,front); if(gone>0.||k>0.&&abs(dot(normalize(vNormal),normalize(vViewPosition)))>.30){ vec2 c=floor(mod(gl_FragCoord.xy+jog,4.)),d=floor(c*.5),e=mod(c,2.); float order=(4.*mod(2.*e.x+3.*e.y,4.)+mod(2.*d.x+3.*d.y,4.)+.5)/16.; if(order<max(k*.86,gone)) discard; } }`
const SHADES = 4
// Where the ones outside come up to the wall: which side, and how far along it.
// Each side is [which way is out, x and z; how far out the wall is; where it starts].
const RIM = 1.18, sides = { west: [-1, 0, 16.5, 0], east: [1, 0, 16.5, 0], north: [0, -1, 28.4, 0], south: [0, 1, 23.4, 0], gate: [0, 1, 36, 0] }
const throng = [...[-22, -19.6, -17.8, -14.4, -12.6, -9.7, -7.4, -3.2, -1.5].map(z => ['west', z]), ...[-21, -18.2, -15.6, 9.6, 12, 14.7].map(z => ['east', z]), ...[-13, -10.6, -7.6, 7.2, 9.4, 12.6].map(x => ['north', x]), ...[-13.2, -11, 11.4, 13.4].map(x => ['south', x]), ...[0, 1, 2, 3, 4].map(() => ['gate', 0])].filter((_, i) => i % 5 !== 3)
export function createHorde(code, foundry, { half = 6, ember = 0xff5a1c, stones = [], walls = [] } = {}) {
  const root = new T.Group(), kin = createKin(code, half, stones, walls), hot = new T.Color(ember); root.name = 'cinderkin'; const hero = { value: new T.Vector3() }, hour = { value: new T.Color(1, 1, 1) }
  const bones = new T.DataTexture(kin.rows, ROW / 4, ROWS, T.RGBAFormat, T.FloatType); bones.needsUpdate = true
  const flames = { value: Array.from({ length: FLAMES }, () => new T.Vector4()) }
  // Cloth, skin and coals, all in one shader; own says whose.
  function tailor(own) {
    const m = surface('kin', { color: 0xffffff, roughness: .9, wear: 1, side: T.DoubleSide }), dress = m.onBeforeCompile
    m.onBeforeCompile = s => {
      dress(s); Object.assign(s.uniforms, own)
      s.vertexShader = skin.head + 'uniform float alien; varying float vLayer,vHeat,vGlow,vLit,vHood,vCool,vDead; uniform float cowled; flat varying float vBone; flat varying vec3 vShift,vEye,vFace; flat varying vec4 vPlane;\n' + s.vertexShader.replace('vAt=position;', 'vAt=position+vShift;').replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        draw(); vSeed=texel(${BONES * 4 + 1}).x; { int j=int(made.x+.5)*4; objectNormal=normalize(vec3(dot(texel(j).xyz,objectNormal),dot(texel(j+1).xyz,objectNormal),dot(texel(j+2).xyz,objectNormal))); }`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + skin.place + `vLayer=made.y; vHeat=state.x; vGlow=state.y; vCool=state.w; vDead=texel(${BONES * 4 + 1}).z; vLit=made.w/127.; vBone=made.x; vHood=made.x==2.&&made.y==4.&&(cowled>1.5||cowled>.5&&dice(vSeed,11.)*2.999<1.)?smoothstep(.045,.105,abs(position.x)+max(0.,position.y-.135)*.9+max(0.,.10-position.z)*.6):0.; vShift=vec3(dice(vSeed,31.),dice(vSeed,32.),dice(vSeed,33.))*7.; vPlane=plane;
          { vec3 far=cameraPosition-vec3(rx.w,ry.w,rz.w); vEye=(rx.xyz*far.x+ry.xyz*far.y+rz.xyz*far.z)/max(1e-6,dot(rx.xyz,rx.xyz)); vFace=-(viewMatrix*vec4(dot(rx.xyz,plane.xyz),dot(ry.xyz,plane.xyz),dot(rz.xyz,plane.xyz),0.)).xyz; }`)
      s.fragmentShader = `varying float vCut,vFade,vPart,vBlend,vLayer,vHeat,vGlow,vLit,vHood,vCool,vDead; varying vec3 vOwn; flat varying float vBone,vSeed; flat varying vec3 vShift,vEye,vFace; flat varying vec4 vPlane; uniform vec3 hot,hero,dye,hide,hour; uniform vec2 jog; uniform float alien,mail,gilt; uniform vec4 flames[${FLAMES}];
        #define vCutEdge vCut\n${dice}\n` + s.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + gone + thin + blend + holes)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + glow).replace('#include <opaque_fragment>', '#include <opaque_fragment>\n' + inside)
    }
    m.customProgramCacheKey = () => 'forge-kin'; return m
  }
  const bodies = builds.map(name => {
    const suit = suits[name], shared = { hero, hour, jog, bones: { value: bones }, base: { value: 0 }, hot: { value: suit.hot ? new T.Color(suit.hot) : hot }, alien: { value: suit.hot ? 1 : 0 }, dye: { value: new T.Color(suit.dye) }, hide: { value: new T.Color(suit.hide) }, mail: { value: suit.mail ?? 0 }, gilt: { value: suit.gilt ?? 0 }, cowled: { value: suit.heads ? 1 : suit.cowl ? 2 : 0 }, flames }
    const forms = sew(foundry, suit), levels = Array.from({ length: LEVELS }, (_, level) => {
      const own = { ...shared, level: { value: level } }, shade = level === LEVELS - 1
      const m = tailor(own)
      const mesh = new T.Mesh(forms[Math.min(level, 2)], m); if (shade) mesh.geometry = forms[2].clone()
      const d = new T.MeshDepthMaterial({ side: T.DoubleSide }); d.onBeforeCompile = s => { Object.assign(s.uniforms, own); s.vertexShader = skin.head + 'uniform float alien; varying vec3 vAt;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\ndraw(); vSeed=texel(${BONES * 4 + 1}).x;\n` + skin.place + 'vAt=position;'); s.fragmentShader = 'varying float vCut,vFade,vPart; varying vec3 vAt;\n' + noise.replace(/vec3 bump.*\n/, '') + s.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + gone) }; d.customProgramCacheKey = () => 'forge-kin-depth'
      mesh.customDepthMaterial = d; mesh.castShadow = shade; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.raycast = () => {}; if (shade) mesh.layers.set(1)
      mesh.onBeforeRender = (gl, scene, camera) => sift(gl, camera); mesh.onBeforeShadow = (gl, object, camera) => sift(gl, camera)
      mesh.name = name; mesh.userData = level ? {} : { part: name, joint: 'target', material: 'kin', settings: [], source: 'design/forge/kin.blood' }; root.add(mesh); return { mesh, m, d }
    })
    return { mesh: levels[0].mesh, base: shared.base, levels, own: shared }
  })
  // Before anything is drawn, share the bodies in view out between the levels of
  // detail by how large they stand on the glass. Shadows come from the leanest.
  const frustum = new T.Frustum(), lens = new T.Matrix4(), ball = new T.Sphere(); let sifted = -1
  function sift(gl, camera) {
    if (gl.info.render.frame === sifted || !builds.some((_, b) => kin.many(b))) return; sifted = gl.info.render.frame
    frustum.setFromProjectionMatrix(lens.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); const zoom = 1.96 / camera.projectionMatrix.elements[5], rows = kin.rows
    bodies.forEach(({ levels }, b) => {
      const first = kin.first(b), count = [0, 0, 0, 0], big = statures[builds[b]] / 1.16, put = (level, row, fade) => { const at = (first + count[level]++) * ROW + 328 + level * 2; rows[at] = row; rows[at + 1] = fade }
      for (let i = 0; i < kin.many(b); i++) {
        const row = first + i, at = row * ROW, x = rows[at + 3], y = rows[at + 7], z = rows[at + 11]; put(3, row, 0)
        ball.center.set(x, y, z); ball.radius = 2.2 * big; if (!frustum.intersectsSphere(ball)) continue
        const far = ball.center.distanceTo(camera.position) * zoom / big, a = (far - near) / band, c = (far - middle) / band
        if (a < 1) put(0, row, Math.max(0, a)); if (a > 0 && c < 1) put(1, row, a < 1 ? -a : Math.max(0, c)); if (c > 0) put(2, row, c < 1 ? -c : 0)
      }
      levels.forEach(({ mesh }, n) => { mesh.geometry.instanceCount = count[n] })
    })
    bones.needsUpdate = true
  }
  // The brightest burning bodies light those around them, and the ground.
  const pools = new T.InstancedMesh(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { hot: { value: hot } },
    vertexShader: 'varying vec2 at; varying vec4 c; void main(){ at=position.xz; c=vec4(instanceMatrix[0][1],instanceMatrix[1][0],instanceMatrix[3].xz); vec4 p=vec4(instanceMatrix[3].xyz+vec3(position.x,0.,position.z)*instanceMatrix[0][0],1.); c.zw=p.xz; gl_Position=projectionMatrix*viewMatrix*p; }',
    fragmentShader: 'varying vec2 at; varying vec4 c; uniform vec3 hot;' + noise.replace(/vec3 bump.*\n/, '') + 'void main(){ float r=length(at); if(r>1.) discard; float k=1.-r*r; gl_FragColor=vec4(mix(hot,vec3(.12,.85,.70),c.y)*k*k*k*c.x*(.55+.75*n31(vec3(c.zw*7.,1.))),1.); }' }), FOES)
  pools.count = 0; pools.frustumCulled = false; pools.renderOrder = 1; pools.raycast = () => {}; root.add(pools)
  function kindle(foes) {
    const e = pools.instanceMatrix.array, lit = []; let n = 0
    foes.forEach((o, i) => { if (o.out) return; const [x, y, z] = kin.head(i), at = n++ * 16, power = burns[o.kind] * (.35 + .9 * (o.heat ?? .3)) * (1 - (o.rise ?? 0)), wide = .7 + .3 * statures[o.kind]; e.fill(0, at, at + 16); e[at] = wide; e[at + 1] = power * .16; e[at + 4] = o.kind === 'vastling' ? 1 : 0; e[at + 12] = x; e[at + 13] = .045; e[at + 14] = z; e[at + 15] = 1; if (burns[o.kind] > .5) lit.push([x, y - .35, z, power]) })
    pools.count = n; pools.instanceMatrix.needsUpdate = true; lit.sort((a, b) => b[3] - a[3]); flames.value.forEach((f, i) => lit[i] ? f.set(...lit[i]) : f.set(0, -99, 0, 0))
  }
  // An attacker the suit hides still shows, as a glow in the shape of its body
  // drawn only where something stands in front of it. Each is pulled a little
  // nearer than it is, so a body never counts as hiding itself.
  const shades = Array.from({ length: SHADES }, () => {
    const own = { alien: { value: 0 }, base: { value: 0 }, bones: { value: bones }, tone: { value: new T.Vector3() } }, g = new T.InstancedBufferGeometry(); g.instanceCount = 1
    const m = new T.ShaderMaterial({ uniforms: own, transparent: true, depthWrite: false, depthFunc: T.GreaterDepth, blending: T.AdditiveBlending,
      vertexShader: skin.head + `uniform float alien; varying vec3 vN,vV; void main(){ lot=ivec2(base+gl_InstanceID,0); vSeed=texel(${BONES * 4 + 1}).x; vec3 transformed=position; int k=int(made.x+.5)*4; vec3 n=normalize(vec3(dot(texel(k).xyz,normal),dot(texel(k+1).xyz,normal),dot(texel(k+2).xyz,normal)));\n` + skin.place + 'vec4 v=viewMatrix*vec4(transformed,1.); vN=mat3(viewMatrix)*n; vV=-v.xyz; gl_Position=projectionMatrix*v; vec4 near=projectionMatrix*vec4(v.xy,min(-.2,v.z+.75),1.); gl_Position.z=near.z/near.w*gl_Position.w; }',
      fragmentShader: 'varying vec3 vN,vV; uniform vec3 tone; void main(){ float rim=1.-abs(dot(normalize(vN),normalize(vV))); gl_FragColor=vec4(tone*1.5*rim*rim*rim,1.); }' })
    const mesh = new T.Mesh(g, m); mesh.name = 'shade'; mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.visible = false; mesh.raycast = () => {}; root.add(mesh); return { mesh, g, own }
  })
  bodies.forEach(({ levels }, b) => { if (b < SHADES) wear(shades[b], levels[1].mesh.geometry) })
  function wear(shade, from) { if (shade.from === from) return; shade.from = from; for (const [k, a] of Object.entries(from.attributes)) shade.g.setAttribute(k, a); shade.g.setIndex(from.index) }
  // The ones who never get in: pilgrims out in the yard, coming to the wall,
  // climbing onto it to look and shout, and dropping back when the fight is won.
  // They are only ever seen, never met. Half of them move each frame.
  const many = throng.length, mob = createKin(code, 99), mobBones = new T.DataTexture(mob.rows, ROW / 4, ROWS, T.RGBAFormat, T.FloatType), pilgrim = bodies[0], crowd = new T.Mesh(pilgrim.levels[2].mesh.geometry.clone(), tailor({ ...pilgrim.own, level: { value: 2 }, base: { value: 0 }, bones: { value: mobBones } }))
  crowd.name = 'throng'; crowd.frustumCulled = false; crowd.visible = false; crowd.raycast = () => {}; root.add(crowd); mobBones.needsUpdate = true
  const outside = throng.map(([edge, along], i) => ({ kind: 'pilgrim', edge, along, i, t: -1.1 * (i * 7 % many) / 2, y: 0, off: 9, act: 'roam', u: 0, fwd: 0, side: 0, x: 0, z: 0, yaw: 0, heat: .55, seed: i * 1.37 + 40, fresh: true, size: .92 + .2 * (i * .618 % 1), out: false, up: 0 })); let shownFor = 0
  function press(dt, on) {
    shownFor = Math.max(0, Math.min(1, shownFor + (on ? dt : -dt * .12))); crowd.visible = shownFor > 0; if (!crowd.visible) { for (const o of outside) { o.off = 9; o.y = o.up = 0; o.t = -1.1 * (o.i * 7 % many) / 2; o.fresh = true } return }
    for (const o of outside) {
      o.t += dt; const [nx, nz, wall] = sides[o.edge], pass = o.edge === 'gate'; let go = 0
      // Out and along the road past the great door, for as long as it takes.
      if (pass) { const v = 1.5 + .5 * (o.i % 3), w = 16, at = ((o.t * v + o.i * 3.1) % (2 * w) + 2 * w) % (2 * w); o.x = (o.i % 2 ? 1 : -1) * (at - w); o.z = wall + 2.2 * (o.i % 4); o.yaw = o.i % 2 ? Math.PI / 2 : -Math.PI / 2; o.fwd = v; continue }
      const wait = o.t < 0, still = o.off < .9
      if (!on) { if (o.y > 0) o.y = Math.max(0, o.y - dt * 4.5); else { o.off = Math.min(9, o.off + dt * 2.6); go = -2.6 } o.act = 'roam'; o.up = 0 }
      else if (!wait && !still) { const v = 1.3 + .7 * (o.i * .37 % 1); o.off -= dt * v; go = v; o.act = 'roam' }
      else if (still && o.i % 3) { o.up += dt; const k = Math.min(1, o.up / 1.5); o.y = RIM * k * k * (3 - 2 * k); o.off = .85 * (1 - k * k); const turn = (o.up + o.i * 1.7) % 6.5; if (o.up < 1.5) { o.act = 'claw'; o.u = .5 + .4 * Math.sin(o.up * 6) } else if (turn < 1.6) { o.act = 'roar'; o.u = turn } else { o.act = 'roam'; o.u = 0 } }
      const drift = .5 * Math.sin(o.t * .5 + o.i) * Math.min(1, o.off); o.x = nx ? nx * (wall + o.off) : o.along + drift; o.z = nz ? nz * (wall + o.off) + sides[o.edge][3] : o.along + drift; const inward = Math.atan2(-nx, -nz); o.yaw = go < 0 ? inward + Math.PI : inward + .3 * Math.sin(o.t * .7 + o.i * 2); o.fwd = Math.abs(go); o.rise = o.off > 7 ? Math.min(1, (o.off - 7) / 2) : 0
    }
    mob.step(dt, outside); const rows = mob.rows; for (const o of outside) { const at = o.i * ROW; for (let b = 0; b < BONES; b++) rows[at + b * 16 + 7] += o.y; rows[at + 332] = o.i; rows[at + 333] = 0 }
    crowd.geometry.instanceCount = many; mobBones.needsUpdate = true
  }
  // Coals in the air and the glints that warn of a blow. One draw for all.
  const MANY = 72, g = new T.BufferGeometry(), at = new T.BufferAttribute(new Float32Array(MANY * 3), 3), look = new T.BufferAttribute(new Float32Array(MANY * 4), 4); g.setAttribute('position', at); g.setAttribute('look', look); g.setDrawRange(0, 0)
  const motes = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { px: { value: 800 }, hot: { value: hot } },
    vertexShader: 'attribute vec4 look; uniform float px; varying vec4 c; void main(){ c=look; vec4 q=modelViewMatrix*vec4(position,1.); q.z+=look.y>.5?.7:.0; gl_Position=projectionMatrix*q; gl_PointSize=clamp(look.x*px/-q.z,1.,420.); if(look.y>.5) gl_Position.z=-.98*gl_Position.w; }',
    fragmentShader: `varying vec4 c; uniform vec3 hot; void main(){ vec2 p=gl_PointCoord*2.-1.; float r=length(p); if(r>1.) discard; vec3 v;
      if(c.y>.5){ float a=c.w; vec2 q=mat2(cos(a),-sin(a),sin(a),cos(a))*p; float s=max(0.,1.-r)*(.012/(abs(q.x*q.y)+.012))*c.z; v=(c.y>1.5?vec3(1.,.12,.05):vec3(1.,.74,.26))*s*3.; }
      else { float core=smoothstep(.34,.12,r); v=(c.w>.5?vec3(.35,.75,1.):hot)*(pow(1.-r,2.)*1.6*c.z)+vec3(1.,.9,.7)*core*2.2*c.z; } gl_FragColor=vec4(v,1.); }` })); motes.frustumCulled = false; motes.renderOrder = 4; root.add(motes)
  // Where every bone was a frame ago, for the lens. A body is known again by its
  // seed; when a blade has made two of one, each half goes with the nearer.
  const past = new Float32Array(kin.rows.length), pastBones = new T.DataTexture(past, ROW / 4, ROWS, T.RGBAFormat, T.FloatType), before = builds.map(() => [0, 0]), track = { root: new T.Group(), of: root }
  const ghosts = bodies.map((b, n) => {
    const g = new T.InstancedBufferGeometry(), from = b.levels[1].mesh.geometry; g.instanceCount = 0; for (const [k, a] of Object.entries(from.attributes)) g.setAttribute(k, a); g.setIndex(from.index)
    const mesh = new T.Mesh(g, new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { ...paths, bones: { value: bones }, olds: { value: pastBones }, base: b.base, alien: b.own.alien }, vertexShader: skin.head + pathVertex + `uniform float alien; uniform highp sampler2D olds; void main(){ lot=ivec2(base+gl_InstanceID,0); vec4 who=texel(${BONES * 4 + 1}); vSeed=who.x; vec3 transformed=position;\n` + skin.place + `vec3 was=transformed; int r=int(who.y+.5)-1; if(r>=0) was=vec3(dot(texelFetch(olds,ivec2(j,r),0),own),dot(texelFetch(olds,ivec2(j+1,r),0),own),dot(texelFetch(olds,ivec2(j+2,r),0),own)); trace(transformed,was); }`,
      fragmentShader: 'varying float vCut;\n' + pathFragment + 'void main(){ if(vCut<0.) discard; leave(); }' })); mesh.frustumCulled = false; track.root.add(mesh); return mesh
  })
  pastBones.needsUpdate = true
  track.before = () => { const rows = kin.rows; bodies.forEach((_, b) => { const first = kin.first(b), many = kin.many(b), [was, n] = before[b]; ghosts[b].geometry.instanceCount = many; ghosts[b].visible = many > 0
    for (let i = first; i < first + many; i++) { const at = i * ROW; let best = -1, least = 1; for (let k = was; k < was + n; k++) { const o = k * ROW; if (past[o + 324] !== rows[at + 324]) continue; const d = Math.hypot(past[o + 3] - rows[at + 3], past[o + 7] - rows[at + 7], past[o + 11] - rows[at + 11]); if (d < least) { least = d; best = k } } rows[at + 325] = best + 1 } }); bones.needsUpdate = true }
  track.after = () => { past.set(kin.rows); pastBones.needsUpdate = true; bodies.forEach((_, b) => { before[b] = [kin.first(b), kin.many(b)] }) }
  return {
    // How the sky of the hour colours the light behind them.
    hour: hour.value,
    root, kin, bodies, track,
    step(dt, foes) { kin.step(dt, foes); bones.needsUpdate = true; bodies.forEach(({ levels, base }, b) => { base.value = kin.first(b); const n = kin.many(b); for (const { mesh } of levels) { mesh.geometry.instanceCount = n; mesh.visible = n > 0 } }); kindle(foes) },
    // The crowd outside the walls, on or going home.
    press,
    // Where the suit is, for thinning whoever is in front of it; null for nobody.
    clear(camera, at) { if (!at) return hero.value.set(0, 0, 0); hero.value.copy(at).applyMatrix4(camera.matrixWorldInverse); const d = -hero.value.z; hero.value.set(hero.value.x / d, hero.value.y / d, d) },
    // list: { i: foe index, k: how strongly, red } for each body to show through whatever hides it.
    shade(list, foes) {
      shades.forEach((s, n) => { const c = list[n], f = c && foes[c.i]; s.mesh.visible = !!f && !f.out; if (!s.mesh.visible) return
        const b = builds.indexOf(f.kind); let row = kin.first(b); for (let i = 0; i < c.i; i++) if (!foes[i].out && foes[i].kind === f.kind) row++
        wear(s, bodies[b].levels[1].mesh.geometry); s.own.base.value = row; s.own.alien.value = suits[f.kind].hot ? 1 : 0; s.own.tone.value.set(1, c.red ? .12 : .62, c.red ? .05 : .16).multiplyScalar(c.k) })
    },
    // bolts: { x, y, z, mine }. cues: { i, k, red } where k runs 0 to 1 as the blow nears.
    light(px, bolts, cues) {
      let n = 0; motes.material.uniforms.px.value = px
      const put = (x, y, z, ...l) => { if (n < MANY) { at.setXYZ(n, x, y, z); look.setXYZW(n++, ...l) } }
      for (const b of bolts) for (let i = 0; i < 5; i++) put(b.x - b.vx * i * .016, b.y, b.z - b.vz * i * .016, .62 * (1 - i * .15), 0, 1 - i * .19, b.mine ? 1 : 0)
      for (const c of cues) { const [x, y, z] = kin.head(c.i); put(x, y, z, 1.5 * Math.sin(Math.PI * Math.min(1, c.k)) + .1, c.red ? 2 : 1, 1, c.k * 1.4) }
      at.needsUpdate = look.needsUpdate = true; g.setDrawRange(0, n)
    },
    dispose() { pastBones.dispose(); for (const m of ghosts) { m.geometry.dispose(); m.material.dispose() } crowd.geometry.dispose(); crowd.material.dispose(); mobBones.dispose(); for (const { mesh, g } of shades) { g.dispose(); mesh.material.dispose() } for (const { levels } of bodies) for (const { mesh, m, d } of levels) { mesh.geometry.dispose(); m.dispose(); d.dispose() }; pools.geometry.dispose(); pools.material.dispose(); bones.dispose(); g.dispose(); motes.material.dispose() }
  }
}
