// The Ashen Vigil necropolis. Blood sculpts the masonry and the growth
// (design/forge/land.blood); this file lays them out and paints the sky.
import * as T from 'three'
import { forms, layers } from './forge.js'
import { noise, surface } from './surface.js'
import { tombs } from './play.js'
// Voxel size follows how close a player can get.
const pieces = { pier: [.06], rib: [.07, 0], ruin: [.07, 1], buttress: [.095], tomb: [.024], statue: [.06], carcass: [.085], crag: [.10], lure: [.09], polyp: [.07], shard: [.07], keep: [.30], censer: [.026], rubble: [.045] }
// Pieces more than a bay or two away are cast coarser and swapped in by cull.
const coarse = 1.8, once = ['keep', 'shard', 'censer'], request = (name, layer, far = false) => ({ form: forms[name === 'ruin' ? 'rib' : name], layer, voxel: pieces[name][0] * (far ? coarse : 1), a: pieces[name][1] ?? 0, b: 0, c: 0 })
export const worldCastings = () => Object.keys(pieces).flatMap(name => layers.flatMap((_, i) => once.includes(name) ? [request(name, i)] : [request(name, i), request(name, i, true)]))
// The nave floor is level. Past its walls the ground climbs in wet terraces.
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
export function ground(x, z) {
  const out = smooth(12, 46, Math.hypot(Math.max(0, Math.abs(x) - 2), Math.max(0, Math.abs(z + 2) - 26) * 1.2)); if (!out) return 0
  const h = out * (7 + 3.6 * Math.sin(x * .19 + 1.3 * Math.sin(z * .11)) + 3.2 * Math.cos(z * .17 - x * .06)), step = 1.15, n = Math.floor(h / step)
  return Math.max(0, (n + smooth(.55, 1, h / step - n)) * step)
}
// Worn setts in a running bond. Rain has pooled where they sank, and veins of
// ichor pulse through the joints wherever the growth has got underneath.
// Distance to the nearest crack in a warped, broken cell pattern: fissures
// branch and meet at angles where contour lines would only loop.
const fissures = `
vec2 h22(vec2 p){return vec2(h31(vec3(p,1.7)),h31(vec3(p,9.2)));}
float fissure(vec2 p,float k){ p+=k*.34*(vec2(n31(vec3(p*1.7,0.)),n31(vec3(p*1.7,4.)))-.5)+k*.13*(vec2(n31(vec3(p*6.3,1.)),n31(vec3(p*6.3,5.)))-.5);
  vec2 c=floor(p),f=fract(p),near=vec2(0.),to=vec2(0.); float d=9.; for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){vec2 g=vec2(i,j),r=g+h22(c+g)-f;float m=dot(r,r);if(m<d){d=m;to=r;near=g;}}
  d=9.; for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){vec2 g=vec2(i,j),r=g+h22(c+g)-f;if(dot(to-r,to-r)>.0001)d=min(d,dot(.5*(to+r),normalize(r-to)));} return d; }`
function paving(w) {
  const g = new T.PlaneGeometry(168, 168, 240, 240).rotateX(-Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, ground(p.getX(i), p.getZ(i))); g.computeVertexNormals()
  const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: .85 }), flow = { clock: { value: 0 }, vein: { value: new T.Color(w.vein) }, veins: { value: w.veins } }
  m.userData.flow = flow; m.customProgramCacheKey = () => 'paving'
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, flow); s.vertexShader = 'varying vec3 land;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nland=position;')
    s.fragmentShader = 'varying vec3 land; uniform float clock,veins; uniform vec3 vein; float seam,wet_,high_;\n' + noise + fissures + '\n' + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec2 q=land.xz; float wild=smoothstep(.02,.7,land.y),row=floor(q.y/.74); vec2 c=vec2(q.x/1.18+.5*mod(row,2.)+.13*sin(row*7.),q.y/.74),id=vec2(floor(c.x),row),f=fract(c); vec3 s3=vec3(id,3.);
          float a=h31(s3),b=h31(s3+5.),big=fbm(vec3(q*.45,1.)),mid=fbm(vec3(q*3.2,2.)),fine=n31(vec3(q*34.,4.)),chipd=(fbm(vec3(q*7.,8.))-.5)*.055;
          vec2 e=min(f,1.-f)*vec2(1.18,.74); float gap=min(e.x,e.y)+chipd,far=smoothstep(.004,.03,fwidth(q.x)+fwidth(q.y)),joint=(1.-smoothstep(.010,.036+fwidth(gap),gap))*(1.-.5*far);
          float crack=(1.-smoothstep(.0,.012,abs(fbm(vec3(q*1.1,id.x))-.5)))*step(.62,b);
          float slabH=(a-.5)*.030+dot(f-.5,vec2(a-.5,b-.5))*.045+.018*smoothstep(.0,.07,gap)+mid*.010+fine*.0016-crack*.010-joint*.022;
          vec3 stone=mix(vec3(.105,.094,.088),vec3(.200,.178,.160),a*.7+b*.2)*(.60+.75*mid)*(.62+.62*big); stone=mix(stone,vec3(.030,.026,.024),max(joint,crack)*.88);
          float rock=fbm(vec3(q*1.7,land.y*1.7)),rock2=fbm(vec3(q*7.,land.y*7.)); vec3 raw=mix(vec3(.040,.032,.050),vec3(.125,.098,.128),rock*.7+rock2*.35);
          vec2 along=q+vec2(land.y*.6,land.y*.45); float ridge=9.; if(wild>.001||abs(land.x)>3.6){ float big_=fissure(along*.17,1.)/.17; ridge=big_; if(big_<1.6) ridge=min(big_,.05+fissure(along*.55+9.,.7)/.55+.5*smoothstep(.0,1.6,big_)); } float patchy=smoothstep(.46,.66,n31(vec3(q*.13+7.,3.)));
          seam=(1.-smoothstep(.0,.030+.10*smoothstep(.55,.8,rock),ridge))*smoothstep(.36,.62,n31(vec3(along*.16,5.)))*(.35+1.1*rock2)*mix(patchy*smoothstep(3.6,7.4,abs(land.x))*max(joint,.35),1.,wild);
          float moss=patchy*smoothstep(3.,8.,abs(land.x))*smoothstep(.42,.62,mid+joint*.25)*(1.-wild); stone=mix(stone,vec3(.030,.062,.050)*(.5+fine),moss*.75);
          float pool=smoothstep(.50,.60,fbm(vec3(q*.33+3.,6.))+(.5-a)*.05)*(1.-wild)*(1.-moss*.6); wet_=max(pool,joint*.25*big); high_=mix(mix(slabH,-.004,pool*.93),rock*.16+rock2*.05,wild);
          vec3 col=mix(stone,raw,wild); col*=mix(1.,.42,pool); col*=1.-.7*(1.-smoothstep(.02,.30,ridge))*max(wild,patchy*.5); diffuseColor.rgb=col; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.86-.12*fbm(land*5.),.07,wet_);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=bump(-vViewPosition,normal,high_,1.15,faceDirection);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vein*veins*1.6*seam*(.55+.45*sin(clock*1.4+n31(vec3(land.xz*.2,0.))*14.));')
  }
  const o = new T.Mesh(g, m); o.name = 'floor'; o.receiveShadow = true; o.userData = { part: 'floor', joint: 'world', material: 'flagstone', settings: ['world.vein', 'world.veins', 'world.fog'], source: 'design/world.js' }; return o
}
export function createWorld(doc, foundry) {
  const w = doc.world, root = new T.Group(), many = new Map(), at = new T.Object3D(); root.name = 'Necropolis'
  const lit = (color, power) => new T.MeshStandardMaterial({ color: 0x060505, roughness: .6, emissive: color, emissiveIntensity: power })
  // One material per sculpted layer; the forge's layer names are the suit's.
  const m = {
    plate: surface('stone', { color: 0x5d5753, roughness: .88, wear: .6 }), trim: surface('stone', { color: 0x8c8177, roughness: .82, wear: .6 }), under: surface('flesh', { color: 0x5a3d62, roughness: .46, wear: .4 }),
    steel: surface('trim', { color: 0x3b3835, roughness: .55, metalness: .9, wear: .9 }), bone: surface('bone', { color: 0xa8997c, roughness: .78, wear: 1 }), ember: lit(0xff7a2a, 5), edge: lit(w.vein, 1.7 * Math.max(.25, w.veins))
  }
  const linked = { keep: ['world.spires'], lure: ['world.growth', 'world.vein'], polyp: ['world.growth', 'world.vein'], shard: ['world.growth', 'world.vein'] }
  const tag = (o, name, material) => { o.name = name; o.userData = { part: name, joint: 'world', material, settings: ['world.fog', ...(linked[name] ?? [])], source: 'design/forge/land.blood' }; o.receiveShadow = true; return o }
  const place = (name, x, z, yaw = 0, s = 1, sy = s, y = ground(x, z)) => { at.position.set(x, y, z); at.rotation.set(0, yaw, 0); at.scale.set(s, sy, s); at.updateMatrix(); (many.get(name) ?? many.set(name, []).get(name)).push(at.matrix.clone()) }
  const floor = paving(w), flow = floor.material.userData.flow; root.add(floor)
  for (let i = -3; i <= 2; i++) for (const s of [-1, 1]) {
    const z = i * 9 - 4.5, fallen = s < 0 ? i % 2 === 0 : i === 1, yaw = s < 0 ? Math.PI : 0
    place('pier', s * 7.4, z, (i + s) * Math.PI / 2, 1, 1, 0); place(fallen ? 'ruin' : 'rib', s * 7.4, z, yaw, 1, 1, 11.9); place('buttress', s * 7.4, z, yaw, 1, 1, 0)
    if (i < 2 && (i + s) % 2 === 0) place('statue', s * 8.9, z + 4.5, s * Math.PI / 2, .82, .82, 0)
    if (fallen) place('rubble', s * 5.9, z + 1.7, i * 2.1, .9, .9, 0)
    if ((i + s) % 2) place('censer', s * 5.35, z, i, 1, 1, 7.1)
  }
  tombs.forEach(([x, z], i) => place('tomb', x, z, [.1, -.2, 1.6, .05, .5][i] ?? 0, 1, 1, 0))
  place('carcass', 21, -24, .5, 1.6); place('carcass', -24, 12, -.7, 1.4)
  for (const [x, z, s] of [[-19, -14, 1.4], [19, 2, 1.2], [-17, 24, 1.6], [24, 18, 1.5], [-28, -4, 2], [30, -10, 1.9], [13, -42, 1.7], [-12, -46, 1.9], [-34, -26, 2.4], [38, -34, 2.5]]) place('crag', x, z, x, s)
  for (const [x, z, s] of [[24, -76, 1.35], [-44, -52, .9], [48, -50, 1.0], [-52, -14, .8], [54, -8, .85], [-30, 46, .8], [38, 44, .9], [-20, -92, 1.15]]) place('keep', x, z, Math.atan2(-x, -z), s, s * w.spires)
  for (const [x, z, s] of [[-10.6, 3, .8], [10.8, -17, .9], [11, 9, .8], [-11, -24, 1]]) place('rubble', x, z, x * 3, s)
  // Alien growth has taken everything the vigil no longer walks.
  const grow = [['lure', -13, -17, .9], ['polyp', 12.6, -21, 1.0], ['lure', 14, -5, .8], ['polyp', -12.4, -1, .85], ['polyp', -17, -30, 1.7], ['lure', 21, -33, 1.4], ['lure', -23, -40, 1.7], ['polyp', 15, 10, 1.1], ['lure', -15, 14, 1], ['polyp', 25, -14, 1.5], ['polyp', 9.9, -31, .55], ['polyp', -9.4, -12.5, .40], ['polyp', 9.5, -9.2, .36], ['lure', 30, 6, 1.5]]
  grow.slice(0, Math.round(grow.length * w.growth)).forEach(([name, x, z, s], i) => place(name, x, z, x > 0 ? -1.4 + i : 1.7 + i, s))
  const herd = [], frustum = new T.Frustum(), lens = new T.Matrix4()
  for (const [name, list] of many) layers.forEach((layer, i) => {
    for (const far of once.includes(name) ? [false] : [false, true]) {
    const g = foundry.take(request(name, i, far)); if (!g) continue
    const o = tag(new T.InstancedMesh(g, m[layer], list.length), name, layer); list.forEach((x, n) => o.setMatrixAt(n, x)); o.computeBoundingSphere(); o.castShadow = !['keep', 'shard'].includes(name) && layer !== 'ember' && layer !== 'edge'; root.add(o)
    g.computeBoundingSphere(); const c = g.boundingSphere; herd.push({ o, far, single: once.includes(name), at: list.map(x => { const ball = c.clone().applyMatrix4(x); return { x, ball } }) }) }
  })
  const shards = [], aloft = [[-15, 13, -40, 1.5], [17, 17, -48, 1.9], [-26, 20, -62, 2.4], [22, 11, -24, .9], [-20, 12, -8, .9], [30, 22, -70, 2.6], [-18, 14, 22, 1.2]]
  aloft.slice(0, Math.round(aloft.length * w.growth)).forEach(([x, y, z, s], i) => {
    const o = new T.Group(); o.name = 'shard'; o.position.set(x, y, z); o.scale.setScalar(s); root.add(o); shards.push({ o, y, i })
    layers.forEach((layer, n) => { const g = foundry.take(request('shard', n)); if (g) o.add(tag(new T.Mesh(g, m[layer]), 'shard', layer)) })
  })
  // Two fires near the fight throw real light; the rest only glow.
  const fires = [[-5.35, 6.9, -4.5], [5.35, 6.9, 4.5], [5.35, 6.9, -13.5], [-5.35, 6.9, -22.5]].map(([x, y, z]) => { const l = new T.PointLight(0xff8438, 90, 17, 1.7); l.position.set(x, y, z); root.add(l); return l })
  const sunDir = new T.Vector3(-.10, .20, -1).normalize()
  const sky = new T.Mesh(new T.SphereGeometry(150, 32, 20), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false,
    uniforms: { tint: { value: new T.Color(w.sky) }, sun: { value: new T.Color(w.sun) }, haze: { value: new T.Color(w.fog) }, dir: { value: sunDir }, planet: { value: new T.Color(w.planet) }, vein: { value: new T.Color(w.vein) }, clock: { value: 0 } },
    vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=(projectionMatrix*modelViewMatrix*vec4(position,1.)).xyww; }',
    fragmentShader: `varying vec3 d; uniform vec3 tint,sun,haze,dir,planet,vein; uniform float clock;
      float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*45758.5);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
      float f(vec2 p){float a=0.,s=.5;for(int i=0;i<5;i++){a+=s*n(p);p=p*2.03+7.1;s*=.5;}return a;}
      void main(){ vec3 v=normalize(d); float up=max(v.y,0.); vec2 q=v.xz/(up+.16);
        float c=f(q*1.3+vec2(clock*.012,0.)); float a=dot(v,dir);
        vec3 col=mix(tint*.85,tint*.16,smoothstep(0.,.7,up)); col*=.55+.9*c;
        // A swollen, eclipsed sun: a dark disc inside a torn burning rim.
        float r=acos(clamp(a,-1.,1.)); float rim=smoothstep(.146,.128,r)*smoothstep(.112,.127,r);
        col+=sun*(.55*exp(-max(r-.13,0.)*9.)+.09*exp(-r*2.2)); col=mix(col,vec3(.02,.014,.018),smoothstep(.128,.120,r)*.98);
        vec2 turn=normalize(v.xy-dir.xy+1e-5); col+=sun*rim*(.15+2.2*smoothstep(.25,.8,f(turn*2.6+vec2(clock*.03,4.))));
        // Torn streamers reach out from the rim.
        col+=sun*.5*smoothstep(.52,.85,f(turn*4.+vec2(9.,clock*.02)))*smoothstep(.128,.14,r)*exp(-(r-.13)*11.);
        // A thin green aurora, then a ringed giant and its two moons.
        float band=v.y-.34-.10*sin(v.x*4.+clock*.05)-.06*n(v.xz*5.); col+=vein*.16*exp(-band*band*90.)*(.4+.6*n(vec2(v.x*26.+clock*.12,v.y*2.)));
        vec3 pd=normalize(vec3(.40,.40,-1.)),ax=normalize(cross(vec3(0.,1.,0.),pd)),ay=cross(pd,ax); float front=dot(v,pd);
        if(front>.3){ vec2 p=vec2(-dot(v,ax),dot(v,ay))/front; float R=.21; vec2 t=mat2(.94,-.34,.34,.94)*p; float pr=length(p)/R; vec2 q=vec2(t.x,t.y/.24); float rr=length(q)/R;
          float ring=smoothstep(1.32,1.38,rr)*smoothstep(2.25,2.15,rr)*(.35+.65*n(vec2(rr*26.,3.)))*(1.-.85*smoothstep(.03,0.,abs(rr-1.82))); bool ahead=t.y<0.;
          vec3 rc=mix(planet,sun,.45)*.95; if(!ahead) col=mix(col,rc,ring*.62);
          float disc=smoothstep(1.,.985,pr); if(disc>0.){ vec3 N=vec3(p/R,sqrt(max(0.,1.-pr*pr))); float lit=smoothstep(-.25,.75,dot(N,normalize(vec3(-.80,-.42,.42)))); float belt=n(vec2(t.y/R*9.+.5*n(t/R*3.),1.7)); vec3 pc=planet*(.45+.8*belt)*(.10+1.15*lit)+vein*.10*pow(pr,5.)*lit; col=mix(col,pc,disc*.96); }
          if(ahead) col=mix(col,rc,ring*.72); }
        for(int i=0;i<2;i++){ vec3 md=normalize(i==0?vec3(-.46,.50,-1.):vec3(-.30,.30,-1.)); float mr=i==0?.036:.017,ma=acos(clamp(dot(v,md),-1.,1.)); vec3 off=(v-md)/mr; col=mix(col,mix(planet,vec3(.75,.72,.68),.6)*(.12+.95*smoothstep(-.3,.8,off.x*.75-off.y*.55)),smoothstep(mr,mr*.94,ma)); }
        col=mix(col,haze*.95+sun*.10*exp(-r*2.),exp(-up*9.)); gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }))
  sky.frustumCulled = false; sky.name = 'sky'; root.add(sky)
  // One buffer for ash and embers. Position is a function of the clock.
  const N = 1400, seeds = new Float32Array(N * 4); let q = 9; const rnd = () => (q = q * 16807 % 2147483647) / 2147483647
  for (let i = 0; i < seeds.length; i++) seeds[i] = rnd()
  const air = new T.BufferGeometry(); air.setAttribute('position', new T.BufferAttribute(new Float32Array(N * 3), 3)); air.setAttribute('seed', new T.BufferAttribute(seeds, 4))
  const motes = new T.Points(air, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { clock: { value: 0 }, ash: { value: w.ash }, embers: { value: w.embers }, hot: { value: new T.Color(doc.palette.ember) } },
    vertexShader: `attribute vec4 seed; uniform float clock,ash,embers; varying float a,e; void main(){ e=step(.72,seed.w); float s=mix(-.45-.4*seed.x,.7+.6*seed.x,e);
      vec3 p=vec3(seed.x*36.-18.,mod(seed.y*12.+s*clock,12.),seed.z*36.-18.); p.x+=sin(clock*.6+seed.w*40.)*.6; p.z+=cos(clock*.4+seed.y*30.)*.6;
      vec4 v=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; gl_PointSize=clamp(mix(26.,20.,e)/-v.z,1.,6.);
      a=step(fract(seed.w*17.),mix(ash,embers,e))*smoothstep(.6,2.,-v.z)*mix(.4,.95*(1.-p.y/12.),e); }`,
    fragmentShader: 'varying float a,e; uniform vec3 hot; void main(){ float r=length(gl_PointCoord-.5); if(a<.01||r>.5) discard; gl_FragColor=vec4(mix(vec3(.42,.39,.37),hot*2.2,e),a*(1.-smoothstep(.2,.5,r))); }' }))
  motes.frustumCulled = false; motes.name = 'ash'; root.add(motes)
  return { root, sunDir, sky, veil: { fog: new T.Color(w.fog), sun: new T.Color(w.sun), dir: sunDir, density: w.fogDensity },
    // Draw only what the camera sees, plus what can throw a shadow near the
    // subject. Each frame each piece picks its fine or coarse casting.
    cull(camera, subject) {
      camera.updateMatrixWorld(); frustum.setFromProjectionMatrix(lens.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
      for (const { o, far, single, at } of herd) { let n = 0; for (const { x, ball } of at) { const away = ball.center.distanceTo(camera.position) - ball.radius; if (!single && (away > 13) !== far) continue; if (frustum.intersectsSphere(ball) || o.castShadow && ball.center.distanceTo(subject) < ball.radius + 15) o.setMatrixAt(n++, x) } o.count = n; o.visible = n > 0; o.instanceMatrix.needsUpdate = true }
    },
    update(t) { flow.clock.value = t; for (const { o, y, i } of shards) { o.position.y = y + .45 * Math.sin(t * .35 + i * 2); o.rotation.y = i * 1.7 + t * .03 } fires.forEach((l, i) => { l.intensity = 90 * (.82 + .12 * Math.sin(t * 9 + i * 2) + .08 * Math.sin(t * 23 + i * 5)) }); sky.material.uniforms.clock.value = t; motes.material.uniforms.clock.value = t },
    dispose() { root.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose() }); Object.values(m).forEach(x => x.dispose()); floor.material.dispose(); sky.material.dispose(); motes.material.dispose() } }
}
