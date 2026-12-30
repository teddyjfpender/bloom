// How flesh, steel, wood, brass and cloth look when they are thirty centimetres
// from the eye. One shader for everything the keeper holds and is: each point
// says which bones carry it and which stuff it is made of, and the stuff's
// colours come from a short table on the mesh. Detail is worked out from the
// sculpture's own space, so nothing needs a picture or a seam.
import { hall } from '../place/glow.js'
import * as T from 'three'
import { preserveMotion } from '../../afterglow/shutter.js'
import { floorAt, floors } from '../data/map.js'
// Kinds of stuff. The first eight are the forge's own layers.
export const kinds = { paint: 0, brass: 1, cord: 2, steel: 3, wood: 4, ember: 5, bright: 6, glass: 7, skin: 8, wool: 9, oilskin: 10, rubber: 11, leather: 12, nail: 13, copper: 14, paper: 15, enamel: 16 }
const size = 48, specks = (() => { const d = new Uint8Array(size ** 3); let q = 977; for (let i = 0; i < d.length; i++) d[i] = (q = q * 16807 % 2147483647) >> 9; const t = new T.Data3DTexture(d, size, size, size); t.format = T.RedFormat; t.minFilter = t.magFilter = T.LinearFilter; t.wrapS = t.wrapT = t.wrapR = T.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t })()
// The foundry die and old sailors' marks share one sheet, drawn once.
const inks = () => {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 1024; c.height = 128; g.lineCap = g.lineJoin = 'round'; g.lineWidth = 5; g.strokeStyle = g.fillStyle = '#fff'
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
  const t = new T.CanvasTexture(c); t.anisotropy = 4; return t
}
export const room = { specks: { value: specks }, skyHue: { value: new T.Color(.1, .13, .15) }, landHue: { value: new T.Color(.04, .04, .035) }, lampHue: { value: new T.Color(.5, .3, .12) }, moonHue: { value: new T.Color(.5, .5, .5) }, moonDir: { value: new T.Vector3(0, 1, 0) }, inside: { value: 0 }, armsNow: { value: 0 }, wet: { value: .6 }, gore: { value: new T.Vector2() }, ink: { value: new Float32Array(5) }, inkMap: { value: null } }
// What the shine on a barrel has to mirror. Read off the lamps in the scene, so
// it follows whatever the place's owner does with them.
export function createRoom(scene) {
  room.inkMap.value ??= inks(); let sun, warm = 0; const c = new T.Color()
  return { step({ me, state, dt, clock, key }) {
    if (!sun?.parent) { sun = null; scene.traverse(o => { if (o.isDirectionalLight && (!sun || o.intensity > sun.intensity)) sun = o }) }
    room.skyHue.value.copy(hall.skyLow.value).multiplyScalar(1.1); room.landHue.value.copy(hall.skyLow.value).multiplyScalar(.4)
    if (sun) { room.moonHue.value.copy(sun.color).multiplyScalar(sun.intensity * .5); room.moonDir.value.copy(sun.position).sub(sun.target.position).normalize() }
    const f = floors[floorAt(me.x, me.z)], roofed = f?.roof > 3; warm += ((roofed ? 1 : 0) - warm) * Math.min(1, dt * 3); room.inside.value = warm; room.lampHue.value.setRGB(1, .60, .26).multiplyScalar(state.world.power ? .85 : .35); room.armsNow.value = clock; room.wet.value = .35 + .65 * (1 - warm)
  } }
}
const bones = `
  attribute vec4 rig; attribute vec2 wear; uniform highp sampler2D joints; uniform float held,focus; varying vec3 rest,seen_; varying vec2 worn; flat varying float stuff; flat varying float carried; varying vec3 plain;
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
  uniform vec4 hue[16]; uniform vec4 way[16]; uniform vec3 glowHue; uniform float wet,glow,etch,heat; uniform vec2 gore; uniform float ink[5]; uniform sampler2D inkMap;
  varying vec3 rest,seen_; varying vec2 worn; flat varying float stuff; flat varying float carried; varying vec3 plain;
${air}
  float mark(float n,vec2 p){ if(n<.5||abs(p.x)>.5||abs(p.y)>.5) return 0.; return texture2D(inkMap,vec2((n+p.x+.5)/8.,p.y+.5)).r; }`
const paintIt = `
  int s=int(stuff+.5); vec4 h=hue[s],w_=way[s]; int k=int(w_.y+.5); vec3 q=rest; float shade=worn.x,bare=max(0.,worn.y*2.-1.),lift=0.,metal=w_.x,rough=h.w,sheen=0.,flesh=0.; vec3 tint=h.rgb,lit=vec3(0.);
  float a=fb(q*46.),b=sp(q*210.),c=sp(q*620.),edge=smoothstep(.10,.55,bare+(b-.5)*.35);
  if(k==16){ // Inlaid ivory sight dots catch some light even in a dark room.
    lit=tint*vec3(.46,.38,.20); rough=.27;
  }
  else if(k==3){ // Blued steel: a brown and blue bloom, rubbed silver at the edges, fine file marks along it.
    float file=sp(vec3(q.xy*1500.,q.z*46.)),bloom=fb(q*17.+5.); tint*=.94+.12*a; tint=mix(tint,tint*vec3(.82,.95,1.25),smoothstep(.45,.65,bloom)*.30); rough+=(b-.5)*.10+(file-.5)*.16; tint=mix(tint,vec3(.42,.41,.39),edge*.72); rough=mix(rough,.24,edge); lift=(file-.5)*.00004;
    float scratch=smoothstep(.985,1.,sp(vec3(q.x*90.+q.z*420.,q.y*700.,q.z*60.))); tint=mix(tint,vec3(.62),scratch*.6); float rust=smoothstep(.66,.80,fb(q*31.+9.)+.10*(1.-shade))*(1.-edge)*smoothstep(1.,.55,shade); tint=mix(tint,vec3(.17,.065,.025)*(.5+b),rust*.8); metal=mix(metal,.15,rust*.8); rough=mix(rough,.85,rust*.8); }
  else if(k==6){ float file=sp(vec3(q.xy*1700.,q.z*70.)); tint*=.78+.34*a+.10*file; rough+=(b-.5)*.24+(file-.5)*.12; tint=mix(tint,tint*vec3(1.1,.86,.62),smoothstep(.58,.70,fb(q*27.))*.6); }
  else if(k==1||k==14){ float patina=smoothstep(.45,.68,a*.7+.35*(1.-shade)+.12*(b-.5)); tint*=.75+.45*fb(q*24.); tint=mix(tint,tint*vec3(.30,.33,.26),patina*(1.-edge)*.85); rough=mix(rough+(b-.5)*.2,.70,patina*(1.-edge)*.7); tint=mix(tint,tint*1.5+.04,edge*.6); rough=mix(rough,.20,edge*.7); }
  else if(k==0){ float patina=bare*1.1+(a-.5)*1.5+(b-.5)*.5+(carried==10.?-.045:.12);
    float chip=smoothstep(.50,.56,patina),rim=smoothstep(.42,.50,patina)*(1.-chip); tint*=.72+.5*fb(q*13.)+.12*(c-.5); rough+=(b-.5)*.2; tint=mix(tint,tint*.35,rim*.8); float rust=smoothstep(.42,.6,fb(q*60.+2.)); tint=mix(tint,mix(vec3(.38,.37,.36),vec3(.19,.075,.03)*(.6+b),rust),chip); metal=mix(metal,.9-.75*rust,chip); rough=mix(rough,mix(.36,.85,rust),chip); lift=-chip*.00012; }
  else if(k==4){ // Wood: long grain with pores, oiled dark where hands have been, dented.
    vec3 g=vec3(q.x*150.+sp(q*vec3(30.,30.,5.))*5.,q.y*150.,q.z*7.); float ring=sp(g*.55),pore=smoothstep(.70,.86,sp(vec3(q.x*900.,q.y*900.,q.z*52.))),long_=sin((q.y*2.+q.x+sp(q*vec3(24.,24.,4.))*.03)*520.)*.5+.5; tint*=.52+.62*ring+.26*long_; tint=mix(tint,tint*.35,pore*.75); tint*=mix(1.,.55,smoothstep(.62,.36,a)); rough+=pore*.25+(ring-.5)*.14; tint=mix(tint,tint*1.65+.012,edge*.5); lift=-pore*.00010+(ring-.5)*.00005; }
  else if(k==2||k==12){ float f=sp(vec3(q.x*820.,q.y*820.,q.z*820.)); tint*=.55+.55*a+.45*(f-.3); rough+=.1*(f-.5); lift=(f-.5)*(k==2?.00025:.00008)+(k==12?(sp(q*330.)-.5)*.00025:0.); tint=mix(tint,tint*1.7,edge*.4); }
  else if(k==9){ float x=atan(q.x,q.y)*46.,z=q.z*330.,rib=abs(sin(x)); float knit=abs(sin(z+sin(x*2.)*.8)); tint*=.55+.55*rib*(.45+.55*knit)+.3*(c-.5); lift=(rib*.0007+knit*.0004+(c-.5)*.0003); sheen=.35; }
  else if(k==10){ tint*=.62+.6*fb(q*9.)+.16*(b-.5); rough+=(sp(q*70.)-.5)*.35; lift=(fb(q*30.)-.5)*.0018; tint=mix(tint,tint*.35,smoothstep(.75,.2,shade)*.6); tint=mix(tint,tint*1.5+.01,edge*.4); }
  else if(k==11){ tint*=.7+.6*a; rough+=(b-.5)*.25; tint=mix(tint,vec3(.10,.085,.06)*(.6+a),smoothstep(.45,.65,fb(q*20.+2.))*.5); }
  else if(k==8){ // Skin that has been at sea for thirty years.
    flesh=1.; float blotch=fb(q*58.),spot=smoothstep(.72,.95,sp(q*330.+4.)); tint*=.82+.34*blotch; tint=mix(tint,tint*vec3(1.10,.74,.66),smoothstep(.35,.75,fb(q*30.+2.))*.55); tint=mix(tint,tint*vec3(.82,.86,.90),smoothstep(.5,.8,fb(q*22.+7.))*.4); tint*=1.-.11*spot; float crease=1.-shade; tint=mix(tint,tint*vec3(.60,.34,.26),clamp(crease*1.3-.15,0.,1.)*.8); tint=mix(tint,tint*vec3(1.12,.82,.74),edge*.6);
    vec3 cell=q*1150.; float pores=sp(cell)*.6+sp(cell*2.1)*.4,lines=sp(vec3(q.x*420.,q.y*300.,q.z*1500.)); lift=(pores-.5)*.000072+(lines-.5)*.000052; rough+=(b-.5)*.14-.04*edge;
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
      tint*=mix(vec3(1.),vec3(1.04,.79,.76),flush);
      tint*=(1.-.18*(1.-shade))*(1.-.28*groove); lift-=.00018*groove;
      float vein=1.-smoothstep(.0003,.0028,abs(x+.005-.19*q.z-.003*sin(q.z*94.)));
      tint*=mix(vec3(1.),vec3(.68,.91,1.),vein*.62*max(plain.y,0.)*smoothstep(-.095,-.055,q.z));
    }
    else { float vein=1.-smoothstep(.0002,.0018,abs(q.x-.005*sin(q.z*55.)+.003*sin(q.z*108.))); tint=mix(tint,tint*vec3(.73,.91,.99),vein*.34*max(plain.y,0.)); }
    // Salt cracks and old nicks.
    float nick=smoothstep(.992,1.,sp(vec3(q.x*300.+q.z*200.,q.y*40.,q.z*70.))); tint=mix(tint,tint*vec3(1.2,.62,.52),nick*.7); float dirt=smoothstep(.52,.75,fb(q*80.+8.))*clamp(crease*2.,0.,1.); tint=mix(tint,vec3(.035,.026,.02),dirt*.38);
    { float side=carried>1.5&&carried<2.5||carried>3.5?-1.:1.; float m=0.; if(carried<2.5){ vec2 p=vec2(-(q.x-.002*side)*side,-(q.z+.052))/.052; m=mark(carried<1.5?ink[2]:ink[3],p)*smoothstep(.2,.6,plain.y); } else { float round_=(atan(-q.x*side,q.y)-.75)*.040; vec2 p=vec2((q.z-.125)*side,round_)/.080; m=mark(carried<3.5?ink[0]:ink[1],p); if(carried<3.5){ vec2 o=vec2(q.z-.062,round_)/.046; m=max(m,mark(ink[4],o)); } } m*=.62+.38*b; tint=mix(tint,vec3(.030,.050,.060),m*.80); } }
  else if(k==13){
    float x=carried==1.?q.x:-q.x;
    float distal=x<-.043?.103:x<-.017?.182:x<.004?.195:x<.025?.185:.156;
    float t=distal+q.z+.0005*(b-.5);
    float tip=1.-smoothstep(.0017,.0031,t);
    tint*=mix(vec3(1.),vec3(1.18,1.26,1.21),tip);
    tint*=1.-.28*smoothstep(.010,.015,t); tint*=.92+.16*c;
    tint=mix(tint,vec3(.05,.035,.03),(1.-smoothstep(.10,.53,shade))*.6);
  }
  else if(k==15){ tint*=.75+.4*a+.2*(c-.5); lift=(c-.5)*.0001; }
  if(k==5){ float beat=.75+.25*sp(vec3(q*90.+armsNow*2.)); lit+=glowHue*glow*beat; tint*=.2; }
  if(k==7){ rough=.06; metal=0.; lit+=glowHue*glow*(.10+.9*pow(1.-abs(plain.z),2.)); }
  if(carried==5.&&k==12){
    float line=abs(abs(q.z-.009)-.0105);
    float thread=1.-smoothstep(.00028,.00088,line);
    float dash=smoothstep(.12,.38,abs(sin(atan(q.x,q.y)*40.)));
    tint*=1.-.46*(1.-smoothstep(.0006,.0018,line));
    tint=mix(tint,vec3(.31,.19,.085),thread*dash*(.59+.36*b)); lift+=thread*dash*.00042;
  }
  // Pressed into the flat on each receiver, slide and barrel. Using the
  // same bind coordinates keeps it registered while the action cycles.
  if(carried>=10.&&abs(plain.x)>.70&&(k==3||k==0)){
    vec4 die=carried==10.?vec4(.004,.002,.052,.045):
       carried==11.?vec4(-.045,.017,.044,.029):vec4(-.066,.0285,.032,.019);
    vec2 uv=(q.zy-die.xy)/die.zw;
    uv.x*=-sign(plain.x);
    if(abs(uv.x)<.5&&abs(uv.y)<.23&&(carried!=11.||plain.x<0.)){
      float seal=texture2D(inkMap,vec2((uv.x+.5)/8.,uv.y+.5)).r*(.65+.35*c);
      tint=mix(tint,vec3(.76,.59,.33),seal); rough+=.18*seal; metal*=1.-.60*seal; lift-=.00018*seal;
    }
  }
  // A refit is cut into the metal and does not let the light out all at once.
  if(etch>0.&&(k==3||k==1||k==0)&&stuff<8.&&(carried<.5||carried>=10.)){ float w1=q.y*1500.+sin(q.z*260.+q.x*90.)*2.6+sin(q.z*97.)*1.5+q.x*420.,cut=smoothstep(.13,.03,abs(fract(w1/6.2832)-.5))*smoothstep(.50,.56,sp(vec3(q.z*34.,q.y*40.,2.))+.25*(sp(vec3(q.z*140.,q.y*120.,5.))-.5))*smoothstep(.6,.9,shade); lit+=glowHue*etch*cut*(.35+.35*sin(armsNow*1.7-q.z*30.)); tint=mix(tint,tint*.18,cut*.9); }
  tint*=mix(k==13?.8:.30,1.,shade);
  // Blood: thrown across the back of the hands first, dark where it is thick, and it shines.
  { float g=flesh>.5||k==9||k==13?gore.x:gore.y; if(g>.01){ float n=fb(q*38.+1.)*.62+sp(q*150.)*.26+c*.12,cut=1.-g*.62,on=smoothstep(cut,cut+.045,n),thick=smoothstep(cut+.03,cut+.16,n); vec3 red=mix(vec3(.16,.008,.005),vec3(.045,.002,.002),thick); tint=mix(tint,red,on*.94); rough=mix(rough,.16+.22*c,on); metal*=1.-on*.9; lift+=on*.00016; lit*=1.-on*.8; } }
  // Rain stands on it in beads.
  if(k!=9&&k!=2&&k!=5&&k!=16){ vec3 z=q*340.; float bead=smoothstep(.70,.78,sp(z))*smoothstep(.45,.6,fb(q*30.+4.))*wet; float near_=smoothstep(.0016,.0004,length(fwidth(q))); lift+=bead*.00008*near_; rough=mix(rough,.23,bead*.52*near_); }
  if(carried==8.&&k==3){ rough=.65; metal=.32; tint*=.10; }
  rough=clamp(rough,.12,1.);`
// room: { hue: [[r,g,b,rough] x16], way: [[metal, kind] x16] }
export function createSkin({ joints, table, glass = false }) {
  const own = { joints: { value: joints }, held: { value: 0 }, focus: { value: 0 }, hue: { value: Array.from({ length: 16 }, (_, i) => new T.Vector4(...table[i]?.hue ?? [.1, .1, .1], table[i]?.rough ?? .5)) }, way: { value: Array.from({ length: 16 }, (_, i) => new T.Vector4(table[i]?.metal ?? 0, table[i]?.kind ?? 0, 0, 0)) }, glow: { value: 0 }, glowHue: { value: new T.Color(1, .6, .2) }, etch: { value: 0 }, heat: { value: 0 } }
  const m = new T.MeshStandardMaterial({ roughness: .5, metalness: 0, transparent: glass, depthWrite: !glass, side: glass ? T.DoubleSide : T.FrontSide })
  if (glass) preserveMotion(m)
  const rigged = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + bones).replace('#include <begin_vertex>', 'mat4 carried_=carry(); vec3 transformed=(carried_*vec4(position,1.)).xyz; rest=position; worn=wear; stuff=mod(rig.w,16.); carried=floor(rig.w/16.); plain=normal;') }
  m.onBeforeCompile = s => { Object.assign(s.uniforms, room, own); rigged(s)
    s.vertexShader = s.vertexShader.replace('mat4 carried_=carry();', 'mat4 carried_=skinMatrix_;').replace('#include <beginnormal_vertex>', 'mat4 skinMatrix_=carry(); vec3 objectNormal=mat3(skinMatrix_)*normal;').replace('#include <project_vertex>', `#include <project_vertex>
      seen_=-mvPosition.xyz;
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
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n vec3 smooth_=normal; normal=dents(-seen_,normal,lift*1.5);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 v=normalize(seen_),r=reflect(-v,normal); r=(vec4(r,0.)*viewMatrix).xyz; float f=pow(1.-clamp(dot(normal,v),0.,1.),5.); vec3 f0=mix(vec3(.04),tint,metal); float gl=1.-rough; vec3 fr=f0+(max(vec3(gl*gl),f0)-f0)*f; totalEmissiveRadiance+=around(r,rough)*fr*mix(.35,1.,worn.x)*(1.-.45*rough); totalEmissiveRadiance+=lit;
          if(flesh>.5){ vec3 n=(vec4(smooth_,0.)*viewMatrix).xyz; float l=dot(n,moonDir); totalEmissiveRadiance+=tint*vec3(.34,.10,.06)*moonHue*exp(-l*l*14.)*.12*(1.-inside); }
          if(sheen>0.) totalEmissiveRadiance+=tint*skyHue*sheen*pow(1.-abs(dot(smooth_,v)),3.)*3.;
          totalEmissiveRadiance+=heat*vec3(1.,.14,.02)*step(2.5,float(k))*step(float(k),3.5)*smoothstep(-.16,-.40,rest.z); }`)
    // The motion pass preserves the keeper and sights in both views.
    if (!glass) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.a = 2.0;')
    if (glass) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      float edge_=1.-abs(dot(normal,normalize(seen_)));
      diffuseColor.a=clamp(.10+.75*pow(edge_,2.5)+.35*glow*edge_,0.,.95);
      if(carried==9.){
        vec2 lens=abs((rest.xy-vec2(0.,.081))/.0188);
        float r=length(lens),a=max(fwidth(lens.x),fwidth(lens.y));
        float axis=min(lens.x,lens.y),tick=abs(fract(r*6.+.5)-.5)/6.;
        float post=1.-smoothstep(.003,.003+a,axis);
        post=max(post,(1.-smoothstep(.004,.004+a,tick))*(1.-smoothstep(.045,.045+a,axis)));
        post=max(post,(1.-smoothstep(.016,.016+a,axis))*smoothstep(.53,.55,r));
        post*=smoothstep(.05,.065,r);
        outgoingLight=mix(vec3(.06,.115,.12),vec3(.006,.004,.003),post);
        diffuseColor.a=.025+.26*smoothstep(.72,1.,r)+.84*post;
      }
      #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => 'held' + glass; m.userData = own
  const shade = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }); shade.onBeforeCompile = s => { Object.assign(s.uniforms, { joints: own.joints, held: { value: 0 } }); rigged(s) }; shade.customProgramCacheKey = () => 'heldshade'
  return { face: m, shade, own }
}
