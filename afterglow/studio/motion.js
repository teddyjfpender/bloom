// One isolated studio instance per game. The ABI has 34 input words,
// 50 pose channels, two six-word ankle targets, one eight-word IK scratch
// slot, 14 scarf points and 66 words of persistent drive/cloth state.
const poseStart=34, bootStart=84, hingeStart=96, clothStart=104
const words=212

export async function createMotion(code) {
  const result=await WebAssembly.instantiate(code)
  const e=(result.instance ?? result).exports
  e.__wasm_call_ctors?.()
  if (typeof e.motion !== 'function') throw Error('Missing Blood motion kernel')

  // The actor pool retains its packets. Rebind all views if allocating
  // a new character grew Wasm memory after an earlier rig was initialized.
  function allocate(kind,seed=0) {
    const base=e.blood_alloc(words*4,16)
    if(!base) throw Error('Could not allocate motion packet')
    const pose={}, boots=[{},{}]
    let data, out, cloth, hinge
    function bind() {
      if (data?.buffer===e.memory.buffer) return
      data=new Float32Array(e.memory.buffer,base,words)
      out=data.subarray(poseStart,bootStart)
      hinge=data.subarray(hingeStart,clothStart)
      cloth=data.subarray(clothStart,clothStart+42)
    }
    function reset() {
      bind()
      data.fill(0)
      data[12]=seed<.5 ? -1 : 1
      data[31]=seed
    }
    reset()

    function step(k,root,dt) {
      bind()
      data[0]=Math.min(.1,Math.max(0,dt))
      data[1]=root.position.x
      data[2]=root.position.z
      data[3]=root.rotation.y
      data[4]=(kind ? k.speed : k.forward) ?? 0
      data[16]=k.hit ?? 0
      if(kind) {
        data[27]=k.stagger ?? 0
        data[28]=k.attack ?? 0
        data[29]=k.death ?? 0
        data[30]=k.ranged ? 1 : 0
      } else {
        data[5]=k.strafe ?? 0
        data[6]=k.sprint ?? 0
        data[7]=k.aim ?? 0
        data[8]=k.slide ?? 0
        data[9]=k.crouch ?? 0
        data[10]=k.air ? 1 : 0
        data[11]=k.vy ?? 0
        data[12]=k.side ?? 1
        data[13]=k.reload ?? 0
        data[14]=k.weapon ?? 0
        data[15]=k.recoil ?? 0
        data[17]=k.melee ?? 0
        data[18]=k.dash ?? 0
        data[19]=k.mantle ?? 0
        data[20]=k.brace ?? 0
        data[21]=k.kick ?? 0
        data[22]=k.dive ?? 0
        data[23]=k.slam ?? 0
        data[24]=k.wallX ?? 0
        data[25]=k.wallZ ?? 0
        data[26]=k.landedSpeed ?? 0
        data[32]=Math.max(0,(k.y ?? 0)-(k.floor ?? 0))
        data[33]=k.blocked || k.target===1 ? (k.targetDistance ?? 75) : 75
      }
      e.motion(base,kind)
      pose.time=out[0]
      pose.stride=out[1]
      pose.swing=out[2]
      pose.bob=out[3]
      pose.sway=out[4]
      pose.flinch=out[47]
      if(kind) {
        pose.wind=out[20]
        pose.slash=out[40]
        pose.bite=out[41]
        pose.lash=out[42]
        pose.buckle=out[43]
        pose.collapse=out[44]
        pose.stagger=out[45]
        pose.toss=out[46]
      } else {
        pose.breath=out[5]
        pose.turnLag=out[6]
        pose.bank=out[7]
        pose.coast=out[8]
        pose.shoulder=out[9]
        pose.slide=out[10]
        pose.sprinting=out[11]
        pose.fall=out[12]
        pose.land=out[13]
        pose.dx=out[14]
        pose.dz=out[15]
        pose.acceleration=out[16]
        pose.turn=out[17]
        pose.load=out[18]
        pose.grab=out[19]
        pose.cut=out[21]
        pose.recover=out[22]
        pose.plant=out[23]
        pose.rush=out[24]
        pose.push=out[25]
        pose.latch=out[26]
        pose.transfer=out[27]
        pose.across=out[28]
        pose.draw=out[29]
        pose.weapon=out[30]
        pose.recoil=out[31]
        pose.brace=out[32]
        pose.kick=out[33]
        pose.dive=out[34]
        pose.slam=out[35]
        pose.wallX=out[36]
        pose.wallZ=out[37]
        pose.handoff=out[38]
        pose.seat=out[39]
        pose.strike=out[48]
        pose.tuck=out[49]
      }
      for(let i=0;i<2;i++) {
        const j=bootStart+6*i, b=boots[i]
        b.x=data[j]
        b.y=data[j+1]
        b.z=data[j+2]
        b.roll=data[j+3]
        b.yaw=data[j+4]
        b.support=data[j+5]
      }
      return pose
    }
    function solve(distance,upper,lower,softness) {
      bind()
      hinge[0]=distance
      hinge[1]=upper
      hinge[2]=lower
      hinge[3]=softness
      e.motion(base,4)
      if(!hinge[7]) throw Error('Invalid limb geometry')
      return hinge
    }
    return { step, solve, boots, reset, get cloth(){return cloth} }
  }
  return { allocate }
}
