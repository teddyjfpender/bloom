import * as T from 'three'

// Keep this direction in sync with PhysicalSkyOptions in studio/props.blood.
// The pinhole camera, solar disk, reflection highlights and both shadow maps
// must agree even as the sky changes color between waves.
export const solar = new T.Vector3(-.49,.46,-1).normalize()

const skySample = `
  uniform sampler2D atmosphere;
  uniform vec3 toSun;
  uniform float evening;
  vec3 dome(vec3 d,float lod){
    vec2 st=vec2(.5-atan(d.x,d.z)*.15915494,acos(clamp(d.y,-1.,1.))*.31830989);
    vec3 hdr=textureLod(atmosphere,st,lod).rgb;
    return hdr*hdr*8.;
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
        vec3 breeze = normalize(d+vec3(cirrus.r-.5,cirrus.g-.5,0.)*.051);
        vec3 radiance = dome(breeze,.16);
        float mist = exp(-h*7.);
        float warmth = pow(facing,6.);
        // Teal high sky, warm sea haze and peach undersides on the anvil.
        float cover = smoothstep(.67,1.19,radiance.r/(radiance.b+.002));
        vec3 air = mix(vec3(.012,.217,.86),vec3(.14,.56,1.15),mist);
        vec3 clouds = vec3(1.28,.98,.93)*radiance;
        clouds = mix(vec3(.13,.235,.52),vec3(1.,.80,.67),clouds/(.48+clouds));
        vec3 sky = mix(air, clouds, cover*.94);
        sky += .088*min(radiance,vec3(1.6)) + .14*(cirrus.g-.46);
        sky += cover*vec3(.19,.15,.13)*smoothstep(.47,.77,cirrus.r);
        sky = mix(sky, vec3(1.,.55,.34),mist*.84);
        sky = mix(sky,sky*vec3(.66,.27,.55)+vec3(.09,.019,.122),evening);
        sky += vec3(.95,.30,.072)*exp(-h*5.)*evening;
        sky += vec3(.78,.24,.07)*warmth*.29;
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
  light.position.copy(solar).multiplyScalar(54)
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
    atmosphere:{value:assets.sky}, toSun:{value:solar}, evening:{value:0},
    stationDepth:{value:null}, stationMatrix:{value:new T.Matrix4()},
    transport:{value:null}, economy:{value:false}, wind:{value:0}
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

const indirect = `
  vec3 N=normalize(normal*mat3(viewMatrix));
  vec3 eye=normalize(cameraPosition-locus);
  vec3 reflection=reflect(-eye,N);
  float fres=1.-clamp(dot(N,eye),0.,1.);
  float islandRim=fres*fres;
  float skyHeight=clamp(.5+.5*N.y,0.,1.);
  float shadow=sunMask(locus,N);
  vec4 transfer=texture2D(transport,(locus.xz+.22*N.xz)*(1./64.)+.5);
  float foot=1.-smoothstep(.1,3.2,locus.y);
  float openSky=mix(1.,transfer.a,foot);
  vec2 coord=(locus.xz-locus.y*toSun.xz/toSun.y)*.017;
  float cloud=texture2D(cloudCover,coord+vec2(wind*.002,0.)).r;
  float sunlit=shadow*(1.-.40*smoothstep(.44,.68,cloud));
  vec3 bounce=transfer.rgb*vec3(.50,.37,.29)*foot;
`
// On lower scales skip the general BRDF and the per-fragment DFG lookup.
// Preserve key and fill directions, the Bloodshot sky, muzzle flash, both
// shadow fields and the same material palette. The gloss lobe uses x^16.
const directFast = `
  if(economy){
    float beam=sunlit;
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
      if(receiveShadow) beam*=movingShadow(directionalShadowMap[0],vDirectionalShadowCoord[0]);
    #endif
    vec3 key=beam*directionalLights[0].color*max(0.,dot(N,toSun));
    vec3 fill=directionalLights[1].color*max(0.,dot(normal,directionalLights[1].direction));
    #if NUM_POINT_LIGHTS > 0
      vec3 delta=pointLights[0].position+vViewPosition;
      float d2=dot(delta,delta);
      if(d2<9.) fill+=pointLights[0].color*max(0.,dot(normal,delta))*inversesqrt(.001+d2)
          *max(0.,1.-d2/9.)/(.08+d2);
    #endif
    reflectedLight.directDiffuse=diffuseColor.rgb*(key+fill)*.31831;
    reflectedLight.indirectDiffuse=diffuseColor.rgb*mix(vec3(.31,.085,.081),vec3(.095,.18,.32),skyHeight);
    #ifdef STANDARD
      float shine=max(0.,dot(reflection,toSun));
      shine*=shine; shine*=shine; shine*=shine; shine*=shine;
      reflectedLight.directSpecular=shine*beam*vec3(.73,.50,.28)*(1.-roughnessFactor);
    #endif
  } else {
`

const transferLight = `
  reflectedLight.indirectDiffuse *= .29 + .71*openSky*openSky;
  reflectedLight.indirectDiffuse += diffuseColor.rgb*bounce;
`

const gloss = `
  vec3 env=dome(reflection,roughnessFactor*5.8);
  vec3 lacquer=mix(vec3(.042),diffuseColor.rgb,metalnessFactor);
  float grazing=islandRim*islandRim*fres;
  vec3 reflected=env*mix(lacquer,vec3(.85),grazing);
  reflected*=mix(.16,1.,skyHeight)*openSky*(1.-.46*evening);
  reflectedLight.indirectSpecular += reflected*(1.-.83*roughnessFactor);
`
const crown = `
  float keyEdge=max(0.,dot(N,toSun)*.64+.36);
  vec3 gold=mix(vec3(1.,.61,.21),vec3(1.,.31,.11),evening);
  reflectedLight.indirectSpecular += islandRim*(gold*keyEdge*sunlit*.62 + vec3(.038,.091,.175)*skyHeight);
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
  // The moving shadow map is a depth-comparison texture. One hardware
  // bilinear check already filters four depths, without a per-pixel disk.
  const lights = T.ShaderChunk.lights_fragment_begin
    .replace(/getShadow\( directionalShadowMap\[ i \].*?\)/,
      'movingShadow(directionalShadowMap[ i ],vDirectionalShadowCoord[ i ])')
    .replace('getDirectionalLightInfo( directionalLight, directLight );',`
      getDirectionalLightInfo( directionalLight, directLight );
      #if UNROLLED_LOOP_INDEX == 0
        directLight.color *= sunlit;
      #endif
    `)
  function bind(object) {
    const m=object.material
    if (!m || installed.has(m) || !(m.isMeshStandardMaterial || m.isMeshLambertMaterial)) return
    installed.add(m)
    const floor=object.name==='courtyard', actor=object.isSkinnedMesh || !!object.geometry.attributes.finish
    const prev=m.onBeforeCompile, key=m.customProgramCacheKey()
    m.customProgramCacheKey=()=>key+'/island/'+floor+'/'+actor
    m.onBeforeCompile=(shader,renderer)=>{
      prev.call(m,shader,renderer)
      Object.assign(shader.uniforms,uniforms,{agxCube:{value:assets.grade},cloudCover:{value:assets.weather}})
      shader.vertexShader='varying vec3 locus;\n'+shader.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        locus = (vec4(mvPosition.xyz,0.) * viewMatrix).xyz + cameraPosition;
      `)
      shader.fragmentShader=lookup+shader.fragmentShader
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n'+(floor?pavement:''))
        .replace('#include <lights_fragment_begin>',indirect+directFast+lights)
        .replace('#include <lights_fragment_end>','#include <lights_fragment_end>\n}')
        .replace('#include <aomap_fragment>','#include <aomap_fragment>\n'+transferLight+
          (m.isMeshStandardMaterial?gloss:'')+(actor?crown:''))
        .replace('#include <tonemapping_fragment>',grading)
    }
  }
  return {bind,wind:uniforms.wind}
}
