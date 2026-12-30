// Run exactly the same inputs against this build or a checkout supplied on the command line.
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { loadavg } from 'node:os'
import * as T from 'three'
const root = process.argv[2] ? pathToFileURL(resolve(process.argv[2], 'breakwater') + '/') : new URL('../', import.meta.url)
const { yard } = await import(new URL('tests/yard.js', root))
const { createEye } = await import(new URL('view/eye.js', root))
const atSpeed = () => yard(1, { x: 3.2, z: 6 })
const sprint = ['sprint'], aim = ['aim'], forward = [0, 1]
const v = r => Math.hypot(r.me.vx, r.me.vz)
const rounded = x => Math.round(x * 1000) / 1000
function response(r, keys, stick, done) {
  for(let i = 1; i <= 30; i++) if (done(r.tick(keys, stick))) return Math.round(1000*i/60)
  return '>500'
}
const r = atSpeed()
r.run(16,sprint,forward)
const pace = v(r), start = atSpeed()
const acceleration = response(start,sprint,forward,()=>v(start)>=pace*.95)
const corner = atSpeed()
corner.run(16,sprint,forward)
const z = corner.me.z
corner.input.yaw = -Math.PI/2
const turn = response(corner,sprint,forward,()=>corner.me.vx>=pace*.95 && Math.abs(corner.me.vz)<.1)
const shot = response(r,['sprint','fire'],forward,ev=>ev.some(e=>e.tag===1))
const stop = atSpeed()
stop.run(16,sprint,forward)
const before = stop.me.z
const braking = response(stop,[],[0,0],()=>v(stop)<.01)
const focus = atSpeed()
const up = response(focus,aim,[0,0],()=>focus.me.aim>.999)
const down = response(focus,[],[0,0],()=>focus.me.aim<.001)
const sprintAim = atSpeed()
sprintAim.run(16,sprint,forward)
const raise = response(sprintAim,['sprint','aim'],forward,()=>sprintAim.me.aim>.999)
const field = [false,true].map(asked=>{
  const e = createEye(new T.PerspectiveCamera(60,1.54,.05,400)), r = atSpeed()
  const look = () => e.step(1/60,r.me,r.input,{asked,fov:80,zoom:1+.28*r.me.aim})
  for(let i=0;i<60;i++) look()
  const up = response(r,aim,[0,0],()=>{look(); return e.wide<=63.375})
  for(let i=0;i<30;i++) { r.tick(aim); look() }
  const down = response(r,[],[0,0],()=>{look(); return e.wide>=79.125})
  return { view:asked?'shoulder':'eye',in95Ms:up,out95Ms:down }
})
console.log(JSON.stringify({ load:loadavg()[0],sprintMetresPerSecond:rounded(pace),start95Ms:acceleration,turn90Ms:turn,
  cornerOverrunM:rounded(z-corner.me.z),brakeMs:braking,coastM:rounded(before-stop.me.z),
  aimedMs:up,loweredMs:down,sprintToAimMs:raise,sprintToShotMs:shot,field },null,2))
