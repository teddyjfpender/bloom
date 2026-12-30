// What each upgrade is worth: node tools/boons.mjs [deal|solo] [nights a class] [bot]
// deal: whole nights with hands dealt and picked at random. A win rate with and
//   without each upgrade says whether it is a must or a dud.
// solo: one upgrade taken after stage 1 and nothing else all night, on the same
//   seeds as a night with none, so its own work can be seen.
import { spawn } from 'node:child_process'
import { availableParallelism } from 'node:os'
import { bots, duel } from './duel.mjs'
import { boons } from '../design/run.js'
const [mode = 'deal', runs = '24', bot = 'skilled', part] = process.argv.slice(2), classes = (process.env.CLASS ?? 'warden,sexton,vesper,stoker').split(','), ids = boons.map(b => b.id)
if (part) {
  const [c, id, from, to] = part.split(','), out = []
  for (let i = +from; i < +to; i++) {
    const by = {}, slain = {}, at = []; let dealt = 0, lost = 0, hit = 0, felled = 0, since = 0
    const r = duel(c, bots[bot], { seed: i + 1, limit: 1200, ...(mode === 'solo' && { pick: s => { s.offer = [boons.find(b => b.id === id) ?? { id: 'none' }]; queueMicrotask(() => {}); s.solo = id; return 0 } }), log: (e, s) => {
      if (mode === 'solo' && s.boons.length > (id === 'none' ? 0 : 1)) s.boons.length = id === 'none' ? 0 : 1
      if (e.type === 'chosen' && at.length < 7) at.push(e.id)
      if (s.stage < 2) return; since ||= s.clock
      if (e.type === 'struck') { dealt += Math.min(e.n, 99); by[e.by] = (by[e.by] ?? 0) + Math.min(e.n, 99) } if (e.type === 'felled' && e.by !== 'quelled') { felled++; slain[e.by] = (slain[e.by] ?? 0) + 1 } if (e.type === 'wounded') { lost += e.n; hit++ } } })
    out.push({ c, id, seed: i, won: r.won, stage: r.stage, clock: r.clock, times: r.times, boons: mode === 'solo' ? [id] : r.s.boons, minutes: (r.clock - since) / 60, dealt, felled, lost, hit, full: r.s.full, by, slain, executions: r.s.executions, last: r.s.last })
  }
  process.stdout.write(JSON.stringify(out)); process.exit()
}
const jobs = [], size = 2, list = mode === 'solo' ? ['none', ...(process.env.ONLY?.split(',') ?? ids)] : ['all']
for (let i = 0; i < +runs; i += size) for (const id of list) for (const c of classes) jobs.push([c, id, i, Math.min(+runs, i + size)].join())
let at = 0; const all = []; const work = async () => { while (at < jobs.length) { const j = jobs[at++]; all.push(...await new Promise(done => { let t = ''; const p = spawn(process.execPath, [process.argv[1], mode, runs, bot, j], { stdio: ['ignore', 'pipe', 'inherit'] }); p.stdout.on('data', d => { t += d }); p.on('close', () => done(JSON.parse(t))) })) } }
await Promise.all(Array.from({ length: +(process.env.JOBS ?? Math.max(1, availableParallelism() - 6)) }, work))
if (process.env.OUT) (await import('node:fs')).writeFileSync(process.env.OUT, JSON.stringify(all))
const mean = (l, f) => l.length ? l.reduce((a, r) => a + f(r), 0) / l.length : 0, pc = l => l.length ? `${Math.round(100 * mean(l, r => +r.won))}%` : '-', f1 = x => x.toFixed(1)
const row = l => [`${l.filter(r => r.won).length}/${l.length}`.padEnd(9), pc(l).padEnd(5), f1(mean(l, r => r.stage)).padEnd(6), f1(mean(l.filter(r => r.won), r => r.clock / 60)).padEnd(6), f1(mean(l, r => r.felled / r.minutes)).padEnd(6), f1(mean(l, r => r.dealt / r.minutes)).padEnd(7), f1(mean(l, r => 100 * r.lost / r.full / r.minutes)).padEnd(6)].join(' ')
const head = 'won       rate  stage  min    kills  damage  hurt'
if (mode === 'solo') { console.log('upgrade     ' + head + '    (kills, damage and armour lost, % of full, each a minute after stage 1)'); for (const id of list) { const l = all.filter(r => r.id === id), by = {}; for (const r of l) for (const k in r.by) by[k] = (by[k] ?? 0) + r.by[k]; const sum = Object.values(by).reduce((a, b) => a + b, 0); console.log(id.padEnd(11), row(l), Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([k, n]) => `${k} ${Math.round(100 * n / sum)}%`).join(', ')) } }
else { console.log('             ' + head); console.log('all'.padEnd(12), row(all)); for (const c of classes) console.log(c.padEnd(12), row(all.filter(r => r.c === c)))
  console.log('fell in 1 to 7', Array.from({ length: 7 }, (_, i) => all.filter(r => !r.won && r.stage === i + 1).length).join(' '), ' seconds a stage', Array.from({ length: 7 }, (_, i) => Math.round(mean(all.filter(r => r.won && r.times[i]), r => r.times[i]))).join(' '))
  // Later cards can only be held by those who lived to be dealt them, so compare among nights that got as far.
  const deep = all.filter(r => r.boons.length > 5); console.log(`\nof the ${deep.length} nights that reached the Prior with six upgrades: won with it, won without it`)
  for (const id of ids) { const a = deep.filter(r => r.boons.includes(id)), b = deep.filter(r => !r.boons.includes(id)), first = all.filter(r => r.boons[0] === id); console.log(id.padEnd(12), pc(a).padEnd(5), `of ${a.length}`.padEnd(8), pc(b).padEnd(5), ` taken first: ${pc(first)} of ${first.length}`.padEnd(28), `kills ${f1(mean(a, r => r.felled / r.minutes))} against ${f1(mean(b, r => r.felled / r.minutes))}`) } }
