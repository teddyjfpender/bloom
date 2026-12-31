// The campaign only exchanges plain, versioned records with the game.
// No storage, DOM or clock touches planning, simulation, or settlement.
import { fronts, frontOf, fieldRules } from './fronts.js'

export const warVersion = 1
export const warKey = 'bloom.vigil.coast.v1'
const ids = Object.keys(fronts)
// When a port is secure, three quarters of its garrison leave with the
// refugees. The ship and its boon stay available even after a defeat.
const ships = { shoals: 'Kestrel', caldera: 'Red Saint', pines: 'Winter Rose' }
const escorts = 75
export const moonBonus = 10
export const moonBrief = 'Blood Moon · Dead foes explode. Execute to defuse nearby blasts and regain a dash.'
export const dawnOrders = {
  road: { name: 'North road', line: 'Start with two extra fleet strikes and one extra redraw.' },
  refuge: { name: 'Sanctuary', line: 'Survive one fatal hit with 35% armour and a full furnace.' }
}
const orderAtDawn = w => w.dawn ? { id: w.dawn, ...dawnOrders[w.dawn] } : null
const fleet = w => Object.fromEntries(ids.map(id => [id, w.ships?.[id] ?? 0]))
const unlocked = (w, id) => ids.includes(id) && w.ships?.[id] > 0
const dispatch = last => last.launched ? ships[last.id] + ' has sailed. Choose its boon in Fleet.'
  : last.blockade ? 'Black Keel is burning. Reinforcements reached both ports.' : dispatches[last.order - 1] || null
const intelligence = {
  shoals: {
    objective: 'Relight the piers', difficulty: 1, support: 'secondwind',
    description: 'The drowned are climbing the sea walls. Start at Shipbreaker Pier. Cross the shallows to cool your gun.',
    reward: 'Second Wind · two dashes on your next sortie'
  },
  caldera: {
    objective: 'Break the siege', difficulty: 3, support: 'pyre',
    description: 'The dead are casting new armour. Lead them into the hot slag, then break through to the western lift.',
    reward: 'Pyre · executions explode on your next sortie'
  },
  pines: {
    objective: 'Recover the lost', difficulty: 2, support: 'piercing',
    description: 'The last supply column vanished in the pass. Free the convoy and ride the ice back to the signal fire.',
    reward: 'Long Nails · piercing shots on your next sortie'
  }
}
const chapters = [
  { title: 'Light the coast', line: 'Extract from two different fronts to open the sea road.', target: 2 },
  { title: 'Feed the fleet', line: 'Bring six supply caches back to the ships across sorties.', target: 6 },
  { title: 'The last crossing', line: 'Secure all five sites and extract on any front.', target: 1 }
]
const dispatches = [
  'The first ships reach the narrows. Their holds are empty.',
  'The fleet is provisioned. The families on shore are still waiting.',
  'The last ferry clears the breakers. Another fleet waits beyond the mist.'
]
// One visible enemy move per turn. Each company has a command post that
// the player can strike first to remove its advantage in the field.
const companies = [
  { name: 'The Red Hunt', site: 'hunt', tactic: 'Hounds flank the road. Kill the pack mother to stop them.' },
  { name: 'The Iron Guard', site: 'forge', tactic: 'Heavy guards hold every site. Execute the keeper to break their ranks.' },
  { name: 'The Tolling', site: 'choir', tactic: 'Curses fall in lines of three. Kill both singers to silence them.' }
]
function incursion(w) {
  if (w.turn < 3) return null
  // The enemy attacks a supplied port. Rotate targets so a player can
  // recover instead of being pinned on the same coast after a defeat.
  const offset = (w.turn + w.chapter + w.cycle) % ids.length
  const choices = ids.map((_, i) => ids[(i + offset) % ids.length]).filter(id => w.control[id] >= 15 && id !== w.last?.raid)
  if (!choices.length) return null
  const id = choices.sort((a, b) => w.control[b] - w.control[a])[0]
  const enemy = companies[(w.turn + w.cycle - 1) % companies.length]
  return { ...enemy, id, loss: Math.min(15, w.control[id]), objective: fronts[id].sites.find(site => site.id === enemy.site).name }
}
export function initialWar() {
  return {
    version: warVersion, turn: 1, chapter: 1, cycle: 1, victories: 0,
    control: { shoals: 42, caldera: 18, pines: 31 },
    progress: 0, flags: [], dawn: null, last: null, ships: { shoals: 0, caldera: 0, pines: 0 }
  }
}
const int = (n, max, min = 0) => Number.isInteger(n) && n >= min && n <= max
const validOutcome = s => s === 'extracted' || s === 'fallen'
const unique = (array, ok) => Array.isArray(array) && array.length <= ids.length && new Set(array).size === array.length && array.every(ok)
export function isCampaign(w) {
  return !!w && w.version === warVersion && int(w.turn, 1e9, 1) && int(w.cycle, w.turn, 1) &&
    int(w.chapter, chapters.length, 1) && int(w.victories, w.turn - 1) &&
    (w.dawn == null || typeof w.dawn === 'string' && Object.hasOwn(dawnOrders, w.dawn)) &&
    (w.ships === undefined || ids.every(id => int(w.ships?.[id], w.victories))) &&
    ids.every(id => int(w.control?.[id], 100)) && int(w.progress, chapters[w.chapter - 1].target - 1) &&
    unique(w.flags, id => ids.includes(id)) && (w.chapter === 1 ? w.progress === w.flags.length : !w.flags.length) &&
    (w.last === null || (ids.includes(w.last?.id) && validOutcome(w.last.outcome) &&
      int(w.last.sites, 5) && (w.last.mode !== 'minster' || int(w.last.rooms, 7)) && int(w.last.delta, 100, -100) && int(w.last.order, 3)))
}
function priorityOf(w) {
  const choices = ids.filter(id => !w.flags.includes(id))
  // Open the operation on the coast, then rotate to the weakest exposed front.
  if (w.turn === 1) return 'shoals'
  const rate = id => w.control[id] + (w.last?.id === id ? 19 : 0)
  return choices.sort((a, b) => rate(a) - rate(b))[0]
}
function strength(w, id, raid) {
  const pressure = w.control[id]
  return Math.max(1, Math.min(5, intelligence[id].difficulty + Math.min(2, w.cycle - 1)
    + (pressure < 15 ? 1 : pressure >= 70 ? -1 : 0) + Number(raid?.id === id)))
}
export function describeWar(w) {
  const priority = priorityOf(w), raid = incursion(w)
  return {
    turn: w.turn, chapter: w.chapter, cycle: w.cycle, victories: w.victories, raid, dawn: orderAtDawn(w),
    order: { ...chapters[w.chapter - 1], progress: w.progress },
    last: w.last && { ...w.last, dispatch: dispatch(w.last) },
    ships: Object.values(fleet(w)).reduce((a,b) => a+b, 0),
    fronts: ids.map(id => ({
      id, name: fronts[id].name, ...intelligence[id], control: w.control[id],
      ship: ships[id], rescued: w.ships?.[id] ?? 0,
      threat: strength(w, id, raid), raid: raid?.id === id ? raid : null, priority: id === priority, secured: w.flags.includes(id)
    }))
  }
}

// Point the next sortie at a raid when doing so can advance the order.
// Early on, a second visit to a lit port can't open the sea road.
export function nextSortie(view) {
  const area = view.fronts.find(f => f.raid && !f.secured) ?? view.fronts.find(f => f.priority)
  const need = view.order.target - view.order.progress
  const task = view.chapter === 1 ? 'Extract here to light a new front.'
    : view.chapter === 2 ? 'Bring back supplies. The fleet needs ' + need + (need === 1 ? ' more cache.' : ' more caches.')
    : 'Clear all five sites. Parry Black Keel’s shell at the lift.'
  const lead = area.raid ? area.raid.name + ' holds ' + area.raid.objective + '. ' : ''
  return { area, task: lead + task }
}

// A host may issue the seed. The turn binds the receipt to one deployment slot.
export function planOperation(w, frontId, seed, mode = 'field', ship = null, moon = false) {
  if (typeof moon !== 'boolean') throw new RangeError('Invalid moon')
  if (mode !== 'field' && mode !== 'minster') throw new RangeError('Invalid operation type')
  if (!isCampaign(w) || !ids.includes(frontId) || !int(seed, 2147483646, 1)) throw new RangeError('Invalid deployment')
  if (ship !== null && !unlocked(w, ship)) throw new RangeError('Ship has not sailed')
  const source = ship ?? (w.last?.outcome === 'extracted' ? w.last.id : null)
  const raid = incursion(w)
  const support = source ? intelligence[source].support : null
  const key = [w.turn, frontId, mode, seed]
  if (ship) key.push(ship)
  if (moon) key.push('moon')
  const dawn = mode === 'field' ? orderAtDawn(w) : null
  if (dawn) key.push(dawn.id)
  return {
    version: warVersion, key: key.join('/'), turn: w.turn, frontId, mode, seed, ship, moon, dawn,
    threat: strength(w, frontId, raid), raid: raid?.id === frontId ? raid : null, priority: frontId === priorityOf(w),
    chapter: w.chapter, order: { ...chapters[w.chapter - 1], progress: w.progress },
    support, reinforced: !!w.last?.order, control: w.control[frontId]
  }
}

export function operationReport(s) {
  const op = s.field?.deployment ?? s.journey?.deployment
  if (!op || !['won', 'lost'].includes(s.over)) throw new Error('No completed operation')
  const minster = op.mode === 'minster'
  const rooms = minster ? s.journey.path.slice(0, s.journey.cleared).map(room => room.roomId) : []
  return {
    version: warVersion, key: op.key, frontId: op.frontId, turn: op.turn, seed: op.seed,
    outcome: s.over === 'won' ? 'extracted' : 'fallen',
    mode: op.mode, ship: op.ship ?? null, moon: !!op.moon, rooms, risks: minster ? s.journey.risks : 0,
    sites: minster ? [] : s.field.sites.filter(a => a.status === 'cleared').map(a => a.id),
    caches: minster ? [] : s.field.caches.filter(a => a.taken).map(a => a.id),
    bounty: minster ? !!s.journey.bounty : !!s.field.exit.bounty,
    blockade: !minster && s.field.blockade?.hitAt != null,
    fate: minster && s.over === 'won' && s.journey.fate || null,
    feats: { ...s.feats, executions: s.executions, parries: s.parries, evades: s.evades },
    activations: { ...s.activations },
    suit: minster ? s.journey.suit : s.field.suit, boons: [...s.boons], kills: s.felled, seconds: Math.round(s.clock)
  }
}
export function controlGain(front, sites, bounty = false) {
  return Math.min(100 - front.control, 8 + 4 * sites + (front.moon ? moonBonus : 0) + (front.priority ? 6 : 0) + (bounty && sites === 5 ? fieldRules.bounty : 0))
}
export const minsterGain = (front, bounty = false) => Math.min(100 - front.control, 28 + (bounty ? fieldRules.bounty : 0) + (front.moon ? moonBonus : 0) + (front.priority ? 6 : 0))
function validClaim(array, list) {
  return Array.isArray(array) && array.length <= list.length && new Set(array).size === array.length &&
    array.every(id => list.some(place => place.id === id))
}

// An old receipt never pays twice. Hosts can compare the returned reference
// for a no-op and use the same turn for an atomic compare-and-swap.
export function settleWar(w, report) {
  if (!isCampaign(w)) throw new RangeError('Invalid campaign')
  const r = report, map = frontOf(r?.frontId)
  if (!map || r.version !== warVersion || r.turn !== w.turn || !validOutcome(r.outcome) ||
      !int(r.seed, 2147483646, 1) || !validClaim(r.sites, map.sites) || !validClaim(r.caches, map.caches)) return w
  if (!['field', 'minster'].includes(r.mode) || !Array.isArray(r.rooms)) return w
  if (r.ship != null && !unlocked(w, r.ship)) return w
  if (r.moon !== undefined && typeof r.moon !== 'boolean') return w
  const id = map.id, op = planOperation(w, id, r.seed, r.mode, r.ship, r.moon), won = r.outcome === 'extracted', sites = r.sites.length
  const minster = r.mode === 'minster', rooms = r.rooms.length
  if (r.bounty !== undefined && typeof r.bounty !== 'boolean') return w
  if (r.bounty && (minster ? rooms < 6 || !r.risks : sites !== 5)) return w
  if (r.blockade !== undefined && typeof r.blockade !== 'boolean') return w
  if (r.blockade && (minster || w.chapter !== 3 || sites !== map.sites.length)) return w
  if (r.fate != null && (!minster || !won || typeof r.fate !== 'string' || !Object.hasOwn(dawnOrders, r.fate))) return w
  if (op.key !== r.key) return w
  if (minster) {
    if (sites || r.caches.length || rooms > 7 || won && rooms !== 7 ||
        !int(r.risks, Math.min(5, Math.max(0, rooms - 1))) ||
        !r.rooms.every((key, n) => n === 6 ? key === 'altar' : ['court','yard','garden','choir','crossing'].includes(key))) return w
  } else if (rooms || r.risks !== 0 || (won && sites < fieldRules.required)) return w
  const next = { ...w, turn: w.turn + 1, victories: w.victories + Number(won), control: { ...w.control }, flags: [...w.flags], ships: fleet(w) }
  // A visit to the minster can replace the order, but only a completed
  // field attempt spends it. Closing a briefing does not consume support.
  next.dawn = minster ? r.fate ?? w.dawn ?? null : null
  let order = 0
  if (won) {
    if (w.chapter === 1 && !w.flags.includes(id)) {
      next.flags.push(id)
      next.progress++
    } else if (w.chapter === 2) next.progress += minster ? Math.min(3, r.risks) : r.caches.length
    else if (w.chapter === 3 && sites === map.sites.length) next.progress++
    if (next.progress >= op.order.target) {
      order = w.chapter
      next.chapter = w.chapter % chapters.length + 1
      if (next.chapter === 1) next.cycle++
      next.flags = []
      next.progress = 0
    }
  }
  // A long push can protect the other fronts from the counterattack.
  const gained = won ? (minster ? minsterGain(op, r.bounty) : controlGain(op, sites, r.bounty)) : -6 + (minster ? rooms : 2 * sites)
  const raid = incursion(w)
  const relief = r.blockade ? 16 : 8
  for (const other of ids) {
    const change = other === id ? gained : order ? relief : won && (minster || sites === 5) ? 0 : other === raid?.id ? -raid.loss : -3
    // A port only embarks its passengers when the player secures it.
    const cap = other === id && won ? 100 : Math.max(99, w.control[other])
    next.control[other] = Math.max(0, Math.min(cap, w.control[other] + change))
  }
  const delta = next.control[id] - w.control[id], launched = won && next.control[id] === 100
  if (launched) {
    next.control[id] -= escorts
    next.ships[id]++
  }
  next.last = { id, mode: r.mode, moon: op.moon, rooms, outcome: r.outcome, delta, sites, order, launched,
    blockade: !!(won && r.blockade),
    bounty: !!(won && r.bounty), raid: raid?.id ?? null, repelled: !!(raid && won && (id === raid.id || order || minster || sites === 5)) }
  return next
}

function defaultStorage() {
  if (globalThis.vigilCampaign) return globalThis.vigilCampaign
  const embedded = globalThis.frameElement?.vigilCampaign
  if (embedded) return embedded
  try { return globalThis.localStorage } catch { return null }
}
let memory = initialWar()
// The optional host owns a synchronous snapshot. It can reserve the next
// seed and atomically accept the receipt, or decline it if the turn changed.
// Keep its state completely separate from the browser's solo campaign.
function hosted(storage) {
  return typeof storage?.read === 'function' && typeof storage?.commit === 'function'
}
const transient = new WeakMap()

// A same-origin frame keeps its adapter when the map, field or minster
// replaces the document. Each mount belongs to just one frame.
export function mountCampaign(frame, host, { mode = 'war', frontId = null, ship = null, moon = false } = {}) {
  if (frame?.localName !== 'iframe' || !hosted(host)) throw new TypeError('Expected a Vigil iframe and a campaign host')
  if (!['war', 'field', 'minster'].includes(mode) || typeof moon !== 'boolean' ||
      ((mode !== 'war' || frontId !== null) && !ids.includes(frontId))) throw new RangeError('Invalid campaign destination')
  const w = loadCampaign(host)
  if (ship !== null && !unlocked(w, ship)) throw new RangeError('Ship has not sailed')
  const params = new URLSearchParams()
  if (frontId) params.set(mode === 'minster' ? 'minster' : 'front', frontId)
  if (ship) params.set('ship', ship)
  if (moon) params.set('moon', '1')
  const slot = {
    read: () => host.read(),
    seedFor: options => host.seedFor?.(options),
    commit: receipt => host.commit(receipt)
  }
  frame.vigilCampaign = slot
  frame.src = (mode === 'war' ? '/vigil/war' : '/vigil') + (params.size ? '?' + params : '')
  return {
    refresh() {
      if (frame.vigilCampaign === slot) frame.contentWindow?.dispatchEvent(new Event('vigil:war'))
    },
    close() {
      if (frame.vigilCampaign !== slot) return
      delete frame.vigilCampaign
      frame.src = 'about:blank'
    }
  }
}

export function loadCampaign(storage = defaultStorage()) {
  if (hosted(storage)) {
    const state = storage.read()
    if (!isCampaign(state)) throw new RangeError('Invalid campaign snapshot')
    return state
  }
  try {
    const data = storage?.getItem(warKey)
    // If a quota error left an earlier save in place, retain subsequent
    // turns until a different tab replaces that save or a write succeeds.
    const local = transient.get(storage)
    if (local && data === local.base) return local.state
    if (local) transient.delete(storage)
    if (!data) return storage ? initialWar() : memory
    const value = JSON.parse(data)
    if (isCampaign(value)) return value
  } catch { return memory }
  return initialWar()
}
export const readWar = storage => describeWar(loadCampaign(storage))
export function startOperation(id, seed, mode = 'field', storage = defaultStorage(), requestedShip = null, moon = false) {
  const before = loadCampaign(storage)
  // A bookmarked loadout may no longer be available on this profile.
  const ship = unlocked(before, requestedShip) ? requestedShip : null
  const chosen = hosted(storage) ? storage.seedFor?.({ turn: before.turn, frontId: id, mode, ship, moon }) : null
  return planOperation(before, id, chosen ?? seed, mode, ship, moon)
}
// A host may confirm a report immediately or after a network round trip.
// Coalesce repeated clicks while the parent is waiting for confirmation.
// Cross-tab races are settled by the host against expectedTurn.
const inflight = new WeakMap()
export function finishOperation(report, storage = defaultStorage()) {
  const before = loadCampaign(storage)
  const after = settleWar(before, report)
  const decline = view => ({ applied: false, saved: false, view })
  if (after === before) return decline(describeWar(before))
  const frame = globalThis.frameElement
  function announce(saved) {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('vigil:report', { detail: report }))
      window.dispatchEvent(new CustomEvent('vigil:war', { detail: describeWar(after) }))
    }
    if (frame && frame.vigilCampaign === storage && hosted(storage)) {
      frame.dispatchEvent(new CustomEvent('vigil:report', { detail: report }))
      frame.dispatchEvent(new CustomEvent('vigil:war', { detail: describeWar(after) }))
    }
    return { applied: true, saved, view: describeWar(after) }
  }
  if (hosted(storage)) {
    const pending = inflight.get(storage) ?? new Map()
    if (pending.has(report.key)) return pending.get(report.key)
    const confirmed = ok => ok === true ? announce(true) : decline(readWar(storage))
    const offline = () => ({ ...decline(describeWar(before)), error: 'The fleet could not record this mission. Retry the report before leaving.' })
    try {
      const answer = storage.commit({ expectedTurn: before.turn, report, next: after })
      if (typeof answer?.then !== 'function') return confirmed(answer)
      const saving = Promise.resolve(answer).then(confirmed).catch(offline).finally(() => pending.delete(report.key))
      pending.set(report.key, saving)
      inflight.set(storage, pending)
      return saving
    } catch { return offline() }
  }
  memory = after
  let saved = false
  try {
    if (storage) {
      storage.setItem(warKey, JSON.stringify(after))
      transient.delete(storage)
      saved = true
    }
  } catch {
    try { transient.set(storage, { base: storage.getItem(warKey), state: after }) } catch { /* No readable store. */ }
  }
  return announce(saved)
}
