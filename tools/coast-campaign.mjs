// One JSON line per deployment. Keep the same player's suit, preferences
// and campaign from one turn to the next, including losses. Seeded paths
// favour supplies on the second order, then push for a complete sweep.
// node tools/coast-campaign.mjs [players] [deployments] [first player]
import { setTimeout as wait } from 'node:timers/promises'
import { playtest } from './expedition.mjs'
import { fronts } from '../design/fronts.js'
import { describeWar, initialWar, isCampaign, settleWar } from '../design/war.js'

const players = Number(process.argv[2] ?? 4)
const deployments = Number(process.argv[3] ?? 9)
const start = Number(process.argv[4] ?? 0)
const gap = Number(process.env.BREATHER_MS ?? 0)
const groups = [
  { style: 'casual', spells: true, signals: true },
  { style: 'mash', spells: true, signals: false },
  { style: 'casual', spells: false, signals: false },
  { style: 'advice', spells: true, signals: true },
  { style: 'plain', spells: true, signals: false },
  { style: 'gunner', spells: true, signals: true }
]
for (let player = start; player < start + players; player++) {
  const profile = groups[player % groups.length]
  const suit = ['warden','sexton','vesper','stoker'][Math.floor(player / groups.length) % 4]
  const starter = ['gun', 'blade', 'dash'][Math.floor(player / (groups.length * 4)) % 3]
  let state = initialWar()
  let q = 7147 + player * 6211
  const random = () => (q = q * 48271 % 2147483647) / 2147483647
  const pick = a => a[Math.floor(random() * a.length)]
  for (let n = 0; n < deployments; n++) {
    const view = describeWar(state)
    const id = (random() < .68 ? view.fronts.find(a => a.priority) : pick(view.fronts)).id
    const path = []
    const map = fronts[id]
    if (state.chapter === 2) {
      const order = [...map.caches]
      const prefer = pick(order)
      order.sort((a,b) => Math.hypot(a.x - prefer.x,a.z - prefer.z) - Math.hypot(b.x - prefer.x,b.z - prefer.z))
      path.push(...order.slice(0,random() < .6 ? 2 : 4).map(c => c.id))
    } else if (random() < .65) {
      path.push(pick(map.sites.slice(1)).id, pick(map.sites.slice(1)).id)
    }
    const sweep = state.chapter === 3 || random() < .22
    const result = playtest({ war: state, id, seed: Math.floor(random() * 2147483645) + 1, path, sweep, suit, starter, ...profile })
    const next = result.report ? settleWar(state, result.report) : state
    if (!isCampaign(next) || result.report && next === state) throw Error('Bad settlement ' + JSON.stringify(result))
    console.log(JSON.stringify({ player, n, chapter: state.chapter, progress: state.progress, cycle: state.cycle,
      control: state.control, order: next.last?.order, path, ...result }))
    state = next
    if (gap) await wait(gap)
  }
}
