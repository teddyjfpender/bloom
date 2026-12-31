// The night itself: what each stage asks, what is said, what is hidden, and how
// it ends. Data first, then the small machines that play it. Pure rules: no
// rendering, no sound, and nothing here deals damage. Numbers without a source
// in research.md are guesses for playtests.
//
// The story in one line: something under the floor is knocking, and it knocks
// once for every lamp you have lit. Nothing on screen may ever explain that.
//
//   const night = createNight({ s, rnd, tell, send, quell, map, boons, rankOf,
//                               stagger, mend, gate, options })
//   night.begin(n)        start at stage n as a fresh night
//   night.step(dt)        once a tick, before the enemies think
//   night.hear(type, e)   every event the rules raise, as they raise it
//   night.choose(i)       take a card;  night.left()  how many are still to fall
//   night.call(kinds)     the Prior's call
//   night.mercy()         how likely a hurt light enemy is to be left open, 0 to 1
//
// s is the rules' own state. This file owns s.stage, s.goal, s.boss, s.offer,
// s.boons, s.over, s.rank, s.stageClock, s.gone, s.laws, s.turn and s.tale:
//   s.laws   the rules in force tonight (see rulesOf)
//   s.turn   { add, cap }: how many may attack at once, against the usual count
//   s.tale   what the view needs: { phase: 'fight'|'rest'|'walk'|'last'|'dawn',
//     half (1 once a stage has turned: the arena opens its gates on it), lamps (lit), snuffed (lamp numbers put out), say (null or { who, text }),
//     hint (null or words), risk (the bell is on offer), tomb (stone number),
//     cracked, layers (0 to 3 of the bell music), hush (no music at all),
//     door (0 open to 1 shut), pressure, pace, duet, answered, dawn (0 to 1), risen (lights up from the crypt), knelt,
//     look (null, or [x, z]: something worth turning the view to), deeds, watch }
// Flags put on an enemy: mark (point it out), vow (only an execution ends it),
//   stout (an execution takes a third, not all), mother, elite, rush (run at the
//   player), flee and dig (seconds of each).
import { createPilgrimage } from './pilgrimage.js'
import { createRewards, rewardReach } from './rewards.js'

const of = (kind, n = 1) => Array(n).fill(kind), p = n => of('pilgrim', n), w = n => of('wick', n), s = n => of('warder', n), c = n => of('cantor', n), b = n => of('bearer', n), v = n => of('vastling', n)
const clamp = (x, a = 0, z = 1) => Math.max(a, Math.min(z, x)), far = (a, x, z) => Math.hypot(a.x - x, a.z - z)

// ---- The seven stages
// groups come one after another. A trailing ! marks a target. turn is the group
// that arrives from behind after a breath. fill keeps lesser enemies coming until
// the targets are down. solo waits for an empty floor.
export const missions = [
  { type: 'slay', task: 'clear', place: 'The Crossing', title: 'The first lamp', line: 'Clear the dead. Light the lamp.', done: 'The lamp is lit', turn: 4,
    groups: [p(4), p(6), p(8), p(9), p(11), p(10), w(1), s(1)], solo: [6, 7] },
  { type: 'slay', task: 'targets', place: 'The Bone Garden', title: 'The singers', line: 'Silence the six singers.', done: 'The singing stops', go: 'West, to the Bone Garden.', turn: 2, overlap: 0, gap: 14.5,
    groups: [['cantor!'], ['cantor!', 'cantor!', ...p(8)], ['cantor!', ...p(11), ...w(1)], ['cantor!', 'cantor!', ...p(10), ...w(2)]], fill: { early: p(6), late: [...p(6), ...w(1)], keep: 8, after: 7 } },
  { type: 'hold', task: 'door', place: 'The Gate Yard', title: 'The great door', line: 'Hold here until the door shuts.', done: 'The door is shut', go: 'South, to the great door.', time: 78, away: .2, most: 17,
    stream: ['pilgrim', 'pilgrim', 'wick', 'pilgrim', 'cantor', 'pilgrim', 'pilgrim', 'wick'], retreat: { crowd: 4, after: 5, groups: 2, line: 'The line broke. Hold the Crossing.' } },
  { type: 'slay', task: 'targets', place: 'The Choir', title: 'The bearers', line: 'Break the burial party.', done: 'The bearers are broken', go: 'North, to the Choir.', turn: 3, overlap: 1, gap: 10.5, brutes: [1, 2],
    groups: [[...s(1), ...p(6)], ['bearer!', 'warder!', ...p(6)], [...s(1), ...c(1), ...p(6)], ['bearer!', 'warder!', ...c(1), ...p(7)], [...s(2), ...w(2), ...p(5)], ['bearer!', 'warder!', ...p(7)]], fill: { early: p(4), late: [...p(4), ...s(1)], keep: 6, after: 9 } },
  { type: 'ringers', task: 'ringers', place: 'The whole minster', title: 'The ringers', line: 'Execute the three ringers, any order.', done: 'The bells stop', go: 'The bells. Back to the Crossing.', most: 12,
    ringers: [['cantor', 180], ['warder', 180], ['bearer', 230]], calls: { cantor: 'cantor', warder: 'warder', bearer: 'wick' } },
  { type: 'slay', task: 'pack', place: 'The Fire Court', title: 'The diggers', line: 'Kill the pack mother.', done: 'The digging stops', go: 'East, to the Fire Court.', turn: 5, gap: 9, mother: 150,
    groups: [v(6), [...v(7), ...w(1)], v(8), [...v(7), ...w(2)], [...v(8), ...w(1)], ['mother', ...v(7)], [...v(6), ...w(2)], [...b(1), ...v(6)], [...v(7), ...w(1)]] },
  { type: 'boss', task: 'prior', place: 'The Choir', title: 'The Prior', line: 'Stagger the Prior. Strike when he glows.', done: 'The Prior has fallen', go: 'His door is open. Go in.' }
]
// Used when a map names no places of its own.
const plain = { hold: [0, -5, 4.4], ringers: [[0, -22], [0, -4], [0, 17]], boss: [0, -16] }

// ---- What is said
// Eight words at most. The Prior talks to you. He is wrong, but he is not mad.
export const script = {
  first: {
    start: ['prior', 'Still standing there, Warden? Everyone is dead.'], lamp1: ['prior', 'Put that out. You will wake them.'], lamp2: ['prior', 'You shut that door in their faces.'],
    lamp3: ['prior', 'Shut it again, then. You always do.'], lamp4: ['prior', 'I gave them sleep. You gave them nothing.'], lamp5: ['prior', 'Ring! Someone ring! Do not listen, Warden.'],
    lamp6: ['prior', 'Leave them below. The sky is ruined.'], phase2: ['prior', 'I spared them this. I spared them!'], phase3: ['prior', 'They will curse you for the morning.'],
    fall: ['prior', 'Then you tell them. Tell them.'], after: ['below', 'Seven. I counted seven. Is it morning?'], end: ['below', 'Sit down, Warden. We have the watch.']
  },
  // The second night: more are still on the road, and now he is afraid of you.
  second: {
    start: ['prior', 'You could have rested. Why stand again?'], lamp1: ['prior', 'I can feel that one from here.'], lamp2: ['prior', 'I still hear that door. Do you?'],
    lamp3: ['prior', 'More on the road? Let them pass.'], lamp4: ['prior', 'Stay where you are. Please, Warden.'], lamp5: ['prior', 'They rang for me once. Not now.'],
    lamp6: ['prior', 'This door will not hold you.'], phase2: ['prior', 'The dark is kinder. Why not rest?'], phase3: ['prior', 'I am tired, Warden. Are you not?'],
    fall: ['prior', 'Keep them warm. I never could.'], after: ['below', 'There are lamps on the road. Hundreds.'], end: ['beside', 'Move over, Warden. I brought a lamp.']
  }
}
export const speakers = { prior: 'The Prior', below: 'A voice below', beside: 'Someone beside you', fleet: 'The fleet' }
// One for each defeat, in order, then any of them.
export const defeats = ['Something knocked after you fell.', 'It stopped when you stood up.', 'Chalk on stone: another night.', 'A child is counting. Badly.', 'They heard you fighting. They are sure.']
export const hints = { bell: 'Ring for trouble. Better reward.', lamp: 'Light the last lamp' }
export const secretLine = 'You were never alone up there.'
// falls counts this defeat too, so the first one is 1.
export const defeatLine = falls => defeats[falls <= defeats.length ? Math.max(0, falls - 1) : luckOf(falls * 7919)() * defeats.length | 0]
export const endings = {
  1: { title: 'Morning', line: 'The Warden is relieved.', rest: 'Rest', again: 'One more night' },
  2: { title: 'Morning, again', line: 'Two lamps on the wall tonight.', rest: 'Rest', again: 'One more night' }
}
// What landed the last blow, and the answer to it. Named by the rules' attacks.
const answers = {
  rake: 'Claws. Parry the gold glint.', leap: 'A leap. Parry it, or step aside.', bash: 'A shield blow. Parry it, then hold strike.', swat: 'A brute\'s swing. Gold means parry.', slam: 'Red slam. Dash as the ring fills.',
  rush: 'Red rush. Dash sideways, not back.', bolt: 'Fire from range. Parry it back.', burn: 'A wick burst. Shoot them far away.', bite: 'A bite. Keep turning, and parry.', spring: 'A leap at your back. Keep turning.',
  sweep: 'The Prior\'s sweep. Gold means parry.', quake: 'Red slam. Dash out, then through the ring.', volley: 'The Prior\'s fire. Parry it back.', wave: 'A shock ring. Dash through it, toward him.', wick: 'You cut a wick. Shoot them instead.',
  moon: 'Blood Moon. Execute a glowing foe to defuse nearby blasts and restore a dash.',
  brand: 'A fire mark. Lead the dead inside and dash clear.', pillar: 'A falling pillar. Leave the red ground.', keystone: 'Falling stone. Leave the red ground.', censer: 'A swinging censer. Leave its red path.', channel: 'Burning floor. Wait for it to die.'
}
export const whyYouFell = last => answers[last] ?? 'Too many at once. Dash out, then strike.'

// ---- Teaching
// The same shape as the lessons in hud.js. k holds the names of the player's own
// buttons. late ones wait for their moment and need not be met to be finished.
export const lessons = [
  { id: 'move', say: k => `Move with ${k.move}. The lamp is ahead.`, met: s => s.speed > 2 },
  { id: 'look', say: k => `Look around with ${k.pad ? 'the right stick' : 'the mouse'}`, met: (s, n, turned) => turned > 40 },
  { id: 'strike', say: k => `Strike with ${k.strike}`, met: (s, n) => n.swing >= 2 },
  { id: 'cleave', say: k => `Hold ${k.strike} to cut them in half`, met: (s, n) => n.cleave >= 1 },
  { id: 'parry', say: k => `Gold: parry with ${k.parry}`, met: (s, n) => n.parried >= 1, due: s => s.cues?.some(c => !c.red) },
  { id: 'dash', say: k => `Red: dash with ${k.dash}`, met: (s, n) => n.charge >= 1, due: s => s.cues?.some(c => c.red) },
  { id: 'execute', say: k => `Glowing: get close, ${k.strike} to execute`, met: (s, n) => n.execute >= 1, due: s => !!s.prey || s.foes.some(f => !f.out && f.glow > 0) },
  { id: 'returned', late: true, say: k => `Parry the fire back with ${k.parry}`, met: (s, n) => n.returned >= 1, due: s => s.bolts?.some(b => !b.mine) },
  { id: 'shield', late: true, say: k => `Hold ${k.strike} to break shields`, met: (s, n) => n.guard >= 1, due: s => s.foes.some(f => !f.out && f.kind === 'warder' && !f.bare && far(f, s.x, s.z) < 6) },
  { id: 'heat', late: true, say: () => 'Too hot. Cut to cool it.', met: (s, n) => n.cooled >= 1, due: s => s.locked },
  { id: 'furnace', late: true, say: k => `${k.burst} to unleash the furnace`, met: (s, n) => n.burst >= 1, due: s => s.furnace >= 1 }
]

// ---- Ways to play it again
export const modifiers = [
  { id: 'coldiron', name: 'Cold Iron', line: 'No gun. Fire you parry hits twice as hard.', laws: { gun: false, returned: 2 } },
  { id: 'glass', name: 'Glass Saint', line: 'Everything hurts twice as much, on both sides.', laws: { harmIn: 2, harmOut: 2 } },
  { id: 'falling', name: 'Falling House', line: 'Every pillar is cracked from the start.', laws: { cracked: true } },
  { id: 'packnight', name: 'Pack Night', line: 'Every second pilgrim is a vastling.', laws: { pack: true } },
  { id: 'prayer', name: 'One Prayer', line: 'One upgrade all night, chosen from all fourteen.', laws: { prayer: true } }
]
export const secondWatch = { name: 'The Second Watch', line: 'More are still on the road. Stand again.', laws: { turns: 1, feintFrom: 1, guards: true, join: 6, chain: true, harmIn: 1.12 }, quick: .96 }
export const steady = { name: 'Steady', line: 'You take less damage. Less again after each defeat.' }
// options: { watch 1 or 2, mods [ids], steady, slow (longer warnings), falls, nights
//   (runs ever started, 0 for the very first), seed, class }.
export function rulesOf({ watch = 1, mods = [], steady: easy = false, slow = false, falls = 0 } = {}) {
  const laws = { turns: 0, feintFrom: 2, guards: false, join: 0, chain: false, gun: true, returned: 1, harmIn: 1, harmOut: 1, cracked: false, pack: false, prayer: false, warn: slow ? 1.35 : 1 }
  // On the second night every blow comes a little sooner and bites a little deeper.
  if (watch === 2) { Object.assign(laws, secondWatch.laws); laws.warn *= secondWatch.quick } for (const m of modifiers) if (mods.includes(m.id)) { const { harmIn = 1, harmOut = 1, ...rest } = m.laws; Object.assign(laws, rest); laws.harmIn *= harmIn; laws.harmOut *= harmOut }
  if (easy) laws.harmIn *= Math.max(.2, .8 - .02 * falls); return laws
}
// Everyone who plays on one date (such as 2026-12-29) gets one night.
export function seedFor(date) { let h = 2166136261; for (const ch of String(date)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; return h % 2147483645 + 1 }
function luckOf(seed) { let q = seed % 2147483646 + 1; for (let i = 0; i < 3; i++) q = q * 16807 % 2147483647; return () => (q = q * 16807 % 2147483647) / 2147483647 }

// ---- Goals for each class
// Try it this way. Each one met opens a trim colour and nothing else.
// on(type, event, m, s) answers true once it is done; m is that goal's own memory.
const perBlow = (m, type) => { if (type === 'swing' || type === 'charge') m.n = 0; m.n ??= 0 }
export const deeds = {
  warden: [
    { id: 'sixfold', trim: '#d8a24a', line: 'Cut six with one sweep.', on(type, e, m) { perBlow(m, type); return type === 'landed' && (m.n += e.hits) >= 6 } },
    { id: 'standfast', trim: '#8c2f2a', line: 'Hold the great door without leaving.', on: (type, e) => type === 'held' && e.unbroken },
    { id: 'coolhand', trim: '#6f8fa8', line: 'Finish without ever locking the gun.', on(type, e, m) { if (type === 'locked') m.lost = true; return type === 'nightwon' && e.whole && !m.lost } }
  ],
  sexton: [
    { id: 'skewer', trim: '#b9b3a2', line: 'Skewer four in one thrust.', on(type, e, m) { perBlow(m, type); return type === 'landed' && (m.n += e.hits) >= 4 } },
    { id: 'chain', trim: '#d0632b', line: 'Set off three shells with one thrust.', on: (type, e) => type === 'setoff' && e.n >= 3 },
    { id: 'quarry', trim: '#5f7d57', line: 'Break every pillar.', on(type, e, m, s, map) { if (type !== 'crash' || !/^pillar/.test(e.id)) return false; (m.down ??= new Set()).add(e.id); return m.down.size === map.props?.filter(o => o.kind === 'pillar').length } }
  ],
  vesper: [
    { id: 'metronome', trim: '#9a86c9', line: 'Land five shots on the beat.', on(type, e, m) { m.n ??= 0; if (type === 'shot') m.n = e.beat ? m.n + 1 : 0; return m.n >= 5 } },
    { id: 'needle', trim: '#e6dcc0', line: 'One charged shot through five.', on(type, e, m) { m.n ??= 0; if (type === 'struck' && e.by === 'shot') m.n++; if (type !== 'shot') return false; const hit = m.n; m.n = 0; return e.lance > .9 && hit >= 5 } },
    { id: 'untouched', trim: '#4f9aa0', line: 'Win a stage unhurt.', on(type, e, m) { if (type === 'vesper') m.clean = true; if (type === 'wounded') m.clean = false; return type === 'silence' && !!m.clean } }
  ],
  stoker: [
    { id: 'tenred', trim: '#e0342b', line: 'Land ten punches in the red.', on(type, e, m) { m.n ??= 0; return type === 'vented' && e.red && ++m.n >= 10 } },
    { id: 'masonry', trim: '#a8794f', line: 'Throw three into stone with one blow.', on(type, e, m) { perBlow(m, type); return type === 'wallhit' && !!e.thrown && ++m.n >= 3 } },
    { id: 'redhand', trim: '#ffc451', line: 'End a phase with a red fist.', on(type, e, m, s) { if (type === 'vented' && e.red) m.at = s.clock; return type === 'laid' && s.clock - (m.at ?? -99) < 6 } }
  ]
}
// The great door and the full set of pillars only exist together in Siege.
// Either version of a class goal earns the same trim.
const chamberGoals = {
  standfast: { line: 'Break both seals by dashing.', on: (type, e) => type === 'seals' && e.dashed },
  quarry: { line: 'Drop two pillars in one room.', on(type, e, m) {
    if (type === 'vesper') m.n = 0
    return type === 'crash' && /^pillar/.test(e.id) && ++m.n >= 2
  } },
  untouched: { line: 'Win a room unhurt.' }
}
export const goalsFor = (name, pilgrimage) => (deeds[name] ?? []).map(d => pilgrimage ? { ...d, ...chamberGoals[d.id] } : d)
// done: ids met on earlier nights, which stay met.
export function createDeeds(name, { s, map = {}, done = [], tell = () => {}, pilgrimage = false }) {
  const list = goalsFor(name, pilgrimage).map(d => ({ id: d.id, line: d.line, trim: d.trim, done: done.includes(d.id), on: d.on, m: {} }))
  return { list, hear(type, e) { for (const d of list) if (!d.done && d.on(type, e, d.m, s, map)) { d.done = true; tell('deed', { id: d.id, line: d.line }) } } }
}

// ---- Rise and fall
// Pressure runs from 0 to 1. It decides when more may come, never how hard they
// hit: build until it peaks, hold the peak a moment, then let the player breathe.
export function createPace(luck = Math.random) {
  let state = 'build', left = 0, harm = 0, kills = 0, value = 0
  return {
    get state() { return state }, get value() { return value },
    get open() { return state !== 'ebb' },
    hurt(share) { harm += share }, kill() { kills++ },
    breath(seconds) { state = 'ebb'; left = seconds }, clear() { state = 'build'; left = harm = kills = value = 0 },
    // near: how many stand within 5 m. health: 0 to 1.
    step(dt, near, health) {
      const fade = Math.exp(-dt / 3); harm *= fade; kills *= fade
      const raw = clamp(2 * harm + .13 * kills + .1 * near + .35 * (1 - health)); value += (raw - value) * (1 - Math.exp(-dt * 2)); left -= dt
      if (state === 'build' && value > .8) { state = 'peak'; left = 4 } else if (state === 'peak' && left <= 0) { state = 'ebb'; left = 4 + 2 * luck() } else if (state === 'ebb' && left <= 0) state = 'build'
    }
  }
}
// Speaks one line at a time, and never over a warning.
export function createVoice(lines, tell = () => {}) {
  let queue = [], now = null, calm = 0, still = 9
  return {
    say(id, after = 0) { if (lines[id]) queue.push({ id, after, age: 0 }) }, clear() { queue = []; now = null },
    get busy() { return !!now || queue.length > 0 },
    // How long since the last word.
    get still() { return still },
    step(dt, warned) {
      calm = warned ? 0 : calm + dt; for (const o of queue) o.after -= dt
      if (now) { now.age += dt; if (calm > .25) now.left -= dt; if (now.left <= 0 || now.age > 9) now = null }
      const next = queue[0]; if (!now && next && next.after <= 0) { if (calm > .3) { queue.shift(); const [who, text] = lines[next.id]; now = { id: next.id, who, text, left: 3.2, age: 0 }; tell('voice', { id: next.id, who, text }) } else if ((next.age += dt) > 12) queue.shift() }
      still = now || queue.length ? 0 : still + dt; return now && calm > .25 ? now : null
    }
  }
}

// ---- The night
export function createNight({ s, rnd, tell: raise, send, quell, map = {}, boons = [], rankOf = () => 'C', stagger = () => {}, mend = () => {}, strikeBrand, gate = null, options = () => ({}) }) {
  let journey, told, laws, luck, dealt, swaps, pace, voice, deed, lines, plan, spot, phase, t, next, since, sent, pending, half, lead, fresh, targets, ringers, mother, stream, elite, prize, away, back, extra, unbroken, shut, last, knocks, taps, quiet, heard, rung, spared, lean, seen, pound, climbs, fell, origin, once, whole
  const tell = (type, more) => raise(type, more), tale = () => s.tale, live = () => s.foes.filter(f => !f.out)
  const rewards = createRewards(s, map, tell)
  // A slot is used again once its owner is gone, so remember who was in it.
  const enlist = f => ({ f, seed: f.seed }), gone = u => u.f.out || u.f.seed !== u.seed
  const zone = n => map.zones?.[n - 1] ?? plain, lamp = n => map.braziers?.[n - 1] ?? [zone(n).hold[0], zone(n).hold[1]], altar = () => map.braziers?.[6] ?? zone(7).boss
  const area = n => { const m = missions[n - 1], z = zone(n), [x, y, r] = z.hold; return m.type === 'boss' && map.zones ? { x: z.boss[0], z: z.boss[1] + 5, r: 5 } : { x, z: y, r } }

  // ---- Who comes, and from where
  // The arena knows the gates best. Without it, use the map's own list.
  function door() {
    // The first of them come up in front of a new player, never behind.
    if (s.stage === 1 && next < 2 && map.gates) { const list = map.gates.filter(g => { const dx = s.x - g.x, dz = s.z - g.z, d = Math.hypot(dx, dz); return g.stage < 2 && d > 5 && dx * Math.sin(s.aim) + dz * Math.cos(s.aim) > .3 * d && !live().some(f => far(f, g.x, g.z) < 1.1) }).sort((a, z) => far(a, s.x, s.z) - far(z, s.x, s.z)).slice(0, 3); if (list.length) return list[luck() * list.length | 0] }
    if (gate) { for (let i = 0; i < 6; i++) { const g = gate(); if (!g) return null; if (!shut.has(g.id)) return g } return null }
    if (!map.gates) return null; const z = zone(s.stage), liked = half > 1 ? [...z.gates, ...z.turn] : z.gates
    const rate = g => { const d = far(g, s.x, s.z); return (liked.includes(g.id) ? 6 : 0) + (half > 1 && z.turn.includes(g.id) ? 4 : 0) - (d < 7 ? 30 - d : d > 22 ? 4 * (d - 22) + 8 : 0) - (g.id === last ? 12 : 0) + luck() * 5 }
    const best = map.gates.filter(g => g.stage <= s.stage && !shut.has(g.id)).map(g => [rate(g), g]).sort((a, z) => z[0] - a[0])[0]?.[1] ?? null; last = best?.id; return best
  }
  // Slots are used again, so whoever takes one must not inherit its orders.
  const bring = (kind, at) => { const f = send(kind, at); return f && Object.assign(f, { vow: false, stout: false, mother: false, elite: false, rush: false, chained: false, flee: 0, dig: 0 }) }
  const inHall = (x, z) => map.hall ? [clamp(x, .8 - map.hall[0], map.hall[0] - .8), clamp(z, map.hall[1] + .8, map.hall[2] - .8)] : [x, z]
  function enter(word) {
    const mark = word.endsWith('!'), chief = word === 'mother', kind = chief ? 'vastling' : word.replace('!', ''), g = door()
    // Side by side as they come through, not stacked.
    const [x, z] = g ? inHall(g.x + (luck() - .5) * 1.6, g.z + (luck() - .5) * 1.6) : []; const f = bring(kind, g ? { x, z } : undefined); if (!f) return null
    if (mark) { f.mark = true; targets.push(enlist(f)) }
    if (chief) { grow(f, plan.mother, 1.4); f.mother = true; mother = enlist(f); tell('howl', { kind, x: f.x, z: f.z }) }
    if (kind === 'cantor' && plan.task === 'targets') hide(f); return f
  }
  const grow = (f, hp, size) => { f.mark = f.stout = true; f.size = size; f.max = f.hp = hp }
  // Behind a tomb on the far side from the player, for a moment.
  function hide(f) {
    const z = spot, list = (map.stones ?? []).filter(([x, y]) => Math.hypot(x - z.x, y - z.z) < 11 && far(s, x, y) > 4); if (!list.length) return
    const [x, y] = list[luck() * list.length | 0], d = far(s, x, y) || 1; f.spot = inHall(x + (x - s.x) / d * 2.1, y + (y - s.z) / d * 2.1); f.stay = 2.4
  }
  // Swap at most one in four for whatever beats the way this player fights.
  function adapt(kinds) {
    const k = s.lesson?.kind
    return kinds.map(kind => { if (kind !== 'pilgrim') return kind; const n = ++swaps; if (laws.pack && ++extra % 2 === 0) return 'vastling'; if (!k || s.stage < 2 || s.stage > 6 || n % 4 !== 2) return kind; return k === 'gun' ? 'warder' : k === 'still' ? 'wick' : k === 'blade' && s.stage !== 6 ? n % 8 === 6 && s.stage > 3 ? 'bearer' : 'cantor' : kind })
  }
  function trickle() {
    if (!pending.length) return; const brutes = live().filter(f => f.kind === 'bearer' && !f.vow).length, most = (plan.brutes ?? [1, 2])[half > 1 ? 1 : 0]
    // Heavy enemies wait their turn, and longer still when the player is nearly down.
    const i = pending.findIndex(k => !(k.startsWith('bearer') && brutes >= most) && !(lean > 0 && /^(bearer|warder)/.test(k))); if (i >= 0 && enter(pending[i])) pending.splice(i, 1)
  }
  // A breath, a sound, and then they come from behind. True once that is over.
  function turning(dt, due) {
    if (!half && due) { half = 1; lead = 4; pace.breath(4) }
    if (half === 1 && (lead -= dt) <= 0) { half = 2; lead = 1.6; tale().half = 1; if (!gate) { const g = map.gates?.find(g => g.id === zone(s.stage).turn[0]); tell('turned', { n: s.stage, x: g?.x ?? s.x, z: g?.z ?? s.z }) } }
    else if (half === 2 && lead > 0 && (lead -= dt) <= 0) { half = 3; pace.clear() }
    return half === 3
  }
  const show = k => { s.goal.progress = clamp(k) }
  function groups(dt, alive) {
    const all = plan.groups; if (next >= all.length || pending.length || next && since < (plan.gap ?? 0)) return
    const turn = next === plan.turn && half < 3, solo = plan.solo?.includes(next), least = !next || solo ? 0 : plan.overlap !== undefined && targets.length ? plan.overlap : clamp(Math.floor(sent * .75), 3, 7), due = alive.length <= least || !solo && since > (plan.overlap === undefined ? 17 : 26) && alive.length < 9 - 3 * s.ease
    if (turn) { if (turning(dt, due)) add(); return }
    if (due && (pace.open || !alive.length && since > 3)) add()
    function add() { const g = [...all[next++]]; if (laws.guards && s.stage === 2 && g.length > 1) g.push('warder'); pending = adapt(g); sent = pending.length; since = 0; if (pending.includes('vastling')) tell('howl', { kind: 'vastling', x: s.x, z: s.z }) }
  }

  // ---- What each stage asks
  const tasks = {
    company(dt, alive) {
      if (tale().ringing > 0) tale().ringing = Math.max(0, tale().ringing - dt)
      if (journey.step(dt, alive)) finish()
    },
    clear(dt, alive) {
      groups(dt, alive); const total = plan.groups.flat().length; show(s.gone / total); if (next < plan.groups.length || pending.length) return
      // Nobody hides, and nobody has to be hunted.
      if (alive.length < 3) for (const f of alive) { f.mark = true; f.rush = true }
      if (!alive.length) finish()
    },
    targets(dt, alive) {
      const up = targets.filter(u => !gone(u)), all = plan.groups.flat().filter(k => k.endsWith('!')).length, waiting = pending.some(k => k.endsWith('!'))
      const down = targets.length - up.length; show(down / all); if (down === all) return finish()
      // The next come when these are down and their company is nearly spent.
      const rest = alive.length - up.length; groups(dt, targets.length && rest <= 2 ? up : alive)
      if (down > once) { once = down; for (const u of up) if (u.f.kind === 'cantor' && !(u.f.reel > 0)) hide(u.f) }
      tale().duet = s.stage === 2 && down === all - 2 && up.length === 2
      if (plan.fill && s.stageClock > plan.fill.after && !waiting && pending.length < 1 && (fresh -= dt) <= 0 && rest <= 3 && pace.open && alive.length < plan.fill.keep + 4) { pending.push(...adapt(half > 1 ? plan.fill.late : plan.fill.early)); fresh = 5 }
    },
    door(dt, alive) {
      const g = s.goal, inside = far(s, g.x, g.z) < g.r; if (inside) { away = 0; fresh = 1 } else { away += dt; if (fresh > 0) unbroken += dt }
      const crowd = alive.filter(f => far(f, g.x, g.z) < g.r).length; g.inside = inside; g.progress = clamp(g.progress + dt / plan.time * (inside ? 1 : plan.away)); tale().door = g.progress
      if (!back && fresh > 0 && away > plan.retreat.after && crowd >= plan.retreat.crowd) {
        // The line breaks. Harder, never over, and only once.
        back = true; const [x, z, r] = zone(3).back ?? zone(1).hold; Object.assign(g, { x, z, r, line: plan.retreat.line }); away = 0; for (let i = 0; i < plan.retreat.groups; i++) pending.push(...p(4), 'wick'); tell('retreat', { x, z })
      }
      turning(dt, g.progress > .44); flow(plan.most * (.6 + .4 * g.progress), 4, 2.8, alive.length, plan.stream); if (g.progress >= 1) { tell('held', { unbroken: unbroken < 1 && !back }); finish() }
    },
    ringers(dt, alive) {
      const up = ringers.filter(u => !gone(u)); tale().layers = up.length; if (up.length < once) { once = up.length; tell('ringer', { left: up.length, x: s.x, z: s.z }) }
      show((3 - up.length) / 3); if (!up.length) { tell('bells', { on: false }); return finish() }
      turning(dt, up.length < 3); flow(plan.most, 3, 3, alive.length - up.length, ['pilgrim', 'pilgrim', ...up.map(u => plan.calls[u.f.kind])])
      // The last one leaves his bell and comes for you, so nobody crosses the hall twice.
      if (up.length < 2 && up[0].f.post && (away += dt) > 5) { const { f } = up[0]; f.post = null; f.rush = true; tell('howl', { kind: f.kind, x: f.x, z: f.z }) }
      const near = up.map(u => u.f).sort((a, z) => far(a, s.x, s.z) - far(z, s.x, s.z))[0]; Object.assign(s.goal, { x: near.x, z: near.z, r: 1.4 })
    },
    pack(dt, alive) {
      const dogs = alive.filter(f => f.kind === 'vastling'), up = mother && !gone(mother)
      if (mother && !up) {
        // She falls, they scatter, and then they come back together.
        if (!once) { once = 1; pending = []; next = plan.groups.length; for (const f of dogs) if (!(f.reel > 0)) { f.flee = 2.6; f.move = null } tell('scatter', { x: mother.f.x, z: mother.f.z }); lead = 2.7; seen = dogs.length }
        if (lead > 0 && (lead -= dt) <= 0) { if (dogs.length < 7) pending.push(...v(7 - dogs.length)); seen = Math.max(7, dogs.length); for (const f of dogs) { f.wait = 0; f.eager = 3 } tell('howl', { kind: 'vastling', x: s.x, z: s.z }) }
        s.goal.line = 'They are coming together. Finish them.'; show(.8 + .2 * (1 - (dogs.length + pending.length) / Math.max(1, seen))); if (lead <= 0 && !pending.length && dogs.length < 3) for (const f of dogs) { f.mark = true; f.rush = true }
        if (lead <= 0 && !pending.length && !dogs.length) finish(); return
      }
      const start = plan.groups.slice(0, plan.turn).flat().length; show(mother ? .5 + .3 * (1 - mother.f.hp / mother.f.max) : .49 * s.gone / start); groups(dt, alive)
      if (next === plan.groups.length && !pending.length && alive.length < 4) next--   // more, for as long as she stands
      for (const f of dogs) if (!f.move && !(f.dig > 0) && far(f, s.x, s.z) > 5.5 && rnd() < dt * .35) f.dig = 1
    },
    prior(dt) {
      const f = s.boss; Object.assign(s.goal, { x: f.x, z: f.z, progress: clamp(1 - f.hp / f.max) }); if (f.out) { tell('laid', { phase: 3 }); light(); return finish() }
      journey?.answer(dt)
      if (f.phase > once) { once = f.phase; tell('laid', { phase: once - 1 }); light(); lead = 2.2; say('phase' + once, 1.2); if (once === 3) { ring(7, 3, 'under'); pound = 7 } }
      // He puts out a lamp as each new phase opens. His next fall relights it.
      if (lead > 0 && (lead -= dt) <= 0) { const n = once === 2 ? 4 : 2, [x, z] = lamp(n); tale().snuffed = [n]; tell('snuff', { n, x, z }) }
      if (pound > 0 && f.reel <= 0 && !f.gripped && (pound -= dt) <= 0 && tale().answered > 5) { tell('pound', { x: f.x, z: f.z }); stagger(f, 6) }
    }
  }
  // A steady trickle, kept to a number, that also breathes.
  // It eases off for a player who is trying and still taking a beating.
  function flow(most, size, wait, crowd, kinds) { most *= 1 - .35 * s.ease; wait *= 1 + .5 * s.ease; if (since < wait || pending.length || crowd >= most || !pace.open && crowd > 1 || half === 1) return; pending = adapt(Array.from({ length: size }, () => kinds[stream++ % kinds.length])); since = 0 }
  // Nothing is said twice in one night, however often the player falls.
  function say(id, after) { if (tale().said.has(id)) return; tale().said.add(id); voice.say(id, after) }
  function light() { for (const n of tale().snuffed) { const [x, z] = lamp(n); tell('relight', { n, x, z }) } tale().snuffed = [] }
  function ring(n, after, how) { knocks = { n, at: after, i: 0, how } }

  // ---- From one stage to the next
  // again: { boss, said } when the player has fallen here before.
  function fight(n, again) {
    const room = journey?.plan(n)
    phase = 'fight'; plan = n < 7 && room ? room : missions[n - 1]; spot = area(n); next = half = lead = away = unbroken = pound = 0; since = 99; sent = 0; pending = []; targets = []; ringers = []; mother = null; stream = 0; fresh = 0; back = false; seen = 0; once = 0; pace.clear()
    s.stage = n; s.gone = 0; s.boss = null; s.stageClock = 0; s.entry = s.score; s.lull = n === 1 ? 6 : 0; s.stirred = s.swung = false; if (n === 7) s.lesson = null; const [x, z, r] = zone(n).hold; s.goal = { type: plan.type, title: plan.title, line: plan.line, progress: 0, x: plan.type === 'hold' ? x : spot.x, z: plan.type === 'hold' ? z : spot.z, r: plan.type === 'hold' ? r : 0 }
    Object.assign(tale(), { phase, half: 0, look: null, risk: false, hint: null, duet: false, layers: n === 5 ? 3 : 0, hush: false }); tell('vesper', room ? { n, roomId: room.roomId, formation: room.formation } : { n }); tell('goal', { kind: plan.type })
    if (room) {
      journey.form()
      if (n > 1 && !again) { voice.clear(); say('lamp' + (n - 1), .65) }
    }
    if (plan.type === 'ringers') { once = 3; tell('bells', { on: true }); ringers = plan.ringers.flatMap(([kind, hp], i) => { const [x, z] = zone(n).ringers[i], f = bring(kind, { x, z }); if (!f) return []; f.mark = f.vow = true; f.size = 1.14; f.max = f.hp = hp; f.post = [x, z]; return [enlist(f)] }) }
    if (plan.type === 'boss') { let [x, z] = zone(n).boss; if (far(s, x, z) < 6 || !map.zones) z = s.z > -4 ? s.z - 11 : s.z + 11; const f = s.boss = bring('prior', { x, z }); Object.assign(f, { phase: again?.boss?.phase ?? 1, calls: 1, wait: 0 }); once = f.phase; if (journey) f.max = 840; const top = f.max * (4 - once) / 3; f.hp = Math.min(top, (again?.boss?.hp ?? top) + f.max * .08); if (once > 1) lead = 2.2; if (once > 2) pound = 7; tell('howl', { kind: 'prior', x: f.x, z: f.z }) }
  }
  // What answers a bell rung early: one bigger, tougher enemy, pointed out.
  function answerBell() { const kind = [, 'warder', 'cantor', 'warder', 'bearer', 'warder', 'bearer', 'warder'][s.stage], f = enter(kind); if (f) { grow(f, { cantor: 40, warder: 45, bearer: 90 }[kind], 1.22); f.elite = true; elite = enlist(f); tell('howl', { kind, x: f.x, z: f.z }) } }
  function finish() {
    if (elite?.f) { if (gone(elite)) award(); elite = null }
    phase = 'rest'; t = 0; s.goal.progress = 1; Object.assign(tale(), { phase, duet: false, layers: 0, hush: s.stage === 5 }); pending = []; quell(); tell('silence', { n: s.stage, title: plan.done }); tale().look = s.stage === 3 ? [0, map.hall?.[2] ?? 0] : s.stage < 7 ? lamp(s.stage) : null; if (s.stage === 3) { shut.add('southDoor'); tale().door = 1; tell('doorshut', { x: 0, z: map.hall?.[2] ?? 0 }) }
    if (journey) {
      journey.cleared()
      tale().look = null
      tale().ringing = 0
      // Retire the target pin and its instruction as soon as the fight ends.
      Object.assign(s.goal, { type: 'clear', line: plan.done + '.' })
    }
    if (s.stage === 7) { fell = s.clock; s.rank = rankOf(s); voice.clear(); say('fall', .6) }
    else if (journey || !laws.prayer || s.stage === 1) {
      const path = journey && !s.journey.earned && ![3, 6].includes(s.stage)
      // The old Siege lamp sequence counts out one knock per stage.
      rewards.drop({ kind: path ? 'route' : 'boon', id: 'room-' + s.stage,
        delay: journey ? undefined : 1.8 + s.stage * .42, name: path ? 'Choose path' : s.journey?.earned || 'Boon' })
    }
  }
  function collect() {
    if (phase !== 'rest' || !rewards.take()) return false
    if (journey) journey.draw()
    else draw()
    return true
  }
  const award = () => { prize = 1; tell('prize', { x: s.x, z: s.z }) }
  function kindle(n) { const [x, z] = lamp(n); tale().lamps = n; tell('lamp', { n, x, z }) }
  const phases = {
    fight(dt) { if (elite === 'due') answerBell(); const alive = live(); trickle(); since += dt; tasks[plan.task](dt, alive); if (phase === 'fight' && elite?.f && gone(elite)) { elite = null; award() } },
    // The last blow lands, the lamp catches, and somebody underneath counts it.
    rest(dt) {
      const was = t, n = s.stage; t += dt; if (n === 7) { if (t > 2.6) dusk(); return }
      rewards.step(dt)
      const drop = s.reward
      if (drop?.ready && s.goal.type !== 'reward') {
        s.goal = { type: 'reward', x: drop.x, z: drop.z, r: rewardReach, progress: 1, title: drop.name,
          line: drop.kind === 'route' ? 'Approach the golden medallion to choose your path.' : 'Collect the golden medallion when you’re ready.' }
      }
      if (journey) {
        if (was < .32 && t >= .32) { kindle(n); ring(n, .12, 'clear') }
        return
      }
      if (was < .9 && t >= .9) { kindle(n); ring(n, .6, n < 5 ? 'soft' : 'clear') }
      // The way to the Prior opens while they still have eyes for it, not behind the cards.
      if (n === 6 && was < 2 && t >= 2) { tale().look = map.sealed ?? [0, 0]; tell('unsealed', { x: tale().look[0], z: tale().look[1] }) }
      if (t > 1.8 + n * .42 && laws.prayer && n > 1) onward()
    },
    // Nobody attacks on the way. It ends on arrival, or when time runs out.
    walk(dt) {
      t += dt; const n = s.stage + 1, d = far(s, spot.x, spot.z), [x, z] = lamp(s.stage), here = far(s, x, z) < 4.5; s.goal.progress = clamp(1 - (d - spot.r) / origin)
      if (taps && (quiet += dt) > 1.1) { if (taps === s.stage && !heard.has(s.stage)) { heard.add(s.stage); tale().answered = heard.size; tell('answer', { n: s.stage, x, z }) } taps = 0 }
      const bell = map.props?.find(o => o.kind === 'bell'); tale().risk = !!bell && !rung; tale().hint = tale().risk && far(s, bell.x, bell.z) < 4 ? hints.bell : null
      // Let him finish, and give the hall a moment, unless the player strides in to start it.
      const inside = d < spot.r, strode = origin > 4 && s.speed > 1
      if (voice.still > 1 && (inside && t > (strode ? 4 : 6.5) && !(here && taps) || t > (here ? 20 : 14)) || t > 23) fight(n)
    },
    last(dt) { t += dt; const [x, z] = altar(); tale().hint = far(s, x, z) < 4.2 ? hints.lamp : null },
    dawn(dt) {
      const was = t, at = k => was < k && t >= k; t += dt; const [x, z] = altar(); tale().dawn = clamp((t - 1.2) / 8)
      if (at(1.4)) tell('slab', { x, z }); if (at(2)) say('after'); if (t > 3 && climbs < 7 && t > 3 + climbs * .55) { tale().risen = ++climbs; tell('climb', { n: climbs, x, z }) }; if (at(6)) tell('daybreak', { x, z }); if (at(6.6)) say('end'); if (at(7.4)) { tale().knelt = true; tell('kneel', { x: s.x, z: s.z }) }
      if (t > 11.5) { s.clock = fell; tale().hint = null; s.over = 'won'; tell('nightwon', { watch: tale().watch, whole }); tell('won') }
    }
  }
  function walk(n) {
    phase = 'walk'; t = 0; taps = quiet = 0; spot = area(n); origin = Math.max(1, far(s, spot.x, spot.z) - spot.r); const m = missions[n - 1]; s.goal = { type: 'walk', title: m.place, line: m.go, progress: 0, x: spot.x, z: spot.z, r: spot.r }
    Object.assign(tale(), { phase, look: [spot.x, spot.z], hush: n === 6 }); tell('walk', { n, x: spot.x, z: spot.z }); say('lamp' + s.stage, .8)
  }
  function onward() { const n = s.stage + 1; if (laws.join === n) { say('lamp' + s.stage, 3.4); fight(n) } else walk(n) }
  function dusk() { phase = 'last'; t = 0; const [x, z] = altar(); s.goal = { type: 'lamp', title: 'The last lamp', line: journey ? 'Tap strike at the altar.' : hints.lamp + '.', progress: 0, x, z, r: 3 }; Object.assign(tale(), { phase, look: [x, z], hush: true }); tell('goal', { kind: 'lamp' }) }
  function draw() {
    // Its own dice, thrown once a stage, so that a shared night deals everyone the same hands.
    const roll = luckOf(dealt + s.stage * 7919), deck = [...boons]; for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(roll() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]] }
    const left = (laws.prayer ? boons : deck).filter(o => !s.boons.includes(o.id)), most = laws.prayer ? left.length : Math.min(left.length, 3 + prize); prize = 0
    s.offer = left.slice(0, most); tell('offer', { n: s.offer.length })
  }
  function begin(n, again) {
    rewards.reset()
    told = { watch: 1, nights: 1, done: [], ...options() }; laws = s.laws = rulesOf(told); dealt = told.seed || 1 + Math.floor(rnd() * 2147483645); luck = luckOf(dealt); lines = script[told.watch === 2 ? 'second' : 'first']
    pace = createPace(luck); voice = createVoice(lines, tell); prize = extra = swaps = rung = climbs = fell = lean = 0; elite = null; shut = new Set(n > 3 ? ['southDoor'] : []); heard = new Set(); knocks = null; last = null; spared = false; whole = n === 1
    const tombs = (map.stones ?? []).map((_, i) => i).filter(i => !(map.braziers ?? []).some(([x, z]) => Math.hypot(map.stones[i][0] - x, map.stones[i][1] - z) < 1.3))
    deed = createDeeds(told.trial ? null : told.class, { s, map, done: told.done, tell, pilgrimage: told.pilgrimage }); s.turn = { add: laws.turns, cap: 9 }
    s.tale = { phase: 'fight', half: 0, watch: told.watch, lamps: n - 1, snuffed: [], say: null, hint: null, risk: false, tomb: tombs.length ? tombs[luck() * tombs.length | 0] : -1, cracked: false, layers: 0, hush: false, door: n > 3 ? 1 : 0, pressure: 0, pace: 'build', duet: false, answered: 0, look: null, dawn: 0, risen: 0, knelt: false, deeds: deed.list, said: again?.said ?? new Set(), again: !!again }
    s.journey = null
    journey = told.pilgrimage ? createPilgrimage({ s, boons, options: told, seed: dealt, saved: again?.journey, tell, bring, mend, stagger, strikeBrand }) : null
    if (journey) {
      const found = s.journey.names.length
      const opening = { road: 'The road never ends, Warden.', refuge: 'Nothing grows here. I have tried.' }[s.journey.legacy]
      lines = { ...lines,
        start: ['prior', opening || (found ? 'You kept their names. Why?' : 'I buried them. Leave the register closed.')],
        lamp1: ['below', 'I know that voice. Who is there?'],
        lamp2: ['prior', 'Those names were mine to keep.'],
        lamp3: ['below', 'He took the ladder when he left.'],
        lamp4: ['prior', 'There was barely enough bread for five.'],
        lamp5: ['below', 'Read us out. All of us.'],
        lamp6: ['prior', 'The others have taken the shorter roads.']
      }
      voice = createVoice(lines, tell)
      tale().tomb = -1
    }
    fight(n, again); if (n === 1) say('start', journey ? 1 : 2.8)
  }
  // Each knock comes from the lamp that was just lit, or from under the fight.
  function knocking(dt) { if (!knocks || (knocks.at -= dt) > 0) return; const [x, z] = knocks.how === 'under' ? [s.x, s.z] : lamp(tale().lamps || 1); knocks.i++; tell('knock', { i: knocks.i, n: knocks.n, how: knocks.how, x, z }); knocks.at = .42; if (knocks.i >= knocks.n) knocks = null }
  function step(dt) {
    if (s.over || s.offer) return; s.stageClock += dt; const health = s.health / (s.full || 100); lean = Math.max(0, lean - dt)
    if (health < .3) { if (!spared) { spared = 'due'; lean = 8 } } else if (health > .45) spared = false
    pace.step(dt, live().filter(f => far(f, s.x, s.z) < 5).length, health); knocking(dt); phases[phase](dt); const o = tale()
    o.phase = phase; o.say = voice.step(dt, !!s.warned || !!s.offer); o.pressure = pace.value; o.pace = phase === 'fight' ? pace.state : phase
    // Beginners meet one attacker at a time for the first minute and a half.
    s.turn.add = laws.turns - (phase === 'fight' && pace.state === 'ebb' ? 1 : 0); s.turn.cap = told.nights === 0 && (journey ? s.stage === 1 : s.clock < 90) ? 1 : 9
  }
  function sunrise(ending) {
    if (ending) {
      lines.after = ['below', ending.after]
      lines.end = ['beside', ending.end]
    }
    const [ax, az] = altar()
    phase = 'dawn'; t = 0; tale().hint = null; kindle(7)
    s.goal = { type: 'dawn', title: '', line: '', progress: 1, x: ax, z: az + 2.6, r: 3 }
  }
  function hear(type, e = {}) {
    journey?.hear(type, e)
    if (!deed || type === 'deed') return; deed.hear(type, e)
    if (type === 'wounded') pace.hurt(e.n / (s.full || 100)); else if (type === 'felled' && e.by !== 'quelled' && far(e, s.x, s.z) < 3) pace.kill()
    else if (type === 'swing' && e.clip !== 'cleave') {
      const [x, z] = lamp(s.stage); if (phase === 'walk' && far(s, x, z) < 4.5) { taps++; quiet = 0 }
      const [ax, az] = altar()
      if (phase === 'last' && far(s, ax, az) < 4.2 && !journey?.fate()) sunrise()
      const o = map.stones?.[tale().tomb]; if (o && !tale().cracked && far(s, o[0], o[1]) < 2.8) tell('hollow', { x: o[0], z: o[1] })
    } else if (type === 'toll') { if (e.by === 'player' && phase === 'walk' && !rung) { rung = 1; elite = 'due'; voice.clear(); tell('trouble', { x: e.x, z: e.z }); fight(s.stage + 1) } else if (e.early) { since = 99; if (pace.state === 'ebb') pace.clear() } }
    else if (type === 'wallhit' && e.thrown && !tale().cracked) { const o = map.stones?.[tale().tomb]; if (o && far(e, o[0], o[1]) < 2.4) { tale().cracked = true; mend(30); s.furnace = 1; tell('tombcrack', { x: o[0], z: o[1] }) } }
  }
  return {
    begin, step, hear, collect, call: kinds => { pending.push(...(journey && s.boss ? journey.call(s.boss.phase) : kinds)) },
    left: () => journey && s.stage < 7 ? journey.left() : plan.task === 'clear' ? live().length + pending.length + plan.groups.slice(next).flat().length : plan.task === 'targets' ? plan.groups.flat().filter(k => k.endsWith('!')).length - targets.filter(gone).length : phase === 'fight' ? live().length + pending.length : 0,
    redraw: () => journey?.redraw() ?? false,
    choose(i) { if (journey) return journey.choose(i, fight, sunrise); const o = s.offer?.[i]; if (!o) return false; s.boons.push(o.id); s.offer = null; tell('chosen', { id: o.id }); onward(); return true },
    // One light enemy is always left open when the player first runs low, and
    // the odds stay kind until they have recovered.
    mercy() { if (spared === 'due') { spared = 'given'; return 1 } return spared ? .30 : .06 }
  }
}
