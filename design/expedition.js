// An expedition is one continuous fight. No room changes and no respawning
// between sites. The player can break contact and take another approach.
import { clear, outside } from './arena.js'
import { rulesOf } from './campaign.js'
import { kinds } from './foes.js'
import { fieldRules as rules, gunshipAt, keelAt, siteIntel } from './fronts.js'
import { relics, fusions, spellBoons, spellFusions, synergy } from './powers.js'
import { boons, rankOf } from './run.js'
import { controlGain, initialWar, planOperation } from './war.js'
import { createRewards, rewardReach } from './rewards.js'

const reach = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const nearest = (from, choices) => choices.reduce((best, p) => !best || reach(from, p) < reach(from, best) ? p : best, null)
const mixes = {
  relay: ['pilgrim', 'pilgrim', 'wick', 'pilgrim', 'warder', 'pilgrim'],
  hunt: ['vastling', 'vastling', 'pilgrim', 'vastling', 'pilgrim'],
  convoy: ['pilgrim', 'wick', 'pilgrim', 'pilgrim'],
  choir: ['warder', 'pilgrim', 'pilgrim', 'wick', 'pilgrim'],
  forge: ['wick', 'pilgrim', 'warder', 'pilgrim', 'wick']
}
export { siteIntel } from './fronts.js'
export const fieldBoons = [
  ...spellBoons,
  { id: 'broadside', name: 'Broadside', family: 'aid', line: 'Each signal calls three cannon strikes along your line of fire.' }
]
const deck = [...relics, ...fusions, ...spellFusions, ...fieldBoons, ...boons]
const starter = family => relics.find(b => b.starter && b.family === family)
const first = relics.filter(b => b.starter)
const families = { relay: 'dash', hunt: 'blade', choir: 'gun', convoy: 'bind', forge: 'sun' }
const support = { secondwind: 'Second Wind', pyre: 'Pyre', piercing: 'Long Nails' }
const live = f => !f.out
const inside = (point, pool) => {
  const u = point.x - pool.x, v = point.z - pool.z
  return ((u * pool.c - v * pool.s) / pool.w) ** 2 + ((u * pool.s + v * pool.c) / pool.d) ** 2 <= 1
}
const report = {
  shoals: ['The last light died at Shipbreaker Pier.', 'Watch the water. They move under it.'],
  pines: ['Find the column. Bring our people home.', 'The woods are moving again.'],
  caldera: ['The furnaces are firing without hands.', 'They are making armour out of our ships.']
}
const fieldNotes = {
  hunt: 'The pack has lost the scent.',
  relay: 'Two salvos standing by. Mark your target.',
  choir: 'No more curses. We can speak again.',
  forge: 'Their supply of iron is cut.',
  convoy: 'The wounded made it through. Medics en route.'
}
const wave = {
  shoals: ['wick', 'pilgrim', 'warder', 'pilgrim'],
  caldera: ['pilgrim', 'wick', 'wick', 'bearer'],
  pines: ['vastling', 'pilgrim', 'vastling', 'cantor']
}

export function createExpedition({ s, map, tell, send, mend, hurt, wound, ring, blast, strikeBrand, intercept, options }) {
  const pools = map.pools.map(([x, z, w, d, a]) => ({ x, z, w, d, c: Math.cos(a), s: Math.sin(a) }))
  const hazard = point => pools.some(pool => inside(point, pool))
  const rewards = createRewards(s, map, tell, p => map.id === 'caldera' && hazard(p))
  let field, journey, op, q, targets, elapsed, nextBrand, reinforcement, pending, draftSite, patrol, pulse, captain
  const roll = () => (q = q * 16807 % 2147483647) / 2147483647
  const has = id => s.boons.includes(id)
  const at = () => field.active
  const held = kind => journey.path.some(a => a.id === kind)
  const raiding = kind => op.raid?.site === kind && !held(kind)
  const reserves = () => wave[map.id].map(kind =>
    kind === 'vastling' && held('hunt') || (kind === 'warder' || kind === 'bearer') && held('forge')
      ? 'pilgrim' : kind)
  function dispatch(text) {
    s.tale.say = { who: 'fleet', text, until: s.clock + 3.25 }
    tell('voice', { who: 'fleet' })
  }
  const alive = () => targets.filter(t => live(t.foe) && t.seed === t.foe.seed).map(t => t.foe)
  function receive(card) {
    if (has(card.id)) return
    s.boons.push(card.id)
    if (card.id === 'secondwind') s.dashes = 2
    journey.loadout.push(card)
    journey.earned = card.name
    tell('chosen', { id: card.id })
  }
  function offer(prompt, cards) {
    journey.prompt = prompt
    s.offer = cards
    tell('offer', { n: cards.length })
  }
  function available(exclude = []) {
    return deck.filter(b => !has(b.id) && !exclude.includes(b.id) && (
      b.needs ? b.needs.every(has) : !relics.includes(b) || b.starter || has(starter(b.family).id)
    ))
  }
  // The first card belongs to the site. Scouting, fighting and calling
  // support never roll it away. Only taking a boon can change its pairing.
  function scout() {
    const spare = available()
    field.sites.forEach((site, index) => {
      const drop = s.rewards.find(o => o.siteId === site.id)
      if (site.status !== 'open' && !drop) return
      // A deferred reward keeps the promised card unless another pickup
      // already supplied it. Update pairing hints as the build evolves.
      if (drop && !has(site.prize.id)) {
        drop.prize = site.prize = synergy(spare.find(b => b.id === site.prize.id), deck, has)
        return
      }
      const family = spare.filter(b => b.family === families[site.kind])
      const pool = family.length ? family : spare
      const seed = (op.seed + 5237 * (index + 1)) * 16807 % 2147483647
      const gift = pool.find(b => b.needs) || pool.find(b => synergy(b, deck, has).unlock)
        || pool[Math.floor(seed * pool.length / 2147483647)]
      site.prize = synergy(gift, deck, has)
      if (drop) drop.prize = site.prize
    })
  }
  function draft(exclude = []) {
    const cards = [], spare = available(exclude)
    function pick(...priorities) {
      for (const match of [...priorities, () => true]) {
        const choices = spare.filter(b => !cards.includes(b) && match(b))
        if (!choices.length) continue
        const b = choices[Math.floor(roll() * choices.length)]
        cards.push(b)
        return
      }
    }
    pick(b => b.id === draftSite.prize?.id, b => b.family === families[draftSite.kind])
    pick(b => b.name === journey.unlock, b => b.needs, b => first.some(a => has(a.id) && b.family === a.family))
    pick(b => spellBoons.includes(b) && synergy(b, deck, has).unlock, b => fieldBoons.includes(b), b => b.starter)
    offer('reward', cards.map(b => synergy(b, deck, has)))
  }
  function redraw() {
    if (!s.offer || journey.prompt !== 'reward' || !journey.redraws) return false
    journey.redraws--
    draft(s.offer.map(b => b.id))
    return true
  }
  function collect() {
    const drop = rewards.take()
    if (!drop) return false
    draftSite = field.sites.find(site => site.id === drop.siteId)
    if (field.pin === drop.id) field.pin = null
    journey.echo = drop.echo
    journey.warning = drop.warning
    draft()
    return true
  }
  function choose(i) {
    const card = s.offer?.[i]
    if (!card || s.over) return false
    s.offer = null
    journey.prompt = null
    receive(card)
    journey.unlock = card.unlock
    scout()
    s.grace = Math.max(s.grace, 1.2)
    if (!journey.cleared && !field.started) {
      field.started = true
      dispatch(op.raid?.tactic || report[map.id][op.seed % 2])
      // A sentry patrol is already crossing the road ahead of the player.
      group({ x: s.x, z: s.z - 11 }, [wave[map.id][0], 'pilgrim', 'pilgrim'], 3.5, true)
    } else if (draftSite) dispatch(draftSite.id === op.raid?.site ? op.raid.name + ' has broken. The road is ours.' : fieldNotes[draftSite.kind])
    navigate()
    return true
  }
  function begin() {
    const settings = options()
    op = settings.deployment ?? planOperation(initialWar(), map.id, settings.seed || 7)
    if (op.frontId !== map.id) throw new Error('Deployment and landscape do not match')
    q = op.seed
    targets = []
    pending = []
    rewards.reset()
    draftSite = captain = null
    pulse = elapsed = 0
    patrol = 6
    field = s.field = {
      id: map.id, name: map.name, suit: settings.class || 'warden', deployment: op,
      sites: map.sites.map(place => ({
        ...place, status: 'open',
        pads: place.pads?.map(p => ({ ...p, lit: false, progress: 0 }))
      })),
      active: null, pin: null, waypoint: null, caches: map.caches.map((c, i) => ({ ...c, label: 'ABCD'[i], taken: false })),
      exit: { ...map.exit, id: 'exit', name: 'Evacuation', open: false, progress: 0, hot: false, bounty: false },
      blockade: null, sanctuary: op.dawn?.id === 'refuge',
      signals: op.dawn?.id === 'road' ? 3 : 1, strikes: [], started: false, terrain: '', pace: 1, grip: 1
    }
    journey = s.journey = {
      seed: op.seed, path: [], seals: [], names: [], loadout: [], cleared: 0,
      trial: '', redraws: op.dawn?.id === 'road' ? 2 : 1, prompt: null, brand: null, warning: '', echo: '', earned: ''
    }
    s.turn = { add: op.threat >= 4 ? 1 : 0, cap: 2 }
    s.laws = rulesOf({ steady: settings.steady, slow: settings.slow, falls: settings.falls })
    s.laws.harmIn *= .94 + (op.threat - 1) * .07
    s.tale = { phase: 'fight', watch: 1, lamps: 0, snuffed: [], layers: 3, deeds: [], answered: 0, half: 0 }
    Object.assign(s, { x: map.start[0], z: map.start[1], stage: 1, stages: map.sites.length, stageClock: 0, boons: [], lull: 2.2, boss: null })
    if (op.support) receive(boons.find(b => b.id === op.support))
    if (op.reinforced) s.furnace = 1
    journey.echo = [op.support && 'Fleet support · ' + support[op.support], op.reinforced && 'Furnace full'].filter(Boolean).join('   •   ') ||
      (op.chapter === 1 ? 'Secure three sites, then reach evacuation.' : op.order.line)
    if (op.raid) journey.echo = op.raid.name + '   ·   ' + op.raid.objective + ' commands the raid.'
    if (op.dawn) journey.echo = op.dawn.name + '   ·   ' + op.dawn.line
    navigate()
    offer('starter', first.map(card => {
      const pair = spellFusions.find(b => b.needs.includes(card.id))
      const spell = spellBoons.find(b => pair.needs.includes(b.id))
      const site = field.sites.find(site => families[site.kind] === spell.family)
      return { ...card, combo: site.name + ' · ' + spell.name + ' → ' + pair.name }
    }))
  }

  // A pin is a suggestion. Walking into a different encounter accepts it.
  function waypoints() {
    return [...field.sites.filter(site => site.status === 'open'),
      ...field.caches.filter(c => !c.taken), ...field.exit.open ? [field.exit] : [], ...s.rewards]
  }
  // Follow the fleet's order without taking control away from an explicit
  // pin. Prefer a short detour for supplies to a second trip across the map.
  function suggested() {
    const { exit, sites, caches, waypoint } = field
    if (!exit.hot && s.reward && reach(s, s.reward) < 16) return s.reward
    const open = sites.filter(a => a.status === 'open')
    const target = exit.open && !(op.chapter === 3 && open.length) ? exit : nearest(s, open)
    if (op.chapter !== 2 || !journey.cleared || exit.hot) return target
    const count = caches.filter(c => c.taken).length
    if (count + op.order.progress >= op.order.target) return target
    if (waypoint?.label && !waypoint.taken) return waypoint
    const spare = caches.filter(c => !c.taken)
    const cost = c => reach(s, c) + reach(c, target)
    const next = spare.sort((a,b) => cost(a) - cost(b))[0]
    return next && (cost(next) - reach(s, target) <= 20 || exit.open && !count) ? next : target
  }
  function navigate() {
    if (at()) return
    const { exit, sites } = field
    const next = (field.pin && waypoints().find(p => p.id === field.pin)) || suggested()
    const distance = Math.round(reach(s, next))
    field.waypoint = next
    const extraction = next === exit
    const cache = !next.name
    const line = next.siteId ? 'Collect the golden medallion or come back for it later.'
      : !extraction && exit.open && reach(exit,s) <= rules.extraction ? 'Lift on standby. Mark Evacuation to leave.'
      : extraction ? exit.hot ? 'Return to the ring to finish extraction.' : journey.cleared < sites.length ? 'Enter the ring or press on for more boons.' : 'All sites secure. Hold the ring to leave.'
      : cache ? 'Recover armour, furnace fuel and a fleet signal.' : siteIntel[next.kind].tactic
    s.goal = {
      title: (cache ? 'Supply cache ' + next.label : next.name) + '  ·  ' + distance + ' m',
      line, type: 'hold', x: next.x, z: next.z, r: next.siteId ? rewardReach : extraction ? rules.extraction : cache ? rules.cache : rules.approach,
      progress: extraction ? exit.progress : Math.min(1, journey.cleared / (op.chapter === 3 ? sites.length : rules.required))
    }
  }
  function pin(id) {
    if (at() || s.offer || s.over || !waypoints().some(p => p.id === id)) return false
    field.pin = id
    navigate()
    return true
  }
  function cycle(direction) {
    const choices = waypoints()
    if (!choices.length || at()) return false
    const index = choices.indexOf(field.waypoint)
    return pin(choices[(index + direction + choices.length) % choices.length].id)
  }

  // Arrivals use real cover. Never send a patrol inside a wall, a body,
  // a live extraction circle, the player's sword reach or the burning slag.
  function spawn(kind, origin, radius, angle, ready, flags) {
    const k = kinds[kind], room = Math.max(k.girth, k.body * (flags?.size ?? 1) + 1.1)
    for (let i = 0; i < 16; i++) {
      const a = angle + i * 2.39996, d = radius + (i ? i * .44 : 0)
      const [x, z] = outside(map, origin.x + Math.cos(a) * d, origin.z + Math.sin(a) * d, room + .2)
      const pos = { x, z }
      if (Math.abs(x) > 84 || Math.abs(z) > 84 || reach(s, pos) < (ready ? 6 : 4.5) ||
          (field.exit.hot && reach(field.exit, pos) < 6) || map.id === 'caldera' && hazard(pos) ||
          s.foes.some(f => live(f) && reach(f, pos) < 1.75) || !clear(map, x, z, x, z, room)) continue
      const f = send(kind, pos)
      if (!f) return null
      Object.assign(f, {
        elite: false, mother: false, stout: false, vow: false, rush: false,
        snared: false, rise: ready ? 0 : 1, ...flags
      })
      if (flags?.hp) f.max = flags.hp
      if (f.mark) targets.push({ seed: f.seed, foe: f })
      return f
    }
    return null
  }
  function group(origin, list, radius, ready = false) {
    const phase = roll() * 6.28
    for (const [i, kind] of list.entries()) spawn(kind, origin, radius + roll() * 2, phase + i * 6.28 / list.length, ready)
  }
  function activate(site) {
    field.active = site
    field.pin = null
    field.waypoint = site
    site.status = 'active'
    elapsed = s.stageClock = 0
    s.stage = journey.cleared + 1
    s.turn.cap = Math.min(4, 2 + Math.floor((journey.cleared + op.threat - 1) / 2))
    s.turn.add = Number(op.threat + journey.cleared >= 4)
    targets = []
    nextBrand = site.kind === 'choir' ? 1.5 : 3.6
    reinforcement = 5
    const level = journey.cleared + op.threat
    pending = ({
      relay: [],
      hunt: [['vastling', { mother: true, size: 1.45, hp: 32 + level * 7, stout: true, rush: true }]],
      choir: [['cantor', { hp: 13 + level * 3 }], ['cantor', { hp: 13 + level * 3 }]],
      convoy: [['warder', { hp: 14 + level }], ['warder', { hp: 14 + level }]],
      forge: [['bearer', { vow: true, elite: true, size: 1.23, hp: 45 + 8 * level }]]
    })[site.kind]
    summon()
    // On later sites the enemy responds from positions left under its control.
    const guard = mixes[site.kind].map(kind => kind === 'warder' && held('forge') ? 'pilgrim' : kind)
    group(site, [...guard, ...reserves().slice(0, Math.max(0, level - 2))], 6.2)
    if ((journey.cleared >= 1 || raiding('hunt')) && site.kind !== 'hunt' && !held('hunt')) {
      group(site, raiding('hunt') ? ['vastling', 'vastling', 'vastling'] : ['vastling', 'vastling'], 9.5)
    }
    if ((journey.cleared >= 2 || raiding('forge')) && site.kind !== 'forge' && !held('forge')) {
      spawn('bearer', site, 8, roll() * Math.PI * 2, false, { elite: true, size: 1.15 })
      if (raiding('forge')) group(site, ['warder','warder'], 10)
    }
    s.tale.duet = site.kind === 'choir'
    tell('contact', { id: site.id, name: site.name, x: site.x, z: site.z })
  }
  // A full body pool delays the objective enemy, never counts it as a kill.
  function summon() {
    while (pending.length) {
      const [kind, flags] = pending[0]
      const f = spawn(kind, at(), 4.8, pending.length > 1 ? Math.PI : 0, false, { mark: true, ...flags })
      if (!f) break
      pending.shift()
    }
  }
  function claim(site) {
    site.status = 'cleared'
    field.active = field.pin = null
    journey.path.push({ id: site.id, name: site.name })
    s.tale.lamps = ++journey.cleared
    s.tale.duet = false
    journey.brand = null
    field.exit.open = journey.cleared >= rules.required
    if (site.kind === 'relay') field.signals += 2
    if (site.kind === 'convoy') journey.redraws++
    if (held('convoy')) mend(Math.round(s.full * .20))
    s.score += 350
    s.grace = Math.max(s.grace, 3.25)
    s.goal.progress = 1
    journey.echo = site.name + '   ·   ' + siteIntel[site.kind].benefit
    journey.warning = journey.cleared === 3 ? 'Evacuation open. Take all five to draw out ' + map.captain.name + '.' :
      journey.cleared === 5 ? map.captain.name + ' will contest the lift. Slay the captain for a bounty or hold the ring.' : ''
    if (journey.cleared === 3 && op.chapter === 3) journey.warning = 'Two sites remain for the last crossing. Mark Evacuation to withdraw early.'
    if (journey.cleared === 3 && op.chapter === 2) {
      const n = field.caches.filter(c => c.taken).length
      journey.warning = n ? 'Extract to deliver ' + n + (n === 1 ? ' cache.' : ' caches.') : 'Evacuation open. Collect supplies for the fleet before leaving.'
    }
    tell('silence', { title: site.name + ' secure', x: site.x, z: site.z })
    rewards.drop({ kind: 'boon', id: 'boon-' + site.id, siteId: site.id, name: 'Boon · ' + site.name,
      prize: site.prize, echo: journey.echo, warning: journey.warning })
    navigate()
    patrol = 6
  }
  function brand(dt, source) {
    if (!source || source.reel > 0 || source.gripped) { journey.brand = null; nextBrand = elapsed + 1; return }
    if (elapsed >= nextBrand && !journey.brand) {
      journey.brand = { x: s.x, z: s.z, r: 2.8, red: true, k: 0 }
      if (raiding('choir')) {
        // The line is locked at the warning. A sidestep takes the player
        // clear, a dash straight down the warning lane remains risky.
        const a = s.speed > 1 ? Math.atan2(s.vx, s.vz) : s.aim
        journey.brand.flanks = [-5.1, 5.1].map(d => ({
          x: s.x + d * Math.sin(a), z: s.z + d * Math.cos(a), r: 2.4, red: true, k: 0
        }))
      }
      tell('omen', { x: s.x, z: s.z })
    }
    const mark = journey.brand
    if (!mark) return
    mark.k += dt / (1.5 * s.laws.warn)
    if (mark.k < 1) {
      s.rings.push(mark)
      for (const side of mark.flanks ?? []) { side.k = mark.k; s.rings.push(side) }
    }
    else {
      journey.brand = null
      nextBrand = elapsed + 3
      strikeBrand(mark)
      for (const side of mark.flanks ?? []) if (s.clip !== 'death') strikeBrand(side)
    }
  }
  function fight(site, dt) {
    elapsed += dt
    summon()
    const targets = alive()
    let line = siteIntel[site.kind].tactic
    let goal = nearest(s, targets) || site
    let progress = 0, done = false, radius = 1.8
    if (site.kind === 'choir') brand(dt, targets[0])
    else if ((journey.cleared || raiding('choir')) && !held('choir')) brand(dt, site)
    if (s.clip === 'death') return
    if (site.kind === 'relay') {
      for (const pad of site.pads) {
        if (pad.lit || reach(s, pad) > rules.pad) continue
        pad.progress = Math.min(1, pad.progress + (s.clip === 'charge' ? 1 : dt / .68))
        if (pad.progress >= 1) {
          pad.lit = true
          tell('toll', { x: pad.x, z: pad.z, radius: 5 })
          ring(pad.x, pad.z, 5, 8, 'relay', 12)
        }
      }
      goal = nearest(s, site.pads.filter(p => !p.lit)) || site
      radius = rules.pad
      progress = (site.pads[0].progress + site.pads[1].progress) / 2
      done = progress >= 1
    } else {
      const convoy = site.kind === 'convoy'
      const left = (convoy ? targets.filter(f => !f.bare) : targets)
      if (convoy) {
        for (const f of targets) if (f.bare) f.mark = false
        goal = nearest(s, left) || site
        line = left.length ? 'Cleave the guards’ shields or kill both guards.' : 'The way is clear. Reach the convoy.'
        radius = 3.2
      }
      const count = convoy || site.kind === 'choir' ? 2 : 1
      done = !pending.length && !left.length && (!convoy || reach(s, site) < radius)
      progress = 1 - (pending.length + left.reduce((sum, f) => sum + Math.max(0, f.hp / f.max), 0)) / count
      if (convoy) progress *= .85
      if (goal.reel > 0 && goal.vow) line = goal.hp <= 1 ? 'Finish the keeper with Strike or a dash cut.'
        : 'The keeper is open. Strike to break armour.'
      else if (goal.reel > 0 && goal.stout && goal.hp > goal.max * .3) line = 'Strike up close to break armour.'
      else if (goal.reel > 0) line = 'Get close. Tap Strike to execute.'
      else if (site.kind === 'forge' && goal.hp <= 1) line = 'Only an execution can finish the keeper. Strike up close.'
    }
    s.goal = { type: goal.kind && goal !== site ? 'slay' : 'hold', title: site.name, line, progress, x: goal.x, z: goal.z, r: radius }
    field.waypoint = goal
    if (done) return claim(site)
    if (elapsed >= reinforcement && s.foes.filter(live).length < 8 && reach(site, s) < 26) {
      reinforcement = elapsed + 7
      group(site, reserves().slice(0, 2 + (op.threat >= 3 ? 1 : 0)), 10)
    }
  }

  function loot(cache) {
    cache.taken = true
    if (field.pin === cache.id) field.pin = null
    field.signals++
    mend(Math.round(s.full * .22))
    s.furnace = Math.min(1, s.furnace + .4)
    s.score += 180
    tell('supply', { x: cache.x, z: cache.z })
  }

  function signal() {
    if (!field.signals || field.strikes.length || s.clip === 'death' || s.over || s.offer) return false
    const dx = -Math.sin(s.aim), dz = -Math.cos(s.aim)
    let distance = 8, best = 0
    // Aim the centre on the best target in a loose cone. Shells fall from
    // above, but aiming through a wall should never waste a signal.
    for (const f of s.foes) {
      if (f.out || f.gripped || f.bound) continue
      const x = f.x - s.x, z = f.z - s.z, d = x * dx + z * dz
      const score = (f.mark ? 2 : 1) - .08 * Math.abs(d - 9)
      if (d > 0 && d < 22 && Math.abs(x * dz - z * dx) < 3 && score > best && clear(map, s.x, s.z, f.x, f.z)) {
        best = score
        distance = Math.max(2, d)
      }
    }
    field.signals--
    for (const [i, offset] of (has('broadside') ? [-4, 0, 4] : [0]).entries()) {
      let d = Math.max(1, distance + offset)
      while (d > 1 && !clear(map, s.x, s.z, s.x + d * dx, s.z + d * dz)) d -= .5
      const x = Math.max(-85, Math.min(85, s.x + d * dx)), z = Math.max(-85, Math.min(85, s.z + d * dz))
      field.strikes.push({ x, z, r: 4.6, k: 0, life: .88 + i * .18, from: gunshipAt(s.clock + i * .18), red: false })
    }
    tell('signal', { x: s.x, z: s.z })
    return true
  }
  function supportRound({ x, z, r }) {
    const inside = f => !f.out && !f.bound && !f.gripped && Math.hypot(f.x - x, f.z - z) < r + kinds[f.kind].body
    if (op.ship === 'shoals') {
      if (!s.foes.some(inside)) return
      s.dashes = Math.min(has('secondwind') ? 2 : 1, s.dashes + 1)
      s.stale = 0
      tell('defuse', { x: s.x, z: s.z, radius: 2.8, n: 1 })
    } else if (op.ship === 'caldera') {
      s.fires.push({ x, z, r: r * .88, age: 0 })
    } else if (op.ship === 'pines') {
      const caught = []
      for (const f of s.foes) if (inside(f)) {
        f.daze = Math.max(f.daze, 2)
        f.move = null
        f.mx = f.mz = 0
        caught.push({ x: f.x, y: kinds[f.kind].tall * f.size, z: f.z })
      }
      tell('coldfront', { x, y: .35, z, radius: r, caught })
    }
    tell('salvo', { x, z, ship: op.ship })
  }
  function barrage(dt) {
    for (const shell of field.strikes) {
      shell.k += dt / shell.life
      if (shell.k < 1) { s.rings.push(shell); continue }
      blast(shell.x, shell.z, shell.r)
      if (op.ship) supportRound(shell)
      ring(shell.x, shell.z, shell.r, 19, 'barrage', 14)
    }
    field.strikes = field.strikes.filter(o => o.k < 1)
  }
  function surface(dt) {
    const contact = hazard(s)
    field.pace = contact && map.id === 'pines' ? 1.38 : 1
    field.grip = contact && map.id === 'pines' ? .42 : 1
    field.terrain = contact ? { shoals: 'Seawater · cooling', caldera: 'Slag · keep moving', pines: 'Ice · glide' }[map.id] : ''
    if (contact && map.id === 'shoals' && s.arms) {
      s.arms.heat = s.heat = Math.max(0, s.arms.heat - dt * .6)
      if (s.heat < .35) s.arms.locked = s.locked = false
    }
    if (map.id !== 'caldera' || (pulse -= dt) > 0) return
    pulse = .68
    if (contact && s.speed < 4 && s.clip !== 'charge') wound(5, s.x, s.z, 0, 'slag')
    if (s.clip === 'death') return
    for (const f of s.foes) if (!f.out && hazard(f)) hurt(f, 5, 'fire')
  }

  // A full sweep draws the regional commander. The lift always runs on
  // time. Pursuing the bounty beyond it risks the hold and the whole run.
  function challenge(exit) {
    if (captain || journey.cleared !== field.sites.length) return
    const { kind, hp, size, escort, name } = map.captain
    const foe = spawn(kind, exit, 8.2, roll() * 6.28, false, {
      mark: true, elite: true, stout: true, size, rush: true, hp: hp + op.threat * 4
    })
    if (!foe) return
    captain = { foe, seed: foe.seed }
    exit.captain = { name, life: 1, reward: controlGain(op, 5, true) - controlGain(op, 5) }
    group(exit, escort, 12)
    tell('omen', { x: foe.x, z: foe.z })
    if (op.chapter !== 3) dispatch(name + ' is here. Stay in the ring or take the bounty.')
  }
  function updateCaptain() {
    if (!captain || field.exit.bounty) return
    const exit = field.exit, f = captain.foe
    const alive = !f.out && captain.seed === f.seed
    exit.captain.life = alive ? Math.max(0, f.hp) / f.max : 0
    if (alive) return
    exit.bounty = true
    s.score += 900
    s.furnace = 1
    tell('toll', { x: exit.x, z: exit.z, radius: rules.extraction })
    dispatch('Their captain is down. Bring it home.')
  }
  // The crossing offers two chances to return a shell. Lock the target
  // at launch so a runner can draw the blast through the surrounding pack.
  function blockade() {
    const b = field.blockade
    if (b.hitAt != null) return
    if (b.returning) {
      if (s.clock >= b.returning.due) {
        b.hitAt = s.clock
        b.returning = null
        s.score += 1200
        s.furnace = 1
        dispatch('Black Keel is burning. The sea road is clear!')
        tell('blockade', { x: b.x, z: b.z })
      }
      return
    }
    if (!b.shot || s.clock < b.shot.due) return
    const shot = b.shot
    b.shot = null
    if (intercept(shot)) {
      const due = s.clock + .69
      b.returning = { from: { x: s.x, y: 1.25, z: s.z }, to: keelAt(b, due), start: s.clock, due }
    } else b.blast = { ...shot, at: s.clock }
  }
  function crossing(exit) {
    if (op.chapter !== 3 || journey.cleared !== field.sites.length) return
    if (!field.blockade) s.tale.say = null
    const b = field.blockade ??= {
      x: exit.x, z: exit.z, start: s.clock, bearing: s.aim, fired: 0, shot: null, hitAt: null, returning: null
    }
    if (b.hitAt != null || b.returning || b.shot || b.fired >= 2) return
    const life = 1.55 * s.laws.warn
    // Credit already earned in the lift is never reset or held back.
    if (exit.progress * rules.hold < .9 + b.fired * 3.65 || (1 - exit.progress) * rules.hold < life + .75) return
    b.fired++
    b.shot = { x: s.x, y: .22, z: s.z, r: 3.8, start: s.clock, due: s.clock + life, from: keelAt(b, s.clock) }
    tell('omen', { x: s.x, z: s.z })
  }
  function evacuate(dt) {
    const exit = field.exit
    challenge(exit)
    crossing(exit)
    if (!exit.hot) {
      exit.hot = true
      exit.alarm = 0
      s.stage = Math.min(5, journey.cleared + 1)
      s.turn.cap = 4
      group(exit, [...reserves(), 'wick', 'pilgrim', 'pilgrim'], 10)
      if (!held('forge')) spawn('bearer', exit, 8, roll() * 6.28, false, { size: 1.25, elite: true })
      if (!held('hunt')) group(exit, ['vastling', 'vastling', 'vastling'], 12)
      tell('lift', { x: exit.x, z: exit.z })
      exit.reinforcement = 2.6
    }
    if (!held('choir')) {
      elapsed = exit.alarm += dt
      nextBrand = exit.nextBrand ?? 1.4
      brand(dt, exit)
      exit.nextBrand = nextBrand
      if (s.clip === 'death') return
    }
    field.waypoint = exit
    exit.progress = Math.min(1, exit.progress + dt / rules.hold)
    const seconds = Math.ceil((1 - exit.progress) * rules.hold)
    const line = exit.bounty ? 'Bounty secured. Hold to extract.' : exit.captain
      ? exit.captain.name + '  ' + Math.ceil(100 * exit.captain.life) + '%  ·  ' +
        (exit.captain.reward ? '+' + exit.captain.reward + '% control for the kill' : '900 points for the kill')
      : 'Stay inside to escape with your supplies.'
    s.goal = { type: 'hold', title: 'Hold the ring  ·  ' + seconds + ' s', line, progress: exit.progress, x: exit.x, z: exit.z, r: rules.extraction }
    if ((exit.reinforcement -= dt) <= 0) {
      exit.reinforcement = 2.5
      group(exit, [...reserves(), ...(op.threat >= 3 && !held('hunt') ? ['vastling'] : [])], 9)
    }
    if (exit.progress < 1) return
    s.rank = rankOf(s)
    s.over = 'won'
    tell('won', { x: exit.x, z: exit.z })
  }
  function rescue() {
    if (!field.sanctuary) return
    field.sanctuary = false
    s.health = Math.ceil(.35 * s.full)
    s.grace = 2
    s.furnace = 1
    s.stale = 0
    s.dashes = has('secondwind') ? 2 : 1
    s.ready = 0
    tell('sanctuary', { x: s.x, z: s.z })
    dispatch('The people you sheltered pulled you clear. Your furnace is ready.')
  }
  function step(dt) {
    if (s.offer || s.over) return
    s.stageClock += dt
    if (s.tale.say && s.clock >= s.tale.say.until) s.tale.say = null
    rewards.step(dt)
    surface(dt)
    if (s.clip === 'death') return
    for (const cache of field.caches) if (!cache.taken && reach(s, cache) <= rules.cache) loot(cache)
    if (field.strikes.length) barrage(dt)
    if (field.blockade) {
      blockade()
      if (s.clip === 'death') return
    }
    updateCaptain()
    if (at() && reach(s, at()) > 34 && !s.victim) {
      // Breaking contact leaves the survivors in pursuit. They cease to
      // count as targets if this site is approached a second time.
      for (const f of alive()) f.mark = f.vow = f.elite = f.mother = f.stout = false
      const site = at()
      site.status = 'open'
      for (const pad of site.pads ?? []) { pad.lit = false; pad.progress = 0 }
      targets = []
      pending = []
      field.active = journey.brand = null
      s.tale.duet = false
      tell('withdrew', { name: site.name })
    }
    if (!at()) {
      if (field.exit.open && reach(s, field.exit) <= rules.extraction) {
        // Crossing the lift on a route to a different objective must not
        // hijack navigation. Unpinned travellers can stop here to withdraw.
        const depart = field.pin ? field.pin === 'exit' : field.waypoint === field.exit || s.speed < 1
        if (depart) return evacuate(dt)
      }
      if (field.exit.hot) journey.brand = null
      const site = field.sites.find(o => o.status === 'open' && reach(s, o) <= rules.approach)
      if (site) activate(site)
    }
    if (at()) return fight(at(), dt)
    // On the march, patrols cross the route from alternating sides. Holding
    // ground in an empty stretch never becomes an endless survival wave.
    navigate()
    const next = field.waypoint
    if ((patrol -= dt) <= 0 && s.speed > 1.5 && s.foes.filter(live).length < 4 && reach(s, next) > 20) {
      const direction = Math.atan2(next.z - s.z, next.x - s.x) + (roll() < .5 ? -.62 : .62)
      group({ x: s.x + 14 * Math.cos(direction), z: s.z + 14 * Math.sin(direction) }, reserves().slice(0, 2 + op.threat % 2), 3)
      if (raiding('hunt')) {
        // A second pair cuts in from the blind side, not the road ahead.
        for (const side of [-1, 1]) spawn('vastling', s, 11, direction + side * 1.72, true, { rush: true })
      }
      patrol = 7 + roll() * 3
    }
  }
  return {
    begin, step, choose, collect, redraw, signal, pin, cycle, rescue,
    mercy: () => s.health < s.full * .35 ? .85 : .34,
    left: () => at() ? pending.length + alive().length : 0,
    call: list => group(s, list, 10)
  }
}
