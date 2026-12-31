import * as T from 'three'

// The simulation slot number survives render batch compaction. Project
// the latest four contacts directly on each plate, bolt and bevel. This
// works on narrow faces where a flat decal would protrude past the edge.
const memory=4
export function wear(batch) {
  const slots=batch.instanceMatrix.count
  const book=new Float32Array(slots*4*memory)
  const ids=new T.InstancedBufferAttribute(new Float32Array(slots),1)
  ids.setUsage(T.DynamicDrawUsage)
  batch.geometry.setAttribute('hitRow',ids)
  const material=batch.material=batch.material.clone()
  material.customProgramCacheKey=()=>'plate-impact'
  material.onBeforeCompile=shader=>{
    // The station surface shader provides world position and the same
    // clock as all other moving set dressing.
    shader.uniforms.marks={value:book}
    shader.vertexShader='attribute float hitRow; varying float row;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nrow=hitRow;')
    shader.fragmentShader='varying float row; uniform vec4 marks['+slots*memory+'];\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        float sparkHeat=0.;
        float scratch=0.;
        float lip=0.;
        for(int i=0;i<4;i++){
          vec4 m=marks[int(row+.5)+i];
          if(m.w<=0.) continue;
          vec3 offset=locus-m.xyz;
          float d=length(offset)+.012*sin(dot(offset,vec3(64.,74.,-41.)));
          float rim=1.-smoothstep(.006,.037,abs(d-.091));
          lip=max(lip,rim);
          float spot=1.-smoothstep(.056,.145,d);
          scratch=max(scratch,spot);
          sparkHeat=max(sparkHeat,(rim+spot*.41)*clamp(m.w-wind,0.,1.));
        }
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.019,.013,.024),.9*scratch);
        diffuseColor.rgb+=lip*vec3(.15,.095,.032);
      `)
      .replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        totalEmissiveRadiance+=vec3(2.6,.61,.09)*sparkHeat*sparkHeat;
      `)
  }
  function bind(index,slot) {
    if(ids.array[index]===slot*memory) return
    ids.array[index]=slot*memory
    ids.needsUpdate=true
  }
  function event(hit,now) {
    if(!(hit.wall>=0 && hit.wall<slots)) return
    const start=hit.wall*memory*4
    const end=start+memory*4
    switch(hit.type){
      case 'break': case 'build': case 'repair':
        book.fill(0,start,end)
        return
      case 'shot': case 'pierce': case 'dent': case 'bump': case 'kick':
        book.copyWithin(start+4,start,end-4)
        book[start]=hit.x
        book[start+1]=hit.y
        book[start+2]=hit.z
        book[start+3]=now+.87
    }
  }
  return {bind,event,reset(){book.fill(0)}}
}

// One local light for the strongest contact. A hit normal rejects
// fragments behind the impacted plate. Skip expired and weak contributors.
export function impactLight(uniforms) {
  const pos=uniforms.impact.value
  const plane=uniforms.impactPlane.value
  const tint=uniforms.impactTint.value
  let decay=0,peak=0
  function flash(e,color,flux,speed=18) {
    if(flux<peak) return
    decay=speed
    peak=flux
    plane.set(e.nx||0,e.ny||0,e.nz||0)
    pos.set(e.x+plane.x*.19,e.y+plane.y*.19,e.z+plane.z*.19,flux)
    tint.setHex(color)
  }
  function event(e) {
    switch(e.type) {
      case 'slam': return flash(e,0xff9228,5,10)
      case 'pulse': return flash(e,0x66ffff,5,9)
      case 'burst': return flash(e,0xff4719,2.7,12)
      case 'kick': return flash(e,0x7cf8ff,1.3)
      case 'ram': return flash(e,0xffb335,1.9)
      case 'dent': return flash(e,0xff942b,.8)
      case 'pierce': return flash(e,0x2efcff,1.95)
      case 'shot':
        if(!e.value) return
        if(e.kind===2) return flash(e,0x28f3ff,3,13)
        flash(e,e.kind===3?0x91ffbe:0xffb343,1.25)
    }
  }
  function reset(){ pos.w=peak=0 }
  function update(dt,steady){
    if(!peak) return
    peak*=Math.exp(-decay*dt)
    if(peak<.05) reset()
    pos.w=steady ? 0 : peak
  }
  return {event,reset,update}
}
