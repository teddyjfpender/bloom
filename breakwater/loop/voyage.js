// Four linked chapters. Only completed watches carry a decision across
// the water. A checkpoint contains the starting kit, never live combat.
import { runs, duration, SIX_NAMES, openingPair } from '../data/runs.js'
import { guns, modern } from '../data/guns.js'
import { winds, kits } from '../data/shop.js'
import { runIcon, runPrint } from './run-art.js'

export const title='The Seventh Voice'
export const chapters=runs.slice(1,SIX_NAMES+1)
const count=n=>Number.isSafeInteger(n) && n>=0 ? n : 0
const meridian=23
export const suggestedWeapon=keep=>keep.settings.weapon===1 ? meridian : keep.settings.weapon
const before=(v,mode)=>runs[mode].routes[v.routes[mode-1]-1]

function checkpoint(value,completed=false) {
  if (!value || ![0,1,2].includes(value.wind) || ![0,1,2,3].includes(value.kit)
      || ![1,...modern].includes(value.weapon) || !count(value.seed) || value.seed>4294967295) return null
  const {wind,kit,weapon,seed,routes}=value
  if (!Array.isArray(routes) || (completed ? routes.length!==4 : routes.length>=4)
      || !routes.every(r=>r===1 || r===2)) return null
  return { wind,kit,weapon,seed,routes:routes.slice(),seconds:count(value.seconds),
    kills:count(value.kills),falls:count(value.falls) }
}

// Keep one crossing per path, newest first. Each checkpoint is made
// of validated numbers and route indices. No prose comes from storage.
const others=(paths,v)=>paths.filter(p=>p.routes.some((r,i)=>r!==v.routes[i]))
export function restoreVoyage(saved) {
  const last=checkpoint(saved?.last,true)
  const paths=last?[last]:[]
  if (last && Array.isArray(saved?.paths)) for(const raw of saved.paths.slice(0,16)) {
    const v=checkpoint(raw,true)
    if (v && others(paths,v).length===paths.length) paths.push(v)
  }
  return { active:checkpoint(saved?.active), last, paths,
    best:[0,1,2].map(i=>count(saved?.best?.[i])), completed:count(saved?.completed) }
}

export function beginChapter(keep,restart=false,seed=(Math.random()*4294967295>>>0)+1,issue) {
  const book=keep.voyage
  if (!book.active || restart) {
    const {wind,kit}=keep.settings
    const weapon=modern.includes(issue) ? issue : keep.settings.weapon
    book.active={wind,kit,weapon,seed,routes:[],seconds:0,kills:0,falls:0}
    keep.save()
  }
  const {wind,kit,weapon,routes}=book.active,mode=routes.length+1
  // A retry after a fall or a refresh has the same opening as before.
  return {wind,kit,weapon,mode,voyage:routes.slice(),seed:((book.active.seed+mode-1)>>>0)||1}
}

export function settleChapter(book,{how,mode,route,secs,kills}) {
  const v=book.active
  if (!v || mode!==v.routes.length+1) return null
  if (how!==runs[mode].win || (route!==1 && route!==2)) {
    v.falls++
    return v
  }
  v.kills+=kills
  v.seconds+=Math.max(1,Math.floor(secs))
  v.routes.push(route)
  if (mode===SIX_NAMES) {
    book.completed++
    book.best[v.wind]=Math.min(book.best[v.wind]||Infinity,v.seconds)
    book.last=v
    book.paths=[v,...others(book.paths,v)]
    book.active=null
  }
  return v
}

const messages=[
  ['Joss has six people on the boat. Seven voices answer the roll.'],
  ['The spare fuel keeps the launch radio alive. A seventh voice starts giving bearings.',
   'In his sleep one man repeats a string of numbers. Tam knows the frequency.'],
  ['The engineer has a valve key. The seventh voice is coming up the air hose.',
   'The deckhand brings a crate from the wreck. Someone has scratched a bell into every lid.'],
  ['The copper is warm. Your name is appearing on the seventh line.',
   'Edda repeats your name. Across the water your own voice answers her.']
]
const effects=[
  ['Bring fuel or dressings back to the launch.'],
  ['Headshot kills in the signal save two seconds.','Two pulses per signal restore 25 health each.'],
  ['The helmet stays exposed for nine seconds.','Cut the hose to refill the reloadable gun in hand.'],
  ['Both slings get Extended Mags and Fast Reload.','Both slings get Rapid Fire and a Muzzle Brake.']
]
export const nextLine=(mode,route)=>messages[mode-1][route-1]
export const provision=(mode,route)=>effects[mode-1][route-1]
export function ending(v) {
  const [cargo,call,bell,roll]=v.routes
  const first=cargo===1 ? 'Joss brings the second boat alongside. A girl in a keeper’s coat steps out.' : 'The two men lift a stranger out of the water.'
  const second=call===1 ? 'The engineer turns the lamp on her. The coat is yours.' : 'The deckhand salutes her. She gives him your orders in your voice.'
  const last=roll===1
    ? bell===1 ? 'Six voices answer the roll. Edda crosses out your name. “You’re not due until tomorrow.”' : 'Edda hands you the wireless. You hear yourself bring all six home.'
    : bell===1 ? 'The page burns. Edda writes your name in the empty book. It is the only one left.' : 'Without the roll, Edda takes your place at the lamp. By dawn, nobody remembers you were here.'
  const title=roll===1 ? (bell===1?'Not due until tomorrow':'Seven aboard') : (bell===1?'One name left':'The last keeper')
  return { title, text:[first,second,last].join(' ') }
}

export function campaignButton(keep) {
  const v=keep.voyage.active
  return `<button id="voyage"><span>${runIcon('radio')} Campaign</span><strong>${title}</strong><small>${v?'Continue · '+(v.routes.length+1)+' of 4':'Four linked runs'}</small></button>`
}

export function campaignPage(keep,reset) {
  const active=keep.voyage.active
  const {wind,kit}=active??keep.settings
  const weapon=active?.weapon??suggestedWeapon(keep)
  const offer=!active && weapon!==keep.settings.weapon
  const i=active?.routes.length??0, previous=active?.routes.at(-1)??1
  const name=i===3 ? openingPair(weapon).map(id=>guns[id].name).join(' + ') : guns[weapon].name
  const path=chapters.map((c,k)=>{
    const cleared=k<i
    return `<li class="${cleared?'done':i===k?'current':'later'}" ${i===k?'aria-current="step"':''}>
      ${runIcon(c.icon)}<div><small>${cleared?'Complete':i===k?'Next':'Chapter '+(k+1)}</small>
      <strong>${c.name}</strong>${cleared?'<em>'+before(active,k+1).name+'</em>':''}</div></li>`
  }).join('')
  return `<section class="voyage-cover">${runPrint(i+1)}
    <small>Chapter ${i+1} of 4 · ${winds[wind].name}</small><h2>${chapters[i].name}</h2>
    <p>${nextLine(i+1,previous)}</p><p class="legacy">${provision(i+1,previous)}</p>
    <p class="loadout">${offer?'Recommended · ':''}${name} · ${kits[kit].name}</p></section>
    <div class="voyage-route"><ol>${path}</ol><p>${i?duration(active.seconds)+' on watch · '+active.kills+' kills':'Keep your chosen kit and wind. Six Names issues paired guns.'}</p>
      <p>${active?'Only winning attempts add time.':wind===0?'Calm gives longer warnings.':'For longer warnings, choose Calm on the title screen.'} Each chapter saves here.</p></div>
    <button id="sail">${active?'Continue':'Play with '+name}<small>${chapters[i].name}${offer?' · 30-round automatic':''}</small></button>
    ${offer?`<button id="own-weapon">Use revolver<small>Current loadout</small></button>`:''}
    ${active?`<button id="reset-voyage">${reset?'Confirm restart':'Start over'}<small>${reset?'Replace this checkpoint':'Use the current loadout'}</small></button>`:''}
    <button id="back">Back</button>`
}

export function campaignArchive(keep,index=0) {
  const {paths,best,completed}=keep.voyage??{}
  if (!paths?.length) return ''
  const v=paths[index]??paths[0], e=ending(v)
  return `<h2>${title} · ${completed} complete · ${paths.length}/16 paths</h2>
    <article class="record crossing" aria-live="polite"><h3>${e.title}</h3>
    <p class="route">${v.routes.map((_,i)=>before(v,i+1).name).join(' · ')}</p>
    <p>${e.text}</p>
    <span>${winds[v.wind].name} · ${guns[v.weapon].name} · ${duration(v.seconds)} · ${v.kills} kills · ${v.falls} falls</span>
    <span>Best times · ${best.map((s,i)=>s?winds[i].name+' '+duration(s):'').filter(Boolean).join(' · ')}</span></article>`
}
