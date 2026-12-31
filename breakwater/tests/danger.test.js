import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { start } from './rig.js'
import { createDanger, attacking, direction } from '../loop/danger.js'

const el=()=>({
  children:[],ownerDocument:{createElement:()=>({style:{}})},
  append(n){this.children.push(n)},
  visible(){return this.children.filter(n=>!n.hidden)}
})
function display(){
  const ring=el(),stars=el(),camera=new T.PerspectiveCamera(75,1.65)
  const hud=createDanger(ring,stars,new T.Vector3())
  return {hud,ring,stars,frame:(m,foes=[],yaw=0)=>{
    camera.position.set(m.x,(m.y??0)+1.6,m.z)
    camera.rotation.y=yaw
    camera.updateMatrixWorld()
    hud.step(1/60,m,foes,camera,yaw)
    return ring.visible()
  }}
}

test('the red arrow gives time to dodge each real opening lunge and stops at contact',()=>{
  for(const seed of [1,3,11,29]){
    const r=start(seed), {frame,hud,stars}=display()
    r.ask(3,1)
    let warning=0,red=0,hit=0
    const f=r.s.foes[0]
    for(let i=1;i<=360;i++){
      const events=r.tick()
      if(events.some(e=>e.tag===33)) warning||=i
      const dx=f.x-r.me.x,dz=f.z-r.me.z,yaw=Math.atan2(-dx,-dz)
      const arrows=frame(r.me,[f],yaw+Math.PI)
      if(arrows.some(a=>a.className==='back strike')) {
        red++
        assert.ok(warning>0)
        assert.equal(f.state,2)
        const at={x:r.me.x,y:r.me.y,z:r.me.z,ink:[6]}
        frame(at,[f],yaw)
        assert.equal(stars.visible().length,1)
      }
      const blow=events.find(e=>e.tag===50)
      if(blow) {
        hit=i
        hud.hit(blow)
        assert.equal(attacking(f),false)
        frame(r.me,[f],yaw)
        assert.equal(stars.visible().length,0)
        break
      }
    }
    assert.ok(hit>warning && red>=36 && red===hit-warning)
  }
})

test('a blow is a world direction and moving across the island cannot change its bearing',()=>{
  const {hud,frame,ring}=display()
  assert.equal(direction(1,0,0),Math.PI/2)
  assert.equal(direction(-1,0,0),-Math.PI/2)
  const m={x:-32,z:19,ink:[]}
  hud.hit({nx:1,nz:0})
  hud.hit({nx:0,nz:0})
  const [hit]=frame(m)
  assert.equal(ring.children.length,1)
  assert.equal(hit.style.transform,'rotate(1.57rad)')
  m.x=33
  m.z=-19
  assert.equal(frame(m)[0],hit)
  assert.equal(hit.style.transform,'rotate(1.57rad)')
  assert.equal(frame(m,[],-Math.PI/2)[0].style.transform,'rotate(0.00rad)')
  for(let i=0;i<85;i++) frame(m)
  assert.equal(ring.visible().length,0)
})

test('crowded bearings keep the imminent strike, reuse marks and exclude the exposed helmet',()=>{
  const {hud,frame,ring}=display(),m={x:0,z:0,ink:[]}
  const f={x:-1,z:0,state:1},s={x:-4,z:0,state:2,act:3}
  assert.equal(frame(m,[f,s,f,f]).length,1)
  assert.equal(frame(m,[s,f])[0].className,'back strike')
  s.act=14
  assert.equal(frame(m,[s,f])[0].className,'back')
  assert.equal(ring.children.length,1)
  assert.equal(frame(m,[{...s,act:4,state:3,k:1.25}])[0].className,'back strike')
  assert.equal(frame(m,[{...s,act:6,state:3,k:1.7}])[0].className,'back strike')
  assert.equal(frame(m,[{...s,act:4,state:3,k:1.68}]).length,0)
  frame(m,[f])
  hud.reset()
  assert.equal(ring.visible().length,0)
})
