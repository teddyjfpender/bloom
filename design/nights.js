// What makes one night unlike the last: which way it runs, what the lamps deal,
// one rare thing that may happen, and the enemies with a trick of their own.
// Data and small pure helpers. campaign.js plays them, play.js and foes.js give
// them teeth. Every entry has to ask the player something; if it only adds
// more of the same it does not belong here.
export const missionCount = 7

// ---- Which way the night runs
// The three hunts may trade places with each other. The great door has only one
// place, and the ringers have the whole minster. The number is the map's zone,
// so its gates, fires, falling stone, lamp and light all come along.
const hunts = [2, 4, 6]
export const grounds = { 1: ['The Crossing', 'Back to the Crossing.'], 2: ['The Bone Garden', 'West, to the Bone Garden.'], 3: ['The Gate Yard', 'South, to the great door.'], 4: ['The Choir', 'North, to the Choir.'], 5: ['The whole minster', 'The bells. Back to the Crossing.'], 6: ['The Fire Court', 'East, to the Fire Court.'], 7: ['The Choir', 'His door is open. Go in.'] }
const deals = [[2, 6, 4], [4, 2, 6], [4, 6, 2], [6, 2, 4], [6, 4, 2], [2, 4, 6]], swaps = [[], [0], [1], [2], [3], [0, 2], [0, 3], [1, 3]]
// Each lamp deals mostly one kind of upgrade, and the walk says which.
export const families = { blade: 'Blade', fire: 'Fire', iron: 'Iron' }
// pool: what is still to do, in the order it is offered. order: what was done.
export function layRoad(luck, vary) {
  const road = { vary: !!vary, order: [1], pool: [2, 3, 4, 5, 6, 7], ground: { 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7 }, family: {}, elite: 0, event: null }
  if (!vary) return road
  const pick = list => list[Math.min(list.length - 1, luck() * list.length | 0)]
  pick(deals).forEach((zone, i) => { road.ground[hunts[i]] = zone })
  // Neighbours change places, so nothing hard comes more than a step early.
  for (const i of pick(swaps)) [road.pool[i], road.pool[i + 1]] = [road.pool[i + 1], road.pool[i]]
  const kinds = Object.keys(families), from = luck() * 3 | 0; road.pool.forEach((work, i) => { road.family[work] = kinds[(from + i) % 3] })
  road.elite = 3 + (luck() * 4 | 0); return road
}
// The next one or two to choose between. The Prior is always last.
export const waysOn = road => road.vary && road.pool.length > 2 ? road.pool.slice(0, 2) : road.pool.slice(0, 1)
export function take(road, work) { road.pool = road.pool.filter(w => w !== work); road.order.push(work); return work }

// ---- Rare things, one a night at the most
// late: somebody living is outside the great door while you are shutting it.
// thief: one of the dead makes off with an upgrade. bargain: the Prior offers
// to call off half his dead if you put a lamp out yourself.
export const events = ['late', 'thief', 'bargain']
// nights: how many were begun before this one. The second night always has the
// late one, because the story needs it; after that it is one night in two.
export function eventFor(luck, { vary = false, nights = 9, dated = false } = {}) {
  const a = luck(), b = luck(), c = luck(); if (!vary) return null
  if (nights === 1 && !dated) return { kind: 'late', at: 0 }
  return a < .5 ? { kind: events[b * events.length | 0], at: 3 + (c * 3 | 0) } : null
}
// Said besides the script, whoever is speaking that night.
export const asides = {
  plea: ['road', 'Is someone there? Please. Let me in.'], thanks: ['road', 'I used to light the lamps here.'], silent: ['road', 'I can wait. I am used to it.'],
  offer: ['prior', 'Put that one out. I will rest half.'], deal: ['prior', 'Good. Was that so hard, Warden?'],
  boy: ['prior', 'That lamp. Who is carrying that lamp?'], back: ['prior', 'You came back. You came back.'], eight: ['road', 'Eight lamps. The last one is mine.'],
  help: ['below', 'We heard you fall. Push with us!'], dogs: ['prior', 'Dogs dig where something breathes. Remember that.']
}
export const eventWords = {
  late: 'Step off the ring to let them in.', bargain: 'Put it out: half his dead, stronger Prior.',
  thief: ['A thief among the dead', 'Catch it for a second upgrade at the next lamp.'], stolen: ['The thief got away', ''], caught: ['Thief caught', 'Take two upgrades from the next lamp.'], letin: ['You let them in', 'Their lamp mends you as each stage is won.']
}

// ---- Enemies with one trick each
// Beat one before the stage is won and the next lamp offers a fourth card.
export const elites = {
  ward: { kind: 'warder', hp: 45, size: 1.2, name: 'The Doorward', line: 'It shields those beside it. Break its slab first.' },
  rally: { kind: 'cantor', hp: 40, size: 1.18, name: 'The Answerer', line: 'It bats your fire back. Win the rally.' },
  coffin: { kind: 'bearer', hp: 80, size: 1.12, name: 'The Full Coffin', line: 'It bursts when it falls. Choose where.' },
  sisters: { kind: 'vastling', hp: 24, size: 1.18, name: 'The Sisters', line: 'Fell both together, or one wakes the other.' }
}
export const eliteFor = work => ({ 1: 'ward', 2: 'rally', 3: 'ward', 4: 'coffin', 5: 'coffin', 6: 'sisters', 7: 'ward' })[work]
export const tricks = { wardReach: 4.6, wardShare: .4, rallies: 2, coffin: { wait: 1.5, radius: 4, foes: 16, player: 15 }, sisters: 6 }

// ---- What they say when they have learnt a habit
// Another way of putting it each night, and another answer to it. lesson.kind is
// the habit; side is which of the two answers this night uses.
const counsel = {
  gun: [['They have learnt your gun. Shields and flankers are coming.', 'More shields tonight. A held strike splits them.', 'Shields again. Bait a brute through them.'], ['They have learnt your gun. Leapers are coming.', 'Leapers for your gun. Parry them as they land.', 'Leapers again. Put stone at your back.']],
  blade: [['They have learnt your blade. Expect fire from range and brutes.', 'Fire from range tonight. Bat it back.', 'Singers again. Go round, or send it home.'], ['They have learnt your blade. Do not cut the burning ones.', 'Wicks for your blade. Shoot them in a crowd.', 'Wicks again. Dash one into the rest.']],
  still: [['You are standing still. Runners and leapers are coming.', 'They run at whoever stands. Keep moving.', 'Still again. Move, and the runners miss.']],
  dash: [['You dash too early. They will feint, so wait for the glint.', 'They hold their blows for your dash. Wait.', 'Early again. Count one more beat before you dash.']]
}
export const senders = { gun: ['warder', 'vastling'], blade: ['cantor', 'wick'], still: ['wick', 'wick'] }
// heard: on how many nights this was said before. After three it stays unsaid.
export const counselFor = (kind, side = 0, heard = 0) => { const list = counsel[kind]; return (list[side] ?? list[0])[heard] ?? '' }
export const allCounsel = Object.values(counsel).flat(2)

// ---- Help for whoever keeps falling
// Those below hear every fall since the last morning. In the fight with the
// Prior they push up under him, which leaves him open: once for each fall, and
// no more than five times. Each lamp lit also mends a little for each fall. It
// ends with the first morning, and the defeat screen says that it is coming.
export const helpFor = owed => Math.max(0, Math.min(5, Math.floor(owed) || 0))
export const help = { lamp: .07, push: .22, open: 6.5, first: 6, again: 10 }
export const helpLine = owed => owed > 1 ? 'They heard you fall. Every lamp mends you now, and they will push up under the Prior.' : 'They heard you fall. Lamps will mend you a little, and they will push up once under the Prior.'

// ---- A short record of nights
const kept = 12
export function readNights(text) { try { const list = JSON.parse(text ?? '[]'); return Array.isArray(list) ? list.filter(o => o && typeof o.day === 'string' && Number.isFinite(o.stage) && Number.isFinite(o.clock) && typeof o.name === 'string').slice(0, kept) : [] } catch { return [] } }
// Standing up again is still the same night, so it takes the place of the old line.
export const addNight = (list, night) => [night, ...list.filter(o => o.id !== night.id)].slice(0, kept)
const fellAt = { 1: 'the first lamp', 2: 'the singers', 3: 'the great door', 4: 'the bearers', 5: 'the ringers', 6: 'the diggers', 7: 'the Prior' }
const marks = { late: 'let someone in', thief: 'caught a thief', bargain: 'put out a lamp' }
export function nightLine({ day, name, won, rank, stage, work, clock, falls = 0, mark, watch }) {
  const date = new Date(day + 'T12:00:00'), when = Number.isNaN(+date) ? day : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  return [when, name[0].toUpperCase() + name.slice(1) + (watch === 2 ? ', Second Watch' : ''), won ? `Morning, rank ${rank}${falls ? `, ${falls} ${falls === 1 ? 'fall' : 'falls'}` : ''}` : `Fell to ${fellAt[work ?? stage] ?? 'the dead'}`, `${Math.floor(clock / 60)}:${String(Math.floor(clock % 60)).padStart(2, '0')}`, marks[mark]].filter(Boolean)
}
