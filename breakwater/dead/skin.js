// The one material every body is drawn with: wet cloth, weed, drowned skin, iron
// and copper, bone and shell, eyes and lamps, membrane and hair. Which of them a
// point is comes with the point; whose body it is comes from the row it is drawn from.
import * as T from 'three'
import { trackBody } from '../view/motion.js'
import { fast, grain } from '../place/surface.js'
import { reach } from '../place/glow.js'
export const WIDE = 104
// Keep the actor, shadows and motion vectors within the WebGL 2 minimum
// varying budget. The cut plane and its eye ray are only needed on a stump.
const vary = 'varying float vCut; flat varying float vFade,vPart,vBlend; varying float vCav,vEdge,vLit,vUp; varying vec3 vOwn,vAt,vBare; flat varying ivec3 vWho;'
const vertex = `attribute vec4 made; attribute vec2 wear; attribute vec2 pick; uniform highp sampler2D bones; ${vary}
  int row; vec4 texel(int x){ return texelFetch(bones,ivec2(x,row),0); }
  bool worn(int b){ vec4 l=texel(92); int half_=int(b<24?l.x:l.y); return ((half_>>(b<24?b:b-24))&1)==1; }
  // The Slip uses 11, 17 and 18 for one continuous tail. Sample the
  // adjoining frame in its own bind space. Both pieces have identical
  // weights and tangents wherever their surfaces overlap.
  int adjacent;
  float influence;
  vec3 restOffset;
  void joint(int b,vec3 p){
    float actor=texel(88).x;
    influence=0.; adjacent=0; restOffset=vec3(0.);
    if(actor==1.){
      if(b==11||b==17||b==18){
        bool tip=p.y<-.15;
        if((b==11&&!tip)||(b==18&&tip)) return;
        adjacent=4*(tip?(b==11?17:18):(b==17?11:17));
        restOffset.y=tip?.30:-.30;
        influence=smoothstep(-.15,.15,tip?(-p.y-.30):p.y);
      }else if(b>=3&&b<=10&&made.y==2.){
        bool upper=(b&1)==1;
        float length_=b<7?.30:.37;
        adjacent=4*(b+(upper?1:-1));
        restOffset.y=upper?length_:-length_;
        influence=.67*smoothstep(-.082,.082,upper?(-p.y-length_):p.y);
      }
    }else if((actor==0.||actor==2.)&&(b==11||b==20)){
      // Root the upper locks in the back of the head and keep the
      // lower locks tied to the ends, even on a sharp turn.
      adjacent=4*(b==11?2:11);
      restOffset=b==11?vec3(0.,.20,-.055):vec3(0.,-.17,0.);
      influence=smoothstep(-.096,.0,p.y);
    }else if(actor!=5.&&actor!=7.&&(made.y==0.||made.y==2.)){
      // Let the low side of each trouser seat follow its thigh. Keep the
      // belt on the pelvis and fade back to the femur below the hip fold.
      float width=(actor==3.||actor==4.)?.135:.092;
      if(b==0||b==7||b==9){
        // Both halves of the fold share one weight in pelvis space.
        // Below the fold fade off the pelvis altogether.
        float y=b==0?p.y:p.y-.030;
        float leg=.64*(1.-smoothstep(-.132,.044,y));
        if(b==0){
          adjacent=p.x>0.?28:36;
          restOffset=vec3(p.x>0.?-width:width,.03,0.);
          influence=leg*smoothstep(.014,.066,abs(p.x));
        }else{
          restOffset=vec3(b==7?width:-width,-.03,0.);
          influence=(1.-leg)*smoothstep(-.214,-.122,p.y);
        }
      }else if(b==2 && p.y<.03 && made.y==2.){
        // Keep the two neck tendons set into the collarbones as the
        // skull turns. The face and jaw stay entirely with the head.
        adjacent=4;
        restOffset=vec3(0.,.455,.075);
        influence=1.-smoothstep(-.08,.03,p.y);
      }else if(b==1 && p.y<.125){
        // Waist bends above the belt, so a charging silhouette cannot
        // push the base of the rib cage through the back of the trousers.
        restOffset.y=.09;
        influence=.84*(1.-smoothstep(-.065,.125,p.y));
      }
    }
    // A severed limb must never drag its neighbour across the picture.
    if(influence>0.&&(texel(b*4+3).w!=1.||texel(adjacent+3).w!=1.)) influence=0.;
  }
  vec3 neighbour(vec4 p,int r){
    p.xyz+=restOffset*p.w;
    return vec3(dot(texelFetch(bones,ivec2(adjacent,r),0),p),
                dot(texelFetch(bones,ivec2(adjacent+1,r),0),p),
                dot(texelFetch(bones,ivec2(adjacent+2,r),0),p));
  }
  // No two are cut alike: thickness of limb, hang of cloth, breadth of back.
  vec3 shaped(vec3 p,int bone,float layer){ vec4 l=texel(92); float actor=texel(88).x,a=l.w-.5,b=l.z-.5,c=texel(93).w-.5; if(actor==1.) return p; if(actor>.5&&actor<6.5) a*=.4;
    if(bone>2&&bone<11){
      p.xz*=1.+.26*a;
      if(bone==3||bone==5){
        // The deltoid is broader than the inside of the sleeve. Tuck
        // only that part away, leaving tears and bare muscles intact.
        int covers=int(l.x)&(((1<<16)|(1<<18))<<(bone==3?0:1));
        if(covers!=0&&layer==2.&&actor!=5.&&actor!=7.){
          float cap=smoothstep(-.174,-.052,p.y);
          p.xz*=1.-.21*cap;
          p.y-=.012*cap;
        }
      }
      if((bone==7||bone==9)&&actor!=7.) p.z*=1.+.10*smoothstep(-.20,-.05,p.y);
    }else if(bone==1) {
      // Give the garment and the shoulders inside it the same girth.
      // A narrow jersey used to intersect the chest in broad patches.
      bool dressed=actor<.5&&(int(l.x)&(31<<9))!=0 || actor==4. || actor==6.;
      if(layer<.5 || (dressed && (layer==3.||layer==4.&&actor==0.&&(int(l.x)&4096)!=0))) {
        float fall=max(0.,.34-p.y);
        p.y-=fall*(.34*b+.04); p.y+=.08*c*p.x;
        p.xz*=1.+.10*a;
      }else if(dressed && layer==2.) {
        p.xz*=.935+.10*a;
        p.y-=.014*smoothstep(.26,.46,p.y);
      }
      if(layer==2. && actor!=5. && actor!=7.) {
        float tuck=1.-smoothstep(-.08,.06,p.y);
        p.xz*=1.-.19*tuck;
        p.y+=.034*tuck;
      }
    }else if(bone==0){
      p.xz*=1.+.10*a;
      if(layer==0.&&actor!=7.){
        p.z+=.022*smoothstep(.03,.13,-p.z)*(1.-smoothstep(-.027,.044,p.y));
        p.y+=.016*smoothstep(.06,.123,-p.y);
      }
    }else if(bone>16&&bone<19){
      // Fold the loose tips of the coat back beneath its hem.
      p.y*=1.+.38*c; p.x*=1.+.16*b;
      if(actor!=7.&&layer==0.){
        p.y*=bone==17?.81:.92;
        p.z+=(bone==17?-.46:.29)*p.y*p.y;
      }
    }else if(bone==2&&actor!=5.&&actor!=7.&&layer==2.&&p.y<.0){
      p.z-=.024*smoothstep(.0,.08,-p.y)*smoothstep(.02,.06,p.z);
    }else if(actor<.5&&bone==2&&(layer==7.||layer==1.)&&(int(l.x)&192)!=0){
      // Allow a few millimetres around the crown of the broader skull.
      p.x*=(int(l.x)&2)!=0?1.13:1.035;
      p.yz+=vec2(.041,.044)*(p.yz-vec2(.176,.034));
    }else if(bone==11&&actor<2.5){
      float root=smoothstep(-.116,.013,p.y);
      p.z+=.064*root;
      p.x*=1.-.38*root;
    }else if((bone==20||bone==19||bone==21)&&actor<2.5) p.y*=1.+.6*c;
    float swell=texel(91).x; if(swell>0.&&bone<3) p*=1.+swell*(bone==1?.30:.16); return p; }\n`
// All three corners of a triangle belong to the same piece. Reject
// absent pieces before fetching the two poses, including in shadows.
const bind = `row=int(pick.x+.5);
    int bone=int(made.x+.5),k=bone*4;
    vec4 plane=texel(k+3);
    if((made.z>.5 && !worn(int(made.z)-1)) || (plane.w<-.5 && dot(plane.xyz,plane.xyz)==0.)){
      gl_Position=vec4(0.,0.,2.,1.);
      return;
    }
    joint(bone,position);\n`
const place = `vec4 rx=texel(k),ry=texel(k+1),rz=texel(k+2),state=texel(88);
    vec4 own=vec4(shaped(transformed,bone,made.y),1.); vOwn=own.xyz;
    // Bring the cloth and skin on both sides of an elbow or knee towards
    // the plane bisecting the bend. Leave rigid gear and cut ends alone.
    if(bone>=3 && bone<=10 && state.x!=1. && (made.y==0. || made.y==2.) && plane.w==1.){
      bool upper=(bone&1)==1;
      float seam=own.y+(upper?(bone<7?.30:.42):0.);
      int other=k+(upper?4:-4);
      if(abs(seam)<.11 && texel(other+3).w==1.){
        vec3 axis=vec3(texel(other).y,texel(other+1).y,texel(other+2).y);
        vec3 adj=(rx.xyz*axis.x+ry.xyz*axis.y+rz.xyz*axis.z)/max(1e-6,dot(rx.xyz,rx.xyz));
        float fold=1.-smoothstep(.012,.11,abs(seam));
        own.y-=fold*clamp(.67*dot(adj.xz,own.xz)/max(.85,1.+adj.y),-.036,.036);
        own.xz*=1.+.045*fold*clamp(1.-adj.y,0.,1.);
      }
    }
    vCut=dot(plane,own); vPart=dot(plane.xyz,plane.xyz)>0.?1.:0.; vFade=state.z; vBlend=pick.y; transformed=vec3(dot(rx,own),dot(ry,own),dot(rz,own));
    if(influence>0.) transformed=mix(transformed,neighbour(own,row),influence);\n`
const dots = 'float order4(){ vec2 c=floor(mod(gl_FragCoord.xy,4.)),d=floor(c*.5),e=mod(c,2.); return (4.*mod(2.*e.x+3.*e.y,4.)+mod(2.*d.x+3.*d.y,4.)+.5)/16.; }\n'
const gone = 'if(vCut<0.) discard; if(vBlend!=0.||vFade<.3){ float o=order4(); if(vBlend>0.?o<vBlend:vBlend<0.&&o>=-vBlend) discard; if(o>vFade*3.4) discard; }\n'
const head = `${vary} uniform highp sampler2D bones; uniform float clock,bloodLevel; uniform bool comfort; uniform vec3 airTop,airLow,moonDir,moonTone;
  vec4 texel(int x){ return texelFetch(bones,ivec2(x,vWho.x),0); }
  vec3 stain(vec3 c){
    if(bloodLevel>0.) return c;
    float wet=dot(c,vec3(1.));
    return vec3(.006,.015,.017)+vec3(.018,.143,.166)*wet;
  }\n` + dots
// q: where on the body, in metres, moved about so that no two bodies match. Every
// kind of matter sets colour, roughness, metal, a height and how wet it looks.
const recipe = `
  int bone=vWho.y; float layer=float(vWho.z); vec4 state=texel(88),state2=texel(89),state3=texel(90),l0=texel(92),l1=texel(93),l2=texel(94),l3=texel(95); float kind=state.x,seed=state.y;
  vec3 q=vAt,bare=normalize(vBare),colour=vec3(.2); float cavity=.18+.82*vCav,edge=vEdge,rough=.8,metal=0.,height=0.,wetness=.5,up=vUp,px=length(fwidth(q)),far_=smoothstep(.0012,.0065,px),tone=n31(q*7.)*.62+n31(q*17.+3.)*.38,mid=n31(q*43.),fine=px<.005?mix(.5,n31(q*150.),1.-far_):.5; glowing=vec3(0.); thinness=0.;
  float rot=l0.z,grime=.5+.8*l3.w,soaked=clamp(.45+.55*state.w,0.,1.);
  bool canvas=kind>6.5;
  int suit=int(l0.x);
  bool sailor=kind<.5, gaunt=kind==2.||kind==6., slip=kind==1.;
  float width=gaunt?.90:kind==4.||sailor&&(suit&2)!=0?1.13:1.;
  float aging=kind==2.?.020:kind==6.?.016:sailor&&(suit&8)!=0?.010:0.;
  float detail=1.-smoothstep(.0016,.005,px);
  float strength=bloodLevel>0.?bloodLevel:1.;
  grainSlope=vec3(0.); rimLight_=1.;
  // The exposed side of the third head and its hinged jaw have
  // separate cuts. Follow each cast in its own local coordinates.
  bool crop=bone==2&&sailor&&(suit&64)!=0;
  bool exposed=sailor&&(bone==2||bone==16)&&(suit&4)!=0;
  float margin=0.;
  if(exposed&&(layer==2.||layer==4.)&&far_<1.){
    bool jaw=bone==16;
    vec3 inv=jaw?vec3(1./.040,1./.060,1./.060):vec3(1./.062,1./.092,1./.070);
    vec3 p=(vOwn-(jaw?vec3(.060,-.045,.030):vec3(.062,.125,.105)))*inv;
    float r=length(p);
    float cut=r*(r-1.)/max(.001,length(p*inv));
    if(!jaw) cut-=.006*sin((vOwn.y-.135)*70.+(vOwn.z-.055)*50.);
    margin=(1.-smoothstep(.001,.011+px,abs(cut+.003*(fine-.5))))*(1.-far_);
    if(!jaw) margin*=smoothstep(.055,.085,vOwn.z);
  }
  bool kelp=bone==2 && sailor && layer==1.;
  bool hair=layer==7.&&(sailor||kind==2.&&(bone==11||bone==20));
  if(hair&&bone==2){
    // Sweep the crop out from the crown of the cast. Project onto
    // the ellipse rather than using a polar seam down the back.
    vec2 scalp=(vOwn.xz-vec2(.016*(rot-.5),.034))*vec2(1.,.79);
    float radiusInv=inversesqrt(dot(scalp,scalp)+.00032);
    vec2 comb=scalp*radiusInv;
    float span=px*radiusInv;
    float bundle=mix(.5,n31(vec3(comb*9.,vOwn.y*10.)+vAt-vOwn),1.-smoothstep(.044,.12,span));
    float stripe=0.;
    float resolve=1.-smoothstep(.022,.058,span);
    if(resolve>0.){
      // Comb along the temples and over the forehead. Fade the
      // narrow fibres before they alias, keeping the broad locks.
      float bend=3.4*bundle+1.4*mid+(vOwn.y-.17)*(16.-36.*rot);
      vec2 fibres=sin(46.*comb+vec2(bend,-.81*bend));
      vec2 split=1.-2.*fibres*fibres;
      vec2 locks=.63*resolve*fibres+.51*(1.-smoothstep(.010,.027,span))*split;
      stripe=mix(locks.y,locks.x,smoothstep(.40,.85,abs(comb.y)));
      grainSlope=vec3(comb.y,.09,-comb.x)*(.15*stripe);
    }
    vec3 dye=rot<.30?vec3(.018,.013,.011):rot<.60?vec3(.043,.023,.014):
      rot<.85?vec3(.074,.062,.046):vec3(.056,.022,.012);
    float root=smoothstep(.15,.26,vOwn.y);
    float ridges=.56+.88*bundle+.42*stripe;
    colour=dye*ridges*(.83+.37*tone-.20*root)*(.54+.46*cavity);
    // Average the lighting across a lock. At short distances the
    // grazing highlight breaks into threads along its facing side.
    vec3 dome=(vOwn-vec3(0.,.178,.034))*vec3(12.5,9.88,7.75);
    grainSlope-=.57*dome*smoothstep(-.1,.5,dot(bare,dome));
    rimLight_=mix(clamp(.40+.48*stripe+.30*(bundle-.5),.11,.94),1.,far_);
    rough=.70+.17*(bundle-.5)-.13*stripe;
    wetness=.33+.13*mid;
    height=.00125*bundle+.00028*stripe;
  } else if(kelp||hair){
    // Locks run down from the crown. A second, narrower groove splits
    // each wet clump, fading away when the fibres are smaller than a pixel.
    float bundle=n31(q*vec3(104.,11.,99.));
    float lengthwise=vOwn.x+.36*vOwn.z+.13*vOwn.y;
    float fibre=detail>0.?detail*(.5+.5*sin(938.*lengthwise+4.3*bundle+1.8*mid)):0.;
    vec3 dye=kelp?mix(vec3(.013,.022,.012),vec3(.046,.055,.020),tone):
      rot<.30?vec3(.016,.011,.009):rot<.60?vec3(.045,.024,.014):
      rot<.85?vec3(.088,.078,.057):vec3(.064,.024,.013);
    colour=dye*(.42+.87*bundle+.36*fibre)*(.72+.41*tone);
    colour*=.64+.36*cavity;
    if(crop){
      // Sea grass caught above the ear, matted into the same wet locks.
      colour=mix(colour,vec3(.020,.022,.014)*(.50+bundle+.39*fibre),.67);
      rimLight_=mix(.39+.36*fibre,1.,far_);
    }
    wetness=kelp?.56:.48;
    rough=(kelp?.56:.59)+.17*(bundle-.5)-.11*fibre;
    height=.0020*bundle+.00035*fibre;
  } else if(layer<.5){
    // Cloth that has been under for weeks: dark where it holds water, slimed
    // green in the folds, salt along the ridges, threads up close.
    bool boot=(bone==12||bone==13)&&!canvas;
    vec3 dye=bone==0||bone>=7&&bone<=10?l2.rgb:l1.rgb;
    if(canvas) dye=vec3(.215,.180,.115);
    else if(bone==2) dye=(suit&32)!=0?vec3(.46,.30,.055)*(.7+.5*rot):mix(l1.rgb,l2.bgr,.5);
    else if(boot) dye=mix(vec3(.030,.023,.016),vec3(.073,.047,.028),rot);
    float stain=n31(q*vec3(5.,3.,5.)+9.)*.6+n31(q*13.)*.4,crease=1.-abs(2.*n31(q*vec3(26.,15.,26.)+2.*tone)-1.),thread=far_<1.?(sin(q.y*1250.)*sin((q.x+q.z)*1050.))*(1.-smoothstep(.0004,.0016,px)):0.;
    bool slick=(sailor&&(suit&2048)!=0||kind==4.)&&(bone>=1&&bone<=6||bone==17||bone==18);
    colour=dye*(.50+.80*tone)*(.85+.3*fine);
    colour=mix(colour,colour*vec3(.42,.50,.36)+vec3(.006,.011,.005),smoothstep(.42,.72,stain*grime+.16*(1.-cavity)));
    colour=mix(colour,vec3(.30,.31,.29),smoothstep(.30,.85,edge*.8+(mid-.5)*.8+.15*up)*(.25+.25*rot)*(1.-.5*soaked));
    colour*=1.-.24*soaked; colour*=1.+.06*thread; rough=slick?.34+.25*mid:mix(.93,.50,soaked*(.5+.5*crease)); height=crease*crease*.0032+tone*.003+thread*.00007+(slick?0.:mid*.0008); wetness=slick?.75:.32*soaked;
    // Follow the coat's lap and pocket flap, and the leather braces
    // over the torn shirt. The stitch spacing is in metres.
    if(bone==1 && (sailor||kind==4.||kind==6.)){
      float bow=vOwn.z-.221*(vOwn.y-.02);
      float front=smoothstep(.018,.08,bow);
      float lap=1., flap=0., stripe=0.;
      if(kind==6.||(suit&512)!=0){
        lap=abs(vOwn.x+.035+.05*(.30-vOwn.y));
        float pocket=abs(abs(vOwn.x)-.092);
        flap=(1.-smoothstep(.037,.049+px,pocket))*(1.-smoothstep(.011,.019+px,abs(vOwn.y-.075)));
      }else if(slick){
        lap=abs(abs(vOwn.x-.02)-.079-.10*max(0.,.38-vOwn.y)-.01*sin(vOwn.y*40.));
        float rim=vOwn.y-.29-.020*sin(5.*atan(vOwn.x,bow+.02));
        colour*=1.-.38*(1.-smoothstep(.003,.016+px,abs(rim+.01)));
      }else if((suit&8192)!=0){
        float brace=abs(abs(vOwn.x)-.082-.3*max(0.,-bow)*max(0.,.38-vOwn.y));
        stripe=(1.-smoothstep(.013,.018+px,brace))*smoothstep(-.064,-.042,vOwn.y);
        lap=abs(brace-.0125); front=1.;
      }else{
        // A bleached pair of stripes knitted into the old jersey.
        float y=vOwn.y-.286+.018*vOwn.x+.012*(tone-.5);
        stripe=(1.-smoothstep(.005,.009+px,abs(abs(y)-.014)))*.55;
      }
      float line=1.-smoothstep(.003,.008+px,lap);
      float hem=1.-smoothstep(.0003,.002+px,abs(lap-.0055));
      float stitch=detail*hem*smoothstep(-.1,.4,sin(vOwn.y*640.))*front;
      float seam=front*max(.58*flap,line)*(1.-smoothstep(.009,.026,px));
      vec3 threadDye=(suit&8192)!=0?vec3(.068,.038,.021):vec3(.22,.19,.14);
      colour=mix(colour,threadDye*(.5+.76*tone),stripe*(1.-smoothstep(.012,.032,px)));
      colour*=1.-.54*seam;
      colour+=vec3(.22,.18,.10)*stitch;
      rough-=.12*seam+.10*stripe;
      height+=.0017*stripe-.0020*seam+.00056*stitch;
    }
    // Water gathers at the lower stitch of a cuff. Keep the seam in the
    // moving limb's space and filter the stitches away at distance.
    if(bone>=3 && bone<=10 && !canvas) {
      float cuff=vOwn.y+(bone>6?.33:.235)+.012*(tone-.5);
      float seam=1.-smoothstep(.006,.010+px,abs(cuff));
      float hem=1.-smoothstep(.001,.003+px,abs(abs(cuff)-.007));
      float stitch=step(.15,sin((vOwn.x+vOwn.z)*530.))*(1.-far_)*hem;
      colour*=1.-.38*seam+.21*hem;
      colour+=vec3(.11,.093,.072)*stitch;
      height+=.0015*seam+.0008*stitch;
      wetness+=.19*seam;
    }
    if(boot){
      // A salt line around the welt and a worn, creased toe cap.
      float toe=smoothstep(.082,.118,vOwn.z);
      float seam=1.-smoothstep(.001,.005+px,abs(vOwn.z-.088+.32*abs(vOwn.y+.022)));
      float welt=1.-smoothstep(.001,.005+px,abs(vOwn.y+.051));
      float scuff=clamp(.24*welt+.43*toe*smoothstep(.24,.86,edge+.41*(mid-.5)),0.,1.);
      colour=mix(colour,vec3(.21,.17,.119)*(.50+.70*tone),scuff);
      colour*=1.-.55*seam; rough=.44+.18*mid+.14*scuff-.10*toe;
      wetness=.7; height+=.0018*welt-.002*seam;
    }
  } else if(layer<1.5){
    // Weed, rope and net: olive to near black, translucent at the edge, slippery.
    float strand=n31(vec3(q.x*90.,q.y*9.,q.z*90.)),rib=.5+.5*sin(q.y*70.+6.*tone); vec3 weed=mix(vec3(.030,.034,.010),vec3(.115,.088,.022),tone); weed=mix(weed,vec3(.040,.075,.024),smoothstep(.45,.7,n31(q*4.+rot*9.)));
    vec3 tar=mix(vec3(.075,.062,.044),vec3(.20,.165,.115),strand)*(.6+.7*tone); bool roped=bone==21||bone==11||canvas&&bone!=18&&bone!=19||kind>3.5&&kind<5.5&&bone<2; colour=roped?tar:weed*(.7+.6*strand); if(bone==12||bone==13) colour=vec3(.035,.032,.028);
    rough=roped?.72:.26+.2*strand; height=strand*.0014+rib*(roped?.0012:.0004); wetness=roped?.35:.95; thinness=roped?0.:.5;
  } else if(layer<2.5 && slip){
    // Mottled hide on the Slip. Its head and split jaw face along Z,
    // so the countershading turns with them rather than the camera.
    bool skull=bone==2, jaw=bone==16||bone==19;
    float belly=smoothstep(-.33,.64,skull||jaw?-bare.y:bare.z);
    vec3 p=skull||jaw?q.xzy:q;
    float oil=n31(p*vec3(33.,13.,37.));
    float patches=smoothstep(.43,.68,.58*tone+.60*oil+.19*(mid-.5));
    float spots=0.;
    if(px<.008){
      float cell=abs(n31(p*vec3(98.,56.,95.))-.5);
      spots=(1.-smoothstep(.028,.119,cell))*(1.-smoothstep(.002,.008,px));
    }
    float ridge=smoothstep(.22,.86,edge)*cavity;
    float freckles=smoothstep(.57,.75,mid+.34*(oil-.5));
    vec3 back=mix(vec3(.012,.024,.022),vec3(.098,.126,.062),patches);
    vec3 underside=mix(vec3(.072,.087,.070),l3.rgb*vec3(.66,.70,.49),.3+.6*oil);
    colour=mix(back,underside,belly)*(.80+.35*tone-.51*freckles+.18*ridge);
    colour+=spots*patches*vec3(.052,.057,.024);
    float wound=0.;
    if(skull){
      float socket=length((vOwn.yz-vec2(.089,.095))*vec2(1.,.75));
      float naris=length((vOwn.yz-vec2(.069,.246))*vec2(1.,.53));
      float streak=abs(vOwn.y-.087+.135*(vOwn.z-.1));
      float mask=(1.-smoothstep(.008,.019,streak))*(1.-smoothstep(.13,.22,vOwn.z));
      colour*=1.-.74*max(mask,1.-smoothstep(.018,.033,socket));
      colour*=1.-.82*(1.-smoothstep(.003,.007+px,naris));
      float rim=abs(vOwn.y-.058+.20*pow(max(0.,vOwn.z-.02),2.));
      wound=smoothstep(.034,.067,vOwn.z)*(1.-smoothstep(.003,.010+px,rim));
    }else if(jaw) wound=smoothstep(.006,.50,bare.y);
    else if(bone==1){
      vec2 aperture=abs(vOwn.yz-vec2(.425,.03));
      float slit=abs(fract(vOwn.y/.032+.5)-.5-.25*(vOwn.z-.02)/.032);
      wound=(1.-smoothstep(.041,.056,aperture.x))*(1.-smoothstep(.051,.078,aperture.y))
        *(1.-smoothstep(.14,.34,slit))*smoothstep(.036,.068,abs(vOwn.x));
    }
    colour=mix(colour,stain(vec3(.085,.012,.008))*(.4+.6*oil),wound*strength);
    height=mid*.00095+oil*.0022+.00024*spots-.0016*wound-.00081*freckles;
    rough=.29+.19*mid-.08*ridge-.09*wound;
    wetness=.94; thinness=.25;
  } else if(layer<2.5){
    // Skin: bloodless and swollen, blotched where what blood there was has
    // settled, marbled with veins, wrinkled by water, sloughing in patches.
    vec3 pale=l3.rgb; float settled=clamp(.5-bare.y*.35,0.,1.),blotch=n31(q*vec3(6.,4.,6.)+4.)*.65+n31(q*15.+1.)*.35;
    float net=0.;
    if(px<.011){
      float vein=abs(n31(q*9.+vec3(0.,tone*2.,0.))-.5)+.35*abs(n31(q*21.)-.5);
      net=(1.-smoothstep(.012,.075,vein))*smoothstep(.38,.62,n31(q*3.3+7.)+.2*rot)*(1.-smoothstep(.004,.011,px));
    }
    colour=pale*(.62+.55*tone)*(.92+.16*fine); colour=mix(colour,colour*vec3(.70,.60,.72)+vec3(.012,.0,.010),smoothstep(.45,.75,blotch*.8+.3*settled)*.85); colour=mix(colour,vec3(.050,.066,.070),net*.62);
    colour=mix(colour,vec3(.155,.185,.095),smoothstep(.60,.80,n31(q*3.1+11.)+.18*(1.-cavity))*(.35+.5*rot));
    float slough=smoothstep(.66,.74,n31(q*7.3+17.+tone)*.52+n31(q*23.)*.26+mid*.22+.10*rot); vec3 raw=stain(mix(vec3(.21,.045,.040),vec3(.32,.17,.13),mid)); slough*=strength; colour=mix(colour,raw*(.6+.6*tone),slough*.85);
    // Use the same brow, cheek and mouth landmarks as the signed
    // distance casts. These accents follow the face through a blow.
    if(bone==2 && kind!=5.){
      vec3 f=vec3(abs(vOwn.x)/width,vOwn.y-.135,vOwn.z-.055);
      float front=smoothstep(.024,.068,f.z);
      float orbit=length((f.xy-vec2(.032,-.002))*vec2(1.,1.18));
      float socket=front*(1.-smoothstep(.014,.042,orbit));
      float lip=length(vec2(.80*f.x,1.6*(f.y+.063+aging)));
      float mouth=front*(1.-smoothstep(.012,.034,lip));
      float nose=front*(1.-smoothstep(.004,.010+px,length(vec2(f.x-.009,f.y+.043+.4*aging))));
      float groove=f.x-.025+.52*(f.y+.034);
      float hollow=front*(1.-smoothstep(.006,.025,abs(groove-.020)))
        *smoothstep(.018,.049,-f.y)*(1.-smoothstep(.058,.089,-f.y));
      float lips=front*(1.-smoothstep(.020,.052,f.x))*smoothstep(.055,.084,-f.y-aging);
      vec3 bruise=mix(vec3(.075,.036,.047),vec3(.031,.022,.034),tone);
      colour=mix(colour,bruise,.82*socket+.18*hollow);
      colour=mix(colour,vec3(.115,.045,.053),.74*mouth);
      colour*=1.-.72*max(nose,lips);
      wetness=max(wetness,.92*max(socket,mouth));
      if(crop&&vOwn.y>.085){
        // A ragged fringe in the gaps between the clumps. Let it
        // run down the nape, stopping short of the ear and brow.
        float nape=1.-smoothstep(.022,.104,vOwn.z);
        float behind=smoothstep(.085,.118,vOwn.y)*smoothstep(.153,.171,vOwn.y+.09*nape);
        float roots=vOwn.y+.078*nape+.030*(mid-.5)+.017*(fine-.5);
        float cover=smoothstep(.170,.205,roots)*(1.-smoothstep(.067,.081,f.x))*behind;
        colour=mix(colour,vec3(.022,.017,.013)*(.51+mid+.47*fine),cover*.90);
        rough=mix(rough,.70,cover);
        height+=.00071*cover*fine;
        rimLight_=1.-.55*cover*(1.-far_);
      }
      if(detail>0.){
        float fold=front*(1.-smoothstep(.0005,.003+px,abs(groove+.003*(mid-.5))))
          *smoothstep(.026,.045,-f.y)*(1.-smoothstep(.065,.084,-f.y-aging));
        float brow=front*smoothstep(.012,.025,f.y)*(1.-smoothstep(.036,.062,f.y))
          *(1.-smoothstep(.028,.061,f.x));
        float line=sin((f.y+.16*f.x)*636.+3.*mid+.36*sin(161.*f.x));
        float furrow=detail*(fold+.65*brow*smoothstep(.45,.93,line));
        colour*=1.-.35*furrow;
        height-=.00072*furrow;
        // A narrow rim catches light below the eye. The inside ends
        // of the brows tighten during the warning and relax on impact.
        float across=(f.x-.032)*34.;
        float arch=across*across;
        float lids=front*detail*(1.-smoothstep(.46,1.02,abs(across)));
        float tense=smoothstep(.18,.69,state2.w)*(1.-smoothstep(.79,1.,state2.w));
        float upper=f.y-.016+.010*arch-.005*across+.004*tense*(1.-across);
        float lower=f.y+.022-.008*arch+.002*(mid-.5);
        float crease=lids*(1.-smoothstep(.001,.005+px,abs(upper)));
        float bag=lids*(1.-smoothstep(.001,.003+px,abs(lower+.004)));
        float lid=lids*(1.-smoothstep(.001,.004+px,abs(lower)));
        colour*=1.+.29*lid-.48*crease-.34*bag;
        height+=.00078*lid-.00064*crease-.00047*bag;
      }
    } else if(bone==16){
      float lip=1.-smoothstep(.010,.035,length((vOwn.xy+vec2(0.,.041+.9*aging))*vec2(.73,1.44)));
      colour=mix(colour,vec3(.125,.042,.046),.74*lip*smoothstep(.041,.068,vOwn.z));
      colour=mix(colour,vec3(.045,.014,.019),(1.-smoothstep(.041,.068,vOwn.z))*smoothstep(-.063,-.039,vOwn.y));
    }
    if(bone==14||bone==15||bone==4||bone==6){ float down=smoothstep(-.02,-.14,vOwn.y)*(bone>13?1.:0.); colour=mix(colour,vec3(.075,.060,.068),down*.55*smoothstep(.3,.6,mid+.2)); }
    float wrinkle=far_<1.?(1.-abs(2.*n31(q*vec3(75.,34.,75.)+tone*2.)-1.))*(1.-far_):0.;
    float grain_=detail>0.?n31(q*88.):.5, pore=detail>0.?n31(q*230.):.5;
    colour*=1.+(.46*grain_-.23)*detail;
    height+=wrinkle*wrinkle*.0011+detail*(pore*.00035+grain_*.00066+fine*.00017)-slough*.0018+blotch*.0015;
    rough=.64-.20*soaked-.09*slough+.20*(mid-.5);
    wetness=max(wetness,.57+.38*state.w);
    thinness=.23;
    { float close_=1.-smoothstep(.00025,.0011,px); if(close_>0.){ float pits=n31(q*980.),lines=1.-abs(2.*n31(q*vec3(390.,150.,390.)+mid*3.)-1.),mottle=n31(q*210.+4.); height+=close_*(-.00009*smoothstep(.55,.85,pits)+.00016*lines*lines); colour*=1.+close_*(.34*(mottle-.5)-.22*smoothstep(.6,.85,pits)); colour=mix(colour,colour*vec3(1.35,.62,.60),close_*.5*smoothstep(.055,.0,abs(n31(q*vec3(120.,90.,120.)+8.)-.5))*smoothstep(.4,.7,blotch)); rough=clamp(rough+close_*.22*(pits-.45),.12,1.); } }
    // The ridges of the face are pale and taut, its creases dark and
    // warm. Mottle and small broken vessels stay attached to the skin.
    if(bone==2||bone==16) {
      float ridge=smoothstep(.25,.90,edge)*cavity;
      float furrow=1.-smoothstep(-.7,.2,edge);
      float capillary=1.-smoothstep(.015,.08,abs(mid+.25*(fine-.5)-.5));
      float broken=capillary*smoothstep(.4,.72,blotch+.20*rot)*(1.-far_);
      colour*=vec3(1.04,1.01,.96)+.17*ridge;
      colour=mix(colour,stain(vec3(.105,.020,.029)),min(.75,.40*furrow+.40*broken)*strength);
      colour*=1.+(.34*fine-.17)*(1.-far_);
      rough=clamp(rough-.08*ridge+.06*furrow-.32*max(0.,wetness-.62),.28,.78);
      height+=.00055*broken+.00038*wrinkle;
    }
    if(kind>4.5&&kind<5.5){ float ply=smoothstep(.2,.9,1.-cavity*0.)*smoothstep(-.4,.7,up); colour=mix(colour*vec3(1.05,.96,.82),vec3(.235,.205,.120),.35*ply); colour=mix(colour,vec3(.16,.045,.060),net*.55); rough=.24; thinness=.9; float tight=texel(91).x; glowing+=vec3(.20,.26,.06)*tight*tight*.35; }
  } else if(layer<3.5){
    // Ship's iron, or the Diver's copper gone green.
    float pit=smoothstep(.50,.78,n31(q*58.)),rust=smoothstep(.36,.60,n31(q*9.+3.)*.6+n31(q*24.)*.4+(.75-cavity)*.25),rub=smoothstep(.30,.90,edge+(mid-.5)*.75),run=smoothstep(.50,.80,n31(vec3(q.x*46.,q.y*4.,q.z*46.)));
    if(canvas){ bool lead=bone==0||(bone==12||bone==13)&&vOwn.y<-.03||bone==1&&vOwn.y<.20; vec3 copper=mix(vec3(.40,.170,.080),vec3(.58,.33,.17),tone); float green=smoothstep(.34,.60,n31(q*6.)*.55+n31(q*17.)*.45+.30*(1.-cavity)+.10*run)*(1.-.85*rub); colour=lead?vec3(.105,.112,.120)*(.7+.7*tone):mix(copper*(.55+.6*tone),mix(vec3(.050,.150,.120),vec3(.135,.275,.215),mid),green); metal=lead?.55:1.-.9*green; rough=lead?.58:mix(.30+.2*mid,.88,green); colour=mix(colour,lead?vec3(.24,.25,.26):vec3(.86,.52,.28),rub*.7); height=-pit*.0008+green*.0008+mid*.0006; wetness=.45; }
    else { colour=mix(vec3(.115,.120,.125),vec3(.055,.085,.075),smoothstep(.42,.55,n31(q*2.3+5.))); metal=.55; rough=.5+.2*tone; vec3 red=mix(vec3(.235,.082,.028),vec3(.095,.036,.018),mid); colour=mix(colour,red*(.6+.8*tone),rust*.94); metal*=1.-.9*rust; rough=mix(rough,.90,rust); colour=mix(colour,vec3(.13,.050,.022),run*.4); colour=mix(colour,vec3(.42,.40,.37),rub*.45*(1.-rust*.6)); height=-pit*.0016-rust*.0010+mid*.0010; wetness=.4; }
  } else if(layer<4.5){
    bool shell=bone<2&&!(kind>1.5&&kind<2.5)||bone==3||bone==9||bone==4&&vOwn.y>-.27||bone==2&&vOwn.y>.10&&abs(vOwn.x)>.03||bone==6||bone==11||canvas; float ring=.5+.5*sin(length(vOwn.xz)*900.+q.y*300.);
    // Shell fragments on the left temple, distinct from the
    // exposed bone on the right even though they share a layer.
    if(crop&&(int(l0.y)&16)!=0&&vOwn.x<-.032&&vOwn.y>.095){
      colour=mix(vec3(.038,.042,.028),vec3(.15,.13,.088),tone)*(.52+.69*mid);
      rough=.78;
      height=.00073*fine;
      rimLight_=mix(.56,1.,far_);
    } else if(exposed){
      // The cut brow and cheekbone belong to the same piece as
      // the side of the skull. Let the enamel transition at the gum.
      float enamel=bone==16?smoothstep(.032,.053,vOwn.z):1.-smoothstep(.058,.080,vOwn.y);
      float orbit=length((vOwn.xy-vec2(.0325,.133))*vec2(1.,1.12));
      float hollow=(1.-smoothstep(.018,.046,orbit))*smoothstep(.077,.13,vOwn.z);
      float joint=detail*(1.-smoothstep(.012,.060,abs(mid+.25*(fine-.5)-.52)))*smoothstep(.32,.71,tone);
      float polish=smoothstep(.08,.80,edge)*cavity;
      vec3 boneTint=mix(vec3(.19,.132,.085),vec3(.55,.47,.32),.57*tone+.43*cavity);
      colour=boneTint*(.85+.25*mid+.20*polish-.19*joint-.40*hollow+.15*enamel);
      if(bone==2){
        // The orbital rim darkens where it runs under the temple.
        float hinge=smoothstep(.037,.061,vOwn.x+.008*(mid-.5))
          *(1.-smoothstep(.034,.065,abs(vOwn.y-.133)));
        colour*=1.-.50*hinge;
        colour=mix(colour,stain(vec3(.095,.031,.018)),hinge*detail*(.19+.29*fine)*strength);
      }
      rough=.74-.24*enamel-.14*polish;
      height=.00063*mid-.00053*joint;
      wetness=.43+.21*enamel;
    } else if(shell){ colour=mix(vec3(.38,.36,.31),vec3(.62,.60,.54),tone)*(.62+.5*mid); colour=mix(colour,vec3(.085,.095,.060),smoothstep(.92,.45,cavity)*.9); colour=mix(colour,vec3(.030,.034,.050),step(.55,n31(q*3.+2.))*step(-3.,bare.z)*(bone<2?.35:0.)); rough=.78; height=ring*.0004+mid*.0012; wetness=.35; }
    else { float crack=smoothstep(.020,.0,abs(n31(q*17.+2.)-.5))*step(.5,n31(q*5.+4.)),stain=smoothstep(.40,.70,n31(q*11.+9.)); colour=vec3(.58,.50,.36)*(.60+.55*tone); colour=mix(colour,vec3(.135,.090,.045),max(crack*.8,stain*.60)); colour=mix(colour,vec3(.15,.030,.022),smoothstep(.75,.35,cavity)*.6); if(bone==14||bone==15||bone==12||bone==13) colour=mix(vec3(.20,.17,.11),vec3(.055,.045,.040),tone); rough=.38+.25*tone; height=-crack*.0008; wetness=.6; }
  } else if(layer<5.5){
    // Eyes that have gone over to milk, and whatever light is kept in there.
    if(canvas){ float glass=smoothstep(.0,.6,dot(normalize(vNormal),normalize(vViewPosition))),drift_=n31(vec3(q.xy*7.,clock*.25)); colour=vec3(.020,.035,.030); rough=.10; wetness=1.; float breath=.75+.25*sin(clock*1.9); glowing=vec3(1.,.62,.22)*(.10+1.35*drift_*drift_)*glass*breath*(1.+2.*texel(91).y); }
    else if(kind>5.5&&bone==11){ float flicker=.86+.14*sin(clock*9.+seed)*sin(clock*5.3); colour=vec3(.4,.3,.15); glowing=mix(vec3(1.,.50,.14),vec3(1.,.86,.55),pow(max(0.,dot(normalize(vNormal),normalize(vViewPosition))),2.))*5.5*flicker*state2.z; rough=.2; }
    else {
      float iris=1.,glint=0.;
      if(bone==2){
        vec3 e=vOwn-vec3(sign(vOwn.x)*.032*width,.133,.128);
        if(kind>.5&&kind<1.5) e=vOwn-vec3(sign(vOwn.x)*.040,.089,.094);
        if(kind>4.5&&kind<5.5) e=vOwn-vec3(sign(vOwn.x)*.034,.114,.135);
        vec3 d=normalize(e);
        vec2 gaze=d.xy-vec2(.08*sin(seed*7.),-.04+.05*sin(seed*3.));
        float look=length(gaze);
        // A cloudy lens over a dark limbal ring. Keep the radial fibre
        // pattern below the pixel limit and the gaze fixed to the skull.
        float clarity=1.-smoothstep(.0008,.0032,px);
        float wave=clarity*(mid-.5);
        float fringe=clarity>0.?n31(vec3(gaze*6./max(.19,look),seed))-.5:0.;
        float rim=look+.062*wave;
        iris=1.-smoothstep(.42,.53,rim);
        float pupil=1.-smoothstep(.135,.228,rim+.04*state2.w);
        float ring=smoothstep(.35,.46,rim)*iris;
        vec3 white=mix(vec3(.43,.45,.35),vec3(.175,.108,.096),smoothstep(.45,.9,look+.20*wave));
        vec3 irisTint=mix(vec3(.047,.148,.131),vec3(.11,.26,.21),rot)*(1.+.80*fringe);
        colour=mix(white,irisTint,iris);
        colour=mix(colour,vec3(.006,.017,.018),max(ring,pupil));
        // The upper lid shades the white of the eye. Leave the
        // luminous pupil surround and the distant signal untouched.
        if(!slip&&kind!=5.) colour*=1.-.62*clarity*smoothstep(.05,.74,d.y+.42*d.x*d.x);
        vec3 cornea=normalize(vNormal),viewEye=normalize(vViewPosition);
        glint=pow(max(0.,dot(cornea,normalize(viewEye+vec3(-.23,.31,0.)))),74.);
        iris=iris*(1.-pupil)*(1.-ring)*(1.+.9*fringe);
      }
      rough=.095; wetness=1.;
      vec3 milk=kind>.5&&kind<1.5?vec3(.63,.90,.36):vec3(.52,.91,.84);
      glowing=(milk*(.038+(.47+.69*state2.w)*iris+.34*far_)+vec3(2.2)*glint)*(texel(91).w>.5?.08:1.);
    }
  } else {
    // Glass floats and the membrane between the ribs.
    float net=1.-smoothstep(.0,.05,abs(n31(q*15.)-.5));
    if(kind>3.5&&kind<4.5){ colour=mix(vec3(.050,.085,.070),vec3(.23,.15,.07),step(.5,n31(q*7.))); rough=.12; wetness=1.; }
    else { colour=mix(vec3(.17,.125,.095),vec3(.055,.060,.045),tone); colour=mix(colour,vec3(.20,.030,.032),net*.7); rough=.22; height=mid*.0010; wetness=1.; thinness=1.; }
  }
  if(margin>0.){
    vec3 rim=stain(mix(vec3(.052,.018,.016),vec3(.155,.048,.034),mid));
    colour=mix(colour,rim,.77*margin*strength);
    height-=.00081*margin;
    rough=mix(rough,.41,.74*margin);
    wetness=max(wetness,.82*margin);
  }
  // Reuse the yard's Blood grain sheets. Cloth fibres, pitted iron and
  // crazed shells follow each limb, with mipmapped slopes at grazing angles.
  if(px<.008 && (layer<.5 || layer>2.5&&layer<4.5)){
    bool cloth=layer<.5, iron=layer<3.5;
    Leaf grain=leaf(q,bare,cloth?5.:iron?4.:7.,cloth?.12:iron?.36:.20);
    float grainWeight=1.-smoothstep(.0025,.008,px), high=grain.tone-.5;
    grainSlope=grain.slope*grainWeight*(cloth?.57:iron?1.14:.54);
    colour*=1.+high*grainWeight*(cloth?.51:.58);
    rough+=high*grainWeight*.32;
  }
  // Water runs off whoever has just come out of it; and those that stand in it
  // are dark to the line it reached.
  if(state.w>0. && layer<4.5){
    float run=smoothstep(.50,.72,n31(vec3(q.x*30.,q.y*2.6-clock*.55*state.w,q.z*30.)))*state.w;
    rough=mix(rough,.10,run*.7); wetness=max(wetness,run); height+=run*.0008;
  }
  // Blood, first what they came with: down the chin and chest, over the hands.
  float gore=0.,clot=0.;
  float where_=bone==16?.95:bone==2?(1.-smoothstep(.05,.10,vOwn.y))*step(.03,vOwn.z):
    bone==1?(1.-smoothstep(.02,.16,abs(vOwn.x+.03)))*smoothstep(.02,.40,vOwn.y)*step(0.,bare.z):
    bone==14||bone==15?1.:bone==4||bone==6?1.-smoothstep(-.28,-.10,vOwn.y):0.;
  if(where_>=.01){
    float drip=n31(vec3(q.x*34.,q.y*3.5,q.z*34.))*.62+n31(q*21.)*.38;
    gore=smoothstep(.60,.74,drip+.42*where_*(.25+l2.w)-.13+.12*(mid-.5));
    clot=gore*.8;
  }
  // Then every hole you have put in it, where you put it, running down.
  if(state3.w>.5){ vec3 o=vOwn; for(int i=0;i<4;i++){ vec4 w=texel(96+i); if(w.w<=0.||int(w.w)-1!=bone) continue; vec3 d=o-w.xyz; float age=fract(w.w)*10.,big=.55+.45*float(i%2),r=length(d)+.010*(mid-.5)+.008*(tone-.5);
      float side=length(d.xz)+.012*(n31(vec3(q.y*26.,q.x*8.,seed))-.5),run=smoothstep(.026,.012,side*(1.+2.2*max(0.,-d.y)))*step(d.y,0.)*smoothstep(-.34*min(1.,age*.5)-.02,-.34*min(1.,age*.5)+.05,d.y);
      gore=max(gore,max(smoothstep(.085,.050,r)*.92,run)); clot=max(clot,smoothstep(.05,.03,r)); float hole=smoothstep(.027,.017,r); if(hole>0.){ hole*=strength; colour=mix(colour,stain(mix(vec3(.24,.025,.020),vec3(.030,.004,.004),smoothstep(.018,.008,r))),hole); height-=hole*.010; cavity*=1.-.6*hole; } height+=smoothstep(.040,.030,r)*(1.-hole)*.0022; } }
  { vec3 fresh=mix(vec3(.230,.010,.008),vec3(.075,.004,.005),clamp(clot+.5*(1.-mid),0.,1.)); gore*=strength; colour=mix(colour,stain(fresh),gore*.93); rough=mix(rough,.13+.16*mid,gore); metal*=1.-gore; wetness=mix(wetness,1.,gore); glowing*=1.-.8*gore; }
  // Burnt, and frozen where they stood.
  if(state2.x>0.){ float k=clamp(state2.x,0.,1.),crust=smoothstep(.75-.6*k,.95-.5*k,tone+.3*mid); colour=mix(colour,vec3(.016,.013,.011),crust*.95); rough=mix(rough,.92,crust); wetness*=1.-crust; glowing+=vec3(1.,.30,.05)*smoothstep(.10,.0,abs(n31(q*13.+vec3(0.,-clock*.35,0.))-.5))*crust*k*1.4; }
  float dirt=1.-smoothstep(.27,.73,cavity+(mid-.5)*.23); colour*=1.-.36*dirt; colour=max(colour,vec3(0.)); diffuseColor.rgb=colour; rough_=clamp(rough,.06,1.); metal_=clamp(metal,0.,1.); height_=height*(1.-.80*smoothstep(.0025,.010,px)); wet_=wetness*(1.-.6*dirt); cav_=cavity; thin_=thinness;`
// What a cut shows: the picture is worked out on the cutting plane itself, not on
// the far wall of the skin, so a stump is solid.
const inside = `if(vPart>.5&&!gl_FrontFacing){
    int k=vWho.y*4;
    vec4 rx=texel(k),ry=texel(k+1),rz=texel(k+2),plane=texel(k+3);
    vec3 toEye=cameraPosition-vec3(rx.w,ry.w,rz.w);
    vec3 vEye=(rx.xyz*toEye.x+ry.xyz*toEye.y+rz.xyz*toEye.z)/max(1e-6,dot(rx.xyz,rx.xyz));
    vec3 vFace=-(viewMatrix*vec4(dot(rx.xyz,plane.xyz),dot(ry.xyz,plane.xyz),dot(rz.xyz,plane.xyz),0.)).xyz;
    vec3 way=vOwn-vEye,P=vEye-way*(dot(plane.xyz,vEye)+plane.w)/dot(plane.xyz,way),m=P+vAt-vOwn; int bone=vWho.y; float layer=float(vWho.z); bool limb=bone>2&&bone<16; float r=length(P.xz),grit=fbm(m*46.),strand=n31(m*85.);
    vec3 meat=mix(vec3(.260,.022,.020),vec3(.090,.008,.010),smoothstep(.35,.65,n31(m*24.)))*(.55+.8*strand),fat=vec3(.52,.40,.24); float seam=smoothstep(.040,.0,abs(n31(m*15.+3.)-.5)); meat=mix(meat,fat*.6,seam*.55); float bony=0.,marrow=0.;
    if(layer>3.5&&layer<4.5) bony=1.; else if(layer>2.5&&layer<3.5) meat=vec3(.24,.20,.17)*(.6+.6*grit); else if(layer<1.5) meat=vec3(.030,.030,.028)*(.5+grit);
    else if(limb){ bony=smoothstep(.0225,.0195,r+.005*(grit-.5)); marrow=smoothstep(.0110,.0075,r); }
    else if(bone==2){ vec2 c=P.xz-vec2(0.,.015); float d=length(c); bony=smoothstep(.0215,.018,length(c+vec2(0.,.012))); marrow=smoothstep(.0105,.007,length(c-vec2(0.,.026))); meat=mix(meat,vec3(.02,.002,.003),marrow); }
    else { vec2 c=P.xz-vec2(0.,bone<1?-.01:.02+.13*clamp((P.y-.02)*1.7,0.,1.)); float d=length(c*vec2(.8,1.)),a=atan(c.x,c.y); bony=max(smoothstep(.032,.027,length(c+vec2(0.,.092))),smoothstep(.0135,.0100,length(vec2(d-.128,(fract(a*1.9)-.5)*.066)))); float gut=1.-abs(2.*n31(m*30.)-1.); meat=mix(meat,mix(vec3(.30,.12,.11),vec3(.36,.24,.20),gut)*(.4+.9*gut),smoothstep(.105,.085,d)*.8); }
    vec3 c=mix(meat,vec3(.66,.60,.47)*(.6+.5*grit),bony); c=mix(c,vec3(.24,.03,.025),marrow*.9); c=mix(c,vec3(.14,.006,.006),smoothstep(.55,.75,n31(m*8.+2.))*.5);
    if(bloodLevel<1.) c=bloodLevel==0.?stain(c):mix(vec3(.041,.031,.027),c,bloodLevel);
    vec3 n=normalize(vFace+.5*(vec3(n31(m*60.),n31(m*60.+5.),n31(m*60.+9.))-.5)),V=normalize(vViewPosition);
    vec3 light=ambientLightColor+(airTop*3.7)*(.35+.25*n.y)*.32+moonTone*max(0.,dot(n,moonDir))*.30;
    #if NUM_POINT_LIGHTS > 0
      for(int i=0;i<NUM_POINT_LIGHTS;i++){
        vec3 to=pointLights[i].position+vViewPosition;
        float d=max(.001,length(to));
        light+=pointLights[i].color*max(0.,dot(n,to/d))*getDistanceAttenuation(d,pointLights[i].distance,pointLights[i].decay)*.3;
      }
    #endif
    float gloss=pow(max(0.,dot(n,normalize(moonDir+V))),50.)+.25*pow(1.-clamp(dot(n,V),0.,1.),4.);
    gl_FragColor=vec4(c*light+(moonTone*.10+(airTop*3.7)*.05)*gloss*(1.-.6*bony),1.); }`
export function createSkin(bones, light, motion) {
  const own = { bones: { value: bones }, ...light, ...grain }
  const m = new T.MeshStandardMaterial({ side: T.DoubleSide })
  m.userData.lift = 1.22
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, own)
    s.vertexShader = vertex + s.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      ${bind}
      vBare=objectNormal;
      { vec3 n=vec3(dot(texel(k).xyz,objectNormal),dot(texel(k+1).xyz,objectNormal),dot(texel(k+2).xyz,objectNormal));
        if(influence>0.) n=mix(n,neighbour(vec4(objectNormal,0.),row),influence);
        objectNormal=normalize(n);
      } vUp=objectNormal.y;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + place + `vWho=ivec3(row,bone,int(made.y+.5)); vLit=made.w/127.; vCav=wear.x; vEdge=wear.y*2.-1.; {
        float s=state.y; vAt=vOwn+vec3(fract(s*7.31),fract(s*3.17),fract(s*5.93))*7.;
        // Continue the same texture across the three overlapping bones.
        if(state.x==1.&&(bone==11||bone==17||bone==18)) vAt.y-=bone==11?0.:bone==17?.30:.60;
        else vAt+=float(bone)*vec3(.37,.0,.19);
      }`)
    // Clear a swinging arm or lamp before it crosses the lens. In
    // Comfort begin earlier, especially on a falling body. Keep faces
    // outside the immediate near plane solid at striking distance.
    const clearEye = `float eyeDist=dot(vViewPosition,vViewPosition);
      if(eyeDist<(comfort?1.:.49)) {
        bool reach=(vWho.y>=3&&vWho.y<=6)||vWho.y==11||vWho.y==14||vWho.y==15;
        bool fallen=vWho.x>=32;
        float end=fallen?.49:reach?.064:.017;
        float start=end>.02?.012:.003;
        if(comfort){
          // A killing blow changes rows immediately. Ease the wider
          // clearance over the first few frames using the actual time
          // since the fall, so the face does not vanish on impact.
          end=reach?.23:.0784;
          start=reach?.04:.0144;
          if(fallen) {
            float age=texel(90).z;
            float keep=smoothstep(.16,1.,eyeDist);
            if(age<.12) keep=mix(smoothstep(start,end,eyeDist),keep,smoothstep(0.,.12,age));
            if(keep<order4()) discard;
            end=0.;
          }
        }
        if(eyeDist<end && smoothstep(start,end,eyeDist)<order4()) discard;
      }\n`
    s.fragmentShader = head + 'float rough_,metal_,height_,wet_,cav_,thin_,thinness,rimLight_; vec3 glowing,grainSlope;\n' + reach + fast + s.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + gone + clearEye)
      .replace('#include <color_fragment>', '#include <color_fragment>\n{ ' + recipe + ' }')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rough_;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metal_;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=bump(-vViewPosition,normal,height_,1.,faceDirection); normal=dent(-vViewPosition,normal,vAt,grainSlope,faceDirection);')
      .replace('#include <emissivemap_fragment>', `{ vec3 V=normalize(vViewPosition),N=normalize(normal); float face=clamp(dot(N,V),0.,1.),fres=pow(1.-face,5.);
        // The sky and the wet ground, mirrored: this is most of what says wet.
        vec3 R=reflect(-V,N),W=normalize((vec4(R,0.)*viewMatrix).xyz); float gloss=1.-rough_; vec3 air=mix(airLow,airTop,smoothstep(-.25,.75,W.y))*(1.+1.5*smoothstep(.65,1.,W.y)); vec3 F=mix(vec3(.035),diffuseColor.rgb,metal_); F+=(1.-F)*fres*gloss; totalEmissiveRadiance+=air*F*(.25+.75*gloss*gloss)*mix(.35,1.,wet_)*cav_;
        totalEmissiveRadiance+=(airTop+vec3(.032,.068,.078))*pow(1.-face,2.4)*.69*rimLight_*(.23+.77*cav_)*(1.-.6*gloss)+diffuseColor.rgb*mix(airLow,airTop,.5+.5*W.y)*.34*cav_*(1.-metal_);
        // Thin parts let the light behind them through, reddened.
        if(thin_>0.){ float back=max(0.,dot(-N,moonDir))*.6+.4*pow(max(0.,dot(-V,moonDir)),3.); totalEmissiveRadiance+=diffuseColor.rgb*mix(vec3(1.),vec3(1.5,.55,.42),.6)*moonTone*back*thin_*.22; }
        totalEmissiveRadiance+=glowing; float lamp=vLit*texel(89).z; if(lamp>0.) totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.55,.2)*lamp*lamp*3.;
        float shock=texel(89).y; if(shock>0.) totalEmissiveRadiance+=vec3(.35,.65,1.)*shock*(pow(1.-face,2.)*1.6+smoothstep(.03,.0,abs(n31(vAt*11.+floor(clock*18.))-.5))*2.2); }`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=cav_; reflectedLight.directDiffuse*=mix(.55,1.,cav_); reflectedLight.directSpecular*=mix(.3,1.,cav_); { float m=max(reflectedLight.directDiffuse.r,reflectedLight.directDiffuse.g); reflectedLight.directDiffuse/=1.+.55*max(0.,m-.45); reflectedLight.directSpecular=min(reflectedLight.directSpecular,vec3(4.)); }')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n' + inside)
    trackBody(s, motion)
  }
  m.customProgramCacheKey = () => 'breakwater-dead'
  const d = new T.MeshDepthMaterial({ side: T.DoubleSide })
  d.onBeforeCompile = s => { Object.assign(s.uniforms, own); s.vertexShader = vertex + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + bind + place); s.fragmentShader = 'varying float vCut; flat varying float vFade,vPart,vBlend;\n' + dots + s.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif(vCut<0.||vFade<.12) discard;') }
  d.customProgramCacheKey = () => 'breakwater-dead-depth'
  return { m, d, own }
}
