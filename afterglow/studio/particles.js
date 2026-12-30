import * as T from 'three'

const capacity=384, gpuStart=12+capacity*10, solids=gpuStart+capacity*8
const maxCover=64, maxWalls=12
// Spray header, simulation state, GPU attributes, then collider count
// and five bounds per box. Only the 32-byte GPU records are uploaded.
export function createSparks(code,cover=[],walls=[]) {
  if(cover.length>maxCover || walls.length>maxWalls) throw RangeError('Spark collider capacity exceeded')
  const e=new WebAssembly.Instance(code).exports
  e.__wasm_call_ctors?.()
  const words=solids+1+(maxCover+maxWalls)*5
  const base=e.blood_alloc(words*4,16)
  if(!base) throw Error("Could not allocate spray packet")
  const storage=new Float32Array(e.memory.buffer,base,words)
  const u=new Uint32Array(e.memory.buffer,base,words)
  function box(i,x,z,width,depth,height) {
    const j=solids+1+5*i
    storage[j]=x-width*.5
    storage[j+1]=x+width*.5
    storage[j+2]=z-depth*.5
    storage[j+3]=z+depth*.5
    storage[j+4]=height
  }
  let fixed=0
  function place(cover) {
    if(cover.length>maxCover) throw RangeError('Spark collider capacity exceeded')
    for(const [i,b] of cover.entries()){
      if(b.length!==5 || !b.every(Number.isFinite) || b[2]<=0 || b[3]<=0 || b[4]<=0)
        throw RangeError('Expected finite [x, z, width, depth, height] spark cover')
      box(i,...b)
    }
    u[solids]=fixed=cover.length
    u.fill(0,0,4)
  }
  place(cover)
  return {
    gpu:storage.subarray(gpuStart,solids),
    reset(){ u.fill(0,0,4) },place,
    spray(hit,count,color,power) {
      storage[4]=hit.x
      storage[5]=hit.y
      storage[6]=hit.z
      storage[7]=hit.nx||0
      storage[8]=hit.ny||0
      storage[9]=hit.nz||0
      storage[10]=power
      storage[11]=color
      e.spray(base,count,0)
    },
    step(dt) {
      if(!u[0]) return 0
      // Defenses can move between slots on dismantle and rebuild.
      // Read the live pool once per frame, never per ember.
      let n=fixed
      for(let i=0;i<walls.length && i<maxWalls;i++) {
        const w=walls[i]
        if(w.active) box(n++,w.x,w.z,w.width,w.depth,w.height)
      }
      u[solids]=n
      e.spray(base,0,dt)
      return u[0]
    }
  }
}

export function sparkBatch(scene,code,cover,walls) {
  const pool=createSparks(code,cover,walls)
  const quad=new T.PlaneGeometry(2,2)
  const g=new T.InstancedBufferGeometry()
  g.index=quad.index
  g.setAttribute('position',quad.attributes.position)
  g.instanceCount=0
  const stream=new T.InstancedInterleavedBuffer(pool.gpu,8).setUsage(T.DynamicDrawUsage)
  g.setAttribute('spark',new T.InterleavedBufferAttribute(stream,4,0))
  g.setAttribute('flight',new T.InterleavedBufferAttribute(stream,4,4))
  const mesh=new T.Mesh(g,new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      attribute vec4 spark, flight;
      varying vec2 point;
      varying vec3 tint;
      void main() {
        point=position.xy;
        tint=mod(floor(spark.w/vec3(65536.,256.,1.)),256.)/255.;
        tint*=tint;
        vec4 p=viewMatrix*vec4(spark.xyz,1.);
        vec3 v=mat3(viewMatrix)*flight.xyz;
        vec2 dir=v.xy+v.z*p.xy/max(.25,-p.z);
        float speed=length(dir);
        vec2 axis=speed>.001?dir/speed:vec2(1.,0.);
        p.xy+=flight.w*(point.x*axis*(1.2+min(6.,speed*.59))+point.y*vec2(-axis.y,axis.x));
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec2 point;
      varying vec3 tint;
      void main() {
        float r=dot(point,point);
        float core=1.-smoothstep(.01,.35,r);
        gl_FragColor=vec4(mix(tint,vec3(1.),core*.35),1.-smoothstep(.12,1.,r));
        #include <colorspace_fragment>
      }`
  }))
  mesh.frustumCulled=false
  mesh.visible=false
  scene.add(mesh)
  return {
    spray:pool.spray,reset:pool.reset,place:pool.place,
    update(dt) {
      const n=g.instanceCount=pool.step(dt)
      mesh.visible=n>0
      if(!n) return
      stream.clearUpdateRanges()
      stream.addUpdateRange(0,8*n)
      stream.needsUpdate=true
    }
  }
}
