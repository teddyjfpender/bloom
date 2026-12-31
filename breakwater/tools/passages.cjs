// Both approaches, temporary shutters and the reverse of every open sign.
const assert = require('node:assert/strict')
module.exports = async function passages({ page, tap, shot }) {
  await tap(0)
  const report=await page.evaluate(async () => {
    const { heightAt } = await import('/breakwater/data/map.js')
    const { world:{signs} }=bw.parts
    await Promise.all([bw.parts.world.rest,bw.parts.hands.rest,signs.load])
    bw.hold(true)
    bw.keep.taught=9
    bw.begin(11,undefined,23)
    const { state, camera }=bw, w=state.world
    w.phase_t=1e6
    const plates=signs.root.getObjectByName('Enamel plates')
    const { map }=plates.material, { uv }=plates.geometry.attributes
    const boards=signs.boards.filter(b=>b.u.kind===30), version=map.version
    const seen=new Map(), errors=[]
    for (const [open,shut] of [[0,0],[511,0],[511,511],[511,0]]) {
      Object.assign(w,{open,shut,shut_t:3})
      w.clock+=.1
      signs.step({state,camera,events:[],dt:1/60,calm:true})
      for (const b of boards) {
        const back=b.shell[0]
        const [x,y]=b.heading
        const actual=Math.round(uv.getX(back)*2048)===x && Math.round((1-uv.getY(back))*2048)===y
        if (actual!==!!(open && !shut)) errors.push([b.u.key,open,shut])
        const source=boards.find(other=>other.u.id===b.u.id && other!==b)
        if (source.u.name===b.u.name || source.u.nx!==-b.u.nx || source.u.nz!==-b.u.nz) throw Error(b.u.key)
        const name=source.u.name
        if (seen.has(name) && seen.get(name)!==b.heading) throw Error(name)
        seen.set(name,b.heading)
      }
    }
    w.shut=w.shut_t=0
    bw.menu.setView(0)
    window.inPassage=(id,front)=>{
      // Approach D2 from the yard so the camera is clear of the stator.
      const u=boards.find(b=>b.u.id===id && (!front || id!==2 || b.u.nz===1)).u
      const mul=front ? 1 : -1
      const x=u.x+mul*2.65*u.nx, z=u.z+mul*2.65*u.nz, y=heightAt(x,z)
      if (!Number.isFinite(y)) throw Error('No floor at '+x+','+z)
      Object.assign(state.me,{x,y,z,vx:0,vy:0,vz:0})
      Object.assign(bw.controls.look,{yaw:Math.atan2(mul*u.nx,mul*u.nz),pitch:Math.atan2(u.y-y-1.85,2.65)})
      for (let i=0;i<(front ? 33 : 12);i++) bw.draw(1/60)
    }
    return {boards:boards.length,exits:seen.size,areas:new Set(seen.values()).size,uploads:map.version-version,errors}
  })
  assert.deepEqual(report,{boards:18,exits:8,areas:8,uploads:0,errors:[]})
  for (const id of [2,6,7]) for (const front of [true,false]) {
    await page.evaluate(([id,front])=>inPassage(id,front),[id,front])
    await shot((front?'enter-':'exit-')+id)
  }
  console.log('Open and locked directions, 18 plaques, eight destinations, no repeated atlas uploads')
}
