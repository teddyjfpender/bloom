// The Vigil's rules, independent of rendering so they can be tested. Distances
// are metres and forward is -Z at yaw 0. What the enemies do is in foes.js and
// the stages and upgrades are in run.js.
//
// The loop: armour does not come back by itself, so attack is the only way to
// live. Parry, dash and heavy blows leave an enemy glowing; striking it then
// is an execution, which nothing can interrupt and which mends armour. The gun
// is strong but heats up and locks, and every cut that lands cools it.
//
// Input: x and y are the stick (-1..1), aim is the camera's yaw, and hold keeps
// the gun up. slash is true while the strike button is down: a tap is a light
// strike, held it becomes a cleave. During a dash it starts a moving cut.
// Other actions, including special (Sunblade) and cast (Gravebind), fire once.
import { contactTime, weapons } from './schema.js'
import { executions as kills, strideFor, cutArc } from './motion.js'
import { maps } from '../afterglow/maps.js'
import { createSolids } from './solids.js'
import { against, clear, createArena, outside, thrown } from './arena.js'
import { createReactions, pace, whole } from './react.js'
import { createSquad } from './squad.js'
import { rooms } from './rooms.js'
import { createDirector, heavy, kinds } from './foes.js'
import { createRun, stages, summons } from './run.js'
import { createExpedition } from './expedition.js'
import { plantTime, victoryPoint } from './victory.js'
import { hand, lineTo, sightOn } from './aim.js'
import { createArms, ease, pinDrag, press as pin, splashOn, touches, trace } from './arsenal.js'
import { rulesOf } from './campaign.js'
import { createBeat } from './impact.js'
import { createBloodMoon, createRelicEffects } from './powers.js'
import { createTechniques } from './techniques.js'
export { attacks, kinds, warn } from './foes.js'
export { boons, stages } from './run.js'
export const places = 20
// A dash is only safe while it is quickest. One that beats a blow comes back
// almost at once; dashing over and over at nothing takes longer each time.
export const charge = { time: .58, moving: .30, safe: .22, speed: 14, wait: .95, tire: .35, quick: .35 }, sprint = 1.34, burst = { opens: .45, radius: 6, damage: 10 }, heavyAfter = .25

const resists = f => f.vow && f.hp > 1 || f.stout && f.hp > f.max * .3
export const opening = f => f.reel > 0 && !f.gripped && !f.bound && !f.out &&
  (f.vow || f.kind === 'prior' || f.mark && f.stout)
export function strikeLabel(f) {
  if (f.kind === 'prior') return f.phase === 3 && f.hp <= f.max * .085 + .5 ? 'Execute' : 'Wound the Prior'
  return resists(f) ? 'Break armour' : 'Execute'
}
// The least time between one execution of a light enemy and the next, in seconds.
export const spacing = 9
const lights = ['slash', 'return', 'whirl'], strikes = [...lights, 'cleave']
// Which way each execution drives the blade: right, up and ahead of the suit.
const drives = { rend: [-1, -.85, 0], crush: [0, -1, .3], reap: [-1, .1, 0], skewer: [.35, 1, 0] }
// How much floor the suit takes up. Nothing alive may stand inside it.
export const suitRadius = doc => .60 * doc.body.bulk * doc.body.height / 2.34
// Ground covered by a strike, for callers without the animation to hand.
const glide = (doc, clip, t) => { if (!strikes.includes(clip)) return 0; const from = doc.blade.windup * .8, k = Math.min(1, Math.max(0, (t - from) / (doc.blade.windup + doc.blade.strike - from))); return doc.blade.lunge * doc.body.height / 2.34 * k * k * (3 - 2 * k) }
// When things happen inside a clip, in clip seconds, likewise.
export const beatsOf = ({ blade: { windup: w, strike: s } }) => ({ cleave: 1.45 * w + .6 * s, whirl: [.7 * w, .7 * w + 2.2 * s], parry: [.03, .25], rend: [.30, .72], crush: [.28, .74], reap: [.20, .60], skewer: [.30, .60] })
const lengthsOf = ({ blade: { windup: w, strike: s, recover: r } }) => ({ slash: w + s + r, return: w + s + r, cleave: 1.45 * w + s + 1.1 * r, whirl: .7 * w + 2.2 * s + .9 * r, parry: .5, rend: 1.15, crush: 1.2, reap: 1, skewer: 1.1, charge: charge.time, burst: 1.15, hit: .7, death: 2.6 })
// Blows land harder as the night goes on. They also bite deeper into thick armour,
// so no class is safe or hopeless. Set with tools/duel.mjs, for the weapons as they are.
const harm = [.9, 1.25, 1.35, 1.6, 1.9, 1.95, 1.15]
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
// code is the compiled studio module: Blood keeps the bodies apart.
export function createPlay({ code, map = maps.necropolis, timing = () => ({}), contact, moments = beatsOf, travel = glide, seed = 5, night = () => ({}) }) {
  const solids = createSolids(code, map), arena = createArena({ map, seed }), solid = arena.state, [half, near, end] = map.hall, suit = { mass: 0, slip: 0, solid: 1, girth: 1.75 }, bodies = [suit, ...Array.from({ length: places }, () => ({}))]
  let q = seed; const rnd = () => (q = q * 16807 % 2147483647) / 2147483647
  let laid = -1, arms, full = 100, doc = null, girth = .8, scale = 1, sworn = 0, hinted = 0, down = {}, kept = {}
  const s = { foes: Array.from({ length: places }, (_, i) => ({ i, kind: 'pilgrim', out: true, x: 0, z: -40, idle: 9, blow: [0, 0, 0] })), best: 0 }
  const beat = createBeat(code)
  // What stands, swings and burns, for the view, the squad and the bots.
  s.arena = solid
  // Stone in the minster includes low breakable tombs. Field colliders
  // represent full height piers, machinery, rock and tree trunks.
  const exposed = f => !map.field || clear(solid, s.x, s.z, f.x, f.z, .98)
  const shotLane = f => map.field ? exposed(f) : clear({ stones: [], walls: solid.walls }, s.x, s.z, f.x, f.z)
  const has = id => s.boons.includes(id), live = () => s.foes.filter(f => !f.out), far = f => Math.hypot(f.x - s.x, f.z - s.z), toward = f => Math.atan2(s.x - f.x, s.z - f.z), is = (...list) => list.includes(s.clip)
  let celebrate = 0
  // Things that just happened, for sound, sparks and the camera. Drained by the view.
  const tell = (type, more = {}) => { s.events.push({ type, ...more }); if (s.events.length > 120) s.events.shift(); run.hear?.(type, more)
    if (type === 'silence' && s.stage < 7) celebrate = 2
    if (type === 'collected' || type === 'vesper') { celebrate = 0; s.victory = null }
    if (s.feats) {
      if (type === 'felled') s.feats.streak = Math.max(s.feats.streak, s.streak)
      if (type === 'moonbreak') s.feats.counters++
      if (type === 'signal') s.feats.salvos++
      if (type === 'fusion') {
        const tally = s.activations
        tally[more.id] = (tally[more.id] ?? 0) + 1
        s.lastFusion = { id: more.id, at: s.clock }
        s.feats.fusions++
      }
    }
    // The hall changes as each stage begins, and once more when the sun comes up.
    if (type === 'vesper') {
      hear(arena.stage(more.n, more.roomId))
      if (more.roomId) crossThreshold(more.formation)
    } if (type === 'daybreak') hear(arena.stage(8)) }
  const react = createReactions({ seed, tell })
  // Let the last blow finish, then plant the weapon when the player settles.
  // This is an overlay only. Combat and movement always respond immediately.
  function salute(dt, input, moving) {
    if (!celebrate && !s.victory) return
    const busy = moving || input.hold || input.fire || input.slash || input.special || input.cast ||
      input.parry || input.charge || input.burst || !is('idle') || s.staged || s.victim || s.speed > .5
    if (celebrate) {
      celebrate = Math.max(0, celebrate - dt)
      // An execution returns to idle one tick before its buffered move starts.
      // Keep the celebration pending across that gap.
      if (busy || s.tap > 0 || s.big > 0 || s.dashAsk > 0 || s.parryAsk > 0) return
      celebrate = 0
      s.victory = { age: 0, duration: 1.35, weight: 1, yaw: s.yaw, x: s.x, z: s.z, kind: s.field ? 'site' : 'room' }
    }
    const v = s.victory
    if (busy || v.weight < 1) v.weight = Math.max(0, v.weight - dt / .115)
    const before = v.age
    v.age += dt
    if (before < plantTime && v.age >= plantTime && v.weight === 1) {
      const { x, z } = victoryPoint(doc), c = Math.cos(v.yaw), d = Math.sin(v.yaw)
      tell('plant', { x: v.x + x * c + z * d, z: v.z + z * c - x * d })
    }
    if (v.age >= v.duration || !v.weight) s.victory = null
  }
  // A staged blow: impact(kind, size, [x, y, z], dir), as impact.js describes. The
  // fight stands still while it is drawn: nobody can be hurt, and whatever is
  // pressed waits for the release. Big ones are kept apart so that each one
  // counts. What comes too soon goes a size down, so a crowd cannot ask for one
  // after another. Returns the size it was given, or null.
  // Only something major is staged, and no two close together: after each the wait
  // is drawn anew, so nobody can count on the next. The Prior's own moments are
  // never kept waiting. Everything else gets its strokes and the fight goes on.
  let toss = seed * 7 + 11, lull = 8; const dice = () => (toss = toss * 48271 % 2147483647) / 2147483647
  // A dash that kills, or throws a body to its death.
  const windfall = (f, by) => { if (f.kind !== 'prior' && (by === 'charge' || (by === 'stone' || by === 'thrown') && s.clock - s.dashed < 1.2)) impact('thrust', 'big', [f.x, 1.3 * kinds[f.kind].tall, f.z], s.dash) }
  const impact = (kind, size, [x, y, z], dir = 0) => {
    if (beat.busy) return null
    if (kind === 'slam' && dice() < .4) kind = 'ring'
    const inked = s.clock - sworn; if (size === 'medium' || size === 'big' && inked < (kind === 'boss' ? 4 : lull)) size = 'small'
    if (size !== 'small' && !beat.hit(kind, size)) size = 'small'
    if (size === 'small') { if (s.clock - hinted < .7 || inked < .5) return null; hinted = s.clock } else {
      sworn = s.clock; lull = 14 + 20 * dice(); s.staged = { kind, size, stage: 'gather', x, y, z, dir }; s.grace = Math.max(s.grace, .1)
      // The dead leave harder than any light blow would send them.
      if (size !== 'medium') for (const f of s.foes) if (f.out && f.fell && !f.idle && !f.fell.sped) { f.fell.sped = true; f.fell.blow = f.fell.blow.map((v, i) => v * (i === 1 ? 1.35 : 1.8)) }
    }
    tell('impact', { kind, size, x, y, z, dir, power: { small: .5, medium: .65, big: .95, final: 1 }[size], lite: size === 'small', ...(size !== 'small' && { gather: beat.gather, hold: beat.hold }) }); return size
  }
  // Has it been long enough since a great one for a lesser blow to earn it?
  // Buttons pressed while a blow is held are kept and answered as it lets go.
  function keep(input) { for (const k in input) if (typeof input[k] === 'boolean' && k !== 'hold' && k !== 'sprint' && k !== 'fire') { if (!input[k]) down[k] = false; else if (!down[k]) kept[k] = down[k] = true } }
  // The way a blade travels, from right, up and ahead of the suit to the world.
  const way = (right, up, ahead) => { const sn = Math.sin(s.yaw), cs = Math.cos(s.yaw); return [right * cs - ahead * sn, up, -right * sn - ahead * cs] }
  const jar = freeze => { s.freeze = Math.max(s.freeze, freeze) }
  const mend = n => { s.health = Math.min(full, s.health + n) }
  const start = clip => { s.clip = clip; s.time = 0; s.shots = 0; s.blendFrom = 1; s.cut = s.rushTarget = null; s.dashCut = false }
  // ---- The hall itself. arena.js says what fell on whom, and this is where it hurts.
  // The story lights the lamps and the hall shows them.
  const lamps = () => { solid.lit = s.tale.lamps; solid.snuffed = s.tale.snuffed }
  // What stands has changed, so tell whoever has to walk round it.
  const relay = () => { laid = solid.turn; solids.lay(solid); squad.lay({ stones: solid.stones, walls: solid.walls, bounds: rooms[solid.roomId]?.bounds }) }
  const view = () => ({ x: s.x, z: s.z, aim: s.aim, room: girth, progress: s.tale?.half ?? 0, foes: s.foes, body: f => kinds[f.kind].body })
  const smite = (x, z, radius, power, by) => hear(arena.strike(x, z, radius, power, by))
  const kindOf = id => map.props?.find(p => p.id === id)?.kind
  function hear(events) {
    for (const { type, ...e } of events) {
      tell(type, e)
      const h = e.harm; if (!h) continue; const push = (x, z) => { const [dx, dz] = thrown(e, x, z); return { dx, dz } }
      if (h.caught.player && h.player) { if (dodging()) evade(e); else { const { dx, dz } = push(s.x, s.z); wound(h.player, s.x - dx, s.z - dz, h.push, kindOf(e.id)) } }
      for (const i of h.caught.foes) { const f = s.foes[i]; if (f.out || f.gripped) continue; const way = push(f.x, f.z)
        if (h.push) { shove(f, way.dx, way.dz, h.push); if (kinds[f.kind].mass < 3) { f.flung = .45; f.struck = null } }
        if (h.daze) { f.daze = Math.max(f.daze, h.daze); f.move = null; f.wait = Math.max(f.wait, .3) }
        if (h.foes) hurt(f, h.foes, type === 'scorch' ? 'fire' : 'stone', { ...way, poise: type === 'scorch' ? 4 : 60 }) }
      if (type === 'crash') { jar(.05); if (h.caught.foes.length > 1) impact('slam', h.caught.foes.length > 2 ? 'big' : 'medium', [e.x, 1, e.z], e.yaw ?? 0) }
    }
  }
  // ---- Bodies coming and going
  function send(kind, at) {
    const f = s.foes.find(f => f.out && f.idle > .3); if (!f) return null
    let x = at?.x, z = at?.z, best = -1e9; const k = kinds[kind], ahead = at?.ahead
    // Out of the floor a few strides off, never inside stone, some of it behind you.
    // Out of a grave or through a breach, where the hall has them.
    if (!at && map.gates) { const g = arena.gate(view()); if (live().some(o => Math.hypot(o.x - g.x, o.z - g.z) < 1.1)) return null; x = g.x; z = g.z }
    else if (!at || ahead) for (let i = 0; i < (ahead ? 24 : 8); i++) { const px = (rnd() * 2 - 1) * (half - .8), pz = Math.max(near + 1, Math.min(end - 1, s.z + (rnd() * 2 - 1) * 13)), d = Math.hypot(px - s.x, pz - s.z), w = -Math.abs(d - (kind === 'cantor' ? 10 : 7.5)) + rnd() * 3 - (d < 4.5 ? 20 : 0) - (ahead && (s.x - px) * Math.sin(s.aim) + (s.z - pz) * Math.cos(s.aim) < .82 * d ? 40 : 0) - (map.stones.some(([a, b]) => Math.hypot(px - a, pz - b) < k.girth + .1) ? 30 : 0) - 3 * live().filter(o => Math.hypot(o.x - px, o.z - pz) < 1.4).length; if (w > best) { best = w; x = px; z = pz } }
    ;[x, z] = outside(solid, x, z, Math.max(k.girth, 1.1 + k.body))
    Object.assign(f, { kind, out: false, idle: 0, guard: null, bound: false, x, z, yaw: Math.atan2(s.x - x, s.z - z), hp: k.hp, max: k.hp, mark: false, size: 1, seed: rnd() * 100, fresh: true, bare: false, blow: [0, 0, 0], fell: null, pin: 0, act: 'roam', u: 0, rise: 1, glow: 0, heat: .3, reel: 0, daze: 0, poise: 0, spent: false,
      vx: 0, vz: 0, mx: 0, mz: 0, fwd: 0, side: 0, flung: 0, wait: .4 + rnd() * .8, eager: rnd() * .5, move: null, name: '', t: 0, landed: false, hop: undefined, feint: false, faked: false, gripped: false, fuse: 0, flank: rnd() < (s.lesson?.kind === 'gun' ? .5 : .28), leaper: rnd() < (s.stage < 2 ? .2 : .45),
      spot: null, stay: 0, dodge: 0, spry: 0, turn: 0, way: rnd() < .5 ? -1 : 1, phase: 1, calls: 0, post: null, pace: 1, burnt: 0, ...whole() }); return f
  }
  const shove = (f, x, z, power) => { const d = Math.hypot(x, z) || 1, v = power * Math.min(1, 1.6 / kinds[f.kind].mass) / d; f.vx += x * v; f.vz += z * v; f.blow[0] += x * v; f.blow[2] += z * v; f.blow[1] += power * .15 }
  // Left open: glowing, helpless and ready to be executed. Executions are kept
  // apart so each one counts: for a few seconds after one, anything short of a brute that
  // would have been left open is thrown clear instead, dazed and there to be cut
  // down. A suit that is nearly finished always gets its chance.
  function stagger(f, time, why) { if (f.reel > 0 || f.out || f.gripped || f.bound || f.kind === 'wick') return
    if (why !== 'knell' && kinds[f.kind].mass < 3 && !f.vow && !f.mark && s.clock - s.killed < spacing && s.health > full * .3 && live().length > 1) { f.move = null; f.poise = 0; f.daze = Math.max(f.daze, .9); if (why === 'parry') { shove(f, f.x - s.x, f.z - s.z, 12); f.flung = .4; f.struck = null } return }
    f.reel = time * (has('reaper') ? 1.5 : 1); f.move = null; f.act = 'reel'; f.poise = 0; f.daze = 0; tell('staggered', { x: f.x, z: f.z, kind: f.kind, why }) }
  const blast = (x, z, radius) => { s.blasts.push({ x, z, age: 0, radius }); tell('blast', { x, z, radius }) }
  function ring(x, z, radius, n, by, power = 9, but = null) { for (const o of live()) if (o !== but && Math.hypot(o.x - x, o.z - z) < radius + kinds[o.kind].body) { shove(o, o.x - x, o.z - z, power); if (kinds[o.kind].mass < 3) o.flung = .4; hurt(o, n, by, { dx: o.x - x, dz: o.z - z }) } }
  function pop(f) { if (f.out) return; const { x, z } = f; die(f, 'wick', {}); blast(x, z, 2.5); ring(x, z, 2.5, 7, 'wick'); react.startle(s.foes, x, z, { radius: 4.5 }) }
  // ---- Harm done
  // How a body takes it. Thrown down or sent reeling, it forgets what it was doing.
  function take(f, by, hit) {
    if (f.kind === 'wick') return; const how = react.hit(f, { by: hit.reaction ?? by, clip: hit.clip, style: weapons[doc.kit.weapon].style, slug: doc.combat.slug, splash: !!doc.combat.splash, dx: hit.dx ?? f.x - s.x, dz: hit.dz ?? f.z - s.z })
    if (how === 'floor' || how === 'stagger' && !heavy(f)) f.move = null
  }
  // hit: { clip, side, dx, dz, poise, pierce } where dx, dz is the way it pushes.
  function hurt(f, n, by, hit = {}) {
    if (f.out || f.gripped && by !== 'execute') return false
    if (f.bound) { tell('blocked', { x: f.x, z: f.z }); return false }
    const k = kinds[f.kind], blade = by === 'cut'
    // The slab turns light cuts and shots from the front. A cleave splits it.
    if (f.kind === 'warder' && !f.bare && !(f.reel > 0) && Math.abs(wrap(f.yaw - toward(f))) < 1.05 && (blade || by === 'shot') && !hit.pierce) {
      if (hit.clip === 'cleave') { f.bare = true; tell('guard', { x: f.x, z: f.z }); take(f, by, hit); f.move = null; f.daze = 1.5; f.poise = k.poise * .6; jar(.05); f.hp = Math.max(1, f.hp - n * .5); return true }
      tell('blocked', { x: f.x, z: f.z }); f.hit = { push: [(f.x - s.x) / (far(f) || 1) * .5, 0, (f.z - s.z) / (far(f) || 1) * .5], high: .66, side: .5 }; if (blade && (f.poise += 9) >= k.poise) stagger(f, 2.6); return false
    }
    // Only harm really done counts as a habit. An execution follows from either
    // weapon, so it says nothing about which one you trust.
    if (by === 'shot') s.habits.gun += Math.min(n, f.hp); else if (blade) s.habits.blade += Math.min(n, f.hp)
    n *= s.laws.harmOut; f.hp -= n; tell('struck', { x: f.x, z: f.z, kind: f.kind, by, n })
    if (f.hp > 0) take(f, by, hit)
    if (f.kind === 'prior') {
      // Each third of its life ends in an execution, never in a stray shot.
      const floor = f.max * (3 - f.phase) / 3; if (f.hp <= floor && by !== 'execute') { f.hp = Math.max(1, floor); if (!(f.reel > 0)) { stagger(f, 7); impact('boss', 'big', [f.x, 2.4, f.z]) } return true }
    }
    if (f.vow && f.hp <= 0 && by !== 'execute') { f.hp = 1; stagger(f, 6); return true }
    if (f.hp <= 0) {
      if (f.kind === 'wick') { if (blade && !untouchable()) wound(8, f.x, f.z, 5, 'wick'); pop(f) } else die(f, by, hit)
      if (by === 'shot' || by === 'stormglass') relicEffects.gunKill(f)
      return true
    }
    if (f.reel > 0) return true
    f.poise += hit.poise ?? 0
    if (f.poise >= k.poise) { stagger(f, heavy(f) ? 3.4 : 2.8, by === 'cut' ? hit.clip : by); if (f.kind === 'prior') impact('boss', 'medium', [f.x, 2.4, f.z]) }
    // Close to death a light enemy sometimes loses its feet: finish it by hand.
    else if (!heavy(f) && !f.spent && f.hp <= f.max * .5 && by !== 'wick') { f.spent = true; if (rnd() < run.mercy()) stagger(f, 2.4, 'mercy') }
    // A real blow spoils a light enemy's swing, but nothing cheap stops a brute.
    if (f.move && !f.landed && !heavy(f) && (blade || by === 'charge' || by === 'burst')) { f.move = null; f.wait = .5 }
    return true
  }
  // The plane a blade cuts holds the blade itself (from the suit to the body)
  // and the path it travels, so a body parts exactly along the stroke.
  function planeOf(f, clip, side) {
    const dx = f.x - s.x, dz = f.z - s.z, d = Math.hypot(dx, dz) || 1, fx = dx / d, fz = dz / d, rx = -fz, rz = fx, tall = kinds[f.kind].tall * f.size
    // path: how far the edge moves right, up and forward as it passes through.
    const [right, up, dip] = clip === 'cleave' || clip === 'crush' ? [.10 * side, -1, 0] : clip === 'rend' ? [-1, -.85, .1] : clip === 'skewer' ? [.35, 1, 0] : clip === 'reap' ? [-1, .1, 0] : clip === 'whirl' ? [-1, -.05, 0] : [-side, side > 0 ? -.34 : .24, -.06]
    const px = rx * right, py = up, pz = rz * right, by = dip; let nx = by * pz - fz * py, ny = fz * px - fx * pz, nz = fx * py - by * px; const l = Math.hypot(nx, ny, nz) * (ny < 0 ? -1 : 1)
    const at = clip === 'cleave' || clip === 'crush' || clip === 'skewer' ? 1.1 : clip === 'rend' ? 1.12 : clip === 'whirl' ? .98 : rnd() < .5 ? 1.24 : .95
    return [nx / l, ny / l, nz / l, at * tall]
  }
  function die(f, by, hit) {
    const k = kinds[f.kind], style = weapons[doc.kit.weapon].style, clip = hit.clip, edge = by === 'cut' || by === 'execute', side = hit.side ?? 1, big = heavy(f)
    let fate = 'fall', plane = null
    if (edge) fate = clip === 'reap' && style !== 3 ? 'behead' : style === 3 ? clip === 'slash' || clip === 'return' ? rnd() < .3 ? 'behead' : rnd() < .6 ? 'burst' : 'fall' : 'burst' : style === 2 && lights.includes(clip) && clip !== 'whirl' && rnd() < .3 ? 'behead' : 'part'
    else if (by === 'shot') fate = doc.combat.splash ? 'burst' : rnd() < (doc.combat.slug > 1 ? .5 : .22) ? 'behead' : 'fall'
    else if (['wick', 'burst', 'stone', 'pyre', 'backdraft'].includes(by) || f.kind === 'wick') fate = 'burst'
    if (fate === 'part') plane = planeOf(f, clip, side)
    if (fate === 'part' || fate === 'behead') tell('severed', { kind: f.kind, x: f.x, y: plane?.[3] ?? 1.5 * k.tall, z: f.z, plane })
    // Halves leave the way the blade was going; everything else the way it was pushed.
    const dx = hit.dx ?? f.x - s.x, dz = hit.dz ?? f.z - s.z, d = Math.hypot(dx, dz) || 1, push = { cut: 3.4, execute: 3, shot: 3.2, charge: 9, stone: 2, burst: 9 }[by] ?? 6, across = edge && plane && clip !== 'cleave' && clip !== 'crush' && clip !== 'skewer' ? 2.4 * (clip === 'return' ? 1 : -1) : 0
    f.fell = { fate, blow: [dx / d * push - dz / d * across + f.vx * .5, by === 'burst' || by === 'wick' ? 4 : 1.8, dz / d * push + dx / d * across + f.vz * .5], ...(plane ? { plane } : {}) }
    f.out = true; f.idle = 0; f.move = null; f.gripped = false; f.reel = 0; if (s.prey === f) s.prey = null
    if (s.victim === f) s.victim = null
    // Those who fall when a stage ends are nobody's kill.
    if (by === 'quelled') { tell('felled', { x: f.x, z: f.z, kind: f.kind, by, fate }); return }
    s.felled++; s.gone++; s.streak++; s.chain = 4; s.score += k.worth * Math.min(8, 1 + Math.floor(s.streak / 5)) * (by === 'execute' ? 2 : 1); s.best = Math.max(s.best, s.score); if (by !== 'burst') s.furnace = Math.min(1, s.furnace + k.stoke)
    tell('felled', { x: f.x, z: f.z, kind: f.kind, by, fate }); windfall(f, by)
    moon.fall(f, by)
    relicEffects.refund(f, hit.dashCut ? 'charge' : by)
    if (by === 'sunblade' || by === 'fire') relicEffects.burnKill(f)
    if (by === 'execute' && has('cascade')) {
      s.bindWait = s.sunWait = 0
      tell('cascade', { x: f.x, z: f.z })
    }
    if (by === 'cut') { mend(big ? 6 : 2); if (has('lastrites') && s.health < full / 3) mend(5) }
  }
  const dodging = () => is('charge') && s.time < (s.stale ? .12 : charge.safe), untouchable = () => s.grace > 0 || dodging() || is('burst', 'death', ...kills)
  // Every blow aimed at the suit comes through here. Says how it ended.
  function blow(f, a) {
    if (!exposed(f)) return 'missed'
    if (dodging()) { evade(f); return 'evaded' }
    if (!a.red && parrying()) {
      parried(f.x, f.z, heavy(f)); if (f.kind === 'prior') { f.move = null; f.wait = 1; f.daze = .9; hurt(f, 2, 'parry', { poise: 55 }) } else if (heavy(f) && f.kind !== 'warder') { f.move = null; f.daze = .8; hurt(f, 2, 'parry', { poise: 70 }) } else stagger(f, 3, 'parry'); return 'parried'
    }
    if (untouchable()) return 'missed'
    wound(a.hit, f.x, f.z, a.push, f.name); return 'hit'
  }
  const parrying = () => { if (!is('parry')) return false; const [from, to] = s.beats.parry; return s.time >= from - .02 && s.time <= Math.max(to, from + .22) }
  // Perfect: the guard came up in the last moment before the blow.
  function parried(x, z, great = false) {
    const perfect = s.time - s.beats.parry[0] < .10
    s.parries++; s.keen = Math.min(3, s.keen + 1); s.grace = Math.max(s.grace, .45); s.parryWait = 0; s.open = true; if (!arms.identity.strike.ring) s.heat = Math.max(0, s.heat - .15); const a = Math.atan2(s.x - x, s.z - z); s.yaw = a; tell('parried', { x, z, perfect }); jar(.08); impact('parry', perfect && great ? 'big' : 'small', [s.x + (x - s.x) * .55, 1.5, s.z + (z - s.z) * .55], a)
    if (has('riposte')) { blast(s.x, s.z, 4); ring(s.x, s.z, 4, 5, 'riposte', 11) }
  }
  // A dash that beats a blow by a hair slows the world for a moment.
  function evade(f) {
    if (s.evaded) return
    s.evaded = true; s.evades++; s.stale = 0; s.tried = 20
    if (s.ready > charge.quick) s.ready = charge.quick
    const before = s.health
    if (s.clock - s.calmAt > 3) {
      s.calmAt = s.clock; s.calm = .75
      // The lightest suit rewards a last-second dodge. A whole volley
      // counts once, and the slow-motion cooldown prevents farming it.
      if (s.journey && doc.class === 'vesper') mend(6)
    }
    tell('evaded', { x: f?.x ?? s.x, z: f?.z ?? s.z, repaired: s.health - before })
  }
  // by is what landed it, so a defeat can say what to do about it. Nothing may
  // spoil the ending once the Prior is down.
  function wound(n, x, z, push = 5, by = null) {
    if (untouchable() || (s.journey || s.stage > 6) && s.tale.phase !== 'fight') return; s.last = by
    // A parry that was a little off still takes the edge from the blow.
    if (is('parry')) n *= .6
    n = Math.round(n * harm[s.stage - 1] * (full / 100) ** .5 * s.laws.harmIn); s.health = Math.max(0, s.health - n); s.hurt = 1; s.streak = 0; s.grace = .5; s.wounds++; s.battered += n / full; jar(.04); tell('wounded', { n, x, z })
    const d = Math.hypot(s.x - x, s.z - z) || 1; s.vx += (s.x - x) / d * push; s.vz += (s.z - z) / d * push
    if (!s.health && s.field?.sanctuary) run.rescue()
    if (!s.health) { start('death'); s.prey = null } else if (is('idle', 'parry') || n > 13 && is('walk', 'run', 'fire')) start('hit')
  }
  const calls = f => { tell('howl', { kind: f.kind, x: f.x, z: f.z, show: f.move?.show ?? 0 }); if (far(f) < 5 && !untouchable()) { const d = far(f) || 1; s.vx += (s.x - f.x) / d * 9; s.vz += (s.z - f.z) / d * 9 } run.call([...summons[f.phase - 1], ...(s.lesson?.kind === 'gun' ? ['vastling', 'wick'] : [])]) }
  // The Prior strides out at anyone who keeps shooting it, and the far dead run flat out
  // to join the fight.
  const squad = createSquad({ code, map, seed, able: f => pace(f) * (f.kind === 'prior' ? s.lesson?.kind === 'gun' ? 1.6 : 1 : far(f) > 9 ? 1.45 : 1) }), director = createDirector({ s, rnd, tell, map, squad, react, bled: f => die(f, 'bled', { dx: 0, dz: 0 }), solid, smite, room: () => girth, blow, burst: pop, call: calls, loose: b => s.bolts.push(b) })
  // A cantor's curse lands where it was drawn. The company can be
  // caught under its own fire, and the hit can bring down a pillar.
  function strikeBrand(o) {
    const { x, z, r } = o
    blast(x, z, r)
    smite(x, z, r * .8, 3, 'foe')
    if (far(o) <= r) {
      if (dodging()) evade(o)
      else wound(10, x, z, 6, 'brand')
    }
    if (!is('death')) ring(x, z, r, 12, 'fire', 11)
  }
  function intercept(shell) {
    const { x, z, r } = shell
    const inside = far(shell) <= r && clear(solid, x, z, s.x, s.z, .85)
    if (inside && parrying()) {
      parried(x, z, true)
      tell('returned', { x: s.x, z: s.z })
      return true
    }
    blast(x, z, r)
    if (inside) {
      if (dodging()) evade(shell)
      else wound(11, x, z, 6, 'shell')
    }
    if (!is('death')) ring(x, z, r, 12, 'fire', 11)
    return false
  }
  const moon = createBloodMoon({ s, solid, tell, detonate(m) {
    const { x, z, r } = m
    const exposed = f => clear(solid, x, z, f.x, f.z, .85)
    const hit = far(m) <= r && exposed(s)
    // Only the first blast crossed on a single dash grants the counter.
    const counter = hit && dodging() && s.moonCounter < s.dashed
    if (counter) {
      s.moonCounter = s.clock
      s.dashes = Math.min(has('secondwind') ? 2 : 1, s.dashes + 1)
      s.stale = 0
      tell('moonbreak', { x, z })
    }
    const radius = counter ? 5 : r
    blast(x, z, radius)
    if (hit) {
      if (dodging()) evade(m)
      else wound(16, x, z, 7, 'moon')
    }
    if (is('death')) return
    for (const f of live()) {
      if (f.gripped || f.bound || Math.hypot(f.x - x, f.z - z) > radius + kinds[f.kind].body * .5 || !exposed(f)) continue
      shove(f, f.x - x, f.z - z, counter ? 15 : 9)
      hurt(f, counter ? 20 : 10, 'fire', { dx: f.x - x, dz: f.z - z, poise: counter ? 50 : 24, reaction: 'blast' })
    }
  } })
  const makeRun = map.field ? createExpedition : createRun
  const run = makeRun({ s, rnd, tell, send, map, stagger, mend, strikeBrand, hurt, wound, blast, ring, intercept, gate: map.gates ? () => arena.gate(view()) : null, options: () => ({ class: doc?.class, ...night() }), quell: () => { for (const f of live()) { f.hp = 0; die(f, 'quelled', { dx: rnd() - .5, dz: rnd() - .5 }) } s.gone = 0; s.bolts = []; s.rings = [] } })
  const relicEffects = createRelicEffects({ s, solid, tell, hurt, shove, stagger, jar })
  const techniques = createTechniques({ s, solid, tell, hurt, shove, jar, mend, collapse: relicEffects.collapse, hall: map.hall })
  function resetAttacks() {
    moon.reset()
    relicEffects.reset()
    techniques.reset()
    s.dashCut = s.cutHeld = false
    s.cutStart = 0
    s.cut = s.cutBlow = s.rushTarget = null
    s.strikeAge = 1
  }
  // A threshold is a cut between places, not a fresh character. Keep
  // earned armour, furnace charge, boons, score, and class. Leave all
  // active swings, shells and delayed attacks in the room that made them.
  function crossThreshold(formation) {
    resetAttacks(); director.reset(); arms?.reset(); relay()
    if (formation) squad.plan(formation)
    for (const f of s.foes) Object.assign(f, { out: true, idle: 9, fell: null, move: null, reel: 0 })
    Object.assign(s, {
      clip: 'idle', yaw: 0, aim: 0, time: 0, speed: 0, course: 0, phase: 0, vx: 0, vz: 0,
      mark: null, prey: null, victim: null, sight: null, point: null, line: null, aiming: 0,
      cues: [], rings: [], bolts: [], blasts: [], fires: [], ready: 0, dashes: has('secondwind') ? 2 : 1,
      dashAsk: 0, tap: 0, big: 0, held: 0, parryAsk: 0, parryWait: 0, combo: 0, link: 0,
      heat: 0, locked: false, keen: 3, freeze: 0, slow: 1, grace: 1, calm: 0, stale: 0, dashed: s.clock - 9
    })
    down = {}; kept = {}; beat.clear(); s.staged = null
  }
  function resetBody() {
    celebrate = 0
    s.victory = null
    const deployment = night().deployment
    if (deployment) q = deployment.seed
    s.feats = deployment ? { streak: 0, counters: 0, salvos: 0, fusions: 0 } : null
    s.activations = deployment ? {} : null
    s.lastFusion = null
    resetAttacks()
    Object.assign(s, { x: 0, z: 0, yaw: 0, aim: 0, vx: 0, vz: 0, speed: 0, phase: 0, gait: null, course: 0, aiming: 0, sight: null, point: null, line: null, grace: 0, gunWait: 0, clip: 'idle', time: 0, health: full, full, lull: 0, stirred: false, swung: false, finisher: '', entry: 0, stale: 0, dashed: -9, killed: -9, battered: 0, tried: 0, ease: 0, retries: 0, felled: 0, gone: 0, shots: 0, blasts: [], fires: [], bolts: [], cues: [], rings: [], blendFrom: 0, heat: 0, locked: false, furnace: 0, ready: 0, dashes: 1, streak: 0, chain: 0, score: 0, freeze: 0, slow: 1, calm: 0, calmAt: -9, hurt: 0, dash: 0, events: [],
      tap: 0, big: 0, parryAsk: 0, dashAsk: 0, trail: 0, swept: 0, keen: 3, rammed: null, held: 0, combo: 0, link: 0, cut: null, mark: null, prey: null, victim: null, takes: 1, parryWait: 0, open: false, evaded: false, arms: arms?.state ?? null, lesson: null, told: {}, habits: { gun: 0, blade: 0, still: 0, time: 0, early: 0, late: 0 }, boons: [], offer: null, over: null, rank: null, clock: 0, stageClock: 0, stage: 1, stages: stages.length, goal: null, boss: null, wounds: 0, executions: 0, parries: 0, evades: 0, beats: { parry: [.03, .25] } })
    sworn = hinted = -9; down = {}; kept = {}; beat.clear(); s.staged = null; for (const f of s.foes) Object.assign(f, { out: true, idle: 9, fell: null, move: null, reel: 0 }); arms?.reset(); director.reset(); arena.reset({ cracked: rulesOf(night()).cracked })
  }
  function reset() {
    resetBody()
    run.begin(1); lamps(); relay()
  }
  // After a defeat: the same stage from its start, with every upgrade kept and
  // the furnace half full. The Prior keeps most of what you did to him. Bells already answered stay answered. It costs rank, and the stage leans on you less.
  function retry() {
    if (s.field || s.over !== 'lost') return false
    const { journey, stage: n, boons, clock, felled, wounds, executions, parries, evades, retries, entry, told } = s
    const boss = s.boss && { phase: s.boss.phase, hp: s.boss.hp }, { answered, said } = s.tale
    // Rebuild only this room. Opening a new night would draw a second starter.
    resetBody()
    s.events.length = 0
    Object.assign(s, { boons: [...boons], clock, felled, wounds, executions, parries, evades, retries: retries + 1, score: entry, told, furnace: .5 }); sworn = hinted = s.calmAt = s.dashed = s.killed = clock - 9; run.begin(n, { boss, said, journey }); s.tale.answered = answered; lamps(); relay(); return true
  }
  // ---- One tick
  function step(real, input, now) {
    doc = now; arms ??= createArms(doc, { rnd }); s.arms = arms.state; if (doc.combat.health !== full) { s.health = Math.max(1, Math.round(s.health / full * doc.combat.health)); full = s.full = doc.combat.health }
    // A great blow holds the whole fight still, then lets it go all at once.
    const pace = beat.step(real), was = s.staged?.stage; if (s.staged) s.staged.stage = beat.stage
    const held = pace < 1; if (held) { keep(input); input = { ...input, slash: false, charge: false, burst: false, parry: false, special: false, cast: false } }
    if (pace <= 0) { s.own = 0; s.slow = 0; return s }
    if (was && beat.stage !== 'gather' && beat.stage !== 'ink') { const { stage, ...e } = s.staged; s.staged = null; s.freeze = 0; s.grace = Math.max(s.grace, .3); tell('release', e); input = { ...input, ...kept }; for (const k in kept) down[k] = false; kept = {} }
    if (s.over || s.offer) { s.own = 0; return s }
    // Weight and near misses bend time. The suit keeps more of its speed than
    // the world does, so a perfect dash is a chance to act and not just a sight.
    const drag = pace < 1 ? pace : s.freeze > 0 ? .22 : 1; s.freeze = Math.max(0, s.freeze - real); s.calm = Math.max(0, s.calm - real); s.slow = drag * (s.calm > 0 ? .35 : 1)
    const dt = real * s.slow, own = s.own = real * drag * (s.calm > 0 ? .75 : 1); s.clock += dt; s.hurt = Math.max(0, s.hurt - real * 1.8); s.aim = input.aim; s.warned = s.cues.length > 0; s.cues = []; s.rings = s.rings.filter(r => r.wave)
    // The first moments of a run belong to the player: nobody swings until they
    // have moved and struck, or six seconds have gone.
    if (s.lull > 0) { s.lull -= dt; s.stirred ||= Math.hypot(input.x, input.y) > .3; if (s.stirred && s.swung) s.lull = 0 }
    // Whoever is trying to answer blows and still taking a beating is given room.
    s.battered *= Math.exp(-dt / 30); s.tried = Math.max(0, s.tried - dt); s.ease = s.lesson?.kind === 'dash' ? 0 : Math.min(1, (s.tried > 0 ? Math.max(0, (s.battered - .3) / .4) : 0) + Math.min(.6, s.retries * .3))
    scale = doc.body.height / 2.34; girth = suitRadius(doc); const { tempo, slug } = doc.combat, edge = doc.combat.cut * (weapons[doc.kit.weapon].bite ?? 1), beats = s.beats = { ...beatsOf(doc), ...moments(doc) }, t = { ...lengthsOf(doc), ...timing() }, length = t[s.clip] ?? t.slash, before = s.time
    // Once the last lamp is lit the suit walks to its place by itself.
    if (s.tale.phase === 'dawn') {
      // From beside or behind the altar, out clear of it first and then across.
      const g = s.goal, by = s.x < g.x ? -1 : 1, round = s.z < g.z - .7 && Math.abs(s.x - g.x) < 3.4, to = round ? { x: g.x + by * Math.max(2.7, Math.abs(s.x - g.x)), z: Math.abs(s.x - g.x) < 2.5 ? s.z : g.z } : g, w = toward(to), d = far(g), k = w - input.aim; input = { x: d > .25 ? -Math.sin(k) * (d > 1 ? .85 : .5) : 0, y: d > .25 ? Math.cos(k) * (d > 1 ? .85 : .5) : 0, aim: input.aim } }
    const push = Math.min(1, Math.hypot(input.x, input.y)), moving = push > .05, course = moving ? input.aim + Math.atan2(-input.x, input.y) : s.yaw, cutting = is(...strikes), at = clip => contact?.(clip) ?? contactTime(doc, clip), lands = { slash: at('slash'), return: at('return'), cleave: beats.cleave, whirl: beats.whirl[1] }
    // An execution or a heavy strike is never allowed to outstay its welcome.
    const rate = cutting ? is('cleave') ? Math.max(tempo, beats.cleave / .85) : tempo : is('hit') ? tempo : is(...kills) ? Math.max(1, length / s.takes) : is('parry') ? Math.max(1, length / .55) : 1
    if (!is('walk', 'run', 'fire')) s.time += own * rate
    // Land before a buffered strike or second dash replaces the charge.
    relicEffects.step()
    if (is('charge') && before < charge.moving && s.time >= charge.moving) relicEffects.land()
    // Presses. A tap swings at once and turns into a cleave if the button stays down.
    const press = input.slash && !down.slash, guard = input.parry && !down.parry, go = input.charge && !down.charge
    const cast = input.cast && !down.cast, special = input.special && !down.special
    if (!held) {
      down = { slash: input.slash, parry: input.parry, charge: input.charge, special: input.special, cast: input.cast }
      if (!input.slash) s.cutHeld = false
      s.strikeAge = press ? 0 : s.strikeAge + real
    }
    s.tap = Math.max(0, s.tap - own); s.big = Math.max(0, s.big - own); s.parryAsk = guard ? .16 : Math.max(0, s.parryAsk - own); s.dashAsk = go ? .20 : Math.max(0, s.dashAsk - own)
    if (press && is('charge') && before < charge.moving && !s.dashCut && !go) startCut()
    else if (press) { s.tap = .32; s.held = 0 } else if (input.slash && !s.cutHeld) { s.held += real; if (s.held >= heavyAfter) { s.held = -.2; s.tap = 0; if (is(...lights) && s.time < (is('whirl') ? beats.whirl[0] : lands[s.clip]) * .9) { const m = s.mark; start('cleave'); s.mark = m; tell('swing', { clip: 'cleave' }) } else s.big = .45 } }
    for (const k of ['grace', 'gunWait', 'parryWait']) s[k] = Math.max(0, s[k] - own)
    if (s.ready > 0 && (s.ready = Math.max(0, s.ready - own)) === 0) s.dashes = has('secondwind') ? 2 : 1
    s.blendFrom = Math.max(0, s.blendFrom - own / .13); if ((s.chain -= dt) <= 0) s.streak = 0; if (!cutting && (s.link -= own) <= 0) s.combo = 0

    // ---- What the suit does next
    const roam = () => { const next = s.speed < .35 && !moving ? 'idle' : s.speed < (is('run') ? 1.8 : 2.3) ? 'walk' : 'run'; if (s.clip !== next) start(next) }
    const swing = clip => { start(clip); s.mark = null; s.tap = s.big = 0; s.combo = clip === 'cleave' || clip === 'whirl' ? 0 : s.combo + 1; s.link = .5; s.cut = new Set(); s.swung = true; tell('swing', { clip }) }
    const dashFree = s.time >= charge.moving && (!s.dashCut || s.time - s.cutStart >= cutArc.end)
    const free = cutting ? s.time > lands[s.clip] + (is('cleave') ? .45 : .2) * (length - lands[s.clip]) : is('charge') ? dashFree : is('burst') ? s.time > .8 : is('hit') ? s.time > .2 : is('parry') ? s.open || s.time >= length * .85 : !is('death', 'kneel', ...kills)
    const shoot = arms.wants(input.fire && s.laws.gun), can = !is('death', 'kneel', 'burst', ...kills)
    // Don't offer an execution while the strike button still means dash cut.
    s.prey = is('death', 'kneel') || is('charge') && !dashFree ? null : pick(moving ? course : s.yaw)
    if (is('death')) { if (s.time >= length) { s.over = 'lost'; tell('lost') } }
    // The night is won and the watch is over: nothing more is asked of the suit.
    else if (is('kneel')) s.yaw = wrap(s.yaw + wrap(toward(s.goal) - s.yaw) * (1 - Math.exp(-own * 2)))
    else if (is(...kills)) { if (s.time >= length * .92) { s.grace = Math.max(s.grace, .4); roam() } }
    else if (input.burst && s.furnace >= 1 && !is('burst', 'charge')) { start('burst'); s.furnace = 0; tell('gather') }
    // The dash cancels anything but the furnace, toward the stick or straight ahead.
    else if (s.dashAsk > 0 && s.dashes > 0 && can && !(is('charge') && !dashFree)) {
      dash(course)
      // Let a thumb roll from Square onto Cross, too. A strike buffered
      // earlier in a combo still cancels normally when the player dodges.
      if (press || input.slash && !s.cutHeld && s.strikeAge <= .09) startCut()
    }
    else if (s.parryAsk > 0 && !s.parryWait && can && !dodging() && !(is('parry') && !s.open)) { s.parryAsk = s.tap = s.big = 0; s.freeze = Math.min(s.freeze, .017); start('parry'); s.open = false; s.parryWait = .62; const f = threat(); if (f) { s.yaw = wrap(toward(f)); s.tried = 20 } }
    else if ((s.tap || s.big) && s.prey && (free || cutting)) execute(s.prey)
    else if (free && s.big) swing('cleave')
    else if (free && s.tap) swing(lights[s.combo])
    else if (free && (shoot || input.hold)) { if (!is('fire')) start('fire') }
    else if (is('fire') || free && moving || s.time >= length || is('idle', 'walk', 'run')) roam()
    const swinging = is(...strikes), land = swinging ? is('whirl') ? beats.whirl[0] : lands[s.clip] : 0, all = live(), jogged = s.time > before ? before : 0
    // A strike goes to the closest foe, preferring the way the stick points, and
    // keeps that foe for the whole swing, so a slow weapon never dithers.
    if (swinging && (!s.mark || s.mark.out)) s.mark = all.map(f => [far(f) - (moving ? 1.8 * Math.cos(toward(f) - course) : 0), f]).filter(([, f]) => !f.bound && far(f) < 4.4 * scale && exposed(f)).sort((a, b) => a[0] - b[0])[0]?.[1]
    // A round goes to whatever the crosshair is on. Without a camera (tests, the
    // studio's own drives) it goes to whoever stands nearest the way faced.
    s.point = is('fire') && input.look ? sightOn(input.look, all.filter(f => far(f) < 24 && shotLane(f)).map(f => ({ x: f.x, z: f.z, body: kinds[f.kind].body, tall: kinds[f.kind].tall, foe: f }))) : null
    if (s.point?.foe) s.point.foe = s.point.foe.foe; s.line = s.point ? input.aim + Math.max(-.7, Math.min(.7, wrap(lineTo(s, s.point.foe ?? s.point) - input.aim))) : null
    s.sight = s.point ? s.point.foe : is('fire') ? all.map(f => [Math.abs(wrap(toward(f) - input.aim)) * Math.min(6, far(f)), f]).filter(([k, f]) => far(f) < 24 && k < Math.min(6, far(f)) * .30 && shotLane(f)).sort((a, b) => a[0] - b[0])[0]?.[1] ?? null : null
    s.aiming += ((is('fire') && input.hold ? 1 : 0) - s.aiming) * (1 - Math.exp(-own * 12))
    const heading = swinging ? (s.mark ? toward(s.mark) : course) : is('fire') ? s.line ?? (s.sight ? toward(s.sight) : input.aim) : course
    if (is('fire') || swinging && s.time < land || is('walk', 'run') && moving) s.yaw = wrap(s.yaw + wrap(heading - s.yaw) * (1 - Math.exp(-own * doc.gait.turn * (is('fire') ? 3 : 2))))
    // Weight shows in how the suit gathers and sheds speed, not in lag.
    const top = doc.gait.run * (s.field?.pace ?? 1) * (is('idle', 'walk', 'run') ? (input.sprint ? sprint : 1) : is('fire') ? .62 * arms.state.drag : is('hit') ? .5 : is('parry') ? .35 : 0) * push, grip = 1 - Math.exp(-own * (top ? 10 : 14) * (s.field?.grip ?? 1))
    s.vx += (-Math.sin(course) * top - s.vx) * grip; s.vz += (-Math.cos(course) * top - s.vz) * grip; s.x += s.vx * own; s.z += s.vz * own; s.speed = Math.hypot(s.vx, s.vz)
    // Reaching for a foe carries the body in, so a strike closes the gap.
    if (swinging && s.mark && s.time < land) { const gap = far(s.mark) - (girth + kinds[s.mark.kind].body + .45) - Math.max(0, travel(doc, s.clip, land) - travel(doc, s.clip, s.time)), left = Math.max(.03, (land - s.time) / rate); if (gap > 0) { const v = Math.min(11, gap / left) * own; s.x -= Math.sin(heading) * v; s.z -= Math.cos(heading) * v } }
    if (swinging) { const d = travel(doc, s.clip, Math.min(s.time, length)) - travel(doc, s.clip, jogged); if (d > 0) { s.x -= Math.sin(s.yaw) * d; s.z -= Math.cos(s.yaw) * d } }
    // Legs turn over with the ground covered, whatever the arms are doing.
    const stride = strideFor(doc, s.speed), old = s.phase; s.phase += s.speed / stride * own; s.gait = { stride: stride / scale, cadence: Math.max(.2, s.speed / stride) }; s.course = s.speed > .1 ? Math.atan2(-s.vx, -s.vz) : s.yaw
    if (is('walk', 'run')) s.time = (s.phase % 1) / s.gait.cadence; if (s.speed > .5 && Math.floor(s.phase * 2) !== Math.floor(old * 2)) { const left = Math.floor(s.phase * 2) % 2 === 0 ? -1 : 1, out = .24 * scale * left; tell('boot', { x: s.x + Math.cos(s.yaw) * out - Math.sin(s.course) * .4 * scale, z: s.z - Math.sin(s.yaw) * out - Math.cos(s.course) * .4 * scale, side: left, n: s.speed / doc.gait.run * (.55 + .45 * doc.body.bulk) }) }
    const throwYaw = input.hold && s.point ? toward(s.point) : moving && !input.hold ? course : input.aim
    // A ram, spell or blade hit can stagger the same foe again this step.
    // Once the original opening lapses, it cannot be claimed by this dash.
    if (s.rushTarget && !opening(s.rushTarget.foe)) s.rushTarget = null
    techniques.step(dt, { special, cast, hold: input.hold }, throwYaw, !is('burst', ...kills))
    if (is('idle') && s.sunblade && !s.sunblade.returning && s.sunblade.age < .18) {
      const facing = Math.atan2(-s.sunblade.dx, -s.sunblade.dz)
      s.yaw = wrap(s.yaw + wrap(facing - s.yaw) * (1 - Math.exp(-own * doc.gait.turn * 2)))
    }
    if (is('charge') && s.time < charge.moving) rush(own, push, all)
    if (s.dashCut) sweep(all, own)
    if (is('burst') && before < burst.opens && s.time >= burst.opens) { s.blasts.push({ x: s.x, z: s.z, age: 0, radius: burst.radius }); tell('burst', { x: s.x, z: s.z, radius: burst.radius }); jar(.06); s.heat = 0; s.locked = false; s.bolts = s.bolts.filter(b => b.mine); let caught = 0; for (const f of all) if (far(f) < burst.radius) { caught++; shove(f, f.x - s.x, f.z - s.z, 15); f.flung = kinds[f.kind].mass < 3 ? .5 : 0; hurt(f, burst.damage, 'burst', { poise: 60 }) } impact('burst', caught > 2 ? 'big' : 'small', [s.x, 1.2, s.z]) }
    const seen = f => { const dx = f.x - s.x, dz = f.z - s.z; return { ahead: -dx * Math.sin(s.yaw) - dz * Math.cos(s.yaw), side: dx * Math.cos(s.yaw) - dz * Math.sin(s.yaw), far: Math.hypot(dx, dz) } }
    // ---- The blade
    if (swinging) bite(seen, jogged, land, beats, edge, all)
    if (is(...kills)) finish(own, jogged, beats[s.clip])
    hands(own, input, all)
    s.blasts = s.blasts.filter(b => (b.age += dt) < .6)
    for (const r of s.rings) if (r.wave) { if ((r.hold -= dt) > 0) continue; r.was = r.r * r.k; r.k += r.speed / r.r * dt; const d = Math.hypot(s.x - r.x, s.z - r.z), at = r.r * r.k; if (!r.hit && d > r.was - .25 && d < at + .25) { r.hit = true; if (dodging()) evade(r); else wound(r.harm, r.x, r.z, 9, 'wave') } }
    s.rings = s.rings.filter(r => !r.wave || r.k < 1)
    for (const o of s.fires) { o.age += dt; for (const f of all) if (!f.out && s.clock - f.burnt > .45 && Math.hypot(f.x - o.x, f.z - o.z) < o.r + kinds[f.kind].body) { f.burnt = s.clock; hurt(f, 2, 'fire') } } s.fires = s.fires.filter(o => o.age < 2.6)
    if (s.bolts.length) fly(dt)
    moon.step(dt)
    // ---- Everybody else
    // A suit that has fallen clears no stage and is offered nothing.
    if (!is('death')) run.step(dt); if (s.tale.knelt && !is('kneel')) { start('kneel'); s.prey = null } if (s.over) return s
    if (!is('death')) director.step(dt, is(...kills) || s.lull > 0); else for (const f of live()) { f.act = 'roam'; f.u = 0; f.glow = 0; f.mx *= .9; f.mz *= .9 }
    for (const f of s.foes) { if (f.out) { f.idle += real; continue } f.ox = f.x; f.oz = f.z; f.kx = f.vx * dt; f.kz = f.vz * dt; const slowed = pinDrag(f) * (f.snared ? heavy(f) ? .58 : .12 : 1); ease(f, dt); f.x += f.kx + f.mx * slowed * dt; f.z += f.kz + f.mz * slowed * dt; if (f.flung > 0) crash(f); const wane = Math.exp(-dt * (f.flung > 0 ? 4.5 : 8)); f.vx *= wane; f.vz *= wane }
    settle(dt, own, moving)
    salute(own, input, moving)
    hear(arena.step(dt, view())); s.cues = s.cues.filter(c => s.foes[c.i].move); if (laid !== solid.turn) relay()
    lamps(); s.rings.push(...solid.rings); return s
  }
  // Whoever is about to land a blow, so a parry faces it.
  function threat() { let best = null, soon = .75; for (const f of live()) if (f.move && !f.landed && !f.move.red && !f.move.far && far(f) < 7) { const left = f.move.wind * f.pace + (f.move.air ?? 0) - f.t; if (left < soon) { soon = left; best = f } } if (!best) for (const b of s.bolts) if (!b.mine) { const d = Math.hypot(b.x - s.x, b.z - s.z); if (d < 5) return b } return best }
  function pick(yaw) {
    let best = null, least = 1e9
    const reach = (has('reaper') ? 7 : 3.5) * scale
    for (const f of s.foes) if (!f.out && f.reel > 0 && !f.gripped) {
      const d = far(f)
      if (d > reach || !exposed(f)) continue
      const w = d - Math.cos(toward(f) - yaw) - (f.kind === 'prior' ? 3 : heavy(f) ? .6 : 0)
      if (w < least) { least = w; best = f }
    }
    return best
  }
  function dash(course) {
    s.prey = null
    // Was that early, or did it cut it fine?
    let left = 9; for (const f of live()) if (f.move && !f.landed && !f.move.far && !f.move.call && far(f) < girth + kinds[f.kind].body + (f.move.ring ?? f.move.reach ?? 0) + (f.move.air ? 5 : 1.6)) left = Math.min(left, f.move.wind * f.pace + (f.move.air ?? 0) - f.t)
    if (left < 1.2) s.habits[left > .5 ? 'early' : 'late']++
    director.bait(charge.moving + .20)
    s.stale = s.clock - s.dashed < 3 && !s.evaded ? Math.min(3, s.stale + 1) : 0; s.dashed = s.clock; if (s.stale) s.habits.early += .7
    // Defence answers at once: whatever strike was waiting is dropped and a blow's hitstop ends.
    start('charge'); s.dashAsk = s.tap = s.big = 0; s.freeze = Math.min(s.freeze, .017); s.dashes--; s.ready = (charge.wait + charge.tire * s.stale) * (has('secondwind') ? .8 : 1); s.yaw = s.dash = wrap(course); s.rammed = new Set(); s.evaded = false; s.trail = 0; tell('charge', { x: s.x, z: s.z }); if (left < charge.safe) evade()
    techniques.dash()
    relicEffects.dash(charge.speed * .25 * (1 - .17 * s.stale) * doc.gait.run / 5.4)
  }
  // Lay a single right-to-left cut over the dash. Keep the dash clock,
  // invulnerability and body collisions, including Bellfall at the landing.
  function startCut() {
    s.cutHeld = s.dashCut = s.swung = true
    s.cutStart = s.time
    s.tap = s.big = s.held = 0
    s.cut = new Set()
    s.cutBlow = arms.blow('slash', scale)
    // Aimed dash cuts can take an existing opening on a campaign elite.
    // A sideways escape or a guard broken by this same cut stays a sweep.
    if (s.field?.deployment || s.journey?.deployment) {
      let range = 7
      for (const f of s.foes) if (opening(f)) {
        const d = far(f)
        if (d < range && Math.abs(wrap(toward(f) - s.dash)) < .48 && clear(solid, s.x, s.z, f.x, f.z, .85)) {
          s.rushTarget = { foe: f, seed: f.seed }
          range = d
        }
      }
    }
    s.combo = 1; s.link = .78
    tell('dashcut', { x: s.x, y: 1.25 * scale, z: s.z, yaw: s.dash })
  }
  // A body check or actual blade contact is required. Keep the usual
  // execution distance, wall test and damage gates at the moment of impact.
  function closeIn(f) {
    const target = s.rushTarget
    if (target?.foe !== f || f.seed !== target.seed || !opening(f) || far(f) > 3.5 * scale ||
        !clear(solid, s.x, s.z, f.x, f.z, .85)) return false
    tell('cutHit', { x: f.x, y: kinds[f.kind].tall * f.size, z: f.z, yaw: s.dash })
    tell('rushfinish', { x: f.x, z: f.z, kind: f.kind })
    execute(f)
    return true
  }
  function sweep(all, dt) {
    const t = s.time - s.cutStart
    if (t < cutArc.wind || t - dt > cutArc.end) return
    const edge = age => -1.44 + 2.94 * Math.min(1, Math.max(0, (age - cutArc.wind) / (cutArc.end - cutArc.wind)))
    const from = edge(t - dt), to = edge(t), b = s.cutBlow
    const reach = girth + Math.min(2.4, b.reach) + .25
    for (const f of all) {
      if (f.out || f.gripped || f.bound || s.cut.has(f)) continue
      const radius = kinds[f.kind].body, d = far(f)
      if (d > reach + radius) continue
      const a = wrap(toward(f) - s.dash), rim = Math.asin(Math.min(1, (radius + .25) / Math.max(.1, d)))
      // A body rammed directly ahead meets the edge before the impulse
      // carries it out of reach. Each foe can only catch this cut once.
      if ((a + rim < from || a - rim > to) && !s.rammed.has(f)) continue
      if (s.rushTarget && closeIn(f)) return
      if (!clear(solid, s.x, s.z, f.x, f.z, .85)) continue
      s.cut.add(f)
      const dx = f.x - s.x, dz = f.z - s.z, damage = arms.share(b, 0, f) * (s.stale ? 1.22 : 1.62)
      if (!hurt(f, damage, 'cut', { dx, dz, clip: 'slash', dashCut: true, poise: b.poise * 1.25 })) continue
      if (!s.rammed.has(f)) shove(f, dx, dz, 4)
      if (!b.landed) {
        // Pay class rewards once per stroke, regardless of the crowd size.
        b.landed = true
        Object.assign(arms.state, { heat: s.heat, locked: s.locked })
        arms.landed(b, 1)
        s.heat = arms.state.heat; s.locked = arms.state.locked
        s.keen = Math.min(3, s.keen + 1)
        jar(.032)
      }
      tell('cutHit', { x: f.x, y: kinds[f.kind].tall * f.size, z: f.z, yaw: s.dash })
      if (f.out) relicEffects.swords(f)
      // An exploding wick can kill a tired dasher on contact. Starting the
      // death clip ends this stroke and clears its set of struck bodies.
      if (!s.dashCut) break
    }
  }
  function rush(own, push, all) {
    // A suit dashed over and over runs out of push.
    const v = charge.speed * (1 - .17 * s.stale) * doc.gait.run / 5.4 * Math.min(1, s.time / .05) * (1 - Math.max(0, s.time - .2) * 5); s.x -= Math.sin(s.dash) * v * own; s.z -= Math.cos(s.dash) * v * own; s.vx = -Math.sin(s.dash) * doc.gait.run * push; s.vz = -Math.cos(s.dash) * doc.gait.run * push
    if (has('cinderstep') && (s.trail -= v * own) <= 0) { s.trail = 1.1; s.fires.push({ x: s.x, z: s.z, r: 1.0, age: 0 }); tell('blast', { x: s.x, z: s.z, radius: .8 }) }
    for (const f of all) if (!f.out && !f.gripped && !s.rammed.has(f) && far(f) < girth + kinds[f.kind].body + .45) {
      if (s.rushTarget && closeIn(f)) return
      s.rammed.add(f); relicEffects.ram(f); const dx = f.x - s.x - Math.sin(s.dash) * 1.4, dz = f.z - s.z - Math.cos(s.dash) * 1.4; tell('rammed', { x: f.x, z: f.z }); jar(.05)
      if (heavy(f)) { shove(f, dx, dz, s.stale ? 5 : 9); if (f.kind !== 'prior' && !s.stale) { if (f.move && !(f.move.run && f.t > f.move.wind)) { f.move = null } f.daze = Math.max(f.daze, .55); f.wait = Math.max(f.wait, .5) } hurt(f, 2, 'charge', { poise: (f.kind === 'prior' ? 14 : 36) / (1 + s.stale), dx, dz }) }
      // A tired dash still shoves, but nobody loses their swing to it.
      else { shove(f, dx, dz, s.stale ? 13 : 25); if (!s.stale) { f.flung = .55; f.move = null } f.struck = null; if (f.kind === 'wick') f.fuse = .4; else hurt(f, 2, 'charge', { dx, dz }) }
    }
  }
  // A thrown body hurts whatever it meets, and stone hurts it most.
  function crash(f) {
    const v = Math.hypot(f.vx, f.vz); if (v < 4) return; const k = kinds[f.kind], stone = against(solid, f.x, f.z, f.vx, f.vz, k.body, k.girth), wall = Math.abs(f.x) > half - .03 && f.x * f.vx > 0 && Math.abs(f.vx) > 3 || f.z < near + .03 && f.vz < -3 || f.z > end - .03 && f.vz > 3
    if (stone || wall) { smite(f.x, f.z, k.body + .3, 3, 'player'); tell('wallhit', { x: f.x, z: f.z, thrown: true }); f.flung = 0; f.vx *= -.15; f.vz *= -.15; jar(.03); if (f.fuse) return pop(f); hurt(f, has('ram') ? 99 : 4, 'stone', { poise: 40, dx: -f.vx, dz: -f.vz }); if (!f.out) stagger(f, 2.6, 'wall'); return }
    for (const o of s.foes) if (o !== f && !o.out && !o.gripped && o !== f.struck && Math.hypot(o.x - f.x, o.z - f.z) < k.body + kinds[o.kind].body + .12) {
      f.struck = o; relicEffects.fling(o, f); const { vx, vz } = f; shove(o, vx, vz, v * .7); if (!heavy(o)) { o.flung = .3; o.struck = f; o.move = null } f.vx *= .45; f.vz *= .45; if (f.fuse) return pop(f); const n = has('ram') && !heavy(f) ? 99 : 2; hurt(o, 2, 'thrown', { poise: o.kind === 'prior' ? 60 : 24, dx: vx, dz: vz }); hurt(f, n, has('ram') ? 'stone' : 'thrown', { poise: 24, dx: vx, dz: vz }); return }
  }
  // A heavy strike needs lighter blows before it; a parry or an execution helps. One
  // straight after another lands soft. Doing what the class is good at always counts:
  // a red fist, a loaded thrust, a shell set off.
  function temper(b, set) {
    if (!b.heavy) return; const skill = b.red || b.lance || set > 0, k = skill ? 3 : s.keen
    b.poise *= [.32, .6, .95, 1.1][k] * (skill ? 1.25 : 1); b.damage *= [.62, .85, 1, 1.05][k]; b.keen = k; s.keen = skill ? 1 : 0
  }
  function bite(seen, was, land, beats, edge, all) {
    const clip = s.clip, me = { x: s.x, z: s.z, yaw: s.yaw, room: girth }; let hits = 0, fell = 0, big = false; Object.assign(arms.state, { heat: s.heat, locked: s.locked })
    const cut = (f, n, more) => { const side = clip === 'return' ? -1 : 1, up = f.out; shove(f, f.x - s.x, f.z - s.z, more.push); if (hurt(f, n, 'cut', { clip, side, dx: f.x - s.x, dz: f.z - s.z, poise: more.poise })) { hits++; if (heavy(f)) big = true; if (f.out && !up) { fell++; relicEffects.swords(f) } } s.cut?.add(f) }
    if (clip === 'whirl') {
      // The blade goes once round, right to left, and reaches each foe in turn.
      const [from, to] = beats.whirl, at = t => -1.1 + (Math.PI * 2 + .3) * Math.min(1, Math.max(0, (t - from) / (to - from))), a = at(was), b = at(s.time), base = s.yaw
      if (was < from && s.time >= from) s.force = arms.blow(clip, scale); const f0 = s.force
      if (f0 && was < to && s.time >= to) smite(s.x, s.z, (girth + f0.reach) * .8, 1, 'player')
      if (b > a && f0) for (const f of all) if (!f.out && !s.cut?.has(f) && far(f) < girth + f0.reach + (has('fullcircle') ? 1 : .25) + kinds[f.kind].body) { let w = wrap(toward(f) - base); while (w < a) w += Math.PI * 2; if (w <= b && exposed(f)) cut(f, has('fullcircle') && !heavy(f) ? 99 : arms.share(f0, 0, f), { push: f0.shove, poise: f0.poise }) }
      s.swept = (was < from ? 0 : s.swept ?? 0) + fell; if (s.swept > 2) { impact('sweep', 'big', [s.x, 1.1, s.z], way(-1, 0, 0)); s.swept = -9 }
      if (was < to && s.time >= to && f0) arms.landed(f0, s.cut?.size ?? 0)
    } else if (was < land && s.time >= land) {
      const cleave = clip === 'cleave', b = arms.blow(clip, scale), first = f => f.x === undefined ? 0 : far(f); let n = 0
      const wide = Math.min(4, girth + b.reach); smite(s.x - Math.sin(s.yaw) * wide * .6, s.z - Math.cos(s.yaw) * wide * .6, wide * .45, cleave ? 3 : 1, 'player')
      const set = arms.strikeShells(b, me), met = []; temper(b, set)
       if (set) tell('setoff', { n: set })
      for (const f of [...all].sort((p, q) => first(p) - first(q))) if (!f.out && touches(b, me, { x: f.x, z: f.z, body: kinds[f.kind].body }) && exposed(f)) { met.push(f); cut(f, arms.share(b, n++, f), { push: b.shove, poise: b.poise }) }
      const won = arms.earned(b, met, set); if (won) { mend(won); s.furnace = Math.min(1, s.furnace + .012 * won) }
      arms.landed(b, hits); if (b.lance) loose(arms.volley(), me, all)
      if (b.heat > .5) { s.blasts.push({ x: s.x - Math.sin(s.yaw), z: s.z - Math.cos(s.yaw), age: 0, radius: b.shape === 'ring' ? b.reach : 2 }); jar(.05); if (b.red) impact('slam', b.heat > .85 && hits > 2 ? 'big' : 'medium', [s.x - Math.sin(s.yaw) * 1.6, 1.2, s.z - Math.cos(s.yaw) * 1.6], way(0, 0, 1)) }
      if (cleave) { const reach = girth + b.reach; tell('slam', { x: s.x - Math.sin(s.yaw) * reach * .7, z: s.z - Math.cos(s.yaw) * reach * .7, radius: 1.6 }); if (fell) impact('cut', big || fell > 1 ? 'big' : 'medium', [s.x - Math.sin(s.yaw) * 1.8, 1.2, s.z - Math.cos(s.yaw) * 1.8], way(0, -1, .3))
        // Three blades from a heavy strike that was earned, one from any other.
        if (has('wake')) for (const i of b.keen > 2 ? [-1, 0, 1] : [0]) { const a = s.yaw + i * .16; s.bolts.push({ x: s.x - Math.sin(a) * 1.6, y: 1, z: s.z - Math.cos(a) * 1.6, vx: -Math.sin(a) * 15, vz: -Math.cos(a) * 15, mine: true, wake: true, hit: edge * 1.1, met: new Set(), life: .75 }) } }
    }
    if (hits && clip !== 'cleave') s.keen = Math.min(3, s.keen + (clip === 'whirl' ? 2 : 1)); s.heat = arms.state.heat; s.locked = arms.state.locked; if (hits) { jar(Math.min(.09, .035 + .012 * hits + (big ? .02 : 0))); const out = girth + (s.force?.reach ?? 1.6) * .7; tell('landed', { hits, heavy: clip === 'cleave' || big, ...(clip === 'cleave' && { x: s.x - Math.sin(s.yaw) * out, z: s.z - Math.cos(s.yaw) * out }) }) }
  }
  // ---- Executions: one blow to break it, one to end it.
  function execute(f) {
    // Great ones take a heavy finish. A light one behind or beside the suit loses
    // its head to the turn that finds it; one in front is opened up or put down,
    // and never the same way twice running.
    const side = Math.abs(wrap(toward(f) - s.yaw)) > 1.1, list = f.kind === 'prior' ? ['rend', 'crush'] : f.kind === 'bearer' ? ['rend'] : f.kind === 'warder' ? ['crush', 'rend'] : side || f.kind === 'cantor' ? ['reap', 'skewer'] : ['skewer', 'reap', 'crush'], fresh = list.filter(c => c !== s.finisher), clip = side && list[0] === 'reap' && s.finisher !== 'reap' ? 'reap' : fresh[Math.floor(rnd() * fresh.length)] ?? list[0]
    s.finisher = clip; start(clip); s.tap = s.big = 0; s.victim = f; s.takes = heavy(f) ? 1.25 : clip === 'crush' ? .92 : .78; f.gripped = true; f.held = 0; f.move = null; f.reel = Math.max(f.reel, 2); f.flung = 0; f.vx = f.vz = 0; f.act = 'gripped'; react.grab(f); s.yaw = toward(f); s.combo = 0; s.keen = Math.min(3, s.keen + 1); s.executions++; s.killed = s.clock; s.prey = null; tell('execute', { clip, x: f.x, z: f.z, kind: f.kind })
    for (const o of live()) if (o !== f && far(o) < 3.4) { if (o.move && !heavy(o)) { o.move = null; o.wait = .5 } if (!heavy(o)) shove(o, o.x - s.x, o.z - s.z, 5) }
  }
  function finish(own, was, [first, last]) {
    const f = s.victim; if (!f || f.out) return; // How far through its end it is: a quarter at the first blow, all of it at the last. The first drives it back half a step.
    f.held = s.time < first ? .25 * s.time / first : Math.min(1, .25 + .75 * (s.time - first) / Math.max(.05, last - first)); const want = girth + kinds[f.kind].body + .22 + .32 * Math.max(0, 1 - Math.abs(f.held - .42) / .3) * +(f.held > .25), d = far(f), dx = (f.x - s.x) / (d || 1), dz = (f.z - s.z) / (d || 1), gap = d - want, v = Math.min(Math.abs(gap), 16 * own) * Math.sign(gap); s.x += dx * v; s.z += dz * v; s.yaw = Math.atan2(-dx, -dz)
    if (was < first && s.time >= first) { jar(.05); tell('struck', { x: f.x, z: f.z, kind: f.kind, by: 'execute', n: 1 }); f.blow[0] += dx * 4; f.blow[2] += dz * 4; f.hit = { push: [dx * 1.8, 0, dz * 1.8], high: .56, side: 0 } }
    if (was >= last || s.time < last) return
    const { x, z } = f, big = heavy(f), great = big || f.mark || live().length === 1; f.gripped = false; s.victim = null; jar(.09); if (!arms.identity.strike.ring) s.heat = 0; s.locked = false; if (has('stokehold')) s.furnace = Math.min(1, s.furnace + .34)
    if (f.kind === 'prior') lay(f); else if (resists(f)) { f.hp = Math.max(1, f.hp - f.max * .24); f.reel = 0; f.poise = 0; f.wait = .8; shove(f, dx, dz, 9); mend(.1 * full); tell('struck', { x, z, kind: f.kind, by: 'execute', n: 24 }) } else { f.reel = 0; hurt(f, 999, 'execute', { clip: s.clip, side: 1, dx, dz }); mend((big ? .14 : .06) * full) }
    moon.execute()
    relicEffects.swords(f, true)
    impact(f.kind === 'prior' ? 'boss' : 'execute', f.kind === 'prior' && f.out ? 'final' : great ? 'big' : 'medium', [x, 1.3 * kinds[f.kind].tall, z], way(...drives[s.clip]))
    for (const o of live()) if (o !== f && far(o) < 3.2) shove(o, o.x - s.x, o.z - s.z, 7)
    react.startle(s.foes, x, z, { but: f })
    if (has('pyre')) { blast(x, z, 3.2); ring(x, z, 3.2, 6, 'pyre', 9, f); if (f.kind === 'prior' && !f.out) hurt(f, 60, 'pyre') } if (has('trance')) { s.calm = 1.1; s.calmAt = s.clock }
  }
  // The Prior takes three of these to put down, one for each phase.
  function lay(f) {
    const floor = f.max * (3 - f.phase) / 3, done = f.hp - f.max * .085 <= floor + .5; mend(12); f.reel = 0; f.poise = 0; tell('struck', { x: f.x, z: f.z, kind: f.kind, by: 'execute', n: 24 })
    if (!done) { f.hp -= f.max * .085; f.daze = .5; f.wait = .8; return }
    if (f.phase === 3) { f.hp = 0; die(f, 'execute', { clip: s.clip, side: 1 }); tell('blast', { x: f.x, z: f.z, radius: 5 }); s.blasts.push({ x: f.x, z: f.z, age: 0, radius: 5 }); return }
    f.hp = floor; f.phase++; f.calls = 1; f.daze = .7; f.wait = 0; shove(f, f.x - s.x, f.z - s.z, 60)
  }
  // The gun in the left hand. arsenal.js says what each pull does; this puts it in the world.
  function hands(own, input, all) {
    // The rest of the rules may cool or free the gun, so s.heat is what counts.
    Object.assign(arms.state, { heat: s.heat, locked: s.locked }); const firing = is('fire'), up = firing && s.time >= .28 - 1e-6
    if (firing && !up) s.time = Math.min(.28, s.time + own * 1.8)
    const shots = arms.step(own, { fire: input.fire, up, hold: input.hold }, doc), me = { x: s.x, z: s.z, yaw: s.yaw, room: girth }
    if (up) s.time = arms.clip()
    if (arms.state.locked && has('blowback')) { arms.state.locked = false; arms.state.heat = .3; blast(s.x, s.z, 3.8); ring(s.x, s.z, 3.8, 6, 'burst', 13) }
    for (const shot of shots) { s.shots++; loose(shot, me, all) }
    for (const b of arms.fly(own, all.filter(f => !f.out).map(f => (f.body = kinds[f.kind].body, f.tall = kinds[f.kind].tall, f)), { hall: map.hall, stones: solid.stones, walls: solid.walls })) {
      blast(b.x, b.z, b.radius); smite(b.x, b.z, b.radius * .6, 3, 'player')
      let first
      for (const f of live()) {
        const n = splashOn(b, f); if (!n) continue
        shove(f, f.x - b.x || .01, f.z - b.z, b.struck ? 11 : 6)
        if (hurt(f, n, 'shot', { dx: f.x - b.x, dz: f.z - b.z, poise: n * 2.4, pierce: f === b.on }) && (!first || f === b.on)) first = f
      }
      if (first) relicEffects.shot(first, b.damage)
    }
    for (const e of arms.state.events.splice(0)) { if (e.type === 'thump') { if (!e.foe.out) hurt(e.foe, e.damage, 'shot', { poise: 8 }) } else if (e.type === 'locked' && !arms.state.locked) continue; else if (e.type === 'shot') tell('shot', { x: s.x, z: s.z, ...e }); else tell(e.type, { x: s.x, z: s.z, ...e }) }
    s.heat = arms.state.heat; s.locked = arms.state.locked
  }
  function loose(shot, me, all) {
    const yaw = s.line ?? s.yaw, dx = -Math.sin(yaw), dz = -Math.cos(yaw), gx = s.x + Math.cos(yaw) * hand, gz = s.z - Math.sin(yaw) * hand, off = s.point ? Math.hypot(s.point.x - gx, s.point.z - gz) : 9
    if (shot.shell) return arms.launch(shot, { x: gx + dx * 1.1, y: 1.3 * scale, z: gz + dz * 1.1 }, yaw, s.sight ? far(s.sight) - 1.1 : s.point ? off - 1.6 : 9)
    if (has('piercing')) shot.pierce = Math.max(shot.pierce, 5)
    // Walls stop a round, and a pillar or a chain takes it if nobody stood in front.
    const met = trace(shot, me, all.filter(f => !f.out && shotLane(f)).map(f => (f.body = kinds[f.kind].body, f)), { yaw, aim: s.aiming > .5 ? s.point ? toward(s.point) : s.aim : undefined }); let fell = 0
    const mark = arena.along(gx, gz, dx, dz, met[0]?.along ?? (s.point ? Math.min(shot.reach, off + 1.2) : shot.reach)); if (mark) { smite(mark.x, mark.z, .1, Math.min(3, Math.max(1, shot.damage)), 'player'); if (!met[0] && !s.point) shot.told.to = { x: mark.x, y: 1.4, z: mark.z } }
    if (!met[0] && s.point) { const a = yaw + (shot.stray ?? 0); shot.told.to = { x: gx - Math.sin(a) * off, y: s.point.y, z: gz - Math.cos(a) * off } }
    if (met[0]) { const f = met[0].foe; shot.told.met = true; shot.told.to = s.point?.foe === f ? { x: s.point.x, y: s.point.y, z: s.point.z } : { x: f.x, y: (met[0].head ? 1.55 : 1.05) * kinds[f.kind].tall, z: f.z } } if (shot.mend && met.length) mend(shot.mend * Math.min(4, met.length))
    let first
    for (const { foe, damage, head } of met) {
      shove(foe, dx, dz, 1.2 * shot.push); if (shot.pin) pin(foe, shot.pin, kinds[foe.kind].mass)
      if (hurt(foe, damage, 'shot', { dx, dz, head, poise: shot.poise * (head ? 2 : 1), pierce: has('piercing') || shot.lance > .9 })) first ??= foe
      if (head) tell('headshot', { x: foe.x, z: foe.z }); if (foe.out) fell++
    }
    if (first) relicEffects.shot(first, shot.damage)
    // A big shot that drops two or more gives the dash straight back.
    if (shot.lance && fell > 1) { s.dashes = Math.max(1, s.dashes); s.ready = 0 }
  }
  // Bolts stop at tombs, so stone is cover. One met with a parry goes home.
  function fly(dt) {
    s.bolts = s.bolts.filter(b => {
      const ox = b.x, oz = b.z; b.x += b.vx * dt; b.z += b.vz * dt; b.y += (1.25 - b.y) * Math.min(1, dt * 2.5); b.life = (b.life ?? 3) - dt
      const gone = () => { tell('boltHit', { x: b.x, z: b.z }); return false }
      if (b.life <= 0 || Math.abs(b.x) > half + .6 || b.z < near - .6 || b.z > end + .6) return gone(); if (!b.wake && !clear(solid, ox, oz, b.x, b.z, .85)) { smite(b.x, b.z, .5, b.mine ? 3 : 1, b.mine ? 'player' : 'foe'); return gone() }
      if (b.mine) {
        for (const f of s.foes) if (!f.out && !b.met?.has(f) && Math.hypot(f.x - b.x, f.z - b.z) < kinds[f.kind].body + .45) {
          if (b.wake) { b.met.add(f); shove(f, b.vx, b.vz, 5); hurt(f, b.hit, 'wake', { dx: b.vx, dz: b.vz, poise: heavy(f) ? 5 : 14 }); continue }
          shove(f, b.vx, b.vz, 7); hurt(f, 10 * s.laws.returned, 'returned', { dx: b.vx, dz: b.vz, poise: 40 }); if (has('backdraft')) { blast(b.x, b.z, 3); ring(b.x, b.z, 3, 6, 'backdraft', 10) } return gone() }
        return true
      }
      const d = Math.hypot(b.x - s.x, b.z - s.z); if (d > girth + (parrying() ? .9 : .18) || b.passed) return true
      if (dodging()) { b.passed = true; evade(b); return true }
      if (parrying()) { parried(b.x, b.z); tell('returned', { x: b.x, z: b.z }); const to = has('backdraft') || !b.from || b.from.out ? live().sort((a, c) => far(a) - far(c))[0] : b.from, a = to ? Math.atan2(to.x - s.x, to.z - s.z) : Math.atan2(-b.vx, -b.vz); Object.assign(b, { vx: Math.sin(a) * 19, vz: Math.cos(a) * 19, mine: true, life: 2 }); return true }
      if (untouchable()) return true; wound(b.hit, b.x, b.z, 3, b.from?.kind === 'prior' ? 'volley' : 'bolt'); return gone()
    })
  }
  // Bodies are solid. The lighter one gives way, a wall or tomb behind it does not.
  // Pressed twice, because a pack in a corner needs the second push.
  function settle(dt, own, moving) {
    Object.assign(suit, { x: s.x, z: s.z, room: girth })
    s.foes.forEach((f, i) => {
      const k = kinds[f.kind], size = s.field ? f.size ?? 1 : 1
      Object.assign(bodies[i + 1], { x: f.x, z: f.z, room: k.body * size,
        girth: size > 1 ? Math.max(k.girth, 1.1 + k.body * size) : k.girth, mass: f.gripped ? 60 : k.mass * size,
        slip: 0, solid: f.out ? -1 : f.rise < .75 ? 1 : 0 })
    })
    const shift = moving || is('charge') || is(...kills); solids(bodies, shift, s.yaw + 1); for (const b of bodies) b.slip = 0; solids(bodies, shift, s.yaw + 1); s.x = suit.x; s.z = suit.z
    const ease = 1 - Math.exp(-dt * 14); s.foes.forEach((f, i) => { if (f.out) return; f.x = bodies[i + 1].x; f.z = bodies[i + 1].z; if (dt < 1e-6) return
      const vx = (f.x - f.ox - f.kx) / dt, vz = (f.z - f.oz - f.kz) / dt, sn = Math.sin(f.yaw), cs = Math.cos(f.yaw), cap = v => Math.max(-12, Math.min(12, v)); f.fwd += (cap(vx * sn + vz * cs) - f.fwd) * ease; f.side += (cap(vx * cs - vz * sn) - f.side) * ease })
  }
  reset(); return { state: s, step, reset, retry, impact, collect: run.collect, signal: run.signal, cycle: run.cycle, pin: run.pin, left: () => run.left(), redraw: run.redraw, choose: i => run.choose(i), begin: (n, again) => { for (const f of s.foes) Object.assign(f, { out: true, idle: 9 }); s.offer = s.over = null; run.begin(n, again) } }
}
