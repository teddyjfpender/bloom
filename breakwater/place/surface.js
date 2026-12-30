// What the station is made of, up close: wet concrete, painted and rusted iron,
// tarred timber, rope, basalt, ice. The sculptor bakes how enclosed and how
// rubbed each point is; Blood's eight grain sheets (design/casts/grain.bin) give
// the pits, boards and scratches; and one layer over everything makes it wet:
// rain where there is no roof, weed and salt below the high-water mark.
// Adapted from design/surface.js.
import * as T from 'three'
import { hall, reach } from './glow.js'
const side = 64, specks = (() => { const d = new Uint8Array(side ** 3); let q = 77; for (let i = 0; i < d.length; i++) d[i] = (q = q * 16807 % 2147483647) >> 7; const t = new T.Data3DTexture(d, side, side, side); t.format = T.RedFormat; t.minFilter = t.magFilter = T.LinearFilter; t.wrapS = t.wrapT = t.wrapR = T.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t })()
export const sheetSize = 512
const blank = new T.DataArrayTexture(new Uint8Array(32).fill(128), 1, 1, 8); blank.needsUpdate = true
export const grain = { specks: { value: specks }, leaves: { value: blank } }
export function layGrain(list) {
  const all = new Uint8Array(sheetSize * sheetSize * 4 * list.length); list.forEach((d, i) => all.set(d, i * sheetSize * sheetSize * 4))
  const t = new T.DataArrayTexture(all, sheetSize, sheetSize, list.length); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; grain.leaves.value = t
}
// Noise, grain sheets and dents. Needs `reach` before it for the weather.
export const fast = `
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
uniform highp sampler3D specks; uniform mediump sampler2DArray leaves;
float n31(vec3 p){p=vec3(p.x*.8-p.z*.6,p.y,p.x*.6+p.z*.8);p=vec3(p.x*.8-p.y*.6,p.x*.6+p.y*.8,p.z);vec3 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return texture(specks,(i+f+.5)/${side}.).r;}
float fbm(vec3 p){return n31(p)*.5+n31(p*2.03+7.1)*.27+n31(p*4.1+3.7)*.15+n31(p*8.3+1.9)*.08;}
vec3 bump(vec3 at,vec3 n,float h,float k,float side){vec3 dx=dFdx(at),dy=dFdy(at),r1=cross(dy,n),r2=cross(n,dx);float det=dot(dx,r1)*side;vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);return normalize(abs(det)*n-k*g);}
// The picture is rebuilt finer than it is drawn, so the sheets are read finer too.
struct Leaf { vec3 slope; float proud,tone; };
Leaf leaf(vec3 q,vec3 n,float k,float tile){ vec3 w=abs(n); w*=w; w*=w; w/=w.x+w.y+w.z; vec3 p=q/tile,dx=dFdx(p)*.66,dy=dFdy(p)*.66; Leaf o=Leaf(vec3(0.),0.,0.); float sum=0.;
  if(w.x>.06){ vec4 a=textureGrad(leaves,vec3(p.zy,k),dx.zy,dy.zy); o.slope+=w.x*vec3(0.,a.g-.502,a.r-.502); o.proud+=w.x*a.b; o.tone+=w.x*a.a; sum+=w.x; }
  if(w.y>.06){ vec4 a=textureGrad(leaves,vec3(p.xz,k),dx.xz,dy.xz); o.slope+=w.y*vec3(a.r-.502,0.,a.g-.502); o.proud+=w.y*a.b; o.tone+=w.y*a.a; sum+=w.y; }
  if(w.z>.06){ vec4 a=textureGrad(leaves,vec3(p.xy,k),dx.xy,dy.xy); o.slope+=w.z*vec3(a.r-.502,a.g-.502,0.); o.proud+=w.z*a.b; o.tone+=w.z*a.a; sum+=w.z; }
  o.slope*=2./sum; o.proud/=sum; o.tone/=sum; return o; }
vec3 dent(vec3 at,vec3 n,vec3 q,vec3 slope,float side){vec3 dx=dFdx(at),dy=dFdy(at),r1=cross(dy,n),r2=cross(n,dx);float det=dot(dx,r1)*side;vec3 g=sign(det)*(dot(slope,dFdx(q))*r1+dot(slope,dFdy(q))*r2);return normalize(abs(det)*n-g);}
// Drops landing in standing water: rings that open and fade, a few to the metre.
vec2 rings(vec2 p,float rain){ vec2 sum=vec2(0.); for(int k=0;k<3;k++){ float turn=float(k)*2.1,size=.34+.10*float(k); vec2 q=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*p/size+float(k)*7.7,c=floor(q); float beat=now*(1.15+.2*float(k))+h31(vec3(c,float(k)))*9.,age=fract(beat),n=floor(beat); if(h31(vec3(c,n))>rain) continue;
  vec2 d=q-c-(.3+.4*vec2(h31(vec3(c,n+3.)),h31(vec3(c,n+8.)))); float r=length(d),w=r-age*.46; sum+=d/max(r,.02)*sin(w*42.)*exp(-w*w*260.)*(1.-age)*(1.-age); } return sum; }
// How wet a point is: x by rain or sea, y how much weed and salt, z how much sky is over it.
vec3 weatherAt(vec3 p,vec3 n,float ragged){ vec2 q=p.xz+n.xz*.12; vec4 lid=roofAt(q+(ragged-.5)*.7); float open_=p.y>lid.x-.15?1.:0.;
  float mark=tideMark+.22*(ragged-.5)*2.,sea=smoothstep(mark+.10,mark-.12,p.y),damp=smoothstep(tideAt+.55+.3*ragged,tideAt+.10,p.y); return vec3(max(open_*(.55+.45*storm),max(sea*.8,damp)),sea,open_); }
`
export const wearing = `attribute vec4 wear; varying vec3 vAt,vGround,vBare,vUp; varying vec4 vWear; flat varying int vCode;`
// Colour, roughness, metal, a height in metres and a slope, for each of the eight layers.
const recipes = `
  float tone=fbm(q*3.1),broad=fbm(p*.55+3.),edge=vWear.y; vec3 slope=vec3(0.); float wears=1.;
  if(layer==0){ // Poured, plastered, limed or brick.
    Leaf a=leaf(q,bare,stoneOf==1||stoneOf==3?7.:0.,stoneOf==1||stoneOf==3?1.1:1.35),b=leaf(q+1.3,bare,6.,.8); float flat_=1.-smoothstep(.6,.9,abs(up)); poros=.9;
    if(stoneOf==2){ // Pressed brick above, white glazed tile below.
      vec3 u=vec3(q.x,q.y,q.z); float row=floor(q.y/.105),tile=step(q.y,1.40),id=h31(vec3(floor(q.x/.30+.5*mod(row,2.)+.21*sin(row*4.7)),row,stoneSeed));
      vec3 brick=mix(vec3(.150,.072,.046),vec3(.235,.128,.080),id)*(.62+.75*a.tone)*(.75+.5*tone); vec2 t=floor(vec2(q.x,q.y)/.158); float g=h31(vec3(t,stoneSeed));
      vec3 glaze=mix(vec3(.40,.43,.38),vec3(.52,.53,.46),g)*(.80+.25*tone); float crack=smoothstep(.022,.0,abs(fbm(vec3(q.xy*7.,t.x+t.y*3.))-.5))*step(.72,g); glaze=mix(glaze,vec3(.10,.085,.06),crack*.8);
      float soot=smoothstep(.40,.66,fbm(vec3(q.x*1.3,q.y*.8,q.z*1.3)+4.)); colour=mix(brick,glaze,tile); rough=mix(.86+.2*(a.tone-.5),.20+.25*soot,tile); colour*=1.-.55*soot*(1.-tile*.55); slope=a.slope*mix(.9,.06,tile); poros=mix(.9,.1,tile); float grime=smoothstep(.55,.0,q.y)+smoothstep(.75,.35,cavity); colour=mix(colour,vec3(.035,.030,.024),clamp(grime,0.,1.)*.72); }
    else if(stoneOf==1||stoneOf==3){ // Limewash, thick and flaking, over what it hides.
      float field=a.tone*.7+tone*.6-.28*edge,gone=smoothstep(.47,.43,field),lip=smoothstep(.52,.47,field)*(1.-gone); vec3 lime=mix(vec3(.46,.45,.39),vec3(.60,.58,.50),b.tone)*(.72+.45*broad);
      vec3 under=mix(vec3(.17,.155,.135),vec3(.25,.225,.19),a.tone); colour=mix(lime,under,gone*.85); colour*=1.-.25*lip; slope=a.slope*.55+b.slope*.45; rough=.88; height=-.003*gone;
      float run=n31(vec3(p.x*5.5,p.y*.45,p.z*5.5)),stain=smoothstep(.48,.80,run+.2*(tone-.5))*flat_; colour=mix(colour,colour*vec3(.46,.40,.30),stain*.75); colour=mix(colour,vec3(.060,.058,.050),smoothstep(.85,.0,q.y)*smoothstep(.35,.62,tone+.22)*.62); }
    else { // Concrete: pale, streaked, with the shutter boards' grain in it.
      float board=n31(vec3(q.x*2.1,floor(q.y/.235)*3.7,q.z*2.1)),fibre=n31(vec3(q.x*3.,q.y*85.,q.z*3.)); vec3 pale=mix(vec3(.150,.152,.142),vec3(.285,.272,.240),clamp(a.tone*.75+board*.5-.12,0.,1.));
      colour=pale*(.66+.62*broad)*(.86+.28*fibre*flat_); rough=.86+.2*(a.tone-.5); slope=a.slope*.95+b.slope*.35; height=fibre*.0009*flat_;
      // Rust weeps from the bars inside; lime weeps from the cracks; rain draws dirt down the face.
      float run=n31(vec3(p.x*4.6,p.y*.30,p.z*4.6)),fine=n31(vec3(p.x*17.,p.y*.9,p.z*17.)),weep=smoothstep(.60,.86,run+.16*fine)*flat_; colour=mix(colour,colour*vec3(.36,.36,.34),smoothstep(.38,.72,run*.7+fine*.35)*flat_*.75);
      float rust=smoothstep(.66,.84,n31(vec3(p.x*1.7+9.,p.y*.22,p.z*1.7))+.13*fine)*flat_; colour=mix(colour,vec3(.165,.075,.030)*(.7+.6*fine),rust*.62); colour=mix(colour,vec3(.40,.39,.35),weep*rust*.0+smoothstep(.80,.93,run)*flat_*.35);
      float broken=smoothstep(.20,.42,edge+(a.tone-.5)*.8); if(broken>.01){ Leaf r=leaf(q,bare,2.,.55); colour=mix(colour,vec3(.27,.25,.21)*(.55+.8*r.tone),broken*.75); slope=mix(slope,r.slope*1.1,broken*.8); }
      float algae=smoothstep(.50,.72,fbm(p*vec3(1.3,.9,1.3)+8.)+.20*smoothstep(1.6,.0,q.y))*sky; colour=mix(colour,vec3(.040,.058,.026)*(.6+.9*tone),algae*.62); } }
  else if(layer==1||layer==3){ // Iron, painted (1) or bare (3), and what the sea air has done to it.
    Leaf a=leaf(q,bare,3.,.46),b=leaf(q+3.1,bare,4.,.27),c=leaf(q,bare,3.,.15); float field=edge*.75+(a.tone-.5)*1.25+(c.tone-.5)*.6+(broad-.5)*.9; poros=.12;
    float chip=layer==1?smoothstep(.12,.17,field-.02):1.,lip=layer==1?smoothstep(-.02,.12,field)*(1.-chip):0.; vec3 paint=tint*(.58+.62*tone)*(.85+.3*c.tone);
    float rusty=smoothstep(.34,.60,b.tone+.45*(fbm(q*2.3+5.)-.36)+.18*(1.-cavity)),rub=smoothstep(.22,.55,edge+(a.tone-.5)*.35)*(1.-sky*.65);
    vec3 rust=mix(vec3(.060,.024,.012),vec3(.255,.105,.034),b.tone*.7+n31(q*47.)*.45)*(.65+.6*tone),steel=vec3(.20,.205,.21)*(.6+.75*c.tone);
    vec3 iron=mix(steel,rust,rusty); iron=mix(iron,vec3(.42,.41,.39),rub*.8); float mrust=rusty*(1.-rub);
    colour=mix(paint,iron,chip); colour=mix(colour,rust*.8,lip*.85); metal=mix(.0,mix(.92,.08,mrust),chip); rough=mix(.42+.30*c.tone,mix(.34+.25*c.tone,.93,mrust),chip); slope=mix(a.slope*.55+c.slope*.25,b.slope*1.5+c.slope*.4,max(chip,lip)); height=layer==1?-.0007*chip:0.;
    float run=smoothstep(.55,.85,n31(vec3(p.x*21.,p.y*1.1,p.z*21.)))*(1.-smoothstep(.6,.9,abs(up))); colour=mix(colour,vec3(.115,.048,.020),run*.5*smoothstep(.45,.65,broad+.1));
    if (layer==3 && vWear.w>.5) {
      // Many hands polish the exposed bronze. Keep salt and green patina
      // in the pits and darken the socket where the wheel meets its axle.
      float polish=smoothstep(.34,.82,.70*cavity+.22*edge+.36*(a.tone-.5)+.32*(c.tone-.5));
      float salt=smoothstep(.47,.70,b.tone+(1.-cavity)*.22)*(1.-.86*polish);
      vec3 bronze=mix(vec3(.22,.105,.031),vec3(.68,.46,.21),polish)*(.64+.82*c.tone);
      colour=mix(bronze,vec3(.038,.092,.081),salt);
      rough=mix(.73,.22,polish);
      metal=mix(.37,.88,polish);
      slope=mix(b.slope*.66,c.slope*.24,polish);
      // Broad sky reflection on the curved rim, attenuated by its pits.
      vec3 ray=reflect(-normalize(vViewPosition),normalize(vNormal));
      float skyBand=smoothstep(-.16,.48,dot(ray,viewMatrix[1].xyz));
      glowing+=colour*(.09+.47*skyBand+.21*(1.-fresh))*cavity*(.38+.62*polish);
    }
  }
  else if(layer==2){ // Timber, by which way it runs.
    float axis=vWear.w; vec3 g=axis<.25?q.yzx:axis<.75?q.zxy:q.xyz; vec3 long_=vec3(g.x*58.,g.y*58.,g.z*2.6); float ring=n31(long_+4.*n31(g*vec3(9.,9.,.8))),fibre=n31(long_*vec3(2.6,2.6,1.6)),knot=smoothstep(.80,.95,n31(vec3(g.xy*6.,g.z*3.)));
    Leaf a=leaf(q,bare,3.,.5); float each=h31(floor(vec3(g.xy*4.4,1.)+.5)); poros=.8;
    vec3 raw=woodOf==1?mix(vec3(.105,.096,.082),vec3(.265,.240,.198),ring):woodOf==3?mix(vec3(.085,.043,.020),vec3(.235,.130,.062),ring):mix(vec3(.032,.024,.018),vec3(.125,.088,.056),ring); raw*=(.62+.5*each)*(.65+.6*tone)*(.8+.4*fibre);
    colour=mix(raw,raw*.35,knot); rough=.80-.18*float(woodOf==3)+.2*(fibre-.5); height=(ring*.0011+fibre*.0007); slope=a.slope*.35;
    if(woodOf==2){ float field=edge*.8+(a.tone-.5)*1.4+(ring-.5)*.75+(broad-.5)*.7,chip=smoothstep(.14,.22,field); colour=mix(tint*(.62+.55*tone),raw*1.3,chip); rough=mix(.52,.86,chip); height*=mix(.35,1.,chip); height-=.0006*chip; }
    float rub=smoothstep(.2,.6,edge+(ring-.5)*.4); colour=mix(colour,colour*1.7+vec3(.018,.014,.010),rub*.6); colour=mix(colour,vec3(.022,.018,.014),smoothstep(.72,.35,cavity)*.7); }
  else if(layer==4){ // Rope, net, canvas, wool.
    Leaf a=leaf(q,bare,5.,.10); float fold=fbm(q*vec3(7.,3.,7.)); colour=mix(tint,tint*1.5,a.tone)*(.42+.75*tone)*(.70+.5*fold); rough=.93; slope=a.slope*.9; height=fold*.004; poros=1.; colour=mix(colour,colour*1.6+.01,smoothstep(.2,.6,edge)*.5); }
  else if(layer==5){ colour=vec3(.02); rough=.4; float n=fresh; glowing=lampHue[lampOf]*(1.2+n*2.2); }
  else if(layer==6){ // Basalt, and what lives on it.
    Leaf a=leaf(p,bare,2.,1.5),b=leaf(p+2.,bare,0.,.7); poros=.55; colour=mix(vec3(.018,.019,.021),vec3(.090,.088,.085),a.tone*.75+tone*.3)*(.6+.75*broad); rough=.82-.25*a.tone; slope=a.slope*1.25+b.slope*.45; colour=mix(colour,vec3(.13,.125,.115),smoothstep(.18,.5,edge+(b.tone-.5)*.6)*.5);
    float lichen=smoothstep(.60,.70,fbm(p*1.6+11.)+.10*up)*sky*smoothstep(tideMark+.6,tideMark+1.6,p.y); colour=mix(colour,mix(vec3(.23,.205,.09),vec3(.24,.25,.21),step(.5,n31(p*.7)))*(.5+.8*b.tone),lichen*.62);
    float lime=smoothstep(.62,.80,n31(vec3(p.x*2.3,p.y*.4,p.z*2.3))+.18*up)*smoothstep(1.6,3.2,p.y)*sky; colour=mix(colour,vec3(.40,.39,.34),lime*.55); }
  else { // Glass, prisms and ice.
    if(iceOf){ float deep=fbm(q*2.2),web=smoothstep(.045,.0,abs(fbm(q*5.+2.)-.5)),air_=smoothstep(.45,.75,fbm(q*1.1+7.)); colour=mix(vec3(.105,.205,.235),vec3(.42,.52,.54),air_*.75+web*.35)*(.7+.5*deep); rough=.16+.35*air_*tone; height=web*.0012+tone*.004; glowing=colour*.05; poros=0.; }
    else { colour=vec3(.028,.036,.036); metal=.0; rough=.08+.22*smoothstep(.45,.7,tone); float dirt=smoothstep(.42,.7,fbm(p*vec3(5.,2.2,5.))); glowing=lampHue[lampOf]*(.55-.38*dirt)*(.8+.4*tone); colour+=.03*dirt; poros=0.; } }
`
// Weed, barnacles, salt and rain, over whatever is beneath.
export const drench = `
  float weed=air_.y; if(weed>.001){ float hang=fbm(p*vec3(5.,1.6,5.)+2.),clump=smoothstep(.40,.60,hang+.25*(1.-abs(up))*.4),crust=smoothstep(.50,.66,n31(p*19.)*.6+n31(p*7.)*.5); vec3 kelp=mix(vec3(.018,.024,.010),vec3(.070,.075,.024),n31(p*vec3(23.,5.,23.))),shell=mix(vec3(.20,.19,.165),vec3(.36,.345,.31),n31(p*31.));
    colour=mix(colour,shell*(.55+.6*tone),weed*crust*(1.-clump)*.8); colour=mix(colour,kelp,weed*clump*.92); height+=weed*(clump*.010*n31(p*vec3(40.,7.,40.))+crust*(1.-clump)*.008*n31(p*44.)); metal*=1.-weed*.9; rough=mix(rough,.55,weed); poros=mix(poros,.5,weed); }
  float line=smoothstep(.18,.0,abs(p.y-tideMark-.18-.2*(broad-.5)))*(1.-weed); colour=mix(colour,vec3(.42,.42,.39),line*smoothstep(.40,.62,tone)*.35);
  float wet=air_.x*smoothstep(.15,.95,cavity+.35)*(1.-.25*tone); if(up<-.35) wet*=.45;
  // Water running down a wall catches the light in moving threads.
  float steep=1.-smoothstep(.35,.75,abs(up)); if(steep>.01&&air_.z>.5){ float lane=n31(vec3(p.x*13.,p.y*.55,p.z*13.)); float run=smoothstep(.58,.80,lane),drop=n31(vec3(p.x*24.,p.y*3.2+now*2.6+lane*9.,p.z*24.)); wet=max(wet,run*steep); height+=run*steep*drop*.0016*storm; }
  // Water lies in what is level.
  if(up>.75&&air_.z>.5){ float pool=smoothstep(.52,.64,fbm(p*1.9+5.)+.10*(1.-cavity)); wet=max(wet,pool); rough=mix(rough,.10,pool*.8); }
  colour*=mix(1.,.50,wet*poros); rough=mix(rough,mix(.30,.16,wet),wet*.85); wetness=wet;
`
const paletteSize = 32
export const lampHue = { value: Array.from({ length: paletteSize }, () => new T.Vector3()) }
// One material for every sculpted piece: which layer, which finish and which
// lamp come with the points and the piece.
export function sculpted({ batched = true, ...o } = {}) {
  const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: .9, metalness: 0, ...o })
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, hall, grain, { lampHue })
    s.vertexShader = wearing + '\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 gp=vec4(transformed,1.); vec3 gn=normal; mat3 turn=mat3(1.);
      #ifdef USE_BATCHING
        gp=batchingMatrix*gp; turn=mat3(batchingMatrix);
      #endif
      vec4 own=vec4(1.); 
      #ifdef USE_BATCHING_COLOR
        own=vColor; 
      #endif
      vCode=int(own.a+.5); gn=turn*(gn/vec3(dot(turn[0],turn[0]),dot(turn[1],turn[1]),dot(turn[2],turn[2]))); vGround=(modelMatrix*gp).xyz; vUp=normalize(mat3(modelMatrix)*gn); vAt=transformed; vBare=normal; vWear=vec4(wear.x,wear.y*2.-1.,wear.z*255.,wear.w); }`)
    s.fragmentShader = `varying vec3 vAt,vGround,vBare,vUp; varying vec4 vWear; flat varying int vCode; uniform vec3 lampHue[${paletteSize}]; float cavity,rough_,metal_,height_,wetness; vec3 slope_,glow_;\n` + reach + fast + s.fragmentShader
      .replace('#include <color_fragment>', `
        { vec3 q=vAt,p=vGround,bare=normalize(vBare),tint=vColor.rgb,colour=vec3(.2),glowing=vec3(0.); float up=normalize(vUp).y,rough=.9,metal=0.,height=0.,poros=.7; cavity=vWear.x; int layer=int(vWear.z+.5),lampOf=vCode%32,stoneOf=(vCode/32)%8,woodOf=(vCode/256)%8; bool iceOf=stoneOf==4; float stoneSeed=3.,fresh=max(0.,dot(normalize(vNormal),normalize(vViewPosition)));
          vec3 air_=weatherAt(p,normalize(vUp),fbm(p*.9+1.)); float sky=air_.z; ${recipes}
          colour=mix(colour,vec3(.020,.017,.014),smoothstep(.78,.25,cavity+(tone-.5)*.3)*.75);
          ${drench}
          diffuseColor.rgb=max(colour,vec3(.003)); rough_=clamp(rough,.07,1.); metal_=clamp(metal,0.,1.); height_=height; slope_=slope; glow_=glowing; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rough_;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metal_;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=bump(-vViewPosition,normal,height_,1.,faceDirection); normal=dent(-vViewPosition,normal,vAt,slope_,faceDirection);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=glow_;')
      .replace('#include <aomap_fragment>', shade).replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a=1.;')
  }
  m.customProgramCacheKey = () => 'breakwater-kit'; return m
}
// What is enclosed gets less of the light from all round, and shines less.
export const shade = `{ float shade=clamp(cavity,0.,1.); reflectedLight.indirectDiffuse*=shade; reflectedLight.indirectSpecular*=clamp(pow(saturate(dot(normal,normalize(vViewPosition)))+shade,exp2(-16.*material.roughness-1.))-1.+shade,0.,1.); reflectedLight.directDiffuse*=mix(.55,1.,shade); float most=max(reflectedLight.directSpecular.r,max(reflectedLight.directSpecular.g,reflectedLight.directSpecular.b)); reflectedLight.directSpecular*=mix(.4,1.,shade)/(1.+.6*most); }`
