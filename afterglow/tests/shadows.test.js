import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DirectionalLight, Scene,Vector2,Vector3} from 'three'
import {movingShadows} from '../shadows.js'

function fixture(){
  const sun=new DirectionalLight()
  sun.position.set(-1,.73,.38).setLength(48)
  const scene=new Scene()
  scene.add(sun,sun.target)
  scene.updateMatrixWorld()
  sun.shadow.mapSize.set(1024,1024)
  const shader={shadowStep:{value:new Vector2()}}
  const fit=movingShadows(sun,shader)
  const {camera}=sun.shadow
  camera.near=2
  camera.far=88
  const frame=objects=>{
    fit(objects)
    sun.shadow.updateMatrices(sun)
    return camera
  }
  return {sun,frame,shader}
}

test('the light covers the full horde and off-camera structures, and tightens at close range',()=>{
  const {frame,sun,shader}=fixture()
  const player={x:15,y:2.8,z:-15}
  const enemies=[{x:-23,z:-23,active:true,kind:2},{x:22,z:21,active:true,kind:0}]
  const walls=[{x:-21,z:23,active:true,height:2.3}]
  const box=frame({player,enemies,walls})
  const large=box.right-box.left
  for(const e of [player,...enemies,...walls]) {
    for(let i=0;i<8;i++){
      const p=new Vector3(e.x+(i&1?1:-1),(e.y||0)+(i&2?2.3:0),e.z+(i&4?1:-1)).project(box)
      assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))<1)
    }
    e.active=false
  }
  const close=frame({player,enemies,walls})
  assert.ok(close.right-close.left<large/3)
  assert.ok(sun.shadow.normalBias<.025)
  assert.ok(shader.shadowStep.value.x>0 && shader.shadowStep.value.x<=1.25/1024)
})

test('stable texel alignment across small shifts and quality changes',()=>{
  const {sun,frame}=fixture()
  const player={x:0,y:0,z:0}
  const near=frame({player,enemies:[],walls:[]})
  const left=near.left
  player.x=.001
  assert.equal(frame({player,enemies:[],walls:[]}).left,left)
  for(const n of [512,1024]){
    sun.shadow.mapSize.set(n,n)
    for(let i=0;i<32;i++){
      player.x+=.027
      const box=frame({player,enemies:[],walls:[]})
      const step=(box.right-box.left)/n
      assert.ok(Math.abs(box.left/step-Math.round(box.left/step))<1e-6)
    }
  }
})
