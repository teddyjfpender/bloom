import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { Quaternion, Vector3 } from 'three'
import { createSim } from '../sim/sim.js'
import { createHero, createEnemy } from '../actors.js'
import { createMotion } from '../studio/motion.js'
const motion=await createMotion(readFileSync(new URL('../studio/studio.wasm',import.meta.url)))

function verifyPose(root) {
  root.updateMatrixWorld(true)
  root.skeleton.update()
  assert.ok(root.skeleton.boneMatrices.every(Number.isFinite))
  // Joint-local vertices use the world transform directly in both passes.
  root.skeleton.bones.forEach((bone,j)=>{
    const transform=bone.matrixWorld.clone().multiply(root.skeleton.boneInverses[j])
    transform.elements.forEach((x,i)=>{
      assert.equal(root.skeleton.boneMatrices[j*16+i],Math.fround(x))
    })
  })
  const { skinIndex, skinWeight } = root.geometry.attributes
  // The shader fetches exactly one joint. Reject accidental weighted exports.
  for (let i=0;i<skinIndex.count;i++) {
    assert.ok(skinIndex.getX(i)<root.skeleton.bones.length)
    assert.equal(skinWeight.getX(i),1)
    assert.equal(skinWeight.getY(i)+skinWeight.getZ(i)+skinWeight.getW(i),0)
  }
}

test('all weapon tiers, shoulders and close-range poses keep a finite skeleton and grip',()=>{
  const hero=createHero(motion), muzzle=new Vector3()
  assert.ok(hero.pack.isBone)
  for (const side of [-1,1]) {
    for(let weapon=0;weapon<3;weapon++) for(let level=0;level<=3;level++) {
      for(let k=0;k<=24;k++){
        const phase=k/24
        hero.update({side,weapon,level,pitch:phase*1.5-.75,aim:phase,
          forward:5,strafe:side*3,slide:1-phase,melee:phase},1/60)
        hero.muzzle.getWorldPosition(muzzle)
        assert.ok(muzzle.length()<3)
      }
      verifyPose(hero.root)
    }
  }
})

test('all three infected strains share a rig between detailed and distant meshes',()=>{
  for (let i=0;i<3;i++) {
    const enemy=createEnemy(i,motion)
    const near=enemy.root.geometry.index.count
    enemy.update({speed:4,attack:.68,distance:4},1/60)
    verifyPose(enemy.root)
    enemy.update({speed:2,distance:40},1/24)
    verifyPose(enemy.root)
    assert.ok(enemy.root.geometry.index.count<near*.4)
    enemy.update({speed:0,distance:4,death:.95},1/60)
    assert.equal(enemy.root.geometry.index.count,near)
  }
})

test('slide, dash and recovery move the pilot while keeping the trigger hand seated',()=>{
  for (const side of [-1,1]) {
    const {root,update} = createHero(motion)
    const joint = name => root.skeleton.getBoneByName(name).getWorldPosition(new Vector3())
    const pose = state => {
      update({side,...state},1/60)
      assert.ok(joint('gun').distanceTo(joint('hand'+side))<.02)
      return joint('head')
    }
    for (let i=0;i<30;i++) update({side},1/60)
    const idle = pose({})
    let low
    for (let i=0;i<35;i++) low=pose({forward:10,slide:1,crouch:1})
    assert.ok(idle.y-low.y>.55)
    for (let i=0;i<30;i++) pose({})
    let mid
    for (let i=1;i<=12;i++) {
      const head = pose({strafe:side*18,dash:i/12})
      if (i===6) mid=head
    }
    assert.ok(side*(mid.x-idle.x)>.18)
    for (let i=0;i<60;i++) pose({})
    assert.ok(pose({}).distanceTo(idle)<.05)
    verifyPose(root)
  }
})

test('crowds reuse each indexed costume and keep both detail levels aligned with head hits',()=>{
  for (let kind=0; kind<3; kind++) {
    const a=createEnemy(kind,motion), b=createEnemy(kind,motion)
    assert.equal(a.root.geometry,b.root.geometry)
    assert.notEqual(a.root.skeleton,b.root.skeleton)
    const head=a.root.skeleton.getBoneByName('head')
    for (const distance of [4,40]) {
      b.update({distance},1/20)
      let height=0
      for (let i=0;i<120;i++) {
        a.update({speed:3,distance},1/60)
        height+=head.getWorldPosition(new Vector3()).y/120
      }
      assert.ok(Math.abs(height-[1.57,1.2,2.21][kind])<.06)
      const geometry=a.root.geometry
      assert.equal(geometry,b.root.geometry)
      assert.equal(geometry.groups.length,0)
      for (const attribute of Object.values(geometry.attributes)) {
        assert.equal(attribute.count,geometry.attributes.position.count)
        assert.ok(attribute.array.every(Number.isFinite))
      }
    }
  }
})

test('directional shadows share the animation palette and exclude subpixel costume details',()=>{
  for(const r of [createHero(motion),createEnemy(0,motion),createEnemy(1,motion),createEnemy(2,motion)]){
    const caster=r.root.getObjectByName('silhouette')
    assert.equal(caster.skeleton,r.root.skeleton)
    assert.equal(caster.layers.isEnabled(0),false)
    assert.equal(caster.layers.isEnabled(1),true)
    assert.equal(r.root.castShadow,false)
    assert.ok(caster.geometry.index.count<r.root.geometry.index.count*.28)
    assert.ok(caster.geometry.index.count>300)
    verifyPose(caster)
  }
})

test('Fast streamlines the suit while preserving the rig, joint attachments and muzzle',()=>{
  const a=createHero(motion), b=createHero(motion)
  const high=a.root.geometry
  const p={side:-1,weapon:1,level:2,sprint:.3,forward:3,strafe:.7}
  for(let i=0;i<40;i++) {
    a.update({...p,fast:true},1/60)
    b.update(p,1/60)
  }
  verifyPose(a.root)
  assert.ok(a.root.geometry.index.count<high.index.count*.58)
  assert.equal(a.guns,b.guns)
  assert.equal(a.guns.length,12)
  for(const name of ['head','pack','hand1','foot-1','hem-1_8']) {
    const point = hero => hero.root.skeleton.getBoneByName(name).getWorldPosition(new Vector3())
    assert.ok(point(a).distanceTo(point(b))<1e-5)
  }
  const muzzle = hero => hero.muzzle.getWorldPosition(new Vector3())
  assert.ok(muzzle(a).distanceTo(muzzle(b))<1e-5)
  a.update(p,1/60)
  assert.equal(a.root.geometry,high)
})

test('mantles plant both hands on the simulated lip and vaults free the weapon hand',async()=>{
  const bytes=readFileSync(new URL('../sim/sim.wasm',import.meta.url))
  for(const height of [1.3,2.7]) {
    const scene=await createSim([[0,9.5,3,3,height]],bytes)
    const hero=createHero(motion)
    const p=scene.player
    let contacts=0
    for(let i=0;i<36;i++) {
      scene.step({mantle:true})
      hero.root.position.set(p.x,p.y,p.z)
      hero.update(p,1/60)
      if(p.mantle<.25 || p.mantle>.55) continue
      const palm = s => hero.root.skeleton.getBoneByName('hand'+s).getWorldPosition(new Vector3())
      const grip = s => new Vector3(p.gripX+s*.222,p.gripY+.057,p.gripZ-.046)
      assert.ok(palm(-1).distanceTo(grip(-1))<.05)
      if (p.vault) assert.ok(palm(1).distanceTo(grip(1))>.1)
      else assert.ok(palm(1).distanceTo(grip(1))<.05)
      contacts++
    }
    assert.ok(contacts>=7)
    verifyPose(hero.root)
  }
})

test('each infected strain winds up and leads with the jaw at the simulated strike frame',()=>{
  for(let kind=0;kind<3;kind++) {
    const enemy=createEnemy(kind,motion)
    const at = t => {
      enemy.update({attack:t,distance:2},1/60)
      const end=name=>enemy.root.skeleton.getBoneByName(name).getWorldPosition(new Vector3())
      return {jaw:end('jaw'), claws:[end('hand1'),end('hand-1')]}
    }
    const start=at(.37), hit=at(.7)
    assert.ok(hit.jaw.z < start.jaw.z-.1)
    assert.ok(hit.claws.some((p,i)=>p.distanceTo(start.claws[i])>.35))
  }
})

test('the rig keeps a loaded boot on the ground as the player runs through support',()=>{
  const hero=createHero(motion)
  const feet=[-1,1].map(s=>hero.root.skeleton.getBoneByName('foot'+s))
  const old=[null,null]
  for(const speed of [5.65,8.5]){
    let contacts=0
    for(let i=0;i<120;i++){
      hero.root.position.z-=speed/60
      hero.update({forward:speed,sprint:Number(speed>6)},1/60)
      for(const [j,foot] of feet.entries()) {
        const point=foot.getWorldPosition(new Vector3())
        assert.ok(point.y>.1189)
        if(i>30 && point.y<.1191 && old[j].y<.1191) {
          assert.ok(point.distanceTo(old[j])<.002)
          contacts++
        }
        old[j]=point
      }
    }
    assert.ok(contacts>20)
  }
})

test('close cover raises the gun, the free hand braces and the kicking sole faces the wall',()=>{
  const hero=createHero(motion)
  const joint=name=>hero.root.skeleton.getBoneByName(name)
  for(const side of [-1,1]) {
    for(const n of [new Vector3(0,0,1),new Vector3(side,0,0)]) {
      hero.reset()
      const wall={wallX:n.x,wallZ:n.z,side}
      for(let i=0;i<12;i++) hero.update({...wall,brace:1,blocked:true,targetDistance:.42},1/60)
      assert.ok(hero.muzzle.getWorldPosition(new Vector3()).z>-.33)
      const palm=joint('hand'+(-side)).getWorldPosition(new Vector3())
      assert.ok(Math.abs(palm.dot(n)+.26)<.005)
      hero.update({...wall,air:true,kick:1},1/60)
      const foot=joint('foot'+(n.x ? -side : side))
      const sole=new Vector3(0,1,0).applyQuaternion(foot.getWorldQuaternion(new Quaternion()))
      assert.ok(sole.dot(n)>.97)
      assert.ok(foot.getWorldPosition(new Vector3()).dot(n)<-.36)
    }
  }
})

test('pooled enemies discard the collapsed pose on the first distant frame',()=>{
  for(let kind=0;kind<3;kind++){
    const enemy=createEnemy(kind,motion)
    const height=()=>enemy.root.skeleton.getBoneByName('head').getWorldPosition(new Vector3()).y
    enemy.update({distance:30,death:1},1/60)
    const fallen=height()
    enemy.reset()
    enemy.update({distance:30},1/144)
    assert.ok(height()>fallen+.38)
  }
})

test('the dive arcs downward, strikes at ground contact and releases fire after eight ticks',()=>{
  const hero=createHero(motion)
  const sweep=hero.root.getObjectByName('Axe sweep')
  const gun=hero.root.skeleton.getBoneByName('gun').children.find(child=>child.isMesh)
  for(const side of [-1,1]) {
    const fall=y=>hero.update({side,y,dive:1,vy:-14,air:true},1/60)
    fall(2)
    assert.equal(sweep.visible,false)
    assert.ok(!hero.guns.includes(gun.geometry))
    fall(.54)
    assert.ok(sweep.visible && sweep.geometry.drawRange.count>0)
    assert.equal(sweep.rotation.z,Math.PI*.5)
    hero.update({side,slam:1},1/60)
    assert.ok(sweep.visible)
    hero.update({side,slam:.5},1/60)
    assert.equal(gun.geometry,hero.guns[0])
    assert.equal(sweep.visible,false)
    hero.update({side,melee:.42},1/60)
    assert.ok(sweep.visible)
    assert.equal(sweep.rotation.z,0)
    assert.equal(sweep.scale.x,side)
  }
})

test('ranged infected open their crown and then hook the claws as the projectile leaves',()=>{
  for(let kind=0;kind<3;kind++){
    const enemy=createEnemy(kind,motion)
    const joint=name=>enemy.root.skeleton.getBoneByName(name)
    enemy.update({attack:.32,ranged:true},1/60)
    const anticipation=joint('claw1').rotation.x
    assert.ok(joint('sac').scale.x>1.4)
    assert.ok(joint('petal-1').rotation.z>.38)
    enemy.update({attack:.705,ranged:true},1/60)
    assert.ok(joint('sac').scale.x<.26)
    assert.ok(joint('claw1').rotation.x>anticipation+.85)
  }
})

test('both costume resolutions keep the pointed shells closed and the normals unit length',()=>{
  const normal=new Vector3()
  for(const actor of [createHero(motion),...[0,1,2].map(kind=>createEnemy(kind,motion))]){
    for(const fast of [false,true]){
      actor.update({fast,distance:fast ? 30 : 2},1/60)
      const {index,attributes}=actor.root.geometry
      const n=attributes.position.count
      if(typeof Float16Array==='function') assert.equal(attributes.position.array.BYTES_PER_ELEMENT,2)
      for(let i=0;i<n;i++) assert.ok(Math.abs(normal.fromBufferAttribute(attributes.normal,i).length()-1)<.001)
      // Every directed edge must have exactly one reverse edge.
      const edges=new Set()
      for(let j=0;j<index.count;j+=3) for(let k=0;k<3;k++) {
        const a=index.getX(j+k), b=index.getX(j+(k+1)%3)
        assert.ok(a<n && a!==b && !edges.has(a*n+b))
        edges.add(a*n+b)
      }
      for(const key of edges) assert.ok(edges.has(key%n*n+Math.floor(key/n)))
    }
  }
})

test('distant animation keeps a fractional 24 Hz cadence and avoids detail flicker',()=>{
  const enemy=createEnemy(0,motion)
  const near=enemy.root.geometry
  const jaw=enemy.root.skeleton.getBoneByName('jaw')
  enemy.update({distance:11.2},1/60)
  assert.equal(enemy.root.geometry,near)
  enemy.update({distance:12},1/60)
  const far=enemy.root.geometry
  assert.notEqual(far,near)
  let changes=0
  for(let i=0;i<180;i++) {
    const previous=jaw.rotation.x
    enemy.update({speed:3,distance:11+.35*Math.sin(i)},1/60)
    if(jaw.rotation.x!==previous) changes++
    assert.equal(enemy.root.geometry,far)
  }
  assert.ok(Math.abs(changes-72)<=1)
  enemy.update({distance:10},1/60)
  assert.equal(enemy.root.geometry,near)
})

test('shoulder exchange keeps the hands apart with one palm on the trigger',()=>{
  const hero=createHero(motion)
  const point=name=>hero.root.skeleton.getBoneByName(name).getWorldPosition(new Vector3())
  const trigger=hero.root.skeleton.getBoneByName('gun')
  for(const fps of [30,60,120,144]){
    hero.reset()
    hero.update({side:1,aim:1},0)
    let previous=point('hand-1')
    for(let i=0;i<fps*.4;i++){
      hero.update({side:-1,aim:1},1/fps)
      const left=point('hand-1'), right=point('hand1')
      const grip=trigger.localToWorld(new Vector3(0,.012,0))
      assert.ok(left.distanceTo(right)>.11)
      assert.ok(Math.min(left.distanceTo(grip),right.distanceTo(grip))<.064)
      assert.ok(left.distanceTo(previous)*fps<6)
      previous=left
    }
    assert.ok(previous.distanceTo(trigger.localToWorld(new Vector3(0,.012,0)))<.001)
  }
})
