import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { createHero, createEnemy } from '../actors.js'

function verifyPose(root) {
  root.updateMatrixWorld(true)
  root.skeleton.update()
  assert.ok(root.skeleton.boneMatrices.every(Number.isFinite))
  const { skinIndex, skinWeight } = root.geometry.attributes
  // The shader fetches exactly one joint. Reject accidental weighted exports.
  for (let i=0;i<skinIndex.count;i++) {
    assert.ok(skinIndex.getX(i)<root.skeleton.bones.length)
    assert.equal(skinWeight.getX(i),1)
    assert.equal(skinWeight.getY(i)+skinWeight.getZ(i)+skinWeight.getW(i),0)
  }
}

test('all weapon tiers, shoulders and close-range poses keep a finite skeleton and grip',()=>{
  const hero=createHero(), muzzle=new Vector3()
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
    const enemy=createEnemy(i)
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
    const {root,update} = createHero()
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
    const a=createEnemy(kind), b=createEnemy(kind)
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
  for(const r of [createHero(),createEnemy(0),createEnemy(1),createEnemy(2)]){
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
