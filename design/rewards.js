// Rewards are real places. The simulation owns the delay, the reach check
// and the lifetime of each pickup. Only a fresh interaction can open a hand.
import { clear, outside } from './arena.js'

export const rewardReach = 2.35
export const rewardDelay = 1.35

export function createRewards(s, map, tell, unsafe = () => false) {
  const [half, north, south] = map.hall ?? [Infinity, -Infinity, Infinity]
  const solid = () => s.arena ?? (map.stones ? map : { stones: [], walls: map.walls })
  const distance = o => Math.hypot(s.x - o.x, s.z - o.z)
  let revision
  function reset() {
    revision = solid().turn
    s.rewards = []
    s.reward = null
  }
  // Aim into the player's view, testing a fan on either side for a short,
  // walkable route. Use the live room walls, including broken pillars.
  function spot() {
    const floor = solid(), aim = s.aim ?? s.yaw ?? 0
    for (const radius of [3.9, 2.8, 1.8]) {
      for (let i = 0; i < 16; i++) {
        const a = aim + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 8
        const x = s.x - Math.sin(a) * radius, z = s.z - Math.cos(a) * radius
        if (Math.abs(x) > half - 1 || z < north + 1 || z > south - 1 || unsafe({ x, z })) continue
        if (clear(floor, x, z, x, z, 1.85) && clear(floor, s.x, s.z, x, z, 1.5)) return { x, z }
      }
    }
    const [x, z] = outside(floor, s.x, s.z, 1.85)
    return { x, z }
  }
  function drop(details) {
    const reward = { ...details, ...spot(), age: 0, ready: false, near: false }
    s.rewards.push(reward)
    s.reward = reward
    return reward
  }
  function canTake(o) {
    return o.ready && !s.offer && !s.over && s.clip !== 'death' && !s.staged && !s.victim &&
      distance(o) <= rewardReach && clear(solid(), s.x, s.z, o.x, o.z, 1.1)
  }
  function step(dt) {
    if (!s.rewards.length) return
    let best = null, closest = Infinity
    const floor = solid(), changed = revision !== floor.turn
    revision = floor.turn
    for (const o of s.rewards) {
      // A pillar can still fall in the quiet after the final kill. Only
      // relocate a buried pickup, and keep its age and promised reward.
      if (changed && !clear(floor, o.x, o.z, o.x, o.z, 1.75)) {
        // Blood resolves the player's position after the rules tick. Wait
        // for that separation when the same collapse caught the player.
        if (!clear(floor, s.x, s.z, s.x, s.z, 1.5)) revision = null
        else {
          Object.assign(o, spot())
          if (s.goal?.type === 'reward') Object.assign(s.goal, { x: o.x, z: o.z })
        }
      }
      o.age += dt
      if (!o.ready && o.age >= (o.delay ?? rewardDelay)) {
        o.ready = true
        tell('rewardReady', { x: o.x, z: o.z, kind: o.kind })
      }
      o.near = canTake(o)
      const d = distance(o)
      if (!best || o.near && !best.near || o.near === best.near && d < closest) { best = o; closest = d }
    }
    s.reward = best
  }
  function take() {
    const o = s.reward
    if (!o || !canTake(o)) return null
    s.rewards.splice(s.rewards.indexOf(o), 1)
    s.reward = null
    step(0)
    tell('collected', { x: o.x, z: o.z, kind: o.kind, id: o.id })
    return o
  }
  return { reset, drop, step, take }
}
