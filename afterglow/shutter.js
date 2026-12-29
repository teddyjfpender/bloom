import * as T from 'three'

// Costumes are sculpted in each joint's local space. Keep the current and
// last rendered transforms in two halves of one bone texture, shared with
// the shadow caster. A culled or recycled character starts with no trail.
export class JointPalette extends T.Skeleton {
  computeBoneTexture() {
    if (this.boneTexture) return this
    const width = 4*Math.ceil(Math.sqrt(this.bones.length/4))
    this.page = width*width*4
    const stream = new Float32Array(this.page*2)
    stream.set(this.boneMatrices)
    stream.set(this.boneMatrices,this.page)
    this.boneMatrices=stream
    this.boneTexture=new T.DataTexture(stream,width,2*width,T.RGBAFormat,T.FloatType)
    this.boneTexture.needsUpdate=true
    this.moved=true
    return this
  }

  cut() { this.moved=false }

  update() {
    const {bones,boneMatrices,boneTexture,page}=this
    const words=bones.length*16
    if(boneTexture && this.moved) boneMatrices.copyWithin(page,0,words)
    for(let i=0;i<bones.length;i++) bones[i].matrixWorld.toArray(boneMatrices,i*16)
    if(boneTexture) {
      if(!this.moved) boneMatrices.copyWithin(page,0,words)
      this.moved=true
      boneTexture.needsUpdate=true
    }
  }
}

// There is no alpha compositing of the finished scene with the page. Reserve
// its alpha channel for velocity instead of adding a full-resolution MRT.
// 0..224 = 15x15 signed square-root companded motion, 255 = world geometry.
export function preserveMotion(m) {
  if(!m.transparent || (m.blending!==T.NormalBlending && m.blending!==T.AdditiveBlending)) return
  m.blendSrc=m.premultipliedAlpha ? T.OneFactor : T.SrcAlphaFactor
  m.blendDst=m.blending===T.AdditiveBlending ? T.OneFactor : T.OneMinusSrcAlphaFactor
  m.blendSrcAlpha=T.ZeroFactor
  m.blendDstAlpha=T.OneFactor
  m.blending=T.CustomBlending
}

// A carried rigid item rotates faster than the camera. Store its own
// preceding transform, and reset the local sample on an equipment swap.
// Every such item has its own material and uniform.
export function rigidMotion(mesh) {
  const last=new T.Matrix4()
  let geometry
  mesh.material.userData.lastObject=last
  mesh.onBeforeRender=()=>{
    if(geometry!==mesh.geometry) last.copy(mesh.matrixWorld)
  }
  mesh.onAfterRender=()=>{
    geometry=mesh.geometry
    last.copy(mesh.matrixWorld)
  }
}

export function writeMotion(shader,previous) {
  if(previous) shader.uniforms.lastObject={value:previous}
  // Per fragment flow handles the perspective distortion of close limbs.
  // Only the main pass reads the previous page, never the shadow depth pass.
  const vary=`
    uniform bool trackPose;
    varying vec4 oldClip;
  `
  shader.vertexShader=vary+'uniform mat4 lastCamera, lastObject;\n'+shader.vertexShader.replace(
    '#include <project_vertex>',`
    #include <project_vertex>
    oldClip=vec4(0.);
    #ifdef CROWD_MOTION
    if(trackPose) oldClip=lastCamera*(crowdPose(1)*vec4(position,1.));
    #elif defined(USE_SKINNING)
    if(trackPose){
      ivec2 bytes=textureSize(boneTexture,0);
      float page=float(bytes.x*bytes.y/8);
      oldClip=lastCamera*(getBoneMatrix(skinIndex.x+page)*vec4(position,1.));
    }
    #else
    if(trackPose) oldClip=lastCamera*(lastObject*vec4(position,1.));
    #endif
  `)
  shader.fragmentShader=vary+`
    uniform vec2 framePixel;
    uniform vec2 frameJitter;
  `+shader.fragmentShader.replace('#include <opaque_fragment>',`
    #include <opaque_fragment>
    if(trackPose && oldClip.w>.055){
      vec2 st=gl_FragCoord.xy*framePixel-frameJitter;
      vec2 delta=.5+.5*oldClip.xy/oldClip.w-st;
      vec2 v=delta*framePixel.y/framePixel;
      vec2 index=7.+round(7.*sign(v)*sqrt(min(vec2(1.),abs(v)*31.25)));
      gl_FragColor.a=dot(index,vec2(1.,15.))/255.;
    }
  `)
}

// Integrate along the shutter interval, rejecting foreground or sky that
// does not belong to this surface. Keep the sight line, HUD and stationary
// pixels crisp. Taps use this frame only. No accumulated trails or extra pass.
export const exposure = `
  uniform float shutter;
  vec2 limbVelocity(float tag){
    vec2 q=(vec2(mod(tag,15.),floor(tag/15.))-7.)/7.;
    return q*abs(q)*.032*texel/texel.y;
  }

  vec3 expose(vec3 source, vec2 velocity, float z, bool limb) {
    if(shutter<=0.) return source;
    vec2 offset=(uv0-.5)*texel.y/texel;
    float axis=smoothstep(.045,.185,length(offset));
    float gain=shutter*axis*(limb ? .86 : smoothstep(1.85,3.40,z));
    vec2 line=velocity*gain/texel;
    float extent=length(line);
    if(extent<.72) return source;
    // Limit the streak in both pixels and physical screen size.
    line*=texel*min(1.,min(14.,.012/texel.y)/extent);
    vec3 integral=vec3(0.);
    float weight=0.;
    // Short paths need just a pair. Long strokes receive six evenly
    // spaced taps on High. Fast has a fixed two-tap upper bound.
    #ifdef QUICK_SHUTTER
      const int taps=2;
    #else
      int taps=extent<2.5 ? 2 : extent<6. ? 4 : 6;
    #endif
    float spacing=1./float(taps+1);
    for(int i=0;i<taps;i++){
      float t=(float(i-taps/2)+(i<taps/2?0.:1.))*spacing;
      vec2 tap=uv0+t*line;
      float dz=abs(range(tap)-z);
      float accepted=1.-smoothstep(.025,.095,dz/max(z,.6));
      vec4 value=textureLod(picture,tap,0.);
      if(limb!=(value.a<.92)) accepted=0.;
      integral+=value.rgb*accepted;
      weight+=accepted;
    }
    return mix(source,(source+integral)/(1.+weight),.91*smoothstep(.72,2.8,extent));
  }
`

// One shutter fraction for the renderer and the diagnostic tests. Never
// bridge a pause, loading hitch, quality transition or camera cut.
export function shutterFraction(seconds,angle) {
  if(!(seconds>0 && seconds<=.055 && angle>0)) return 0
  return Math.min(angle,.009/seconds)
}
