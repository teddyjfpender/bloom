import test from 'node:test'
import assert from 'node:assert/strict'
import { createRewards, rewardDelay, rewardReach } from '../rewards.js'
import { clear } from '../arena.js'

function scene() {
  const s = { x: 0, z: 0, aim: 0, arena: { turn: 0, stones: [], walls: [] } }
  const events = []
  const rewards = createRewards(s, { hall: [14, -15, 15] }, type => events.push(type))
  rewards.reset()
  const drop = rewards.drop({ id: 'one', kind: 'boon' })
  return { s, rewards, events, drop }
}

test('walking over a boon waits for input, and combat cannot claim it accidentally', () => {
  const { s, rewards, events, drop } = scene()
  assert.ok(Math.hypot(drop.x, drop.z) > rewardReach)
  s.z = drop.z
  rewards.step(rewardDelay - .02)
  assert.equal(rewards.take(), null)
  rewards.step(25)
  assert.equal(s.reward, drop)
  assert.ok(drop.near)
  assert.deepEqual(events, ['rewardReady'])
  for (const [key, value] of [['offer', []], ['victim', {}], ['staged', {}], ['clip', 'death'], ['over', 'lost']]) {
    s[key] = value
    assert.equal(rewards.take(), null)
    delete s[key]
  }
  s.z += rewardReach + .01
  assert.equal(rewards.take(), null)
  s.z -= .04
  assert.equal(rewards.take(), drop)
  assert.equal(rewards.take(), null)
  assert.deepEqual(events, ['rewardReady', 'collected'])
})

test('a pickup cannot be collected through cover, even after a successful proximity check', () => {
  const { s, rewards, drop } = scene()
  s.z = drop.z + 2.1
  rewards.step(2)
  assert.ok(drop.near)
  s.arena.walls.push([0, drop.z + 1, 1.2, .18, 0])
  assert.equal(rewards.take(), null)
  s.arena.walls.length = 0
  assert.equal(rewards.take(), drop)
})

test('a falling pillar that buries both suit and reward cannot strand the player', () => {
  const { s, rewards, drop, events } = scene()
  rewards.step(1.8)
  const buried = drop.z
  s.z = buried
  s.goal = { type: 'reward', x: drop.x, z: drop.z }
  s.arena.walls.push([0, buried, 3.4, .7, 0])
  s.arena.turn++
  rewards.step(1 / 60)
  assert.equal(rewards.take(), null)
  s.z += 2
  rewards.step(1 / 60)
  assert.ok(clear(s.arena, s.x, s.z, drop.x, drop.z, 1.5))
  assert.deepEqual([s.goal.x, s.goal.z], [drop.x, drop.z])
  assert.equal(s.reward, drop)
  assert.deepEqual(events, ['rewardReady'])
  s.x = drop.x; s.z = drop.z
  assert.equal(rewards.take(), drop)
})
