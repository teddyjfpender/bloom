// The shape of a run: seven stages that each ask for something different, three
// upgrades to choose from after each, and an end. Pure rules.
import { createNight, missions } from './campaign.js'
const of = (kind, n) => Array(n).fill(kind), p = n => of('pilgrim', n), w = n => of('wick', n), v = n => of('vastling', n)
export const stages = missions
// What each phase of the Prior calls up.
export const summons = [p(5), [...p(5), ...w(2)], [...v(3), ...p(4)]]
export const boons = [
  { id: 'cinderstep', name: 'Cinderstep', line: 'Your dash leaves burning ground behind it.' },
  { id: 'secondwind', name: 'Second Wind', line: 'You can dash twice before resting.' },
  { id: 'fullcircle', name: 'Full Circle', line: 'The third strike cuts clean through every light enemy around you.' },
  { id: 'riposte', name: 'Riposte', line: 'A parry blasts back everything near you.' },
  { id: 'backdraft', name: 'Backdraft', line: 'Bolts you bat back explode, and they fly at whoever is nearest.' },
  { id: 'piercing', name: 'Long Nails', line: 'Your shots pass through bodies and shields.' },
  { id: 'stokehold', name: 'Stokehold', line: 'Each execution fills a third of the furnace.' },
  { id: 'pyre', name: 'Pyre', line: 'Executed enemies explode.' },
  { id: 'ram', name: 'Battering Ram', line: 'Light enemies you dash into stone or each other burst.' },
  { id: 'trance', name: 'Killing Calm', line: 'Time slows for a moment after an execution.' },
  { id: 'blowback', name: 'Blowback', line: 'An overheated gun blasts everything near you instead of locking.' },
  { id: 'lastrites', name: 'Last Rites', line: 'Below a third of your armour, every blade kill mends it.' },
  { id: 'wake', name: 'Severing Wake', line: 'Your heavy strike throws a blade of fire down the aisle.' },
  { id: 'reaper', name: 'Reaper', line: 'Execute from twice as far, and glowing enemies stay stunned for longer.' }
]
export function rankOf({ clock, wounds, executions, parries, retries = 0, journey }) {
  const marks = journey ? pilgrimMarks : siegeMarks
  // Speed and staying unhurt weigh most. Set so that a sound win earns a B or an
  // A, and an S has to be quick, clean and stylish all at once.
  const over = (n, ...marks) => marks.filter(m => n > m).length, under = (n, ...marks) => marks.filter(m => n < m).length
  const points = under(clock, ...marks.clock) + under(wounds, ...marks.wounds) + over(executions, ...marks.executions) + over(parries, ...marks.parries) - 2 * retries
  // Every second chance costs two points.
  return points > 7 ? 'S' : points > 5 ? 'A' : points > 3 ? 'B' : 'C'
}
const pilgrimMarks = { clock: [235, 165, 110], wounds: [20, 12, 6], executions: [5, 10], parries: [3, 7] }
const siegeMarks = { clock: [660, 570, 500], wounds: [50, 36, 22], executions: [25, 45], parries: [20, 45] }
// The shortest way to the next rank, in words, or nothing if it is an S.
export function toNextRank(s) {
  const marks = s.journey ? pilgrimMarks : siegeMarks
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
