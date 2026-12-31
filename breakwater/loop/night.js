// One night from the page's side: how it was set, what did the killing, and
// what the last page says about it.
import { letters, deliveryCount } from '../data/letters.js'
import { runs, validRun, duration, DEAD_LETTERS, letterGun, crewOf } from '../data/runs.js'
import { modern, guns } from '../data/guns.js'
import { ending, provision, nextLine } from './voyage.js'
import { ranks } from '../data/lines.js'
export function createNight(keep) {
  let set = {}, shots = {}, had = 0, from = 0
  return {
    get set() { return set },
    // day: the day's own night, or nothing for the player's choice.
    start(day, weapon = keep.settings.weapon, mode = keep.settings.mode) {
      shots = {}
      had = keep.deeds
      from = keep.step
      const {wind, kit}=keep.settings
      if (day) set={...day}
      else if (mode===DEAD_LETTERS) set={mode,wind,kit:0,weapon:letterGun(weapon)}
      else set={wind,kit,weapon,...(validRun(mode) && {mode}),second:keep.ended>0}
      return set
    },
    hear(events, state) {
      for (const e of events) {
        if (e.tag === 31) {
          const credit = state.mission?.mode ? events.find(t=>t.tag===103 && t.who===e.who) : null
          const id = credit?.kind ?? (e.kind === 2 ? 0 : e.kind === 4 || e.kind === 5 ? 12 : e.b || state.arms[state.me.slot].id)
          shots[id] = (shots[id] ?? 0) + 1
        }
        if (e.tag === 93) keep.page(e.kind)
        if (e.tag === 103 && e.b) keep.tag(modern.indexOf(e.kind))
      }
    },
    // Which three oaths are asked, or null for how it ends.
    answers: state => state.world.spare[1] === 1 ? [0, 1, 2].map(i => state.world.spare[2] >>> i * 8 & 255) : null,
    end(state, title) {
      const m = state.me, w = state.world, { mode,route,finish } = state.mission, t = mode===DEAD_LETTERS ? state.mission.progress/60 : finish || w.clock
      const r = keep.finish({ how: w.over, round: w.round, wind: set.wind ?? 1, kills: m.kills, heads: m.heads, gaffs: m.gaffs, secs: t, mode, route, weapon:set.weapon, ...(mode===DEAD_LETTERS && {points:state.mission.scores[0],marks:state.mission.secured}),campaign:Array.isArray(set.voyage), step: Math.max(w.quest, from), shots, daily: !!set.day })
      const fresh = []; for (let i = 0; i < 24; i++) if ((keep.deeds & ~had) >>> i & 1) fresh.push(i); const up = ranks.find(k => k[0] > w.round)
      const sheet = [[w.round, w.round === 1 ? 'round' : 'rounds'], [m.kills, 'put down'], [m.heads, 'by the head'], [m.gaffs, 'by boathook'], [duration(t), 'on watch']]
      if (mode===DEAD_LETTERS) {
        const id=letterGun(set.weapon), l=letters[id], won=w.over===runs[mode].win
        const {secured,scores}=state.mission, read=won && secured>=l.goal
        const high=Math.max(r.was,scores[0]), name=crewOf(id).name
        const count=deliveryCount(keep.mail)
        const next=count===modern.length ? 'A reply is waiting in Records' : count+'/6 delivered · Try for a new best'
        return { mode, fresh, title:read ? l.title : won ? 'Mailboat away' : 'Lost at sea',
          line:['Dead Letters',guns[id].name,(r.better?'New best ':'Best ')+high].join(' · '),
          sheet:[[scores[0],'points'],[secured+'/'+l.goal,l.label.toLowerCase()],[scores[1]+'×','best streak'],[m.kills,'kills'],[duration(t),'held']],
          coda:read ? '“'+l.text+'”  — '+name : won ? 'The boat sailed. '+name+'’s letter is still on the island.' : 'Stay alive until the boat leaves, two minutes after the first bell.',
          next:read ? next : !won && secured>=l.goal ? 'Target met · Hold until departure' : l.task+' · '+l.goal+' for a letter' }
      }
      if (mode) {
        const run = runs[mode], path = run.routes[route-1], won = w.over === run.win
        const record = r.better ? ` • New best, ahead by ${duration(r.was-Math.floor(t))}` : ''
        const goal = w.boat >= 2 ? 'Hold the landing and board' : run.plan[Math.min(2,Math.max(0,state.mission.stage-1))]
        if (r.voyage) {
          const v=r.voyage, finished=won && mode===4
          const summary=finished ? ending(v) : null
          const chapter='Chapter '+mode+' of 4 · '+run.name
          const line=[chapter,path?.name,won ? 'Complete' : 'Wave '+w.round].filter(Boolean).join(' · ')
          if (finished) sheet.splice(0,sheet.length,[duration(v.seconds),'campaign time'],[v.kills,'kills'],[v.falls,'falls'],[4,'chapters'])
          return { sheet,fresh,mode,campaign:true,finished,line,
            title:summary?.title ?? (won?path.ending:'Lost at sea'),
            coda:summary?.text ?? (won?path.coda+' '+nextLine(mode+1,route):goal),
            play:finished ? 'View records' : (won?'Next · '+runs[mode+1].name:'Retry · '+run.name),
            next:finished?'Your decisions and ending':won?provision(mode+1,route):'Earlier choices saved' }
        }
        return { sheet, fresh, mode, title:won ? path.ending : 'Lost at sea',
          line:[run.name,path?.name,won ? 'Complete' : 'Wave '+w.round].filter(Boolean).join(' · ')+record,
          coda:won ? path.coda : goal,
          next:won ? 'Try the other route or beat your time' : 'Try again with the same kit' }
      }
      return { title, line: `${r.better ? 'Your furthest yet. ' : ''}${r.rank}, round ${w.round}`, sheet, fresh, next: w.over === 1 ? keep.next(w.round, w.quest) : up ? `${up[1]} at round ${up[0]}` : '' }
    }
  }
}
