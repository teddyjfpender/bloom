// The camera's glass: contact shading and light shafts from depth, height fog,
// lit air and wet reflections; several frames rebuilt into one sharper picture;
// then bloom, film and grading. Everything before the film stays in linear light.
import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { FIRES, hall, reach } from './glow.js'
import { brush, inks } from './impact.js'
import { FLARES, flareReach, flares } from './flares.js'
import { glass } from './smoke.js'
import { createTrace, paths } from './trace.js'

const vertexShader = 'varying vec2 at; void main(){ at=uv; gl_Position=vec4(position.xy,0.,1.); }'
const view = `varying vec2 at; uniform sampler2D depth; uniform mat4 unproject; uniform vec2 size;
  vec3 seen(vec2 p){vec4 q=unproject*vec4(vec3(p,texture2D(depth,p).r)*2.-1.,1.);return q.xyz/q.w;}\n`
// Noise that never lines up between neighbours, moved on every frame so that the
// frames before it fill the gaps.
const dither = 'uniform float tick; float grit(vec2 p){ return fract(52.9829189*fract(dot(floor(p)+5.588238*tick,vec2(.06711056,.00583715)))); }\n'
// Red: how open each point is to its surroundings. Green: how much sky lies
// between it and the sun. Blue: whether something close by keeps the key light
// off it, too small for the shadow map. All are noisy here and blurred when used.
const gather = view + dither + `uniform float veil; uniform vec3 burst,keyDir; uniform mat4 project;
  void main(){ vec2 px=1./size,here=(floor(at*size)+.5)*px; vec3 o=seen(here); float grain=grit(gl_FragCoord.xy),shaft=0.,shade=1.,touch=1.;
    if(burst.z>0.&&veil>0.){ vec2 way=(burst.xy-at)/12.; for(int i=0;i<12;i++) shaft+=step(.99985,texture2D(depth,clamp(at+way*(float(i)+grain),0.,1.)).r); vec2 off=(burst.xy-at)*vec2(size.x/size.y,1.); shaft=shaft/12.*exp(-dot(off,off)*3.)*burst.z; }
    if(-o.z<90.){ vec3 r=seen(here+vec2(px.x,0.))-o,l=o-seen(here-vec2(px.x,0.)),u=seen(here+vec2(0.,px.y))-o,d=o-seen(here-vec2(0.,px.y)); vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(u.z)<abs(d.z)?u:d));
      // Two rings: one the size of a hand for contact, one the size of a body.
      float turn=grain*6.2832,sum=0.;
      for(int i=0;i<12;i++){ bool wide=i>5; float world=wide?.75:.17,span=clamp(world/-o.z*size.y*1.6,3.,size.y*.16),k=(float(wide?i-6:i)+.3+.7*grain)/6.,a=turn+float(i)*2.39996; vec3 v=seen(at+vec2(cos(a),sin(a))*k*span*px)-o; float m=length(v)+1e-5; sum+=max(0.,dot(n,v)/m-.10)*smoothstep(world*2.,world*.4,m); }
      shade=clamp(1.-sum*.24,0.,1.); shade*=shade;
      if(veil>0.&&-o.z<16.&&dot(n,keyDir)>.05){ vec3 p=o+n*(.004-.002*o.z); for(int i=0;i<7;i++){ vec3 q=p+keyDir*(.045*(float(i)+grain+.2)); vec4 c=project*vec4(q,1.); vec2 e=c.xy/c.w*.5+.5; float z=seen(e).z-q.z; if(z>.012&&z<.22) touch=min(touch,.12*float(i)); } } }
    gl_FragColor=vec4(shade,shaft,touch,1.); }`
// Light caught by the air: a few steps along each line of sight through the
// light of the hall, thicker near the floor and drifting.
const mist = view + dither + reach + flareReach + `uniform float clock,veil; uniform vec3 eye; uniform mat3 turn;
  void main(){ vec3 ray=turn*seen(at); float far=min(length(ray),26.); vec3 v=normalize(ray),sum=vec3(0.); float stepped=far/9.,t=stepped*grit(gl_FragCoord.xy);
    if(veil>0.&&hallOn>.5) for(int i=0;i<9;i++,t+=stepped){ vec3 p=eye+v*t; if(p.y<0.) break; Air a=airAt(p); vec3 lit=a.mean*.8; for(int f=0;f<${FIRES};f++) lit+=fireHue[f]*(min(fireFade(length(fireAt[f].xyz-p),fireAt[f].w),.30)*a.seen[f]*.30);
      for(int f=0;f<${FLARES};f++){ if(f>=flareCount) break; vec3 to=flareAt[f].xyz-p; lit+=flareHue[f]*min(flareFade(dot(to,to),flareAt[f].w),.55)*.16; }
      vec3 w=p*.55+vec3(clock*.10,-clock*.03,clock*.06); float drift=.55+.45*sin(w.x+1.7*sin(w.z*.9))*sin(w.z*1.3+w.y+sin(w.x*.7)); sum+=lit*(exp(-p.y*.38)*drift*stepped*smoothstep(2.,9.,t)); }
    sum*=.26; gl_FragColor=vec4(sum*veil/(1.+2.*max(sum.r,max(sum.g,sum.b))*veil),1.); }`
const settle = view + dither + `uniform sampler2D colour,hints,airlight,smoke; uniform float smoky; uniform float veil; uniform vec3 fog,sun,dir,eye; uniform mat3 turn; uniform mat4 project; uniform float clock;
  void main(){ vec4 c=texture2D(colour,at); vec3 o=seen(at),air_=vec3(0.); vec2 px=1./size; vec3 sum=vec3(0.); float total=0.;
    for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec2 p=at+vec2(x,y)*px*2.2; float z=seen(p).z,w=1./(1.+abs(z-o.z)*12./max(1.,-o.z*.2)); sum+=texture2D(hints,p).rgb*w; air_+=texture2D(airlight,at+vec2(x,y)*px*4.).rgb*w; total+=w; } sum/=total; air_/=total;
    vec3 col=min(c.rgb,vec3(24.)); float bright=dot(col,vec3(.3,.6,.1)); vec3 beam=sun*sum.g*sum.g*.16;
    if(-o.z<140.){
      // Wet stone shows what stands on it. Its surface writes how wet it is into alpha.
      float wet=clamp(1.-c.a,0.,1.); if(wet>.12&&veil>0.&&-o.z<40.){ vec3 up=vec3(0.,1.,0.)*turn,to=normalize(o); vec3 w=turn*o+eye; up=normalize(up+vec3(sin(w.x*9.+sin(w.z*5.)),0.,sin(w.z*8.+sin(w.x*6.)))*.012); vec3 r=reflect(to,up); float fres=.05+.95*pow(1.-max(dot(-to,up),0.),4.),t=.05,grain=grit(gl_FragCoord.xy); vec3 got=vec3(0.); float hit=0.;
        for(int i=0;i<18;i++){ float s=.05+t*.22; t+=s*(i==0?grain+.3:1.); vec3 q=o+r*t; if(q.z>-.05) break; vec4 k=project*vec4(q,1.); vec2 e=k.xy/k.w*.5+.5; if(e.x<0.||e.x>1.||e.y<0.||e.y>1.) break; float d=seen(e).z-q.z; if(d>0.&&d<s*1.4+.12){ vec2 rim=smoothstep(vec2(0.),vec2(.08),e)*smoothstep(vec2(1.),vec2(.92),e); got=min(texture2D(colour,e).rgb,vec3(5.)); hit=rim.x*rim.y; break; } }
        col=mix(col,got,hit*fres*smoothstep(.12,.6,wet)*.85); }
      col*=mix(sum.r*mix(.45,1.,sum.b),1.,smoothstep(.8,2.5,bright));
      if(veil>0.){ vec3 ray=turn*o; float far=length(ray); vec3 v=ray/far; float k=.17,rise=v.y*far*k,lay=abs(rise)<.01?1.:(1.-exp(-rise))/rise; float thick=veil*far*(exp(-max(eye.y,0.)*k)*lay*.95+.22)*(1.+.42*smoothstep(11.,24.,far)),s=max(dot(v,dir),0.); vec3 air=fog*(.75+.35*max(v.y,0.))+sun*(.012+.10*pow(s,14.)); col=mix(air,col,exp(-thick)); } } else beam*=.3;
    // No point may hand bloom more light than molten steel has, or one glint floods the picture.
    if(smoky>.5){ vec4 k=texture2D(smoke,at); col=col*(1.-k.a)+k.rgb; }
    col+=beam+air_; gl_FragColor=vec4(col*5./max(5.,max(col.r,max(col.g,col.b))),1.); }`
// Each frame looks through a slightly different corner of every pixel. This lays
// it over the frames before, moved to where the camera and every moving part are
// now (trace.js), and keeps only what the new frame could still agree with, so
// nothing trails. Where there is no past to use, steps along an edge are found
// and smoothed in the new frame alone.
const resolve = view + `uniform sampler2D now,past,trail; uniform vec2 shake,wide; uniform mat4 toWorld,wasSeen; uniform float keep;
  vec3 squash(vec3 c){ c=c/(1.+max(c.r,max(c.g,c.b))); return vec3(dot(c,vec3(.25,.5,.25)),c.r-c.b,dot(c,vec3(-.25,.5,-.25))); }
  vec3 open(vec3 y){ float t=y.x-y.z; vec3 c=max(vec3(t+y.y*.5,y.x+y.z,t-y.y*.5),0.); return c/max(1.-max(c.r,max(c.g,c.b)),.004); }
  // Reads along an edge, not across it, so its steps run together.
  vec3 even(vec2 q,vec2 px,vec3 fresh,float k){ vec2 p=(q+shake)*px; float a=squash(texture2D(now,p+vec2(-.5,.5)*px).rgb).x,b=squash(texture2D(now,p+vec2(.5,.5)*px).rgb).x,c=squash(texture2D(now,p+vec2(-.5,-.5)*px).rgb).x,d=squash(texture2D(now,p+vec2(.5,-.5)*px).rgb).x,top=max(max(a,b),max(c,d)),low=min(min(a,b),min(c,d)); if(top-low<max(.015,top*.08)) return fresh;
    vec2 way=vec2(c+d-a-b,a+c-b-d); float thin=1./(min(abs(way.x),abs(way.y))+(a+b+c+d)*.03+.004); way=clamp(way*thin,vec2(-8.),vec2(8.))*px; vec3 in_=.5*(squash(texture2D(now,p-way/6.).rgb)+squash(texture2D(now,p+way/6.).rgb)),out_=.5*in_+.25*(squash(texture2D(now,p-way*.5).rgb)+squash(texture2D(now,p+way*.5).rgb));
    return mix(fresh,out_.x<low||out_.x>top?in_:out_,k); }
  void main(){ vec2 px=1./size,q=at*size,mid=floor(q)+.5; vec3 sum=vec3(0.),m1=vec3(0.),m2=vec3(0.); float total=0.,near=1.,best=0.; vec2 closest=mid*px; vec3 lo=vec3(9.),hi=vec3(-9.);
    for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec2 s=mid+vec2(x,y),p=s*px; vec3 c=squash(texture2D(now,p).rgb); vec2 d=s-shake-q; float w=exp(-2.4*dot(d,d)); sum+=c*w; total+=w; best=max(best,w); m1+=c; m2+=c*c; lo=min(lo,c); hi=max(hi,c); float z=texture2D(depth,p).r; if(z<near){ near=z; closest=p; } }
    vec3 fresh=clamp(sum/total,lo,hi);     vec4 v=unproject*vec4(vec3(closest,near)*2.-1.,1.),w=toWorld*vec4(v.xyz/v.w,1.),b=wasSeen*w,a=project_*vec4(v.xyz/v.w,1.),k=texture2D(trail,closest); vec2 then=at+(b.xy/b.w-a.xy/a.w)*.5; float deep=-v.z/v.w,due=b.w; if(k.a>.5&&abs(k.z-deep)<.3){ then=at-k.xy; due=k.z; }
    if(any(lessThan(then,vec2(0.)))||any(greaterThan(then,vec2(1.)))||b.w<=0.||keep<=0.){ gl_FragColor=vec4(open(even(q,px,fresh,1.)),deep); return; }
    // Something nearer stood here a moment ago, so what was seen then is not this.
    float gone=smoothstep(.06,.14,1.-texture2D(past,then).a/due)*step(due,60.); if(gone>.99){ gl_FragColor=vec4(open(even(q,px,fresh,1.)),deep); return; }
    // A sharp cubic read, in five taps.
    vec2 t=then*wide-.5,g=fract(t),h=floor(t)+.5; vec2 w0=g*(-.5+g*(1.-.5*g)),w1=1.+g*g*(-2.5+1.5*g),w2=g*(.5+g*(2.-1.5*g)),w3=g*g*(-.5+.5*g),w12=w1+w2,p0=(h-1.)/wide,p3=(h+2.)/wide,p12=(h+w2/w12)/wide;
    float k0=w12.x*w0.y,k1=w0.x*w12.y,k2=w12.x*w12.y,k3=w3.x*w12.y,k4=w12.x*w3.y; vec3 old=squash(max((texture2D(past,vec2(p12.x,p0.y)).rgb*k0+texture2D(past,vec2(p0.x,p12.y)).rgb*k1+texture2D(past,p12).rgb*k2+texture2D(past,vec2(p3.x,p12.y)).rgb*k3+texture2D(past,vec2(p12.x,p3.y)).rgb*k4)/(k0+k1+k2+k3+k4),0.));
    m1/=9.; vec3 dev=sqrt(max(m2/9.-m1*m1,0.)),span=dev*mix(1.6,1.1,min(1.,length((then-at)*wide)*.12))+.002,off=(old-fresh)/span; float far=max(abs(off.x),max(abs(off.y),abs(off.z))); if(far>1.){ old=fresh+(old-fresh)/far;
      fresh=even(q,px,fresh,smoothstep(1.,2.6,far)); }
    float blend=mix(.05,.13,best); blend=mix(blend,.6,smoothstep(2.,7.,far)); gl_FragColor=vec4(open(mix(old,fresh,max(blend,gone))),deep); }`.replace('project_*', 'steady*').replace('uniform float keep;', 'uniform float keep; uniform mat4 steady;')
// Bloom: halve the picture five times, then add the sizes back together.
const shrink = `varying vec2 at; uniform sampler2D from; uniform vec2 px; uniform float cut; void main(){ vec3 s=vec3(0.); float n=0.; for(int y=0;y<2;y++) for(int x=0;x<2;x++){ vec3 c=texture2D(from,at+(vec2(x,y)-.5)*2.*px).rgb; float l=max(c.r,max(c.g,c.b)); if(cut>0.) c*=smoothstep(cut*.8,cut*2.,l); c=min(c,vec3(9.)); float w=1./(1.+(cut>0.?l:0.)*.5); s+=c*w; n+=w; } gl_FragColor=vec4(s/n,1.); }`
const spread = `varying vec2 at; uniform sampler2D from; uniform vec2 px; void main(){ vec3 s=texture2D(from,at).rgb*4.; for(int i=0;i<4;i++){ vec2 d=vec2(i<2?-1.:1.,i%2==0?-1.:1.); s+=texture2D(from,at+d*px).rgb*2.+texture2D(from,at+vec2(d.x*(i%2==0?2.:0.),d.y*(i%2==0?0.:2.))*px).rgb; } gl_FragColor=vec4(s/16.*.92,1.); }`
// Develop the film: sharpen, add the glow, then a curve with a soft shoulder that
// bends hot colours toward white late and never quite reaches it. Shadows take
// the colour of the air of the place.
const develop = `varying vec2 at; uniform sampler2D from,glowing; uniform vec2 wide; uniform float glow,exposure,crisp; uniform vec3 air;
  vec3 curve(vec3 c){ c=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*c; c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081); return mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c; }
  void main(){ vec2 px=1./wide; vec3 c=texture2D(from,at).rgb,n=texture2D(from,at+vec2(0.,px.y)).rgb,s=texture2D(from,at-vec2(0.,px.y)).rgb,e=texture2D(from,at+vec2(px.x,0.)).rgb,w=texture2D(from,at-vec2(px.x,0.)).rgb;
    vec3 lo=min(c,min(min(n,s),min(e,w))),hi=max(c,max(max(n,s),max(e,w))); float edge=max(hi.g-lo.g,hi.r-lo.r)/(max(hi.g,hi.r)+.04); c=clamp(c+(c-(n+s+e+w)*.25)*crisp*(1.-.75*smoothstep(.35,.85,edge))/(1.+hi),lo*.8,hi*1.15);
    c+=texture2D(glowing,at).rgb*glow; float l=dot(c,vec3(.3,.6,.1)); c+=air*.014*exp(-l*14.); c=curve(c*exposure/.6); c=clamp(c,0.,1.)*.975; c=mix(1.055*pow(c,vec3(1./2.4))-.055,c*12.92,vec3(lessThan(c,vec3(.0031308)))); gl_FragColor=vec4(c,1.); }`
const grade = { uniforms: { tDiffuse: { value: null }, clock: { value: 0 }, hurt: { value: 0 }, tinge: { value: new T.Vector3(1, 1, 1) }, pale: { value: 0 } }, vertexShader,
  fragmentShader: `varying vec2 at; uniform sampler2D tDiffuse; uniform float clock,hurt,pale; uniform vec3 tinge;
    void main(){ vec2 c=at-.5; float r=dot(c,c); vec2 o=c*r*(.0022+.02*hurt); vec3 p=vec3(texture2D(tDiffuse,at+o).r,texture2D(tDiffuse,at).g,texture2D(tDiffuse,at-o).b);
      float l=dot(p,vec3(.3,.59,.11)); // The colour of the place, and how much of it the dark has taken. Red is what is left.
      p=mix(vec3(l),p,1.06*(1.-pale*(1.-smoothstep(.12,.5,p.r-max(p.g,p.b)))))*tinge; p=mix(p*vec3(.92,.99,1.07),p*vec3(1.045,1.,.95),smoothstep(.05,.6,l)); p=mix(p,p*p*(3.-2.*p),.26); p*=1.-.7*r; p=mix(p,p*vec3(1.1,.30,.22)+vec3(.10,0.,0.),hurt*smoothstep(.06,.5,r));
      p+=(fract(sin(dot(gl_FragCoord.xy+fract(clock)*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.016*(1.-l*.6); gl_FragColor=vec4(p,1.); }` }

// An impact frame. The scene is crushed to page, ink and one hot colour from its
// brightness and the edges in its depth, and strokes of ink burst from the hit.
// Fighters near the blow are cut out as silhouettes. Once the picture snaps back,
// the last strokes fly off its edges and a ring of bent light runs outward.
const press = view + `uniform sampler2D tDiffuse,rays; uniform mat3 turn; uniform vec3 eye,hit,page,ink,hot; uniform vec4 ring; uniform vec2 centre,way; uniform float amount,lines,zoom,night,slash,seed,star,ground;
${brush}  // Every stroke is a wedge between two radii, ragged down its sides and split
  // into bristles where the brush runs dry.
  float strokes(vec2 d){ float r=length(d),turnTo=atan(d.y,d.x)-atan(way.y,way.x)*(1.-ground),s=fract(turnTo/6.2831853+1.)*128.,home=floor(s),sum=0.;
    for(float j=-3.;j<4.;j++){ float i=mod(home+j,128.); vec4 k=texelFetch(rays,ivec2(int(i),0),0); float t=(r-k.x)/k.y; if(k.y<=0.||t<0.||t>1.) continue;
      float line=step(2.,k.y),half_=k.z*mix(smoothstep(0.,.16,t)*(1.-.75*t*t),min(1.,(r-k.x)*2.6),line); half_*=1.+k.w*(n2(vec2(r*(22.+18.*line),i*7.3+seed))-.5)*1.5;
      float off=abs(s-(home+j+.5)),edge=fwidth(r)*20.4/max(r,.02)+.02,body=smoothstep(half_+edge,half_-edge,off);
      float dry=smoothstep(.45,1.,line>.5?1.-min(1.,(r-k.x)*3.):t),hair=n2(vec2(s*9.,r*5.+i)); body*=smoothstep(dry-.22,dry+.02,hair+.02); sum=max(sum,body); }
    return sum; }
  void main(){ vec2 asp=vec2(size.x/size.y,1.),p=centre+(at-centre)/zoom,d=(p-centre)*asp,e=vec2(d.x,d.y/ring.w); float r=length(d),R=length(e);
    float band=ring.y>0.?(R-ring.x)/(.030+.10*ring.x):9.,push=band*exp(-band*band)*ring.y*smoothstep(0.,.05,R); vec2 bend=normalize(d+1e-5)/asp*push*.050;
    vec3 c=vec3(texture2D(tDiffuse,p-bend*1.18).r,texture2D(tDiffuse,p-bend).g,texture2D(tDiffuse,p-bend*.82).b); float crest=exp(-band*band*7.)*ring.y; c+=c*crest*.55+hot*crest*.05;
    float mark=strokes(vec2(d.x,d.y/mix(1.,ring.w,ground)));
    if(amount>0.){
      float grain=n2(gl_FragCoord.xy*.55),wash=n2(at*asp*vec2(7.,9.)+seed); vec2 px=1.5/size; vec3 o=seen(p),world=turn*o+eye;
      // One over depth is flat across any flat surface, so only real edges bend it.
      float z=1./-o.z,l=1./-seen(p-vec2(px.x,0.)).z,g=1./-seen(p+vec2(px.x,0.)).z,u=1./-seen(p+vec2(0.,px.y)).z,b=1./-seen(p-vec2(0.,px.y)).z,bent=(abs(l+g-2.*z)+abs(u+b-2.*z))/z,line=smoothstep(.010,.035,bent);
      float figure=smoothstep(.05,.16,world.y)*smoothstep(5.4,4.9,length(world.xz-hit.xz))*step(-o.z,60.),halo=0.; vec2 wide=5./size;
      for(int i=0;i<8;i++){ float a=float(i)*.7854; vec2 q=p+vec2(cos(a),sin(a))*wide; vec3 w=turn*seen(q)+eye; halo=max(halo,smoothstep(.05,.16,w.y)*smoothstep(5.4,4.9,length(w.xz-hit.xz))); } halo*=1.-figure;
      float lum=dot(c,vec3(.3,.59,.11)),warm=smoothstep(.38,.46,c.r-c.b+(grain-.5)*.1)*smoothstep(.74,.84,c.r); lum+=(grain-.5)*.10;
      // Behind the fighters: the page, with the architecture brushed in.
      float near=smoothstep(1.15,.12,r),shade=smoothstep(.02,-.02,lum-mix(.20,.10,near)-(wash-.5)*.10); float back=mix(1.-shade*.72,shade*.0+.0,night); back=mix(back,1.-back,line*.8*(1.-night)+line*.42*night);
      if(night<.5) back*=mix(.52,1.,smoothstep(1.25,.25,r+(wash-.5)*.3)); else back=max(back,smoothstep(.012,-.012,r-.085-(wash-.5)*.10));
      back=mix(back,night,mark);
      // Fighters: solid ink with a few hard lights, on a thin rim of page.
      float lit=smoothstep(-.02,.03,lum-mix(.56,.50,near)); float body=max(lit*mix(.85,1.,night),line*mix(.0,.9,night));
      float v=mix(back,mix(1.,back,night),halo*.95); v=mix(v,body,figure);
      if(star>0.){ vec2 q=mat2(.94,-.342,.342,.94)*d; float s=.0055/(abs(q.x*q.y)*9.+.0042)*smoothstep(.75,.0,r)*star; v=max(v,smoothstep(.42,.60,s+smoothstep(.075,.02,r))); }
      if(slash>0.){ vec2 q=vec2(dot(d,way),dot(d,vec2(-way.y,way.x))); q.y+=q.x*q.x*.10; float t=abs(q.x)/(.80*slash),w=.021*slash*(1.-t*t)*(1.+.5*(n2(vec2(q.x*26.,seed))-.5)),cut=t<1.?smoothstep(w+.003,w-.003,abs(q.y)):0.,lip=t<1.?smoothstep(w*2.3+.004,w*2.3-.004,abs(q.y+w*.5))*step(.35,n2(vec2(q.x*13.,q.y*190.+seed))):0.; v=mix(v,0.,lip); v=mix(v,1.,cut); }
      vec3 tone=mix(ink,page*(.93+.10*grain),clamp(v,0.,1.)); tone=mix(tone,hot,warm*figure*(1.-mark*.5)); c=mix(c,tone,amount);
    } else c=mix(c,ink,mark*lines);
    gl_FragColor=vec4(c,1.); }`

// Where in the pixel each frame looks: eight spots that cover it evenly.
const halton = (i, b) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / b)) r += (f /= b) * (i % b); return r }, spots = Array.from({ length: 16 }, (_, i) => [halton(i + 1, 2) - .5, halton(i + 1, 3) - .5])
export function createLens(renderer, scene, camera) {
  const half = { type: T.HalfFloatType }, make = (o = {}) => new T.WebGLRenderTarget(1, 1, { ...half, depthBuffer: false, ...o }), target = make({ depthBuffer: true }), hints = make(), air = make(), fumes = make(), settled = make(), history = [make(), make()], plain = { type: T.UnsignedByteType }, print = [make(plain), make(plain)], glows = Array.from({ length: 6 }, () => make())
  target.depthTexture = new T.DepthTexture(1, 1, T.UnsignedIntType)
  // How far each moving part has gone across the picture, and how deep it lies there.
  const steps = new T.WebGLRenderTarget(1, 1, { ...half, minFilter: T.NearestFilter, magFilter: T.NearestFilter }), trace = createTrace()
  const eye = { depth: { value: target.depthTexture }, unproject: { value: new T.Matrix4() }, project: { value: new T.Matrix4() }, size: { value: new T.Vector2() }, veil: { value: 0 }, burst: { value: new T.Vector3() }, keyDir: { value: new T.Vector3() }, tick: { value: 0 }, clock: { value: 0 }, colour: { value: target.texture }, hints: { value: hints.texture }, airlight: { value: air.texture }, smoke: { value: fumes.texture }, smoky: { value: 0 }, fog: { value: new T.Color() }, sun: { value: new T.Color() }, dir: { value: new T.Vector3() }, eye: { value: new T.Vector3() }, turn: { value: new T.Matrix3() } }
  const quad = (shader, own = eye) => new FullScreenQuad(new T.ShaderMaterial({ uniforms: own, vertexShader, fragmentShader: shader, depthTest: false, depthWrite: false })), first = quad(gather), hazy = quad(mist, { ...eye, ...hall, ...flares }), second = quad(settle)
  const blend = quad(resolve, { ...eye, now: { value: settled.texture }, past: { value: null }, trail: { value: steps.texture }, shake: { value: new T.Vector2() }, wide: { value: new T.Vector2() }, toWorld: { value: new T.Matrix4() }, wasSeen: { value: new T.Matrix4() }, steady: { value: new T.Matrix4() }, keep: { value: 0 } })
  const down = quad(shrink, { from: { value: null }, px: { value: new T.Vector2() }, cut: { value: 0 } }), up = quad(spread, { from: { value: null }, px: { value: new T.Vector2() } }), film = quad(develop, { from: { value: null }, glowing: { value: glows[0].texture }, wide: blend.material.uniforms.wide, glow: { value: .5 }, exposure: { value: 1 }, crisp: { value: .5 }, air: { value: new T.Color() } }), last = quad(grade.fragmentShader, T.UniformsUtils.clone(grade.uniforms)), spot = new T.Vector3()
  up.material.blending = T.CustomBlending; up.material.blendSrc = up.material.blendDst = T.OneFactor; up.material.transparent = true
  const strokes = new T.DataTexture(new Float32Array(512), 128, 1, T.RGBAFormat, T.FloatType), stamp = quad(press, { ...eye, tDiffuse: { value: null }, rays: { value: strokes }, hit: { value: new T.Vector3() }, page: { value: new T.Color() }, ink: { value: new T.Color() }, hot: { value: new T.Color() }, ring: { value: new T.Vector4(0, 0, 1, 1) }, centre: { value: new T.Vector2(.5, .5) }, way: { value: new T.Vector2(1, 0) },
    ...Object.fromEntries(['amount', 'lines', 'zoom', 'night', 'slash', 'seed', 'star', 'ground'].map(k => [k, { value: k === 'zoom' ? 1 : 0 }])) })
  strokes.needsUpdate = true
  // Find the blow on the glass: its centre, which way it runs and how big a metre is there.
  const ahead = new T.Vector3(); function aim(punch) {
    const u = stamp.material.uniforms, tone = inks[punch.kind], [x, y, z] = punch.at, d = punch.dir; spot.set(x, y, z).applyMatrix4(camera.matrixWorldInverse); const far = Math.max(1.2, -spot.z), behind = spot.z > -.1
    spot.set(x, y, z).project(camera); if (behind) spot.set(0, 0, 0); u.centre.value.set(T.MathUtils.clamp(spot.x * .5 + .5, .08, .92), T.MathUtils.clamp(spot.y * .5 + .5, .08, .92))
    ahead.set(d[0], d[1], d[2]).normalize().multiplyScalar(.3); ahead.set(ahead.x + x, ahead.y + y, ahead.z + z).project(camera); let wx = (ahead.x - spot.x) * camera.aspect, wy = ahead.y - spot.y; const long = Math.hypot(wx, wy)
    // A blow straight into the picture has no direction there: lean it instead.
    if (behind || !(long > .02)) { wx = punch.seed % 2 ? .88 : -.88; wy = .47 } u.way.value.set(wx, wy).normalize()
    u.hit.value.set(x, y, z); u.page.value.fromArray(tone.page); u.ink.value.fromArray(tone.ink); u.hot.value.fromArray(tone.hot); u.night.value = tone.night
    const ground = punch.shock.flat < .9; u.ground.value = ground ? 1 : 0; u.ring.value.set(punch.shock.radius * camera.projectionMatrix.elements[5] / (2 * far), punch.shock.strength, 0, punch.shock.flat); u.star.value = punch.kind === 'parry' ? 1 : 0
    for (const k of ['amount', 'lines', 'zoom', 'slash', 'seed']) u[k].value = punch[k]; if (strokes.image.data !== punch.rays) strokes.image.data = punch.rays; strokes.needsUpdate = true
  }
  const paint = (pass, to) => { renderer.setRenderTarget(to); pass.render(renderer) }, straight = new T.Matrix4(), seenFrom = new T.Matrix4(), from = new T.Vector3(), facing = new T.Quaternion(); let turnOf = 0, tick = 0, held = 0
  const bare = new T.Color()
  // you: whoever the picture is of. Smoke between them and the camera is kept thin.
  function fume(veil, you) {
    const on = !!lens.soft?.children.some(o => o.visible); eye.smoky.value = on ? 1 : 0; if (!on) return
    glass.depth.value = target.depthTexture; glass.page.value.set(fumes.width, fumes.height); glass.reachOf.value.set(camera.near, camera.far); glass.hero.value = you ? Math.max(0, -spot.set(you.x, 1.2, you.z).applyMatrix4(camera.matrixWorldInverse).z) : 0; if (veil) { glass.sunIn.value.copy(veil.dir).transformDirection(camera.matrixWorldInverse); glass.sunHue.value.copy(veil.sun) }
    const was = renderer.getClearColor(bare).clone(), alpha = renderer.getClearAlpha(); renderer.setClearColor(0, 0); renderer.setRenderTarget(fumes); renderer.clear(); renderer.render(lens.soft, camera); renderer.setClearColor(was, alpha)
  }
  let frame = { calls: 0, triangles: 0 }, traced = null, glazed, steamed = null; renderer.info.autoReset = false
  const lens = {
    get frame() { return frame },
    // Build the shaders of these things for the target they will be drawn to, side
    // by side and off this thread.
    compile(list) { renderer.setRenderTarget(target); try { return renderer.compileAsync({ traverse: f => list.forEach(f), traverseVisible() { } }, camera, scene) } finally { renderer.setRenderTarget(null) } },
    // The same for the glass's own passes, once. They are drawn on a card without
    // normals: with them, three would build each shader twice. The smoke comes and
    // goes with the class, so it is built again whenever it is a new one.
    glaze: () => Promise.all([glazed ??= (() => {
      const card = new T.PlaneGeometry(2, 2).deleteAttribute('normal'), cards = new T.Scene(); for (const q of [first, hazy, second, blend, down, up, film, stamp, last]) cards.add(new T.Mesh(card, q.material)); renderer.setRenderTarget(print[0])
      // Then draw once with the ink, so the first great blow finds it ready.
      try { return renderer.compileAsync(cards, camera).then(() => { stamp.material.uniforms.tDiffuse.value = print[1].texture; stamp.material.uniforms.amount.value = 1; paint(stamp, print[0]); renderer.setRenderTarget(null) }) } finally { renderer.setRenderTarget(null) }
    })(), traced ??= (() => { renderer.setRenderTarget(steps); try { return renderer.compileAsync(trace.scene, camera) } finally { renderer.setRenderTarget(null) } })(), lens.soft === steamed ? null : (() => {
      const soft = steamed = lens.soft; renderer.setRenderTarget(fumes)
      try { return renderer.compileAsync(soft, camera).then(() => { if (soft !== lens.soft) return; const m = soft.children[0], was = m.visible; m.visible = true; fume(null, null); m.visible = was; renderer.setRenderTarget(null) }) } finally { renderer.setRenderTarget(null) }
    })()]),
    // The scene alone, for nobody to see: a shader costs most the first time it is drawn with.
    rehearse() { renderer.setRenderTarget(target); try { renderer.render(scene, camera) } finally { renderer.setRenderTarget(null) } },
    // The scene is drawn at one ratio and rebuilt from several frames at another.
    resize(w, h, ratio, inner = ratio) {
      const x = Math.max(1, Math.round(w * inner)), y = Math.max(1, Math.round(h * inner)), X = Math.max(1, Math.round(w * ratio)), Y = Math.max(1, Math.round(h * ratio)); for (const t of [target, settled, steps]) t.setSize(x, y); for (const t of [hints, fumes]) t.setSize(Math.ceil(x / 2), Math.ceil(y / 2)); air.setSize(Math.ceil(x / 4), Math.ceil(y / 4)); for (const t of [...history, ...print]) t.setSize(X, Y); glows.forEach((t, i) => t.setSize(Math.max(1, X >> i + 1), Math.max(1, Y >> i + 1)))
      eye.size.value.set(x, y); blend.material.uniforms.wide.value.set(X, Y); held = 0; lens.sharper = x / X
    },
    sharper: 1,
    // A scene of smoke, drawn after everything solid. It hides itself when there is none.
    soft: null,
    // What moves (trace.js), and a function that says whether a thing is on show.
    trace, shown: null,
    // punch is an impact frame from impact.js, or null. bodies: { id, x, z, r } of all that walks.
    render(strength, veil, hurt = 0, punch = null, { bodies = [], keyDir = null, clock = 0, cast = null, pale = 0 } = {}) {
      tick++; const u = blend.material.uniforms, size = eye.size.value, cut = from.distanceToSquared(camera.position) > 4 || facing.angleTo(camera.quaternion) > .6; if (cut) held = 0; from.copy(camera.position); facing.copy(camera.quaternion)
      const lens_ = camera.projectionMatrix, e = lens_.elements; straight.multiplyMatrices(lens_, camera.matrixWorldInverse); u.steady.value.copy(lens_)
      const [jx, jy] = held ? spots[tick % 16] : [0, 0]; e[8] -= jx * 2 / size.x; e[9] -= jy * 2 / size.y; camera.projectionMatrixInverse.copy(lens_).invert(); u.shake.value.set(jx, jy)
      renderer.info.reset(); renderer.setRenderTarget(target); renderer.render(scene, camera); frame = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }
      eye.unproject.value.copy(camera.projectionMatrixInverse); eye.project.value.copy(lens_); eye.veil.value = veil ? veil.density : 0; eye.burst.value.z = 0; eye.eye.value.copy(camera.position); eye.turn.value.setFromMatrix4(camera.matrixWorld); eye.tick.value = tick % 64; eye.clock.value = clock
      if (keyDir) eye.keyDir.value.copy(keyDir).transformDirection(camera.matrixWorldInverse)
      if (veil) {
        eye.fog.value.copy(veil.fog); eye.sun.value.copy(veil.sun); eye.dir.value.copy(veil.dir)
        const ahead = -spot.copy(veil.dir).transformDirection(camera.matrixWorldInverse).z; spot.copy(veil.dir).multiplyScalar(100).add(camera.position).project(camera); eye.burst.value.set(spot.x * .5 + .5, spot.y * .5 + .5, T.MathUtils.smoothstep(ahead, .15, .6)); film.material.uniforms.air.value.copy(veil.fog)
      } else film.material.uniforms.air.value.setRGB(0, 0, 0)
      paint(first, hints); if (veil) paint(hazy, air); else { renderer.setRenderTarget(air); renderer.clear() } fume(veil, bodies.find(b => b.id === 'you')); paint(second, settled)
      if (lens.shown) { paths.steady.value.copy(straight); paths.wasSeen.value.copy(seenFrom); trace.draw(renderer, camera, steps, lens.shown) } u.keep.value = held; u.past.value = history[turnOf].texture; u.wasSeen.value.copy(seenFrom); u.toWorld.value.copy(camera.matrixWorld); turnOf ^= 1; paint(blend, history[turnOf]); held = 1; seenFrom.copy(straight)
      const clear = renderer.autoClear; renderer.autoClear = false; let source = history[turnOf]; glows.forEach((t, i) => { const d = down.material.uniforms; d.from.value = source.texture; d.px.value.set(.5 / source.width, .5 / source.height); d.cut.value = i ? 0 : 1.1; paint(down, t); source = t }); for (let i = glows.length - 1; i > 0; i--) { up.material.uniforms.from.value = glows[i].texture; up.material.uniforms.px.value.set(.5 / glows[i].width, .5 / glows[i].height); paint(up, glows[i - 1]) } renderer.autoClear = clear
      const f = film.material.uniforms; f.from.value = history[turnOf].texture; f.glow.value = strength * .28; f.exposure.value = renderer.toneMappingExposure; f.crisp.value = lens.sharper < .95 ? .85 : .35; paint(film, print[0]); let done = print[0]
      if (punch) { aim(punch); stamp.material.uniforms.tDiffuse.value = done.texture; paint(stamp, print[1]); done = print[1] }
      last.material.uniforms.tDiffuse.value = done.texture; if (cast) last.material.uniforms.tinge.value.fromArray(cast); last.material.uniforms.pale.value = pale; last.material.uniforms.clock.value = performance.now() / 1000; last.material.uniforms.hurt.value = hurt * (1 - (punch?.amount ?? 0)); paint(last, null)
      camera.updateProjectionMatrix()
    }
  }
  return lens
}
