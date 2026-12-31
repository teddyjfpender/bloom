import * as T from 'three'
import { visibility } from './daylight.js'
import { exposure, shutterFraction } from './shutter.js'

// Two complementary subpixel samples. Retain raw color and depth for one
// frame to bound trails without another full-resolution resolve pass.
// Use one oversized triangle so derivatives are continuous across the view.
const vertexShader = `
  varying vec2 uv0;
  void main() {
    gl_Position=vec4(position.xy,0.,1.);
    uv0=position.xy*.5+.5;
  }
`
const sources = `
  varying vec2 uv0;
  uniform sampler2D picture;
  uniform sampler2D rangeMap;
  uniform vec2 texel;
  uniform vec2 lens;
  uniform vec2 jitter;
  uniform vec2 planes;
  uniform mat3 cameraAxes;
  uniform vec3 origin;
  uniform vec3 toSun;
  uniform float vignette;
  // Finish the edge shade here so the HUD needn't repaint a screen-sized
  // transparent gradient. Keep indicators and type at full contrast.
  vec3 edgeShade(vec3 color){
    if(vignette==0.) return color;
    vec2 size=1./texel;
    float start=.32*min(size.x,size.y);
    float radius=length((uv0-.5)*size);
    float edge=clamp((radius-start)/(.53*length(size)-start),0.,1.);
    vec4 ink=vignette>1. ? vec4(255.,23.,38.,134.) : vec4(8.,23.,49.,92.);
    return mix(color,ink.rgb/255.,edge*ink.a/255.);
  }

  float range(vec2 uv){
    float d=texture2D(rangeMap,uv).x;
    return planes.x/(planes.y-d);
  }
  vec3 ray(vec2 uv){ return cameraAxes*vec3((2.*(uv-jitter)-1.)*lens,-1.); }
`

// Quarter-width air buffer. Integrate shafts along the camera ray against
// the same shadow projection as direct light. Jitter displaces sample bands.
const air = sources + visibility + `
  void main(){
    float z=range(uv0);
    vec3 r=ray(uv0);
    float lengthInAir=min(46.,z*length(r));
    vec3 stepRay=normalize(r)*(lengthInAir/14.);
    float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
    vec3 p=origin+stepRay*jitter;
    float lit=0.;
    for(int i=0;i<14;i++){
      lit+=visibleSun(p)*clamp(1.-abs(p.y-2.)*.095,.12,1.);
      p+=stepRay;
    }
    vec2 s=texel*1.72;
    vec3 b=texture2D(picture,uv0+s).rgb+texture2D(picture,uv0-s).rgb
      +texture2D(picture,uv0+vec2(s.x,-s.y)).rgb+texture2D(picture,uv0+vec2(-s.x,s.y)).rgb;
    gl_FragColor=vec4(max(b*.25-.44,vec3(0.)),lit*lengthInAir/(14.*46.));
  }
`

const composite = sources + exposure + `
  uniform sampler2D glow;
  uniform sampler2D history;
  uniform sampler2D lastDepth;
  uniform mat4 lastCamera;
  uniform bool valid;
  uniform sampler2D pattern;
  uniform float evening;
  uniform float storm;
  vec3 readColor(vec2 uv){return texture2D(picture,uv).rgb;}
  float lum(vec3 v){return dot(v,vec3(.24,.64,.12));}

  // Reproject with the centered matrices. Reject depth changes, cuts
  // and newly visible surfaces. Bound moving limbs by local color.
  vec3 temporal(vec3 current, vec3 lo, vec3 hi, float z, float tag, out vec2 velocity) {
    velocity=vec2(0.);
    if(!valid) return current;
    vec3 center=origin+ray(uv0+jitter)*z;
    vec4 last=lastCamera*vec4(center,1.);
    if(last.w<=0.) return current;
    bool limb=tag<=224.;
    velocity=limb ? limbVelocity(tag) : (.5+.5*last.xy/last.w-uv0);
    vec2 st=uv0+velocity;
    if(any(greaterThan(abs(st-.5),vec2(.499)))) return current;
    float depth=planes.x/(planes.y-texture2D(lastDepth,st).x);
    float accept=1.-smoothstep(.007,.038,abs(depth-last.w)/max(1.,last.w));
    vec4 old=texture2D(history,st);
    if(limb!=(old.a<.92)) return current;
    vec3 prior=old.rgb;
    vec3 safe=clamp(prior,lo-.012,hi+.012);
    accept*=1.-smoothstep(.12,.36,length(prior-safe));
    return mix(current,safe,.50*accept);
  }

  // Opposite samples estimate cross-sectional curvature. Reject unrelated
  // depths so a distant enemy doesn't acquire a dark halo against the sky.
  float contact(float z,vec2 dir){
    float a=z-range(uv0-dir);
    float b=z-range(uv0+dir);
    float r=.115+.015*z;
    return smoothstep(.012*r,.72*r,a+b)*(1.-smoothstep(.56*r,2.4*r,max(abs(a),abs(b))));
  }

  // Reflect the courtyard plane in view space. The sample depth test rules
  // out sky, off-screen surfaces and the back of the player's silhouette.
  vec3 wetSurface(vec3 color,vec3 r,float z){
    vec3 point=origin+r*z;
    if(abs(point.y)>.015 || abs(point.x)>6. || z>23. || r.y>=0.) return color;
    vec4 film=texture2D(pattern,point.xz*vec2(.071,.046)+.34);
    float mask=smoothstep(.478,.606,film.r)*(1.-smoothstep(4.6,6.,abs(point.x)));
    mask=mix(mask,.44+.54*smoothstep(.35,.54,film.g),storm);
    if(mask<.02) return color;
    vec3 stepRay=vec3(r.x,-r.y,r.z)*cameraAxes;
    vec3 v=vec3(((uv0-jitter)*2.-1.)*lens,-1.)*z;
    float t=.27;
    float last=0.;
    for(int i=0;i<9;i++){
      vec3 candidate=v+t*stepRay;
      vec2 uv=jitter+.5-.5*candidate.xy/(candidate.z*lens);
      if(any(greaterThan(abs(uv-.5),vec2(.498)))) break;
      float delta=-candidate.z-range(uv);
      if(delta>0.){
        float hi=t;
        for(int k=0;k<3;k++){
          float mid=.5*(hi+last);
          candidate=v+mid*stepRay;
          uv=jitter+.5-.5*candidate.xy/(candidate.z*lens);
          delta=-candidate.z-range(uv);
          if(delta>0.) hi=mid; else last=mid;
        }
        // Never stretch a foreground silhouette into a puddle.
        float trust=1.-smoothstep(.042,.28,abs(delta));
        trust*=smoothstep(.07,.43,hi);
        trust*=1.-smoothstep(.438,.50,max(abs(uv.x-.5),abs(uv.y-.5)));
        float amount=mask*trust*(.27+.21*smoothstep(3.,14.,z));
        vec2 ripple=(texture2D(pattern,point.xz*.31).rg-.5)*vec2(.004,.015);
        if(abs(range(uv+ripple)+candidate.z)>.45) return color;
        vec3 reflected=readColor(uv+ripple);
        return mix(color,reflected*vec3(.82,.88,.97),amount);
      }
      last=t;
      t=t*1.58+.11;
    }
    return color;
  }

  void main(){
    vec2 u=vec2(texel.x,0.), v=vec2(0.,texel.y);
    vec4 center=texelFetch(picture,ivec2(gl_FragCoord.xy),0);
    float tag=floor(center.a*255.+.5);
    vec3 m=center.rgb,a=readColor(uv0-u),b=readColor(uv0+u);
    vec3 c=readColor(uv0-v),d=readColor(uv0+v);
    vec3 lo=min(min(a,b),min(c,d)),hi=max(max(a,b),max(c,d));
    float span=lum(hi-lo);
    vec3 neighbors=(a+b+c+d)*.25;
    // Prefer samples along the local edge. A small amount of unsharp
    // masking preserves detail away from silhouettes.
    vec2 grad=vec2(lum(b-a),lum(d-c));
    vec2 offset=vec2(-grad.y,grad.x)*texel*.77/max(.01,length(grad));
    float edge=smoothstep(.052,.32,span);
    vec3 aa=m;
    if(edge>0.) aa=(textureLod(picture,uv0+offset,0.).rgb+textureLod(picture,uv0-offset,0.).rgb)*.5;
    float z=range(uv0);
    vec2 velocity;
    vec3 stable=temporal(m,min(m,lo),max(m,hi),z,tag,velocity);
    vec3 rgb=mix(max(stable+(stable-neighbors)*.13,vec3(0.)),mix(aa,neighbors,.37),edge*.45);
    rgb=expose(rgb,velocity,z,tag<=224.);
    {
      vec3 r=ray(uv0);
      rgb=wetSurface(rgb,r,z);
      if(z<38.){
        vec2 o=texel*clamp(.039/(max(1.,z)*lens.y*texel.y),1.25,8.);
        float ao=contact(z,vec2(o.x,0.))+contact(z,vec2(0.,o.y))
          +contact(z,.63*o)+contact(z,.63*vec2(o.x,-o.y));
        rgb*=1.-ao*vec3(.095,.092,.076);
      }
      vec2 spread=texel*5.;
      vec4 scatter=(texture2D(glow,uv0)*2.+texture2D(glow,uv0+spread)+texture2D(glow,uv0-spread)
        +texture2D(glow,uv0+vec2(-spread.x,spread.y))+texture2D(glow,uv0+vec2(spread.x,-spread.y)))/6.;
      float aligned=pow(max(0.,dot(normalize(r),toSun)),6.);
      vec3 amber=mix(vec3(1.,.55,.21),vec3(1.,.29,.12),evening);
      amber=mix(amber,vec3(.18,.28,.81),storm);
      rgb+=amber*(.009+.14*aligned)*scatter.a + .115*scatter.rgb;
    }
    float l=lum(rgb);
    rgb=mix(vec3(l),rgb,1.035);
    rgb*=.93+.17*smoothstep(.03,.55,l);
    gl_FragColor=vec4(max(rgb,vec3(0.)),1.);
    #include <colorspace_fragment>
    gl_FragColor.rgb=edgeShade(gl_FragColor.rgb);
  }
`

export function optics(renderer, camera, light, assets) {
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
  const frame=()=>new T.WebGLRenderTarget(1,1,{
    colorSpace:T.SRGBColorSpace,depthTexture:new T.DepthTexture(1,1)
  })
  let picture=frame(), previous=frame(), ready=false, discontinuity=true, quick=false
  const glow=new T.WebGLRenderTarget(1,1,{depthBuffer:false})
  const {near,far}=camera
  const uniforms={
    ...light, movingView:{value:true}, vignette:{value:0}, pattern:{value:assets.weather},
    picture:{value:picture.texture}, rangeMap:{value:picture.depthTexture}, glow:{value:glow.texture},
    origin:{value:camera.position}, cameraAxes:{value:new T.Matrix3()},
    lens:{value:new T.Vector2()}, planes:{value:new T.Vector2(near*far/(far-near),far/(far-near))},
    texel:light.framePixel, jitter:light.frameJitter,
    shutter:{value:0}, valid:{value:false},
    history:{value:null}, lastDepth:{value:null}
  }
  function pass(fragmentShader) {
    const mesh=new T.Mesh(geometry,new T.ShaderMaterial({
      uniforms,vertexShader,fragmentShader,depthTest:false,depthWrite:false
    }))
    mesh.frustumCulled=false
    return mesh
  }
  // Both paths use the same output color space for scene shading. Switching
  // quality therefore never recompiles every material. Fast reconstructs
  // motion from one depth sample without retaining another color/depth pair.
  const fast=pass('#define QUICK_SHUTTER\n'+sources+exposure+`
    uniform mat4 lastCamera;
    uniform bool movingView;
    void main(){
      vec4 center=texelFetch(picture,ivec2(gl_FragCoord.xy),0);
      vec3 c=center.rgb;
      vec2 d=texel*.49;
      vec3 a=texture2D(picture,uv0-d).rgb;
      vec3 b=texture2D(picture,uv0+d).rgb;
      vec3 color=c;
      // Preserve both diagonals across edges, including strokes parallel
      // to the first pair. Flat quads need no additional filtering.
      vec3 contrast=max(abs(a-b),abs(dFdx(c))+abs(dFdy(c)));
      if(max(contrast.r,max(contrast.g,contrast.b))>.027){
        vec3 p=textureLod(picture,uv0+vec2(d.x,-d.y),0.).rgb;
        vec3 q=textureLod(picture,uv0+vec2(-d.x,d.y),0.).rgb;
        vec3 diff=max(abs(a-b),abs(p-q));
        float mixAA=.36*smoothstep(.07,.32,max(diff.r,max(diff.g,diff.b)));
        color=mix(c,(a+b+p+q)*.25,mixAA);
      }
      if(shutter>0.){
        float tag=floor(center.a*255.+.5);
        if(tag<=224.) {
          if(tag!=112.) color=expose(color,limbVelocity(tag),range(uv0),true);
        } else if(movingView) {
          float z=range(uv0);
          vec4 prior=lastCamera*vec4(origin+ray(uv0)*z,1.);
          if(prior.w>.055) color=expose(color,.5+.5*prior.xy/prior.w-uv0,z,false);
        }
      }
      gl_FragColor=vec4(color,1.);
      #include <colorspace_fragment>
      gl_FragColor.rgb=edgeShade(gl_FragColor.rgb);
    }`)
  const haze=pass(air), finish=pass(composite)
  const size=new T.Vector2()
  const priorEye=new T.Vector3(),priorTurn=new T.Quaternion()
  let priorZoom=0
  renderer.info.autoReset=false
  function draw(scene,seconds,angle,vignette) {
    uniforms.vignette.value=vignette
    renderer.getDrawingBufferSize(size)
    const sameSize=picture.width===size.x && picture.height===size.y
    picture.setSize(size.x,size.y)
    uniforms.picture.value=picture.texture
    uniforms.rangeMap.value=picture.depthTexture
    uniforms.texel.value.set(1/size.x,1/size.y)
    const p=camera.projectionMatrix.elements
    uniforms.lens.value.set(1/p[0],1/p[5])
    if(light.economy.value) {
      uniforms.shutter.value=quick && sameSize && !discontinuity ? shutterFraction(seconds,angle) : 0
      light.trackPose.value=uniforms.shutter.value>0
      // Bound image motion at the corner and nearest eligible depth.
      // Skip world reprojection below the shutter's subpixel threshold.
      // Moving bones and carried objects remain independent of this test.
      const lens=uniforms.lens.value
      const turn=camera.quaternion.angleTo(priorTurn)
      const shift=camera.position.distanceTo(priorEye)/1.85
      const zoom=Math.abs(p[5]-priorZoom)*lens.length()
      const limit=(p[5]*(1+lens.lengthSq())*(turn+shift)+zoom)*size.y
      uniforms.movingView.value=limit*uniforms.shutter.value>=.72
      priorEye.copy(camera.position)
      priorTurn.copy(camera.quaternion)
      priorZoom=p[5]
      uniforms.jitter.value.set(0,0)
      discontinuity=false
      quick=true
      if(ready) {
        previous.dispose()
        glow.dispose()
        ready=false
      }
      renderer.info.reset()
      renderer.setRenderTarget(picture)
      renderer.render(scene,camera)
      renderer.setRenderTarget(null)
      uniforms.cameraAxes.value.setFromMatrix4(camera.matrixWorld)
      renderer.render(fast,camera)
      uniforms.lastCamera.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      return
    }
    quick=false
    const reuse=ready && previous.width===size.x && previous.height===size.y
    uniforms.valid.value=reuse && !discontinuity && seconds>0 && seconds<.12
    discontinuity=false
    // Write the tags even on the first frame for the next AA sample.
    light.trackPose.value=true
    uniforms.shutter.value=uniforms.valid.value ? shutterFraction(seconds,angle) : 0
    if(!reuse) {
      // Even the first frame needs complete sampler bindings.
      previous.setSize(1,1)
      renderer.setRenderTarget(previous)
      renderer.clear()
    }
    uniforms.history.value=previous.texture
    uniforms.lastDepth.value=previous.depthTexture
    renderer.info.reset()
    // Apply jitter only during rasterization. Input and HUD use centered rays.
    const shift=uniforms.jitter.value
    const direction=shift.x>0 ? -.25 : .25
    shift.set(direction/size.x,-direction/size.y)
    const x=p[8], y=p[9]
    p[8]-=2*shift.x
    p[9]-=2*shift.y
    try {
      renderer.setRenderTarget(picture)
      renderer.render(scene,camera)
    } finally {
      p[8]=x
      p[9]=y
    }
    uniforms.cameraAxes.value.setFromMatrix4(camera.matrixWorld)
    glow.setSize(Math.ceil(size.x/4),Math.ceil(size.y/4))
    renderer.setRenderTarget(glow)
    renderer.render(haze,camera)
    renderer.setRenderTarget(null)
    renderer.render(finish,camera)
    uniforms.lastCamera.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    const old=previous
    previous=picture
    picture=old
    ready=true
  }
  function warm(scene) {
    const previousTarget=renderer.getRenderTarget()
    renderer.setRenderTarget(picture)
    try {
      const stage=renderer.compileAsync(scene,camera)
      renderer.setRenderTarget(glow)
      const mist=renderer.compileAsync(haze,camera)
      renderer.setRenderTarget(null)
      return Promise.all([stage,mist,renderer.compileAsync(finish,camera),renderer.compileAsync(fast,camera)])
    } finally {
      renderer.setRenderTarget(previousTarget)
    }
  }
  return {draw,warm,cut(){discontinuity=true}}
}
