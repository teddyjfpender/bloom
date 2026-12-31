// A first blessing changes one of the suit's attacks. Its two companions
// change what happens next. These only enter the draft on a pilgrimage.
import { clear } from './arena.js'
import { kinds } from './foes.js'

export const lightningHeight = 120

export const relics = [
  { id: 'bellfall', name: 'Bellfall', family: 'dash', starter: true, line: 'Dash to pull foes in, then blast them away.' },
  { id: 'aftershock', name: 'Aftershock', family: 'dash', starter: false, line: 'Your dash leaves a second, wider blast behind.' },
  { id: 'bloodrush', name: 'Blood Rush', family: 'dash', starter: false, line: 'Dash kills refill your dashes and clear fatigue.' },
  { id: 'requiem', name: 'Requiem', family: 'blade', starter: true, line: 'Blade kills launch a ghost sword. Executions launch three.' },
  { id: 'choir', name: 'Choir of Steel', family: 'blade', starter: false, line: 'Each ghost sword kill launches another sword.' },
  { id: 'knell', name: 'Death Knell', family: 'blade', starter: false, line: 'Ghost swords open surviving foes to execution.' },
  { id: 'stormglass', name: 'Stormglass', family: 'gun', starter: true, line: 'Shots call lightning that jumps to a nearby foe.' },
  { id: 'fork', name: 'Forked Lightning', family: 'gun', starter: false, line: 'Lightning forks twice, or focuses on one lone enemy.' },
  { id: 'coldfront', name: 'Cold Front', family: 'gun', starter: false, line: 'Lightning kills cool your gun and freeze nearby foes.' }
]

export const fusions = [
  { id: 'procession', name: 'Procession', family: 'dash', starter: false, needs: ['bellfall', 'requiem'], line: 'Hit with your dash blast to send two swords at the back line.' },
  { id: 'thunderclap', name: 'Thunderclap', family: 'gun', starter: false, needs: ['bellfall', 'stormglass'], line: 'Lightning jumps from the first foe you ram each dash.' },
  { id: 'lastword', name: 'Last Word', family: 'blade', starter: false, needs: ['requiem', 'stormglass'], line: 'Gun and lightning kills launch a ghost sword.' }
]
// Both campaign formats use these. A non-campaign pilgrimage keeps its
// original draw order, including trials and seeded daily challenges.
export const spellBoons = [
  { id: 'undertaker', name: 'Deep Roots', family: 'bind', line: 'Gravebind pulls enemies in from beyond the circle.' },
  { id: 'reliquary', name: 'Soul Harvest', family: 'bind', line: 'Each enemy caught when Gravebind bursts restores 4 armour.' },
  { id: 'sundial', name: 'High Noon', family: 'sun', line: 'The returning Sunblade hits twice as hard and breaks shields.' },
  { id: 'dawnfire', name: 'Wildfire', family: 'sun', line: 'The Sunblade ignites the ground where it turns back.' },
  { id: 'cascade', name: 'Chain Reaction', family: 'aid', line: 'Executions instantly restore Sunblade and Gravebind.' }
]
export const spellFusions = [
  { id: 'solstice', name: 'Solstice', family: 'sun', needs: ['bellfall', 'sundial'], line: 'Dash during Sunblade to throw it again for free on catch.' },
  { id: 'stormcage', name: 'Storm Cage', family: 'bind', needs: ['stormglass', 'undertaker'], line: 'When Gravebind bursts, lightning jumps from the first captive.' },
  { id: 'cinderchoir', name: 'Cinder Choir', family: 'blade', needs: ['requiem', 'dawnfire'], line: 'Sunblade and fire kills launch a ghost sword.' }
]
export const fusionById = Object.fromEntries([...fusions, ...spellFusions].map(power => [power.id, power]))
export function synergy(b, deck, knows) {
  if (b.needs) return { ...b, combo: b.needs.map(id => deck.find(o => o.id === id).name).join(' + ') }
  const pair = deck.find(o => o.needs?.includes(b.id) && o.needs.some(knows))
  return pair ? { ...b, unlock: pair.name, combo: 'Unlocks ' + pair.name } : b
}
const needs = Object.fromEntries([...fusions, ...spellFusions].map(b => [b.id, b.needs]))

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const chest = f => ({ x: f.x, y: kinds[f.kind].tall * f.size * (f.down > .5 ? .4 : 1.05), z: f.z })
const live = f => !f.out && !f.gripped && !f.bound && f.rise < .75

export function createRelicEffects({ s, solid, tell, hurt, shove, stagger, jar }) {
  const has = id => s.journey && s.boons.includes(id)
  const paired = id => has(id) && needs[id].every(has)
  const open = (a, b) => clear(solid, a.x, a.z, b.x, b.z, .85)
  const near = (at, radius) => s.foes.filter(f => live(f) && distance(at, f) < radius + kinds[f.kind].body && open(at, f))
  // Only combat time advances these attacks. A pause, an offer or a held
  // execution stops sword flight and the aftershock's fuse together.
  const pending = [], thrown = new Map()
  const later = (seconds, fire, target) => pending.push({ when: s.clock + seconds, fire, target })
  const reset = () => { pending.length = 0; thrown.clear() }
  function step() {
    if (!pending.length) return
    if (!s.journey || s.clip === 'death') return reset()
    for (let i = 0; i < pending.length;) {
      if (pending[i].when > s.clock) { i++; continue }
      const [attack] = pending.splice(i, 1); attack.fire()
    }
  }

  // Bellfall. Draw the flanks into the lane, leaving a direct ram at full
  // speed. The shock is centred on where the dash actually stopped.
  function dash(length) {
    if (!has('bellfall')) return
    const dx = -Math.sin(s.dash), dz = -Math.cos(s.dash)
    for (const f of s.foes) {
      if (!live(f)) continue
      const x = f.x - s.x, z = f.z - s.z, depth = x * dx + z * dz, side = Math.abs(x * dz - z * dx)
      if (depth < -.4 || depth > length + 1.4 || side < 1 || side > 3.7 || !open(s, f)) continue
      const at = Math.min(length, depth + 1.7), to = { x: s.x + dx * at, y: .4, z: s.z + dz * at }
      if (!open(f, to)) continue
      shove(f, to.x - f.x, to.z - f.z, 8 + side * 2)
      tell('undertow', { ...chest(f), to })
    }
  }
  // Carry dash credit through a thrown body into the next one, only
  // while the original impulse lasts. A later arena collapse pays nothing.
  function airborne(f) {
    const shot = thrown.get(f)
    return shot && shot.seed === f.seed && s.clock < shot.until
  }
  function fling(f, source) {
    if (!has('bloodrush') || source && !airborne(source)) return
    thrown.set(f, { seed: f.seed, until: s.clock + .6 })
  }
  function ram(f) {
    fling(f)
    if (s.rammed.size === 1 && paired('thunderclap') && live(f)) shot(f, 5, 'thunderclap')
  }
  function refund(f, by) {
    if (!has('bloodrush') || !s.ready) return
    if (by !== 'charge' && by !== 'bellfall' && by !== 'aftershock' && !(airborne(f) && ['stone', 'thrown', 'wick'].includes(by))) return
    s.ready = s.stale = 0; s.dashes = has('secondwind') ? 2 : 1; s.dashed = s.clock - 9
    tell('bloodrush', { x: s.x, y: 1, z: s.z })
  }
  function shock(at, echo) {
    const radius = echo ? 4.3 : 3.2, again = !echo && has('aftershock'), delay = .42
    const foes = near(at, radius)
    tell('bellfall', { ...at, radius, echo, delay: again ? delay : 0 })
    if (foes.length) jar(echo ? .025 : .045)
    for (const f of foes) {
      if (f.out) continue
      const dx = f.x - at.x, dz = f.z - at.z
      shove(f, dx, dz, again ? 5 : 10)
      if (kinds[f.kind].mass < 3) { f.flung = .32; f.struck = null; fling(f) }
      hurt(f, echo ? 4 : 6, echo ? 'aftershock' : 'bellfall', { dx, dz, poise: echo ? 16 : 24, reaction: 'blast' })
    }
    // Only the landing carries swords. An echo cannot trigger a second pair.
    if (!echo && foes.length && paired('procession')) volley({ ...at, y: 2.2 }, 2, { fusion: 'procession', yaw: s.dash })
    if (again) later(delay, () => shock(at, true))
  }
  function land() { if (has('bellfall')) shock({ x: s.x, y: .1, z: s.z }, false) }

  // Requiem. Choose after the whole cut lands. Split a volley across fresh
  // targets first, then focus any spare swords on whoever is still standing.
  function swords(fallen, execution = false) {
    if (has('requiem')) volley(chest(fallen), execution ? 3 : 1, { fallen, execution })
  }
  function burnKill(fallen) {
    if (paired('cinderchoir')) volley(chest(fallen), 1, { fallen, fusion: 'cinderchoir' })
  }
  function gunKill(fallen) {
    if (paired('lastword')) volley(chest(fallen), 1, { fallen, fusion: 'lastword' })
  }
  function volley(origin, count, { fallen, execution = false, fusion, yaw }) {
    const distant = fusion === 'procession'
    let sent = false
    for (let i = 0; i < count; i++) later(.055 + i * .09, () => {
      const choices = near(origin, 9).filter(f => f !== fallen).sort((a, b) => (distant ? -1 : 1) * (distance(origin, a) - distance(origin, b)))
      const f = choices.find(o => !pending.some(p => p.target === o)) ?? choices[0]
      if (!f) return
      const from = { ...origin, y: origin.y + (execution ? 1.65 - .28 * i : .95) }
      // The two blades leave over opposite shoulders. Keep them centred
      // if moving to the side would put one on the far side of a wall.
      if (distant) {
        const side = i ? 1.06 : -1.06
        const shoulder = { x: from.x + Math.cos(yaw) * side, z: from.z - Math.sin(yaw) * side }
        if (open(origin, shoulder) && open(shoulder, f)) Object.assign(from, shoulder)
      }
      const life = .16 + distance(from, f) * .019, seed = f.seed
      if (fusion && !sent) { sent = true; tell('fusion', { id: fusion }) }
      tell('requiem', { ...from, to: chest(f), target: f.i, seed, life, execution, fusion })
      later(life, () => {
        // A fallen foe's slot can already hold a new occupant by impact.
        if (!live(f) || f.seed !== seed || !open(from, f)) return
        const dx = f.x - from.x, dz = f.z - from.z
        tell('swordhit', { ...chest(f), execution, fusion })
        shove(f, dx, dz, 3.5)
        hurt(f, execution ? 8 : 6, 'requiem', { dx, dz, poise: 18, reaction: 'wake' })
        if (f.out && has('choir')) swords(f)
        else if (!f.out && f.kind !== 'prior' && has('knell')) stagger(f, 3.6, 'knell')
      }, f)
    })
  }

  function frost(at) {
    s.heat = 0; s.locked = false
    const radius = 3.6, caught = []
    for (const f of near(at, radius)) {
      if (f.kind === 'prior') continue
      f.daze = Math.max(f.daze, 1.1); f.move = null; f.mx = f.mz = 0
      caught.push(chest(f))
    }
    tell('coldfront', { ...at, radius, caught })
  }
  // Stormglass. One discharge per round, including a piercing round or a
  // mortar explosion. Both forks share the same list of spent targets.
  function shot(first, damage, fusion) {
    if (!has('stormglass')) return
    const spent = new Set([first]), fork = has('fork'), origin = chest(first), seed = first.seed
    let discharged = false
    const strike = (from, f, n, jump) => {
      const to = chest(f), dx = to.x - from.x, dz = to.z - from.z
      if (fusion && !discharged) tell('fusion', { id: fusion })
      spent.add(f)
      // One stroke from the sky feeds both forks. Later hops run between
      // bodies only. A lone target receives the stroke directly.
      tell('stormglass', { ...from, to, jump, fusion, sky: !discharged, power: Math.min(1, n / 4) })
      discharged = true
      hurt(f, n, 'stormglass', { dx, dz, poise: n * 2 })
      if (f.out && has('coldfront')) frost(to)
      if (fork && !jump) later(.095, () => arc(to, true))
    }
    function arc(at, jump) {
      const choices = near(at, 6.4).filter(f => !spent.has(f)).sort((a, b) => distance(at, a) - distance(at, b))
      const n = Math.min(8, damage * .85)
      for (const f of choices.slice(0, fork && !jump ? 2 : 1)) if (!f.out) strike(at, f, jump ? n * .7 : n, jump)
      // When neither fork can travel, concentrate the discharge instead.
      // A gun build still has a payoff after the last guard falls.
      if (!jump && !choices.length && live(first) && first.seed === seed) {
        strike({ x: first.x + .25, y: at.y + lightningHeight, z: first.z }, first, n * (fork ? 1 : .5), true)
      }
    }
    later(.045, () => arc(first.out || first.seed !== seed ? origin : chest(first), false))
  }
  function collapse(f) {
    if (paired('stormcage')) shot(f, 7, 'stormcage')
  }
  return { reset, step, dash, land, ram, fling, refund, swords, gunKill, shot, burnKill, collapse }
}

// Kills carry a second cost under a Blood Moon. Leave the corpse and
// lure a pursuer onto it, or finish an enemy to clear space for a stand.
export function createBloodMoon({ s, solid, tell, detonate }) {
  let marks = []
  const active = () => (s.field?.deployment ?? s.journey?.deployment)?.moon
  const reset = () => {
    marks = []
    s.moonWarning = null
    s.moonCounter = 0
  }
  function fall(f, by) {
    if (!active() || by === 'execute' || by === 'quelled' || s.clip === 'death') return
    // Crowds share a warning rather than stacking instant lethal hits.
    // Leave room for spell, boss and terrain warnings in the renderer.
    if (marks.length >= 6 || marks.some(m => distance(m, f) < 2.35)) return
    const mark = { x: f.x, z: f.z, r: 3.15, k: 0, red: true, moon: true }
    if (!marks.length && distance(f, s) < 8) tell('omen', { x: f.x, z: f.z })
    marks.push(mark)
  }
  function execute() {
    if (!active()) return
    const before = marks.length, r = 5.8
    marks = marks.filter(m => distance(m, s) > r || !clear(solid, s.x, s.z, m.x, m.z, .85))
    s.dashes = Math.min(s.boons.includes('secondwind') ? 2 : 1, s.dashes + 1)
    s.stale = 0
    tell('defuse', { x: s.x, z: s.z, radius: r, n: before - marks.length })
  }
  function step(dt) {
    s.moonWarning = null
    if (!marks.length) return
    if (s.tale.phase !== 'fight' || s.clip === 'death' || s.clip === 'kneel') return reset()
    // Decide what will burst before dealing damage. New marks created by
    // a chain reaction must always get their own full warning interval.
    const batch = marks
    marks = []
    for (const m of batch) {
      m.k += dt / (1.3 * s.laws.warn)
      if (m.k < 1) marks.push(m)
    }
    for (const m of batch) if (m.k >= 1 && s.clip !== 'death') detonate(m)
    for (const m of marks) {
      s.rings.push(m)
      const remaining = (1 - m.k) * 1.3 * s.laws.warn
      if (remaining > .85 || remaining <= s.grace || distance(s, m) > m.r) continue
      if ((s.moonWarning === null || remaining < s.moonWarning) && clear(solid, m.x, m.z, s.x, s.z, .85)) {
        s.moonWarning = remaining
      }
    }
  }
  return { reset, step, fall, execute }
}
