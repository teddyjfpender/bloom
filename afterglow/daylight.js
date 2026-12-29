import * as T from 'three'

const skySample = `
  uniform sampler2D atmosphere;
  uniform vec3 toSun;
  uniform float evening;
  vec2 skyCoords(vec3 d){
    return vec2(.5-atan(d.x,d.z)*.15915494,acos(clamp(d.y,-1.,1.))*.31830989);
  }
  vec4 skyTexel(vec2 st,float lod){
    vec4 raw=textureLod(atmosphere,st,lod);
    return vec4(raw.rgb*raw.rgb*8.,raw.a);
  }
`

export function skyDome(assets, uniforms) {
  const material = new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false,
    uniforms: { ...uniforms, field:{value:assets.weather},clock:{value:0} },
    vertexShader: `
      varying vec3 ray;
      void main(){
        ray = position;
        gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.)).xyww;
      }`,
    fragmentShader: skySample+`
      varying vec3 ray;
      uniform sampler2D field;
      uniform float clock;
      void main(){
        vec3 d = normalize(ray);
        float facing = max(0., dot(d,toSun));
        float h = max(0.,d.y);
        vec2 uv = d.xz*.31/(h+.14)+vec2(clock*.002,0.);
        vec4 cirrus = texture2D(field,uv);
        vec3 breeze=normalize(d+vec3(cirrus.r-.5,cirrus.g-.5,0.)*.037);
        vec4 layer=skyTexel(skyCoords(breeze),.25);
        float mist=exp(-h*6.);
        float cover=smoothstep(.02,.94,layer.a);
        vec3 air=mix(vec3(.021,.20,.715),vec3(.27,.80,1.22),exp(-h*3.4));
        float lit=smoothstep(.39,1.51,layer.r);
        vec3 cloud=mix(vec3(.32,.46,.80),vec3(1.17,1.05,.975),lit);
        cloud+=vec3(.22,.146,.087)*cirrus.r;
        vec3 sky=mix(air,cloud,cover);
        sky+=vec3(.035,.049,.076)*min(layer.rgb,vec3(2.));
        sky=mix(sky,vec3(.93,.78,.65),mist*.87);
        sky=mix(sky,sky*vec3(.66,.27,.55)+vec3(.09,.019,.122),evening);
        sky+=vec3(.95,.30,.072)*exp(-h*5.)*evening;
        sky+=vec3(.78,.24,.07)*pow(facing,6.)*.32;
        sky += vec3(1.,.66,.30)*(.31*pow(facing,78.)+.71*pow(facing,520.));
        sky += vec3(1.,.99,.82)*smoothstep(.99918,.99938,facing);
        gl_FragColor=vec4(sky,1.);
        #include <colorspace_fragment>
      }`
  })
  const mesh = new T.Mesh(new T.SphereGeometry(160, 32, 16), material)
  mesh.frustumCulled = false
  mesh.renderOrder = 100
  return mesh
}

// Draw the static casters once while the stage is empty. A second, smaller
// map tracks moving rigs and player structures. This avoids submitting the
// entire station again whenever one enemy moves.
export function staticSun(renderer,scene,uniforms) {
  const light = new T.OrthographicCamera(-36,36,36,-36,1,110)
  light.position.copy(uniforms.toSun.value).multiplyScalar(54)
  light.lookAt(0,0,0)
  light.updateMatrixWorld()
  const shadow = new T.WebGLRenderTarget(2048,2048,{
    format:T.RedFormat,depthTexture:new T.DepthTexture(2048,2048,T.UnsignedIntType)
  })
  const map=shadow.depthTexture
  map.compareFunction=T.LessEqualCompare
  map.minFilter=map.magFilter=T.LinearFilter
  const depth=new T.MeshDepthMaterial({side:T.DoubleSide,colorWrite:false})
  const hidden=[]
  const fixed=[]
  scene.traverseVisible(o=>{
    if(!o.isMesh) return
    if(!o.castShadow || o.isInstancedMesh) hidden.push(o)
    else fixed.push(o)
  })
  const originals=new Map(), masks=new Map()
  const renderTarget=renderer.getRenderTarget()
  const enabled=renderer.shadowMap.enabled
  try {
    for(const o of hidden) o.visible=false
    for (const mesh of fixed) {
      const m=mesh.material
      originals.set(mesh,m)
      if (m.map && m.alphaTest) {
        if (!masks.has(m)) masks.set(m,new T.MeshDepthMaterial({
          side:T.DoubleSide,colorWrite:false,map:m.map,alphaTest:m.alphaTest
        }))
        mesh.material=masks.get(m)
      } else mesh.material=depth
    }
    renderer.shadowMap.enabled=false
    renderer.setRenderTarget(shadow)
    renderer.render(scene,light)
  } finally {
    renderer.setRenderTarget(renderTarget)
    renderer.shadowMap.enabled=enabled
    for(const [mesh,m] of originals) mesh.material=m
    for(const m of masks.values()) m.dispose()
    for(const o of hidden) o.visible=true
    depth.dispose()
  }
  for(const o of fixed) o.castShadow=false
  uniforms.stationDepth.value=map
  uniforms.stationMatrix.value.multiplyMatrices(light.projectionMatrix,light.matrixWorldInverse)
  return shadow
}

export function lighting(assets) {
  return {
    atmosphere:{value:assets.sky}, toSun:{value:assets.sun}, evening:{value:0},
    stationDepth:{value:null}, stationMatrix:{value:new T.Matrix4()},
    transport:{value:null}, irradiance:{value:null}, bent:{value:null},
    mirrors:{value:null}, economy:{value:false}, wind:{value:0}
  }
}

export const visibility = `
  uniform highp sampler2DShadow stationDepth;
  uniform mat4 stationMatrix;
  float visibleSun(vec3 p) {
    vec3 q=(stationMatrix*vec4(p,1.)).xyz*.5+.5;
    if(any(greaterThan(abs(q.xy-.5),vec2(.499)))) return 1.;
    q.z-=.00018;
    return texture(stationDepth,q);
  }
`

const lookup = skySample+visibility+`
  varying vec3 locus;
  uniform sampler2D transport;
  uniform highp sampler3D irradiance;
  uniform highp sampler3D bent;
  uniform highp sampler2DArray mirrors;

  // Four neighboring, mip-filtered Bloodshot ray captures. Alpha is hit
  // coverage, allowing a smooth transition from the station to the sky.
  vec4 reflectedStation(vec3 point,vec2 uv,float lod) {
    vec2 q=clamp(point.xz*.1+vec2(1.,2.),vec2(0.),vec2(1.9999,3.9999));
    float k=dot(floor(q),vec2(1.,3.));
    vec2 f=fract(q);
    vec4 a=mix(textureLod(mirrors,vec3(uv,k),lod),textureLod(mirrors,vec3(uv,k+1.),lod),f.x);
    vec4 b=mix(textureLod(mirrors,vec3(uv,k+3.),lod),textureLod(mirrors,vec3(uv,k+4.),lod),f.x);
    return mix(a,b,f.y);
  }
  uniform highp sampler3D agxCube;
  uniform sampler2D cloudCover;
  uniform float wind;
  uniform bool economy;
  float movingShadow(highp sampler2DShadow depth,vec4 p){
    vec3 q=p.xyz/p.w;
    q.z-=.00025;
    if(any(greaterThan(abs(q.xy-.5),vec2(.499)))) return 1.;
    return texture(depth,q);
  }
  float sunMask(vec3 p, vec3 n){
    vec3 q=(stationMatrix*vec4(p+.042*n,1.)).xyz*.5+.5;
    if(any(greaterThan(abs(q.xy-.5),vec2(.499)))) return 1.;
    q.z-=.00024;
    if(economy) return texture(stationDepth,q);
    vec3 o=vec3(.000342,.000156,0.);
    return .25*(texture(stationDepth,q+o)+texture(stationDepth,q-o)
      +texture(stationDepth,q+vec3(o.y,-o.x,0.))+texture(stationDepth,q-vec3(o.y,-o.x,0.)));
  }
`

const pavement = `
  vec4 runoff=texture2D(cloudCover,locus.xz*vec2(.071,.046)+.34);
  vec4 chips=texture2D(cloudCover,locus.xz*.29);
  vec2 seams=abs(fract(locus.xz*.25+.5)-.5);
  float depthMark=smoothstep(.012,.033,min(seams.x,seams.y));
  float wet=smoothstep(.505,.61,runoff.r+.14*(chips.g-.5))*(1.-smoothstep(4.7,6.3,abs(locus.x)));
  vec2 tilt=.053*(chips.rg-.5)+.019*(vec2(chips.a,runoff.g)-.5);
  tilt*=mix(1.,.4,wet);
  tilt+=(1.-depthMark)*sign(fract(locus.xz*.25+.5)-.5)*.036;
  normal=normalize(normal+mat3(viewMatrix)*vec3(tilt.x,0.,tilt.y));
  roughnessFactor=mix(.67,.245,wet);
  diffuseColor.rgb*=mix(.84,1.,depthMark)*(1.-wet*.39);
`

// The first volume holds RGB bounce and the visible sky fraction. The
// second stores directional moments. Bias the lookup toward the exposed
// side of the surface to avoid interpolating probes inside the structure.
const illumination = `
  vec3 N=normalize(normal*mat3(viewMatrix));
  vec3 eye=normalize(cameraPosition-locus);
  vec3 reflection=reflect(-eye,N);
  float nv=clamp(dot(N,eye),.001,1.);
  float skyHeight=clamp(.5+.5*N.y,0.,1.);
  float nl=dot(N,toSun);
  float shadow=sunMask(locus,N);
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    if(receiveShadow) shadow*=movingShadow(directionalShadowMap[0],vDirectionalShadowCoord[0]);
  #endif
  vec2 coord=(locus.xz-locus.y*toSun.xz/toSun.y)*.017;
  float cloud=texture2D(cloudCover,coord+vec2(wind*.002,0.)).r;
  float sunlit=shadow*(1.-.33*smoothstep(.44,.68,cloud));
  vec4 ground=texture2D(transport,(locus.xz+.22*N.xz)*(1./64.)+.5);
  float foot=1.-smoothstep(.1,2.1,locus.y);
  vec3 probe=(locus+.55*N).xzy*vec3(.02,.02,.125)+vec3(.5,.5,.03125);
  vec4 fieldLight=texture(irradiance,probe);
  float boundary=max(max(abs(locus.x),abs(locus.z))*.04,locus.y*.125);
  float outside=smoothstep(.88,1.1,boundary);
  float sky=fieldLight.a;
  float weight=.64;
  if(!economy){
    vec4 skyDir=texture(bent,probe);
    sky=mix(sky,skyDir.z,max(0.,N.y))+.65*dot(skyDir.xy-.5,N.xz);
    weight+=N.y*(skyDir.w-.5);
  }
  float openSky=mix(clamp(sky,0.,1.),1.,outside);
  float visibility=(.12+.88*openSky)*mix(1.,.31+.69*ground.a*ground.a,foot);
  vec3 indirect=mix(vec3(.16,.098,.127),vec3(.18,.36,.635),skyHeight*skyHeight);
  vec3 bounce=ground.rgb*vec3(.35,.28,.205)*foot;
  bounce+=fieldLight.rgb*vec3(.38,.291,.207)*weight*(1.-outside);
  vec3 ambient=indirect*visibility+bounce;
  vec3 sun=directionalLights[0].color*(sunlit*.31831);
  vec3 direct=sun*max(0.,nl);
  #if NUM_POINT_LIGHTS > 0
    vec3 delta=pointLights[0].position+vViewPosition;
    float d2=dot(delta,delta);
    if(d2<9.) direct+=pointLights[0].color*max(0.,dot(normal,delta))*inversesqrt(.001+d2)
        *max(0.,1.-d2/9.)/(.22+d2)*.31831;
  #endif
  vec3 pigment=diffuseColor.rgb;
  #ifdef STANDARD
    pigment*=1.-metalnessFactor*.81;
  #endif
  reflectedLight.directDiffuse=pigment*direct;
  reflectedLight.indirectDiffuse=pigment*ambient;
`

// A single GGX lobe with normal variance filtering on small facets. Rough
// materials sample a wider footprint of the same sky that lights the island.
const gloss = `
  float f=1.-nv;
  float fresnel=f*f*f*f*f;
  vec3 base=mix(vec3(.038),diffuseColor.rgb,metalnessFactor);
  float rough=roughnessFactor;
  if(!economy){
    vec3 dx=dFdx(N), dy=dFdy(N);
    rough=sqrt(min(1.,rough*rough+min(.19,.23*(dot(dx,dx)+dot(dy,dy)))));
    vec3 H=normalize(eye+toSun);
    float nh=max(0.,dot(N,H));
    float a=max(.055,rough*rough);
    float denom=1.+(a*a-1.)*nh*nh;
    float dist=(a*a)/(denom*denom);
    float k=.125*(1.+rough)*(1.+rough);
    float att=4.*(nv*(1.-k)+k)*(max(0.,nl)*(1.-k)+k);
    float fh=1.-max(0.,dot(eye,H));
    vec3 spec=mix(base,vec3(1.),fh*fh*fh*fh*fh);
    reflectedLight.directSpecular=min(vec3(1.75),spec*sun*max(0.,nl)*dist/att);
    vec2 coordEnv=skyCoords(reflection);
    vec3 env=skyTexel(coordEnv,rough*6.45).rgb;
    vec4 station=reflectedStation(locus,coordEnv,max(0.,rough*5.1-.97));
    vec3 lacquer=mix(base,vec3(.68),fresnel);
    float access=openSky*mix(.18,1.,smoothstep(-.03,.68,reflection.y));
    vec3 surroundings=env*access*(1.-station.a)+station.rgb*2.;
    reflectedLight.indirectSpecular=surroundings*lacquer*(1.-.90*rough)*(1.-.46*evening);
  }else{
    float shine=max(0.,dot(reflection,toSun));
    shine*=shine; shine*=shine; shine*=shine; shine*=shine;
    reflectedLight.directSpecular=shine*sun*(.47-.39*rough);
    reflectedLight.indirectSpecular=base*ambient;
  }
`

const crown = `
  vec3 cool=vec3(.072,.164,.31);
  vec3 edge=mix(cool,vec3(1.,.58,.19),sunlit*max(0.,nl*.63+.37));
  reflectedLight.indirectSpecular += f*f*edge*(.11+.47*skyHeight);
`
const leaf = `
  // Thin leaves transmit light from the reverse side.
  float through=max(0.,dot(-eye,toSun));
  reflectedLight.indirectDiffuse+=pigment*sun*(.16+.47*through*through)*max(0.,-nl);
`

const grading = `
  vec3 uvw=sqrt(clamp(gl_FragColor.rgb*(1./6.),0.,1.));
  vec3 graded=texture(agxCube,uvw*(31./32.)+vec3(.5/32.)).rgb;
  gl_FragColor.rgb=graded*graded;
`

// Preserve each material's original shader hooks, including single-bone
// skinning and cloth, and keep distinct keys for pavement and character code.
export function colorPipeline(assets,uniforms) {
  const installed=new WeakSet()
  function bind(object) {
    const m=object.material
    if (!m || installed.has(m) || !(m.isMeshStandardMaterial || m.isMeshLambertMaterial)) return
    installed.add(m)
    const floor=object.name==='courtyard', actor=object.isSkinnedMesh || !!object.geometry.attributes.finish
    const foliage=!!m.alphaTest
    const prev=m.onBeforeCompile, key=m.customProgramCacheKey()
    m.customProgramCacheKey=()=>key+'/island/'+floor+'/'+actor+'/'+foliage
    m.onBeforeCompile=(shader,renderer)=>{
      prev.call(m,shader,renderer)
      Object.assign(shader.uniforms,uniforms,{agxCube:{value:assets.grade},cloudCover:{value:assets.weather}})
      shader.vertexShader='varying vec3 locus;\n'+shader.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        locus = (vec4(mvPosition.xyz,0.) * viewMatrix).xyz + cameraPosition;
      `)
      shader.fragmentShader=lookup+shader.fragmentShader
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n'+(floor?pavement:''))
        .replace(/#include <lights_fragment_begin>[\s\S]*?#include <lights_fragment_end>/,
          illumination+(m.isMeshStandardMaterial?gloss:'')+(actor?crown:'')+(foliage?leaf:''))
        .replace('#include <tonemapping_fragment>',grading)
    }
  }
  return {bind,wind:uniforms.wind}
}
