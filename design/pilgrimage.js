// A journey is a row of promises. Pick the ground and the boon together,
// earn it by clearing that room. Every debt is settled before the next fork.
// Only the names in the register travel between runs.
import { rooms } from './rooms.js'
import { frontOf } from './fronts.js'
import { dawnOrders, minsterGain } from './war.js'
import { fusions, relics, spellBoons, spellFusions, synergy } from './powers.js'

export const register = {
  yard: { name: 'Nera', trade: 'Gatekeeper', gift: 'secondwind', line: 'I let them in. The Prior struck us from the roll.' },
  garden: { name: 'Ivo', trade: 'Gravedigger', gift: 'reaper', line: 'I dug five graves. We put our coats in them.' },
  court: { name: 'Senn', trade: 'Smith', gift: 'blowback', line: 'I barred the crypt from the inside. We were awake.' },
  choir: { name: 'Meret', trade: 'Bell founder', gift: 'riposte', line: 'We rang for help. He called it a funeral.' },
  crossing: { name: 'Ansel', trade: 'Lamplighter', gift: 'stokehold', line: 'There are children down here. Keep the lamps lit.' }
}
export const knownNames = names => Object.keys(register).filter(k => Array.isArray(names) && names.includes(k))
// After a defeat, take a different way in to follow the next missing voice.
// A dated challenge always uses the same opening for everyone.
export function firstLead(names) {
  const roomId = Object.keys(register).find(id => !names.includes(id)) ?? 'yard'
  const task = { yard: 'sweep', garden: 'mother', court: 'seals', choir: 'singers', crossing: 'singers' }[roomId]
  return { roomId, task }
}
export const trials = {
  dash: { name: 'Bellfall', title: 'Run the seals', roomId: 'court', task: 'seals', kit: ['bellfall', 'secondwind'], line: 'Dash through both seals. Pull guards into the shockwave.' },
  blade: { name: 'Requiem', title: 'The killing choir', roomId: 'yard', task: 'sweep', kit: ['requiem', 'choir'], line: 'Cut into the front rank. Each ghost sword can start another.' },
  gun: { name: 'Stormglass', title: 'Break the duet', roomId: 'crossing', task: 'singers', kit: ['stormglass', 'fork'], line: 'Shoot through the crowd. Chain lightning to both singers.' }
}
const testOrder = Object.keys(trials)
export const nextTrial = id => testOrder[(testOrder.indexOf(id) + 1) % testOrder.length]
const trialMeasures = {
  dash: ['undertow', 'pulls'],
  blade: ['swordhit', 'ghost sword hits'],
  gun: ['stormglass', 'lightning hits']
}
// The decision at dawn lives in the register with the rescued names.
// It changes the opening battlefield on the next night. A shared night
// always opens in the yard, so its map is independent of the ledger.
export const legacies = [
  { id: 'road', roomId: 'crossing', task: 'singers', family: 'gun', kind: 'North road',
    name: 'Take them home', line: 'Carry the living past the ruined towers.', prize: 'Crossing',
    effect: 'Hunt two singers with a full furnace.', bonus: 'Open the road',
    after: 'We can see our houses from here.', end: 'That smoke is a kitchen fire.' },
  { id: 'refuge', roomId: 'garden', task: 'mother', family: 'blade', kind: 'Sanctuary',
    name: 'Build a refuge', line: 'Make a home for those still arriving.', prize: 'Bone Garden',
    effect: 'Hunt the pack mother with a full furnace.', bonus: 'Defend the garden',
    after: 'We brought a seed from every home.', end: 'Help me plant the first one.' }
]
const summons = {
  singers: 'cantor', seals: 'wick', mother: 'vastling', duel: 'warder',
  escort: 'bearer', judgement: 'bearer'
}
const titles = { cantor: 'singers', warder: 'warders', wick: 'wicks', vastling: 'hounds', bearer: 'giants' }
// A room has one finite company. Its reinforcements, if any, are already
// waiting at the far end. A player can pick them off before they join in.
const tasks = {
  sweep: { kind: 'Vanguard', formation: 'pincer', line: 'Break the front line. Clear the yard.', done: 'The line breaks' },
  singers: { kind: 'Crossfire', formation: 'screen', line: 'Silence both singers to scatter the guard.', done: 'The singing stops' },
  seals: { kind: 'Seals', line: 'Dash through both seals or stand in them.', done: 'The seals break' },
  mother: { kind: 'Hunt', line: 'Kill the marked mother to scatter her pack.', done: 'The pack scatters' },
  escort: { kind: 'Escort', formation: 'screen', line: 'Break two shields to expose the giant.', done: 'The giant falls' },
  duel: { kind: 'Duel', formation: 'screen', line: 'Execute both wardens when they glow.', done: 'The oath is broken' },
  judgement: { kind: 'Judgement', formation: 'pincer', line: 'Stagger the bell keeper. Finish him by hand.', done: 'The bell falls silent' },
  prior: { kind: 'The Prior', line: 'Stagger the Prior. Strike when he glows.', done: 'The Prior has fallen' }
}
const families = {
  dash: ['secondwind', 'cinderstep', 'ram'],
  blade: ['fullcircle', 'riposte', 'backdraft', 'pyre', 'trance', 'wake', 'reaper'],
  gun: ['piercing', 'blowback'],
  aid: ['stokehold', 'lastrites']
}
const rootOf = family => relics.find(b => b.family === family && b.starter)
const deckOf = boons => [...relics, ...fusions, ...boons.map(b => ({ ...b, family: Object.keys(families).find(f => families[f].includes(b.id)) ?? 'aid' }))]
const byDistance = (s, f) => Math.hypot(s.x - f.x, s.z - f.z)
const branch = (roomId, task, more = {}) => ({ id: roomId, roomId, name: rooms[roomId].name, task, ...tasks[task], ...more })

// Each draft has its own dice. A missed shot, a different approach or a
// checkpoint retry cannot change the doors or their prices.
function shuffled(items, seed) {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    seed = seed * 16807 % 2147483647
    const j = Math.floor(seed / 2147483647 * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}
export function createPilgrimage({ s, boons, seed, options, saved, tell, bring, mend, stagger, strikeBrand }) {
  const trial = Object.hasOwn(trials, options.trial) ? trials[options.trial] : null
  const contract = options.deployment?.mode === 'minster' ? options.deployment : null
  const captain = frontOf(contract?.frontId)?.captain
  const deck = deckOf(boons), get = id => deck.find(b => b.id === id)
  if (contract) deck.push(...spellBoons, ...spellFusions)
  const legacy = !trial && !options.dated && legacies.find(o => o.id === options.legacy)
  const entry = trial || legacy || firstLead(options.dated ? [] : knownNames(options.names))
  const j = s.journey = saved ?? {
    seed, path: [branch(entry.roomId, entry.task)],
    skipped: [], legacy: legacy?.id ?? '', fate: '', warning: '',
    names: trial ? [] : knownNames(options.names), loadout: [], trial: trial ? options.trial : '',
    prompt: null, echo: '', earned: '', seals: [], cleared: 0, risks: 0, redraws: 1
  }
  if (contract) {
    j.deployment = contract
    j.suit = options.class
    s.laws.harmIn *= 1 + .055 * (contract.threat - 1)
    if (contract.threat >= 3) s.laws.guards = true
  }
  const knows = id => s.boons.includes(id)
  function receive(b) {
    if (!b || knows(b.id)) return
    s.boons.push(b.id)
    j.loadout.push(b)
    if (b.id === 'secondwind') s.dashes = 2
    tell('chosen', { id: b.id })
  }
  const allowed = b => s.laws.gun || b.family !== 'gun'
  if (!saved) {
    if (contract?.support) receive(get(contract.support))
    if (trial) trial.kit.forEach(id => receive(get(id)))
    else if (!options.dated && j.names.includes(options.keepsake)) {
      const gift = get(register[options.keepsake].gift)
      if (allowed(gift)) receive(gift)
    }
  }
  const here = () => j.path.at(-1)
  const roll = (items, salt) => shuffled(items, (j.seed + 7919 * s.stage + salt) % 2147483646 + 1)
  function hand(exclude = []) {
    const powered = b => {
      if (b.needs) return b.needs.every(knows)
      return !relics.includes(b) || b.starter || knows(rootOf(b.family).id)
    }
    const pool = roll(deck.filter(b => allowed(b) && powered(b) && !knows(b.id) && !exclude.includes(b.id)), 443)
    const roots = j.loadout.filter(b => b.starter)
    const familiar = b => roots.some(root => root.family === b.family)
    const upgrade = b => relics.includes(b) && !b.starter
    // Every fork offers a way to go deeper or branch out. The first
    // safe route always shows a second power, so a hybrid is within reach.
    const picks = []
    function take(...filters) {
      for (const filter of [...filters, () => true]) {
        const b = pool.find(b => filter(b) && !picks.includes(b))
        if (b) { picks.push(b); return }
      }
    }
    const compatible = b => contract && spellBoons.includes(b) && spellFusions.some(o => o.needs.includes(b.id) && o.needs.some(knows))
    const spell = b => contract && spellBoons.includes(b)
    take(b => b.needs, upgrade, familiar)
    if (contract && [2, 4].includes(s.stage)) take(compatible, spell, b => !familiar(b))
    else take(b => b.starter && [1, 3, 5].includes(s.stage), b => !familiar(b), upgrade)
    take(b => b.family === 'aid' && s.health < s.full * .55, compatible, spell, familiar, b => b.starter)
    return picks.map(b => {
      const paired = synergy(b, deck, knows)
      if (paired.combo) return paired
      const root = roots.find(r => r.family === b.family)
      return root ? { ...b, combo: 'Pairs with ' + root.name } : b
    })
  }
  function forks(exclude) {
    const n = s.stage + 1
    const used = j.path.map(o => o.roomId), fights = j.path.map(o => o.task)
    const choices = roll(Object.keys(register).filter(k => k !== here().roomId), 607)
    choices.sort((a, b) => used.lastIndexOf(a) - used.lastIndexOf(b))
    const jobs = n === 6 ? ['duel', 'escort', 'judgement'].filter(t => t !== here().task)
      : n === 2 ? ['seals', 'singers', 'mother']
        : ['seals', 'singers', 'mother', 'escort', 'duel']
    // No immediate repeats. Until the approach to the Prior every new deal
    // favours objectives the player hasn't seen this run.
    const order = roll(jobs, 151).sort((a, b) => fights.lastIndexOf(a) - fights.lastIndexOf(b))
    if (n === 6) { order[0] = order.find(t => t !== 'judgement'); order[1] = 'judgement' }
    const gifts = hand(exclude)
    return choices.slice(0, 2).map((roomId, i) => {
      const risk = i === 1, b = gifts[risk ? 0 : 1]
      const task = order[i]
      const line = task === 'seals' ? 'Break both seals. Slay their keeper.' : tasks[task].line
      const duel = task === 'judgement' && captain
      const bounty = duel ? minsterGain(contract, true) - minsterGain(contract) : 0
      const supply = contract?.chapter === 2 && j.risks < 3
      const extra = [supply && '+1 supply', bounty && '+' + bounty + '%'].filter(Boolean)
      const bonus = !risk ? 'Repair 20 armour' : 'Fill furnace' + (extra.length ? ' · ' + extra.join(' · ') + ' on victory' : '')
      return branch(roomId, task, { line, risk, family: b.family, boon: b.id, prize: b.name, bonus,
        effect: b.line, combo: b.combo, unlock: b.unlock, fusion: !!b.needs, unfound: !trial && !j.names.includes(roomId),
        ...(duel ? { captain: duel.kind, kind: 'Bounty', line: 'Stagger ' + duel.name + '. Execute at close range.' } : {}) })
    })
  }
  function offer(prompt, cards) { j.prompt = prompt; s.offer = cards; tell('offer', { n: cards.length }) }
  // One free redraw per night. The right-hand fight still has the extra
  // enemies and the same skipped road will still come back at the altar.
  function redraw() {
    if (!j.redraws || !['route', 'reward'].includes(j.prompt) || !s.offer) return false
    const old = s.offer.map(o => o.boon ?? o.id)
    const cards = j.prompt === 'route' ? forks(old) : hand(old)
    if (cards.length !== old.length) return false
    j.redraws--
    offer(j.prompt, cards)
    return true
  }
  function starter() {
    const picks = relics.filter(b => b.starter && allowed(b))
    if (!s.laws.gun) picks.push(get('backdraft'))
    offer('starter', picks)
  }
  function choose(i, fight, sunrise) {
    const o = s.offer?.[i]
    if (!o) return false
    const prompt = j.prompt, rejected = s.offer[1 - i]
    j.prompt = null
    s.offer = null
    if (prompt === 'starter') receive(o)
    if (prompt === 'reward') {
      receive(o)
      if (s.stage === 6) { j.path.push(branch('altar', 'prior')); fight(7) }
      else offer('route', forks())
    }
    if (prompt === 'route') {
      j.skipped.push(rejected.captain ?? summons[rejected.task])
      j.path.push(o)
      fight(s.stage + 1)
    }
    if (prompt === 'fate') {
      j.fate = o.id
      j.echo = ''
      sunrise(o)
    }
    return true
  }
  function cleared() {
    const { roomId, boon } = here()
    j.cleared = s.stage
    if (here().captain && !j.bounty) {
      j.bounty = true
      s.score = (s.score ?? 0) + 900
    }
    j.brand = null
    j.landmark = null
    if (s.stage === 7) { j.seals = []; return }
    const person = register[roomId]
    j.echo = ''
    if (trial && s.stage === 1) {
      const label = trialMeasures[j.trial][1]
      j.echo = trial.name + '  ·  ' + (j.hits ?? 0) + ' ' + (j.hits === 1 ? label.slice(0, -1) : label) + '  ·  ' + s.stageClock.toFixed(1) + 's'
      tell('trialClear', { id: j.trial, hits: j.hits ?? 0, time: s.stageClock })
    }
    if (!trial && !j.names.includes(roomId)) {
      j.names.push(roomId)
      j.echo = person.name + '  ·  “' + person.line + '”'
      tell('found', { roomId, name: person.name })
    }
    if (boon) j.earned = get(boon).name
  }
  function draw() {
    const { boon, risk } = here()
    if (boon && !knows(boon)) {
      receive(get(boon))
      if (risk) { s.furnace = 1; j.risks++ }
      else mend(20)
    }
    if (s.stage === 6) {
      const company = [...new Set(j.skipped.map(k => titles[k]))]
      j.warning = 'From the roads you passed over, the Prior calls ' + new Intl.ListFormat('en').format(company) + '.'
    }
    if ([3, 6].includes(s.stage)) offer('reward', hand())
    else offer('route', forks())
  }
  function fate() {
    if (trial || j.names.length !== Object.keys(register).length) return false
    j.echo = 'Five voices answer when you read the roll.'
    offer('fate', contract ? legacies.map(o => ({
      ...o, effect: 'Next field mission · ' + dawnOrders[o.id].line, bonus: o.effect
    })) : legacies)
    return true
  }
  // The unwatched roads empty into the altar. The first two calls bring
  // two skipped enemies each. The last brings the survivor of the final fork.
  function call(phase) {
    const at = (phase - 1) * 2
    if (s.boss && !trial) {
      // A person actually found on this route answers each call. Their
      // bell is across the hall. Reaching it buys a window for an execution.
      const district = j.path[at]?.roomId, voice = register[district]
      if (voice && j.names.includes(district)) {
        const [x, z] = rooms.altar.sites[Number(s.x <= 0)]
        j.seals = [{ x, z, r: 1.9, progress: 0, phase, name: voice.name }]
        tell('knock', { x, z, i: phase, n: 3, how: 'under' })
      }
    }
    return [...j.skipped.slice(at, at + 2), 'pilgrim', 'pilgrim', ...(phase === 3 ? ['vastling'] : [])]
  }

  function answer(dt) {
    const o = j.seals[0], f = s.boss
    if (!o) return
    if (f.phase !== o.phase || f.out) {
      j.seals = []
      s.goal.line = tasks.prior.line
      return
    }
    Object.assign(s.goal, { x: o.x, z: o.z, r: o.r, line: o.name + ' calls. Cross the circle to stun the Prior.' })
    if (byDistance(o, s) > o.r) return
    o.progress += s.clip === 'charge' && s.time <= .34 ? 1 : dt / .4
    if (o.progress < 1) return
    j.seals = []
    s.goal.line = tasks.prior.line
    s.ready = 0; s.dashes = knows('secondwind') ? 2 : 1
    s.blasts.push({ x: o.x, z: o.z, age: 0, radius: 3.5 })
    tell('pound', { x: f.x, z: f.z })
    tell('undertow', { x: o.x, y: .3, z: o.z, to: { x: f.x, y: 2.2, z: f.z } })
    for (const foe of s.foes) {
      if (!foe.out && (foe === f || byDistance(o, foe) < 3.5)) stagger(foe, 3.6, 'bell')
    }
  }

  // Front ranks meet the player. A reserve stands watch at its
  // post until someone comes close, hits it or trips the room's trigger.
  let targets, reserves, guards, chief, stage, task, triggered, nextMark
  const up = folk => folk.filter(f => !f.out)
  const pointAt = f => { if (f) { s.goal.x = f.x; s.goal.z = f.z } }
  function plan(n) {
    // Visiting a room directly in a playtest uses a representative itinerary.
    // A live run already has exactly one entry per room, including on a retry.
    const tour = [null, ['court','seals'], ['garden','mother'], ['crossing','singers'],
      ['choir','escort'], ['yard','judgement'], ['altar','prior']]
    while (j.path.length < n) j.path.push(branch(...tour[j.path.length]))
    stage = n
    if (n === 1 && trial) j.hits = 0
    const room = rooms[here().roomId]
    j.landmark = room.landmark ?? null
    s.tale.ringing = 0
    task = here().task
    j.prompt = null
    j.earned = j.echo = j.warning = ''
    j.seals = []
    j.brand = null
    nextMark = 2.8
    targets = []; reserves = []; guards = []; chief = null; triggered = false
    ;[s.x, s.z] = room.start
    return { ...here(), title: room.name, type: task === 'seals' ? 'hold' : 'slay', task: 'company' }
  }
  function wake(f) {
    f.guard = null
    f.rush = true
    f.wait = Math.min(f.wait, .45)
    f.eager = 2
  }
  function release() {
    triggered = true
    for (const f of up(reserves)) wake(f)
  }
  function form() {
    const { roomId, risk } = here(), room = rooms[roomId]
    const free = [...room.spawns]
    const add = (kind, flags = {}) => {
      const { back, target, reserve, hp, ...role } = flags
      const [x, z] = back ? free.pop() : free.shift()
      const f = bring(kind, { x, z })
      const life = hp || f.hp
      Object.assign(f, { rise: 0, guard: null, bound: false, mark: !!target, max: life, hp: life, ...role })
      if (target) targets.push(f)
      if (reserve) { reserves.push(f); f.guard = { x, z, range: 4.5 } }
      return f
    }
    const rank = (n, reserve = false) => {
      for (let i = 0; i < n; i++) add(s.laws.pack && i % 2 ? 'vastling' : 'pilgrim', { leaper: i % 2 === 1, rush: !reserve && i < 2, reserve })
    }
    s.lull = stage === 1 ? 2.4 : 1
    if (stage === 7) {
      // With the whole register, the people below answer his last call.
      const known = options.dated ? new Set(j.path.slice(0, -1).map(o => o.roomId)).size : j.names.length
      if (known === Object.keys(register).length) s.tale.answered = 6
      return
    }
    switch (task) {
      case 'sweep':
        rank(5)
        rank(2, true)
        if (j.trial) { add('warder'); rank(2) }
        else add('pilgrim', { leaper: true })
        break
      case 'singers':
        rank(3)
        for (let i = 0; i < 2; i++) {
          const f = add('cantor', { target: true, hp: 15 + stage * 3, back: true })
          f.spot = [f.x, f.z]; f.stay = 4
        }
        if (stage > 1) add('warder')
        rank(2, true)
        s.tale.duet = true
        break
      case 'mother':
        for (let i = 0; i < 4; i++) add('vastling')
        chief = add('vastling', { target: true, mother: true, stout: true, size: 1.48, hp: 36 + stage * 5 })
        for (let i = 0; i < 2; i++) add('vastling', { reserve: true, back: true })
        break
      case 'seals':
        if (stage > 1) chief = add('bearer', { back: true, bound: true, hp: 36 + 3 * stage, size: 1.12 })
        j.seals = room.sites.map(([x, z]) => ({ x, z, r: 1.85, progress: 0 }))
        add('warder'); rank(3)
        add('cantor', { back: true })
        add('vastling', { reserve: true })
        add('vastling', { reserve: true })
        break
      case 'escort':
        for (let i = 0; i < 2; i++) guards.push(add('warder', { target: true }))
        chief = add('bearer', { bound: true, stout: true, size: 1.2, hp: 44 + stage * 8 })
        rank(2)
        add('cantor', { back: true })
        break
      case 'duel':
        for (let i = 0; i < 2; i++) add('warder', { target: true, vow: true, size: 1.18, hp: 15 + stage * 5, rush: !i })
        rank(3, true)
        if (stage >= 4) add('cantor', { back: true })
        break
      case 'judgement':
        if (here().captain) {
          chief = add(captain.kind, { target: true, vow: true, elite: true, size: captain.size, hp: captain.hp + 4 * contract.threat })
          rank(3)
          for (const kind of captain.escort) add(kind, { reserve: true, back: true })
          break
        }
        chief = add('bearer', { target: true, vow: true, size: 1.28, hp: 85 })
        rank(3)
        add('cantor', { reserve: true, back: true })
        add('warder', { reserve: true })
        break
    }
    if (risk) {
      add(stage < 4 ? 'wick' : 'warder')
      add('vastling', { back: true })
    }
    if (s.laws.guards && free.length) add('warder')
    if (chief) tell('howl', { kind: chief.kind, x: chief.x, z: chief.z })
    if (stage === 1 && !saved && !trial) {
      if (contract?.support) j.echo = 'Fleet support  ·  ' + get(contract.support).name
      if (legacy || contract?.reinforced) s.furnace = 1
      starter()
    }
  }
  const stillSealed = () => j.seals.filter(o => o.progress < 1)
  function seals(dt, live) {
    const left = stillSealed().sort((a, b) => byDistance(s, a) - byDistance(s, b))
    if (!left.length) return true
    const o = left[0], inside = byDistance(s, o) <= o.r
    Object.assign(s.goal, { x: o.x, z: o.z, r: o.r, inside })
    if (inside) {
      const dashed = s.clip === 'charge' && s.time <= .34
      o.progress = dashed ? 1 : Math.min(1, o.progress + dt / 1.45)
      if (o.progress >= 1) {
        // Pop the seal and earn a new dash into the second. The blast
        // opens nearby attackers, giving a reason to bring them with you.
        s.ready = 0; s.dashes = knows('secondwind') ? 2 : 1
        o.dashed = dashed
        if (left.length === 1) tell('seals', { dashed: j.seals.every(o => o.dashed) })
        s.furnace = Math.min(1, s.furnace + .25)
        s.blasts.push({ x: o.x, z: o.z, age: 0, radius: 4.2 })
        tell('blast', { x: o.x, z: o.z, radius: 4.2 })
        for (const f of live) if (byDistance(o, f) < 4.2) stagger(f, 2, 'seal')
        if (left.length === 1) {
          if (!chief) return true
          release()
          chief.bound = false
          chief.mark = true
          wake(chief)
          tell('howl', { kind: chief.kind, x: chief.x, z: chief.z })
          Object.assign(s.goal, { type: 'slay', line: 'Kill the keeper. Bait his rush into stone.', r: 0, progress: .6 })
          return false
        }
        release()
        s.goal.line = 'Dash ready. Break the other seal.'
      }
    }
    s.goal.progress = (2 - left.length + o.progress) * (chief ? .3 : .5)
    return false
  }
  // Mark the ground once, at the player's feet. The warning stays there
  // even if the player moves, so the blast can be baited into the dead.
  // Silence the last singer or interrupt the keeper to cancel a casting.
  function brand(dt) {
    const source = task === 'singers' ? up(targets)[0] : chief
    if (!source || source.out || source.reel > 0 || source.gripped) {
      j.brand = null
      nextMark = Math.max(nextMark, s.stageClock + 1)
      return
    }
    if (s.stageClock >= nextMark && !j.brand) {
      j.brand = { x: s.x, z: s.z, r: 2.65, red: true, k: 0, wave: 0 }
      tell('omen', { id: 'brand', x: s.x, z: s.z })
    }
    if (!j.brand) return
    const mark = j.brand
    mark.k += dt / (1.55 * s.laws.warn)
    if (mark.k < 1) s.rings.push(mark)
    else {
      j.brand = null
      nextMark = s.stageClock + 3.6
      strikeBrand(mark)
    }
  }
  function step(dt, live) {
    if (stage > 1 && (task === 'singers' || task === 'judgement')) {
      brand(dt)
      if (s.clip === 'death') return false
    }
    const g = s.goal, marked = up(targets)
    for (const f of reserves) if (!f.out && f.guard && (f.hp < f.max || byDistance(s, f) <= f.guard.range)) wake(f)
    if (task === 'seals') {
      if (!chief || chief.bound) return seals(dt, live)
      pointAt(chief)
      g.progress = 1 - .4 * Math.max(0, chief.hp / chief.max)
      return chief.out
    }
    if (task === 'sweep') {
      if (!triggered && (s.gone >= 2 || s.stageClock > 4.5)) release()
      if (live.length <= 2) for (const f of live) { f.mark = true; f.rush = true }
      g.progress = s.gone / (live.length + s.gone || 1)
      return live.length === 0
    }
    if (task === 'escort') {
      const guarding = guards.filter(f => !f.out && !f.bare)
      if (chief.bound && !guarding.length) {
        chief.bound = false
        chief.mark = true
        wake(chief)
        g.line = 'Bait the giant into stone. Finish him.'
        tell('howl', { kind: chief.kind, x: chief.x, z: chief.z })
      }
      for (const f of guards) f.mark = !f.bare
      pointAt(guarding[0] ?? chief)
      g.progress = .2 * (2 - guarding.length) + .6 * (1 - chief.hp / chief.max)
      return chief.out
    }
    if (!triggered && (chief ? chief.hp <= .6 * chief.max : marked.length < targets.length)) {
      release()
      s.tale.duet = false
      if (here().captain) g.line = captain.name + ' calls the guard. Strike when the captain glows.'
      if (task === 'singers' && marked.length) {
        const f = marked[0]
        const [x, z] = rooms[here().roomId].sites.slice().sort(([x, z], [a, b]) => Math.hypot(s.x - a, s.z - b) - Math.hypot(s.x - x, s.z - z))[0]
        f.spot = [x, z]; f.stay = 3; f.wait = .2
        g.line = 'The last singer is moving. Cut them off.'
      } else if (task === 'duel' && marked.length) {
        wake(marked[0])
        g.line = 'One warden left. Execute when he glows.'
      }
    }
    pointAt(marked[0])
    g.progress = 1 - marked.reduce((n, f) => n + Math.max(0, f.hp / f.max), 0) / targets.length
    if (!marked.length && task === 'mother') tell('scatter', { x: chief.x, z: chief.z })
    return !marked.length
  }
  function left() {
    if (task === 'seals') return stillSealed().length + Number(!!chief && !chief.out)
    if (task === 'escort') return guards.filter(f => !f.out && !f.bare).length + Number(!chief.out)
    return targets.length ? up(targets).length : s.foes.filter(f => !f.out).length
  }
  function hear(type, e) {
    if (trial && stage === 1 && !j.cleared && type === trialMeasures[j.trial][0]) j.hits++
    const o = j.landmark
    if (!o || s.tale.phase !== 'fight' || j.prompt) return
    if (o.kind === 'tomb' && type === 'felled' && e.by !== 'quelled' && byDistance(o, e) <= o.r) {
      j.landmark = null
      mend(20)
      s.furnace = 1
      tell('tombcrack', { x: o.x, z: o.z })
    }
    if (o.kind === 'bell' && (type === 'swing' || type === 'dashcut') && byDistance(o, s) <= o.r) {
      j.landmark = null
      s.tale.ringing = 2.8
      tell('toll', { x: o.x, z: o.z, radius: 15, by: 'player' })
      for (const f of s.foes) if (!f.out && !f.bound) stagger(f, 3.2, 'bell')
    }
  }
  return { plan, form, step, cleared, draw, choose, redraw, left, call, answer, fate, hear }
}
