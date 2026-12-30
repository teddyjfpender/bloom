// Fixed f32 packet declared by Carriage in mount.blood. This instance owns
// only one allocation, made at startup. Reuse it across restarts.
const hitBase = 39, hitStride = 7, capacity = 8
const length = hitBase + hitStride*capacity

export function createCarriage(module) {
  const {exports:e} = new WebAssembly.Instance(module)
  e.__wasm_call_ctors?.()
  const base = e.blood_alloc(length*4,16)
  if (!base) throw Error('Could not allocate camera carriage')
  const data = new Float32Array(e.memory.buffer,base,length)
  const pose = data.subarray(16,24)
  let next
  function reset() {
    data.fill(0)
    data[2] = data[35] = data[36] = data[37] = 1 // right shoulder
    data[14] = 1
    next = 0
    e.carriage(base)
  }
  reset()

  // Height and horizontal offsets in metres, roll in degrees. Peaks are
  // per impact, independent of frame rate. The oldest hit is replaced first.
  function impact(x,y,push,bank,hz,halfLife) {
    const i = hitBase + next*hitStride
    next = (next+1)%capacity
    data[i] = 0
    data[i+1] = x
    data[i+2] = y
    data[i+3] = push
    data[i+4] = bank
    data[i+5] = hz
    data[i+6] = halfLife
  }

  function event(hit,p,yaw,side) {
    switch(hit.type) {
      case 'shot':
        if (hit.kind===3) return
        if (hit.kind===1) return impact(-.026*side,.032,-.12,.72*side,4.7,.063)
        if (hit.kind===2) return impact(.016*side,.019,-.083,-.47*side,5.3,.052)
        return impact(-.004*side,.009,-.029,.16*side,8.2,.029)
      case 'land': {
        if (hit.value < 4) return
        const strength=Math.min(1,hit.value*.073)
        return impact(0,-.115*strength,.067*strength,.235*side,3.15,.064)
      }
      case 'hurt': {
        const dx=hit.x-p.x, dz=hit.z-p.z
        const dir=(Math.cos(yaw)*dx-Math.sin(yaw)*dz)/Math.max(.1,Math.hypot(dx,dz))
        return impact(-.067*dir,-.032,-.048,-1.35*dir,3.7,.082)
      }
      case 'kick': return impact(.025*side,.055,.105,-.60*side,3.25,.065)
      case 'slam': return impact(0,-.121,-.115,.72*side,4.55,.087)
      case 'pulse': return impact(0,.032,-.084,0,3.15,.083)
      case 'ram': return impact(.035*side,.025,-.047,.63*side,4.2,.067)
      case 'bump': {
        const k=Math.min(1,hit.value*.065)
        const side=hit.nx*Math.cos(yaw)-hit.nz*Math.sin(yaw)
        return impact(.06*k*side,-.025*k,.09*k,-.86*k*side,3.94,.067)
      }
    }
  }

  function step(p,k,dt,amount) {
    data[0] = dt
    data[1] = k.aim ? 1 : 0
    data[2] = k.side
    data[3] = p.crouch
    data[4] = p.slide
    data[5] = p.sprint
    data[6] = p.dash
    data[7] = p.vy || 0
    const vx=p.vx||0, vz=p.vz||0
    data[8] = Math.cos(k.yaw)*vx-Math.sin(k.yaw)*vz
    data[9] = Math.sqrt(vx*vx+vz*vz)
    data[10] = p.mantle || 0
    data[11] = p.dive || 0
    data[12] = p.kick || 0
    data[13] = p.slam || 0
    data[14] = amount
    data[15] = p.air ? 0 : 1
    e.carriage(base)
    return pose
  }
  return {step,event,impact,reset,pose}
}
