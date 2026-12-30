// One night from the page's side: how it was set, what did the killing, and
// what the last page says about it.
import { ranks } from '../data/lines.js'
export function createNight(keep) {
  let set = {}, shots = {}, had = 0, from = 0
  return {
    get set() { return set },
    // day: the day's own night, or nothing for the player's choice.
    start(day, weapon = keep.settings.weapon) { shots = {}; had = keep.deeds; from = keep.step; return set = day ? { ...day } : { wind: keep.settings.wind, kit: keep.settings.kit, weapon, second: keep.ended > 0 } },
    hear(events, state) { for (const e of events) { if (e.tag === 31) { const id = e.kind === 2 ? 0 : e.kind === 4 || e.kind === 5 ? 12 : state.arms[state.me.slot].id; shots[id] = (shots[id] ?? 0) + 1 } if (e.tag === 93) keep.page(e.kind) } },
    // Which three oaths are asked, or null for how it ends.
    answers: state => state.world.spare[1] === 1 ? [0, 1, 2].map(i => state.world.spare[2] >>> i * 8 & 255) : null,
    end(state, title) {
      const m = state.me, w = state.world, r = keep.finish({ how: w.over, round: w.round, wind: set.wind ?? 1, kills: m.kills, heads: m.heads, gaffs: m.gaffs, secs: w.clock, step: Math.max(w.quest, from), shots, daily: !!set.day }), t = w.clock
      const fresh = []; for (let i = 0; i < 24; i++) if ((keep.deeds & ~had) >>> i & 1) fresh.push(i); const up = ranks.find(k => k[0] > w.round)
      return { title, line: `${r.better ? 'Your furthest yet. ' : ''}${r.rank}, round ${w.round}`, sheet: [[w.round, w.round === 1 ? 'round' : 'rounds'], [m.kills, 'put down'], [m.heads, 'by the head'], [m.gaffs, 'by boathook'], [`${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`, 'on watch']], fresh, next: w.over === 1 ? keep.next(w.round, w.quest) : up ? `${up[1]} at round ${up[0]}` : '' }
    }
  }
}
