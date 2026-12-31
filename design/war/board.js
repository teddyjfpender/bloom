import { readWar, controlGain, minsterGain, warKey, moonBonus } from '../war.js'
import { frontOf, fieldRules, fleetRounds, siteIntel } from '../fronts.js'
import { vigil } from '../../afterglow/themes.js'
import { readPad } from '../../afterglow/input.js'
import { buttonNames } from '../../afterglow/preferences.js'

const el = id => document.getElementById(id)
const all = query => [...document.querySelectorAll(query)]
const say = (id, words) => { el(id).textContent = words }
const repeat = (count, item) => Array.from({ length: count }, (_, i) => item(i)).join('')
const plural = n => n === 1 ? 'site' : 'sites'
const twin = paths => paths + `<g transform="translate(100 0) scale(-1 1)">${paths}</g>`

// Road coordinates and flagstaffs are in the 1536 × 1024 chart's own space.
// Everything that belongs to the terrain stays registered as the page resizes.
const art = {
  shoals: {
    point: [374, 580],
    route: 'M686 485Q674 477 642 488T591 484Q556 482 565 516Q560 524 533 526Q514 529 463 549L411 566',
    charge: `<path d="M37 76 44 49H56L63 76ZM34 49h32L50 28Z"/>
      <path d="M50 22v8M40 75h20M33 53h34M39 48v-4h22v4" fill="none" stroke-width="3"/>
      <path d="M47 53h6v7h-6Zm0 17q3-6 6 0v6h-6Z" fill="var(--silk)" stroke="none"/>
      ${twin('<path d="M38 55 23 51v12l15-5Z"/>')}
      <path d="M27 77q6 5 12 1t12 0 12 0 10 0M32 83q5 4 11 0t12 0 12 0" fill="none" stroke-width="2.3"/>`,
    gift: `<path d="M8 28h27q9 0 9-8t-7-7q-6 0-6 6M13 24h7q6 0 6-5t-5-4q-4 0-4 4M13 33h29q12 0 9-10M21 38h13q10 1 7 8t-11 1"/><path d="M6 38h11m-4 5h13"/>`
  },
  caldera: {
    point: [1220, 560],
    route: 'M886 465Q912 466 943 480Q993 482 1030 515T1112 517Q1174 501 1228 485',
    charge: `<path d="M27 59H73Q70 69 57 71V75L68 81V84H33V81L44 75V71Q34 69 27 59Z"/>
      <path d="M46 54Q35 51 39 39Q41 45 44 44Q39 36 52 24Q47 35 57 39L60 33Q68 49 53 54Q58 49 50 42Q44 46 46 54Z"/>
      <path d="M32 64H68" stroke="var(--silk)" stroke-width="2"/>
      ${twin('<path d="M31 42l3 10-6-6Z"/>')}`,
    gift: `<path d="M29 9Q33 19 21 30q-3-4-4-10C5 38 19 51 30 51c16 0 23-17 13-28q1 9-3 10C42 19 32 18 29 9Z"/>
      <path d="M30 29q1 5-5 11t5 11q12-3 0-22Z"/>`
  },
  pines: {
    point: [795, 278],
    route: 'M757 422Q771 402 756 376Q736 352 802 324Q823 306 796 284Q765 264 803 226',
    charge: `${twin(`<path d="M48 60 33 49 25 45 36 47 31 39 32 28 36 38 44 42 40 32 42 25 44 33 50 40 48 46 37 43 48 55Z"/>
      <path d="M49 61Q39 53 31 58Q37 66 43 64L42 70 50 85V57Z"/>
      <path d="m44 65 4 2-1 3Z" stroke="var(--silk)" fill="var(--silk)"/>`)}
      <path d="M46 80h8l-4 6Z" stroke="none" fill="var(--silk)"/>`,
    gift: `${repeat(3, i => `<g transform="translate(${i * 8 - 8} 0)"><path d="M22 ${42 + i * 2} 36 ${14 + i * 2}l-3 9-4-2 7-7M21 ${37 + i * 2}l-2 10 7-8"/></g>`)}`
  }
}
function standard(id) {
  return `<svg class="standard" viewBox="0 0 100 119" aria-hidden="true">
    <defs><linearGradient id="crease-${id}">
      <stop stop-opacity=".56"/><stop offset=".23" stop-color="#fff" stop-opacity=".08"/><stop offset=".44" stop-opacity=".24"/>
      <stop offset=".63" stop-color="#fff" stop-opacity=".03"/><stop offset=".84" stop-opacity=".29"/><stop offset="1" stop-color="#fff" stop-opacity=".09"/>
    </linearGradient></defs>
    <path d="M47 6h6v108h-6Z" fill="#331d12"/>
    <path d="M50 1 45 9l5 7 5-7ZM50 119l-4-8 4-5 4 5Z" fill="currentColor"/>
    <path d="M16 14H84L80 87 50 111 20 87Z" fill="var(--silk)" stroke="currentColor" stroke-width="2.2"/>
    <path d="M21 14H79L75 85 50 104 25 85Z" fill="none" stroke="currentColor" opacity=".65"/>
    <g fill="currentColor" stroke="currentColor" stroke-width="1" stroke-linejoin="round">${art[id].charge}</g>
    <path d="M17 14H83L79 86 50 110 21 86Z" fill="url(#crease-${id})"/>
    <g fill="currentColor"><path d="M6 12H94v4H6ZM50 90l-3 4 3 4 3-4Z"/>
    ${twin('<path d="M1 14 7 9l7 5-7 5Z"/><path d="M13 18 11 48 6 61 9 45Z"/>')}</g>
  </svg>`
}
function ornament() {
  el('crest').setAttribute('d', vigil.emblem)
  el('compass').innerHTML = `<svg viewBox="-95 -95 190 190" fill="none">
    <g stroke="currentColor" stroke-width=".7">
      <circle r="54"/><circle r="59"/><circle r="67" stroke-dasharray="1 3"/>
      ${repeat(24, i => `<path d="M0-55v-8" transform="rotate(${i * 15})"/>`)}
      ${repeat(8, i => `<g transform="rotate(${i * 45}) scale(${i % 2 ? .56 : 1})">
        <path d="M0-75 9 0H0Z" fill="currentColor"/><path d="M0-75-9 0H0Z" fill="#161212"/>
      </g>`)}
      <circle r="9" fill="#161212"/><circle r="4" fill="currentColor"/>
    </g>
    <text y="-81" text-anchor="middle" fill="currentColor" font-family="Georgia,serif" font-size="17">N</text>
  </svg>`
}
function makeFront(id, name) {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'front'
  button.dataset.front = id
  button.setAttribute('aria-controls', 'brief')
  const [x, y] = art[id].point
  button.style.left = x / 1536 * 100 + '%'
  button.style.top = y / 1024 * 100 + '%'
  button.innerHTML = `<span class="pin">${standard(id)}</span>
    <span class="place"><b></b><span class="front-status"><span class="held"></span><i></i><span class="risk"></span></span></span>`
  button.querySelector('b').textContent = name
  button.addEventListener('click', () => choose(id))
  button.addEventListener('pointerenter', () => {
    if (!survey.open) buttons.get(id).classList.add('near')
  })
  button.addEventListener('pointerleave', () => button.classList.remove('near'))
  el('fronts').append(button)
  return button
}
function makeRoad(id) {
  const road = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  road.setAttribute('d', art[id].route)
  road.setAttribute('pathLength', '100')
  road.id = 'road-' + id
  el('roads').append(road)
  const length = road.getTotalLength()
  return Array.from({ length: 140 }, (_, i) => road.getPointAtLength(i * length / 139))
}
const buttons = new Map(), roads = new Map()
const survey = el('survey')
const book = el('fleet-book')
let ship = new URL(location.href).searchParams.get('ship')
const crew = () => state.fronts.find(area => area.rescued && area.id === ship)
let moon = new URL(location.href).searchParams.get('moon') === '1'
const loadout = () => (crew() ? '&ship=' + ship : '') + (moon ? '&moon=1' : '')
function toggleMoon() {
  if (survey.open || book.open) return
  moon = !moon
  const url = new URL(location.href)
  if (moon) url.searchParams.set('moon', '1')
  else url.searchParams.delete('moon')
  history.replaceState(null, '', url)
  choose(current, false)
  say('announce', moon ? el('mission').textContent : 'Blood Moon off.')
}
el('moon').onclick = toggleMoon
let state, current, siteIndex = 0
const selected = () => state.fronts.find(f => f.id === current)
const body = document.body

function refresh() {
  state = readWar()
  const equipped = crew()
  if (!equipped) ship = null
  say('company', equipped ? '· ' + equipped.ship : state.ships)
  el('fleet').title = equipped ? 'Fleet support · ' + equipped.ship : 'Choose fleet support'
  for (const front of state.fronts) {
    const { id, name, control, threat, priority, secured } = front
    if (!buttons.has(id)) {
      buttons.set(id, makeFront(id, name))
      roads.set(id, makeRoad(id))
    }
    const target = buttons.get(id)
    target.classList.toggle('priority', priority)
    target.classList.toggle('secured', !!secured)
    target.classList.toggle('besieged', threat >= 3)
    target.classList.toggle('raid', !!front.raid)
    if (front.raid) target.title = front.raid.name + ' · Win here or lose up to ' + front.raid.loss + '% control'
    else target.removeAttribute('title')
    target.setAttribute('aria-label', `${name}. ${control}% control. Threat ${threat} of 5.${priority ? ' Priority front.' : ''}${secured ? ' Secured for this order.' : ''}`)
    target.querySelector('.held').textContent = (front.rescued ? '✦ ' : '') + control + '%'
    target.querySelector('.risk').innerHTML = severity(threat)
  }
  say('turn', state.turn)
  say('victories', state.victories)
  const { order, last, chapter } = state
  say('chapter', 'Chapter ' + ['I', 'II', 'III'][chapter - 1])
  say('order', order.title)
  say('directive', order.line)
  say('done', `${order.progress} / ${order.target}`)
  const steps = el('steps')
  steps.parentElement.setAttribute('aria-valuemax', order.target)
  steps.parentElement.setAttribute('aria-valuenow', order.progress)
  steps.innerHTML = repeat(order.target, i => `<i${i < order.progress ? ' class="lit"' : ''}></i>`)
  el('report').hidden = !last
  el('compass').hidden = !!last
  if (last) {
    const origin = state.fronts.find(f => f.id === last.id)
    const won = last.outcome === 'extracted'
    const minster = last.mode === 'minster'
    const deed = !won ? 'Fallen' : minster ? last.bounty ? 'Both slain' : 'Prior slain' : last.bounty ? 'Captain slain' : 'Extracted'
    const tally = minster ? `${last.rooms} ${last.rooms === 1 ? 'room' : 'rooms'}` : `${last.sites} ${plural(last.sites)}`
    say('outcome', `${deed} · ${tally}`)
    say('from', origin.name)
    say('delta', (last.delta > 0 ? '+' : '') + last.delta + '%')
    el('delta').classList.toggle('lost', last.delta < 0)
    say('dispatch', state.dawn ? state.dawn.name + ' ready in the field.' : last.dispatch || (won ? origin.reward.split(' · ')[0] + ' on this sortie.' : ''))
  }
  const requested = new URL(location.href).searchParams.get('front')
  const initial = state.fronts.find(f => f.priority) ?? state.fronts[0]
  choose(buttons.has(current) ? current : buttons.has(requested) ? requested : initial.id, false)
  if (book.open) fillBook()
}

const severity = n => repeat(5, i => `<i${i < n ? ' class="lit"' : ''}></i>`)
function choose(id, announce = true) {
  if (announce && id === current) return
  current = id
  const front = { ...selected(), moon }, map = frontOf(id)
  el('moon').setAttribute('aria-pressed', String(moon))
  body.dataset.front = id
  for (const [key, target] of buttons) {
    target.setAttribute('aria-pressed', key === id)
    el('road-' + key).classList.toggle('active', key === id)
  }
  say('name', front.name)
  say('priority', front.raid ? 'Under attack · ' + front.raid.name : front.priority ? 'Priority front' : front.secured ? 'Secured for this order' : 'Open front')
  el('priority').classList.toggle('urgent', front.priority || !!front.raid)
  say('control', front.control + '%')
  el('hold').style.width = front.control + '%'
  el('threat').innerHTML = severity(front.threat)
  el('threat').setAttribute('aria-label', front.threat + ' of 5')
  say('objective', front.raid ? 'Defend ' + front.name : front.objective)
  say('description', front.raid ? front.raid.tactic : front.description)
  const need = fieldRules.required, total = map.sites.length
  say('mission', moon ? 'Up to +' + moonBonus + '% included. Dead foes explode. Execute to defuse and regain a dash.'
    : state.chapter === 3 ? 'After all five sites, parry Black Keel’s shell at the lift to double aid to both other ports.'
    : front.raid ? 'Win here or clear all five sites elsewhere to prevent a ' + front.raid.loss + '% loss.'
    : front.control + controlGain(front, total) >= 100
    ? 'Reach 100% to send ' + front.ship + ' to safety. Its boon joins your fleet.'
    : `Clear any ${need} of ${total} sites to extract. Each site grants a boon.`)
  for (const [key, sites] of [['minimum', need], ['sweep', total]]) {
    const gain = controlGain(front, sites)
    el(key).innerHTML = `${sites} sites <b>+${gain}%</b>`
  }
  el('gift').innerHTML = `<path d="M30 1 58 30 30 59 2 30Z" stroke="currentColor" opacity=".5"/>
    <circle cx="30" cy="30" r="22" stroke="currentColor" opacity=".32"/>
    <g stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">${art[id].gift}</g>`
  const [name, benefit] = front.reward.split(' · ')
  const strong = document.createElement('strong')
  strong.textContent = name
  el('reward').replaceChildren(strong, benefit ? ' · ' + benefit : '')
  for (const link of all('.deploy')) {
    link.href = '/vigil?front=' + encodeURIComponent(id) + loadout()
    link.setAttribute('aria-label', 'Deploy to ' + front.name)
  }
  const base = minsterGain(front), full = minsterGain(front, true)
  say('gain', '+' + base + (full === base ? '' : '–' + full) + '%')
  el('minster').href = '/vigil?minster=' + encodeURIComponent(id) + loadout()
  if (announce) {
    say('announce', `${front.name}. ${front.objective}. ${front.control}% control. Threat ${front.threat} of 5.`)
    const url = new URL(location.href)
    url.searchParams.set('front', id)
    history.replaceState(history.state, '', url)
  }
  if (survey.open) scout()
}

function cycle(direction) {
  const n = state.fronts.length
  const i = state.fronts.findIndex(f => f.id === current)
  choose(state.fronts[(i + direction + n) % n].id)
}
// The survey and the battlefield use the same coordinates. World +z points
// south and Three's positive yaw runs anticlockwise on the overhead chart.
function scout() {
  const field = frontOf(current)
  const { start, exit, walls, stones, pools, sites, caches } = field
  const draw = (list, render) => list.map(render).join('')
  const orient = (x, z, yaw) => `translate(${x} ${z}) rotate(${-yaw * 180 / Math.PI})`
  say('siteTitle', field.name)
  const raid = selected().raid
  say('surveyGoal', raid ? raid.name + ' · Strike ' + raid.objective + ' to stop the raid.' :
    `Clear any ${fieldRules.required} sites. Hold extraction for ${fieldRules.hold} seconds to leave.`)
  el('chart').innerHTML = `<defs>
    <pattern id="mesh" width="20" height="20" patternUnits="userSpaceOnUse">
      <path d="M0 20V0H20" stroke="currentColor" fill="none" stroke-opacity=".2" stroke-width=".35"/>
    </pattern>
    <pattern id="etch" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
      <path d="M0 0V3" stroke="currentColor" stroke-width="1"/>
    </pattern>
  </defs>
  <rect x="-86" y="-86" width="172" height="172" fill="url(#mesh)" stroke="currentColor" stroke-opacity=".5" stroke-width=".4"/>
  ${repeat(4, i => `<path transform="rotate(${i * 90})" d="M-86-74V-86H-74M-82-78V-82H-78" stroke="currentColor" stroke-width=".65" fill="none"/>`)}
  <path d="M0-84-3-76 0-78 3-76Z" fill="currentColor"/>
  ${draw(pools, ([x, z, w, h, yaw]) => `<g class="pool" transform="${orient(x, z, yaw)}">
    <ellipse rx="${w}" ry="${h}" fill="currentColor" fill-opacity=".22" stroke="currentColor" stroke-width=".32"/>
    <ellipse rx="${w}" ry="${h}" fill="url(#etch)" opacity=".38"/></g>`)}
  <g class="rocks">${draw(stones, ([x, z]) => `<circle cx="${x}" cy="${z}" r="1.6"/>`)}</g>
  <g class="walls">${draw(walls, ([x, z, w, h, yaw]) => `<rect transform="${orient(x, z, yaw)}" x="${-w}" y="${-h}" width="${2*w}" height="${2*h}"/>`)}</g>
  <path transform="translate(${start})" d="M0-6-5 5 0 3 5 5Z" class="start"/>
  <g class="exit" transform="translate(${exit.x} ${exit.z})">
    <circle r="${fieldRules.extraction}"/><path d="M0-6V5M-5 0H5" stroke-width=".6"/></g>
  ${draw(caches, ({ x, z }) => `<path transform="translate(${x} ${z})" d="M0-2.7 2.7 0 0 2.7-2.7 0Z" class="cache"/>`)}
  ${draw(sites, ({ name, x, z }, i) => `<g class="site" data-site="${i}" transform="translate(${x} ${z})">
    <title>${name}</title><circle class="radius" r="${fieldRules.approach}"/>
    <circle class="point" r="7"/><text y="2.5" text-anchor="middle">${i + 1}</text></g>`)}`
  el('sites').innerHTML = draw(sites, ({ name, kind }, i) =>
    `<button type="button" data-site="${i}"><i>${i + 1}</i><b>${name}</b><span>${kind}</span></button>`)
  inspect(siteIndex)
}
function inspect(index) {
  const { sites } = frontOf(current)
  siteIndex = (index + sites.length) % sites.length
  const detail = siteIntel[sites[siteIndex].kind]
  for (const node of all('[data-site]')) {
    const active = Number(node.dataset.site) === siteIndex
    node.classList.toggle('selected', active)
    if (node.matches('button')) node.setAttribute('aria-pressed', active)
  }
  const benefit = document.createElement('span')
  benefit.textContent = `${detail.benefit} · ${detail.prize} boons`
  el('siteNote').replaceChildren(detail.tactic, benefit)
}

function toggleSurvey() {
  if (book.open) return
  if (survey.open) return survey.close()
  siteIndex = 0
  scout()
  survey.showModal()
}
function fillBook() {
  const automatic = state.last?.outcome === 'extracted' && state.fronts.find(a => a.id === state.last.id)
  say('fleet-count', state.ships + (state.ships === 1 ? ' ship rescued' : ' ships rescued') + ' · One boon per sortie')
  const rows = el('ships')
  rows.replaceChildren()
  for (const area of [null, ...state.fronts]) {
    const row = document.createElement('button')
    const active = area ? area.id === ship : !crew()
    const bonus = area || automatic
    row.type = 'button'
    row.disabled = !!area && !area.rescued
    row.setAttribute('aria-pressed', String(active))
    const title = area ? area.ship : 'Follow the fleet'
    const where = area ? area.name : 'Last victory'
    const blurb = area ? area.reward.split(' · ')[0] + ' · ' + fleetRounds[area.id]
      : bonus ? bonus.reward : 'Win a sortie to gain support on your next mission.'
    const status = row.disabled ? area.control + '% control' : active ? 'Equipped' : area ? '× ' + area.rescued : 'Auto'
    row.innerHTML = '<span><small>' + where + '</small><strong>' + title + '</strong></span><span>' + blurb + '</span><em>' + status + '</em>'
    row.onclick = () => {
      ship = area?.id ?? null
      const url = new URL(location.href)
      if (ship) url.searchParams.set('ship', ship)
      else url.searchParams.delete('ship')
      history.replaceState(history.state, '', url)
      book.close()
      refresh()
      say('announce', title + ' selected. ' + blurb)
    }
    rows.append(row)
  }
}
function toggleBook() {
  if (survey.open) return
  if (book.open) return book.close()
  fillBook()
  book.showModal()
  book.querySelector('[aria-pressed="true"]').focus()
}
el('fleet').onclick = toggleBook
el('close-fleet').onclick = () => book.close()
book.addEventListener('click', event => {
  if (event.target !== book) return
  const box = book.getBoundingClientRect()
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) book.close()
})
function navigate(step) {
  if (book.open) {
    const rows = all('#ships button:enabled'), i = rows.indexOf(document.activeElement)
    rows[(Math.max(0, i) + step + rows.length) % rows.length].focus()
  } else if (survey.open) inspect(siteIndex + step)
  else cycle(step)
}
function deploy() {
  if (book.open) {
    if (book.contains(document.activeElement)) document.activeElement.click()
    return
  }
  document.querySelector(survey.open ? '#survey .deploy' : '#brief .deploy').click()
}
function minster() {
  if (!survey.open && !book.open) el('minster').click()
}
function back() {
  if (book.open) book.close()
  else if (survey.open) survey.close()
  else el('back').click()
}
// An enclosing game can take over the map's two links back to the lobby.
for (const link of [el('back'), document.querySelector('a.rubric')]) {
  link.addEventListener('click', event => {
    const frame = window.frameElement
    if (frame?.vigilCampaign && !frame.dispatchEvent(new CustomEvent('vigil:exit', { cancelable: true, detail: readWar() }))) {
      event.preventDefault()
    }
  })
}
el('previous').onclick = () => cycle(-1)
el('next').onclick = () => cycle(1)
el('scout').onclick = toggleSurvey
el('close').onclick = back
survey.addEventListener('click', event => {
  const site = event.target.closest('[data-site]')
  if (site) inspect(Number(site.dataset.site))
  if (event.target === survey) {
    const box = survey.getBoundingClientRect()
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) back()
  }
})

const keys = { deploy: 'Enter', back: 'Esc', cycle: '← →', scout: 'M', sites: '↑ ↓', minster: 'P', fleet: 'F', moon: 'H' }
let device
function prompts(id = '') {
  if (device === id) return
  device = id
  const [deploy, back, scout, minster] = buttonNames('auto', id)
  const labels = id ? { deploy, back, scout, minster, cycle: '◀ ▶', sites: '▲ ▼', fleet: buttonNames('auto', id)[6], moon: buttonNames('auto', id)[7] } : keys
  body.classList.toggle('pad', !!id)
  for (const key of all('[data-key]')) key.textContent = labels[key.dataset.key]
}

let tabbing = false
document.addEventListener('pointerdown', () => {
  tabbing = false
  prompts()
})
document.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return
  prompts()
  const key = event.code
  if (key === 'Tab') {
    tabbing = true
    return
  }
  if (tabbing && (key === 'Enter' || key === 'Space') && event.target.closest('button, a')) return
  const forward = ['ArrowRight', 'ArrowDown', 'KeyS', 'KeyD'].includes(key)
  const backward = ['ArrowLeft', 'ArrowUp', 'KeyA', 'KeyW'].includes(key)
  const digit = Number(key.match(/^Digit([1-5])$/)?.[1]) - 1
  const direct = !book.open && digit < (survey.open ? frontOf(current).sites.length : state.fronts.length)
  if (!forward && !backward && !direct && !['Enter', 'Space', 'Escape', 'KeyM', 'KeyP', 'KeyF', 'KeyH'].includes(key)) return
  event.preventDefault()
  if (event.repeat) return
  tabbing = false
  if (forward || backward) navigate(forward ? 1 : -1)
  else if (key === 'KeyM') toggleSurvey()
  else if (key === 'KeyF') toggleBook()
  else if (key === 'KeyH') toggleMoon()
  else if (key === 'KeyP') minster()
  else if (key === 'Escape') back()
  else if (direct) survey.open ? inspect(digit) : choose(state.fronts[digit].id)
  else deploy()
})

const pads = new Map()
function poll() {
  let connected
  try { connected = navigator.getGamepads?.() } catch { return }
  if (!connected) return
  let first, active
  for (const pad of connected) {
    if (!pad || pad.connected === false) continue
    const sample = readPad(pad)
    if (!sample) continue
    const id = pad.id || 'standard'
    first ??= id
    if (id === device) active = true
    const last = pads.get(pad.index)
    const [x, y] = sample.axes
    const axis = Math.abs(y) > Math.abs(x) ? y : x
    const down = i => sample.buttons[i] > .5
    const direction = down(12) || down(14) || down(4) ? -1
      : down(13) || down(15) || down(5) ? 1
      : Math.abs(axis) > (last?.direction ? .32 : .58) ? Math.sign(axis) : 0
    const action = down(1) ? back : down(2) ? toggleSurvey : down(3) ? minster : down(0) ? deploy : down(6) ? toggleBook : down(7) ? toggleMoon : null
    pads.set(pad.index, { id, direction, action })
    // Ignore button holds carried over from a preceding game or page.
    if (last?.id !== id || !((direction && direction !== last.direction) || (action && action !== last.action))) continue
    prompts(id)
    tabbing = false
    if (action && action !== last.action) action()
    else navigate(direction)
    return
  }
  for (const index of pads.keys()) if (!connected[index]) pads.delete(index)
  if (device === undefined || (device && !active)) prompts(first)
}
// Candlelight, snow and small embers share a single transparent layer.
// Sample the chosen road at uniform distance so the light travels steadily.
const sky = el('lights').getContext('2d')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const beacons = [[262,437,68], [805,488,29], [807,210,26], [814,157,17], [1231,480,38], [1310,440,55]]
const sparks = Array.from({ length: 80 }, () => [Math.random(), Math.random(), Math.random()])
let lastFrame = 0
function twinkle(t) {
  sky.clearRect(0, 0, 1536, 1024)
  function glow(x, y, radius, strength) {
    const lamp = sky.createRadialGradient(x, y, 1, x, y, radius)
    lamp.addColorStop(0, `rgba(255,211,110,${strength})`)
    lamp.addColorStop(.42, `rgba(255,133,26,${.4 * strength})`)
    lamp.addColorStop(1, 'rgba(237,91,9,0)')
    sky.fillStyle = lamp
    sky.fillRect(x-radius, y-radius, radius*2, radius*2)
  }
  for (const [x, y, r] of beacons) glow(x, y, r, .66 + .16 * Math.sin(x + t * 3) + .08 * Math.sin(y + t * 7))
  for (let i = 0; i < sparks.length; i++) {
    const [x, y, scale] = sparks[i]
    const ember = i > 53
    const p = (y + t * (ember ? .43 : .12) * (1 + scale)) % 1
    const u = ember ? 1334 + x * 70 + p * 36 : 445 + x * 684 - p * 54
    const v = ember ? 205 - p * 103 : 68 + p * 232
    sky.globalAlpha = Math.sin(p * Math.PI) * (ember ? .97 : .68)
    sky.fillStyle = ember ? '#ff8b27' : '#e8faff'
    sky.fillRect(u + Math.sin(t + i) * 5, v, 1.5 + scale * 1.5, 1.5 + scale * 2)
  }
  const path = roads.get(current)
  const p = (t * .22) % 1
  for (let i = 0; i < 3; i++) {
    const distance = p - .056 * i
    if (distance < 0) break
    const { x, y } = path[Math.round(distance * (path.length - 1))]
    sky.globalAlpha = Math.min(1, distance * 18, (1 - distance) * 10) / (1 + i)
    if (!i) glow(x, y, 21, .95)
    sky.fillStyle = '#fff6cb'
    sky.beginPath()
    sky.arc(x, y, 3.6 - i * .5, 0, 2*Math.PI)
    sky.fill()
  }
  sky.globalAlpha = 1
}
function animate(time) {
  if (document.hasFocus()) poll()
  if (sky && !survey.open && !book.open && !reduced.matches && time - lastFrame >= 1000 / 24) {
    lastFrame = time
    twinkle(time / 1000)
  }
  requestAnimationFrame(animate)
}
reduced.addEventListener('change', () => sky?.clearRect(0, 0, 1536, 1024))
window.addEventListener('blur', () => pads.clear())
window.addEventListener('pageshow', () => {
  pads.clear()
  refresh()
})
window.addEventListener('vigil:war', refresh)
window.addEventListener('storage', event => {
  if (!event.key || event.key === warKey) refresh()
})

ornament()
refresh()
requestAnimationFrame(animate)
