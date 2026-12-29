import * as T from 'three'

// Two boots and the axe share a strip batch. A pair of *world-space* anchor
// positions is sampled after IK, so a scarf turn or a camera pan alone
// cannot draw a trail. Distances are metres, ages are seconds.
const samples=24, lifetime=.124
const a=new T.Vector3(), b=new T.Vector3()

export function trails(scene,hero) {
  const tracks=['foot-1','foot1','gun'].map((name,i)=>({
    bone:hero.root.skeleton.getBoneByName(name),axe:i===2,
    points:Array.from({length:samples},()=>({a:new T.Vector3(),b:new T.Vector3(),age:0})),
    n:0,head:0,running:false
  }))
  const g=new T.BufferGeometry()
  const buffer=new T.InterleavedBuffer(new Float32Array(3*samples*2*6),6).setUsage(T.DynamicDrawUsage)
  g.setAttribute('position',new T.InterleavedBufferAttribute(buffer,3,0))
  g.setAttribute('light',new T.InterleavedBufferAttribute(buffer,3,3))
  const indices=new T.BufferAttribute(new Uint16Array(3*samples*6),1).setUsage(T.DynamicDrawUsage)
  g.setIndex(indices)
  const mesh=new T.Mesh(g,new T.ShaderMaterial({
    depthWrite:false,side:T.DoubleSide,transparent:true,forceSinglePass:true,blending:T.AdditiveBlending,
    vertexShader:`
      attribute vec3 light;
      varying vec3 trail;
      void main(){
        trail=light;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 trail;
      void main(){
        float width=1.-abs(trail.y);
        float hot=width*width;
        vec3 c=mix(vec3(.039,.64,1.),vec3(1.,.31,.028),trail.z);
        gl_FragColor=vec4(mix(c,vec3(1.),hot*.7),trail.x*width*(.5+.42*hot));
        #include <colorspace_fragment>
      }`
  }))
  mesh.frustumCulled=false
  mesh.visible=false
  scene.add(mesh)

  function reset() {
    mesh.visible=false
    for(const track of tracks) {
      track.n=0
      track.running=false
    }
  }
  function update(dt,p,steady) {
    if(!hero.root.visible || steady || dt>=.09) return reset()
    if(dt<=0) return
    let vertices=0,count=0
    for(const track of tracks) {
      const {points,bone,axe}=track
      const record=axe ? p.dive>0 || p.slam>.72 : p.dash>0 || p.kick>.27 || p.dive>0
      if(record) {
        bone.updateWorldMatrix(true,false)
        if(axe) {
          a.set(-.172,0,-1.05)
          b.set(.172,0,-1.05)
        } else {
          a.set(0,-.048,.037)
          b.set(0,.047,.037)
        }
        a.applyMatrix4(bone.matrixWorld)
        b.applyMatrix4(bone.matrixWorld)
        if(!track.running || a.distanceToSquared(points[track.head].a)>4) track.n=0
        track.head=(track.head+1)%samples
        const point=points[track.head]
        point.a.copy(a)
        point.b.copy(b)
        point.age=-dt
        if(track.n<samples) track.n++
      }
      track.running=record
      for(let i=0;i<track.n;i++) {
        const point=points[(track.head-i+samples)%samples]
        point.age+=dt
        if(point.age>lifetime) { track.n=i; break }
        if(i>0) {
          const v=vertices
          indices.array[count++]=v-2
          indices.array[count++]=v-1
          indices.array[count++]=v
          indices.array[count++]=v
          indices.array[count++]=v-1
          indices.array[count++]=v+1
        }
        const fade=1-point.age/lifetime
        for(let j=0;j<2;j++) {
          const k=vertices++*6
          ;(j?point.b:point.a).toArray(buffer.array,k)
          buffer.array[k+3]=fade*fade
          buffer.array[k+4]=j?1:-1
          buffer.array[k+5]=axe?1:0
        }
      }
    }
    mesh.visible=count>0
    if(!count) return
    g.setDrawRange(0,count)
    indices.clearUpdateRanges()
    indices.addUpdateRange(0,count)
    buffer.clearUpdateRanges()
    buffer.addUpdateRange(0,vertices*6)
    buffer.needsUpdate=indices.needsUpdate=true
  }
  return {update,reset}
}

// Sample radial occlusion once at impact. The advancing front extinguishes
// on the near face of cover instead of advertising damage behind it.
export function shockwave(scene,cover,walls,intersect) {
  const segments=144
  const g=new T.RingGeometry(.001,1,segments).rotateX(-Math.PI/2)
  const stop=new T.BufferAttribute(new Float32Array(2*(segments+1)),1)
  g.setAttribute('stop',stop)
  const age={value:1},size={value:0}
  const mesh=new T.Mesh(g,new T.ShaderMaterial({
    uniforms:{age,size},depthWrite:false,transparent:true,blending:T.AdditiveBlending,
    vertexShader:`
      attribute float stop;
      uniform float size;
      varying vec2 ground;
      varying float reach;
      void main(){
        ground=position.xz;
        reach=stop;
        vec3 p=position*size;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec2 ground;
      varying float reach;
      uniform float age;
      void main(){
        float r=length(ground);
        float front=1.-(1.-age)*(1.-age);
        float delta=front-r;
        float crack=sin(18.*atan(ground.y,ground.x)+r*7.)*.006;
        float ring=1.-smoothstep(.0,.061,abs(delta+crack));
        float wave=1.-smoothstep(.0,.126,abs(delta-.117));
        float light=ring+.32*wave;
        float mask=(1.-smoothstep(reach-.035,reach,r))*(1.-age*age);
        gl_FragColor=vec4(1.,.23+ring*.5,.07+.32*ring*ring,mask*light);
        #include <colorspace_fragment>
      }`
  }))
  mesh.frustumCulled=false
  mesh.visible=false
  scene.add(mesh)
  const origin=new T.Vector3(),delta=new T.Vector3()
  function fire(e){
    age.value=0
    size.value=e.value
    mesh.position.set(e.x,e.y+.047,e.z)
    origin.copy(mesh.position)
    origin.y=e.y+.14
    for(let i=0;i<=segments;i++){
      const phase=2*Math.PI*i/segments
      delta.set(e.value*Math.cos(phase),0,-e.value*Math.sin(phase))
      let d=1
      for(const [x,z,w,h,y] of cover) d=Math.min(d,intersect(origin,delta,x,z,w,h,y,0))
      for(const w of walls)if(w.active) d=Math.min(d,intersect(origin,delta,w.x,w.z,w.width,w.depth,w.height,0))
      stop.array[i]=stop.array[i+segments+1]=d
    }
    stop.needsUpdate=true
  }
  function update(dt){
    mesh.visible=age.value<1
    age.value=Math.min(1,age.value+dt/.38)
  }
  function reset(){ mesh.visible=false;age.value=1 }
  return {fire,update,reset}
}
