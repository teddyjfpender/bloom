import { runs, recordId, duration, BELL_HUNT } from '../data/runs.js'
import { guns } from '../data/guns.js'
import { refits, winds } from '../data/shop.js'
import { runIcon, runPrint } from './run-art.js'

const next = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m7 4 6 6-6 6" fill="none" stroke="currentColor" stroke-width="2"/></svg>'
export function runButton(mode) {
  const item = runs[mode]
  return `<button id="runs"><span>Run type</span>${runIcon(item.icon)}<b>${item.name}</b>${next}</button>`
}
const result = (keep,i,wind) => {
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
  return cards+`<div id="run-note">${briefing(mode,weapon)}</div><button id="back">Back</button>`
}
export function briefing(mode,weapon) {
  const item = runs[mode]
  const name = mode === BELL_HUNT ? refits[weapon] : guns[weapon].name
  return `<b>${item.name} · ${name}</b> ${item.brief}`
}

export function decision(state) {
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
  return { title:run.question, line:`${run.voice}  “${run.message}”`, routes }
}
export const replies = routes => routes.map((r,i)=>`<button class="reply" id="pick${i}">
  <span class="run-hat">${runIcon(r.icon)} ${r.place}</span>
  <strong>${r.name}</strong>
  <small>${r.line}</small>
  <b>${r.effect}</b>
</button>`).join('')

// Reveal each ending as it is earned. Records for different winds stay separate.
export function routeBook(keep) {
  if (!keep.routes.some(r=>r.wins)) return ''
  let html = '<h2>Wireless archive · shortest times</h2>'
  runs.forEach((run,mode)=>run.routes?.forEach((route,i)=>{
    const marks = winds.map((wind,j)=>{
      const r = keep.routes[recordId(mode,i+1,j)]
      return r.wins ? `<span>${wind.name} <b>${duration(r.best)}</b></span>` : ''
    }).filter(Boolean)
    if (marks.length) html+=`<div class="record"><h3>${run.name} · ${route.ending}</h3><p>${route.coda}</p>${marks.join('')}</div>`
  }))
  return html
}
