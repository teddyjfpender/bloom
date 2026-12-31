// The ground: the floor of every room, each paved its own way, and the black
// rock between and round them, which falls away into the sea. `rise` is the one
// answer to how high the rock stands; the water and the tracer ask it too.
import * as T from 'three'
import { floors, heightAt, zones } from '../data/map.js'
import { hall, reach } from './glow.js'
import { fast, grain, shade } from './surface.js'
const mixed = (a, b, k) => a + (b - a) * k, ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const speck = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s) }
export const lump = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = ease(0, 1, x - i), v = ease(0, 1, y - j); return mixed(mixed(speck(i, j), speck(i + 1, j), u), mixed(speck(i, j + 1), speck(i + 1, j + 1), u), v) }
const rough = (x, z) => lump(x * .31, z * .31) + .5 * lump(x * .83 + 9, z * .83) + .25 * lump(x * 2.1, z * 2.1 + 4) - .87
const ground = floors.filter(f => !f.reach)
// Height of the rock outside the rooms. SEA is as deep as anything is drawn.
export const SEA = -7
export function rise(x, z) {
  let h = SEA; const r = rough(x, z)
  for (const f of ground) { const [x0, z0, x1, z1] = f.box, dx = Math.max(x0 - x, 0, x - x1), dz = Math.max(z0 - z, 0, z - z1), d = Math.hypot(dx, dz), t = f.axis === 1 ? (x - x0) / (x1 - x0) : f.axis === 2 ? (z - z0) / (z1 - z0) : 0, y = f.h0 + (f.h1 - f.h0) * Math.min(1, Math.max(0, t)), wide = f.id === 'mole' ? .7 : f.id === 'reef' || f.id === 'slip' ? 3.2 : f.id === 'terrace' || f.id === 'court' ? 1.2 : 2
    h = Math.max(h, y - .22 + r * .9 * ease(.3, 2.5, d) - Math.max(0, d - wide) * (1.15 + .7 * r)) }
  return h
}
// A few lone rocks out at sea, so that waves have something to break on.
export const stacks = [[-46, 6, 5, 3.4], [-52, -14, 6, 5.2], [-40, -30, 7, 6.5], [-12, -34, 6, 3.2], [22, -36, 7, 5], [46, -20, 7, 7.5], [50, 8, 5, 4], [48, 30, 6, 3.2], [-50, 42, 6, 2.6], [-24, 52, 5, 2.2], [20, 50, 4, 1.6], [70, -40, 11, 12], [-78, 10, 12, 10], [-66, -58, 14, 14], [84, 34, 9, 6]]
export function outcrop(x, z) { let h = SEA - 6; for (const [a, b, r, t] of stacks) { const d = Math.hypot(x - a, (z - b) * 1.2) / r; if (d < 1.7) h = Math.max(h, t * (1 - d * d * .8) + rough(x * 1.3, z * 1.3) * 2.6 - 3 * Math.max(0, d - .8)) } return h }
const paving = zones.reduce((o, id, i) => ({ ...o, [id]: i }), {}), like = { netSteps: 'boathouse', hallPassage: 'generator', bunkSteps: 'mess', pipeRun: 'generator', courtSteps: 'yard', cellarRamp: 'cellar', aerialStairs: 'generator', terraceSteps: 'terrace', iceStairs: 'cellar', moleStairs: 'cellar', seaGate: 'mole', slip: 'boathouse', wreckRamp: 'reef' }
export const reefDip = (x, z) => .20 * (lump(x * .9, z * .9) - .5) + .10 * (lump(x * 2.3 + 5, z * 2.3) - .5)
export function floorMesh() {
  const pos = [], zone = [], idx = []
  for (const f of ground) { const [x0, z0, x1, z1] = f.box, id = like[f.id] ?? f.id, soft = id === 'reef', step = soft ? .4 : 1, nx = Math.ceil((x1 - x0) / step), nz = Math.ceil((z1 - z0) / step), at = pos.length / 3, stairs = f.axis && !soft && f.id !== 'slip' && f.id !== 'cellarRamp' && f.id !== 'seaGate' && f.id !== 'bunkSteps'
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = mixed(x0, x1, i / nx), z = mixed(z0, z1, j / nz), t = f.axis === 1 ? i / nx : f.axis === 2 ? j / nz : 0, rim = soft ? Math.min(1, Math.min(x - x0, x1 - x, z - z0, z1 - z) * 1.2) : 0; pos.push(x, mixed(f.h0, f.h1, t) + rim * reefDip(x, z), z); zone.push(paving[id] + (stairs ? 20 * f.axis : 0)) }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = at + j * (nx + 1) + i; idx.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2) } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('zone', new T.Float32BufferAttribute(zone, 1)); g.setIndex(idx); g.computeVertexNormals(); return g
}
// The rock: half a metre between points near the station, more further out.
// Triangles wholly under a floor are left out. `lids` is the rock over the cellar.
export function rockMesh() {
  const line = (lo, hi, fine) => { const l = []; for (let v = lo; v <= hi + .001; v += fine) l.push(v); for (let v = hi, s = fine; v < hi + 60;) { s *= 1.22; v += s; l.push(v) } for (let v = lo, s = fine; v > lo - 60;) { s *= 1.22; v -= s; l.unshift(v) } return l }, xs = line(-39, 41, .5), zs = line(-27, 39, .5), pos = [], zone = [], idx = [], nx = xs.length, inside = (x, z) => Number.isFinite(heightAt(x, z))
  for (const z of zs) for (const x of xs) { const near = Math.max(0, Math.abs(x - 1) - 40, Math.abs(z - 6) - 33), h = Math.max(inside(x, z) ? heightAt(x, z) - .35 : rise(x, z), outcrop(x, z)); pos.push(x, near > 30 ? SEA - 6 : h, z); zone.push(8) }
  for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, q = [a, a + 1, a + nx, a + nx + 1]; if (q.every(k => pos[k * 3 + 1] < SEA + .2) || q.every(k => inside(pos[k * 3], pos[k * 3 + 2]))) continue; idx.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1) }
  // Keep the rock skirt above all three cellar mouths. Include one extra
  // row of vertices so no sloping triangle stretches through a jamb.
  const mouths = ground.filter(f => ['cellarRamp', 'iceStairs', 'moleStairs'].includes(f.id))
  function overPassage(x, z, y) {
    for (const f of mouths) {
      const [a, b, c, d] = f.box
      if (x < a - .51 || x > c + .51 || z < b - .51 || z > d + .51) continue
      const floor = heightAt(Math.max(a, Math.min(c, x)), Math.max(b, Math.min(d, z)))
      y = Math.max(y, floor + 3.08)
    }
    return y
  }
  for (const [x0, z0, x1, z1, y] of [[9.7, 13.0, 31.2, 23.7, 2.15], [22.2, 23.2, 27.3, 26.7, 3.45]]) { const step = .5, w = Math.round((x1 - x0) / step), d = Math.round((z1 - z0) / step), at = pos.length / 3
    for (let j = 0; j <= d; j++) for (let i = 0; i <= w; i++) {
      const x = mixed(x0, x1, i / w), z = mixed(z0, z1, j / d)
      const rim = Math.min(x - x0, x1 - x, z - z0, z1 - z)
      const high = x < 14.4 && z < 17.6 ? 3.3 : y
      const h = rim < .05 ? high - 2.6 : high + .55 * ease(0, 2.6, rim) + .5 * rough(x, z) * ease(.2, 2, rim)
      pos.push(x, overPassage(x, z, h), z)
      zone.push(8)
    }
    for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) { const a = at + j * (w + 1) + i; idx.push(a, a + w + 1, a + 1, a + 1, a + w + 1, a + w + 2) } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('zone', new T.Float32BufferAttribute(zone, 1)); g.setIndex(idx); g.computeVertexNormals(); return g
}
const box = f => `vec4(${f.box.map(v => v.toFixed(2)).join(',')})`, tower = '27.,3.'
export function groundMaterial() {
  const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: .9, metalness: 0 }); m.userData.feet = true
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, hall, grain); s.vertexShader = 'attribute float zone; varying vec3 land,landN; flat varying float vZone;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nland=position; landN=normal; vZone=zone;')
    s.fragmentShader = `varying vec3 land,landN; flat varying float vZone; float cavity,rough_,metal_,height_,wetness; vec3 slope_; vec2 ring_;\n` + reach + fast + `
      // A row of blocks: how far in from the nearest joint, and which block it is.
      vec4 laidIn(vec2 u,vec2 size,float bond){ float row=floor(u.y/size.y),x=u.x/size.x+bond*(.5*mod(row,2.)+.17*sin(row*7.)); vec2 f=vec2(fract(x),fract(u.y/size.y)),e=min(f,1.-f)*size; return vec4(min(e.x,e.y),floor(x),row,0.); }
      float edgeOf(vec4 b,vec2 p){ vec2 d=min(p-b.xy,b.zw-p); return min(d.x,d.y); }
      ` + s.fragmentShader
      .replace('#include <color_fragment>', `
        { vec3 p=land,n=normalize(landN),colour,slope; vec2 q=p.xz; float up=n.y,rough=.9,metal=0.,height=0.,poros=.8,lies=0.; int step_=int(vZone/20.),zone=int(vZone)-step_*20; cavity=1.;
          float tone=fbm(p*2.7),broad=fbm(p*.42+3.),fine=n31(p*31.),px=fwidth(q.x)+fwidth(q.y); Leaf a=leaf(p,n,6.,1.6); slope=a.slope; float ragged=fbm(vec3(q*.9,1.));
          vec3 air_=weatherAt(p+vec3(0.,.05,0.),n,ragged); float sky=air_.z; vec4 lay_=vec4(9.); float gap=9.; vec2 id=vec2(0.);
          if(zone==0){ // The yard: poured slabs, cracked and patched, with a drain and a track to the boathouse.
            lay_=laidIn(q+vec2(.6,0.),vec2(2.9,2.45),.0); id=lay_.yz; float each=h31(vec3(id,2.)),patch_=step(.80,each); colour=mix(vec3(.105,.106,.100),vec3(.215,.205,.182),each*.5+a.tone*.5)*(.62+.75*broad); colour=mix(colour,vec3(.060,.060,.060)*(.7+.6*tone),patch_*.8); slope*=.9;
            float line_=abs(dot(q-(id+.5)*vec2(2.9,2.45),vec2(cos(each*9.),sin(each*9.)))+.55*(fbm(vec3(q*1.3,each*9.))-.5)+.10*(n31(vec3(q*9.,each))-.5)),crack=1.-smoothstep(.002,.007+px*.7,line_); crack*=step(.55,each)*smoothstep(.36,.5,fbm(vec3(q*.8,9.))); gap=lay_.x+(n31(vec3(q*6.,1.))-.5)*.03; height=(each-.5)*.02+dot(fract(q*.35),vec2(each-.5))*.02-crack*.012; colour*=1.-.7*crack; cavity-=.4*crack; lies=.50+.05*(each-.5);
            float rail=min(abs(q.y-5.55),abs(q.y-7.45)); if(q.x<3.2&&rail<.16){ float top=smoothstep(.045,.030,rail); colour=mix(vec3(.05,.045,.04),mix(vec3(.17,.085,.04),vec3(.36,.35,.33),smoothstep(.35,.6,tone)),top); metal=top*.8; rough=mix(.9,.38,top); height=mix(-.02,.012,top); slope*=.3; }
            vec2 g=q-vec2(-7.2,1.6); if(max(abs(g.x),abs(g.y))<.42){ float bar=smoothstep(.030,.018,abs(mod(g.x,.10)-.05)); colour=mix(vec3(.004),vec3(.095,.052,.032)*(.6+tone),bar); metal=bar*.6; rough=.6; height=bar*.02-.03; slope*=.2; }
            float oil=smoothstep(.60,.72,fbm(vec3(q*.55+4.,2.)))*(1.-sky*.3); colour*=1.-.55*oil; }
          else if(zone==1){ // Boathouse: heavy planks, tarred; ways of iron down to the slip.
            float run=q.x/.24,i=floor(run),f=abs(fract(run)-.5)*.24; float each=h31(vec3(i,floor(q.y/3.1+.37*i),1.)),ring=n31(vec3(q.x*46.,q.y*2.2,i)); gap=min(.12-f,abs(fract(q.y/3.1+.37*i)-.5)*3.1); colour=mix(vec3(.040,.030,.022),vec3(.155,.118,.080),ring*.7+each*.3)*(.6+.7*tone); height=ring*.002+(each-.5)*.010; slope=a.slope*.35; rough=.72; lies=.62;
            float way=min(abs(q.x+20.6),abs(q.x+23.6)); if(way<.13){ float top=smoothstep(.10,.08,way); colour=mix(vec3(.02),mix(vec3(.16,.075,.032),vec3(.30,.29,.28),smoothstep(.4,.62,tone)),top); metal=top*.75; rough=.42; height=.03*top; gap=9.; } }
          else if(zone==2){ // Mess: scrubbed boards, worn pale where people walked.
            float run=q.y/.165,i=floor(run),f=abs(fract(run)-.5)*.165; float each=h31(vec3(i,floor(q.x/2.7+.41*i),4.)),ring=n31(vec3(q.x*2.4,i,q.y*52.)); gap=min(.0825-f,abs(fract(q.x/2.7+.41*i)-.5)*2.7); colour=mix(vec3(.085,.056,.034),vec3(.270,.196,.125),ring*.6+each*.4)*(.62+.6*tone); float worn=smoothstep(3.4,.6,abs(q.y+9.6)+.6*tone)+smoothstep(1.6,.4,abs(q.x+27.5)); colour=mix(colour,colour*1.45+.012,clamp(worn,0.,1.)*.6); height=ring*.0014+(each-.5)*.006; slope=a.slope*.2; rough=.62+.2*ring; lies=2.; }
          else if(zone==3){ // Hall: chequered iron plates over trenches, oil, and tile where nobody walks.
            lay_=laidIn(q+vec2(0.,.35),vec2(1.24,1.86),0.); id=lay_.yz; gap=lay_.x; float each=h31(vec3(id,6.)),plate_=step(abs(q.x),1.9)+step(7.,abs(q.y+14.)+.0)*0.; vec2 d=mat2(.7071,-.7071,.7071,.7071)*q/.055,c=floor(d); vec2 e=fract(d)-.5; e=mod(c.x+c.y,2.)<.5?e.xy:e.yx; float stud=smoothstep(.36,.22,length(e*vec2(1.,2.6)))*smoothstep(.028,.010,px);
            vec3 iron=mix(vec3(.085,.088,.090),vec3(.150,.075,.035),smoothstep(.46,.66,tone+.3*(each-.5)))*(.7+.5*a.tone),tile=mix(vec3(.10,.062,.044),vec3(.185,.115,.078),h31(vec3(floor(q/.31),1.)))*(.6+.7*tone); vec2 t=abs(fract(q/.31)-.5)*.31; float seam=.155-max(t.x,t.y);
            colour=mix(tile,iron+stud*.05,plate_); metal=plate_*.72; rough=mix(.55,.40,plate_)+.2*(a.tone-.5); height=plate_*stud*.0035; gap=mix(seam,gap,plate_); slope=a.slope*.35; float oil=smoothstep(.52,.66,fbm(vec3(q*.7+2.,3.))); colour*=1.-.6*oil; rough=mix(rough,.17,oil); lies=2.; }
          else if(zone==4){ // Terrace: asphalt on concrete, soft and patched, gritted.
            float pebble=n31(p*62.),big_=n31(p*21.); colour=mix(vec3(.034,.036,.037),vec3(.125,.122,.112),smoothstep(.52,.80,pebble))*(.7+.6*tone); height=pebble*.004+big_*.003; slope*=.6; float seam=1.-smoothstep(.0,.04,abs(mod(q.x+.4*sin(q.y*.5),3.4)-1.7)); colour=mix(colour,vec3(.012),seam*.8); rough=.86-.5*seam; lies=.51; }
          else if(zone==5){ // Court: basalt setts laid in rings about the lighthouse.
            vec2 c=q-vec2(${tower}); float r=length(c),row=floor(r/.27),many=floor(6.2832*(row+.5)*.27/.40),turn=atan(c.x,c.y)/6.2832*many+.5*mod(row,2.); vec2 f=vec2(fract(turn),fract(r/.27)),e=min(f,1.-f)*vec2(.40,.27); gap=min(e.x,e.y); id=vec2(floor(turn),row); float each=h31(vec3(id,3.)); gap+=.012*(n31(p*17.)-.5);
            colour=mix(vec3(.034,.036,.040),vec3(.150,.145,.135),each*.65+a.tone*.35)*(.65+.6*broad); height=smoothstep(.0,.075,gap)*.020+(each-.5)*.012; slope*=.55; rough=.70; lies=.55; }
          else if(zone==6){ // Cellar: slabs of rock under frost.
            lay_=laidIn(q+.07*vec2(n31(p*1.3),n31(p*1.3+5.)),vec2(1.35,.92),1.); id=lay_.yz; gap=lay_.x+.02*(tone-.5); float each=h31(vec3(id,7.)); colour=mix(vec3(.055,.062,.066),vec3(.150,.156,.155),each*.5+a.tone*.5); height=(each-.5)*.02; float frost=smoothstep(.40,.62,fbm(p*1.1+6.)+.10*smoothstep(3.,9.,abs(q.x-22.))); colour=mix(colour,vec3(.40,.47,.49)*(.7+.6*fine),frost*.62); rough=mix(.7,.42,frost); lies=.66; }
          else if(zone==7){ // The mole: blocks a man cannot lift, with a crane track let into them.
            lay_=laidIn(vec2(q.x,q.y-.15),vec2(1.92,1.46),1.); id=lay_.yz; gap=lay_.x+.022*(n31(p*7.)-.5); float each=h31(vec3(id,8.)); colour=mix(vec3(.080,.084,.082),vec3(.225,.220,.200),each*.5+a.tone*.55)*(.60+.75*broad); height=smoothstep(.0,.05,gap)*.012+(each-.5)*.030+dot(vec2(n31(vec3(id,1.)),n31(vec3(id,2.)))-.5,fract(q*.5))*.03; slope*=1.1; lies=.49;
            float rail=min(abs(q.y-28.55),abs(q.y-31.45)); if(abs(q.y-30.)<2.&&rail<.12&&abs(q.x)<30.){ float top=smoothstep(.045,.030,rail); colour=mix(vec3(.03),mix(vec3(.17,.080,.034),vec3(.33,.32,.30),smoothstep(.4,.6,tone)),top); metal=top*.75; rough=mix(.9,.40,top); height=mix(-.03,.004,top); gap=9.; slope*=.3; } }
          else { // Rock, and the sand that lies in it.
            Leaf r=leaf(p,n,2.,2.3),r2=leaf(p+5.,n,0.,.9); colour=mix(vec3(.016,.017,.019),vec3(.088,.086,.084),r.tone*.8+tone*.25)*(.6+.75*broad); rough=.80-.2*r.tone; slope=r.slope*1.5+r2.slope*.6; height=.05*tone; lies=.60; poros=.5;
            float sand=smoothstep(.86,.97,up)*smoothstep(.46,.60,fbm(vec3(q*.55,4.))+.12*smoothstep(-1.5,-2.1,p.y)); float ripple=sin(q.x*13.+4.*n31(vec3(q*1.4,2.))+q.y*5.); colour=mix(colour,mix(vec3(.060,.052,.040),vec3(.155,.138,.105),n31(p*140.)*.5+tone*.5),sand); slope=mix(slope,vec3(ripple*.06,0.,ripple*.03),sand); height=mix(height,ripple*.006,sand); rough=mix(rough,.85,sand);
            float lichen=smoothstep(.60,.70,fbm(p*1.6+11.)+.12*up)*sky*smoothstep(tideMark+.7,tideMark+1.8,p.y); colour=mix(colour,mix(vec3(.22,.195,.085),vec3(.235,.245,.205),step(.5,n31(p*.7)))*(.5+.8*r2.tone),lichen*.55); }
          // Treads: a dark riser line and a worn nosing at every step.
          if(step_>0){ float along=step_==1?q.x:q.y,s=fract(along/.30); float lip=smoothstep(.10,.0,s)+smoothstep(.93,1.,s); colour*=1.-.72*smoothstep(.13,.0,s); colour=mix(colour,colour*1.7+.02,smoothstep(.80,.97,s)); height+=.06*s; gap=9.; }
          float joint=1.-smoothstep(.006,.026+px*.7,gap); colour=mix(colour,vec3(.022,.021,.018),joint*.86); height-=joint*.012; cavity-=joint*.35; metal*=1.-joint;
          ${'' /* dirt banked against every wall */}
          float bank=zone<8?smoothstep(.95,.05,edgeOf(${zoneBoxes()},q)+.8*(broad-.5)):0.; colour=mix(colour,vec3(.040,.035,.028)*(.6+.9*tone),bank*.68*smoothstep(.30,.60,tone+.2*bank)); cavity-=.30*bank;
          float moss=smoothstep(.55,.70,fbm(vec3(q*.8+9.,2.))+.22*joint+.12*bank)*sky*smoothstep(.55,.9,up)*step(-.5,p.y); colour=mix(colour,mix(vec3(.030,.048,.018),vec3(.070,.082,.028),fine),moss*.7); height+=moss*.008*fine; rough=mix(rough,.95,moss);
          // Weed and shell below the high-water mark.
          float weed=air_.y; if(weed>.001){ float clump=smoothstep(.46,.62,fbm(p*vec3(1.9,1.2,1.9)+2.)),crust=smoothstep(.50,.66,n31(p*17.)*.6+n31(p*6.)*.5); if(zone==1||zone==6){ clump*=.25; crust*=.6; } vec3 kelp=mix(vec3(.016,.022,.009),vec3(.075,.078,.024),n31(p*vec3(21.,9.,8.))); colour=mix(colour,mix(vec3(.17,.165,.14),vec3(.33,.32,.28),n31(p*31.))*(.5+.6*tone),weed*crust*(1.-clump)*.55); colour=mix(colour,kelp,weed*clump*.9); height+=weed*(clump*.012*n31(p*vec3(34.,9.,13.))+crust*(1.-clump)*.006*n31(p*44.)); rough=mix(rough,.5,weed*clump); }
          // Rain and standing water. A pool hides what is under it and shows what is above.
          float pool=air_.z*smoothstep(lies+.045,lies+.115,fbm(vec3(q*.36+3.,6.))*.62+broad*.38+.10*joint*.4+.05*(storm-.5)+.05*bank-moss*.06)*smoothstep(.90,.985,up)*step(float(step_),.5); float film=smoothstep(tideAt+.40,tideAt+.06,p.y); pool=max(pool,film*.6);
          float wet=max(air_.x*(.80+.2*tone),pool); colour*=mix(1.,.46,wet*poros); colour*=mix(1.,.62,pool); rough=mix(rough,mix(.42,.24,wet),wet*.9); rough=mix(rough,.055,pool); height=mix(height,-.004,pool*.95); slope*=1.-.96*pool; metal*=1.-.85*pool;
          ring_=vec2(0.); if(sky>.5&&px<.05) ring_=rings(q,.35+.5*storm)*mix(.10,.42,pool)*smoothstep(.05,.012,px);
          diffuseColor.rgb=max(colour,vec3(.003)); rough_=clamp(rough,.05,1.); metal_=clamp(metal,0.,1.); height_=height; slope_=slope; wetness=max(pool,wet*.42); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rough_;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metal_;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=bump(-vViewPosition,normal,height_,1.,faceDirection); normal=dent(-vViewPosition,normal,land,slope_+vec3(ring_.x,0.,ring_.y),faceDirection);')
      // A lamp in a pool is spread a little: sharp, it is hundreds of times brighter than all round it.
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nfloat mirror=material.roughness; material.roughness=max(mirror,.30);')
      .replace('#include <lights_fragment_maps>', 'material.roughness=mirror;\n#include <lights_fragment_maps>')
      .replace('#include <aomap_fragment>', shade).replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a=1.-wetness;')
  }
  m.customProgramCacheKey = () => 'breakwater-ground'; return m
}
// The floor a point is on, as a box, for the dirt along its edges.
function zoneBoxes() { const f = floors.filter(f => !f.reach && !f.axis && f.id !== 'reef'); return f.reduceRight((rest, f) => `(zone==${paving[f.id]}?${box(f)}:${rest})`, 'vec4(-99.,-99.,99.,99.)') }
