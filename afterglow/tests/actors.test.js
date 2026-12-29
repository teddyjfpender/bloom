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
