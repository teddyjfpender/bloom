// What the dead and the pack do, and who tells them to do it. Pure rules.
//
// Every blow has a wind-up you can see. A cue starts exactly `warn` seconds
// before it lands, whatever threw it, so one rhythm answers all of them: gold
// can be parried, red has to be dodged. A thrown bolt is its own cue. Nobody attacks because they happen to
// stand near. They ask, and the director hands out turns.
import { against, clear } from './arena.js'
import { crawls } from './react.js'
import { counselFor } from './nights.js'
export const kinds = {
  // tall matches the statures in horde.js; hp is counted in the Warden's cuts of 3.
  pilgrim: { hp: 8, walk: 1.7, run: 4.7, body: .38, girth: 1.5, mass: 1, tall: 1.16, poise: 26, worth: 10, stoke: .045, cost: 1 },
  wick: { hp: 2, walk: 2, run: 5.7, body: .32, girth: 1.4, mass: .7, tall: .96, poise: 99, worth: 15, stoke: .03, cost: 1 },
  warder: { hp: 15, walk: 1.5, run: 3.5, body: .46, girth: 1.55, mass: 2.4, tall: 1.24, poise: 62, worth: 30, stoke: .11, cost: 1 },
  cantor: { hp: 8, walk: 1.7, run: 4.4, body: .38, girth: 1.5, mass: 1, tall: 1.30, poise: 22, worth: 25, stoke: .07, cost: 1 },
  bearer: { hp: 36, walk: 1.8, run: 2.9, body: .66, girth: 1.75, mass: 9, tall: 1.62, poise: 105, worth: 60, stoke: .2, cost: 2 },
  vastling: { hp: 9, walk: 2.4, run: 7.2, body: .42, girth: 1.5, mass: 1.1, tall: 1.22, poise: 30, worth: 25, stoke: .06, cost: 1 },
  prior: { hp: 4900, walk: 1.9, run: 3.4, body: .85, girth: 1.8, mass: 30, tall: 2.30, poise: 420, worth: 500, stoke: 1, cost: 2 }
}
export const heavy = f => kinds[f.kind].mass > 2
// wind: seconds of warning. reach: past touching. lunge: ground taken while
// striking. air: a leap's flight. after: how long it stands there open.
export const attacks = {
  rake: { act: 'claw', wind: .64, after: .62, reach: .85, lunge: 1.1, hit: 8 },
  leap: { act: 'pounce', wind: .62, air: .30, after: .80, reach: .7, hit: 11 },
  bash: { act: 'bash', wind: .72, after: .85, reach: .9, lunge: 1.4, hit: 14, push: 9 },
  bolt: { act: 'throw', wind: .85, after: .7, hit: 6, shots: 1, far: true },
  swat: { act: 'sweep', wind: .86, after: .95, reach: 1.1, lunge: 1.0, hit: 15, push: 10, arc: 1.4 },
  slam: { act: 'slam', wind: 1.05, after: 1.15, ring: 3.2, hit: 21, red: true },
  rush: { act: 'rush', wind: .95, run: 1.3, speed: 11, after: .9, hit: 20, push: 14, red: true },
  burn: { act: 'claw', wind: .55, after: .1, ring: 2.5, hit: 12, red: true },
  bite: { act: 'claw', wind: .50, after: .50, reach: .8, lunge: 1.5, hit: 9 },
  spring: { act: 'pounce', wind: .52, air: .30, after: .70, reach: .7, hit: 13 },
  sweep: { act: 'sweep', wind: .84, after: .80, reach: 1.5, lunge: 2.2, hit: 16, push: 11, arc: 1.6 },
  quake: { act: 'slam', wind: 1.05, after: 1.25, ring: 3.6, wave: 11, hit: 21, red: true },
  volley: { act: 'throw', wind: .80, after: .75, hit: 8, shots: 5, far: true },
  call: { act: 'roar', wind: 1.0, after: .7, call: true },
  // The Prior's great calls: how he comes, how he breaks open and how he ends.
  advent: { act: 'roar', wind: 2.8, after: .9, call: true, show: 1 },
  sunder: { act: 'roar', wind: 1.6, after: .9, call: true, show: 2 },
  wrath: { act: 'roar', wind: 1.9, after: 1.0, call: true, show: 3 }
}
export const warn = .42
const rest = .5 // seconds a shockwave waits before it runs
// The Prior answers for itself: see its brain, and the second ring after its shockwave.
const answers = {
  gun: 'The Prior has learnt your gun. It will close on you and call faster dead.', blade: 'The Prior has learnt your blade. Stand close and the ground will answer.',
  still: 'You are standing still. The Prior will rain fire on you.', dash: 'You dash too early. Its shockwaves now come in pairs.'
}
// How hard the director leans, stage by stage: who may swing at once, and the
// pause between one blow starting and the next.
const turns = [2, 2, 3, 3, 3, 4, 3], beats = [.95, .75, .55, .5, .5, .4, .6], volleys = [3.4, 3.0, 2.8, 2.6, 2.6, 2.4, 2.8]
// The second time, much later, and only if the habit came back.
const reminders = {
  gun: 'Your gun again. Cut your way in; they will not expect it.', blade: 'Your blade again. Shoot the ones who hang back.',
  still: 'Still again. Move, and the runners miss.', dash: 'Early again. Count one more beat before you dash.'
}
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.max(a, Math.min(b, v))
// world: { s, rnd, tell, map, squad (where to stand), react and bled(foe) (how a blow is taken), solid (what stands in the hall now), smite(x, z, radius, power, by), room(), blow(foe, attack), burst(foe), call(foe), loose(bolt) }
export function createDirector({ s, rnd, tell, map, squad, react, bled, solid, smite, room, blow, burst, call, loose, around }) {
  const [half, near, end] = map.hall
  let asks = [], beat = 0, volley = 0, look = 0, think = 0
  const from = f => Math.atan2(f.x - s.x, f.z - s.z), toward = f => Math.atan2(s.x - f.x, s.z - f.z), far = f => Math.hypot(f.x - s.x, f.z - s.z), stage = () => Math.min(6, (s.grade ?? s.stage) - 1)
  const behind = f => Math.cos(from(f) - s.aim) > .25
  const face = (f, yaw, rate, dt) => { f.yaw = wrap(f.yaw + wrap(yaw - f.yaw) * (1 - Math.exp(-dt * rate))) }
  const ask = (f, name, score = 0) => { if (f.wait <= 0 && f.rise < .05) asks.push([score + f.eager, f, name]) }
  function begin(f, name) {
    const a = attacks[name], fakes = (f.kind === 'vastling' ? .22 : 0) + (s.lesson?.kind === 'dash' && !a.red && !a.far && f.kind !== 'prior' ? .30 : 0)
    // A feint is only worth making once the player has something to fear.
    f.move = a; f.name = name; f.t = 0; f.landed = false; f.told = false; f.chase = false; f.eager = 0; f.feint = !f.faked && s.stage >= (s.laws?.feintFrom ?? 2) && rnd() < fakes; f.faked = f.feint; f.pace = f.kind === 'prior' && s.stage === 7 ? [1, .92, .84][f.phase - 1] : 1; f.pace *= s.laws?.warn ?? 1; if (name === 'advent' && s.tale?.again) f.pace *= .45
    if (f.kind !== 'pilgrim') tell('windup', { x: f.x, z: f.z, kind: f.kind, act: a.act, ...(a.show && { show: a.show, wind: a.wind * f.pace }) })
  }
  function stop(f, wait) { f.move = null; f.act = 'roam'; f.u = 0; f.wait = wait; f.faked = f.faked && wait < .4 }
  // One attack from the first twitch to standing up again.
  function strike(f, dt) {
    const a = f.move, wind = a.wind * f.pace, lands = wind + (a.air ?? 0); f.t += dt; f.act = a.act
    const d = far(f), k = kinds[f.kind], gap = d - room() - k.body, grip = 1 - Math.exp(-dt * 12)
    if (!f.landed) {
      if (f.t < wind * .82) face(f, toward(f), a.run ? 5 : 11, dt)
      if (f.feint && f.t > wind * .55) { f.wait = 0; return stop(f, .12 + rnd() * .2) }
      f.u = a.air || a.run ? .9 * Math.min(1, f.t / wind) + (f.t > wind && a.air ? .1 * (f.t - wind) / a.air : 0) : Math.min(1, f.t / wind)
      let v = 0
      // Someone who waited out a dash comes after the one who made it.
      if (f.chase) v = Math.min(7.5, Math.max(0, gap - .12) / Math.max(dt, lands - f.t)); else if (a.lunge && f.t > wind * .60) v = Math.min(a.lunge / (wind * .40), Math.max(0, gap - .12) / Math.max(dt, lands - f.t))
      // A leap is aimed as it leaves the ground, so moving off its line beats it.
      if (a.air && f.t >= wind) { f.hop ??= Math.min(5.5, Math.max(.4, gap + .15)) / a.air; v = f.hop }
      if (a.run && f.t >= wind) return run(f, a, dt)
      f.mx += (Math.sin(f.yaw) * v - f.mx) * (v ? Math.max(grip, .5) : grip); f.mz += (Math.cos(f.yaw) * v - f.mz) * (v ? Math.max(grip, .5) : grip)
      const left = (lands - f.t) / f.pace; if (left < warn && !a.call && !a.far) { s.cues.push({ i: f.i, k: 1 - Math.max(0, left) / warn, red: !!a.red }) }
      if (a.ring) s.rings.push({ x: f.x, z: f.z, r: a.ring, k: Math.min(1, f.t / lands), wave: 0, red: true })
      f.glow = a.red ? -Math.min(1, f.t / wind) : 0; f.heat = .35 + .65 * f.u
      if (f.t >= lands) { f.landed = true; f.hop = undefined; f.t = 0; f.u = 1; f.glow = 0; land(f, a, d) }
    } else {
      f.mx -= f.mx * grip; f.mz -= f.mz * grip; f.u = 1 + Math.min(1, f.t / (a.after * f.pace)); f.heat = .5
      if (f.u >= 2 && f.kind === 'prior' && s.laws?.chain && !f.chained && !f.move.call) { f.chained = true; return begin(f, f.name === 'sweep' ? 'quake' : 'sweep') }
      if (f.u >= 2) f.chained = false
      if (f.u >= 2) stop(f, f.kind === 'prior' ? .35 + rnd() * .5 : .5 + rnd() * .9)
    }
  }
  function land(f, a, d) {
    if (a.call) return call(f)
    if (a.shots) return throwAt(f, a)
    if (a.ring) { if (f.kind === 'wick') { if (d < a.ring) blow(f, a); return burst(f) } s.blasts.push({ x: f.x, z: f.z, age: .25, radius: a.ring }); tell('slam', { x: f.x, z: f.z, radius: a.ring }); smite(f.x, f.z, a.ring * .8, kinds[f.kind].mass > 2 ? 6 : 3, 'foe'); // A brute's shockwave is small and slow. It teaches the one the Prior makes.
      if (a.wave) { shock(f, a.wave); if (f.phase > 2 || s.lesson?.kind === 'dash') shock(f, a.wave, { hold: rest + 1 }) } else if (f.kind === 'bearer' && s.stage > 3) shock(f, 6.5, { speed: 6, harm: 7 })
      // Whoever got clear has the dash back in time for the ring.
      if (d < a.ring) blow(f, a); else if (s.clock - s.dashed < 1) s.ready = Math.min(s.ready, .12); return }
    if (d < room() + kinds[f.kind].body + a.reach && Math.abs(wrap(f.yaw - toward(f))) < (a.arc ?? 1)) blow(f, a)
  }
  // It gathers at his feet for a moment first, so that dodging the slam never leads into it.
  // Close enough to touch him is inside it, and safe.
  const shock = (f, r, more = {}) => s.rings.push({ x: f.x, z: f.z, r, k: (kinds[f.kind].body + room() + .9) / r, wave: 1, red: true, from: f, hold: rest, speed: 9, harm: 12, ...more })
  // Head down and no turning back. Stone stops it dead, and that is your chance.
  function run(f, a, dt) {
    const t = f.t - a.wind, vx = Math.sin(f.yaw) * a.speed, vz = Math.cos(f.yaw) * a.speed; f.mx = vx; f.mz = vz; f.u = Math.min(1.25, .9 + t * 1.6); f.glow = -1
    const ahead = Math.abs(f.x + vx * dt) > half - .05 && Math.abs(vx) > a.speed * .5 || f.z + vz * dt < near + .05 || f.z + vz * dt > end - .05 || against(solid, f.x, f.z, vx, vz, kinds[f.kind].body, kinds[f.kind].girth, .14)
    if (ahead) { smite(f.x + Math.sin(f.yaw) * .8, f.z + Math.cos(f.yaw) * .8, kinds[f.kind].body + .3, 6, 'foe'); tell('wallhit', { x: f.x, z: f.z }); tell('staggered', { x: f.x, z: f.z, kind: f.kind }); f.move = null; f.mx = f.mz = 0; f.reel = 3.4; f.glow = 1; return }
    if (far(f) < room() + kinds[f.kind].body + .30) { blow(f, a); f.landed = true; f.t = 0; f.glow = 0; return }
    if (t > a.run) { f.landed = true; f.t = 0; f.glow = 0 }
  }
  // Shots are led, but not perfectly: change direction and they miss.
  function throwAt(f, a) {
    const n = f.kind === 'prior' ? a.shots + 2 * (f.phase - 1) : 1, speed = f.kind === 'prior' ? 9.5 : 10.5, t = far(f) / speed, x = s.x + s.vx * t * .8, z = s.z + s.vz * t * .8, yaw = Math.atan2(x - f.x, z - f.z); tell('bolt', { x: f.x, z: f.z })
    for (let i = 0; i < n; i++) { const b = yaw + (i - (n - 1) / 2) * .20; loose({ x: f.x + Math.sin(b) * .6, y: 1.5 * kinds[f.kind].tall, z: f.z + Math.cos(b) * .6, vx: Math.sin(b) * speed, vz: Math.cos(b) * speed, mine: false, hit: a.hit, from: f }) }
  }
  // Where to stand and which way to face comes from the squad (design/squad.js).
  // What to do about it, and whose turn it is, is settled here.
  const brains = {
    pilgrim(f, a, gap) { if (gap < 1.75) ask(f, 'rake', a.urge); else if (gap > 2.2 && gap < 4.6 && f.leaper && !crawls(f) && a.sight) ask(f, 'leap', a.urge * .5 + (s.lesson?.kind === 'still' ? 1 : 0)) },
    warder(f, a, gap) { if (gap < 2) ask(f, 'bash', a.urge) },
    // Too stupid to go round a pillar, so standing behind one is a trap for it.
    bearer(f, a, gap) { if (gap < 1.7) ask(f, rnd() < .5 ? 'slam' : 'swat', 1); else if (gap > 3.4 && gap < 10.8 && (a.sight || clear(map, f.x, f.z, s.x, s.z)) && Math.abs(wrap(toward(f) - f.yaw)) < .3) ask(f, 'rush', .8) },
    wick(f, a, gap) { f.heat = 1; if (gap < 1.3) begin(f, 'burn') },
    cantor(f, a) { ask(f, 'bolt') },
    vastling(f, a, gap) { if (gap < 1.7) ask(f, 'bite', a.urge); else if (gap < 5 && a.sight && Math.abs(wrap(toward(f) - f.yaw)) < 1.2) ask(f, 'spring', a.urge) },
    prior(f, a, gap) {
      if (f.wait > 0) return
      if (f.calls > 0) { f.calls--; return begin(f, s.boss === f ? ['advent', 'sunder', 'wrath'][f.phase - 1] : 'call') }
      // Never the same thing three times running, and always an answer to where you stand.
      const d = far(f), near = gap < 3.4, seen = s.lesson?.kind, list = near ? seen === 'blade' ? ['quake', 'quake', 'sweep'] : ['sweep', 'sweep', 'quake'] : seen === 'still' ? ['volley', 'volley', 'volley'] : d < 7 ? ['quake', seen === 'gun' ? 'quake' : 'volley', 'sweep'] : ['volley', 'volley', 'quake'], pick = list[Math.floor(rnd() * 3)]
      f.same = pick === f.name ? (f.same ?? 0) + 1 : 0; begin(f, f.same > 1 ? pick === 'sweep' ? 'quake' : near ? 'sweep' : 'volley' : pick)
    }
  }
  // A thief wants nothing but the way out. It runs from grave to grave, each time
  // to the one furthest from the player, and at the last one it goes under.
  function steal(f, dt) {
    if (f.goal && Math.hypot(f.goal[0] - f.x, f.goal[1] - f.z) < 1.1) { f.goal = null; if (--f.left <= 0) { f.stolen = true; f.out = true; f.idle = 0; tell('stolen', { x: f.x, z: f.z }); return } }
    if (!f.goal) { const g = (map.gates ?? []).filter(g => g.kind === 'climb' && Math.hypot(g.x - f.x, g.z - f.z) > 7).map(g => { const px = g.x - f.x, pz = g.z - f.z, d = Math.hypot(px, pz), k = Math.max(0, Math.min(1, ((s.x - f.x) * px + (s.z - f.z) * pz) / (d * d))); return [Math.hypot(f.x + px * k - s.x, f.z + pz * k - s.z) - .25 * d + rnd() * 2, g] }).sort((a, b) => b[0] - a[0])[0]?.[1]; if (!g) return; f.goal = [g.x, g.z] }
    const [x, z] = around(solid, f.x, f.z, ...f.goal, kinds[f.kind].girth + .05), d = Math.hypot(x - f.x, z - f.z) || 1; f.heat = 1; f.mx = (x - f.x) / d * 5.2; f.mz = (z - f.z) / d * 5.2; face(f, Math.atan2(f.mx, f.mz), 9, dt)
  }
  // Watch how the player wins, and send whatever beats it.
  function study(dt) {
    const h = s.habits, fade = Math.exp(-dt / 22); for (const k in h) h[k] *= fade
    h.time += dt; if (s.speed < .6 && ['idle', 'fire', 'hit'].includes(s.clip)) h.still += dt
    if ((look -= dt) > 0) return; look = 1
    const dealt = h.gun + h.blade, kind = h.still > h.time * .55 && h.time > 7 ? 'still' : s.stage < 2 ? null : h.early > 2.2 && h.early > h.late * 1.5 ? 'dash' : dealt > 26 && h.gun > dealt * .68 ? 'gun' : dealt > 26 && h.gun < dealt * .07 ? 'blade' : null
    if ((think -= 1) > 0) return
    if (kind && kind !== s.lesson?.kind) { const boss = s.stage > 6, id = boss ? 'prior ' + kind : kind, was = s.told[id], heard = s.heard?.[id] ?? 0, text = !was ? boss ? heard < 2 ? answers[kind] : null : counselFor(kind, s.counter, heard) : !boss && was.n < 2 && s.clock - was.at > 150 ? reminders[kind] : null
      // They still change how they fight. It is only said when there is something new to say.
      s.lesson = { kind, text: text ?? '' }; think = 16; if (text) { s.told[id] = { n: (was?.n ?? 0) + 1, at: s.clock }; tell('lesson', { kind, text, id }) } } else if (!kind && s.lesson) { s.lesson = null; think = 6 }
  }
  return {
    begin, stop, shock,
    // Once it knows you dash too early, an attacker in reach holds its blow and
    // lands it where the dash ends. The glint starts again, so it can be answered.
    bait(after) {
      if (s.lesson?.kind !== 'dash') return; beat = Math.min(beat, after * .5)
      for (const f of s.foes) if (!f.out && f.move && !f.landed && !f.chase && !f.move.red && !f.move.far && !f.move.air && far(f) < 6) { const lands = f.move.wind * f.pace; if (lands - f.t > .22) { f.t = Math.min(f.t, lands - after); f.chase = true; f.feint = false } }
    },
    reset() { squad.reset(); beat = 1; volley = 1.5; look = 0; think = 0; asks = [] },
    step(dt, hush) {
      study(dt); asks = []; const live = s.foes.filter(f => !f.out), most = Math.max(1, Math.min(s.turn?.cap ?? 9, turns[stage()] + (s.turn?.add ?? 0) - (s.ease > .5 && turns[stage()] > 2 ? 1 : 0)))
      // They notice falling stone and fire late, so they can still be caught.
      const advice = squad.step(dt, { player: { x: s.x, z: s.z, vx: s.vx, vz: s.vz, aim: s.aim, room: room(), health: s.health / s.full, firing: s.clip === 'fire' && s.shots > 0, aiming: s.clip === 'fire', clip: s.clip }, foes: s.foes, bolts: s.bolts, zones: [...s.rings.filter(r => !r.calm), ...s.fires, ...s.charges, ...solid.rings.filter(r => r.k > .6)] })
      s.threats = squad.state.threats; for (const { type, ...e } of squad.state.events.splice(0)) tell(type, e)
      for (const f of live) {
        f.wait -= dt; f.act = 'roam'; f.u = 0; f.glow = 0; f.heat = .3; f.eager += dt * .35
        if (f.fuse > 0 && (f.fuse -= dt) <= 0) { burst(f); continue }
        const limp = 1 - Math.exp(-dt * 9), held = react.step(f, dt); if (held === 'dead') { bled(f); continue }
        if (f.gripped) { f.act = 'gripped'; f.u = f.held ?? 0; f.mx = f.mz = 0; f.glow = Math.max(0, .5 - f.u * 3); continue }
        if (f.reel > 0) { f.reel -= dt; f.act = 'reel'; f.u = 1; f.glow = .65 + .35 * Math.sin(s.clock * 9); f.mx -= f.mx * limp; f.mz -= f.mz * limp; if (f.reel <= 0) { f.poise = 0; f.wait = .6; if (f.vow) { f.max *= .85; f.hp = Math.min(f.max, f.hp + f.max * .15) } if (f.kind === 'prior') { f.hp = Math.min(f.max, f.hp + f.max * .05); f.wait = .2 } } continue }
        if (f.daze > 0) { f.daze -= dt; f.act = 'reel'; f.u = 1; f.mx -= f.mx * limp; f.mz -= f.mz * limp; continue }
        if (f.rise > 0) { f.rise = Math.max(0, f.rise - dt / (s.boss === f ? 1.4 : .8)); f.mx = f.mz = 0; face(f, toward(f), 6, dt); continue }
        if (f.flung > 0) { f.flung -= dt; f.mx = f.mz = 0; continue }
        // On the floor or knocked off its stride. A flinch never delays a swing already begun: the cue would lie.
        if (f.down > 0 || held && !f.move) { f.mx -= f.mx * limp; f.mz -= f.mz * limp; continue }
        if (f.move) { strike(f, dt); continue }
        if (f.dig > 0) { f.dig -= dt; f.act = 'claw'; f.u = 1 - Math.abs(1 - 2 * (f.dig * 2 % 1)); f.mx -= f.mx * limp; f.mz -= f.mz * limp; continue }
        if (f.thief) { steal(f, dt); continue }
        const a = advice[f.i]; f.mx = a.vx; f.mz = a.vz; f.yaw = a.face; if (f.flee > 0) { f.flee -= dt; continue }
        if (a.wantsToAttack) brains[f.kind](f, a, far(f) - room() - kinds[f.kind].body)
      }
      // Hand out turns. Whoever has waited longest or stands at your back goes first.
      beat -= dt; volley -= dt; if (hush) { beat = Math.max(beat, .45); volley = Math.max(volley, .5); return }
      let busy = 0; for (const f of live) if (f.move && !f.landed && !f.move.far && f.kind !== 'prior') busy += kinds[f.kind].cost
      asks.sort((a, b) => b[0] - a[0])
      const swinging = ['slash', 'return', 'whirl', 'cleave'].includes(s.clip)
      if (volley <= (swinging ? .5 : 0)) { const shot = asks.find(a => attacks[a[2]].far); if (shot) { begin(shot[1], shot[2]); if (s.tale?.duet) for (const a of asks) if (a !== shot && a[1].mark && attacks[a[2]].far) begin(a[1], a[2]); volley = volleys[stage()] * (.7 + .6 * rnd()) } }
      if (beat <= 0) { const turn = asks.find(a => !attacks[a[2]].far && busy + kinds[a[1].kind].cost <= most + (behind(a[1]) && s.lesson?.kind === 'gun' ? 1 : 0)); if (turn) { begin(turn[1], turn[2]); beat = beats[stage()] * (.65 + .6 * rnd()) * (1 + .7 * s.ease) } }
    }
  }
}
