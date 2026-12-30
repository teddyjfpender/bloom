// Physically based surfaces for sculpted parts. The forge bakes two numbers per
// vertex: how enclosed it is (grime settles) and how exposed (paint wears off).
import * as T from 'three'
import { bask } from './glow.js'
export const noise = `
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n31(vec3 p){p=vec3(p.x*.8-p.z*.6,p.y,p.x*.6+p.z*.8);p=vec3(p.x*.8-p.y*.6,p.x*.6+p.y*.8,p.z);vec3 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){return n31(p)*.5+n31(p*2.03+7.1)*.27+n31(p*4.1+3.7)*.15+n31(p*8.3+1.9)*.08;}
vec3 bump(vec3 at,vec3 n,float h,float k,float side){vec3 dx=dFdx(at),dy=dFdy(at),r1=cross(dy,n),r2=cross(n,dx);float det=dot(dx,r1)*side;vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);return normalize(abs(det)*n-k*g);}
`
// The same functions for large surfaces, read from a small block of random
// numbers instead of worked out: one texture read where the sums took forty.
const blockSize = 64, specks = (() => { const d = new Uint8Array(blockSize ** 3); let q = 77; for (let i = 0; i < d.length; i++) d[i] = (q = q * 16807 % 2147483647) >> 7; const t = new T.Data3DTexture(d, blockSize, blockSize, blockSize); t.format = T.RedFormat; t.minFilter = t.magFilter = T.LinearFilter; t.wrapS = t.wrapT = t.wrapR = T.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t })()
// Fine grain: eight seamless sheets made in Blood (forge/grain.blood), each
// with two slopes, how proud a point stands of its neighbours, and tone.
export const sheets = { hewn: 0, course: 1, rock: 2, plate: 3, cast: 4, weave: 5, paved: 6, crazed: 7 }, sheetSize = 512
const blankSheets = new T.DataArrayTexture(new Uint8Array(32).fill(128), 1, 1, 8); blankSheets.needsUpdate = true
export const grain = { specks: { value: specks }, leaves: { value: blankSheets } }
export function layGrain(list) {
  const all = new Uint8Array(sheetSize * sheetSize * 4 * list.length); list.forEach((d, i) => all.set(d, i * sheetSize * sheetSize * 4))
  const t = new T.DataArrayTexture(all, sheetSize, sheetSize, list.length); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; grain.leaves.value = t
}
const cheap = noise.replace(/float n31.*\n/, `uniform highp sampler3D specks; uniform mediump sampler2DArray leaves;
float n31(vec3 p){p=vec3(p.x*.8-p.z*.6,p.y,p.x*.6+p.z*.8);p=vec3(p.x*.8-p.y*.6,p.x*.6+p.y*.8,p.z);vec3 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return texture(specks,(i+f+.5)/${blockSize}.).r;}
`)
export const fast = cheap + `
// Lays a sheet on all three sides of a shape and blends where they meet.
// The picture is rebuilt finer than it is drawn, so the sheets are read finer too.
// slope is the gradient of the height, so it adds to anything else that dents.
struct Leaf { vec3 slope; float proud,tone; };
Leaf leaf(vec3 q,vec3 n,float k,float tile){ vec3 w=abs(n); w*=w; w*=w; w/=w.x+w.y+w.z; vec3 p=q/tile,dx=dFdx(p)*.66,dy=dFdy(p)*.66; Leaf o=Leaf(vec3(0.),0.,0.); float sum=0.;
  if(w.x>.06){ vec4 a=textureGrad(leaves,vec3(p.zy,k),dx.zy,dy.zy); o.slope+=w.x*vec3(0.,a.g-.502,a.r-.502); o.proud+=w.x*a.b; o.tone+=w.x*a.a; sum+=w.x; }
  if(w.y>.06){ vec4 a=textureGrad(leaves,vec3(p.xz,k),dx.xz,dy.xz); o.slope+=w.y*vec3(a.r-.502,0.,a.g-.502); o.proud+=w.y*a.b; o.tone+=w.y*a.a; sum+=w.y; }
  if(w.z>.06){ vec4 a=textureGrad(leaves,vec3(p.xy,k),dx.xy,dy.xy); o.slope+=w.z*vec3(a.r-.502,a.g-.502,0.); o.proud+=w.z*a.b; o.tone+=w.z*a.a; sum+=w.z; }
  o.slope*=2./sum; o.proud/=sum; o.tone/=sum; return o; }
// Turns a normal by a slope given in the space of q, wherever q has been moved to.
vec3 dent(vec3 at,vec3 n,vec3 q,vec3 slope,float side){vec3 dx=dFdx(at),dy=dFdy(at),r1=cross(dy,n),r2=cross(n,dx);float det=dot(dx,r1)*side;vec3 g=sign(det)*(dot(slope,dFdx(q))*r1+dot(slope,dFdy(q))*r2);return normalize(abs(det)*n-g);}
`
// Each recipe edits colour, rough, metal, a height in metres, and slope: how the
// height changes along each axis of q, which holds up close where height cannot.
const recipes = {
  plate: `
    // Enamel over beaten iron: it wears off edges, flakes in patches and is scored by blades.
    Leaf a=leaf(q,bare,3.,.5),b=leaf(q+3.1,bare,3.,.17),c=leaf(q,bare,4.,.31); float tone=fbm(q*3.1),zone=fbm(q*4.7+6.),hit=max(0.,a.proud-.53)+max(0.,b.proud-.53);
    colour*=(.50+.80*tone)*(.78+.5*b.tone)*1.12; colour=mix(colour,colour*vec3(.62,.72,.86),smoothstep(.45,.75,fbm(q*1.7+3.))*.6); rough+=(b.tone-.5)*.34+(tone-.5)*.35; slope=a.slope*2.6+b.slope*1.1;
    float run=n31(vec3(q.x*60.,q.y*3.5,q.z*60.)); colour*=1.-.50*wear*smoothstep(.52,.85,run)*smoothstep(.35,.7,tone);
    float field=edge*1.05+(a.tone-.5)*1.5+(b.tone-.5)*.75+(wear-.75)*.5+.26,chip=smoothstep(.44,.52,field+.22*smoothstep(.45,.62,zone)),lip=smoothstep(.34,.44,field+.22*smoothstep(.45,.62,zone))*(1.-chip);
    colour=mix(colour,colour*.34+vec3(.010,.007,.006),lip*.85);
    float rust=smoothstep(.42,.62,c.tone+.25*(1.-cavity))*chip*(1.-smoothstep(.25,.7,edge)); vec3 iron=mix(vec3(.34,.33,.33)*(.55+.9*b.tone),vec3(.150,.062,.026)*(.5+c.tone),rust);
    colour=mix(colour,iron,chip); metal=mix(metal,1.-.85*rust,chip); rough=mix(rough,mix(.30+.30*b.tone,.88,rust),chip); slope=mix(slope,b.slope*.8+c.slope*1.4,chip*.8);
    // A blade's score goes through to bright steel.
    float score=smoothstep(.62,.80,a.tone)*smoothstep(.10,.32,length(a.slope))*wear; colour=mix(colour,vec3(.46,.45,.44),score*.75); metal=mix(metal,1.,score*.8); rough=mix(rough,.34,score*.7);`,
  trim: `
    // Gilded bronze: rubbed bright where hands and blows reach, green-black where they do not.
    Leaf a=leaf(q,bare,4.,.36),b=leaf(q+1.7,bare,3.,.21); float tone=fbm(q*5.); colour*=.66+.5*tone+.30*(a.tone-.5); rough+=(a.tone-.45)*.42+(b.tone-.5)*.25; slope=a.slope*1.1+b.slope*.55;
    float rub=smoothstep(.10,.50,edge+(a.tone-.5)*.5); colour=mix(colour,colour*1.55+vec3(.06,.045,.02),rub*wear); rough=mix(rough,.20+.16*b.tone,rub*wear);
    float patina=smoothstep(.46,.70,a.tone*.6+fbm(q*9.+4.)*.5+.30*(1.-cavity))*(1.-rub)*wear; colour=mix(colour,colour*.30+vec3(.008,.017,.014),patina*.80); rough=mix(rough,.86,patina*.85); metal=mix(metal,.35,patina*.85);`,
  steel: `
    Leaf a=leaf(q,bare,3.,.42),b=leaf(q+.7,bare,4.,.24); float tone=fbm(q*6.),grain=n31(vec3(q.x*160.,q.y*160.,q.z*9.)); colour*=.52+.55*tone+.35*(b.tone-.4); rough+=(grain-.5)*.16+(b.tone-.5)*.40; slope=a.slope*.9+b.slope*.9;
    float rub=smoothstep(.10,.5,edge+(a.tone-.5)*.3); colour=mix(colour,vec3(.66,.65,.63),rub*.75); rough=mix(rough,.19,rub*.75);
    float score=smoothstep(.60,.78,a.tone)*smoothstep(.10,.30,length(a.slope)); colour=mix(colour,vec3(.6),score*.6); rough=mix(rough,.24,score*.6);
    float heat=smoothstep(.55,.85,fbm(q*4.+11.))*wear,rust=smoothstep(.58,.76,b.tone+.3*(1.-cavity))*wear*(1.-rub); colour=mix(colour,colour*vec3(.62,.46,.36),heat*.6); colour=mix(colour,vec3(.13,.052,.022),rust*.75); metal*=1.-.8*rust; rough=mix(rough+heat*.2,.9,rust);`,
  under: `
    Leaf a=leaf(q,bare,5.,.05),b=leaf(q,bare,4.,.3); float tone=fbm(q*8.); colour*=.55+.6*tone+.35*(b.tone-.5); rough+=(tone-.5)*.25+(b.tone-.5)*.3; slope=b.slope*.8+a.slope*.35; colour=mix(colour,colour*1.8+.012,smoothstep(.15,.6,edge)*.6);`,
  bone: `
    Leaf a=leaf(q,bare,7.,.34); float tone=fbm(q*9.); colour*=(.60+.45*tone)*(.55+.80*a.tone); colour=mix(colour,colour*vec3(.36,.27,.18),smoothstep(.40,.12,a.tone)*wear); rough+=(tone-.5)*.2-.25*smoothstep(.2,.6,edge); slope=a.slope*.85;
    // Bones the size of trees: split along the grain, streaked by rain, and overgrown from the ground up.
    if(laid>.5){ float run=n31(vec3(q.x*3.4,q.y*.38,q.z*3.4)),low=smoothstep(5.,.4,vGround.y+3.*(fbm(q*1.1)-.5)),split_=1.-smoothstep(.0,.045,abs(fbm(q*vec3(2.2,.5,2.2)+4.)-.5)); colour*=.62+.7*fbm(q*.8+5.); colour=mix(colour,colour*vec3(.34,.30,.24),smoothstep(.46,.70,run)*.85); colour*=1.-.75*split_; height-=split_*.03; float grown_=low*smoothstep(.36,.58,fbm(q*1.7+9.)); colour=mix(colour,vec3(.026,.050,.044)*(.5+1.2*tone),grown_*.9); rough=mix(rough,.55,grown_); }`,
  cloth: `
    Leaf a=leaf(q,bare,5.,.075); float tone=fbm(q*7.),fade=fbm(q*2.3+9.); colour*=(.40+.62*tone)*(.55+.85*a.tone); colour=mix(colour,colour*1.5+.012,smoothstep(.2,.7,edge)*fade); height=tone*.0012; slope=a.slope*.75; colour=mix(colour,colour*.25+.006,smoothstep(.45,.75,fbm(q*4.+3.))*wear*.85);`,
  char: `
    float tone=fbm(q*7.),fibre=n31(vec3(q.x*70.,q.y*7.,q.z*70.)); colour*=.45+.95*tone; colour=mix(colour,vec3(.30,.27,.25),smoothstep(.2,.7,edge)*.35*fibre); rough+=(tone-.5)*.1; height=fibre*.0022+tone*.004;`,
  // The Cinderkin are one mesh: vLayer says what each vertex is made of. Fine
  // grain fades out before it is smaller than a pixel, so nothing shimmers.
  kin: `
    float px=length(fwidth(q)),tone=fbm(q*8.),close=smoothstep(.0075,.0035,px),fine=px<.006?mix(.5,n31(q*170.),smoothstep(.006,.0015,px)):.5,mid=n31(q*46.),grime=.62+.76*dice(vSeed,41.);
    if(vLayer<.5){
      // Burnt cloth: ash lies along the folds, soot fills them, threads stand out up close.
      float thread=smoothstep(.0028,.0009,px)*(sin(q.y*1500.)*sin((q.x+q.z)*1300.)),crease=1.-abs(2.*n31(q*vec3(24.,15.,24.)+2.*tone)-1.),stain=fbm(q*4.3+2.);
      colour=dye*mix(vec3(.72,.78,.88),vec3(1.16,1.02,.86),dice(vSeed,42.))*(.55+.95*tone)*(.80+.40*fine)*(close>0.?mix(1.,.82+.36*n31(q*vec3(95.,14.,95.)),close):1.);
      colour=mix(colour,vec3(.040,.030,.026),smoothstep(.44,.70,stain*grime+.10)*.80); float ash=smoothstep(.06,.62,edge*.9+.42*up*(.4+tone)+(mid-.5)*.7);
      colour=mix(colour,vec3(.40,.385,.365)*(.8+.4*fine),ash*mix(.20,.55,smoothstep(.0065,.0018,px))); colour*=1.+.10*thread; colour=mix(colour,vec3(.012,.008,.007),smoothstep(.0,.45,burnt)); rough=.95; height=crease*crease*.0040+(close>0.?close*(1.-abs(2.*n31(q*vec3(62.,40.,62.)+tone)-1.)):0.)*.0013+tone*.003+thread*.00022;
      if(gilt>.9&&vBone>16.5&&vBone<17.5){ vec2 g=vec2(q.x-vShift.x,q.y-vShift.y); float x=abs(g.x),lace=max(smoothstep(.0045,.002,abs(x-.052)),smoothstep(.0045,.002,abs(x-.062))),knot=smoothstep(.006,.002,abs(abs(fract(g.y*9.)-.5)*.10+x*.9-.036))*step(x,.05); float thread_=max(lace,knot)*(1.-burnt)*(.35+.65*smoothstep(.62,.45,stain)); colour=mix(colour,vec3(.62,.42,.15)*(.7+.5*fine),thread_); metal=mix(metal,.75,thread_); rough=mix(rough,.42,thread_); }
      if(mail>.5){ vec2 r=vec2((q.x+q.z)*88.,q.y*88.); r.x+=.5*floor(mod(r.y,2.)); float ring=abs(length(fract(r)-.5)-.33),near=smoothstep(.0085,.0025,px); ring=smoothstep(.17,.05,ring); vec3 iron=mix(vec3(.17,.165,.16),vec3(.16,.070,.032),smoothstep(.42,.68,stain)); colour=iron*mix(.62,mix(.16,1.25,ring),near)*(.7+.5*tone); colour=mix(colour,vec3(.48,.46,.43),smoothstep(.05,.6,edge)*.5); metal=.75; rough=.44+.30*tone; height=ring*near*.0016+tone*.002; }
      wear=.38; }
    else if(vLayer<2.5&&alien>.5){
      // Wet shell: ringed, oily, with ridges worn to a dull horn.
      float ring=.5+.5*sin(q.y*140.+5.*tone+20.*q.x),scale=1.-abs(2.*n31(q*vec3(58.,30.,58.))-1.),slime=fbm(q*vec3(16.,5.,16.)+3.),face=abs(dot(normalize(vNormal),normalize(vViewPosition)));
      colour=mix(vec3(.012,.026,.034),vec3(.030,.070,.070),tone); colour=mix(colour,vec3(.055,.022,.060),smoothstep(.48,.72,fbm(q*5.+9.))*.8); colour+=mix(vec3(.02,.09,.10),vec3(.10,.03,.12),face)*.35*pow(1.-face,1.5);
      colour=mix(colour,vec3(.20,.21,.165),smoothstep(.16,.75,edge+(mid-.5)*.4)*.75); rough=mix(.46,.17,smoothstep(.46,.60,slime)); metal=.12; height=ring*.0007+scale*scale*.0016*smoothstep(.006,.002,px)+slime*.0024; wear=.75;
      // Dead, the light goes out of it: the slime dries in patches, the skin
      // sinks to livid purple and black, and its own cold blood dries on it.
      if(vDead>.01){ float pool_=smoothstep(.44,.62,fbm(q*9.+21.)),vein=smoothstep(.05,.0,abs(fbm(q*17.+6.)-.5)); vec3 flesh=mix(vec3(.050,.030,.040),vec3(.012,.014,.018),pool_)*(.45+1.1*tone); flesh=mix(flesh,vec3(.014,.050,.044),vein*.6); flesh+=vec3(.060,.055,.045)*smoothstep(.45,.95,edge)*(.4+mid);
        colour=mix(colour,flesh,vDead*.92); rough=mix(rough,mix(.82,.34,smoothstep(.56,.68,slime)),vDead); metal*=1.-vDead; height+=(tone*.004-vein*.0016)*vDead; } }
    else if(vLayer<2.5){
      // Charred skin pulled over sinew: a dull crust split by raw, wet lines.
      float strand=n31(vec3(q.x*95.,q.y*8.,q.z*95.)),crust=smoothstep(.40,.60,fbm(q*13.+5.)),split=smoothstep(.055,.0,abs(fbm(q*10.+1.)-.5));
      colour=hide*(.55+1.0*tone)*(.75+.5*strand); colour=mix(colour,vec3(.050,.045,.043),crust*.80*min(1.,grime)); colour=mix(colour,vec3(.19,.058,.040),split*(1.-crust)*.7);
      colour=mix(colour,vec3(.33,.225,.165),smoothstep(.18,.75,edge)*.50*(.4+strand)); rough=mix(.50,.86,crust)-.22*split; height=strand*.0022+crust*.0030-split*.0022+fine*.0004; wear=.6; }
    else if(vLayer<3.5){
      float pit=smoothstep(.52,.75,n31(q*62.)),rust=smoothstep(.47,.64,fbm(q*11.+3.)+(.75-cavity)*.22),rub=smoothstep(.22,.85,edge+(mid-.5)*.75),run=smoothstep(.50,.80,n31(vec3(q.x*52.,q.y*5.,q.z*52.)));
      colour=mix(vec3(.205,.215,.235),vec3(.52,.36,.14),gilt*smoothstep(.40,.56,fbm(q*7.+8.)))*(.45+.9*tone); metal=.92; rough=.36+.30*tone+(fine-.5)*.2;
      colour=mix(colour,mix(vec3(.20,.074,.026),vec3(.085,.034,.018),mid),rust*(.88-.30*gilt)); metal=mix(metal,.12,rust*(.9-.4*gilt)); rough=mix(rough,.90,rust*(1.-.5*gilt)); colour=mix(colour,vec3(.12,.050,.024),run*.28*(1.-rub)); { float scratch=smoothstep(.965,.99,1.-abs(n31(vec3(q.x*9.+q.y*31.,q.y*4.,q.z*13.))-.5)*2.); colour=mix(colour,vec3(.55,.53,.50),scratch*.5*(1.-rust)); }
      colour=mix(colour,mix(vec3(.64,.60,.55),vec3(.86,.62,.27),gilt),rub*.85); metal=mix(metal,1.,rub); rough=mix(rough,.24,rub); height=fine*.0004-pit*.0013-rust*.0007; wear=.7; }
    else if(vLayer<4.5){
      float crack=(1.-smoothstep(.0,.022,abs(fbm(q*16.+2.)-.5)))*smoothstep(.50,.62,fbm(q*5.+4.)),stain=smoothstep(.44,.66,fbm(q*7.+9.)),grainy=n31(vec3(q.x*120.,q.y*14.,q.z*120.)); colour=vec3(.62,.52,.385)*(.62+.55*tone)*(.90+.2*grainy);
      colour=mix(colour,vec3(.115,.070,.042),max(crack*.75,stain*.80*min(1.,grime))); colour=mix(colour,vec3(.74,.66,.52),smoothstep(.20,.75,edge)*.45); rough=.48+.30*tone; height=tone*.0008-crack*.0011+grainy*.0003; wear=.85; if(mail>.5&&vBone>10.5&&vBone<11.5){ colour=vec3(.235,.225,.215)*(.50+.75*tone)*(.75+.5*mid); colour=mix(colour,vec3(.36,.345,.32),smoothstep(.15,.7,edge)*.6); colour=mix(colour,vec3(.050,.042,.038),max(crack*.8,smoothstep(.50,.72,n31(vec3(q.x*18.,q.y*2.2,q.z*18.)))*.6)); rough=.9; height=mid*.0022+tone*.004-crack*.003; } colour*=1.-.72*vHood; rough+=.2*vHood;
      if(alien>.5){ float tip=smoothstep(.15,.85,edge); colour=mix(vec3(.50,.52,.43),vec3(.050,.070,.066),smoothstep(.30,.72,fbm(q*vec3(9.,5.,9.))+.15-.35*tip)*(vBone==2.||vBone>15.5&&vBone!=17.&&vBone!=18.?.35:1.)); colour*=.65+.6*tone; rough=.20+.18*tone; colour*=1.-vDead*.72*(.55+.45*smoothstep(.35,.6,fbm(q*12.+4.))); rough=mix(rough,.72,vDead); } }
    else if(vLayer<5.5){ colour=vec3(.03,.012,.006); rough=.9; }
    else { float net=smoothstep(.045,.0,abs(fbm(q*13.)-.5)); colour=mix(vec3(.060,.110,.100),vec3(.13,.030,.045),max(net,smoothstep(.45,.70,tone)*.5))*(.6+.7*tone); rough=.16+.2*tone; height=net*.0016; wear=.3; colour*=1.-.7*vDead; rough=mix(rough,.6,vDead); }`,
  stone: `
    // Dressed stone. Long walls are laid in courses; carving is left as it was cut.
    float broad=fbm(q*.55),mid=fbm(q*3.1+2.),side_=1.-smoothstep(.55,.80,abs(bare.y)); Leaf a=leaf(q,bare,0.,1.6); float laid_=laid*side_;
    colour*=mix(.42,1.08,smoothstep(.34,.70,a.tone))*(.62+.80*broad)*(.70+.58*mid)*1.12; colour=mix(colour,colour*vec3(.70,.78,.88),smoothstep(.42,.70,fbm(q*.9+8.))*.7); colour=mix(colour,colour*vec3(1.16,.96,.74),smoothstep(.5,.72,fbm(q*1.3+17.))*.8); rough+=(a.tone-.5)*.30; slope=a.slope*1.25*(1.-.45*laid_);
    if(laid_>.02){ Leaf c=leaf(q,vec3(bare.x,0.,bare.z)+1e-3,1.,3.2); float block_=c.tone; colour*=mix(1.,.42+1.10*block_,laid_); colour=mix(colour,colour*vec3(1.10,.98,.84),laid_*smoothstep(.45,.7,block_)); slope+=c.slope*1.5*laid_; cavity*=mix(1.,smoothstep(.02,.42,c.proud)*.45+.55,laid_); }
    // Worn arrises: broken, pale and rough where the shape turns sharply.
    float broken=smoothstep(.16,.34,edge+(a.tone-.55)*.7+(mid-.5)*.8); if(broken>.01){ Leaf r=leaf(q,bare,2.,.62); colour=mix(colour,colour*(1.10+.75*(r.tone-.35))+.016,broken*.8); slope=mix(slope,r.slope*1.15+a.slope*.4,broken*.85); rough=mix(rough,.95,broken); }
    // Soot gathers in hollows, rain runs down from ledges and leaves a wet shine.
    float run=n31(vec3(q.x*4.3,q.y*.33,q.z*4.3)),drip=smoothstep(.50,.74,run+.14*(mid-.5))*side_; colour*=1.-.48*drip; rough=mix(rough,.42+.25*a.tone,drip*.75);
    colour*=.34+.80*smoothstep(.36,.56,a.proud);
    float moss=smoothstep(-.2,.7,up)*smoothstep(.66,.38,a.proud+.2*mid); if(moss>.002) moss*=smoothstep(.50,.72,fbm(q*1.7+5.)); colour=mix(colour,moss_*(.35+1.1*a.tone),moss*.75); rough=mix(rough,.96,moss*.7);`,
  flesh: `
    Leaf a=leaf(q,bare,7.,.9),b=leaf(q,bare,4.,.42); float tone=fbm(q*3.),cell=n31(q*24.); colour*=(.50+.7*tone)*(.55+.8*a.tone); colour=mix(colour,colour*vec3(1.5,.9,1.2),smoothstep(.55,.8,cell)*.6); rough+=(cell-.5)*.30+(b.tone-.5)*.4; slope=a.slope*.55+b.slope*1.2; colour=mix(colour,colour*1.6,smoothstep(.1,.6,edge)*.5);`
}
// Building a shader is most of a first visit's wait, so whatever the suit is made
// of shares one, and a number says which recipe to follow.
const suit = ['plate', 'trim', 'steel', 'under', 'bone'], shared = suit.map((k, i) => `${i ? 'else ' : ''}if(sort==${i}){${recipes[k]} }`).join('\n')
const clock = { value: 0 }, moss = { value: new T.Color(0x20332c) }
export const surfaceClock = clock, mossTint = moss.value
// Things that may stand between the camera and the fighter thin to a screen of
// dots there: pillars and the four great blocks as a whole (see posts and sides
// in lookout.js), chains and lamps where
// they cross the line or hang against the lens. Both keep their foot, so you
// can still see what you would walk into. Only what needs it pays for it.
// The dots move about on every frame, so the frames before fill the gaps and
// what is left is a haze and not a pattern.
export const jog = { value: new T.Vector2() }
export const parting = { jog, posts: { value: Array.from({ length: 5 }, () => new T.Vector3()) }, sides: { value: Array.from({ length: 4 }, () => new T.Vector4()) }, gone: { value: [0, 0, 0, 0] }, hero: { value: new T.Vector3() } }
const between = 'float front=vViewPosition.z,off=length((-vViewPosition.xy/front-hero.xy)*vec2(1.,.72))*hero.z,'
const dots = 'if(k>0.){ vec2 c=floor(mod(gl_FragCoord.xy+jog,4.)),d=floor(c*.5),e=mod(c,2.); if((4.*mod(2.*e.x+3.*e.y,4.)+mod(2.*d.x+3.*d.y,4.)+.5)/16.<k) discard; }'
export const thinned = `if(hero.z>0.){ ${between}k=max(smoothstep(2.7,1.4,front),smoothstep(1.7,.9,off)*smoothstep(.5,1.3,hero.z-front));
  for(int i=0;i<5;i++) if(posts[i].z>0.&&distance(posts[i].xy,vGround.xz)<1.7) k=max(k,posts[i].z);
  for(int i=0;i<4;i++) if(gone[i]>0.&&all(lessThan(abs(vGround.xz-sides[i].xy),sides[i].zw))) k=max(k,gone[i]); k*=smoothstep(.70,1.15,vGround.y);
  ${dots} }`
// A banner is one great sheet, so it starts to go from further off.
export const frayed = `if(hero.z>0.){ ${between}k=max(smoothstep(4.6,2.6,front),smoothstep(1.7,.9,off)*smoothstep(.5,1.3,hero.z-front)); ${dots} }`
export function parts(m, how = thinned) {
  const first = m.onBeforeCompile, key = m.customProgramCacheKey()
  m.onBeforeCompile = (s, r) => { first.call(m, s, r); Object.assign(s.uniforms, parting); s.fragmentShader = 'uniform vec3 posts[5],hero; uniform vec4 sides[4]; uniform float gone[4]; uniform vec2 jog;\n' + s.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + how) }
  m.customProgramCacheKey = () => 'parts ' + key; return m
}
export function surface(kind, { color, roughness, metalness = 0, wear = .5, dust = 0, laid = 0, side = T.FrontSide, aim = 1, ...rest }) {
  const m = new T.MeshStandardMaterial({ color, roughness, metalness, side, ...rest })
  const sort = suit.indexOf(kind), own = { sort: { value: sort }, worn: { value: wear }, dusty: { value: dust }, laid: { value: laid }, clock, moss_: moss, ...grain }
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, own); const wide = kind === 'stone' || kind === 'flesh'
    s.vertexShader = 'attribute vec2 wear; varying vec2 vWear; varying vec3 vAt,vGround,vUp,vBare;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vWear=vec2(wear.x,wear.y*2.-1.); vec4 gp=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        gp=instanceMatrix*gp;
      #endif
      vec3 gn=objectNormal;
      #ifdef USE_INSTANCING
        gn=mat3(instanceMatrix)*gn;
      #endif
      vGround=(modelMatrix*gp).xyz; vUp=normalize(mat3(modelMatrix)*gn);
      vAt=${wide ? 'vGround' : 'position'}; vBare=${wide ? 'vUp' : 'normal'};`)
    s.fragmentShader = 'varying vec2 vWear; varying vec3 vAt,vGround,vUp,vBare; uniform int sort; uniform float worn,dusty,clock,laid; uniform vec3 moss_; float cavity,rough_,metal_,height_; vec3 slope_;\n' + fast + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 q=vAt,bare=normalize(vBare),slope=vec3(0.),colour=diffuseColor.rgb; float edge=vWear.y,wear=worn,rough=roughness,metal=metalness,height=0.,up=normalize(vUp).y; cavity=vWear.x;
        ${sort < 0 ? recipes[kind] : shared}
        float soil=0.; if(cavity<.98) soil=smoothstep(.80,.30,cavity+(fbm(q*11.)-.5)*.35)*(.35+.65*wear); colour=mix(colour,vec3(.020,.015,.012),soil*.82); rough=mix(rough,.92,soil*.8); metal*=1.-soil*.8;
        float settle=dusty*clamp(smoothstep(.75,.0,vGround.y)*.85+max(0.,up)*.22,0.,1.); if(settle>.002) settle*=smoothstep(.25,.65,fbm(q*6.)+.15); colour=mix(colour,vec3(.105,.090,.080),settle); rough=mix(rough,.96,settle); metal*=1.-settle;
        diffuseColor.rgb=colour; rough_=clamp(rough,.08,1.); metal_=clamp(metal,0.,1.); height_=height; slope_=slope; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rough_;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metal_;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=bump(-vViewPosition,normal,height_,1.,faceDirection); normal=dent(-vViewPosition,normal,vAt,slope_,faceDirection);')
      .replace('#include <aomap_fragment>', `float shade=clamp(cavity,0.,1.); reflectedLight.indirectDiffuse*=shade; reflectedLight.indirectSpecular*=clamp(pow(saturate(dot(normal,normalize(vViewPosition)))+shade,exp2(-16.*material.roughness-1.))-1.+shade,0.,1.); reflectedLight.directDiffuse*=mix(.55,1.,shade); reflectedLight.directSpecular*=mix(.4,1.,shade);`)
    bask(s, 'vGround', { lift: kind === 'kin' ? 1.7 : wide ? 1 : 1.45 })
  }
  m.customProgramCacheKey = () => 'forge-' + (sort < 0 ? kind : 'suit')
  m.userData.own = own
  return m
}
