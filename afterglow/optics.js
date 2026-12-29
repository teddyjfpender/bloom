import * as T from 'three'
import { visibility } from './daylight.js'

// Single-sample color and depth. Rays stop at the first opaque surface.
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
  uniform vec2 planes;
  uniform mat3 cameraAxes;
  uniform vec3 origin;
  uniform vec3 toSun;
  uniform bool economy;
  float range(vec2 uv){
    float d=texture2D(rangeMap,uv).x;
    return planes.x/(planes.y-d);
  }
  vec3 ray(vec2 uv){ return cameraAxes*vec3((2.*uv-1.)*lens,-1.); }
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

const composite = sources + `
  uniform sampler2D glow;
  uniform sampler2D pattern;
  uniform float evening;
  vec3 readColor(vec2 uv){return texture2D(picture,uv).rgb;}
  float lum(vec3 v){return dot(v,vec3(.24,.64,.12));}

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
    if(mask<.02) return color;
    vec3 stepRay=vec3(r.x,-r.y,r.z)*cameraAxes;
    vec3 v=vec3((uv0*2.-1.)*lens,-1.)*z;
    float t=.27;
    float last=0.;
    for(int i=0;i<9;i++){
      vec3 candidate=v+t*stepRay;
      vec2 uv=.5-.5*candidate.xy/(candidate.z*lens);
      if(any(greaterThan(abs(uv-.5),vec2(.498)))) break;
      float delta=-candidate.z-range(uv);
      if(delta>0.){
        float hi=t;
        for(int k=0;k<3;k++){
          float mid=.5*(hi+last);
          candidate=v+mid*stepRay;
          uv=.5-.5*candidate.xy/(candidate.z*lens);
          delta=-candidate.z-range(uv);
          if(delta>0.) hi=mid; else last=mid;
        }
        float trust=1.-smoothstep(.12,.8,abs(delta));
        float amount=mask*trust*(.27+.21*smoothstep(3.,14.,z));
        vec2 ripple=(texture2D(pattern,point.xz*.31).rg-.5)*vec2(.008,.042);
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
    vec3 m=readColor(uv0),a=readColor(uv0-u),b=readColor(uv0+u);
    vec3 c=readColor(uv0-v),d=readColor(uv0+v);
    vec3 lo=min(min(a,b),min(c,d)),hi=max(max(a,b),max(c,d));
    float span=lum(hi-lo);
    vec3 neighbors=(a+b+c+d)*.25;
    // Prefer samples along the local edge. A small amount of unsharp
    // masking preserves detail away from silhouettes.
    vec2 grad=vec2(lum(b-a),lum(d-c));
    vec2 offset=vec2(-grad.y,grad.x)*texel*.77/max(.01,length(grad));
    float edge=smoothstep(.052,.32,span);
    vec3 aa=(readColor(uv0+offset)+readColor(uv0-offset))*.5;
    vec3 rgb=mix(max(m+(m-neighbors)*.12,vec3(0.)),mix(aa,neighbors,.30),edge*.58);
    if(!economy){
      float z=range(uv0);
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
      rgb+=amber*(.014+.19*aligned)*scatter.a + .115*scatter.rgb;
    }
    float l=lum(rgb);
    rgb=mix(vec3(l),rgb,1.09);
    rgb*=.93+.17*smoothstep(.03,.55,l);
    gl_FragColor=vec4(max(rgb,vec3(0.)),1.);
    #include <colorspace_fragment>
  }
`

export function optics(renderer, camera, light, assets) {
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
  const picture=new T.WebGLRenderTarget(1,1,{
    colorSpace:T.SRGBColorSpace,depthTexture:new T.DepthTexture(1,1)
  })
  const glow=new T.WebGLRenderTarget(1,1,{depthBuffer:false})
  const {near,far}=camera
  const uniforms={
    ...light, pattern:{value:assets.weather},
    picture:{value:picture.texture}, rangeMap:{value:picture.depthTexture}, glow:{value:glow.texture},
    origin:{value:camera.position}, cameraAxes:{value:new T.Matrix3()},
    lens:{value:new T.Vector2()}, planes:{value:new T.Vector2(near*far/(far-near),far/(far-near))},
    texel:{value:new T.Vector2()}
  }
  function pass(fragmentShader) {
    const mesh=new T.Mesh(geometry,new T.ShaderMaterial({
      uniforms,vertexShader,fragmentShader,depthTest:false,depthWrite:false
    }))
    mesh.frustumCulled=false
    return mesh
  }
  const haze=pass(air), finish=pass(composite)
  const size=new T.Vector2()
  renderer.info.autoReset=false
  return scene=>{
    if(light.economy.value) {
      // Keep the fast path in the default framebuffer. It never pays for
      // screen-space rays, sRGB conversions, intermediate attachments or AA.
      renderer.info.reset()
      renderer.render(scene,camera)
      return
    }
    renderer.getDrawingBufferSize(size)
    picture.setSize(size.x,size.y)
    uniforms.texel.value.set(1/size.x,1/size.y)
    const p=camera.projectionMatrix.elements
    uniforms.lens.value.set(1/p[0],1/p[5])
    renderer.info.reset()
    renderer.setRenderTarget(picture)
    renderer.render(scene,camera)
    uniforms.cameraAxes.value.setFromMatrix4(camera.matrixWorld)
    {
      glow.setSize(Math.ceil(size.x/4),Math.ceil(size.y/4))
      renderer.setRenderTarget(glow)
      renderer.render(haze,camera)
    }
    renderer.setRenderTarget(null)
    renderer.render(finish,camera)
  }
}
