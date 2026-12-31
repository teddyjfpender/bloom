// Real rules, real map, a player who will not play fair: one who camps in a
// corner, runs in loops, hides behind a tomb, charges, or just stands there.
// node tools/siege.mjs [seeds] [style|all] [stages]. Health is topped up so that
// every fight runs its 45 s. Needs the hunt, the new map and its arena merged.
//   stuck    share of time a body far from the player went nowhere for 2.5 s
//   line     share of time five or more near bodies stood in one narrow wedge
//   blind    hits from out of view with under half a second's warning
//   pairs    hits that came within 0.6 s of the one before
//   surge    most bodies arriving within one second
//   maxwind  most wind-ups at once.  dullest  longest spell with none
import { readFileSync } from 'node:fs'
import { rewardWalk } from './rewards.cjs'
const R = new URL('../', import.meta.url).href
const { resolve, contactTime } = await import(R + 'design/schema.js'), { createPlay, suitRadius } = await import(R + 'design/play.js'), motion = await import(R + 'design/motion.js'), { maps } = await import(R + 'afterglow/maps.js')
const code = new WebAssembly.Module(readFileSync(new URL('../afterglow/studio/studio.wasm', import.meta.url))), file = JSON.parse(readFileSync(new URL('../design/vigil.json', import.meta.url))), { createArena, createWays } = await import(R + 'design/arena.js'), solid = createArena({ map: maps.necropolis, seed: 1 }).state, map = { ...maps.necropolis, stones: solid.stones, walls: solid.walls }, hyp = Math.hypot, wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
const around = createWays(map)
const [half, near, end] = map.hall, doc = resolve(file, 'warden'), room = suitRadius(doc)
export const styles = {
  corner: s => { const x = s.x > 0 ? half - .2 : .2 - half, z = s.z > 0 ? end - .2 : near + .2; return { to: [x, z], face: [0, s.z > 0 ? -8 : 8], fight: true } },
  // Round and round one block at a run, never stopping.
  loop: (s, t) => { const [x, z, w, d] = map.walls[3], q = [[x - w - 1.9, z + d + 1.9], [x + w + 1.7, z + d + 1.9], [x + w + 1.7, z - d - 1.9], [x - w - 1.9, z - d - 1.9]]; s.leg ??= 0; if (hyp(q[s.leg][0] - s.x, q[s.leg][1] - s.z) < 1) s.leg = (s.leg + 1) % 4; return { to: q[s.leg], run: true } },
  circle: (s, t) => { const a = t * .85; return { to: [Math.cos(a) * 5.2, -2.5 + Math.sin(a) * 4], run: true } },
  tomb: (s, t, foes) => { const [x, z] = [3.6, 2.6]; let ax = 0, az = 0; for (const f of foes) { ax += f.x - x; az += f.z - z } const l = hyp(ax, az) || 1; return { to: [x - ax / l * 2, z - az / l * 2], fight: true } },
  charge: (s, t, foes) => { const l = foes.map(f => [foes.filter(o => hyp(o.x - f.x, o.z - f.z) < 3).length - hyp(f.x - s.x, f.z - s.z) * .15, f]).sort((a, b) => b[0] - a[0])[0]?.[1]; return { to: l ? [l.x, l.z] : [0, 0], run: true, fight: true } },
  open: () => ({ to: [0, -2.5], fight: true }),
  passive: () => ({ to: [0, -2.5] })
}
export function siege(style, { seed = 1, stage = 1, time = 45, see } = {}) {
  const p = createPlay({ code, contact: () => contactTime(doc), seed: seed * 7919, map }), s = p.state; if (stage > 1) p.begin(stage); s.z = -2.5
  const m = { n: 0, stuck: 0, line: 0, lineN: 0, hits: 0, blind: 0, blindBy: {}, pairs: 0, triples: 0, surge: 0, dull: 0, dullest: 0, body: 0, clips: 0, wound: 0, walled: 0, maxWind: 0, lead: [], slow: 0, stalls: [], spawnTimes: [] }
  const track = new Map(), hitsAt = [], arrived = []; let aim = 0, quiet = 0
  for (let i = 0; i < time * 60; i++) {
    const pickup = rewardWalk(p, around, s.arena, 1.12 + room, aim)
    const t = i / 60; if (s.offer) p.choose(0); if (s.over) break; const foes = s.foes.filter(f => !f.out), want = styles[style](s, t, foes); let n = null, nd = 99; for (const f of foes) { const d = hyp(f.x - s.x, f.z - s.z); if (d < nd) { nd = d; n = f } }
    const a = { x: 0, y: 0 }, dx = want.to[0] - s.x, dz = want.to[1] - s.z, d = hyp(dx, dz)
    // The camera follows the nearest foe if fighting, or the way of travel, at a human rate.
    const look = want.fight && n ? Math.atan2(s.x - n.x, s.z - n.z) : want.run && d > .3 ? Math.atan2(-dx, -dz) : want.face ? Math.atan2(s.x - want.face[0], s.z - want.face[1]) : aim; aim = wrap(aim + wrap(look - aim) * .08); a.aim = aim
    if (d > .4) { const w = Math.atan2(-dx, -dz) - aim; a.x = -Math.sin(w); a.y = Math.cos(w); a.sprint = !!want.run }
    if (want.fight && nd < 3.4) a.slash = i % 14 < 3
    const was = new Map(foes.map(f => [f, [f.x, f.z]])); s.health = s.full; if (s.clip === 'death') break
    p.step(1 / 60, pickup ?? a, doc); s.furnace = 0; const now = s.clock
    for (const e of s.events.splice(0)) if (e.type === 'howl' && e.behind) for (const f of foes) if (hyp(f.x - e.x, f.z - e.z) < .3) (track.get(f) ?? {}).howl = now
    const live = s.foes.filter(f => !f.out && !(f.rise > 0)); let winding = 0, fight = false
    for (const f of live) {
      m.body++; let k = track.get(f); if (!k || f.seed !== k.seed) track.set(f, k = { seed: f.seed, px: f.x, pz: f.z, pt: now, seenAt: -9, near: false, born: now, howl: -9, told: -9 })
      const dd = hyp(f.x - s.x, f.z - s.z), off = Math.abs(wrap(Math.atan2(f.x - s.x, f.z - s.z) - s.aim - Math.PI)); if (off < .85) k.seenAt = now
      if (s.threats?.some(q => q.i === f.i)) k.told = k.told > 0 && now - k.toldEnd < .3 ? k.told : now, k.toldEnd = now
      const helpless = f.down > 0 || f.reel > 0 || f.daze > 0 || f.move || f.check > 0 || f.gripped || f.flung > 0; if (f.move && !f.landed) { winding++; fight = true; if (!k.wind) { k.wind = now; k.first = Math.max(k.seenAt, 0) } } else k.wind = 0
      if (helpless || dd < 4.5 || f.post || f.kind === 'cantor' || f.lost > 3) { k.px = f.x; k.pz = f.z; k.pt = now } else if (hyp(f.x - k.px, f.z - k.pz) > .8) { k.px = f.x; k.pz = f.z; k.pt = now } else if (now - k.pt > 2.5) { m.stuck++; if (!k.said) { k.said = true; m.stalls.push([f.kind, +f.x.toFixed(1), +f.z.toFixed(1), +dd.toFixed(1)]) } }
      for (const [x, z, w, dp] of map.walls) if (Math.abs(f.x - x) < w && Math.abs(f.z - z) < dp) m.walled++
      const close = dd < 2.6; if (close && !k.near) arrived.push(now); k.near = close ? true : dd > 3.6 ? false : k.near
    }
    m.maxWind = Math.max(m.maxWind, winding); if (foes.length > 2 && !fight) { quiet += 1 / 60; m.dullest = Math.max(m.dullest, quiet) } else quiet = 0; if (quiet > 3) m.dull++
    if (s.wounds > m.wound) { m.wound = s.wounds; m.hits++; const hitters = s.foes.filter(f => f.move && f.landed && f.t < .03); for (const f of hitters) { const k = track.get(f), off = Math.abs(wrap(Math.atan2(f.x - s.x, f.z - s.z) - s.aim - Math.PI)), warned = Math.max(now - k.seenAt < 1.5 ? 1 : 0, k.told > 0 ? now - k.told : 0, k.howl > 0 && now - k.howl < 4 ? now - k.howl : 0); if (off > .85) { m.lead.push(warned); if (warned < .5) { m.blind++; m.blindBy[f.kind + ':' + f.name] = (m.blindBy[f.kind + ':' + f.name] ?? 0) + 1 } } } hitsAt.push(now) }
    // In a line: five or more on their feet between 2 and 12 m, all in one narrow wedge.
    const pack = live.filter(f => { const r = hyp(f.x - s.x, f.z - s.z); return r < 12 && f.kind !== 'cantor' }); if (pack.length > 4) { m.lineN++; const c = pack.map(f => Math.atan2(f.x - s.x, f.z - s.z)), x = c.reduce((q, b) => q + Math.sin(b), 0), z = c.reduce((q, b) => q + Math.cos(b), 0), mean = Math.atan2(x, z); if (c.filter(b => Math.abs(wrap(b - mean)) < .35).length >= pack.length * .85) m.line++ }
    m.n++; see?.(t, s, p)
  }
  hitsAt.forEach((h, i) => { if (hitsAt[i + 1] - h < .6) m.pairs++ }); for (let i = 0; i < arrived.length; i++) m.surge = Math.max(m.surge, arrived.filter(x => x >= arrived[i] && x < arrived[i] + 1).length)
  m.stage = s.stage; m.wounds = s.wounds; m.time = m.n / 60; m.felled = s.felled; return m
}
if (process.argv[1]?.endsWith('siege.mjs')) {
  const [seeds = '8', only = 'all', list = '1,2,4,6'] = process.argv.slice(2), sum = (a, k) => a.reduce((x, m) => x + m[k], 0)
  console.log('style    stage  stuck%  line%  hits/min blind  pairs/hit surge maxwind dullest dull% inwall felled/min')
  for (const st of only === 'all' ? Object.keys(styles) : only.split(',')) { const stalls = {}, by = {}; for (const stage of list.split(',').map(Number)) {
    const r = Array.from({ length: +seeds }, (_, i) => siege(st, { seed: i + 1 + +(process.env.FROM ?? 0), stage })), min = sum(r, 'time') / 60, f = (v, d = 1) => v.toFixed(d).padStart(6)
    for (const m of r) { for (const q of m.stalls) { const k = q[0] + '@' + Math.round(q[1]) + ',' + Math.round(q[2]); stalls[k] = (stalls[k] ?? 0) + 1 } for (const k in m.blindBy) by[k] = (by[k] ?? 0) + m.blindBy[k] }
    console.log(st.padEnd(9), stage, f(100 * sum(r, 'stuck') / sum(r, 'body'), 2), f(100 * sum(r, 'line') / Math.max(1, sum(r, 'lineN'))), f(sum(r, 'hits') / min), f(sum(r, 'blind'), 0), f(sum(r, 'pairs') / Math.max(1, sum(r, 'hits')), 2), f(Math.max(...r.map(m => m.surge)), 0), f(Math.max(...r.map(m => m.maxWind)), 0), f(Math.max(...r.map(m => m.dullest))), f(100 * sum(r, 'dull') / sum(r, 'n')), f(sum(r, 'walled'), 0), f(sum(r, 'felled') / min))
  } console.log('   stalls', JSON.stringify(stalls), 'blind', JSON.stringify(by)) }
}
