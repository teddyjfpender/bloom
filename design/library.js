// The shipped game's own cast and maps, loaded from its source modules. The
// rigs are stepped from rest at 60 Hz, so a given time always shows one pose.
import * as T from 'three'
import { createHero, createEnemy } from '../afterglow/actors.js'
import { createArena } from '../afterglow/arena.js'
import { lighting } from '../afterglow/daylight.js'
import { buildAssets, buildEra } from '../afterglow/studio/assets.js'
import { createMotion } from '../afterglow/studio/motion.js'
import { gameThemes as themes, casting } from './casting.js'

const STEP = 1 / 60, V = T.Vector3, r3 = x => Math.round(x * 1000) / 1000
// Durations in seconds. Strike, hit and death follow the simulation's ticks.
const ATTACK = [52 / 60, 38 / 60, 66 / 60]
const clipsFor = kind => kind < 0 ? { idle: 4, walk: 3, fire: 1.2, slash: 24 / 60, hit: 18 / 60 + .2, reload: 1.6 } : { idle: 4, walk: 3, fire: ATTACK[kind] + .2, slash: ATTACK[kind] + .2, hit: .4, death: 38 / 60 }
function stateAt(kind, clip, t, speed) {
  if (kind < 0) return { side: 1, forward: clip === 'walk' ? speed : 0, aim: clip === 'fire' ? 1 : 0, weapon: 0, landedSpeed: 0,
    recoil: clip === 'fire' ? Math.max(0, 1 - (t % .12) * 12) : 0, melee: clip === 'slash' ? Math.min(.999, t / (24 / 60)) : 0, hit: clip === 'hit' ? Math.max(0, 1 - .055 * 60 * t) : 0, reload: clip === 'reload' ? Math.min(.999, t / 1.6) : 0 }
  const attack = clip === 'slash' || clip === 'fire' ? (t < ATTACK[kind] ? Math.max(.001, t / ATTACK[kind]) : 0) : 0
  return { speed: clip === 'walk' ? speed : 0, attack, ranged: clip === 'fire', hit: clip === 'hit' ? Math.max(0, 1 - .14 * 60 * t) : 0, death: clip === 'death' ? Math.min(.999, .001 + t * 60 / 38) : 0, distance: 0 }
}
export async function createLibrary(code) {
  const motion = await createMotion(code), rigs = new Map(), root = new T.Group(), worlds = new Map(); root.name = 'game library'
  let kit, arena, arenaRoot, shown = null, at = { key: '', time: 0 }
  function pick(name) { const c = casting.find(c => c.id === name); if (!c) throw Error(`Unknown game character "${name}". Use one of ${casting.map(c => c.id).join(', ')}`); return c }
  function rig(name) {
    if (rigs.has(name)) return rigs.get(name)
    const c = pick(name), made = c.kind < 0 ? createHero(motion, c.era) : createEnemy(c.kind, motion, c.era)
    made.root.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.userData = { ...o.userData, part: c.label, joint: 'game rig', material: 'costume', settings: [], source: 'afterglow/actors.js' } } })
    const it = { ...c, ...made, speed: c.kind < 0 ? 5.65 : [1.85, 4.6, 1.55][c.kind] }; rigs.set(name, it); return it
  }
  // Rewinding replays from rest; playing forward only takes the next steps.
  function pose(name, clip, time) {
    const it = rig(name), total = clipsFor(it.kind)[clip]
    if (!total) throw Error(`${it.label} has no ${clip} clip. It has ${Object.keys(clipsFor(it.kind)).join(', ')}.`)
    const key = name + clip, goal = Math.round(Math.min(time, total) / STEP)
    if (at.key !== key || goal < at.step) { it.root.position.set(0, 0, 0); it.root.rotation.set(0, 0, 0); it.reset(); at = { key, step: 0 }; it.update(stateAt(it.kind, clip, 0, it.speed), 0) }
    for (; at.step < goal; at.step++) { const t = (at.step + 1) * STEP; if (clip === 'walk') it.root.position.z -= it.speed * STEP; it.update(stateAt(it.kind, clip, t, it.speed), STEP) }
    if (shown !== it) { shown?.root.removeFromParent(); root.add(it.root); shown = it }
    it.root.updateMatrixWorld(true); return it
  }
  async function map(id) {
    const theme = themes.find(t => t.id === id); if (!theme) throw Error(`Unknown map "${id}". Use one of ${themes.map(t => t.id).join(', ')}`)
    kit ??= await buildAssets(code)
    if (!worlds.has(id)) worlds.set(id, theme.era ? await buildEra(code, theme.era) : kit)
    if (!arena) { arenaRoot = new T.Group(); arenaRoot.name = 'game map'; const uniforms = lighting(kit); arena = createArena(arenaRoot, kit, uniforms, code, []) }
    arena.dress(theme, worlds.get(id)); arenaRoot.traverse(o => { if (o.isMesh) o.userData = { ...o.userData, part: o.name || o.parent?.name || 'map piece', joint: theme.place, material: 'map', settings: [], source: 'afterglow/arena.js' } })
    return { root: arenaRoot, theme, update: t => arena.update(t, null, 0) }
  }
  function measure(name, clip) {
    const it = rig(name), total = clipsFor(it.kind)[clip]; pose(name, clip, 0); if (at.step) { at.key = ''; pose(name, clip, 0) }
    const bones = it.root.skeleton.bones.filter(b => /^(foot|hand|head)/.test(b.name)), last = new Map(), out = { character: it.id, clip, duration: r3(total), footSlide: 0, fastest: { joint: '', speed: 0, at: 0 }, lowest: 9 }, p = new V()
    for (let t = 0; t <= total + 1e-6; t += STEP) {
      pose(name, clip, t)
      for (const b of bones) {
        b.getWorldPosition(p); const old = last.get(b), foot = b.name.startsWith('foot')
        if (foot) out.lowest = Math.min(out.lowest, p.y)
        if (old) { const v = p.distanceTo(old) / STEP; if (v > out.fastest.speed) out.fastest = { joint: b.name, speed: v, at: r3(t) }; if (foot && Math.abs(p.y - old.y) < .0015 && p.y < .14 * it.root.scale.x) out.footSlide += Math.hypot(p.x - old.x, p.z - old.z) }
        last.set(b, p.clone())
      }
    }
    out.footSlide = r3(out.footSlide); out.lowest = r3(out.lowest); out.fastest.speed = r3(out.fastest.speed); return { ...out, units: 'metres, seconds, m/s. lowest is the ankle height.' }
  }
  return { root, pose, map, measure, clips: name => clipsFor(pick(name).kind) }
}
