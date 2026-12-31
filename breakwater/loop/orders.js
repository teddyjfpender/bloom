import { runs, posts, LAST_BOAT, DEAD_AIR, BELL_HUNT, SIX_NAMES, crewOf } from '../data/runs.js'
import { guns } from '../data/guns.js'
import { refits, refitEffects } from '../data/shop.js'
import { runIcon } from './run-art.js'

// The chart, the corner of the screen and the journal describe the same
// objective. Distance and the next visible waypoint come from Watch.
export function orderOf(state, swap='Switch') {
  const { mission:m,world:w } = state
  const run = runs[m.mode], route = run.routes?.[m.route-1], p = posts[m.post]
  let action = run.plan[Math.min(2,Math.max(0,m.stage-1))]
  let detail = route?.name ?? run.style, progress, track = false
  if (m.mode === LAST_BOAT) {
    if (m.post===3) {
      detail = p.name
      if (w.boat===3) {
        action='Board the lifeboat'
        track=true
      } else {
        action = (m.inside ? 'Hold the landing' : 'Reach the landing')+' · '+Math.ceil(w.boat_t)+'s'
        progress = 1-w.boat_t*60/m.target
        track = !m.inside
      }
    } else if (p) {
      action = 'Collect '+p.name.toLowerCase()
      detail = p.place
      track = true
    } else if (m.secured) {
      action = 'Clear the wave'
      detail = route.name+' secured'
    }
  } else if (m.mode === DEAD_AIR) {
    const left = Math.ceil((m.target-m.progress)/60)
    detail = p.place
    if (!left) {
      action = 'Clear the wave'
      detail = 'Sent · '+m.secured+' of 3'
    } else {
      progress = m.progress/m.target
      track = !m.inside
      action = (track ? m.progress ? 'Resume signal' : 'Reach the relay' : !w.phase ? 'Stand by' : 'Hold the signal')+' · '+left+'s'
    }
  } else if (m.mode === SIX_NAMES) {
    const slot=state.me.slot, total=m.target
    const shown=k=>guns[state.arms[k].id].name+' '+m.scores[k]+'/'+total
    const done=m.scores[slot]>=total
    const bonus=m.route===1 ? 'Headshots ×2' : m.route===2 ? 'Inside 4 m ×2' : 'Each kill scores'
    action=done ? 'Switch · '+swap : shown(slot)
    detail=done ? shown(1-slot) : m.scores[1-slot]===total ? bonus : shown(1-slot)+' · '+swap
    if (m.progress===2*total) {
      action='Clear the survivors'
      detail=m.secured+' of 6 tags found'
    }
    progress=m.progress/(total*2)
  } else if (m.mode === BELL_HUNT) {
    const boss = w.boss && state.foes[w.boss-1], exposed = boss && boss.act===14
    if (boss) {
      action = exposed ? 'Aim for the helmet' : 'Shoot or hook the hose'
      const cable = state.cables[1]
      detail = exposed ? 'Armour down' : 'Air hose'
      progress = exposed ? 1-boss.u/1.6 : cable.tension
    } else if (m.stage===2) action = m.route===2 ? 'Stop the swimmers' : 'Break the Platers'
    else if (m.stage===3) action = 'Clear the escort'
  }
  return { run, route, action, detail, progress, track, post:p }
}

export function createOrders(root) {
  const card = document.createElement('div')
  card.id='orders'
  card.hidden=true
  card.innerHTML='<div><span></span><strong></strong></div><b></b><small></small><u><i></i></u><aside><em></em><span></span></aside>'
  const [hat,action,detail,bar,guide]=card.children, [icon,name]=hat.children
  const arrow = guide.firstChild, metres = guide.lastChild, fill = bar.firstChild
  root.append(card)
  let mode = 0
  const set = (el,text)=>{ if (el.textContent!==text) el.textContent=text }
  return {
    reset() { card.hidden=true; mode=0 },
    step(state,yaw,swap) {
      const m=state.mission
      if (!m.mode || state.world.over) {
        if (mode) { mode=0; card.hidden=true }
        return
      }
      const { run,action:text,detail:place,progress,track,post }=orderOf(state,swap)
      if (mode!==m.mode) {
        mode=m.mode
        icon.innerHTML=runIcon(run.icon)
        card.hidden=false
      }
      const counter=m.mode===SIX_NAMES ? m.secured+'/6 tags' : Math.min(3,m.stage)+'/3'
      set(name,run.name+' · '+counter)
      set(action,text)
      set(detail,place)
      const frame=progress!==undefined
      if (bar.hidden===frame) bar.hidden=!frame
      if (frame) {
        const scale='scaleX('+Math.max(0,Math.min(1,progress)).toFixed(3)+')'
        if (fill.style.transform!==scale) fill.style.transform=scale
      }
      // Inside pickup reach the bearing is more important than a long
      // route, especially when the case is directly below your hands.
      const near=m.inside && track, distance=near ? Math.hypot(post.x-state.me.x,post.z-state.me.z) : m.distance
      const point=track && distance>.4
      if (guide.hidden===point) guide.hidden=!point
      if (point) {
        const x=(near?post.x:m.guide_x)-state.me.x, z=(near?post.z:m.guide_z)-state.me.z
        const turn='rotate('+(yaw-Math.atan2(-x,-z)).toFixed(2)+'rad)'
        if (arrow.style.transform!==turn) arrow.style.transform=turn
        set(metres,Math.ceil(distance)+' m')
      }
    }
  }
}

export function journal(state) {
  const { run,route,action,detail } = orderOf(state), m=state.mission
  const steps=run.plan.map((item,i)=>{
    const done = state.world.over===run.win || m.stage>i+1 && i<2
    const now = i===Math.min(2,m.stage-1) && !done
    const label = i===1 && route ? route.name : item
    return `<li class="${done?'done':now?'now':''}"><b>${label}</b>${now?`<p>${action} · ${detail}</p>`:''}</li>`
  })
  const pair=m.mode!==SIX_NAMES ? '' : state.arms.map(({id},k)=>{
    const name=crewOf(id), marks=m.scores[k]
    return `<article><h3>${guns[id].name} · ${marks}/${m.target}</h3>
      <p>${marks===m.target ? name.name+' · '+name.trade : 'Unread tag'}</p>
      <p>${refits[id]} · ${refitEffects[id]}</p></article>`
  }).join('')
  return `<div class="call"><h2>${run.name}</h2><ol>${steps.join('')}</ol></div>
    <div class="leaves">${pair}<article><h3>${run.style}</h3><p>${run.brief}</p></article>
    <article><h3>${run.voice} · ${route?.place ?? 'First call'}</h3><p>“${run.message}”</p>
    ${route?`<p>${state.world.over===run.win?route.coda:route.line}</p>`:''}</article></div>`
}
