// The shape of a run: seven stages that each ask for something different, three
// upgrades to choose from after each, and an end. Pure rules.
import { createNight, missions } from './campaign.js'
const of = (kind, n) => Array(n).fill(kind), p = n => of('pilgrim', n), w = n => of('wick', n), v = n => of('vastling', n)
export const stages = missions
// What each phase of the Prior calls up.
export const summons = [p(5), [...p(5), ...w(2)], [...v(3), ...p(4)]]
export const boons = [
  { id: 'cinderstep', family: 'fire', name: 'Cinderstep', line: 'Your dash leaves burning ground behind it.' },
  { id: 'secondwind', family: 'iron', name: 'Second Wind', line: 'You can dash twice before resting.' },
  { id: 'fullcircle', family: 'blade', name: 'Full Circle', line: 'The third strike cuts clean through every light enemy around you.' },
  { id: 'riposte', family: 'iron', name: 'Riposte', line: 'A parry blasts back everything near you.' },
  { id: 'backdraft', family: 'iron', name: 'Backdraft', line: 'Bolts you bat back explode, and they fly at whoever is nearest.' },
  { id: 'piercing', family: 'iron', name: 'Long Nails', line: 'Your shots pass through bodies and shields.' },
  { id: 'stokehold', family: 'fire', name: 'Stokehold', line: 'Each execution fills a third of the furnace.' },
  { id: 'pyre', family: 'fire', name: 'Pyre', line: 'Executed enemies explode.' },
  { id: 'ram', family: 'iron', name: 'Battering Ram', line: 'Light enemies you dash into stone or each other burst.' },
  { id: 'trance', family: 'blade', name: 'Killing Calm', line: 'Time slows for a moment after an execution.' },
  { id: 'blowback', family: 'fire', name: 'Blowback', line: 'An overheated gun blasts everything near you instead of locking.' },
  { id: 'lastrites', family: 'blade', name: 'Last Rites', line: 'Below a third of your armour, every blade kill mends it.' },
  { id: 'wake', family: 'blade', name: 'Severing Wake', line: 'Your heavy strike throws a blade of fire down the aisle.' },
  { id: 'reaper', family: 'blade', name: 'Reaper', line: 'Execute from twice as far, and glowing enemies stay stunned for longer.' },
  { id: 'echo', family: 'blade', name: 'Second Cut', line: 'Your third strike lands again a moment later, on the spot where you made it.' },
  { id: 'kindling', family: 'fire', name: 'Kindling', line: 'Whoever dies by fire or blast leaves the floor burning.' },
  { id: 'banked', family: 'fire', name: 'Banked Fire', line: 'The fuller your furnace, the harder your blade hits. Spend it or keep it.' },
  { id: 'gravetoll', family: 'iron', name: 'Grave Toll', line: 'Every third execution rings out and stuns everyone near you.' }
]
// What two of them do together, said on the card when the other is already held.
const pairs = {
  'cinderstep+kindling': 'Your trail spreads from body to body.', 'kindling+pyre': 'One execution can set the whole floor alight.', 'blowback+kindling': 'Overheat in a crowd and leave it burning.', 'backdraft+kindling': 'A bolt sent home leaves a fire there.',
  'echo+fullcircle': 'Dash away: the second cut also goes clean through.', 'echo+ram': 'Throw them back into the second cut.', 'banked+stokehold': 'Executions sharpen the blade.', 'banked+fullcircle': 'A full furnace carries the third strike.', 'banked+wake': 'A full furnace feeds the blade of fire too.',
  'gravetoll+reaper': 'Execute one, stun the rest, reach for the next.', 'gravetoll+pyre': 'The blast throws them, the bell holds them.', 'gravetoll+trance': 'Time slows while they are stunned.', 'cinderstep+secondwind': 'Two dashes, two walls of fire.', 'ram+secondwind': 'Throw one, then throw the next into it.', 'ram+riposte': 'A parry throws them hard enough to burst on stone.', 'pyre+reaper': 'Set off the blast from a safe distance.', 'fullcircle+lastrites': 'One whirl through a crowd mends a great deal.'
}
export const pairLine = (id, held) => { for (const h of held) { const line = pairs[[id, h].sort().join('+')]; if (line) return { with: boons.find(b => b.id === h)?.name, line } } return null }
export const pairIds = Object.keys(pairs)
export function rankOf({ clock, wounds, executions, parries, retries = 0 }) {
  // Speed and staying unhurt weigh most. Set so that a sound win earns a B or an
  // A, and an S has to be quick, clean and stylish all at once.
  const over = (n, ...marks) => marks.filter(m => n > m).length, under = (n, ...marks) => marks.filter(m => n < m).length
  const points = under(clock, ...marks.clock) + under(wounds, ...marks.wounds) + over(executions, ...marks.executions) + over(parries, ...marks.parries) - 2 * retries
  // Every second chance costs two points.
  return points > 7 ? 'S' : points > 5 ? 'A' : points > 3 ? 'B' : 'C'
}
const marks = { clock: [660, 570, 500], wounds: [50, 36, 22], executions: [25, 45], parries: [20, 45] }
// The shortest way to the next rank, in words, or nothing if it is an S.
export function toNextRank(s) {
  const now = rankOf(s), next = { C: 'B', B: 'A', A: 'S' }[now]; if (!next) return ''
  const falls = s.retries ?? 0, steps = []
  const gain = (key, less) => { const v = s[key]; return marks[key].filter(m => less ? v >= m : v <= m).map(m => less ? { [key]: m - 1, by: (v - m + 1) / marks[key][0] } : { [key]: m + 1, by: (m + 1 - v) / marks[key][1] }) }
  for (const [key, less] of [['clock', true], ['wounds', true], ['executions', false], ['parries', false]]) for (const o of gain(key, less)) steps.push(o)
  if (falls) steps.push({ retries: falls - 1, by: .3 })
  // Take the easiest single change that does it, or else the easiest pair.
  const good = more => 'SABC'.indexOf(rankOf({ ...s, ...more })) <= 'SABC'.indexOf(next), pairs = steps.flatMap((a, i) => steps.slice(i + 1).map(b => ({ ...a, ...b, by: a.by + b.by })))
  const best = [steps, pairs].map(l => l.filter(good).sort((a, b) => a.by - b.by)[0]).find(Boolean); if (!best) return ''
  const n = (k, word, many) => `${k} ${k === 1 ? word : many}`, say = { clock: v => `win ${n(Math.ceil(s.clock - v), 'second', 'seconds')} sooner`, wounds: v => `take ${n(s.wounds - v, 'fewer hit', 'fewer hits')}`, executions: v => `execute ${v - s.executions} more`, parries: v => `parry ${v - s.parries} more`, retries: () => 'fall one time fewer' }
  return `For ${next === 'A' || next === 'S' ? 'an' : 'a'} ${next}: ${Object.keys(say).filter(k => k in best).map(k => say[k](best[k])).join(' and ')}.`
}
export const createRun = world => createNight({ ...world, boons, rankOf })
