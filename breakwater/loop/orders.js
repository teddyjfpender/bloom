import { letters } from '../data/letters.js'
import { runs, posts, LAST_BOAT, DEAD_AIR, BELL_HUNT, SIX_NAMES, crewOf, DEAD_LETTERS, duration } from '../data/runs.js'
import { map } from '../data/map.js'
import { guns } from '../data/guns.js'
import { refits, refitEffects } from '../data/shop.js'
import { provision } from './voyage.js'
import { runIcon } from './run-art.js'

// A new hose is visible on the way in, before Watch accepts a shot.
// The exposed pose spans 1.6 units over seven seconds (nine with help).
export function diverOrder(state) {
  const f = state.foes[state.world.boss-1]
  if (!f || f.state===8) return null
  const hose=state.cables[1]
  if (f.act===14 && (f.state===2 || f.state===3)) {
    const progress=Math.max(0,1-f.k/1.6)
    const seconds=Math.ceil(progress*(state.mission.mode===BELL_HUNT && state.mission.legacy===1 ? 9 : 7))
    return { action:'Aim for the helmet', detail:'Armour down · '+seconds+' s', progress, cue:'Aim for the helmet · '+seconds+' s' }
  }
  if (f.state===0 || !hose.on || hose.state!==0) {
    return { action:'Wait for her to land', detail:'Hose protected', cue:'Wait for her to land' }
  }
  const pct=Math.ceil(hose.tension*100)
  const detail=state.world.round>15 ? 'Reinforced hose' : 'Air hose'
  const action='Shoot or hook the hose'
  const cue=(state.world.round>15 ? 'Shoot or hook the reinforced hose' : action)+' · '+pct+'%'
  return { action, detail:detail+' · '+pct+'%', progress:hose.tension, cue }
}

// The chart, the corner of the screen and the journal describe the same
// objective. Distance and the next visible waypoint come from Watch.
export function orderOf(state, swap='Switch', hook='Boathook') {
  const { mission:m,world:w } = state
  const run = runs[m.mode], route = run.routes?.[m.route-1], p = posts[m.post]
  let action = run.plan[Math.min(2,Math.max(0,m.stage-1))]
  let detail = route?.name ?? run.style, progress, track = false
  if (m.mode===DEAD_LETTERS) {
    const l=letters[state.arms[0].id]
    const left=Math.max(0,Math.ceil((m.target-m.progress)/60))
    const streak=state.me.streak_t>0 ? Math.min(4,state.me.streak) : 0
    const ready=m.secured>=l.goal
    action=`${duration(left)} · ${m.scores[0]} pts`+(streak>1 ? ' · '+streak+'×' : '')
    detail=!left && state.me.down ? 'Get a kill to stand up' :
      ready ? 'Target met · Stay alive' : `${l.label} · ${m.secured}/${l.goal}`
    progress=streak ? state.me.streak_t/3.2 : 0
  } else if (m.mode === LAST_BOAT) {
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
    if (m.charge && m.inside) detail='Charged hook · '+hook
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
    const target=diverOrder(state)
    if (target) {
      action=target.action
      detail=target.detail
      progress=target.progress
    } else if (m.stage===2) action = m.route===2 ? 'Stop the swimmers' : 'Break the Platers'
    else if (m.stage===3) action = 'Clear the escort'
  }
  return { run, route, action, detail, progress, track, post:p }
}

// The supply mark is optional in survival. Watch uses the same live
// offers and route as the rack. A blocked room never gets a HUD arrow.
export function supplyOrder(state) {
  const s=state.supply
  if (!s?.gun || state.mission.mode || state.world.over) return null
  const name=guns[s.gun].name
  let action='No matching rack', detail='Watch for cartridges'
  if (s.source) {
    const floor=map.floors.find(f=>f.name && f.box &&
      s.x>=f.box[0] && s.x<=f.box[2] && s.z>=f.box[1] && s.z<=f.box[3])
    action=floor?.name ?? 'Along the passage'
    if (s.source===1) {
      detail='Free cartridges · '+Math.max(0,Math.ceil(s.expires-state.world.clock))+'s'
    } else if (!s.distance) detail='Open a path · '+s.cost
    else if (s.cost>state.me.salvage) detail=(s.cost-state.me.salvage)+' short of '+s.cost
    else detail='Refill · '+s.cost+' salvage'
  }
  const atRack=s.source===2 && state.me.use_kind===20 && state.me.use_id===s.gun
  return { name,action,detail,track:s.distance>0 && !atRack }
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
    step(state,yaw,swap,jump='Jump',hook) {
      const m=state.mission
      const supply=state.supply
      const ammo=!m.mode && supply?.tracking ? supplyOrder(state) : null
      if (!m.mode && !ammo || state.world.over) {
        if (mode) { mode=0; card.hidden=true }
        return
      }
      const { run,action:text,detail:place,progress,track,post }=ammo ?? orderOf(state,swap,hook)
      const screen=ammo ? -1 : m.mode
      if (mode!==screen) {
        mode=screen
        icon.innerHTML=runIcon(ammo ? 'mag' : run.icon)
        card.hidden=false
      }
      const counter=m.mode===SIX_NAMES ? m.secured+'/6 tags' : Math.min(3,m.stage)+'/3'
      set(name,ammo ? ammo.name+' · Ammo' : run.name+' · '+counter)
      set(action,text)
      const path=ammo ? supply : m
      set(detail,track && path.climb ? 'Vault · '+jump : place)
      const frame=progress!==undefined
      if (bar.hidden===frame) bar.hidden=!frame
      if (frame) {
        const scale='scaleX('+Math.max(0,Math.min(1,progress)).toFixed(3)+')'
        if (fill.style.transform!==scale) fill.style.transform=scale
      }
      // Inside pickup reach the bearing is more important than a long
      // route, especially when the case is directly below your hands.
      const near=!ammo && m.inside && track
      const distance=near ? Math.hypot(post.x-state.me.x,post.z-state.me.z) : path.distance
      const point=track && distance>.4
      if (guide.hidden===point) guide.hidden=!point
      if (point) {
        const x=(near?post.x:path.guide_x)-state.me.x, z=(near?post.z:path.guide_z)-state.me.z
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
  const effect=m.legacy ? `<article><h3>The Seventh Voice · Chapter ${m.mode}</h3><p>${provision(m.mode,m.legacy)}</p></article>` : ''
  const brief=m.mode===DEAD_AIR && m.legacy===1 ? run.brief.replace('save a second','save two seconds') : run.brief
  const letter=m.mode===DEAD_LETTERS ? letters[state.arms[0].id] : null
  const job=letter ? `<article><h3>${crewOf(state.arms[0].id).name} · ${m.secured}/${letter.goal}</h3>
    <p>${letter.task}. The envelope below the sights marks a chance for double points. Survive with ${letter.goal} such kills to deliver the letter. Find it in Records.</p></article>
    <article><h3>Three bells</h3><p>Spare rounds arrive after 40 and 80 seconds. Keep moving until the boat leaves at two minutes.</p></article>
    <article><h3>Scoring</h3><p>10 points a kill. Each qualifying gun kill scores double and returns a spare round at 4×. Traps, fire and the boathook still build the streak. Your best score counts even if you fall.</p></article>` : ''
  const pair=m.mode!==SIX_NAMES ? '' : state.arms.map(({id},k)=>{
    const name=crewOf(id), marks=m.scores[k]
    return `<article><h3>${guns[id].name} · ${marks}/${m.target}</h3>
      <p>${marks===m.target ? name.name+' · '+name.trade : 'Unread tag'}</p>
      <p>${refits[id]} · ${refitEffects[id]}</p></article>`
  }).join('')
  return `<div class="call"><h2>${run.name}</h2><ol>${steps.join('')}</ol></div>
    <div class="leaves">${effect}${pair}${job}<article><h3>${run.style}</h3><p>${brief}</p></article>
    <article><h3>${run.voice} · ${route?.place ?? 'First call'}</h3><p>“${run.message}”</p>
    ${route?`<p>${state.world.over===run.win?route.coda:route.line}</p>`:''}</article></div>`
}
