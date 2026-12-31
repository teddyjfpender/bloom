// What this browser remembers of the island: settings of this game alone, nights
// stood, deeds, pages, and the optional campaign checkpoint.
import { deeds, rankOf, steps } from '../data/lines.js'
import { modern } from '../data/guns.js'
import { dayOf } from '../data/shop.js'
import { letterIndex } from '../data/letters.js'
import { runs as watches, validRun, recordId, DEAD_LETTERS, SIX_NAMES, letterGun } from '../data/runs.js'
import { restoreVoyage, settleChapter } from './voyage.js'
import { layout } from './bindings.js'
const slot = 'bloom.breakwater.v1'
export const choices = { quality: ['balanced','fast','detail'], fps: [false,true], shake: [0,25,50,75,100], bob: [0,25,50,75,100], surge: [0,50,100], view: [0, 1], blood: ['full', 'less', 'brine'], help: [0, 25, 50, 75, 100], words: ['normal', 'large'], subs: [true, false], wind: [0, 1, 2], kit: [0, 1, 2, 3], weapon: [1, ...modern], mode: watches.map((_,i)=>i), entries: ['behind', 'nearby', 'off'] }
const settings = { quality: 'balanced', fps: false, shake: 100, bob: 100, surge: 100, view: 0, blood: 'full', help: 50, words: 'normal', subs: true, wind: 1, kit: 0, weapon: 1, mode: 0, entries: 'behind' }, num = (v, d = 0) => Number.isFinite(v) && v >= 0 ? v : d
export function createKeep(storage) {
  let data = {}; try { data = JSON.parse(storage?.getItem(slot) || '{}') ?? {} } catch { }
  const own = { ...settings }; for (const k in choices) if (choices[k].includes(data.settings?.[k])) own[k] = data.settings[k]
  const k = {
    voyage: restoreVoyage(data.voyage),
    layout: layout(data.layout), settings: own, said: { ...data.said }, deeds: num(data.deeds) >>> 0, pages: num(data.pages) >>> 0, taught: num(data.taught), nights: num(data.nights), stuck: num(data.stuck), step: num(data.step), ended: num(data.ended), day: num(data.day), dayRound: num(data.dayRound),
    // Compare each ending at each wind separately. A short watch can never
    // advance the tower quest or overwrite a survival or daily record.
    tags: num(data.tags) & 63,
    mail: Array.from({length:modern.length*3},(_,i)=>({
      high:num(data.mail?.[i]?.high), marks:num(data.mail?.[i]?.marks), wins:num(data.mail?.[i]?.wins)
    })),
    routes: Array.from({length:SIX_NAMES*6},(_,i)=>({
      best:num(data.routes?.[i]?.best), wins:num(data.routes?.[i]?.wins)
    })),
    best: [0, 1, 2].map(i => num(data.best?.[i])), arms: { ...data.arms }, runs: (Array.isArray(data.runs) ? data.runs : []).slice(0, 8),
    save() { try { const { layout, settings, said, deeds, pages, taught, nights, stuck, step, ended, day, dayRound, best, arms, runs, routes, tags, voyage, mail } = k; storage.setItem(slot, JSON.stringify({ layout, settings, said, deeds, pages, taught, nights, stuck, step, ended, day, dayRound, best, arms, runs, routes, tags, voyage, mail })) } catch { } },
    // Turn a setting to its next value, or the one before.
    turn(key, by = 1) { const list = choices[key]; own[key] = list[(list.indexOf(own[key]) + by + list.length) % list.length]; k.save(); return own[key] },
    deed(n) { if (n > 23 || k.deeds & 1 << n) return null; k.deeds = (k.deeds | 1 << n) >>> 0; k.save(); return deeds[n] },
    tag(i) {
      if (!Number.isInteger(i) || i<0 || i>=6 || k.tags & 1<<i) return
      k.tags |= 1<<i
      k.save()
    },
    page(n) { k.pages |= 1 << n - 1; k.save() },
    get count() { let n = 0; for (let i = 0; i < 24; i++) n += k.deeds >>> i & 1; return n },
    // Three nights that got no further, and the log says it plainly.
    get plain() { return k.stuck >= 3 },
    // The day's own night counts once a day.
    get dayDone() { return k.day === dayOf() },
    // how: 1 fell, 2 left by boat, 3 the ending. Returns what the end page says.
    finish({ how, round, wind = 1, kills, heads, gaffs, secs, step, shots = {}, daily = false, when = new Date(), mode = 0, route = 0, weapon = 1, campaign = false, points=0, marks=0 }) {
      const first = !k.nights
      let better = false, was = k.best[wind]
      k.nights++
      mode = daily ? 0 : validRun(mode)
      const timed=mode===DEAD_LETTERS
      const voyage=mode && !timed && campaign ? settleChapter(k.voyage,{mode,how,route,secs,kills}) : null
      if (timed) {
        weapon=letterGun(weapon)
        const mark=k.mail[letterIndex(weapon,wind)]
        was=mark.high
        better=num(points)>was
        if (better) mark.high=points
        if (how===watches[mode].win) {
          mark.wins++
          mark.marks=Math.max(mark.marks,num(marks))
        }
      } else if (mode) {
        if (!campaign && watches[mode].win === how && (route === 1 || route === 2)) {
          const mark = k.routes[recordId(mode,route,wind)]
          was = mark.best
          const time = Math.max(1,Math.floor(secs))
          better = !was || time < was
          if (better) mark.best = time
          mark.wins++
        }
      } else {
        better = round > was
        if (better) k.best[wind] = round
        if (step > k.step) { k.step = step; k.stuck = 0 } else k.stuck++
        if (how === 3) { k.ended++; k.stuck = 0; k.step = 0 }
      }
      if (daily && !k.dayDone) { k.day = dayOf(when); k.dayRound = round } for (const id in shots) k.arms[id] = (k.arms[id] ?? 0) + shots[id]
      k.runs = [{ on: dayOf(when), how, round, wind, kills, heads, gaffs, secs: mode ? Math.floor(secs) : Math.round(secs), daily, mode, route, weapon, ...(campaign && !timed && {campaign:true}), ...(timed && {points:num(points)}) }, ...k.runs].slice(0, 8); k.save(); return { first, ...(voyage && { voyage }), better: better && (mode ? !!was : !first), was, rank: rankOf(round) }
    },
    // One reason to stand up again, the nearest first.
    next(round, step) {
      const near = [[2, 'The first flood comes at round 3.'], [4, 'Round 5 puts out every lamp.'], [7, 'Round 8 is Big Water.'], [9, 'She walks ashore at round 10.'], [12, 'Nobody can see in round 13.'], [14, 'The wreck lies bare at round 15.'], [19, 'Round 20. Cut through the reinforced hose.']].find(r => round <= r[0] && round >= r[0] - 2)
      return near?.[1] ?? (step < 7 ? `The log: ${steps[step].title.toLowerCase()}.` : 'The horn sounds again tomorrow.')
    }
  }; return k
}
