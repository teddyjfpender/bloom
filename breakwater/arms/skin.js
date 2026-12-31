// How flesh, steel, wood, brass and cloth look when they are thirty centimetres
// from the eye. One shader for everything the keeper holds and is: each point
// says which bones carry it and which stuff it is made of, and the stuff's
// colours come from a short table on the mesh. Detail is worked out from the
// sculpture's own space, so nothing needs a picture or a seam.
import { FIRES, hall } from '../place/glow.js'
import { createReflections } from './reflections.js'
import * as T from 'three'
import { preserveMotion } from '../../afterglow/shutter.js'
import { floorAt, floors } from '../data/map.js'
import { guns, modern } from '../data/guns.js'
// Kinds of stuff. The first eight are the forge's own layers.
export const kinds = { paint: 0, brass: 1, cord: 2, steel: 3, wood: 4, ember: 5, bright: 6, glass: 7, skin: 8, wool: 9, oilskin: 10, rubber: 11, leather: 12, nail: 13, copper: 14, paper: 15, enamel: 16 }
const size = 48, specks = (() => { const d = new Uint8Array(size ** 3); let q = 977; for (let i = 0; i < d.length; i++) d[i] = (q = q * 16807 % 2147483647) >> 9; const t = new T.Data3DTexture(d, size, size, size); t.format = T.RedFormat; t.minFilter = t.magFilter = T.LinearFilter; t.wrapS = t.wrapT = t.wrapR = T.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t })()
// The foundry die and old sailors' marks share one sheet, drawn once.
const inks = () => {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 2048; c.height = 128; g.lineCap = g.lineJoin = 'round'; g.lineWidth = 5
  g.fillStyle = '#000'
  g.fillRect(0, 0, c.width, c.height)
  g.strokeStyle = g.fillStyle = '#f00'
  const at = (n, f) => { g.save(); g.translate(n * 128 + 64, 64); f(); g.restore() }, path = (s, fill) => { const p = new Path2D(s); fill ? g.fill(p) : g.stroke(p) }
  at(0, () => {
    path('M-49-15L-32 0L-49 15L-57 7M-49-15L-57-7M-59 0H-34')
    g.font = 'bold 33px monospace'; g.fillText('BW43', -25, 11)
    g.lineWidth = 3; path('M-25-21H54 M-25 21H54')
  })
  at(1, () => { path('M-40 4C-40-22-12-28 8-24L16-36L22-22C36-18 40-6 48-4L48 10L38 12C32 22 20 24 16 24L14 38L6 38L4 26L-18 26L-20 38L-28 38L-28 22C-36 18-40 12-40 4Z'); path('M-40 0C-52-4-50-16-42-14'); g.beginPath(); g.arc(26, -8, 3, 0, 7); g.fill() })
  at(2, () => { g.font = '700 38px Georgia'; g.textAlign = 'center'; g.fillText('HOLD', 0, -4); g.fillText('FAST', 0, 34) })
  at(3, () => { path('M-46-26C-20-24-8-10 0-2C10-14 34-26 50-22C36-12 26 0 18 10C30 14 40 22 48 32C30 28 14 24 4 18C-2 28-14 38-30 44C-22 32-16 22-14 12C-24 2-34-12-46-26Z', true) })
  at(4, () => { path('M-54 6C-34-14-4-16 6-14L16-34L24-12C38-8 44-2 48 2L58-12L54 6L58 22L46 10C30 18 12 20 0 20L-8 34L-14 20C-30 20-46 14-54 6Z'); path('M-44 8L-34 12L-28 8L-20 13'); g.beginPath(); g.arc(-34, 1, 3, 0, 7); g.fill() })
  at(5, () => { path('M0-30L0 40M-20-16L20-16M-38 12C-34 34-14 42 0 42C14 42 34 34 38 12M-46 20L-38 8L-28 18M46 20L38 8L28 18'); g.beginPath(); g.arc(0, -40, 9, 0, 7); g.stroke() })
  at(6, () => { for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? 28 : 50; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a + .39) * 14, Math.sin(a + .39) * 14); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); g.closePath(); i % 2 ? g.stroke() : g.fill() } })
  at(7, () => { for (let i = -4; i < 5; i++) path(`M${i * 13 - 9} 12C${i * 13 - 9}-4 ${i * 13 + 9} 4 ${i * 13 + 9}-12`); path('M-60-14L60-14M-60 14L60 14') })
  // Lettering, selector positions and elevation graduations share the
  // tattoo atlas. Their recesses are shaded in the same pass as the steel.
  for (const [n, name, serial] of [[8, 'PICKET', 'P3    1943'], [9, 'SIGNAL', '.45    0643'], [10, 'KEEPER', 'No.  176']]) {
    at(n, () => {
      g.font = '900 29px Georgia'; g.textAlign = 'center'; g.fillText(name, 0, -2, 111)
      g.font = 'bold 17px monospace'; g.fillText(serial, 0, 21)
      g.lineWidth = 2; path('M-54-29H54M-54 29H54')
    })
  }
  at(11, () => {
    g.lineWidth = 4; path('M-48 6 L-40 13 M-1 -12 V-1 M37 5 L31 13 M44 9 L38 17 M51 13 L45 21')
    g.font = 'bold 20px monospace'; g.textAlign = 'center'; g.fillText('S', -42, -3); g.fillText('1', -1, -20); g.fillText('3', 44, 0)
  })
  at(12, () => {
    g.lineWidth = 3; path('M-51 14H51')
    for (let i = -4; i <= 4; i++) {
      g.lineWidth = i ? 3 : 6; g.beginPath(); g.moveTo(i * 12, 14); g.lineTo(i * 12, i === 0 ? -21 : i % 2 ? 0 : -10); g.stroke()
    }
  })
  at(13, () => {
    g.font = 'bold 18px monospace'; g.textAlign = 'center'; g.fillText('B W   4 3', 0, 7)
    g.lineWidth = 3; path('M-53 -14H53M-53 14H53')
  })
  at(14, () => {
    g.textAlign = 'center'; g.font = 'bold 20px Georgia'
    for (let i = 0; i < 60; i++) {
      g.fillRect(-1.2, -61, 2.4, i % 5 ? 5 : 10)
      if (i % 15 === 0) g.fillText('NESW'[i / 15], 0, -34)
      g.rotate(Math.PI / 30)
    }
    g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 31, 0, Math.PI * 2); g.stroke()
  })
  at(15, () => { g.font = 'bold 27px monospace'; g.textAlign = 'center'; g.fillText('No. 472', 0, 8) })
  // Green is independent of the red die layer. The new receiver markings
  // and sight controls share its existing mip chain and sampler.
  g.globalCompositeOperation = 'lighter'
  g.strokeStyle = g.fillStyle = '#0f0'
  g.lineCap = 'butt'
  modern.forEach((id,i) => at(i, () => {
    g.lineWidth = 4
    path('M-56 -28H28M34 -28H47M52 -28H57')
    g.textAlign = 'center'
    g.font = '900 28px sans-serif'
    g.fillText(guns[id].name.toUpperCase(),0,0,114)
    g.font = 'bold 16px monospace'
    g.fillText('BW  /  ' + id + '·04',0,23,113)
  }))
  at(7, () => {
    g.lineWidth = 4
    path('M-51 0H-32M32 0H51M41 -10V10M-18 -13H18V13H-18Z')
  })
  const t = new T.CanvasTexture(c); t.anisotropy = 4; return t
}
export const room = { north: { value: new T.Vector2(0, -1) }, contacts: { value: new Float32Array(16 * 4) }, specks: { value: specks }, skyHue: { value: new T.Color(.1, .13, .15) }, landHue: { value: new T.Color(.04, .04, .035) }, lampHue: { value: new T.Color(.5, .3, .12) }, moonHue: { value: new T.Color(.5, .5, .5) }, moonDir: { value: new T.Vector3(0, 1, 0) }, inside: { value: 0 }, armsNow: { value: 0 }, wet: { value: .6 }, gore: { value: new T.Vector2() }, ink: { value: new Float32Array(5) }, inkMap: { value: null } }
const surroundings = createReflections()
// What the shine on a barrel has to mirror. Read off the lamps in the scene, so
// it follows whatever the place's owner does with them.
export function createRoom(scene) {
  room.inkMap.value ??= inks(); let sun, warm = 0
  return { step({ me, state, dt, clock }) {
    surroundings.update(me.x, me.y + me.eye - (me.dip || 0), me.z, state.world)
    if (!sun?.parent) { sun = null; scene.traverse(o => { if (o.isDirectionalLight && (!sun || o.intensity > sun.intensity)) sun = o }) }
    room.skyHue.value.copy(hall.skyLow.value).multiplyScalar(1.1); room.landHue.value.copy(hall.skyLow.value).multiplyScalar(.4)
    if (sun) { room.moonHue.value.copy(sun.color).multiplyScalar(sun.intensity * .5); room.moonDir.value.copy(sun.position).sub(sun.target.position).normalize() }
    const f = floors[floorAt(me.x, me.z)], roofed = f?.roof && me.y + me.eye < Math.max(f.h0, f.h1) + f.roof; warm += ((roofed ? 1 : 0) - warm) * Math.min(1, dt * 3); room.inside.value = warm; room.lampHue.value.setRGB(1, .60, .26).multiplyScalar(state.world.power ? .85 : .35); room.armsNow.value = clock; room.wet.value = .35 + .65 * (1 - warm)
  } }
}
const bones = `
  attribute vec4 rig; attribute vec3 wear; uniform highp sampler2D joints; uniform float held,focus; varying vec3 rest,seen_; varying vec3 worn; flat varying float stuff; flat varying float carried; varying vec3 plain;
  // The static bake cannot know where a hand will close on the stock.
  // Project the solid angle of the opposite hand, grip or receiver onto
  // each vertex normal. Reject the far field before testing the fingers.
  uniform vec4 contacts[16];
  float nearby(vec3 p, vec3 n) {
    bool rightHand=rig.x<18.,leftHand=rig.x>=18.&&rig.x<36.;
    bool weapon=rig.x>=56.&&rig.x<74.;
    if(!rightHand&&!leftHand&&!weapon) return 1.;
    vec3 a=p-contacts[0].xyz,b=p-contacts[7].xyz;
    if(weapon&&min(dot(a,a),dot(b,b))>.035) return 1.;
    float cover=0.;
    for(int i=0;i<16;i++){
      if(rightHand&&i<7||leftHand&&i>=7&&i<14||weapon&&i>=14) continue;
      vec3 d=contacts[i].xyz-p; float r=contacts[i].w,dd=dot(d,d);
      float area=min(1.,r*r/max(dd,.000001));
      cover+=area*clamp((dot(n,d)+.45*r)*inversesqrt(dd+r*r),0.,1.);
    }
    return 1.-.67*min(1.,cover);
  }
  mat4 joint(float b){ int i=int(b+.5); vec4 x=texelFetch(joints,ivec2(0,i),0),y=texelFetch(joints,ivec2(1,i),0),z=texelFetch(joints,ivec2(2,i),0); return transpose(mat4(x,y,z,vec4(0.,0.,0.,1.))); }
  mat4 carry(){ float k=rig.z/255.; mat4 a=joint(rig.x); return k<=0.?a:a*(1.-k)+joint(rig.y)*k; }`
// Noise, dents and what a shiny thing mirrors; for blood and water as well.
const dents_ = `
  vec3 dents(vec3 at,vec3 n,float h){ vec3 dx=dFdx(at),dy=dFdy(at),r1=cross(dy,n),r2=cross(n,dx); float det=dot(dx,r1); vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2); return normalize(abs(det)*n-g); }
`
export const still = `uniform highp sampler3D specks; uniform vec3 skyHue,landHue,lampHue,moonHue,moonDir; uniform float inside,armsNow;
  float sp(vec3 p){ vec3 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return texture(specks,(i+f+.5)/${size}.).r; }
  float fb(vec3 p){ return sp(p)*.55+sp(p*2.13+3.1)*.28+sp(p*4.3+1.7)*.17; }
  // The sky, the sea's line, wet ground; or a room with one lamp in it. Rougher metal sees it blurred.
  vec3 around(vec3 d,float r){ float up=d.y,soft=.05+r*.9; vec3 open=mix(landHue,skyHue*(1.15-.5*clamp(up,0.,1.)),smoothstep(-soft,soft,up+.02)); open+=skyHue*1.3*exp(-abs(up-.04)/(.05+r*.5))*(.6+.8*sp(vec3(d.xz*5.,1.)))/(1.+3.*r);
    float tight=mix(900.,5.,sqrt(r)); open+=moonHue*pow(max(0.,dot(d,moonDir)),tight)*mix(3.,.12,sqrt(r));
    vec3 shut=lampHue*(.05+.10*smoothstep(-.2,.9,up)+pow(max(0.,dot(d,normalize(vec3(.25,.92,.3)))),mix(260.,3.,sqrt(r)))*mix(5.,.35,sqrt(r)))+vec3(.012,.014,.016); return mix(open,shut,inside); }
`
export const air = still + dents_
const looks = `
  uniform sampler2D harbourView;
  uniform vec3 harbourEye;
  vec2 bearing(vec3 d){
    return vec2(atan(d.z+.000001,d.x)*.1591549431,d.y*.5+.5);
  }
  // Reproject the direction from the eye to this part of the weapon.
  // Polished highlights retain the silhouette of a doorway. Timber
  // and pitted surfaces see increasingly broad angular averages.
  vec4 reflectStation(vec3 p,vec3 d,float roughness_){
    float lod=.50+5.3*roughness_*roughness_;
    vec4 near_=textureLod(harbourView,bearing(d),lod);
    float inv=length(d.xz)*near_.a/max(.28,1.-near_.a);
    vec3 corrected=d+clamp(p-harbourEye,vec3(-.92),vec3(.92))*min(.72,inv);
    return textureLod(harbourView,bearing(normalize(corrected)),lod);
  }
  uniform vec4 stamp;
  uniform vec4 hue[16]; uniform vec4 way[16]; uniform vec3 glowHue; uniform float wet,glow,etch,heat; uniform int fitted; uniform vec2 north; uniform vec2 gore; uniform float ink[5]; uniform sampler2D inkMap;
  varying vec3 rest,seen_; varying vec3 worn; flat varying float stuff; flat varying float carried; varying vec3 plain;
${air}
  float mark(float n,vec2 p){ if(n<.5||abs(p.x)>.5||abs(p.y)>.5) return 0.; return texture2D(inkMap,vec2((n+p.x+.5)/16.,p.y+.5)).r; }`
const paintIt = `
  int s=int(stuff+.5); vec4 h=hue[s],w_=way[s]; int k=int(w_.y+.5); vec3 q=rest; float shade=worn.x,bare=max(0.,worn.y*2.-1.),lift=0.,metal=w_.x,rough=h.w,sheen=0.,flesh=0.; vec3 tint=h.rgb,lit=vec3(0.);
  float footprint=length(fwidth(q)),fine=1.-smoothstep(.00045,.00175,footprint);
  float a=fb(q*46.),b=sp(q*210.),c=mix(.5,sp(q*620.),fine);
  float seam=max(0.,1.-2.*worn.y),edge=smoothstep(.26,.78,bare+(b-.5)*.34)*smoothstep(.23,.86,shade);
  float valley=clamp(.62*seam+.8*(1.-shade),0.,1.);
  if(k==16){ // Inlaid ivory sight dots catch some light even in a dark room.
    if((fitted&64)!=0&&tint.g>.2) tint=vec3(.44,.97,.75);
    lit=tint*vec3(.46,.38,.20); rough=.27;
  }
  else if(k==3){
    // Rolled steel has long file marks, brown heat bloom and lightly
    // polished high points. Oxide stays in the sheltered recesses.
    float file=mix(.5,sp(vec3(q.xy*1570.,q.z*45.)),fine);
    float bloom=fb(q*17.+5.),oil=smoothstep(.43,.73,bloom+.18*(a-.5));
    tint*=mix(vec3(.74,.72,.68),vec3(.96,.95,.97),oil)*(.87+.26*a);
    float rubbed=edge*smoothstep(.29,.58,a*.7+.30*c+.10);
    float nick=smoothstep(.82,.96,sp(vec3(q.x*220.+q.z*174.,q.y*1150.,q.z*31.)))*fine;
    float rim=clamp(rubbed*.82+nick*.42,0.,1.);
    tint=mix(tint,vec3(.38,.375,.347),rim);
    rough=mix(rough+.042-.09*oil+(file-.5)*.17+(b-.5)*.10,.26,rim);
    float rust=smoothstep(.62,.80,fb(q*31.+9.)+.20*valley)*valley*(1.-edge);
    tint=mix(tint,vec3(.175,.063,.025)*(.44+b),rust);
    metal=mix(metal,.16,rust); rough=mix(rough,.79,rust);
    lift=(file-.5)*.000030-nick*.000045-.00009*rust;
    if((fitted&32)!=0&&q.z<-.11){
      float turn=sin(q.z*4000.)*fine;
      tint=mix(tint,vec3(.285,.27,.225)*(.95+.05*turn),.42);
      rough-=.046; lift+=.000005*turn;
    }
  }
  else if(k==6){ float file=sp(vec3(q.xy*1700.,q.z*70.)); tint*=.78+.34*a+.10*file; rough+=(b-.5)*.24+(file-.5)*.12; tint=mix(tint,tint*vec3(1.1,.86,.62),smoothstep(.58,.70,fb(q*27.))*.6); }
  else if(k==1||k==14){ float patina=smoothstep(.45,.68,a*.7+.35*(1.-shade)+.12*(b-.5)); tint*=.75+.45*fb(q*24.); tint=mix(tint,tint*vec3(.30,.33,.26),patina*(1.-edge)*.85); rough=mix(rough+(b-.5)*.2,.70,patina*(1.-edge)*.7); tint=mix(tint,tint*1.5+.04,edge*.6); rough=mix(rough,.20,edge*.7); }
  else if(k==0){
    float patina=.70*bare+(a-.5)*1.16+(b-.5)*.42+.11*valley;
    float chip=smoothstep(.66,.74,patina),rim=smoothstep(.57,.66,patina)*(1.-chip);
    tint*=.68+.49*fb(q*13.)+.14*(c-.5); rough+=(b-.5)*.19;
    tint*=1.-rim*.36;
    float rust=smoothstep(.48,.71,fb(q*60.+2.)+.17*valley);
    tint=mix(tint,mix(vec3(.31,.30,.285),vec3(.14,.055,.018)*(.6+b),rust),chip);
    metal=mix(metal,.88-.72*rust,chip); rough=mix(rough,mix(.34,.80,rust),chip);
    lift=-chip*.00009;
  }
  else if(k==4){
    // Follow a curved grain line through the solid instead of stamping the
    // same flat texture onto the top, heel and cheeks of the stock.
    bool grip=carried>=10.&&carried<=12.&&q.y<-.024&&q.z>0.;
    vec3 p=grip?vec3(q.x,q.z+.35*q.y,q.y):q;
    float curl=sp(p*vec3(15.,21.,5.)),grain=sp(vec3(p.x*205.+curl*6.,p.y*205.,p.z*7.));
    float turn=length(vec2(p.x+.031,p.y*1.16+.023)+.015*curl)*1500.+grain;
    float ring=.5+.5*sin(turn)*(1.-smoothstep(.7,3.2,fwidth(turn)));
    float pore=smoothstep(.68,.93,sp(vec3(p.xy*1090.,p.z*106.)))*fine;
    tint*=vec3(.93,.81,.76)*(.55+.48*grain+.36*ring)*(1.-pore*.34);
    rough+=pore*.14+(grain-.5)*.14-.08*edge;
    tint*=1.+.24*edge;
    lift=-pore*.000068+(ring-.5)*.000038;
    if(grip||carried==10.&&q.z>.131){
      vec2 grid=grip?q.yz:q.xz;
      float cut=abs(sin((grid.x+grid.y)*1280.)*sin((grid.x-grid.y)*1280.));
      float mask=fine*(grip?smoothstep(.014,.028,-q.y):.22*smoothstep(.128,.153,q.z));
      tint*=1.-.4*mask*(1.-cut);
      lift+=mask*(cut-.5)*.00016; rough+=.09*mask;
    }
    if((fitted&256)!=0&&q.z>.10) tint*=vec3(1.22,1.33,1.45);
  }
  else if(k==2||k==12){ float f=sp(vec3(q.x*820.,q.y*820.,q.z*820.)); tint*=.55+.55*a+.45*(f-.3); rough+=.1*(f-.5); lift=(f-.5)*(k==2?.00025:.00008)+(k==12?(sp(q*330.)-.5)*.00025:0.); tint=mix(tint,tint*1.7,edge*.4); }
  else if(k==9){ float x=atan(q.x,q.y)*46.,z=q.z*330.,rib=abs(sin(x)); float knit=abs(sin(z+sin(x*2.)*.8)); tint*=.55+.55*rib*(.45+.55*knit)+.3*(c-.5); lift=(rib*.0007+knit*.0004+(c-.5)*.0003); sheen=.35; }
  else if(k==10){ tint*=.62+.6*fb(q*9.)+.16*(b-.5); rough+=(sp(q*70.)-.5)*.35; lift=(fb(q*30.)-.5)*.0018; tint=mix(tint,tint*.35,smoothstep(.75,.2,shade)*.6); tint=mix(tint,tint*1.5+.01,edge*.4); }
  else if(k==11){ tint*=.7+.6*a; rough+=(b-.5)*.25; tint=mix(tint,vec3(.10,.085,.06)*(.6+a),smoothstep(.45,.65,fb(q*20.+2.))*.5); }
  else if(k==8){ // Skin that has been at sea for thirty years.
    flesh=1.;
    float blotch=fb(q*58.),spot=smoothstep(.74,.92,sp(q*330.+4.))*fine;
    tint*=vec3(.91,.98,1.08)*(.85+.30*blotch);
    tint*=mix(vec3(1.),vec3(1.08,.86,.77),smoothstep(.35,.75,fb(q*30.+2.))*.58);
    tint*=1.-.12*spot;
    float crease=1.-shade;
    tint*=mix(vec3(1.),vec3(.72,.52,.45),valley*.74);
    float pores=sp(q*1150.)*.6+sp(q*2400.)*.4;
    float lines=sp(vec3(q.x*420.,q.y*300.,q.z*1500.));
    lift=((pores-.5)*.000049+(lines-.5)*.000036)*fine;
    rough+=.087+(b-.5)*.16-.021*edge;
    // Raised tendons catch the light while interdigital folds stay dark.
    tint*=1.-.18*seam;
    float salt=smoothstep(.78,.95,c)*fine;
    tint*=1.-salt*.089;
    lift-=salt*.000064;
    // Each row follows the actual three creases of that finger in bind pose.
    if(carried<2.5){
      float x=carried==1.?q.x:-q.x;
      vec3 centres=x<-.043?vec3(.044,.074,.077):x<-.017?vec3(.0925,.1375,.164):
        x<.004?vec3(.096,.146,.176):x<.025?vec3(.091,.1375,.166):vec3(.081,.1175,.139);
      vec3 d=abs(centres+q.z+.0012*(b-.5)+.0006*sin(x*305.));
      float joint_=min(d.x,min(d.y,d.z)), flush=1.-smoothstep(.003,.014,joint_);
      float fold=min(joint_,abs(joint_-.0032));
      float groove=(1.-smoothstep(.00015,.0011,fold))*(1.-smoothstep(.00075,.0028,fwidth(q.z)));
      groove*=mix(.35,1.,abs(plain.y))*(.52+.56*c);
      tint*=mix(vec3(1.),vec3(1.08,.87,.87),flush);
      tint*=(1.-.21*(1.-shade))*(1.-.36*groove); lift-=.00014*groove;
      float vein=1.-smoothstep(.0003,.0028,abs(x+.005-.19*q.z-.003*sin(q.z*94.)));
      tint*=mix(vec3(1.),vec3(.68,.91,1.),vein*.62*max(plain.y,0.)*smoothstep(-.095,-.055,q.z));
    }
    else { float vein=1.-smoothstep(.0002,.0018,abs(q.x-.005*sin(q.z*55.)+.003*sin(q.z*108.))); tint=mix(tint,tint*vec3(.73,.91,.99),vein*.34*max(plain.y,0.)); }
    // Salt cracks and old nicks.
    float nick=smoothstep(.992,1.,sp(vec3(q.x*300.+q.z*200.,q.y*40.,q.z*70.))); tint=mix(tint,tint*vec3(1.2,.62,.52),nick*.7); float dirt=smoothstep(.52,.75,fb(q*80.+8.))*clamp(crease*2.,0.,1.); tint=mix(tint,vec3(.035,.026,.02),dirt*.26);
    { float side=carried>1.5&&carried<2.5||carried>3.5?-1.:1.; float m=0.; if(carried<2.5){ vec2 p=vec2(-(q.x-.002*side)*side,-(q.z+.052))/.052; m=mark(carried<1.5?ink[2]:ink[3],p)*smoothstep(.2,.6,plain.y); } else { float round_=(atan(-q.x*side,q.y)-.75)*.040; vec2 p=vec2((q.z-.125)*side,round_)/.080; m=mark(carried<3.5?ink[0]:ink[1],p); if(carried<3.5){ vec2 o=vec2(q.z-.062,round_)/.046; m=max(m,mark(ink[4],o)); } } m*=.62+.38*b; tint=mix(tint,vec3(.030,.050,.060),m*.80); } }
  else if(k==13){
    float x=carried==1.?q.x:-q.x;
    float distal=x<-.043?.103:x<-.017?.182:x<.004?.195:x<.025?.185:.156;
    float t=distal+q.z+.0005*(b-.5);
    float tip=1.-smoothstep(.0017,.0031,t);
    tint*=mix(vec3(1.),vec3(1.18,1.26,1.21),tip);
    tint*=1.-.28*smoothstep(.010,.015,t); tint*=.93+.14*c; rough-=.065;
    tint=mix(tint,vec3(.05,.035,.03),(1.-smoothstep(.10,.53,shade))*.31);
  }
  else if(k==15){ tint*=.75+.4*a+.2*(c-.5); lift=(c-.5)*.0001; }
  if(k==5){ float beat=.75+.25*sp(vec3(q*90.+armsNow*2.)); lit+=glowHue*glow*beat; tint*=.2; }
  if(k==7){ rough=.06; metal=0.; lit+=glowHue*glow*(.10+.9*pow(1.-abs(plain.z),2.)); }
  if(carried==5.&&k==12){
    if((fitted&16)!=0) tint=mix(tint,vec3(.17,.11,.043),1.-smoothstep(.001,.002,abs(q.z-.009)));
    float line=abs(abs(q.z-.009)-.0105);
    float thread=1.-smoothstep(.00028,.00088,line);
    float dash=smoothstep(.12,.38,abs(sin(atan(q.x,q.y)*40.)));
    tint*=1.-.46*(1.-smoothstep(.0006,.0018,line));
    tint=mix(tint,vec3(.31,.19,.085),thread*dash*(.59+.36*b)); lift+=thread*dash*.00042;
  }
  // The clasp shares a casting with the compass needle on the opposite
  // face. Seat its brass rivets and anchor stamp in worn steel.
  if(carried==5.&&k==6&&q.y<-.023){
    float d=length(abs(q.xz)-vec2(.0058,.0087));
    float detail=1.-smoothstep(.0015,.0035,footprint);
    float rivet=(1.-smoothstep(.00085,.00145,d))*detail;
    float seat=(1.-smoothstep(.00132,.00192,d))*detail;
    float seal=mark(5.,vec2(q.x,-q.z)/.018)*detail;
    tint*=1.-.67*seat;
    tint=mix(tint,vec3(.64,.40,.15),max(rivet,seal));
    rough+=.12+.16*seal;
    metal-=.40*seal+.19*rivet;
    lift+=.00048*rivet-.00019*seat-.00014*seal;
  }
  // The recessed compass crystal is a single opaque sheet. Its face and
  // needle sit under the specular reflection without a second glass draw.
  if(carried==6.){
    vec2 face=q.xz/.0128;
    float r=length(face),scale_=mark(14.,vec2(face.x,-face.y)*.5);
    float along_=dot(face,north),across=abs(dot(face,vec2(-north.y,north.x)));
    float taper=across+.19*abs(along_);
    float arrow=1.-smoothstep(.12,.14+fwidth(taper),taper);
    tint=mix(vec3(.69,.60,.38),vec3(.042,.044,.038),scale_);
    tint=mix(tint,along_>0.?vec3(.76,.037,.009):vec3(.024,.074,.115),arrow);
    float rim=smoothstep(.85,.995,r);
    tint=mix(tint,vec3(.26,.145,.042),max(rim,1.-smoothstep(.07,.14,r)));
    lit=tint*.23; metal=.08; rough=.20; lift=0.;
    shade=.96; seam=0.;
  }
  if(carried==14.){
    if((fitted&128)!=0&&k==1) tint=mix(tint,vec3(.58,.55,.475),.86);
    if((fitted&512)!=0&&(k==6||k==15)) tint=vec3(.49,.080,.018);
  }
  // Ordnance marks are keyed to their own casting, including moving
  // slides and the sight leaf. Keep them out of the actual sight picture.
  if(carried>=10.&&carried<=12.&&(k==3||k==0)){
    float seal=0.,scale_=0.;
    if(abs(plain.x)>.74){
      vec4 die=carried==10.?vec4(.003,.002,.052,.033):
        carried==11.?vec4(-.044,.017,.045,.023):vec4(-.066,.0285,.035,.019);
      vec2 uv=(q.zy-die.xy)/die.zw; uv.x*=-sign(plain.x);
      if(carried!=11.||plain.x<0.) seal=mark(carried-2.,uv);
      if(carried==10.){
        if(q.z>.026&&q.z<.092&&plain.x<0.) scale_=mark(11.,(q.zy-vec2(.059,.018))/vec2(.042,.035));
        if(q.z>.124&&plain.x<0.) seal=mark(15.,(q.zy-vec2(.164,.004))/vec2(.047,.033));
        if(q.y>.054) seal=mark(13.,(q.zy-vec2(-.097,.063))/vec2(.060,.034));
      }
    }
    if(plain.z>.73){
      if(carried==10.&&q.z>.102&&q.z<.111) scale_=mark(12.,vec2(q.x,q.y-.063)/vec2(.021,.018));
      if(carried==12.&&q.z>.077) scale_=mark(12.,vec2(q.x,q.y-.053)/vec2(.018,.014));
    }
    float ink_=max(seal*.78,scale_)*(.72+.28*c);
    tint=mix(tint,mix(vec3(.73,.59,.39),vec3(.91,.84,.68),scale_),ink_);
    rough+=.145*ink_; metal*=1.-.6*ink_; lift-=.00010*ink_;
  }
  if(w_.w>.5&&abs(plain.x)>.63){
    vec2 uv=(q.zy-stamp.zy)/stamp.w;
    uv.x*=-sign(plain.x);
    if(max(abs(uv.x),abs(uv.y))<.5){
      float ink_=texture2D(inkMap,vec2((stamp.x+.5+uv.x)/16.,.5+uv.y)).g;
      vec3 dye=h.g>.2?vec3(.018,.024,.026):vec3(.72,.76,.73);
      tint=mix(tint,dye,ink_*(.69+.21*c));
      rough+=.13*ink_; lift-=.00011*ink_;
    }
  }
  if(w_.w<0.&&plain.z>.78){
    vec2 uv=(q.xy+vec2(0.,w_.w))/w_.z;
    if(max(abs(uv.x),abs(uv.y))<.5){
      float level=texture2D(inkMap,vec2((7.5+uv.x)/16.,.5+uv.y)).g;
      tint=mix(tint,vec3(.46,.51,.52),level*.78);
      lit+=level*.045; lift-=level*.00016;
    }
  }
  // A refit is cut into the metal and does not let the light out all at once.
  if(etch>0.&&(k==3||k==1||k==0)&&stuff<8.&&(carried<.5||carried>=10.)){ float w1=q.y*1500.+sin(q.z*260.+q.x*90.)*2.6+sin(q.z*97.)*1.5+q.x*420.,cut=smoothstep(.13,.03,abs(fract(w1/6.2832)-.5))*smoothstep(.50,.56,sp(vec3(q.z*34.,q.y*40.,2.))+.25*(sp(vec3(q.z*140.,q.y*120.,5.))-.5))*smoothstep(.6,.9,shade); lit+=glowHue*etch*cut*(.35+.35*sin(armsNow*1.7-q.z*30.)); tint=mix(tint,tint*.18,cut*.9); }
  tint*=mix(k==13?.84:.27,1.,shade)*(1.-.16*seam);
  // Blood: thrown across the back of the hands first, dark where it is thick, and it shines.
  { float g=flesh>.5||k==9||k==13?gore.x:gore.y; if(g>.01){ float n=fb(q*38.+1.)*.62+sp(q*150.)*.26+c*.12,cut=1.-g*.62,on=smoothstep(cut,cut+.045,n),thick=smoothstep(cut+.03,cut+.16,n); vec3 red=mix(vec3(.16,.008,.005),vec3(.045,.002,.002),thick); tint=mix(tint,red,on*.94); rough=mix(rough,.16+.22*c,on); metal*=1.-on*.9; lift+=on*.00016; lit*=1.-on*.8; } }
  // Rain stands on it in beads.
  if(k!=9&&k!=2&&k!=5&&k!=16){ vec3 z=q*340.; float bead=smoothstep(.70,.78,sp(z))*smoothstep(.45,.6,fb(q*30.+4.))*wet; float near_=fine*(k==8?.28:1.); lift+=bead*.000075*near_; rough=mix(rough,.23,bead*.52*near_); }
  if(carried==8.&&k==3){ rough=.65; metal=.32; tint*=.10; }
  rough=clamp(rough,.12,1.);`
// room: { hue: [[r,g,b,rough] x16], way: [[metal, kind] x16] }
export function createSkin({ joints, table, glass = false }) {
  const own = { harbourView: { value: surroundings.texture }, harbourEye: { value: surroundings.origin }, fitted: { value: 0 }, joints: { value: joints }, held: { value: 0 }, focus: { value: 0 }, hue: { value: Array.from({ length: 16 }, (_, i) => new T.Vector4(...table[i]?.hue ?? [.1, .1, .1], table[i]?.rough ?? .5)) }, way: { value: Array.from({ length: 16 }, (_, i) => new T.Vector4(table[i]?.metal ?? 0, table[i]?.kind ?? 0, table[i]?.reticle ?? table[i]?.controls?.[0] ?? 0, table[i]?.stamp ? 1 : table[i]?.controls?.[1] ?? 0)) }, glow: { value: 0 }, glowHue: { value: new T.Color(1, .6, .2) }, etch: { value: 0 }, heat: { value: 0 } }
  own.stamp = { value: new T.Vector4(...table.find(o => o.stamp)?.stamp ?? [0,0,0,1]) }
  const m = new T.MeshStandardMaterial({ roughness: .5, metalness: 0, transparent: glass, depthWrite: !glass, side: glass ? T.DoubleSide : T.FrontSide })
  if (glass) preserveMotion(m)
  const rigged = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + bones).replace('#include <begin_vertex>', 'mat4 carried_=carry(); vec3 transformed=(carried_*vec4(position,1.)).xyz; rest=position; worn=wear; stuff=mod(rig.w,16.); carried=floor(rig.w/16.); plain=normal;') }
  m.onBeforeCompile = s => { Object.assign(s.uniforms, room, own); rigged(s)
    s.vertexShader = s.vertexShader.replace('mat4 carried_=carry();', 'mat4 carried_=skinMatrix_;').replace('#include <beginnormal_vertex>', 'mat4 skinMatrix_=carry(); vec3 objectNormal=mat3(skinMatrix_)*normal;').replace('#include <project_vertex>', `#include <project_vertex>
      seen_=-mvPosition.xyz;
      // View ray in the optical frame. A collimated mark is visible
      // only where the eye lies inside the window, not painted on it.
      ${glass ? 'if(carried==15.) plain=mvPosition.xyz*mat3(modelViewMatrix)*mat3(carried_);' : ''}
      worn.x*=nearby(transformed,objectNormal);
      if(held>.5) {
        // At eye relief the optics relay the objective to the eyepiece. Match
        // angular size across the bore, with the glass at the image plane.
        if(carried==8.&&focus>.72) {
          float plane=-skinMatrix_[3].z-.044;
          gl_Position.xy*=mix(1.,max(1.,gl_Position.w/max(.07,plane)),smoothstep(.72,1.,focus));
        }
        gl_Position.z=gl_Position.z*.1-gl_Position.w*.9;
      }`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + looks).replace('#include <color_fragment>', paintIt + '\n diffuseColor.rgb=tint;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metal;')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        reflectedLight.indirectDiffuse*=mix(.34,1.,shade);
        reflectedLight.indirectSpecular*=shade;
        reflectedLight.directSpecular*=mix(.25,1.,shade)*(1.-.41*flesh);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 smooth_=normal;
        normal=dents(-seen_,normal,lift*1.5);
        // Three already broadens its specular lobe for geometric curvature.
        // Measure just the residual from our fine scratches and raised grain.
        // Run derivatives for every lane before branching on the material.
        vec3 nx_=dFdx(normal-smooth_),ny_=dFdy(normal-smooth_);
        float variance_=min(.072,.19*(dot(nx_,nx_)+dot(ny_,ny_)));
        roughnessFactor=rough=sqrt(min(1.,rough*rough+variance_));`)
      .replace('#include <lights_fragment_end>', `
        // The place shader has already fetched the local Bloodshot lighting
        // sample before this chunk. Use those same directional coefficients
        // and four visibility weights, including the live generator state.
        if(hallOn>.5){
          vec3 reflected=normalize((vec4(reflect(-geometryViewDir,normal),0.)*viewMatrix).xyz);
          bool lacquer=k==0||k==4||k==12;
          if(metal>.28||k==7||carried==6.||lacquer){
            vec4 building=reflectStation(hereW,reflected,rough);
            vec3 bounce=airFrom(air,reflected);
            vec3 paint=mix(vec3(.93,.96,1.04),vec3(1.22,.86,.63),building.b);
            vec3 wall=(bounce*(.48+building.g)+vec3(.047,.064,.081))*paint;
            float haze=exp(-abs(reflected.y-.14)/(.052+.48*rough*rough));
            vec3 clearSky=skyThat(reflected)*1.23+skyLow*(.52+1.20*haze);
            vec3 local=mix(wall,clearSky,building.r);
            // Nearby fixtures have a finite luminous area and a softer pool
            // on adjacent walls. The point light itself is already evaluated.
            for(int j=0;j<${FIRES};j++){
              vec3 delta=fireAt[j].xyz-hereW;
              float dist2=dot(delta,delta),reach2=fireAt[j].w*fireAt[j].w;
              if(dist2>reach2||air.seen[j]<.003) continue;
              float cosine=dot(reflected,delta)*inversesqrt(max(.001,dist2));
              float spread=.012+.26*rough*rough+.036/(.24+dist2);
              float glint=spread/(spread+max(0.,1.-cosine));
              float range=1.-dist2/reach2;
              float scatter=.057+.081*max(cosine,0.);
              local+=fireHue[j]*air.seen[j]*range*range*(scatter+glint*glint*1.6)/(.86+dist2);
            }
            // The normal material path still applies Fresnel, roughness,
            // contact shadows and energy conservation to this radiance.
            float response=.89*(1.-smoothstep(.59,.96,rough));
            if(lacquer&&metal<.28) response*=.63;
            if(carried==6.) response*=.32;
            radiance=mix(radiance,local,response);
          } else if(flesh>.5||k==13){
            // Skin thickness comes from the baked inward rays. Let light on
            // the other side of the finger reach its shaded terminator.
            vec3 behind=airFrom(air,-worldN);
            vec3 scatter=mix(air.mean,behind,.68)*vec3(.39,.23,.18)*worn.z;
            irradiance+=scatter+(k==13?.34:.052)*(air.mean+skyLow);
            // Light arriving from just beyond the terminator still diffuses
            // through skin. Limit it by the baked depth and lamp visibility.
            for(int j=0;j<${FIRES};j++){
              vec3 delta=fireAt[j].xyz-hereW;
              float dist2=dot(delta,delta),reach2=fireAt[j].w*fireAt[j].w;
              if(dist2>reach2||air.seen[j]<.003) continue;
              float facing=dot(worldN,delta)*inversesqrt(max(.001,dist2));
              float wrap=(1.-smoothstep(-.25,.32,facing))*(.095+.39*worn.z);
              float range=1.-dist2/reach2;
              irradiance+=fireHue[j]*air.seen[j]*range*range*wrap*vec3(1.,.68,.52)/(.80+dist2);
            }
            // The nail bed scatters through the translucent keratin even
            // where the thin shell was shadowed by its own fingertip.
            if(k==13) irradiance+=skyLow*vec3(1.45,.91,.74)*(1.-shade);
          }
        }
        #include <lights_fragment_end>`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 v=normalize(seen_);
          totalEmissiveRadiance+=lit;
          if(hallOn<.5){
            vec3 r=(vec4(reflect(-v,normal),0.)*viewMatrix).xyz;
            float f=pow(1.-clamp(dot(normal,v),0.,1.),5.);
            vec3 f0=mix(vec3(.04),tint,metal);
            vec3 fr=mix(f0,max(vec3((1.-rough)*(1.-rough)),f0),f);
            totalEmissiveRadiance+=around(r,rough)*fr*mix(.35,1.,worn.x)*(1.-.45*rough);
          }
          if(flesh>.5){ vec3 n=(vec4(smooth_,0.)*viewMatrix).xyz; float l=dot(n,moonDir);
            // Optical transmission comes from five inward bake rays. Thin
            // fingertips carry more red backlight than palm or forearm.
            float scatter=.065*exp(-l*l*12.)+.58*worn.z*smoothstep(-.3,.85,-l);
            totalEmissiveRadiance+=tint*vec3(1.,.28,.14)*moonHue*scatter*(1.-inside)*shade;
           }
          if(sheen>0.) totalEmissiveRadiance+=tint*skyHue*sheen*pow(1.-abs(dot(smooth_,v)),3.)*3.;
          totalEmissiveRadiance+=heat*vec3(1.,.14,.02)*step(2.5,float(k))*step(float(k),3.5)*smoothstep(-.16,-.40,rest.z); }`)
    // The motion pass preserves the keeper and sights in both views.
    if (!glass) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.a = 2.0;')
    if (glass) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      float edge_=1.-abs(dot(normal,normalize(seen_)));
      diffuseColor.a=clamp(.10+.75*pow(edge_,2.5)+.35*glow*edge_,0.,.95);
      if(carried==15.){
        // Angular reticles share the bore's axis during recoil, with
        // the targeting dot itself occupying a fraction of the aperture.
        vec2 sight=plain.xy/max(.08,-plain.z);
        float a=max(.00045,max(fwidth(sight.x),fwidth(sight.y)));
        float r=length(sight), dotSize=max(.00195,.82*a);
        float dot_=1.-smoothstep(dotSize-.45*a,dotSize+.55*a,r);
        float style=w_.z, pip=0., gap=min(abs(sight.x),abs(sight.y));
        if(style==2.||style==5.){
          float radius=style==2.?.011:.019;
          pip=(1.-smoothstep(.00053,.00053+a,abs(r-radius)))*smoothstep(.002,.004,gap);
        } else if(style==3.) {
          float chevron=abs(abs(sight.x)+sight.y+.005);
          pip=(1.-smoothstep(.0007,.0007+a,chevron))*(1.-smoothstep(.005,.006,abs(sight.x)));
        } else if(style==4.) {
          pip=(1.-smoothstep(.00061,.00061+a,gap))*smoothstep(.006,.009,r)*(1.-smoothstep(.017,.019,r));
        }
        float mark_=max(dot_,.84*pip)*smoothstep(.08,.15,-plain.z);
        vec3 laser=(fitted&64)!=0 ? vec3(.16,1.,.59) : glowHue;
        vec3 film=vec3(.012,.043,.055)+min(outgoingLight,vec3(.6))*.35;
        outgoingLight=mix(film,laser*(1.3+dot_*1.4),mark_);
        diffuseColor.a=mix(.045+.37*edge_,.98,mark_);
        if(!gl_FrontFacing) discard;
      }
      if(carried==9.){
        vec2 lens=abs((rest.xy-vec2(0.,.081))/.0188);
        float r=length(lens),a=max(fwidth(lens.x),fwidth(lens.y));
        float axis=min(lens.x,lens.y),tick=abs(fract(r*6.+.5)-.5)/6.;
        float post=1.-smoothstep(.003,.003+a,axis);
        post=max(post,(1.-smoothstep(.004,.004+a,tick))*(1.-smoothstep(.045,.045+a,axis)));
        post=max(post,(1.-smoothstep(.016,.016+a,axis))*smoothstep(.53,.55,r));
        post*=smoothstep(.05,.065,r);
        // A coated centre keeps the target clear. Only the rolled
        // perimeter carries a reflection across the sight picture.
        float border=smoothstep(.72,1.,r);
        vec3 coating=vec3(.035,.068,.072)+border*min(vec3(.66),outgoingLight)*vec3(.61,.86,1.);
        outgoingLight=mix(coating,vec3(.006,.004,.003),post);
        diffuseColor.a=min(1.,.019+.27*border+.84*post);
      }
      #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => 'held' + glass; m.userData = own
  const shade = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }); shade.onBeforeCompile = s => { Object.assign(s.uniforms, { joints: own.joints, held: { value: 0 } }); rigged(s) }; shade.customProgramCacheKey = () => 'heldshade'
  return { face: m, shade, own }
}
