// Short runs with the full locomotion, collision, combat and animation code.
// node tools/pilgrimage.mjs [player] [suit] [seeds] [path] [starter]
// Example: node tools/pilgrimage.mjs casual warden 6 risk dash
import { bots, duel } from './duel.mjs'
import assert from 'node:assert/strict'

const [player = 'plain', suit = 'warden', seeds = '4', path = 'mix', starter = 'mix'] = process.argv.slice(2)
const aggregate = {}
const room = key => aggregate[key] ??= { total: 0, wounds: 0, time: 0, falls: 0 }
const run = room('run')
for (let i = 1; i <= Number(seeds); i++) {
  const seed = i * 17123 + 71
  let plan = null, start = 0, hurt = 0
  const track = (s, fallen) => {
    const k = room(plan.task + (plan.risk ? '*' : ''))
    k.total++
    k.time += s.clock - start
    k.wounds += s.wounds - hurt
    if (fallen) k.falls++
  }
  const log = (e, s) => {
    if (e.type === 'vesper') {
      if (plan) track(s, false)
      plan = s.journey.path.at(-1); hurt = s.wounds; start = s.clock
    }
    assert.ok(Number.isFinite(s.x + s.z + s.health))
  }
  const pick = (s, rnd) => {
    const j = s.journey
    if (j.prompt === 'starter' && starter !== 'mix') return s.offer.findIndex(b => b.family === starter)
    if (j.prompt === 'route' && path !== 'mix') return Number(path === 'risk')
    if (j.prompt === 'reward' && starter !== 'mix') return Math.max(0, s.offer.findIndex(b => b.family === starter))
    return Math.floor(rnd() * s.offer.length)
  }
  const result = duel(suit, bots[player], { seed, night: { pilgrimage: true, seed }, limit: 600, log, pick })
  const s = result.s
  track(s, !result.won)
  run.total++; run.time += s.clock; run.wounds += s.wounds; run.falls += Number(!result.won)
  const trace = s.journey.path.map(o => o.roomId + '/' + o.task + (o.risk ? '*' : '')).join(' ')
  if (!s.over) console.log('Stuck', seed, s.stage, s.reward ?? s.goal, [s.x, s.z], s.foes.filter(f => !f.out).map(f => [f.kind, f.x, f.z, f.hp]))
  assert.ok(s.over, 'No ending for ' + trace)
  assert.ok(s.journey.path.every((r, n, a) => !n || r.roomId !== a[n - 1].roomId && r.task !== a[n - 1].task))
  assert.ok(new Set(s.boons).size === s.boons.length)
  console.log(seed, s.over, Math.round(s.clock) + 's', s.wounds + ' hits', s.boons.join(' '), '|', trace)
}
const title = [player, suit, path, starter].join('/')
for (const [k, v] of Object.entries(aggregate)) console.log(title, k, v.total, k === 'run' ? 'runs,' : 'rooms,', v.falls, 'falls,', (v.wounds / v.total).toFixed(1), 'hits,', (v.time / v.total).toFixed(1), 'seconds')
