// Physically based surfaces for sculpted parts. The forge bakes two numbers per
// vertex: how enclosed it is (grime settles) and how exposed (paint wears off).
import * as T from 'three'
export const noise = `
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n31(vec3 p){p=vec3(p.x*.8-p.z*.6,p.y,p.x*.6+p.z*.8);p=vec3(p.x*.8-p.y*.6,p.x*.6+p.y*.8,p.z);vec3 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){return n31(p)*.5+n31(p*2.03+7.1)*.27+n31(p*4.1+3.7)*.15+n31(p*8.3+1.9)*.08;}
vec3 bump(vec3 at,vec3 n,float h,float k,float side){vec3 dx=dFdx(at),dy=dFdy(at),r1=cross(dy,n),r2=cross(n,dx);float det=dot(dx,r1)*side;vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);return normalize(abs(det)*n-k*g);}
`
// Each recipe edits colour, rough, metal and a height in metres.
const recipes = {
  plate: `
    float tone=fbm(q*3.1),fine=n31(q*92.),mottle=fbm(q*17.),grit=n31(q*210.);
    colour*=.70+.55*tone; colour=mix(colour,colour*vec3(.70,.74,.82),smoothstep(.45,.75,fbm(q*1.7+3.))*.5); rough+=(mottle-.5)*.55+(tone-.5)*.35; height=fine*.00025+mottle*.0009+grit*.0001;
    float run=n31(vec3(q.x*60.,q.y*3.5,q.z*60.)); colour*=1.-.55*wear*smoothstep(.52,.85,run)*smoothstep(.35,.7,tone);
    float flake=fbm(q*38.)*.62+fbm(q*121.)*.38, zone=smoothstep(.46,.66,fbm(q*4.7+6.));
    float chip=smoothstep(.0,.05,edge*.62+(flake-.5)*1.25-.30+(wear-.6)*.42);
    chip=max(chip,smoothstep(.0,.035,flake-.70+.085*zone+(wear-.6)*.10));
    float scar=smoothstep(.975,.992,1.-abs(n31(vec3(q.x*5.+q.y*17.,q.y*3.,q.z*7.))-.5)*2.)*smoothstep(.48,.60,flake)*zone*wear;
    chip=max(chip,scar*.8);
    vec3 primer=colour*.30+vec3(.014,.009,.008); colour=mix(colour,primer,smoothstep(.0,.40,chip));
    float bare=smoothstep(.45,.80,chip); colour=mix(colour,mix(vec3(.40,.38,.36),vec3(.16,.075,.035),smoothstep(.50,.75,fbm(q*27.))),bare); metal=mix(metal,1.,bare); rough=mix(rough,.32+.35*fine,bare); height-=chip*.0014;`,
  trim: `
    float tone=fbm(q*5.),fine=n31(q*110.),mottle=fbm(q*24.);
    colour*=.72+.5*tone; rough+=(mottle-.45)*.42; height=mottle*.0007+fine*.0002;
    float rub=smoothstep(.12,.55,edge+(mottle-.5)*.4); colour=mix(colour,colour*1.5+.05,rub*wear); rough=mix(rough,.24,rub*wear);
    float patina=smoothstep(.50,.78,fbm(q*9.+4.))*(1.-rub)*wear; colour=mix(colour,colour*.38+vec3(.010,.020,.017),patina*.75); rough=mix(rough,.82,patina*.8); metal=mix(metal,.45,patina*.8);`,
  steel: `
    float tone=fbm(q*6.),grain=n31(vec3(q.x*160.,q.y*160.,q.z*9.)),fine=n31(q*130.);
    colour*=.62+.62*tone; rough+=(grain-.5)*.22+(tone-.5)*.25; height=grain*.00016+fine*.00012;
    float rub=smoothstep(.10,.5,edge); colour=mix(colour,vec3(.70,.69,.67),rub*.7); rough=mix(rough,.20,rub*.7);
    float heat=smoothstep(.55,.85,fbm(q*4.+11.))*wear; colour=mix(colour,colour*vec3(.62,.46,.36),heat*.6); rough+=heat*.2;`,
  under: `
    float weave=sin(q.x*900.)*sin(q.y*900.+q.z*900.)*.5+.5,tone=fbm(q*8.);
    colour*=.65+.7*tone; rough+=(tone-.5)*.25; height=weave*.00013+tone*.0006; colour=mix(colour,colour*1.8+.012,smoothstep(.15,.6,edge)*.6);`,
  bone: `
    float tone=fbm(q*9.),crack=1.-smoothstep(.0,.045,abs(fbm(q*13.+2.)-.5)); colour*=.70+.45*tone; colour=mix(colour,colour*vec3(.45,.36,.26),crack*.45*wear); rough+=(tone-.5)*.2; height=tone*.0009-crack*.0007;`,
  cloth: `
    float weave=sin(q.x*1500.)*.5+sin(q.y*1500.)*.5,tone=fbm(q*7.); colour*=.55+.8*tone; height=weave*.00022+tone*.0012; colour=mix(colour,colour*.30,smoothstep(.45,.75,fbm(q*4.+3.))*wear*.8);`,
  char: `
    float tone=fbm(q*7.),fibre=n31(vec3(q.x*70.,q.y*7.,q.z*70.)); colour*=.45+.95*tone; colour=mix(colour,vec3(.30,.27,.25),smoothstep(.2,.7,edge)*.35*fibre); rough+=(tone-.5)*.1; height=fibre*.0022+tone*.004;`,
  stone: `
    float tone=fbm(q*.9),mid=fbm(q*4.3),fine=n31(q*38.),pit=smoothstep(.62,.80,n31(q*13.));
    colour*=.55+.55*tone+.35*mid; rough+=(mid-.5)*.2; height=mid*.014+fine*.0022-pit*.007;
    colour=mix(colour,colour*1.55+.015,smoothstep(.10,.6,edge+(mid-.5)*.5)*.65); 
    float run=n31(vec3(q.x*5.,q.y*.45,q.z*5.)); colour*=1.-.42*smoothstep(.45,.85,run);
    float moss=smoothstep(.50,.72,fbm(q*1.7+5.))*smoothstep(-.2,.7,up); colour=mix(colour,moss_*(.6+.8*fine),moss*.6);`,
  flesh: `
    float tone=fbm(q*3.),cell=n31(q*24.),fine=n31(q*70.); colour*=.55+.8*tone; colour=mix(colour,colour*vec3(1.5,.9,1.2),smoothstep(.55,.8,cell)*.6); rough+=(cell-.5)*.35; height=cell*.010+fine*.002; colour=mix(colour,colour*1.6,smoothstep(.1,.6,edge)*.5);`
}
const clock = { value: 0 }, moss = { value: new T.Color(0x20332c) }
export const surfaceClock = clock, mossTint = moss.value
export function surface(kind, { color, roughness, metalness = 0, wear = .5, dust = 0, side = T.FrontSide, aim = 1, ...rest }) {
  const m = new T.MeshStandardMaterial({ color, roughness, metalness, side, ...rest })
  const own = { worn: { value: wear }, dusty: { value: dust }, clock, moss_: moss }
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, own)
    s.vertexShader = 'attribute vec2 wear; varying vec2 vWear; varying vec3 vAt,vGround,vUp;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vWear=vec2(wear.x,wear.y*2.-1.); vec4 gp=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        gp=instanceMatrix*gp;
      #endif
      vGround=(modelMatrix*gp).xyz; vUp=normalize(mat3(modelMatrix)*objectNormal);
      vAt=${kind === 'stone' || kind === 'flesh' ? 'vGround' : 'position'};`)
    s.fragmentShader = 'varying vec2 vWear; varying vec3 vAt,vGround,vUp; uniform float worn,dusty,clock; uniform vec3 moss_; float cavity,rough_,metal_,height_;\n' + noise + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 q=vAt,colour=diffuseColor.rgb; float edge=vWear.y,wear=worn,rough=roughness,metal=metalness,height=0.,up=normalize(vUp).y; cavity=vWear.x;
        ${recipes[kind]}
        float soil=smoothstep(.80,.30,cavity+(fbm(q*11.)-.5)*.35)*(.35+.65*wear); colour=mix(colour,vec3(.020,.015,.012),soil*.82); rough=mix(rough,.92,soil*.8); metal*=1.-soil*.8;
        float settle=dusty*clamp(smoothstep(.75,.0,vGround.y)*.85+max(0.,up)*.22,0.,1.)*smoothstep(.25,.65,fbm(q*6.)+.15); colour=mix(colour,vec3(.105,.090,.080),settle); rough=mix(rough,.96,settle); metal*=1.-settle;
        diffuseColor.rgb=colour; rough_=clamp(rough,.08,1.); metal_=clamp(metal,0.,1.); height_=height; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rough_;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metal_;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=bump(-vViewPosition,normal,height_,1.,faceDirection);')
      .replace('#include <aomap_fragment>', `float shade=clamp(cavity,0.,1.); reflectedLight.indirectDiffuse*=shade; reflectedLight.indirectSpecular*=clamp(pow(saturate(dot(normal,normalize(vViewPosition)))+shade,exp2(-16.*material.roughness-1.))-1.+shade,0.,1.); reflectedLight.directDiffuse*=mix(.55,1.,shade); reflectedLight.directSpecular*=mix(.4,1.,shade);`)
  }
  m.customProgramCacheKey = () => 'forge-' + kind
  m.userData.own = own
  return m
}
