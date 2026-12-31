// The Necropolis, drawn. Blood sculpts the masonry and the growth
// (design/forge/land.blood); this file lays them out from afterglow/maps.js,
// moves whatever design/arena.js says has moved, lights each place its own way
// and paints the floor and the sky. The plan is in design/MAP.md.
import * as T from 'three'
import { forms, layers } from './forge.js'
import { FIRES, bask, hall } from './glow.js'
import { fast, grain, noise, surface, parting, parts } from './surface.js'
import { brazier, createLookout } from './lookout.js'
import { layout } from './arena.js'
import { createStory } from './story.js'
import { createVaults, kilns } from './vaults.js'
import { maps } from '../afterglow/maps.js'
const map = maps.necropolis
// What to cast. v is the voxel in metres, or one for each layer; far is how
// much coarser the copy drawn from a distance is. Pieces no one can walk up to
// are cast once.
const pieces = {
  bellhouse: { v: { 0: .125, 1: .10, 2: .10, 3: .06, 6: .07 }, far: 2 }, kiln: { v: { 0: .105, 1: .09, 3: .06, 5: .09 }, far: 2 }, ossuary: { v: { 0: .11, 1: .075, 4: .058 }, far: 2.1 }, saint: { v: { 0: .10, 1: .072, 6: .05 }, far: 2 },
  foot: { form: 'pillar', a: 0, v: .05, far: 2 }, shaft: { form: 'pillar', a: 1, v: .058, far: 2 }, cracked: { form: 'pillar', a: 2, v: .058 }, drums: { form: 'pillar', a: 3, v: .058, far: 2 },
  screen: { v: .036, far: 2 }, rampart: { a: 0, v: .062, far: 2.1 }, rampart1: { form: 'rampart', a: 1, v: .062, far: 2.1 }, breach: { form: 'rampart', a: 2, v: .062 }, heap: { v: .075, far: 2 }, rubble: { v: .06 },
  tomb: { v: { 0: .034, 1: .032 }, far: 2 }, altar: { a: 0, v: .03, far: 2 }, slab: { form: 'altar', a: 1, v: .03, far: 2 }, keystone: { v: .05 }, bell: { v: .035 }, brazier: { v: .03, far: 2 }, chain: { v: .024 }, censer: { v: .03 }, grate: { v: .028 }, creeper: { v: .055, far: 2 }, graves: { v: .05, far: 2 },
  front: { a: 0, v: .22 }, door: { form: 'front', a: 1, v: .09 }, window: { a: 0, v: .15 }, window1: { form: 'window', a: 1, v: .15 }, sealed: { a: 0, v: .12 }, leaf: { form: 'sealed', a: 1, v: .06 }, statue: { v: .09 }, hive: { v: .17 },
  pier: { v: .10 }, rib: { a: 0, v: .11 }, ruin: { form: 'rib', a: 1, v: .11 }, buttress: { v: .16 }, carcass: { v: .11 }, crag: { v: .15 }, lure: { v: .13 }, polyp: { v: .12 }, shard: { v: .09 }, keep: { v: .45 }
}
const request = (name, layer, far = false) => { const p = pieces[name], v = p.v[layer] ?? p.v; return typeof v === 'number' ? { form: forms[p.form ?? name], layer, voxel: +(v * (far ? p.far : 1)).toFixed(4), a: p.a ?? 0, b: 0, c: 0 } : null }
export const worldCastings = () => Object.entries(pieces).flatMap(([name, p]) => layers.flatMap((_, i) => (p.far ? [false, true] : [false]).map(far => request(name, i, far)))).filter(Boolean)
// The floor is level to six metres past the masonry. Beyond that it climbs in
// broken terraces, then falls away: the minster stands on a rock in the mist.
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }, mix = (a, b, k) => a + (b - a) * k
export function ground(x, z) {
  const out = Math.hypot(Math.max(0, Math.abs(x) - 22.5), Math.max(0, -40 - z, z - 36)); if (!out) return 0
  const wave = Math.sin(x * .19 + 1.3 * Math.sin(z * .11)) + .8 * Math.cos(z * .23 - x * .09), h = smooth(0, 13, out) * (Math.abs(x) < 13 ? 2.4 : 3.6 + 1.7 * wave), step = 1.05, n = Math.floor(h / step)
  return Math.max(0, (n + smooth(.6, 1, h / step - n)) * step) - 46 * smooth(17, 31, out + 2.6 * wave + 1.4 * Math.sin(x * .7) * Math.cos(z * .8))
}
// Distance to the nearest crack in a warped, broken cell pattern: fissures
// branch and meet at angles where contour lines would only loop.
const fissures = `
vec2 h22(vec2 p){return vec2(h31(vec3(p,1.7)),h31(vec3(p,9.2)));}
float fissure(vec2 p,float k){ p+=k*.34*(vec2(n31(vec3(p*1.7,0.)),n31(vec3(p*1.7,4.)))-.5)+k*.13*(vec2(n31(vec3(p*6.3,1.)),n31(vec3(p*6.3,5.)))-.5);
  vec2 c=floor(p),f=fract(p),near=vec2(0.),to=vec2(0.); float d=9.; for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){vec2 g=vec2(i,j),r=g+h22(c+g)-f;float m=dot(r,r);if(m<d){d=m;to=r;near=g;}}
  d=9.; for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){vec2 g=vec2(i,j),r=g+h22(c+g)-f;if(dot(to-r,to-r)>.0001)d=min(d,dot(.5*(to+r),normalize(r-to)));} return d; }
float box2(vec2 p,vec4 b){vec2 d=abs(p-b.xy)-b.zw;return length(max(d,0.))+min(max(d.x,d.y),0.);}`
const channels = map.props.filter(p => p.kind === 'channel'), blocks = map.walls.slice(0, 4), key = map.props.find(p => p.kind === 'keystone')
// One floor, five histories: a worn processional way, a black sun set in the
// crossing, a chequered choir, scorched court, sunken garden, muddy yard.
function paving(w) {
  const g = new T.PlaneGeometry(132, 150, 150, 170).rotateX(-Math.PI / 2).translate(0, 0, -4), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, ground(p.getX(i), p.getZ(i))); g.computeVertexNormals()
  const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: .85 }), flow = { clock: { value: 0 }, vein: { value: new T.Color(w.vein) }, veins: { value: w.veins }, blocks: { value: blocks.map(b => new T.Vector4(...b)) }, fire: { value: channels.map(c => new T.Vector4(c.x, c.z, c.box[0], c.box[1])) }, heat: { value: channels.map(() => 0) }, struck: { value: new T.Vector3(key.x, key.z, 0) } }
  flow.district = { value:new T.Vector4(0,0,0,0) }
  flow.dial = { value:0 }
  m.userData.flow = flow; m.customProgramCacheKey = () => 'paving-minster'
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, flow, grain); s.vertexShader = 'varying vec3 land;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nland=position;')
    s.fragmentShader = 'varying vec3 land; uniform float clock,veins,heat[3],dial; uniform vec3 vein,struck; uniform vec4 blocks[4],fire[3],district; float seam,wet_,high_,burn_; vec3 slope_; vec2 grit_;\n' + fast + fissures + '\n' + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec2 q=land.xz; float wild=smoothstep(.02,.7,abs(land.y)),out_=box2(q,vec4(0.,-2.5,16.,25.5)); float near_=fwidth(q.x)+fwidth(q.y),far=smoothstep(.004,.03,near_);
          float big=fbm(vec3(q*.45,1.)),mid=fbm(vec3(q*3.2,2.)),fine=n31(vec3(q*34.,4.)),edge_=(big-.5)*2.4;
          float garden=smoothstep(-6.2,-8.2,q.x+edge_)*smoothstep(-13.,-9.6,q.y+edge_)*smoothstep(7.,4.,q.y+edge_),court=smoothstep(5.6,8.,q.x+edge_)*smoothstep(-12.5,-9.6,q.y+edge_)*smoothstep(8.,4.4,q.y+edge_),choir=step(q.y,-15.),yard=smoothstep(10.6,13.,q.y+edge_);
          // On a pilgrimage each district keeps its own floor right up
          // to the iron partitions, including the shared central aisle.
          garden=max(garden,district.y*(1.-smoothstep(-.5,1.,q.x))*smoothstep(-11.,-9.,q.y)*(1.-smoothstep(4.5,6.,q.y)));
          court=max(court,district.z*smoothstep(-1.2,-.25,q.x)*smoothstep(-11.,-9.,q.y)*(1.-smoothstep(4.5,6.,q.y)));
          // Setts in a running bond; wide slabs down the way and in the yard; square tiles laid cornerwise in the choir.
          float way=smoothstep(1.98,1.93,abs(q.x))*(1.-choir); vec2 sz=mix(vec2(1.18,.74),vec2(1.93,1.32),step(.5,max(way,step(11.8,q.y)))); vec2 u=q; float bond=1.;
          if(choir>.5){ u=mat2(.7071,-.7071,.7071,.7071)*q; sz=vec2(1.05); bond=0.; }
          float row=floor(u.y/sz.y); vec2 c=vec2(u.x/sz.x+bond*(.5*mod(row,2.)+.13*sin(row*7.)),u.y/sz.y),id=vec2(floor(c.x),row),f=fract(c); vec3 s3=vec3(id,3.+way);
          float a=h31(s3),b=h31(s3+5.),chipd=(fbm(vec3(q*4.6,8.))-.5)*.050; vec2 e=min(f,1.-f)*sz; float gap=min(min(e.x,e.y),min(choir>.5||abs(q.x)>2.5?9.:abs(abs(q.x)-1.955),min(abs(q.y+15.),abs(q.y-11.8))))+chipd*smoothstep(.0,.03,min(e.x,e.y)),joint=(1.-smoothstep(.012,.046+fwidth(gap),gap))*(1.-.5*far);
          float broken=step(.62,b),crack=0.; if(broken>0.) crack=1.-smoothstep(.0,.012+near_*.5,abs(fbm(vec3(q*1.1,id.x))-.5));
          float inset=smoothstep(.0,.07+near_*3.,gap),slabH=inset*(.024+(a-.5)*.022+dot(f-.5,vec2(a-.5,b-.5))*.045*(1.-.6*choir))+mid*.010+fine*.0016-crack*.006;
          vec3 stone=mix(vec3(.105,.094,.088),vec3(.200,.178,.160),a*.7+b*.2);
          stone=mix(stone,mix(vec3(.175,.155,.135),vec3(.255,.228,.195),a),way*.8); stone=mix(stone,mix(vec3(.045,.043,.050),vec3(.245,.222,.200),step(.5,fract((id.x+id.y)*.5)))*(.75+.5*a),choir*.92);
          stone=mix(stone,vec3(.052,.043,.040)*(.6+.9*a),court*.9); stone=mix(stone,vec3(.120,.130,.112)*(.6+.7*a),garden*.75); stone=mix(stone,vec3(.130,.132,.140)*(.65+.6*a),yard*.6*(1.-way*.6));
          stone*=(.60+.75*mid)*(.62+.62*big);
          // The gatekeeper's seal in the yard. Inlay and stone wear
          // together, with the metal worn through along the cart track.
          if(district.x>.5 && q.y>5.2 && q.y<23.){
            vec2 v=abs(q-vec2(.35,13.9));
            float d=length(v), diamond=v.x+v.y, aa=near_+.006;
            float mark=min(abs(d-3.3)-.055,abs(d-3.14)-.025);
            mark=min(mark,abs(diamond-2.58)-.070);
            mark=min(mark,abs(diamond-2.28)-.026);
            mark=min(mark,max(abs(d-2.4)-.69,min(v.x,v.y)-.036));
            mark=min(mark,max(abs(v.x-1.67)-.048,3.34-d));
            float metal=(1.-smoothstep(-aa,aa,mark))*smoothstep(.31,.57,mid+.12*big);
            stone=mix(stone,vec3(.046,.063,.086)*(.58+.88*mid),(1.-smoothstep(3.18,3.23,d))*.87);
            stone=mix(stone,vec3(.33,.245,.115)*(.56+.81*fine),metal);
            slabH-=.005*metal;
          }
          // Inlaid metal: a black sun with bent rays in the crossing, one great ring in the choir.
          vec2 sq=q-vec2(0.,-2.5); float sr=length(sq),ang=atan(sq.x,sq.y)+.16*sin(sr*2.6),seg=abs(fract(ang/6.2832*16.+.5)-.5)/16.*6.2832*sr,ink=0.;
          if(sr<4.4){ float aa=near_*.8+.004; ink=max(smoothstep(aa,-aa,abs(sr-4.05)-.10),smoothstep(aa,-aa,abs(sr-3.80)-.035)); ink=max(ink,smoothstep(aa,-aa,max(seg-.21*(3.7-sr)/2.1,abs(sr-2.62)-1.0))); ink=max(ink,max(smoothstep(aa,-aa,abs(sr-1.38)-.05),smoothstep(aa,-aa,sr-1.12))); }
          // The astrolabe's brass dial surrounds the old black sun.
          if(dial>.5 && sr<5.82){
            float aa=near_+.005, turn=atan(sq.x,sq.y)/6.283185;
            float hour=abs(fract(turn*12.+.5)-.5);
            float tick=abs(fract(turn*60.+.5)-.5);
            float band=min(abs(sr-5.52)-.064,abs(sr-4.45)-.042);
            band=min(band,max(abs(sr-5.24)-.14,tick*.51-.032));
            band=min(band,max(abs(sr-4.96)-.43,hour*2.59-.046));
            band=min(band,abs(abs(sr-4.78)+hour*2.35-.20)-.044);
            float inlay=(1.-smoothstep(-aa,aa,band))*smoothstep(.23,.51,mid+.21*big);
            vec3 basalt=vec3(.040,.040,.080)*(.34+mid+.34*big);
            stone=mix(stone,basalt,(1.-smoothstep(5.5,5.67,sr))*.88);
            stone=mix(stone,vec3(.44,.26,.074)*(.44+.62*fine),inlay);
            slabH-=.009*inlay;
          }
          float cr=length(q-vec2(0.,-21.)); if(cr<5.6){ float t=abs(fract(atan(q.x,q.y+21.)/6.2832*36.)-.5); float aa=near_*.8+.004; ink=max(ink,max(smoothstep(aa,-aa,abs(cr-4.9)-.10),max(smoothstep(aa,-aa,abs(cr-5.35)-.035),smoothstep(aa,-aa,max(abs(cr-5.12)-.10,(.30-t)*.9))))); }
          if(ink>0.) ink*=1.-smoothstep(.53,.60,fbm(vec3(q*.9+11.,2.))+.10*broken); stone=mix(stone,vec3(.018,.016,.018)+vec3(.20,.115,.045)*step(1.25,sr)*mid*step(sr,6.),ink*.94); slabH-=ink*.004;
          stone=mix(stone,vec3(.030,.026,.024),max(joint,crack)*.88);
          // What happened here: soot, old blood, drag marks, dirt banked against every wall.
          float wall=9.; for(int i=0;i<4;i++) wall=min(wall,box2(q,blocks[i])); wall=min(wall,max(0.,-out_));
          float bank=smoothstep(1.5+1.3*(big-.5)*2.,.0,wall)*(1.-wild); vec3 dirt=mix(vec3(.050,.042,.036),vec3(.030,.040,.032),garden)*(.6+.8*mid); stone=mix(stone,dirt,bank*.8*smoothstep(.30,.62,mid+.25*bank));
          float stain=smoothstep(.35,.62,mid+.1); if(stain*(1.-court)*(1.-wild)>0.) stain*=smoothstep(.60,.72,fbm(vec3(q*.62+20.,5.))); stone=mix(stone,vec3(.050,.014,.010)*(.6+.8*fine),stain*.62*(1.-court)*(1.-wild));
          float rut=smoothstep(.35,.75,n31(vec3(q.x*2.3+sin(q.y*.35)*1.6,q.y*.11,9.)))*yard; stone=mix(stone,vec3(.060,.052,.046)*(.6+.8*mid),max(rut*.65,yard*smoothstep(.52,.66,big)*.7)); slabH-=rut*.012;
          float soot=0.; burn_=0.; for(int i=0;i<3;i++){ float d=box2(q,fire[i]); soot=max(soot,smoothstep(1.9+mid,.0,d)); float in_=smoothstep(.0,-.07,d); burn_+=in_*(.10+heat[i]*(1.1+1.4*n31(vec3(q*3.,clock*2.2)))*smoothstep(.25,.75,n31(vec3(q*5.,clock*1.1))+.35*heat[i])); stone=mix(stone,vec3(.006,.004,.003),in_); slabH=mix(slabH,-.08,in_); }
          float blast=smoothstep(1.7,.2,length(q-vec2(-4.2,4.2))+edge_*.3)+smoothstep(2.1,.3,length(q-vec2(5.6,-18.5))+edge_*.3)+smoothstep(1.6,.2,length(q-vec2(2.8,12.2))+edge_*.3); soot=max(soot,clamp(blast,0.,1.)); stone*=1.-.72*soot;
          // Coals still breathe under the court.
          if(court>.02){ float v=fissure(q*.62+3.,1.); burn_+=court*(1.-smoothstep(.0,.010+.020*n31(vec3(q*2.7,3.)),v))*smoothstep(.60,.76,n31(vec3(q*.33,7.)))*(.25+.35*sin(clock*.9+q.x)*.5+.18)*(1.-bank)*.55; }
          // Where the keystone lands the floor breaks outward.
          if(struck.z>.0){ vec2 d=q-struck.xy; float r=length(d),n=9.,t=atan(d.x,d.y)+.35*sin(r*2.3)+.5*(mid-.5); float s=abs(fract(t/6.2832*n)-.5)/n*6.2832*r; float split=max(1.-smoothstep(.0,.05+.05*(3.-r),s),1.-smoothstep(.0,.05,abs(r-1.7-.3*sin(t*4.))))*smoothstep(3.6,1.2,r)*struck.z; stone=mix(stone,vec3(.012,.010,.010),split); slabH-=split*.03; }
          // The aisle under the Prior is a frayed processional runner.
          float rug=0.;
          if(district.w>.5){
            float edge=abs(q.x)+.095*(mid-.5)+.17*(big-.5)+.035*(fine-.5);
            float worn=max(edge-1.62,max(q.y+13.82,-24.95-q.y)+.3*(mid-.5)+.1*(fine-.5));
            rug=1.-smoothstep(-near_,near_,worn);
            float border=min(abs(edge-1.39)-.036,abs(edge-1.51)-.023);
            float braid=abs(fract(q.y*1.85)-.5)*.2+abs(edge-1.24);
            border=min(border,abs(braid-.096)-.024);
            vec3 dye=mix(vec3(.107,.006,.009),vec3(.375,.205,.068),(1.-smoothstep(-near_,near_,border))*smoothstep(.29,.53,mid));
            stone=mix(stone,dye*(.49+fine*.48+mid*.40)*(.43+big)*(1.-soot*.5),rug);
            slabH=mix(slabH,.051+slabH*.18+fine*.002,rug);
          }
          // Bare rock and the veins in it are only worked out where some of them shows.
          vec2 along=q+vec2(land.y*.6,land.y*.45); float rock=0.,rock2=0.,ridge=9.,grown=max(garden,smoothstep(.3,1.6,out_)*(1.-yard*.5)); if(wild>.001||grown>.02){ rock=fbm(vec3(q*1.7,land.y*1.7)); rock2=fbm(vec3(q*7.,land.y*7.)); float big_=fissure(along*.17,1.)/.17; ridge=big_; if(big_<1.6) ridge=min(big_,.05+fissure(along*.55+9.,.7)/.55+.5*smoothstep(.0,1.6,big_)); }
          vec3 raw=mix(vec3(.040,.032,.050),vec3(.125,.098,.128),rock*.7+rock2*.35); float patchy=smoothstep(.40,.62,n31(vec3(q*.13+7.,3.)));
          seam=(1.-smoothstep(.0,.030+.10*smoothstep(.55,.8,rock),ridge))*smoothstep(.36,.62,n31(vec3(along*.16,5.)))*(.35+1.1*rock2)*mix(max(patchy,garden*.7)*grown*max(joint,.35),1.,wild)*(1.-bank*.5);
          float moss=max(garden*.95,patchy*smoothstep(.0,2.5,out_)+.5*bank*(1.-court))*smoothstep(.40,.60,mid+joint*.25)*(1.-wild)*(1.-court); stone=mix(stone,mix(vec3(.030,.062,.050),vec3(.052,.070,.030),big)*(.5+fine),moss*.78); slabH+=moss*.012*fine;
          float pool=smoothstep(.50,.60,fbm(vec3(q*.33+3.,6.))+(.5-a)*.05-.06*court+.03*yard)*(1.-wild)*(1.-moss*.6)*(1.-court*.85)*(1.-way*.6); pool*=1.-rug; wet_=max(max(pool,joint*.25*big),max(ink*.55,.35*way*smoothstep(1.7,.3,abs(q.x))))*(1.-rug); high_=mix(mix(slabH,-.004,pool*.93),rock*.16+rock2*.05,wild);
          Leaf pv=leaf(land,vec3(0.,1.,0.),6.,1.6); Leaf rk=pv; if(wild>.01) rk=leaf(land,normalize(cross(dFdy(land),dFdx(land)))+1e-4,2.,2.6); grit_=vec2(pv.tone,pv.proud); slope_=mix(pv.slope*1.7*(1.-.93*pool)*(1.-.6*moss),rk.slope*1.2,wild); stone*=(.62+.72*pv.tone)*(.72+.56*pv.proud); raw*=.55+.95*rk.tone; vec3 col=mix(stone,raw,wild); col*=mix(1.,.42,pool); col*=1.-.7*(1.-smoothstep(.02,.30,ridge))*max(wild,max(patchy,garden)*.5); diffuseColor.rgb=col; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(mix(.62+.42*grit_.x-.10*grit_.y,.10,wet_),.08,1.);')
      // Pools mirror the sky, but a lamp's own reflection is spread wide: sharp, it
      // was hundreds of times brighter than anything near it and bloomed the picture white.
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nfloat mirror=material.roughness; material.roughness=max(mirror,.40);')
      .replace('#include <lights_fragment_maps>', 'material.roughness=mirror;\n#include <lights_fragment_maps>')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=bump(-vViewPosition,normal,high_,1.15,faceDirection); normal=dent(-vViewPosition,normal,land,slope_,faceDirection);')
      // The sky lights the floor a little more than it should, so that dark
      // bodies still show against it where the sun does not reach.
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=1.5; reflectedLight.directSpecular=reflectedLight.directSpecular/(1.+1.9*max(reflectedLight.directSpecular.r,max(reflectedLight.directSpecular.g,reflectedLight.directSpecular.b)));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vein*veins*1.5*seam*(.55+.45*sin(clock*1.4+n31(vec3(land.xz*.2,0.))*14.))+vec3(1.,.24,.045)*burn_*2.6;')
    // How dry the floor is goes out as alpha, for the reflections in lens.js.
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a=1.-wet_*.95;'); bask(s, 'land', { feet: true })
  }
  const o = new T.Mesh(g, m); o.name = 'floor'; o.renderOrder = 1; o.receiveShadow = true; o.userData = { part: 'floor', joint: 'world', material: 'flagstone', settings: ['world.vein', 'world.veins', 'world.fog'], source: 'design/world.js' }; return o
}
// Each place has its own air. The colour is mixed into the theme's fog.
const airs = [[0, -2.5, 7, null, 0], [-11.4, -2.5, 6.5, 0x1d4a38, .62], [11.4, -2.5, 6.5, 0x51240f, .60], [0, 17, 9, 0x24344f, .60], [0, -21.5, 8, 0x4a2f3a, .55]].map(([x, z, r, c, k]) => ({ x, z, r, c: c && new T.Color(c), k }))
// Old window glass: small leaded quarrels in four colours, most of them gone.
function stained(clock) {
  const m = new T.MeshStandardMaterial({ color: 0x10141a, roughness: .16, metalness: .2, emissive: 0xffffff, side: T.DoubleSide }); m.customProgramCacheKey = () => 'stained'
  m.onBeforeCompile = s => { s.uniforms.clock = clock; s.vertexShader = 'varying vec3 vPane;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvec4 gp=vec4(transformed,1.);\n#ifdef USE_INSTANCING\ngp=instanceMatrix*gp;\n#endif\nvPane=(modelMatrix*gp).xyz;')
    s.fragmentShader = 'varying vec3 vPane; uniform float clock;\n' + noise + s.fragmentShader.replace('#include <emissivemap_fragment>', `vec2 pane=vec2(vPane.x+vPane.z,vPane.y)*vec2(3.4,2.3); pane=vec2(pane.x+pane.y,pane.x-pane.y); vec2 cell=floor(pane),lead=min(fract(pane),1.-fract(pane)); float a=h31(vec3(cell,3.)),b=h31(vec3(cell,8.)); if(n31(vec3(cell*.31,5.))+.35*(a-.5)<.44) discard;
      vec3 tone=a<.42?vec3(.10,.17,.42):a<.66?vec3(.36,.035,.045):a<.86?vec3(.42,.25,.07):vec3(.05,.26,.20); totalEmissiveRadiance=tone*(.35+.75*b)*.62*smoothstep(.03,.09,min(lead.x,lead.y))*(.9+.1*sin(clock*.6+b*9.));`) }
  return m
}
// Everything that stands still, as bare coloured triangles for the light tracer:
// a, b, c and the colour as one number. key changes whenever the scene does.
const restless = new Set(['shaft', 'cracked', 'drums', 'chain', 'censer', 'keystone', 'rubble', 'breach', 'heap', 'screen', 'grate', 'shard', 'keep', 'crag', 'carcass', 'bell', 'slab', 'graves', 'creeper'])
const tints = { plate: [.115, .100, .090], trim: [.23, .19, .165], under: [.030, .020, .036], steel: [.05, .046, .042], bone: [.30, .25, .17], ember: [.02, .015, .012], edge: [.02, .03, .03], glass: [.03, .03, .05] }
export function traced(world, T, solid = true) {
  const out = [], v = new T.Vector3(), seen = new Set(), told = []
  for (const o of world.root.children) { if (!o.isInstancedMesh || !tints[o.userData.material] || restless.has(o.name)) continue; const id = o.name + o.userData.material; if (seen.has(id)) continue; seen.add(id)
    const list = world.listing(o.name); if (!told.includes(o.name)) told.push(o.name, ...list.flatMap(x => x.off ? ['-'] : x.x.elements.map(n => +n.toFixed(2)))); if (!solid || o.userData.material === 'glass') continue
    const p = o.geometry.attributes.position, index = o.geometry.index
    for (const x of list) { if (x.off) continue; const c = x.tint, t = tints[o.userData.material].map((k, i) => Math.min(255, Math.round(k * 255 * [c.r, c.g, c.b][i]))), hue = t[0] | t[1] << 8 | t[2] << 16, at = []
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(x.x); at.push(v.x, v.y, v.z) } for (let i = 0; i < index.count; i += 3) { for (let k = 0; k < 3; k++) { const j = index.getX(i + k) * 3; out.push(at[j], at[j + 1], at[j + 2]) } out.push(hue) } } }
  let key = 2166136261; for (const c of JSON.stringify([told, world.sources.map(s => [s.at.toArray().map(n => +n.toFixed(2)), s.r]), map.walls])) key = Math.imul(key ^ c.charCodeAt(0), 16777619)
  return { faces: Float32Array.from(out), count: out.length / 10, key: (key >>> 0).toString(36) }
}
export function createWorld(doc, foundry) {
  const w = doc.world, root = new T.Group(), many = new Map(), at = new T.Object3D(), V = T.Vector3; root.name = 'Necropolis'
  const clock = { value: 0 }, fervour = { value: 1 }
  // Fire and ichor are alive: crust drifts over the coals, light runs in the pods.
  const lit = (color, power, coal) => { const m = new T.MeshStandardMaterial({ color: 0x060505, roughness: .6, emissive: color, emissiveIntensity: power }); m.onBeforeCompile = s => { s.uniforms.clock = clock; s.uniforms.fervour = fervour
    s.vertexShader = 'varying vec3 vGround;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvec4 gp=vec4(transformed,1.);\n#ifdef USE_INSTANCING\ngp=instanceMatrix*gp;\n#endif\nvGround=(modelMatrix*gp).xyz;')
    s.fragmentShader = 'varying vec3 vGround; uniform float clock,fervour;\n' + noise + s.fragmentShader.replace('#include <emissivemap_fragment>', coal ? 'float crust=smoothstep(.34,.62,fbm(vGround*3.4+vec3(0.,-clock*.25,0.))+.25*(n31(vGround*17.)-.5)); totalEmissiveRadiance*=(.035+crust*crust)*fervour*(.85+.15*sin(clock*7.+vGround.x*3.));' : 'totalEmissiveRadiance*=.55+.6*n31(vGround*3.+vec3(0.,-clock*.7,0.))+.2*sin(clock*1.3+vGround.x+vGround.z);') }
    m.customProgramCacheKey = () => coal ? 'coal' : 'ichor'; return m }
  // One material per sculpted layer; the forge's layer names are the suit's.
  const layerwork = () => ({
    plate: surface('stone', { color: 0x5d5753, roughness: .88, wear: .6 }), trim: surface('stone', { color: 0x8c8177, roughness: .82, wear: .6 }), under: surface('flesh', { color: 0x352a3c, roughness: .36, wear: .4 }),
    steel: surface('trim', { color: 0x3b3835, roughness: .55, metalness: .9, wear: .9 }), bone: surface('bone', { color: 0xa8997c, roughness: .78, wear: 1 }), ember: lit(0xff6a1e, 5.5, true), edge: lit(w.vein, 1.5 * Math.max(.25, w.veins)),
    glass: stained(clock)
  }), m = layerwork(), slim = layerwork(); for (const it of Object.values(slim)) if (it !== slim.glass) parts(it)
  // What can come between the camera and the fighter; see parting in surface.js.
  const lean_ = new Set(['shaft', 'cracked', 'chain', 'censer', 'brazier', 'creeper', 'lure', 'bellhouse', 'kiln', 'ossuary', 'saint'])
  // Long walls are laid in courses of squared blocks; carving and drums are not.
  const walling = { plate: surface('stone', { color: 0x5d5753, roughness: .88, wear: .6, laid: 1 }) }, thick = { plate: parts(surface('stone', { color: 0x5d5753, roughness: .88, wear: .6, laid: 1 })) }, coursed = new Set(['bellhouse', 'kiln', 'ossuary', 'saint', 'front', 'window', 'window1', 'buttress', 'sealed', 'keep', 'breach', 'rampart', 'rampart1'])
  const linked = { keep: ['world.spires'], lure: ['world.growth', 'world.vein'], polyp: ['world.growth', 'world.vein'], hive: ['world.growth', 'world.vein'], creeper: ['world.growth', 'world.vein'], shard: ['world.growth', 'world.vein'] }
  const tag = (o, name, material) => { o.name = name; o.userData = { part: name, joint: 'world', material, settings: ['world.fog', ...(linked[name] ?? [])], source: 'design/forge/land.blood' }; o.receiveShadow = true; return o }
  // Every instance is kept with its matrix, so a prop can be moved or hidden.
  const white = new T.Color(1, 1, 1)
  const spot = (name, x, z, { y = ground(x, z), yaw = 0, s = 1, sy = s, tint = white, turn, off = false } = {}) => { at.position.set(x, y, z); turn ? at.rotation.set(turn[0], turn[1], turn[2], 'YXZ') : at.rotation.set(0, yaw, 0, 'YXZ'); at.scale.set(s, sy, s); at.updateMatrix(); const o = { x: at.matrix.clone(), tint: tint === white ? white : new T.Color(...tint), off, ball: new T.Sphere() }; (many.get(name) ?? many.set(name, []).get(name)).push(o); return o }
  const floor = paving(w), flow = floor.material.userData.flow; root.add(floor); const grown = list => list.slice(0, Math.round(list.length * w.growth))

  // The four blocks, each its own stone.
  const kinds = [['bellhouse', [.84, .98, .90]], ['kiln', [.50, .42, .39]], ['ossuary', [1.35, 1.24, 1.06]], ['saint', [1.02, 1.10, 1.26]]]
  kinds.forEach(([name, tint], i) => spot(name, map.walls[i][0], map.walls[i][1], { yaw: map.walls[i][4], tint }))
  for (const [x, z, yaw] of map.stones.slice(0, -1)) spot('tomb', x, z, { yaw, tint: x < -8 ? [.80, .96, .84] : z > 12 ? [.90, .96, 1.1] : [1, 1, 1] })
  { const [x, z] = map.stones.at(-1); spot('altar', x, z, { y: 0, tint: [1.25, 1.12, .98] }) }
  // The low outer wall, four metres at a time. Gates that break through it are
  // whole until their stage.
  const breaks = map.gates.filter(g => g.kind === 'break').map(g => ({ ...g, parts: [] }))
  const wall = (x, z, yaw, i, low) => { const gate = breaks.find(g => Math.hypot(g.x - x, g.z - z) < 3.2 && Math.abs(Math.abs(g.yaw) - Math.abs(yaw)) < .1 && !g.parts.length)
    const whole = spot(i % 2 ? 'rampart1' : 'rampart', x, z, { y: 0, yaw, sy: low ? .55 : .72 + .2 * Math.abs(Math.sin(x * 3.1 + z * 1.7)), tint: x < -15 && z < 6 ? [.82, .98, .86] : x > 15 && z > -12 && z < 5 ? [.62, .52, .48] : [1, 1, 1] }); if (!gate) return
    const far = [-Math.sin(yaw), -Math.cos(yaw)]; gate.parts.push([whole, false], [spot('breach', x, z, { y: 0, yaw, off: true }), true], [spot('heap', x + far[0] * 2.6, z + far[1] * 2.6, { y: -.1, yaw: yaw + 1, s: .85, off: true }), true]) }
  for (const g of breaks) if (Math.abs(g.x) > 14) wall(Math.sign(g.x) * 16.3, g.z, g.yaw, 0); else wall(g.x, g.z < 0 ? -28.3 : 23.3, g.z < 0 ? 0 : Math.PI, 0)
  const taken = breaks.map(g => Math.abs(g.x) > 14 ? [Math.sign(g.x) * 16.3, g.z] : [g.x, g.z < 0 ? -28.3 : 23.3]), run = (from, to, put) => { let i = 0; const edges = [from, ...taken.filter(([x, z]) => put.on(x, z)).map(([x, z]) => put.along(x, z)).sort((a, b) => a - b).flatMap(v => [v - 2, v + 2]), to]
    for (let e = 0; e < edges.length; e += 2) { const long = edges[e + 1] - edges[e], n = Math.max(0, Math.round(long / 4)); for (let k = 0; k < n; k++) put.wall(edges[e] + long * (k + .5) / n, i++) } }
  for (const s of [-1, 1]) run(-28.4, 23.4, { on: x => x === s * 16.3, along: (x, z) => z, wall: (v, i) => wall(s * 16.3, v, -s * Math.PI / 2, i) })
  run(-16.4, 16.4, { on: (x, z) => z === -28.3, along: x => x, wall: (v, i) => wall(v, -28.3, 0, i, Math.abs(v) < 4.2) }); run(-16.4, 16.4, { on: (x, z) => z === 23.3, along: x => x, wall: (v, i) => wall(v, 23.3, Math.PI, i) })

  // North: the sealed door under the kneeling knight, who holds the sun.
  spot('sealed', 0, -37.5, { y: 0, s: .72, tint: [.95, .92, .95] });
  spot('statue', 0, -52, { yaw: Math.PI, s: 2.35, tint: [.80, .80, .88] })
  // South: the west front with its broken rose. Its great door is design/story.js's.
  spot('front', 0, 32.5, { y: 0, yaw: Math.PI, tint: [1.0, .98, 1.0] })
  // Either side: what is left of the aisles, open wherever the growth came through.
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { const z = -31 + i * 9, gone = s < 0 ? i === 3 || i === 2 : i === 4, yaw = s < 0 ? Math.PI : 0; if (gone) continue
    spot('pier', s * 24, z, { y: 0, yaw: (i + s) * Math.PI / 2 }); spot((i + (s > 0)) % 3 ? 'ruin' : 'rib', s * 24, z, { y: 11.9, yaw })
    if (i < 6 && !(s < 0 && i === 1)) spot((i * 2 + (s > 0)) % 3 ? 'window' : 'window1', s * 25.2, z + 4.5, { y: 0, yaw: -s * Math.PI / 2, s: 1.02, tint: s < 0 ? [.86, .96, .92] : [1, .92, .88] }); if (i % 2) spot('buttress', s * 25.6, z, { y: 0, yaw }) }
  // Two great arches cross the hall between the blocks; both have lost a limb.
  for (const [x, z, y, name] of [[-7.55, -13, 9.1, 'rib'], [7.75, -13, 9.4, 'ruin'], [-7.3, 8.6, 6.4, 'ruin'], [24, -3, 0, '']]) if (name) spot(name, x, z, { y, yaw: x < 0 ? Math.PI : 0 })
  spot('carcass', -29, -6, { y: .4, yaw: .35, s: 1.75 }); spot('carcass', 34, 14, { yaw: -.7, s: 1.3 })
  for (const [x, z, s] of [[-31, -34, 2.0], [32, -38, 2.3], [-35, 8, 1.7], [36, -8, 1.9], [-30, 38, 1.6], [31, 36, 1.8], [-17, -56, 1.6], [18, -58, 1.9]]) spot('crag', x, z, { yaw: x, s, y: ground(x, z) - 1.5 })
  for (const [x, z, s, y] of [[30, -84, 1.25, -26], [-36, -78, 1.1, -24], [-62, -52, 1.2, -30], [66, -46, 1.3, -28], [-78, -6, 1.1, -26], [80, 4, 1.15, -30], [-52, 62, 1.1, -26], [56, 66, 1.2, -28], [-3, 88, 1.3, -30], [24, 104, 1.3, -30], [-13, -108, 1.5, -40]]) spot('keep', x, z, { y, yaw: Math.atan2(-x, -z), s, sy: s * w.spires })
  for (const [x, z, yaw, s] of [[-18.4, 4.6, 1.4, .8], [18.6, -13, 2.2, .9], [18.4, 19, .4, .8], [-19, 20, 2, .9], [-6.5, 26.2, .3, .7], [-4.7, 28.6, 1.2, .55], [4.9, 28.8, 2.9, .55], [9.5, -31.4, 1, .9], [-10.4, -31.6, 2.6, .85], [18.8, 6.4, 0, .7]]) spot('heap', x, z, { y: -.12, yaw, s })
  for (const [x, z, yaw] of [[-18.8, .4, 1.7], [-19.2, -10, 1.5], [-18.6, 13, 1.7], [-12, 25.4, 3], [12.4, 25.6, 3.3], [19, 13.6, -1.5], [-20.4, -5.4, 1.2], [19.2, -21, -1.7]]) spot('graves', x, z, { y: 0, yaw, s: 1.05 })
  // The growth stands outside the wall, and only its roots reach the floor.
  const wild = grown([['hive', -29, 5, 1.05, .4], ['lure', -22.4, -3, .86, 1.2], ['polyp', -22, 8.4, .95, 2], ['hive', 33, -25, 1.15, 2], ['lure', -23.2, -21, .8, 2.6], ['polyp', -22.2, -13.4, .8, 1], ['polyp', 22, 20.6, .8, .5], ['lure', 22.4, -25.6, .8, 4], ['polyp', 27.5, 2, 1.3, 3], ['lure', -26, 28, 1.3, 1.9], ['hive', -14, -47, .7, 1.2], ['polyp', 13.6, -44, 1.1, 2.4]])
  wild.forEach(([name, x, z, s, yaw]) => spot(name, x, z, { yaw, s }))
  // Flat on the floor, climbing a wall, or down the side of a block.
  grown([[-15.2, -4.6, 0, .9, 0], [-14.6, 3.4, 2, .75, 0], [-7.2, -8.9, 1, .55, 0], [-15.9, -1, 1, .95, 1], [-6.98, -13.2, .5, .9, 1], [-11.45, -13.6, 2, 1.0, -1], [-7, 9, 2.4, .8, 1], [15.4, -20, 1, .7, 0], [-14.9, -25.6, .3, .9, 0], [14.6, 20.8, 2, .8, 0], [6.98, -12.4, 1.2, .7, -1], [0, -29.6, .8, 1.1, 0]])
    .forEach(([x, z, r, s, side]) => side ? spot('creeper', x, z, { y: 1.5 + r * .5, s, turn: [r, 0, -side * Math.PI / 2] }) : spot('creeper', x, z, { y: 0, yaw: r, s, sy: s * .7 }))

  // Props the arena moves. Everything here reads its state and nothing else.
  const props = map.props.map(p => { const o = { ...p }, X = 'x', put = (name, more) => spot(name, p[X], p.z, { y: 0, ...more })
    if (p.kind === 'pillar') { const tint = p.x < -6.5 && p.z > -10 ? [.88, 1, .90] : p.x > 7 ? [.70, .60, .55] : [1.05, 1, .95]; o.foot = put('foot', { tint }); o.forms = { standing: put('shaft', { tint }), cracked: put('cracked', { tint, off: true }), fallen: put('drums', { tint, off: true }) }; o.yaw = Math.atan2(p.fall[0], p.fall[1]); o.bits = [.25, .62, .92].map((k, i) => { const d = 1.1 + p.length * k; return spot('rubble', p.x + p.fall[0] * d, p.z + p.fall[1] * d, { y: -.03, yaw: i * 2, s: .62, sy: .42, tint, off: true }) }) }
    if (p.kind === 'censer') { o.bowl = put('censer'); o.links = Array.from({ length: 4 }, () => put('chain')) }
    if (p.kind === 'channel') { const [hw, hd] = p.box, across = hd > hw, long = across ? hd : hw, n = Math.round(long * 2 / 1.22); for (let i = 0; i < n; i++) { const d = -long + (i + .5) * long * 2 / n; spot('grate', p.x + (across ? 0 : d), p.z + (across ? d : 0), { y: .012, yaw: across ? 0 : Math.PI / 2, s: long * 2 / n / 1.22 }) } }
    if (p.kind === 'bell') o.bell = put('bell')
    if (p.kind === 'keystone') { o.stone = put('keystone', { tint: [1.3, 1.2, 1.08] }); o.links = [0, 1, 2].map(i => spot('chain', p.x + Math.sin(i * 2.1) * .7, p.z + Math.cos(i * 2.1) * .7, { y: 15.2 + 1.9 })) }
    if (p.kind === 'screens') o.screens = p.walls.map(i => { const [x, z] = map.walls[i]; return { x, z, whole: spot('screen', x, z, { y: 0, tint: [1.25, 1.16, 1.02] }), bits: spot('rubble', x, z - .7, { y: -.03, yaw: x, s: .75, sy: .4, off: true }) } })
    return o })
  // Chains hang from the arches and stir. [x, top, z, lengths of 2 m]
  const hung = [[-4.6, 12.6, -13, 3], [-2.2, 15.4, -13, 4], [3.6, 13, -13, 3], [-15.9, 13.5, -13, 4], [16.4, 14.5, -4, 4], [-5.1, 10.4, 8.6, 3], [15.8, 13.8, 14, 4], [-16.6, 14, 14, 4]].flatMap(([x, y, z, n], i) => Array.from({ length: n }, (_, k) => ({ o: spot('chain', x, z, { y, s: 1.35 }), p: new V(x, y, z), k, i })))
  // Braziers: a face of a block to hang on, and the altar's own bowl.
  const braziers = map.braziers.map(([x, z], i) => { const alone = Math.abs(x) < 1, side = x < 0 ? 1 : -1, bx = alone ? 0 : x - side * .02; spot('brazier', bx, alone ? z - .62 : z, { y: alone ? 1.38 : brazier, yaw: alone ? 0 : side * Math.PI / 2 }); return new V(alone ? 0 : x + side * .62, alone ? 1.5 : brazier + .11, z) })

  const story = createStory({ map, spot, put: (...a) => put(...a), braziers })
  const herd = [], frustum = new T.Frustum(), lens = new T.Matrix4()
  for (const [name, list] of many) {
    const p = pieces[name], cast = far => layers.map((layer, i) => { const q = request(name, i, far), g = q && foundry.take(q); if (!g) return null
      const o = tag(new T.InstancedMesh(g, (coursed.has(name) && (lean_.has(name) ? thick : walling)[layer]) || (lean_.has(name) ? slim : m)[layer], list.length), name, layer); list.forEach((x, n) => { o.setMatrixAt(n, x.x); o.setColorAt(n, x.tint) }); o.frustumCulled = false; o.userData.shade = !['keep', 'shard', 'crag', 'hive', 'grate'].includes(name) && !['ember', 'edge', 'glass'].includes(layer); o.userData.tall = kinds.some(k => k[0] === name); root.add(o); return o }).filter(Boolean)
    const fine = cast(false), rough = p.far ? cast(true) : [], ball = new T.Sphere(), all = new T.Box3(); for (const o of fine) all.union(o.geometry.boundingBox); all.getBoundingSphere(ball)
    herd.push({ name, list, ball, sets: rough.length ? [fine, rough] : [fine], was: ['', ''] }); for (const x of list) x.ball.copy(ball).applyMatrix4(x.x)
    for (const x of list) x.home = ball
  }
  const move = (o, off = false) => { o.off = off; if (off) return; at.updateMatrix(); o.x.copy(at.matrix); o.ball.copy(o.home).applyMatrix4(o.x); o.new = true }, put = (o, x, y, z, turn, s = 1, sy = s) => { at.position.set(x, y, z); if (turn?.isQuaternion) at.quaternion.copy(turn); else at.rotation.set(...(turn ?? [0, 0, 0]), 'YXZ'); at.scale.set(s, sy, s); move(o) }

  const aloft = grown([[-15, 17, -62, 1.7], [21, 21, -66, 2.1], [-40, 22, -40, 2.4], [43, 16, -18, 1.6], [-34, 19, 26, 1.8], [38, 24, 40, 2.4]])
  const stones = layers.map((layer, n) => { const g = aloft.length && foundry.take(request('shard', n)); if (!g) return null; const o = tag(new T.InstancedMesh(g, m[layer], aloft.length), 'shard', layer); o.frustumCulled = false; aloft.forEach((_, i) => o.setColorAt(i, white)); root.add(o); return o }).filter(Boolean)

  // Banners: torn cloth with the black sun, moved by one wind.
  const cloth = new T.PlaneGeometry(1, 1, 5, 16).translate(0, -.5, 0), rags = [[-6.92, 8.6, -14.6, 1, 1.25, 5.2, 0x6a1512], [6.92, 6.4, -14.4, -1, 0, 0, 0], [-10.3, 4.05, 4.94, 2, 0, 0, 0], [-7.4, 8.9, -15.98, 2, 0, 0, 0], [-10.35, 8.9, -9.92, 0, 1.0, 4.3, 0x6a1512], [-8.05, 8.9, -9.92, 0, 1.0, 5.0, 0x6a1512], [8.0, 4.4, 5.3, 2, 0, 0, 0], [-4.4, 13.4, -13.1, 0, 1.5, 6.6, 0x7a1a14], [3.9, 13.2, -13.1, 0, 1.4, 5.2, 0x7a1a14], [-22.7, 10.4, -22, 1, 1.7, 6.8, 0x3d4a3a], [22.7, 10.4, -13, -1, 1.7, 6.4, 0x5c1e10], [22.7, 10.4, 5, -1, 1.7, 6.8, 0x5c1e10], [22.7, 10.4, 14, -1, 1.7, 5.4, 0x2a3550], [-22.7, 10.4, 14, 1, 1.7, 7, 0x2a3550], [-5.65, 10.1, 31.25, 2, 1.7, 7.4, 0x7a1a14], [5.65, 10.1, 31.25, 2, 1.7, 6.2, 0x7a1a14], [-3.1, 7.6, -36.0, 0, 1.0, 4.4, 0x7a1a14], [3.1, 7.6, -36.0, 0, 1.0, 3.8, 0x7a1a14]].filter(r => r[4])
  const weave = new T.MeshStandardMaterial({ color: 0xffffff, roughness: .93, side: T.DoubleSide }); weave.customProgramCacheKey = () => 'banner'
  weave.onBeforeCompile = s => { s.uniforms.clock = clock; s.vertexShader = 'uniform float clock; varying vec2 cloth_; varying float who;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      cloth_=vec2(position.x+.5,-position.y); who=fract(instanceMatrix[3].x*.37+instanceMatrix[3].z*.71); float hang=cloth_.y,t=clock*(.9+.3*who)+who*30.; float long_=length(instanceMatrix[1].xyz);
      transformed.z+=(.30*hang*hang*sin(t-hang*3.2)+.10*hang*sin(t*2.3+position.x*5.-hang*7.)+.07*sin(position.x*9.+who*9.)*(1.-.5*hang))+.12*hang; transformed.y+=.02*hang*sin(t*1.7);`)
    s.fragmentShader = 'varying vec2 cloth_; varying float who;\n' + noise + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 q=vec2(cloth_.x-.5,cloth_.y*4.6); float hem=4.35-.9*n31(vec3(cloth_.x*7.,who*40.,1.))-.5*n31(vec3(cloth_.x*23.,who*40.,3.)),side_=.5-.05*n31(vec3(q.y*3.,who*20.,sign(q.x)*4.))-.018*q.y; if(q.y>hem||abs(q.x)>side_||n31(vec3(q*4.2,who*50.))>.80+.12*(1.-cloth_.y)) discard;
        float worn=fbm(vec3(q*2.4,who*20.)); vec3 c=diffuseColor.rgb*(.45+.95*worn); float trim_=step(side_-.075,abs(q.x))*step(abs(q.x),side_-.045); vec2 e=q-vec2(0.,1.55); float r=length(e),a=atan(e.x,e.y)+.25*sin(r*14.),ray=abs(fract(a/6.2832*12.)-.5)/12.*6.2832*r;
        float sun_=max(step(abs(r-.17),.028),step(ray,.034*(1.-r/.40)*1.5)*step(.215,r)*step(r,.39)); c=mix(c,vec3(.26,.19,.11)*(.5+.8*worn),max(sun_,trim_)*.85*smoothstep(.25,.5,worn)); c*=1.-.6*smoothstep(1.6,4.4,q.y); diffuseColor.rgb=c*c*1.6+c*.35; }`) }
  const flags = new T.InstancedMesh(cloth, weave, rags.length + 4); flags.count = rags.length; flags.name = 'banner'; flags.userData = { part: 'banner', joint: 'world', material: 'cloth', settings: [], source: 'design/world.js' }; flags.receiveShadow = true; flags.frustumCulled = false
  const hang = ([x, y, z, way, wide, long, color], i) => { at.position.set(x, y, z); at.rotation.set(0, way === 1 ? Math.PI / 2 : way === -1 ? -Math.PI / 2 : way === 2 ? Math.PI : 0, 0, 'YXZ'); at.scale.set(wide, long, 1); at.updateMatrix(); flags.setMatrixAt(i, at.matrix); flags.setColorAt(i, new T.Color(color)) }
  rags.forEach(hang); root.add(flags)

  // Flames and smoke are two sets of cards, drawn in one call each. Their life
  // runs on the clock in the shader; only their strength is ever sent.
  const card = new T.PlaneGeometry(1, 1).translate(0, .5, 0), cards = (list, material, name) => { const g = new T.InstancedBufferGeometry(); g.index = card.index; for (const n of ['position', 'uv']) g.setAttribute(n, card.attributes[n]); g.setAttribute('spot', new T.InstancedBufferAttribute(new Float32Array(list.flatMap(f => f.at)), 4)); g.setAttribute('live', new T.InstancedBufferAttribute(new Float32Array(list.length).fill(1), 1)); g.instanceCount = list.length; const o = new T.Mesh(g, material); o.name = name; o.frustumCulled = false; root.add(o); return o }
  const flameList = [], flame = (x, y, z, s, on) => flameList.push({ at: [x, y, z, s], on })
  braziers.forEach((b, i) => { flame(b.x, b.y, b.z, 1.15, { brazier: i }) })
  for (const c of channels) { const across = c.box[1] > c.box[0], long = across ? c.box[1] : c.box[0], n = Math.round(long * 2.4); for (let i = 0; i < n; i++) { const d = -long + (i + .5) * 2 * long / n; flame(c.x + (across ? .3 * Math.sin(i * 5) : d), 0, c.z + (across ? d : .3 * Math.sin(i * 5)), 2.0 + .7 * Math.sin(i * 7.3), { channel: channels.indexOf(c) }) } }
  for (const [x, y, z, s] of [[8.9, .9, -11.6, 1.7], [9.9, .9, -11.4, 1.5], [9.4, .95, -11.8, 2.1], [9.4, 12.2, -13, 2.4], [7.9, 1.3, -13, .9], [-4.6, .6, 28.6, 2.6], [4.9, .6, 28.8, 2.3], [-18, .7, 19, 1.1], [18.8, .6, -13, 1.2]]) flame(x, y, z, s, {})
  const fixedFlames = flameList.length
  for (const [x,h,z] of kilns) flame(x,h,z,1.42,{})
  // Four slices of moving gas behind each card, front to back, each glowing by its
  // heat and hiding a little of what is behind it. Cards thin out close to the eye.
  const flames = cards(flameList, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { clock, hot: { value: new T.Color(0xff5a14) }, specks: grain.specks, leaves: grain.leaves },
    vertexShader: 'attribute vec4 spot; attribute float live; varying vec2 u; varying float l,k,near_; varying vec2 side; uniform float clock; void main(){ u=uv; l=live; k=fract(spot.x*.37+spot.z*.73); vec3 r=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0])); side=(cameraPosition.xz-spot.xz)*.21; float s=spot.w*(.35+.65*live); vec3 p=spot.xyz+r*position.x*s*.95+vec3(0.,position.y*s*(1.1+.12*sin(clock*7.+k*30.)),0.); vec4 v=viewMatrix*vec4(p,1.); near_=smoothstep(1.4,4.6,-v.z); gl_Position=live<.01?vec4(2.,2.,2.,1.):projectionMatrix*v; }',
    fragmentShader: 'varying vec2 u; varying float l,k,near_; varying vec2 side; uniform float clock; uniform vec3 hot;\n' + fast + `void main(){ float t=clock*1.7+k*50.; vec3 lit=vec3(0.); float hide=0.;
      for(int i=0;i<4;i++){ float d=(float(i)-1.5)*.17; vec3 q=vec3((u.x-.5)*1.32,u.y,d); float lean=n31(vec3(q.x*1.6+side.x,q.y*1.7-t*.8,k*9.+side.y))-.5; q.x+=lean*.75*q.y; vec3 w=vec3(q.x*4.6+side.x*2.,q.y*2.6-t*1.35,q.z*5.+k*20.+side.y*2.);
        float n=n31(w)*.42+n31(w*2.3+vec3(0.,-t*.7,3.))*.34+n31(w*5.2+vec3(0.,-t*1.6,7.))*.24,wide=.40*(1.-.80*pow(u.y,.8))*smoothstep(-.06,.16,u.y),core=1.-length(vec2(q.x,d*.8))/max(wide,.02);
        float gas=smoothstep(0.,.55,core+(n-.52)*(1.7+3.4*u.y)-u.y*.34)*smoothstep(0.,.07,u.y)*smoothstep(1.,.80,u.y); float heat=clamp(gas*1.15-.62*u.y+.20,0.,1.); vec3 c=mix(vec3(.42,.035,.004),hot,smoothstep(.05,.45,heat)); c=mix(c,vec3(1.,.36,.06)*1.35,smoothstep(.55,1.1,heat)); c+=vec3(.05,.10,.35)*smoothstep(.12,.0,u.y)*gas; float a=gas*.42; lit+=(1.-hide)*c*a*2.1; hide+=(1.-hide)*a*.75; }
      if(hide<.004) discard; gl_FragColor=vec4(lit*l*near_*.8,hide*.36*min(1.,l)*near_); }` }), 'flame')
  flames.geometry.instanceCount = fixedFlames
  const kept = story.draw(cards, flames.material); root.add(kept[2])
  const smokeList = [], smoke = (x, y, z, s, n) => { for (let i = 0; i < n; i++) smokeList.push({ at: [x, y, z, s * (1 + i / 1000)], i: i / n }) }
  smoke(9.4, 12.6, -13, 3.2, 9); smoke(-29, 13, 5, 2.4, 5); smoke(-4, .6, 28, 2.2, 4); smoke(18.8, .5, -13, 1.6, 4); smoke(17.8, .3, 19, 1.5, 3); smoke(30, 17, -84, 9, 5); smoke(-62, 20, -52, 8, 5)
  const plume = cards(smokeList, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { clock, ...grain, haze: { value: new T.Color(w.fog) }, sun: { value: new T.Color(w.sun) } },
    vertexShader: 'attribute vec4 spot; attribute float live; varying vec2 u; varying float a,k,h; uniform float clock; void main(){ u=uv; k=fract(spot.w*1000./floor(spot.w+.5)); float t=fract(clock*.045+live); h=t; float s=spot.w*(.45+2.4*t); vec3 r=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); vec3 p=spot.xyz+vec3(3.4*t*t+.4*sin(t*9.+live*20.),4.2*t,-1.2*t*t)*spot.w*.62; k=live; float c=cos(live*40.+t*1.4),d=sin(live*40.+t*1.4); vec2 q=mat2(c,d,-d,c)*(position.xy-vec2(0.,.5)); a=smoothstep(0.,.12,t)*pow(1.-t,1.4); gl_Position=projectionMatrix*viewMatrix*vec4(p+(r*q.x+up*q.y)*s,1.); }',
    fragmentShader: 'varying vec2 u; varying float a,k,h; uniform vec3 haze,sun; uniform float clock;\n' + fast + 'void main(){ vec2 q=u-.5; float r=length(q); if(r>.5) discard; float n=fbm(vec3(q*3.4+k*20.,clock*.10+k*9.)); float d=smoothstep(.5,.08,r+(.5-n)*.55)*a; gl_FragColor=vec4(mix(haze*.55+sun*.16*(1.-h),haze*.9,h)*(.6+.8*n),d*.62); }' }), 'smoke')
  smokeList.forEach((s, i) => plume.geometry.attributes.live.setX(i, s.i + (i % 7) * .013))

  // Four real lights follow the fight. Each takes the strongest source near the
  // player, and fades before it moves to another, so nothing pops.
  const sources = [
    ...braziers.map((b, i) => ({ at: new V(b.x * (Math.abs(b.x) < 1 ? 1 : .93), b.y + .55, b.z), c: 0xff8a3a, p: 85, r: 15, on: () => story.now.burn[i] * (1 + .5 * story.now.flare[i]) * (Math.abs(b.x) < 1 ? .4 : 1), live: true })), ...story.sources,
    { at: new V(9.4, 1.9, -9.4), c: 0xff6a22, p: 120, r: 16, on: () => fervour.value, live: true }, { at: new V(6.5, 2, -13), c: 0xff6a22, p: 45, r: 10, on: () => fervour.value, live: true },
    { at: new V(-5.4, 3.4, -9.6), c: w.vein, p: 40, r: 13, on: () => w.veins }, { at: new V(-15, 3.4, -2.6), c: w.vein, p: 70, r: 14, on: () => w.veins }, { at: new V(-14.8, 3, -19), c: w.vein, p: 40, r: 12, on: () => w.veins },
    { at: new V(-6.2, 2.7, 8), c: 0xffd9a0, p: 38, r: 11, on: () => 1, live: true }, { at: new V(-12.9, 2.6, 8), c: 0xffd9a0, p: 38, r: 11, on: () => 1, live: true }, { at: new V(5.6, 4.0, 9), c: 0x7fb2ff, p: 48, r: 13, on: () => 1 }, { at: new V(12.6, 3.6, 9.4), c: 0x7fb2ff, p: 40, r: 11, on: () => 1 },
    { at: new V(0, 6.5, 21), c: 0x86a8e8, p: 95, r: 18, on: () => 1 }, { at: new V(0, 4.6, -26), c: 0xffb070, p: 75, r: 16, on: () => 1, live: true }, { at: new V(-8, 6, -21), c: 0xc58bd0, p: 45, r: 14, on: () => 1 },
    ...channels.map((c, i) => ({ at: new V(c.x + (i === 1 ? -.6 : 0), 1.3, c.z), c: 0xff5a18, p: 150, r: 14, on: () => heat[i], live: true, now: true }))
  ].map(o => ({ ...o, c: new T.Color(o.c) }))
  // The first three are the open sky, the key light and the burning rim of the sun; tools/light.mjs traces them all.
  const heat = channels.map(() => 0), fires = Array.from({ length: FIRES }, () => ({ k: 0, from: null, flicker: 1 })), hues = Array.from({ length: sources.length + 3 }, () => new T.Color(0)), held = fires.map(() => ({ source: -1, k: 0 })), skyward = { sky: new T.Color(.30, .37, .52), key: new T.Color(1, .9, .78), dusk: new T.Color(1, .52, .24) }

  const sunDir = new V(-.012, .262, -1).normalize(), tide = { sun: { value: 1 }, open: { value: 0 } }
  const sky = new T.Mesh(new T.SphereGeometry(150, 32, 20), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false,
    uniforms: { tint: { value: new T.Color(w.sky) }, sun: { value: new T.Color(w.sun) }, haze: { value: new T.Color(w.fog) }, dir: { value: sunDir }, planet: { value: new T.Color(w.planet) }, vein: { value: new T.Color(w.vein) }, clock: { value: 0 }, power: tide.sun, open: tide.open },
    vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=(projectionMatrix*modelViewMatrix*vec4(position,1.)).xyww; }',
    fragmentShader: `varying vec3 d; uniform vec3 tint,sun,haze,dir,planet,vein; uniform float clock,power,open;
      float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*45758.5);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
      float f(vec2 p){float a=0.,s=.5;for(int i=0;i<5;i++){a+=s*n(p);p=p*2.03+7.1;s*=.5;}return a;}
      void main(){ vec3 v=normalize(d); float up=max(v.y,0.); vec2 q=v.xz/(up+.16);
        float c=f(q*1.3+vec2(clock*.012,0.)); float a=dot(v,dir);
        vec3 col=mix(tint*.85,tint*.16,smoothstep(0.,.7,up)); col*=.55+.9*c;
        // Long torn cloud, burning where it passes the sun.
        float bank=smoothstep(.50,.78,f(vec2(q.x*.55+clock*.006,q.y*1.7+3.)))*smoothstep(.02,.16,up); float r=acos(clamp(a,-1.,1.)); col=mix(col,tint*.10+sun*.38*power*exp(-r*2.6),bank*.62);
        // A swollen, eclipsed sun: a dark disc inside a torn burning rim. When
        // the night is nearly won the disc slides and the light breaks out.
        float rim=smoothstep(.146,.128,r)*smoothstep(.112,.127,r);
        col+=sun*power*(.60*exp(-max(r-.13,0.)*8.)+.10*exp(-r*2.2)); vec2 turn=normalize(v.xy-dir.xy+1e-5); float shut=a<0.?9.:length(v.xy-dir.xy-vec2(.030,-.012)*open)/1.03; col=mix(col,vec3(.026,.016,.016)+sun*(.045+.11*exp(-(.13-r)*26.))*(.6+.8*f(q*3.+4.)),smoothstep(.128,.120,open>0.?shut:r)*.98);
        if(open>0.) col+=sun*vec3(1.5,1.4,1.2)*open*2.4*smoothstep(.129,.125,r)*smoothstep(.119,.127,shut);
        col+=sun*power*rim*(.15+2.2*smoothstep(.25,.8,f(turn*2.6+vec2(clock*.03,4.))));
        // Torn streamers reach out from the rim.
        col+=sun*power*(.5+open)*smoothstep(.52,.85,f(turn*4.+vec2(9.,clock*.02)))*smoothstep(.128,.14,r)*exp(-(r-.13)*(11.-5.*open));
        // A thin green aurora, then a ringed giant and its two moons.
        float band=v.y-.40-.10*sin(v.x*4.+clock*.05)-.06*n(v.xz*5.); col+=vein*.16*exp(-band*band*90.)*(.4+.6*n(vec2(v.x*26.+clock*.12,v.y*2.)))*(.5+.5*v.z);
        vec3 pd=normalize(vec3(.62,.44,-1.)),ax=normalize(cross(vec3(0.,1.,0.),pd)),ay=cross(pd,ax); float front=dot(v,pd);
        if(front>.3){ vec2 p=vec2(-dot(v,ax),dot(v,ay))/front; float R=.21; vec2 t=mat2(.94,-.34,.34,.94)*p; float pr=length(p)/R; vec2 q=vec2(t.x,t.y/.24); float rr=length(q)/R;
          float ring=smoothstep(1.32,1.38,rr)*smoothstep(2.25,2.15,rr)*(.35+.65*n(vec2(rr*26.,3.)))*(1.-.85*smoothstep(.03,0.,abs(rr-1.82))); bool ahead=t.y<0.;
          vec3 rc=mix(planet,sun,.45)*.95; if(!ahead) col=mix(col,rc,ring*.62);
          float disc=smoothstep(1.,.985,pr); if(disc>0.){ vec3 N=vec3(p/R,sqrt(max(0.,1.-pr*pr))); float lit=smoothstep(-.25,.75,dot(N,normalize(vec3(-.80,-.42,.42)))); float belt=n(vec2(t.y/R*9.+.5*n(t/R*3.),1.7)); vec3 pc=planet*(.45+.8*belt)*(.10+1.15*lit)+vein*.10*pow(pr,5.)*lit; col=mix(col,pc,disc*.96); }
          if(ahead) col=mix(col,rc,ring*.72); }
        for(int i=0;i<2;i++){ vec3 md=normalize(i==0?vec3(-.46,.50,-1.):vec3(-.30,.34,-1.)); float mr=i==0?.036:.017,ma=acos(clamp(dot(v,md),-1.,1.)); vec3 off=(v-md)/mr; col=mix(col,mix(planet,vec3(.75,.72,.68),.6)*(.12+.95*smoothstep(-.3,.8,off.x*.75-off.y*.55)),smoothstep(mr,mr*.94,ma)); }
        col=mix(col,haze*.95+sun*power*.14*exp(-r*2.),exp(-up*9.)); gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }))
  // The two dearest surfaces to shade come last, so nothing in front is paid for twice.
  sky.renderOrder = 2; sky.frustumCulled = false; sky.name = 'sky'; root.add(sky)
  // One buffer for ash and embers. Position is a function of the clock, and the
  // cloud follows the player round the hall.
  const N = 1400, seeds = new Float32Array(N * 4); let q = 9; const rnd = () => (q = q * 16807 % 2147483647) / 2147483647
  for (let i = 0; i < seeds.length; i++) seeds[i] = rnd()
  const air = new T.BufferGeometry(); air.setAttribute('position', new T.BufferAttribute(new Float32Array(N * 3), 3)); air.setAttribute('seed', new T.BufferAttribute(seeds, 4))
  const motes = new T.Points(air, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { clock: { value: 0 }, mid: { value: new T.Vector2() }, ash: { value: w.ash }, embers: { value: w.embers }, hot: { value: new T.Color(doc.palette.ember) } },
    vertexShader: `attribute vec4 seed; uniform vec2 mid; uniform float clock,ash,embers; varying float a,e; void main(){ e=step(.72,seed.w); float s=mix(-.45-.4*seed.x,.7+.6*seed.x,e);
      vec3 p=vec3(mod(seed.x*36.-mid.x+clock*.35,36.)-18.+mid.x,mod(seed.y*12.+s*clock,12.),mod(seed.z*36.-mid.y,36.)-18.+mid.y); p.x+=sin(clock*.6+seed.w*40.)*.6; p.z+=cos(clock*.4+seed.y*30.)*.6;
      vec4 v=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; gl_PointSize=clamp(mix(26.,20.,e)/-v.z,1.,6.);
      a=step(fract(seed.w*17.),mix(ash,embers,e))*smoothstep(.6,2.,-v.z)*mix(.4,.95*(1.-p.y/12.),e); }`,
    fragmentShader: 'varying float a,e; uniform vec3 hot; void main(){ float r=length(gl_PointCoord-.5); if(a<.01||r>.5) discard; gl_FragColor=vec4(mix(vec3(.42,.39,.37),hot*2.2,e),a*(1.-smoothstep(.2,.5,r))); }' }))
  motes.frustumCulled = false; motes.name = 'ash'; root.add(motes)

  // Everything that depends on the arena's state is set here, and nowhere else.
  const calm = { props: map.props.map(p => ({ id: p.id, kind: p.kind, x: p.x, z: p.z, state: { pillar: 'standing', censer: 'held', channel: p.stage === 1 ? 'quiet' : 'asleep', bell: 'ready', keystone: 'held', screens: 'standing' }[p.kind], k: 0, at: null })), stage: 1, lit: 0, light: { ...map.zones[0].light } }
  // Light from a flame is paler than the flame.
  const pale = new T.Color(1, .82, .62), airs_ = { sky: 1, key: 4.2, dusk: 1 }, mood = { sun: 1, fog: 1, ember: 1, vein: 1 }, veil = { fog: new T.Color(w.fog), sun: new T.Color(w.sun), dir: sunDir, density: w.fogDensity }, home = { fog: new T.Color(w.fog), sun: new T.Color(w.sun), sky: new T.Color(w.sky), day: new T.Color(0xb98a78) }, tint = new T.Color(), up = new V(0, 1, 0), dir = new V(), spin = new T.Quaternion(), lay = new T.Quaternion(), axis = new V()
  let now = 0, last = 0, seen = calm, wake = 0, told = null, doors = -1, ajar = -1, started = false
  const vaults = createVaults(root)
  let hushed = 0, chamber
  const drop = k => k * k * k
  function stand(p, s, i) {
    if (p.kind === 'pillar') { const sy = p.length / 6, k = s.state === 'falling' ? drop(clamp(s.k)) : s.state === 'fallen' ? 1 : 0, sig = s.state + k; if (p.was === sig) return; p.was = sig
      // The shaft kicks off its foot and lies exactly where the rules put the wall.
      spin.setFromAxisAngle(axis.set(p.fall[1], 0, -p.fall[0]), k * Math.PI / 2); const which = s.state === 'standing' ? 'standing' : s.state === 'fallen' ? 'fallen' : 'cracked'
      for (const [n, o] of Object.entries(p.forms)) { if (s.state === 'broken' || n !== which) { o.off = true; continue } const d = 1.1 * smooth(.2, 1, k); put(o, p.x + p.fall[0] * d, mix(1.05, .62, k), p.z + p.fall[1] * d, spin, 1, sy) } for (const o of p.bits) o.off = s.state !== 'broken' }
    if (p.kind === 'censer') { const [x1, z1, x2, z2] = p.path, mx = (x1 + x2) / 2, mz = (z1 + z2) / 2, H = 12.4, L = H - 1.15, at_ = s.at, t = now * .8 + i * 2
      // Let go, it runs from its pin to the start of its path; wound back, it is hooked up again.
      const pinned = !at_ ? 1 : s.state === 'loosed' ? 1 - smooth(0, 1, s.k) : s.state === 'spent' ? smooth(.86, 1, s.k) : 0, x = at_ ? mix(at_[0], p.x, pinned) : p.x + .05 * Math.sin(t), z = at_ ? mix(at_[1], p.z, pinned) : p.z + .05 * Math.cos(t * .8)
      const flat = Math.min(L * .95, Math.hypot(x - mx, z - mz)), y = Math.max(H - Math.sqrt(L * L - flat * flat), 2.45 * pinned); dir.set(mx - x, H - y, mz - z).normalize(); spin.setFromUnitVectors(up, dir); put(p.bowl, x, y, z, spin, 1.05); p.links.forEach((o, n) => { const d = 3.9 + 2 * (n + 1); put(o, x + dir.x * d, y + dir.y * d, z + dir.z * d, spin) }) }
    if (p.kind === 'channel') { const burn = s.state === 'flaring' ? 1 : s.state === 'warning' ? .18 + .30 * s.k : s.state === 'asleep' ? 0 : .10; heat[i] = burn > heat[i] ? Math.min(burn, heat[i] + 9 * (now - last)) : Math.max(burn, heat[i] - 2.2 * (now - last)) }
    if (p.kind === 'bell') { const t = s.state === 'spent' ? s.k * 45 : 99, a = t < 20 ? .62 * Math.exp(-t / 5) * Math.sin(t * 3.4) : .012 * Math.sin(now * .9); put(p.bell, p.x, 4.5, p.z - .68, [a, 0, 0], .98) }
    if (p.kind === 'keystone') { const k = s.state === 'fallen' ? 1 : s.state === 'falling' ? clamp((s.k - .80) / .20) ** 2 : 0, shake = s.state === 'falling' && s.k < .8 ? .05 * s.k : 0; // It turns over as it drops and lands with the carved sun upward.
      if (s.state !== 'falling' && p.was === s.state) return; p.was = s.state; put(p.stone, p.x + shake * Math.sin(now * 61), mix(15, .60, k), p.z + shake * Math.cos(now * 53), [Math.PI * k + .10 * k, .4, .09 * k]); p.links.forEach(o => { o.off = k > 0 }); flow.struck.value.z = k === 1 ? 1 : 0 }
    if (p.kind === 'screens') { const k = s.state === 'falling' ? drop(clamp(s.k)) : 0, sig = s.state + k; if (p.was === sig) return; p.was = sig; for (const o of p.screens) { o.whole.off = s.state === 'broken'; o.bits.off = s.state !== 'broken'; if (!o.whole.off) put(o.whole, o.x, 0, o.z - .3 * k, [-k * 1.45, 0, 0]) } }
  }
  // Where stone, iron or fire is about to land, marked on the floor in red: what
  // is drawn is exactly what hurts. The fill closes on the edge as time runs out.
  const strips = Array.from({ length: 8 }, () => { const o = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, uniforms: { size: { value: new T.Vector2() }, k: { value: 0 }, live: { value: 0 } },
    vertexShader: 'uniform vec2 size; varying vec2 q; void main(){ q=position.xz*size; gl_Position=projectionMatrix*modelViewMatrix*vec4(q.x,0.,q.y,1.); }',
    fragmentShader: `uniform vec2 size; uniform float k,live; varying vec2 q;
      void main(){ vec2 e=size*.5-abs(q); float in_=min(e.x,e.y),w=fwidth(in_)+.02; float rim=1.-smoothstep(.07,.07+w,in_),deep=min(size.x,size.y)*.5;
        float fill=smoothstep(1.-k-.06,1.-k+.02,1.-in_/deep),bar=abs(fract((q.x+q.y)*.9)-.5),hatch=smoothstep(.25-fwidth(q.x+q.y),.25+fwidth(q.x+q.y),bar);
        float a=max(rim*.95,.10+fill*(.16+.20*hatch)+live*.12); gl_FragColor=vec4(mix(vec3(.75,.05,.03),vec3(1.5,.22,.10),max(rim,live*.5)),a); }` })); o.name = 'warning'; o.visible = false; o.frustumCulled = false; o.renderOrder = 2; root.add(o); return o })
  function warn(rings = []) {
    let n = 0; for (const g of rings) { if (!g.box || n === strips.length) continue; const o = strips[n++], u = o.material.uniforms, [x, z, w, d, yaw = 0] = g.box; o.visible = true; o.position.set(x, .05, z); o.rotation.y = yaw; u.size.value.set(w * 2, d * 2); u.k.value = g.k; u.live.value = +!!g.live }
    for (; n < strips.length; n++) strips[n].visible = false
  }
  function settle(state) {
    warn(state.rings)
    const id = state.roomId, previous = chamber
    chamber = vaults.update(id, told?.phase, Math.max(0, now-last), now, told?.ringing)
    if (chamber !== previous && chamber?.banners.length) {
      chamber.banners.forEach((v,i)=>hang(v,rags.length+i))
      flags.instanceMatrix.needsUpdate = flags.instanceColor.needsUpdate = true
    }
    flow.district.value.set(+(id==='yard'),+(id==='garden'),+(id==='court'),+(id==='altar'))
    flow.dial.value = +(id==='crossing')
    const kinds_ = { channel: 0 }; props.forEach((p, i) => { const s = state.props[i]; if (s) stand(p, s, p.kind === 'channel' ? kinds_.channel++ : i) })
    const open = state.roomId ? -1 : state.open?.length ?? 0; if (state.stage !== doors || open !== ajar) { doors = state.stage; ajar = open; for (const g of breaks) for (const [o, after] of g.parts) o.off = after !== (!state.roomId && (state.open?.includes(g.id) || g.stage <= state.stage)) }
    story.step(now - last, now, state, told); const { burn, flare } = story.now, day = smooth(0, 1, story.now.dawn)
    for (const { o, p, k, i } of hung) { const a = .035 * Math.sin(now * .7 + i * 1.9) + .012 * Math.sin(now * 1.9 + i), b = .025 * Math.cos(now * .6 + i * 2.3), d = k * 2.72; put(o, p.x + Math.sin(a) * d, p.y - d * Math.cos(a), p.z - Math.sin(b) * d, [b, 0, a], 1.35) }
    // The arena eases its own light; here it only has to be applied.
    Object.assign(mood, state.light); if (day) { mood.sun = mix(mood.sun, 2.3, day); mood.fog = mix(mood.fog, .55, day); mood.vein = mix(mood.vein, .4, day) } sky.material.uniforms.tint.value.copy(home.sky).lerp(home.day, day * .7)
    if (chamber) sky.material.uniforms.tint.value.lerp(chamber.sky,.32*(1-day))
    tide.sun.value = Math.min(1.25 + .35 * day, .45 + .55 * mood.sun); tide.open.value = clamp((mood.sun - 1) / .6); fervour.value = .75 + .35 * mood.ember; // In a fight the pods and panes burn low, so that nothing glows but what matters.
    hushed += (+(told?.phase === 'fight') - hushed) * (1 - Math.exp(-Math.min(.1, Math.max(0, now - last)) * 1.5)); const low = 1 - .4 * hushed; slim.glass.emissiveIntensity = m.glass.emissiveIntensity = low; slim.edge.emissiveIntensity = m.edge.emissiveIntensity = 1.5 * Math.max(.25, w.veins) * mood.vein * low; flow.veins.value = w.veins * mood.vein; motes.material.uniforms.embers.value = Math.min(1, w.embers * mood.ember); veil.density = w.fogDensity * mood.fog; veil.sun.copy(home.sun).multiplyScalar(tide.sun.value)
    const live = flames.geometry.attributes.live; flameList.forEach((f, i) => { const v = f.on.brazier !== undefined ? burn[f.on.brazier] * (1 + .7 * flare[f.on.brazier]) : f.on.channel !== undefined ? clamp((heat[f.on.channel] - .22) / .78) : fervour.value; if (live.array[i] !== Math.fround(v)) { live.array[i] = v; live.needsUpdate = true } })
    heat.forEach((h, i) => { flow.heat.value[i] = h })
  }
  // The air and the four lights belong to wherever the player stands.
  function gather(subject) {
    const dt = started ? clamp(now - wake, 0, .1) : 9; wake = now; started = true; motes.material.uniforms.mid.value.set(subject.x, subject.z)
    let total = .35; tint.copy(home.fog).multiplyScalar(.35); for (const a of airs) { const d = Math.hypot(subject.x - a.x, subject.z - a.z) / a.r, k = Math.exp(-d * d * 1.4); total += k; tint.r += k * (a.c ? mix(home.fog.r, a.c.r, a.k) : home.fog.r); tint.g += k * (a.c ? mix(home.fog.g, a.c.g, a.k) : home.fog.g); tint.b += k * (a.c ? mix(home.fog.b, a.c.b, a.k) : home.fog.b) } tint.multiplyScalar(1 / total)
    if (chamber) tint.lerp(chamber.fog,.52*(1-story.now.dawn))
    veil.fog.lerp(tint, 1 - Math.exp(-dt * 1.6)); sky.material.uniforms.haze.value.copy(veil.fog)
    const rank = sources.map(s => { const on = s.on(seen), d = Math.hypot(s.at.x - subject.x, s.at.z - subject.z); return { s, on, w: on < .05 ? 0 : s.p * on * (s.now ? 2 : 1) / (1 + (d / 6) ** 3) } }).sort((a, b) => b.w - a.w), want = rank.slice(0, FIRES), held_ = new Set(want.map(x => x.s))
    const waver = s => s.live ? .84 + .11 * Math.sin(now * 9 + s.at.x) + .07 * Math.sin(now * 23 + s.at.z * 3) : 1
    for (const f of fires) { const stay = f.from && held_.has(f.from); f.k = stay ? Math.min(1, f.k + dt * 3) : Math.max(0, f.k - dt * 4); if (!stay && f.k === 0) { const free = want.find(x => x.w && !fires.some(o => o.from === x.s)); f.from = free?.s ?? null; if (free && dt > 1) f.k = 1 } }
    sources.forEach((s, i) => hues[i + 3].copy(s.c).lerp(pale, .16).multiplyScalar(s.p * Math.min(1.6, s.on(seen)) * waver(s)))
    hues[0].copy(skyward.sky).lerp(home.day, .5 * tide.open.value).multiplyScalar(airs_.sky); hues[1].copy(skyward.key).multiplyScalar(airs_.key * (.55 + .45 * mood.sun)); hues[2].copy(skyward.dusk).multiplyScalar(airs_.dusk * tide.sun.value)
    if (chamber) hues[0].lerp(chamber.sky,.38*(1-story.now.dawn))
    fires.forEach((f, i) => { const s = f.from, at = hall.fireAt.value[i]; held[i].source = s ? sources.indexOf(s) + 3 : -1; held[i].k = s ? f.k : 0; if (s) { at.set(s.at.x, s.at.y, s.at.z, s.r); hall.fireHue.value[i].copy(hues[held[i].source]).multiplyScalar(f.k) } else hall.fireHue.value[i].setRGB(0, 0, 0) })
  }
  const lookout = createLookout(map), whole = { turn: 0, ...layout(map), props: calm.props }, standing = () => seen.walls ? seen : whole
  settle(calm)
  return { root, sunDir, sky, veil, mood, hues, held, sources, airs: airs_,
    // The camera asks these where it may hang; see design/lookout.js. reach is how
    // far a line from `from` along unit `way` runs before stone, up to `far`.
    reach: (from, way, far, shafts = true, pad) => lookout.cast(standing(), from, way, far, pad, shafts), seat: more => lookout.seat(standing(), more),
    // Thins whatever hides the fighter, who stands at `at`; null puts it all back.
    part(camera, at, posts = []) { const h = parting.hero.value; parting.posts.value.forEach((v, i) => { const p = at && posts[i]; p ? v.set(...p) : v.set(0, 0, 0) }); if (!at) return h.set(0, 0, 0); h.copy(at).applyMatrix4(camera.matrixWorldInverse); const d = -h.z; h.set(h.x / d, h.y / d, d) }, freshEyes: () => lookout.reset(),
    // Every copy of a piece, for checks against the plan.
    listing: name => many.get(name) ?? [],
    // Draw only what the camera sees, plus what can throw a shadow near the
    // subject. Each piece picks its fine or coarse casting, and nothing is sent
    // to the graphics card unless the set has changed.
    cull(camera, subject) {
      // The shoulder camera crosses the grilles. Their cloth and forge
      // fires end with the stonework, even from outside the partition.
      const front = chamber && camera.position.z>chamber.sill
      flags.count = rags.length + (front ? chamber.banners.length : 0)
      flames.geometry.instanceCount = front && chamber.id==='court' ? flameList.length : fixedFlames
      gather(subject); camera.updateMatrixWorld(); frustum.setFromProjectionMatrix(lens.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
      for (const h of herd) { const picks = [[], []], shade = [false, false]; let dirty = false
        h.list.forEach((x, n) => { if (x.off) return; const b = x.ball, close = Math.hypot(b.center.x - subject.x, b.center.z - subject.z) < b.radius + 11; if (!frustum.intersectsSphere(b) && !close) return
          // The first eight metres of any piece are what the eye rests on.
          const set = h.sets.length > 1 && b.center.distanceTo(camera.position) - Math.min(b.radius, 4) > 11 ? 1 : 0; picks[set].push(n); if (close) shade[set] = true; if (x.new) dirty = true })
        h.sets.forEach((set, i) => { const pick = picks[i], sig = pick.join(), fresh = dirty || sig !== h.was[i]; h.was[i] = sig
          for (const o of set) { o.visible = pick.length > 0; o.castShadow = shade[i] && o.userData.shade; if (!pick.length || !fresh) continue; o.count = pick.length; pick.forEach((n, k) => { o.setMatrixAt(k, h.list[n].x); o.setColorAt(k, h.list[n].tint) }); o.instanceMatrix.needsUpdate = o.instanceColor.needsUpdate = true } })
        for (const x of h.list) x.new = false }
    },
    // arena is createArena().state and tale the rules' s.tale. Without them the
    // hall stands as at the start.
    update(t, arena, tale = null) {
      told = tale;
      last = now; now = t; if (last > now) last = now; seen = arena?.props?.length ? arena : calm; clock.value = flow.clock.value = t; aloft.forEach(([x, y, z, s], i) => { at.position.set(x, y + .45 * Math.sin(t * .35 + i * 2), z); at.rotation.set(0, i * 1.7 + t * .03, 0); at.scale.setScalar(s); at.updateMatrix(); for (const o of stones) { o.setMatrixAt(i, at.matrix); o.instanceMatrix.needsUpdate = true } })
      settle(seen); sky.material.uniforms.clock.value = t; motes.material.uniforms.clock.value = t },
    dispose() { vaults.dispose(); root.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose() }); card.dispose(); [...Object.values(m), ...Object.values(slim), ...Object.values(walling), ...Object.values(thick)].forEach(x => x.dispose()); for (const o of [floor, sky, motes, flags, flames, plume, ...kept, ...strips]) o.material.dispose() } }
}
