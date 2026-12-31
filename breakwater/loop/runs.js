import { runs, recordId, duration, BELL_HUNT, SIX_NAMES, openingPair, crew, DEAD_LETTERS, letterGun, crewOf } from '../data/runs.js'
import { letters, letterIndex, delivered, deliveryCount, reply } from '../data/letters.js'
import { guns, modern } from '../data/guns.js'
import { refits, winds } from '../data/shop.js'
import { campaignButton, campaignArchive, provision } from './voyage.js'
import { runIcon, runPrint } from './run-art.js'

const next = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m7 4 6 6-6 6" fill="none" stroke="currentColor" stroke-width="2"/></svg>'
export function runButton(mode) {
  const item = runs[mode]
  return `<button id="runs"><span>Runs &amp; campaign</span>${runIcon(item.icon)}<b>${item.name}</b>${next}</button>`
}
const result = (keep,i,wind) => {
  if (i===DEAD_LETTERS) {
    const id=letterGun(keep.settings.weapon), score=keep.mail[letterIndex(id,wind)]
    return score.high ? guns[id].name+' · '+score.high+' best' : deliveryCount(keep.mail)+'/6 delivered'
  }
  if (!i) return keep.best[wind] ? 'Best • Round '+keep.best[wind] : 'Two ways out'
  const times = [1,2].map(route=>keep.routes[recordId(i,route,wind)].best).filter(Boolean)
  return (times.length ? duration(Math.min(...times))+' best · ' : '')+times.length+'/2 endings'
}
export function runList(keep) {
  const { mode,wind,weapon } = keep.settings
  const cards = runs.map((item,i)=>`<button class="watch" id="watch-${i}" aria-pressed="${i===mode}">
    ${runPrint(i)}
    <span class="run-hat">${runIcon(item.icon)}${item.style}</span>
    <strong>${item.name}</strong>
    <em>${item.length}</em>
    <small>${item.pitch}</small>
    <span class="run-mark">${result(keep,i,wind)}</span>
    ${i===mode ? '<span class="run-selected">Selected</span>' : ''}
  </button>`).join('')
  return cards+`<div id="run-note">${briefing(mode,weapon)}</div>${campaignButton(keep)}<button id="back">Back</button>`
}
export function briefing(mode,weapon) {
  const item = runs[mode]
  if (mode===DEAD_LETTERS) {
    const id=letterGun(weapon), l=letters[id]
    return `<b>${guns[id].name} · ${crewOf(id).name}</b> ${l.task} for double points. Survive with ${l.goal} qualifying kills for a letter. Switch guns in the Armoury.`
  }
  if (mode===SIX_NAMES) {
    const pair=openingPair(weapon).map(id=>guns[id].name)
    return `<b>${pair.join(' + ')}</b> ${item.brief}`
  }
  const name = mode === BELL_HUNT ? refits[weapon] : guns[weapon].name
  return `<b>${item.name} · ${name}</b> ${item.brief}`
}

export function decision(state,campaign=false) {
  const { mode } = state.mission, run = runs[mode]
  const gun = state.arms.find(a=>guns[a.id]?.reserve)
  const routes = run.routes.map((route,i)=>{
    if (mode !== BELL_HUNT) return route
    let effect = route.effect
    if (!gun) effect = '1,000 salvage'
    else if (i===0 && !guns[gun.id].extra) effect = 'Bandolier · Fast Reload'
    const name = gun ? (gun.refit ? refits[gun.id] : guns[gun.id].name) : ''
    return { ...route, effect, line:(i===0 ? 'Fight Platers on dry ground.' : 'Face Slips and a Netter in the flood.')+
      (name ? ' Fit and refill '+name+'.' : ' Cash out your fittings.') }
  })
  if (campaign && mode<SIX_NAMES) {
    for (let i=0;i<routes.length;i++) routes[i]={...routes[i],next:runs[mode+1].name,reward:provision(mode+1,i+1)}
  }
  return { title:run.question, line:`${run.voice}  “${run.message}”`, routes }
}
export const replies = routes => routes.map((r,i)=>`<button class="reply" id="pick${i}">
  <span class="run-hat">${runIcon(r.icon)} ${r.place}</span>
  <strong>${r.name}</strong>
  <small>${r.line}</small>
  <b>${r.effect}</b>
  ${r.reward?`<span class="carry"><em>${r.next}</em> ${r.reward}</span>`:''}
</button>`).join('')

export function rollCall(keep) {
  if (!keep.tags) return ''
  const list=crew.map((s,i)=>{
    if (!(keep.tags&1<<i)) return ''
    return `<div class="record"><h3>${s.name} · ${s.trade}</h3><p>${s.line}</p><span>${guns[modern[i]].name} · ${refits[modern[i]]}</span></div>`
  }).filter(Boolean)
  return `<h2>Crew of the relief boat · ${list.length}/6 tags</h2>`+list.join('')
}

// Each sender has one letter and three separate high scores. Never
// put the text of an undelivered letter in the page.
function mailbag(keep) {
  if (!keep.mail?.some(r=>r.high || r.wins)) return ''
  let opened=0
  const cards=modern.map(id=>{
    const results=winds.map((wind,i)=>keep.mail[letterIndex(id,i)])
    const l=letters[id], unlocked=delivered(keep.mail,id)
    if (unlocked) opened++
    const high=results.map((r,i)=>r.high || r.wins ? `<span>${winds[i].name} <b>${r.high}</b></span>` : '').join('')
    const note=unlocked ? '“'+l.text+'”' : l.task+'. Survive with '+l.goal+' qualifying kills.'
    return `<article class="record post${unlocked?' delivered':''}"><h3>${guns[id].name} · ${unlocked ? l.title : 'Sealed'}</h3>
      <p>${note}</p><span>${crewOf(id).name}</span>${high}</article>`
  })
  const answer = opened===modern.length
    ? `<article class="record postscript"><h3>${reply.title}</h3><p>“${reply.text}”</p><span>${reply.from}</span></article>`
    : '<p class="mail-clue">Deliver all six letters for a reply. Any wind counts.</p>'
  return `<h2>Dead Letters · ${opened}/6 delivered</h2>`+answer+cards.join('')
}

// Reveal each ending as it is earned. Records for different winds stay separate.
export function routeBook(keep,index=0) {
  if (!keep.routes.some(r=>r.wins)) return campaignArchive(keep,index)+rollCall(keep)+mailbag(keep)
  let html = '<h2>Wireless archive · shortest times</h2>'
  runs.forEach((run,mode)=>run.routes?.forEach((route,i)=>{
    const marks = winds.map((wind,j)=>{
      const r = keep.routes[recordId(mode,i+1,j)]
      return r.wins ? `<span>${wind.name} <b>${duration(r.best)}</b></span>` : ''
    }).filter(Boolean)
    if (marks.length) html+=`<div class="record"><h3>${run.name} · ${route.ending}</h3><p>${route.coda}</p>${marks.join('')}</div>`
  }))
  return campaignArchive(keep,index)+html+rollCall(keep)+mailbag(keep)
}
