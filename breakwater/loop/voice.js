// Who speaks, and when. Lines are asked for by what happened; the one that
// matters most is said, never two at once, and never one already heard tonight.
// What was said on other nights is remembered, so lines take turns.
import { lines, names } from '../data/lines.js'
export function createVoice({ sound, hud, keep, storage } = {}) {
  const cue = new Map(); lines.forEach((l, i) => cue.set(l.on, [...cue.get(l.on) ?? [], { ...l, i }]))
  let heard, wait = [], busy = 0, still = 0, done, was, first = false; const said = keep?.said ?? {}
  let linked=false
  const messages=[]
  const reset = (crossing=false) => { linked=crossing; messages.length=0; sound?.silence?.(); heard = new Set(); wait = []; busy = 0; still = 0; done = new Set(); was = { hp: 100, tide: 0, half: false }; first = false }; reset()
  // Ask for a line. late: say it after this many seconds, if it still makes sense.
  function ask(on, { late = 0, once = true } = {}) {
    if (once && done.has(on)) return; const list = (cue.get(on) ?? []).filter(l => !heard.has(l.i)); if (!list.length) return; done.add(on); const least = Math.min(...list.map(l => said[l.i] ?? 0)), l = list.filter(l => (said[l.i] ?? 0) === least)[0]
    heard.add(l.i); wait.push({ ...l, late, age: 0 })
  }
  function say(l,world) {
    // Log only calls that reach the receiver. The clock is Watch time
    // so a pause, a replay or a device change never dates a call twice.
    if (messages.length===24) messages.shift()
    messages.push({ i:l.i, round:world.round, elapsed:Math.floor(world.clock||0) })
    const time = sound?.speak?.(l.say, l.who) ?? 2.5; busy = Math.max(1.7, time) + .5; said[l.i] = (said[l.i] ?? 0) + 1; hud?.subtitle?.(names[l.who], l.say, Math.max(2.2, time + .9)); keep?.save?.()
  }
  const early = { gaff: 0, head: 0 }
  return {
    ask, reset, get messages(){ return messages }, stop() { wait = []; busy = 0; sound?.silence?.() }, get waiting() { return wait.length },
    step({ dt, state, events, me, foes }) {
      const w = state.world, m = state.me, quiet = !foes.some(f => f.state !== 0 && Math.hypot(f.x - me.x, f.z - me.z) < 7)
      const mission = state.mission, mode = mission?.mode
      const key = mode ? 'watch:'+mode : ''
      const chapter = mode && (linked || mission.legacy)
      const finale = mode===4 && mission.legacy
      if (mode && w.over) {
        // A rescue can interrupt a reply. The ending also needs to play
        // when the studio single-steps through the last game event.
        if (!was.ended) {
          was.ended=true
          wait=[]
          busy=0
          sound?.silence?.()
          hud?.clearSubtitle?.()
          if (w.over!==1) {
            const cue=finale ? 'cross:4:end:'+mission.legacy+mission.route : key+':end:'+mission.route
            ask(cue,{late:.3})
          }
        }
      } else if (mode) {
        if (!w.round) ask(chapter ? 'cross:'+mode+':'+mission.legacy : key,{late:.3})
        if (mission.route) ask(key+':route:'+mission.route,{late:.15})
      }
      for (const e of events) {
        if (mode && w.over) break
        if (mode) {
          // Keep operational calls (damage, flankers, prices) in every
          // watch. Story and automatic doors belong to tonight's crew.
          if (e.tag===80 || e.tag===81) {
            if (mode===5 && e.tag===80 && e.value>1) ask(e.value===2 ? 'watch:5:second' : 'watch:5:third')
            if (e.tag===81 && e.value===2) ask(finale ? 'cross:4:third' : key+':third',{late:1.1})
            continue
          }
          if (e.tag===87 || e.tag===94) continue
          if (e.tag===83 && e.kind===14) { ask(key+':diver'); continue }
          if (e.tag===31 && state.foes[e.who]?.kind===7) { ask(key+':down',{late:.6}); continue }
          if (mode===4 && e.tag===103 && e.b) ask('tag:'+e.kind,{late:.25})
          if (mode===2 && e.tag===102 && e.kind===5 && mission.charge) ask('cross:2:hook')
          if (e.tag===102 && e.kind===1) ask(key+':cargo:'+mission.route)
          if (e.tag===102 && e.kind===2 && e.value!==4) ask(key+(e.value===7 ? ':sent:'+mission.route : ':post:'+e.value))
          if (e.tag===96 && e.kind===2) { ask(key+':hold:'+mission.route); continue }
        }
        if (e.tag === 80) { ask('round:' + e.value, { late: e.value === 1 ? .8 : 2.6 }); if (w.night && e.value > 13) ask('crewname', { late: 5 }) } if (e.tag === 81) { ask('cleared:' + e.value, { late: 1.6 }); early.gaff++ }
        if (e.tag === 82) ask('turn', { late: .7, once: false }); if (e.tag === 45) ask('learned', { late: .4, once: false }); if (e.tag === 51) ask('down', { once: false }); if (e.tag === 52) ask('up', { late: .8, once: false })
        // A full magazine or incompatible fitting has its own prompt.
        if (e.tag === 85 && e.value === 1) ask('poor', { late: .3 })
        if (e.tag === 85 && e.value === 2) ask('nopower', { late: .3 })
        if (e.tag === 66 && e.kind === 1) ask('power', { late: 1.2 }); if (e.tag === 87) ask('door:' + e.kind, { late: 1 }); if (e.tag === 91) ask('built', { late: 1.4, once: false }); if (e.tag === 92) ask('refitted', { late: 1.6 }); if (e.tag === 90) ask('haul', { late: 1 })
        if (e.tag === 98 && (e.kind === 4 || e.kind === 5)) ask('many', { late: 1, once: false }); if (e.tag === 83 && e.kind === 14 && w.phase !== 3) ask('boss', { late: 1 }); if (e.tag === 43) ask('hose', { late: .3 }); if (e.tag === 31 && state.foes[e.who]?.kind === 7) ask('bossdead', { late: 2.4 })
        if (e.tag === 93) ask('page:' + e.kind, { late: 2 }); if (e.tag === 96) ask({ 2: 'boat', 3: 'landed' }[e.kind] ?? '', { late: .6 }); if (e.tag === 97) { wait = []; ask({ 2: 'away', 3: 'home' }[w.over] ?? '', { late: .8 }) }
        if (e.tag === 94) { const on = { 1: 'turbines', 3: 'key', 15: 'prisms', 20: 'crane', 21: 'shackle', 22: 'winch', 23: 'prism', 25: 'hutopen', 27: 'tapwrong', 28: 'bellup', 30: 'long1', 31: 'long2', 32: 'long3', 33: 'edda', 34: 'edda2', 35: 'bell', 36: 'keep', 16: 'signed' }[e.kind]; if (on) ask(on, { late: { 3: 4, 25: 1.2, 16: 1.6 }[e.kind] ?? .8 }); if (e.kind === 25) ask('hutopen2', { late: 5 }); if (e.kind === 16) ask('signed2', { late: 7 }) }
      }
      if (!mode && w.round === 1 && m.kills > 0 && !m.gaffs) ask('early:gaff', { late: 1.5 }); if (!mode && w.round === 2 && m.kills > 8 && m.heads < 3) ask('early:head', { late: 1 })
      if (m.hp < 34 && was.hp >= 34 && w.over === 0) ask('low', { late: .3, once: false })
      was.hp = m.hp
      const last = w.round > 3 && w.phase === 1 && w.remaining === 1
      if (last && !w.over) ask('last')
      if (w.spare[5] === 2 && w.quest_t > .66) ask('half'); if (!mode && !first && Math.hypot(me.x - 20.75, me.z + 13) < 2.4) { first = true; ask('hut') }
      busy -= dt; still = quiet ? still + dt : 0; for (const l of wait) { l.late -= dt; if (l.late <= 0) l.age += dt }
      // An old line is worse than none; a line that matters cuts the queue.
      wait = wait.filter(l => (l.on !== 'last' || last) && (l.on!=='cross:2:hook' || mission?.charge) && l.age < [0, 14, 9, 12][l.w]); if (busy > 0) return
      const next = wait.filter(l => l.late <= 0 && (l.w > 1 || still > 1.2)).sort((a, b) => b.w - a.w || b.age - a.age)[0]; if (next) { wait.splice(wait.indexOf(next), 1); say(next,w) }
    }
  }
}
