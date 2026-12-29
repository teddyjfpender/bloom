import * as T from 'three'
import { paint } from './actors.js'

// The infected use the same joint order at both detail levels. One row per
// simulation slot holds the current and prior world matrices, independent
// of draw order, strain, hit flash and visibility in the shadow camera.
function skin(material,texture,depth) {
  const base=material.onBeforeCompile
  material.customProgramCacheKey=()=>depth?'horde-depth':'horde-surface'
  material.onBeforeCompile=(shader,renderer)=>{
    shader.uniforms.poses={value:texture}
    shader.vertexShader=`
      #define CROWD_MOTION
      uniform highp sampler2D poses;
      attribute vec4 rowTint;
      attribute vec4 skinIndex;
      varying vec3 flash;
      mat4 crowdPose(int page){
        int x=int(skinIndex.x)*4+page*(textureSize(poses,0).x/2);
        int y=int(rowTint.x);
        return mat4(texelFetch(poses,ivec2(x,y),0),texelFetch(poses,ivec2(x+1,y),0),
          texelFetch(poses,ivec2(x+2,y),0),texelFetch(poses,ivec2(x+3,y),0));
      }
    `+shader.vertexShader
      .replace('#include <skinbase_vertex>', 'mat4 pose=crowdPose(0); flash=rowTint.yzw;')
      .replace('#include <skinnormal_vertex>', 'objectNormal=mat3(pose)*objectNormal;')
      .replace('#include <skinning_vertex>', 'transformed=(pose*vec4(transformed,1.)).xyz;')
    if(!depth) shader.fragmentShader='varying vec3 flash;\n'+shader.fragmentShader
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=flash;')
    base.call(material,shader,renderer)
  }
  return material
}

export function createCrowd(scene,capacity,bones) {
  const page=bones*16, stride=2*page
  const poses=new Float32Array(stride*capacity)
  const texture=new T.DataTexture(poses,8*bones,capacity,T.RGBAFormat,T.FloatType)
  const surface=skin(paint(0),texture,false)
  const depth=skin(new T.MeshDepthMaterial(),texture,true)
  const batches=new Map()
  const seen=new Uint32Array(capacity), owners=Array(capacity)
  const clip=new T.Matrix4(), frustum=new T.Frustum(), bounds=new T.Sphere()
  let frame=0,active=false
  // Reuse source buffers. Only the small [slot, red, green, blue] stream
  // changes between frames. A strain shares one hull across both LODs.
  function batch(source,shadow) {
    let item=batches.get(source)
    if(item) return item
    const geometry=new T.InstancedBufferGeometry()
    geometry.setIndex(source.index)
    for(const key in source.attributes) geometry.setAttribute(key,source.attributes[key])
    const ids=new T.InstancedBufferAttribute(new Float32Array(4*capacity),4)
    ids.setUsage(T.DynamicDrawUsage)
    geometry.setAttribute('rowTint',ids)
    geometry.instanceCount=0
    const mesh=new T.Mesh(geometry,shadow?depth:surface)
    mesh.matrixAutoUpdate=mesh.frustumCulled=mesh.visible=false
    if(shadow) {
      mesh.layers.set(1)
      mesh.castShadow=true
      mesh.customDepthMaterial=depth
    } else mesh.receiveShadow=true
    scene.add(mesh)
    item={geometry,ids,mesh}
    batches.set(source,item)
    return item
  }
  function prepare({root,caster}) {
    if(root.skeleton.bones.length!==bones) throw Error('Incompatible crowd rig')
    batch(root.geometry,false)
    batch(caster.geometry,true)
  }
  function begin(camera) {
    frame++
    active=false
    camera.updateMatrixWorld()
    clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(clip)
    for(const item of batches.values()) item.geometry.instanceCount=0
  }
  function add(slot,rig) {
    const {root,caster}=rig
    // Yaw leaves the centre of the upright rig's sphere unchanged.
    // Reject distant off-screen roots before walking their skeletons.
    bounds.copy(root.boundingSphere)
    bounds.center.multiplyScalar(root.scale.x).add(root.position)
    bounds.radius*=root.scale.x
    const visible=frustum.intersectsSphere(bounds)
    if(!visible && !caster.castShadow) return
    root.updateMatrixWorld()
    active=true
    const offset=slot*stride
    const history=visible && seen[slot]===frame-1 && owners[slot]===rig
    if(history) poses.copyWithin(offset+page,offset,offset+page)
    const joints=root.skeleton.bones
    for(let i=0;i<joints.length;i++) joints[i].matrixWorld.toArray(poses,offset+i*16)
    if(visible) {
      if(!history) poses.copyWithin(offset+page,offset,offset+page)
      owners[slot]=rig
      seen[slot]=frame
      const {geometry,ids}=batch(root.geometry,false)
      const tint=root.material.emissive
      ids.setXYZW(geometry.instanceCount++,slot,tint.r,tint.g,tint.b)
    }
    if(caster.castShadow) {
      const {geometry,ids}=batch(caster.geometry,true)
      ids.setX(geometry.instanceCount++,slot)
    }
  }
  function finish() {
    for(const {geometry,ids,mesh} of batches.values()) {
      mesh.visible=geometry.instanceCount>0
      if(mesh.visible) ids.needsUpdate=true
    }
    if(active) texture.needsUpdate=true
  }
  function clear() {
    for(const {mesh,geometry} of batches.values()) {
      mesh.removeFromParent()
      geometry.dispose()
    }
    batches.clear()
    owners.fill(null)
  }
  return {prepare,begin,add,finish,clear}
}
