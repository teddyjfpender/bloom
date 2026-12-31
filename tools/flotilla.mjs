// Play mixed campaigns with normal receipts. The only state passed between
// runs is the campaign and the same register, keepsake and legacy as the UI.
// node tools/flotilla.mjs [players] [turns] [first player] > results.jsonl
import { setTimeout as wait } from 'node:timers/promises'
import { bots, duel } from './duel.mjs'
import { playtest } from './expedition.mjs'
import { initialWar, describeWar, planOperation, settleWar, operationReport, isCampaign } from '../design/war.js'

const players = Number(process.argv[2] || 6), turns = Number(process.argv[3] || 9), start = Number(process.argv[4] || 0)
const gap = Number(process.env.BREATHER_MS ?? 0)
const counter = process.env.COUNTER === '1'
const profiles = [
  ['casual',true,true], ['plain',true,false], ['casual',false,false],
  ['advice',true,true], ['mash',true,false], ['gunner',true,true]
]
function minster({ war, seed, id, suit, ship, moon, style, spells, starter, saved, risk }) {
  const deployment = planOperation(war, id, seed, 'minster', ship, moon)
  const pick = (s, rnd) => {
    const j = s.journey
    if (j.prompt === 'route') {
      const missing = s.offer.findIndex(o => o.unfound)
      if (missing >= 0 && war.chapter !== 2 && rnd() < .75) return missing
      return Number(rnd() < risk)
    }
    if (j.prompt === 'fate') return Math.floor(rnd() * s.offer.length)
    return Math.max(0, s.offer.findIndex(b => b.needs || b.family === starter))
  }
  let lowest = 1, first = 0, ticks = 0, close = 0
  const rooms = [], events = {}, fusions = {}
  const log = (event, s) => {
    events[event.type] = (events[event.type] || 0) + 1
    const combo = event.type === 'sunblade' && event.echo ? 'solstice' : ['requiem', 'stormglass'].includes(event.type) && event.fusion
    if (combo) fusions[combo] = (fusions[combo] || 0) + 1
    if (event.type === 'vesper') {
      const place = s.journey.path.at(-1)
      rooms.push({ room: place.roomId, task: place.task, risk: !!place.risk, start: Math.round(s.clock), wounds: s.wounds })
    }
    if (!first && event.type === 'felled') first = Math.round(10*s.clock)/10
  }
  const agent = (rnd, name) => {
    const act = bots[style](rnd, name)
    let here = null, detour = 0
    return (s, n, t, size) => {
      const a = act(s, n, t, size)
      lowest = Math.min(lowest, s.health/s.full)
      ++ticks
      if (n && n.d < 12) ++close
      if (style === 'mash' && (!n || n.d > 4.2)) a.slash = false
      if (s.prey) { a.fire = false; a.slash = t % 12 < 3 }
      if (spells && n && !s.prey && !a.parry) {
        if (n.d < 3.9 && t % 39 === 0) a.cast = true
        if (n.d < 12 && t % 41 === 0) a.special = true
        if (a.charge && t % 3) a.slash = true
      }
      // Follow the same markers and finisher prompts shown by the HUD.
      // No writes to the simulation or direct room advances.
      const d = o => Math.hypot(o.x - s.x, o.z - s.z)
      const seal = s.journey.seals.filter(o => o.progress < 1).sort((u, v) => d(u) - d(v))[0]
      const finisher = s.foes.find(o => !o.out && !o.gripped && o.reel > 0 && (o.vow || o.kind === 'prior'))
      if (finisher || seal) {
        a.seek = finisher || seal
        a.fire = a.parry = false
        a.slash = !!s.prey && (!seal || !!finisher) && t % 9 < 3
        a.sprint = true
        a.charge = !finisher && d(seal) > 2.5 && d(seal) < 4 && s.dashes > 0
      }
      if (!here || d(here) > 1.25 || s.felled !== here.kills) here = { x:s.x, z:s.z, t, kills:s.felled }
      if (t - here.t > 360 && !s.prey) { detour = 38; here = null }
      if (detour > 0) {
        --detour
        delete a.seek
        Object.assign(a, { x: t % 1200 < 600 ? 1 : -1, y:-.55, fire:false, slash:false, charge:false })
      }
      if (counter && !s.prey && s.moonWarning > 0 && s.dashes) {
        a.charge = s.moonWarning < .14 && t % 10 < 6
      }
      return a
    }
  }
  const night = { pilgrimage: true, class: suit, seed, deployment, ...saved }
  const { s } = duel(suit, agent, { seed, night, limit: 360, pick, log })
  saved.names = [...s.journey.names]
  saved.keepsake = saved.names.at(-1)
  if (s.journey.fate) saved.legacy = s.journey.fate
  return { id, seed, style, suit, spells, starter, threat: deployment.threat, raid: deployment.raid?.site, support: deployment.support,
    rooms, sites: s.journey.cleared, caches: Math.min(3, s.journey.risks), kills: s.felled, executions: s.executions, lowest: Math.round(100*lowest),
    health: s.health, busy: Math.round(100*close/ticks), firstStrike: first, risk, names: saved.names.length, legacy: saved.legacy,
    counters: events.moonbreak ?? 0, fusions, defuses: events.defuse ?? 0, taken: s.boons, casts: events.gravebind || 0, sun: events.sunblade || 0, seconds: Math.round(s.clock), wounds: s.wounds, by: s.last,
    rank: s.rank, result: s.over || 'timeout', ...(s.over ? { report: operationReport(s) } : { stalled: { x:s.x, z:s.z, target:s.goal } }) }
}
for (let player = start; player < start + players; player++) {
  let war = initialWar(), q = 2023 + 5923*player
  const random = () => (q = q * 48271 % 2147483647)/2147483647
  const pick = a => a[Math.floor(random()*a.length)]
  const [style, spells, signals] = profiles[player % profiles.length]
  const saved = { names: [] }
  for (let n = 0; n < turns; n++) {
    const view = describeWar(war)
    const suit = ['warden','sexton','vesper','stoker'][(Math.floor(player/6) + Math.floor(n/6)) % 4]
    const starter = ['blade','dash','gun'][(Math.floor(player/24) + Math.floor(n/3)) % 3]
    const area = view.raid && random() < .52 ? view.fronts.find(a => a.raid) : random() < .73 ? view.fronts.find(a => a.priority) : pick(view.fronts)
    const { id } = area, seed = 1 + Math.floor(random() * 999999)
    const ships = view.fronts.filter(a => a.rescued)
    const ship = ships.length && random() < .65 ? pick(ships).id : null
    const moon = process.env.MOON === '1' || process.env.MOON === 'alternate' && (n + player) % 2 === 0
    const common = { war, moon, counter, seed, suit, starter, id, ship, style, spells, signals }
    const inside = war.chapter !== 3 && random() < (war.chapter === 1 ? .42 : .49)
    const path = []
    if (area.raid && random() < .62) path.push(area.raid.site)
    if (war.chapter === 2) path.push(...(random()<.5 ? ['cache-0','cache-2','cache-3'] : ['cache-1','cache-3','cache-2']))
    const sweep = war.chapter === 3 || random() < .36
    const risk = war.chapter === 2 ? .86 : random() < .5 ? .24 : .68
    const res = inside ? minster({ ...common, saved, risk }) : playtest({ ...common, path, sweep, guided:true, limit:275 })
    const after = res.report ? settleWar(war, res.report) : war
    if (!isCampaign(after) || res.report && (after === war || settleWar(after,res.report) !== after)) throw new Error('Settlement failed ' + JSON.stringify(res))
    if (res.report) {
      const expected = inside ? res.report.fate ?? war.dawn ?? null : null
      if (after.dawn !== expected || (res.rescues ?? 0) > Number(war.dawn === 'refuge')) throw Error('Dawn transfer failed')
    }
    console.log(JSON.stringify({ player, moon, dawn: war.dawn, n, turn:war.turn, cycle:war.cycle, chapter:war.chapter, progress:war.progress,
      mode:inside ? 'minster' : 'field', control:war.control, ships:view.ships, ship, path, ...res,
      launched:!!(res.report && after.last.launched), order:res.report ? after.last.order : 0 }))
    war = after
    if (gap) await wait(gap)
  }
}
