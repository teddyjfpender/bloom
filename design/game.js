// The Ashen Vigil as a game: pick a class, fight through seven stages, win or fall.
// It reads the same design file as the studio, so tuning there shows up here.
import { createStage } from './stage.js'
import { startForge } from './forge.js'
import { createSound } from './sound.js'
import { clockText, createHud, guide } from './hud.js'
import { atlas } from './pilgrim-hud.js'
import { frontOf } from './fronts.js'
import { startOperation, finishOperation, operationReport, readWar, minsterGain, moonBrief } from './war.js'
import { createFieldHud, debrief } from './field-hud.js'
import { takeControls } from './controls.js'
import { resolve } from './schema.js'
import { boons, toNextRank } from './run.js'
import { firstLead, knownNames, legacies, nextTrial, register, trials } from './pilgrimage.js'
import { rooms } from './rooms.js'
import { deeds, goalsFor, defeatLine, endings, modifiers, secondWatch, secretLine, seedFor, steady, whyYouFell } from './campaign.js'
import { compileStudio } from '../afterglow/studio/generate.js'
import { profiles } from '../afterglow/preferences.js'
import { themes, vigil } from '../afterglow/themes.js'
import { worldCard } from '../afterglow/cards.js'
import { arrowKeys, directions, neighbour } from '../afterglow/navigate.js'
const el = id => document.getElementById(id), body = document.body
const today = () => new Date().toLocaleDateString('en-CA')
const extras = [{ id: 'watch', open: true, ...secondWatch }, ...modifiers.map(m => ({ ...m, open: true })), { id: 'tonight', open: true, name: "Tonight's vigil", line: 'One night, the same for everyone who plays today.' }, { id: 'steady', ...steady }, { id: 'slow', name: 'Longer warnings', line: 'Every blow is shown for a third longer.' }]
const list = key => (recall(key) ?? '').split(',').filter(Boolean), chalk = n => n > 40 ? `${n}` : ('||||/ '.repeat(Math.floor(n / 5)) + '|'.repeat(n % 5)).trim()
// Whatever the browser kept may be damaged, so a count is always a whole number in reach.
const count = key => { const n = Math.floor(Number(recall(key))); return n > 0 ? Math.min(999, n) : 0 }
// The best score on one day's shared night.
const dayBest = day => { const [when, score] = (recall(recordKey('tonight')) ?? '').split(':'); return when === day && Number(score) > 0 ? Math.floor(Number(score)) : 0 }
const query = new URLSearchParams(location.search)
const front = frontOf(query.get('front'))
const minster = !front && frontOf(query.get('minster'))
const campaign = front || minster
const moon = !!campaign && query.get('moon') === '1'
const ship = frontOf(query.get('ship'))?.id
const board = () => location.assign('/vigil/war' + (campaign ? '?front=' + campaign.id + (ship ? '&ship=' + ship : '') + (moon ? '&moon=1' : '') : ''))
const testing = !campaign && Object.hasOwn(trials, query.get('trial'))
let route = front ? 'field' : testing ? 'trial' : !minster && query.get('mode') === 'siege' ? 'siege' : 'pilgrimage'
let trial = testing ? query.get('trial') : 'dash'
const names = () => knownNames(list('register'))
const journey = () => route !== 'siege'
const recordKey = key => front ? 'field.' + front.id + '.' + key : route === 'siege' ? key : route === 'trial' ? 'trial.' + trial + '.' + key : 'pilgrimage.' + key
function tonight() {
  const on = recall('won') ? list('extras') : list('extras').filter(id => ['steady', 'slow'].includes(id)); const dated = route !== 'trial' && on.includes('tonight')
  if (front) {
    const deployment = startOperation(front.id, 1 + Math.floor(Math.random() * 2147483645), 'field', undefined, ship, moon)
    return {
      class: chosen, seed: deployment.seed, deployment,
      steady: on.includes('steady'), slow: on.includes('slow'), falls: count(recordKey('falls'))
    }
  }
  if (minster) {
    const deployment = startOperation(minster.id, 1 + Math.floor(Math.random() * 2147483645), 'minster', undefined, ship, moon)
    return {
      class: chosen, seed: deployment.seed, deployment,
      pilgrimage: true, names: names(), keepsake: recall('keepsake'), legacy: recall('legacy'),
      steady: on.includes('steady'), slow: on.includes('slow'), falls: count('falls'), nights: count('nights'), done: list('deeds')
    }
  }
  const mods = modifiers.map(m => m.id).filter(id => on.includes(id) && !(id === 'prayer' && journey()))
  return {
    class: chosen, pilgrimage: journey(), legacy: recall('legacy'), trial: route === 'trial' ? trial : null, names: route === 'trial' ? [] : names(),
    keepsake: dated ? null : recall('keepsake'), watch: on.includes('watch') && route !== 'trial' ? 2 : 1,
    mods: route === 'trial' ? [] : mods, steady: on.includes('steady'), slow: on.includes('slow'),
    falls: count('falls'), nights: count('nights'), done: list('deeds'),
    seed: dated ? seedFor(today()) : route === 'trial' ? seedFor(trial) : journey() ? 1 + Math.floor(Math.random() * 2147483645) : 0, dated, day: today()
  }
}
// The class in the edging the player earned and chose to wear.
const dress = name => { const doc = resolve(file, name), d = deeds[name]?.find(d => d.id === recall('trim.' + name)); return d && list('deeds').includes(d.id) ? { ...doc, palette: { ...doc.palette, trim: d.trim } } : doc }
const about = {
  warden: 'A balanced fighter. Wide sweeping cleaver and a rotary gun.',
  sexton: 'The heaviest armour. Slow, brutal glaive thrusts and a mortar that clears groups.',
  vesper: 'Fast and lightly armoured. Quick thrusts, and a long gun that hits hard.',
  stoker: 'A brawler. A crushing furnace fist and the fastest gun.'
}
let storage; try { storage = window.localStorage } catch { }
const remember = (key, value) => { try { storage?.setItem('bloom.vigil.' + key, value) } catch { } }, recall = key => { try { return storage?.getItem('bloom.vigil.' + key) } catch { } }
// Sound, comfort and look speed follow the player's settings in the main menu.
const book = profiles(storage, matchMedia('(prefers-reduced-motion: reduce)').matches), cfg = book.active.settings
const sound = createSound(), hud = createHud(el('hud'), { taught: recall('lessons') === '2', onTaught: () => remember('lessons', '2'), onChoose: selectCard, onRedraw: () => playing() && stage.play.redraw(), onNextTrial: switchTrial }), mode = () => body.dataset.view, playing = () => mode() === 'play'
const fieldHud = front && createFieldHud(front, el, moon)
let words, stage, file, foundry, chosen, best = Number(recall(recordKey('best'))) || 0, last = performance.now(), ready = false, casting = 0, choosing = false, over = 0, manned = false, eager = null, onward = false, dark = 0
const listen = () => { sound.volume(cfg.audio ? cfg.volume / 100 : 0); el('audio').title = cfg.audio ? 'Mute game sound' : 'Enable game sound'; el('audio').setAttribute('aria-pressed', String(cfg.audio)) }
const fail = error => { console.error(error); ready = false; el('poster').hidden = true; el('description').textContent = 'Could not load the Ashen Vigil. ' + (error.message ?? error); el('start').disabled = true }
const tally = p => `${p.journey ? 'Room' : 'Stage'} ${p.stage} of ${p.stages}  ·  ${clockText(p.clock)}  ·  ${p.felled} destroyed  ·  ${p.score.toLocaleString('en-US')} points`
const controls = takeControls(el('world'), { stage: () => stage, live: () => playing() && !stage.play.state.offer && !stage.play.state.over, onLost: pause, onLock: on => { if (!on && !stage.play.state.offer && !stage.play.state.over) pause() }, look: () => ({ mouse: cfg.mouse / 100, stick: cfg.stickSpeed / 100, invert: cfg.invert, rumble: cfg.rumble && !cfg.steady }) })
function panel(id, open) {
  const button = el(id)
  button.setAttribute('aria-expanded', String(open))
  const target = el(button.getAttribute('aria-controls'))
  target.hidden = !open
  if (target.tagName === 'DIALOG' && open !== target.open) open ? target.showModal() : target.close()
}
function invitation() {
  if (front) return fieldHud.brief()
  if (minster) {
    const war = readWar(), area = { ...war.fronts.find(f => f.id === minster.id), moon }
    const gain = minsterGain(area), bounty = minsterGain(area, true) - gain
    return 'Defeat the Prior for +' + gain + '% control at ' + minster.name + '. ' +
      (moon ? moonBrief : bounty ? 'Hunt ' + minster.captain.name + ' in room six for +' + bounty + '% more.' :
        war.chapter === 2 ? 'Each dangerous route brings home a cache, up to three.' : 'Take the hard road to face ' + minster.captain.name + '.')
  }
  if (route === 'trial') return trials[trial].line
  if (route === 'siege') return 'The original watch. Endure seven stages in the open minster, with a boon between each.'
  if (recall('won') && list('extras').includes('tonight')) return 'Tonight’s route begins in the Gate Yard. Everyone shares the same doors. Keepsakes stay in the register.'
  const legacy = legacies.find(o => o.id === recall('legacy'))
  if (legacy) return legacy.id === 'road'
    ? 'You led the living home. Keep the north road open. Begin in the Crossing with a full furnace.'
    : 'The refuge stands. Drive the pack from its walls. Begin in the Bone Garden with a full furnace.'
  if (names().length === 5) return 'Read all five names at the High Altar. The Prior will answer for them.'
  if (names().length) {
    const place = rooms[firstLead(names()).roomId].name
    return 'A voice calls from the ' + place + '. Begin there. Choose one keepsake from the register before you leave.'
  }
  return 'Five names were struck from the register. Choose your first boon, fight through seven rooms and find the living below.'
}
function appearance() {
  body.dataset.route = route
  for (const b of el('journeys').children) b.setAttribute('aria-pressed', String(b.dataset.route === route))
  el('trials').hidden = route !== 'trial'
  for (const b of el('trials').children) b.setAttribute('aria-pressed', String(b.dataset.trial === trial))
  el('kit').textContent = journey() && chosen === 'vesper'
    ? 'Light armour, fast thrusts and a long gun. A last-second dash that slows time repairs 6 armour.'
    : about[chosen]
  el('details').textContent = route === 'trial' ? 'Each trial opens with two boons. Only a pilgrimage adds names to the register.' : 'Choose a rule for the next run.'
  const collected = names(), person = collected.includes(recall('keepsake')) && register[recall('keepsake')]
  const shared = !minster && recall('won') && list('extras').includes('tonight')
  const iron = !minster && recall('won') && list('extras').includes('coldiron')
  el('ledger').querySelector('small').textContent = collected.length + ' of 5 names' + (shared ? '  ·  Shared night, no keepsake' : person && iron && person.gift === 'blowback' ? '  ·  Choose a keepsake for Cold Iron' : person ? '  ·  Carrying ' + person.name + '’s keepsake' : collected.length ? '  ·  Choose a keepsake' : '  ·  Find a name in each district')
  el('ledger').querySelector('i').innerHTML = Object.keys(register).map(k => '<i class="' + (collected.includes(k) ? 'lit' : '') + '"></i>').join('')
}
function selectRoute(next, variant = trial) {
  if (next === 'war') return board()
  if (campaign) return location.assign('/vigil' + (next === 'trial' ? '?trial=' + variant : next === 'siege' ? '?mode=siege' : ''))
  route = next; trial = variant
  const url = new URL(location.href)
  url.searchParams.delete('trial'); url.searchParams.delete('mode')
  if (route === 'trial') url.searchParams.set('trial', trial)
  if (route === 'siege') url.searchParams.set('mode', 'siege')
  history.replaceState(null, '', url)
  best = Number(recall(recordKey('best'))) || 0
  setMode('intro')
}
for (const b of el('journeys').children) b.onclick = () => selectRoute(b.dataset.route)
for (const [id, o] of Object.entries(trials)) {
  const button = document.createElement('button')
  button.dataset.trial = id
  button.innerHTML = '<small>' + id + '</small><b>' + o.name + '</b>'
  button.onclick = () => selectRoute('trial', id)
  el('trials').append(button)
}
function showRegister() {
  const saved = names()
  el('chapter').textContent = saved.length ? 'Choose one keepsake to start a pilgrimage with its boon. Shared nights leave keepsakes here.' : 'Clear a district to recover its name, even if you fall later. Those you find lend you a keepsake on the next night.'
  el('names').replaceChildren()
  for (const [id, person] of Object.entries(register)) {
    const found = saved.includes(id), row = document.createElement(found ? 'button' : 'div')
    const gift = boons.find(b => b.id === person.gift), name = rooms[id].name
    row.innerHTML = found ? '<b>' + person.name + ' · ' + person.trade + '</b><span>“' + person.line + '”</span><small>' + gift.name + ' · ' + gift.line + '</small>' : '<b>—  ' + name + '</b><span>Missing</span>'
    if (found) {
      if (!minster && person.gift === 'blowback' && recall('won') && list('extras').includes('coldiron')) {
        row.disabled = true
        row.querySelector('small').textContent = 'Blowback requires a gun. Unavailable with Cold Iron.'
      }
      row.setAttribute('aria-pressed', String(recall('keepsake') === id))
      row.onclick = () => {
        const wearing = recall('keepsake') === id
        remember('keepsake', wearing ? '' : id)
        for (const button of el('names').querySelectorAll('button')) button.setAttribute('aria-pressed', String(button === row && !wearing))
        appearance()
      }
    }
    el('names').append(row)
  }
  panel('ledger', true)
  el('closebook').focus({ preventScroll: true })
  el('register').scrollTop = 0
}
function closeBook() {
  panel('ledger', false)
  el('ledger').focus()
}
el('compare').onclick = () => location.assign('/vigil/trials')
el('ledger').onclick = showRegister
el('register').oncancel = e => { e.preventDefault(); closeBook() }
el('closebook').onclick = closeBook
for (const id of ['settings', 'worlds']) el(id).onclick = () => {
  const open = el(id).getAttribute('aria-expanded') !== 'true'
  panel(id, open)
  if (open) el(el(id).getAttribute('aria-controls')).scrollIntoView({ block: 'nearest' })
}


function switchTrial() {
  const p = stage.play.state
  if (!playing() || !p.journey?.trial || p.journey.prompt !== 'route' || p.stage !== 1) return false
  selectRoute('trial', nextTrial(trial))
  begin(true)
  return true
}
function selectCard(i) {
  if (!playing()) return
  const p = stage.play.state, from = p.stage
  if (!stage.play.choose(i)) return
  if (!front && p.journey && p.stage !== from) {
    Object.assign(stage.view, { azimuth: 180, elevation: 12 })
    if (!cfg.steady) el('world').animate([{ opacity: .12 }, { opacity: 1 }], { duration: 390, easing: 'ease-out' })
  }
  if (!p.offer) { choosing = false; controls.clear(); controls.grab() }
}
// A delayed parent result updates this end screen only. A new run owns
// a different field or journey, even though the player state is reused.
function submitReport(p) {
  const mission = p.field ?? p.journey
  if (mission.result?.pending) return
  mission.report ??= operationReport(p)
  const result = finishOperation(mission.report)
  const render = receipt => {
    mission.result = receipt
    if (mode() === 'end' && mission === (p.field ?? p.journey)) setMode('end')
  }
  if (typeof result.then !== 'function') return render(result)
  render({ pending: true, view: readWar(), error: 'Sending the mission report to the fleet…' })
  result.then(render)
}
function reportButton(p) {
  const result = (p.field ?? p.journey)?.result
  const retry = !!result?.error && !result.pending
  const button = el('restart')
  button.disabled = !!result?.pending
  button.textContent = result?.pending ? 'Sending report…' : retry ? 'Retry report' : 'Deploy again'
  if (retry) button.focus({ preventScroll: true })
  debrief(el, p, controls.labels())
}
function restart() {
  const p = stage?.play?.state
  if (campaign && mode() === 'end' && (p.field ?? p.journey)?.result?.error) return submitReport(p)
  begin(true)
}
function setMode(name) {
  body.dataset.view = name
  el('menu').hidden = name === 'play'
  if (el('menu').classList.contains('debrief')) {
    el('menu').classList.remove('debrief', 'mapping')
    el('atlas').replaceChildren()
    el('atlas').setAttribute('aria-label', 'Room map and boons')
    el('atlas').hidden = true
  }
  controls.clear()
  if (name === 'play') return
  const p = stage?.play.state ?? {}, night = stage?.view.night ?? {}
  const intro = name === 'intro', end = name === 'end', won = end && p.over === 'won', lost = end && !won
  const mapping = name === 'pause' && p.journey
  if (front) {
    if (intro) appearance()
    helping(false)
    for (const id of ['worlds', 'settings', 'ledger']) panel(id, false)
    if (end) {
      best = Math.max(best, p.score)
      remember(recordKey('best'), best)
      if (lost && !p.field.counted) {
        remember(recordKey('falls'), Math.min(999, count(recordKey('falls')) + 1))
        p.field.counted = true
      }
    }
    fieldHud.menu(name, stage?.play, ready, best, list('extras'))
    if (end) reportButton(p)
    document.exitPointerLock?.()
    if (!choices().includes(document.activeElement)) el('start').focus({ preventScroll: true })
    return
  }
  el('menu').classList.toggle('mapping', !!mapping)
  el('atlas').hidden = !mapping
  if (mapping) {
    const here = p.journey.path.at(-1)
    el('atlas').innerHTML = atlas(p, rooms[here.roomId])
    el('menu').scrollTop = 0
  }
  const first = won && route !== 'trial' && !recall('won')
  const close = endings[p.tale?.watch] ?? endings[1]
  if (end && (!minster || !p.journey.counted)) {
    if (minster) p.journey.counted = true
    best = Math.max(best, p.score); remember(recordKey('best'), best)
    if (won && p.clock < (Number(recall(recordKey('time'))) || Infinity)) remember(recordKey('time'), p.clock)
    if (route !== 'trial') {
      const met = p.tale.deeds.filter(d => d.done).map(d => d.id)
      remember('deeds', [...new Set([...list('deeds'), ...met])].join())
      if (won) remember('won', 1)
      else remember('falls', Math.min(999, count('falls') + 1))
      if (won && p.journey?.fate) remember('legacy', p.journey.fate)
      if (night.dated && p.score > dayBest(night.day)) remember(recordKey('tonight'), night.day + ':' + p.score)
    }
  }
  const put = (id, text) => { el(id).textContent = text; el(id).hidden = !text }
  const falls = count('falls')
  const complete = won && route === 'pilgrimage' && legacies.find(o => o.id === p.journey.fate)
  const took = intro ? [] : p.journey ? p.journey.loadout.map(b => b.name) : hud.taken(p.boons ?? [])
  onward = won && !minster && route !== 'trial' && p.tale.watch === 1
  const ways = [p.tale?.watch === 2 && secondWatch.name, ...modifiers.filter(m => night.mods?.includes(m.id)).map(m => m.name), night.steady && steady.name].filter(Boolean)
  body.dataset.result = end ? won ? 'won' : 'lost' : ''
  put('headline', intro ? '' : complete ? 'The roll of the living' : won ? close.title : lost ? defeatLine(falls) : 'Paused')
  put('rank', won && p.rank ? 'Rank ' + p.rank : '')
  el('description').textContent = intro ? invitation() : lost ? whyYouFell(p.last) : complete
    ? 'Five names read aloud. Five voices answering. ' + (complete.id === 'road' ? 'You lead them home.' : 'The garden will shelter them.')
    : won ? close.line + (p.tale.answered > 5 ? ' ' + secretLine : '') : ''
  put('how', won ? toNextRank(p) : lost ? 'Standing up again keeps your boons and lowers your rank.' : '')
  put('stats', intro ? '' : [tally(p), night.dated && 'Tonight’s best ' + dayBest(night.day).toLocaleString('en-US'), lost && route !== 'trial' && 'Nights lost ' + chalk(falls), end && ways.join(', ')].filter(Boolean).join('  ·  '))
  const news = []
  if (first) news.push('The Second Watch and new rules are open.')
  if (end && route === 'trial') news.push('Return to try another build or begin a pilgrimage.')
  if (complete) news.push('Next pilgrimage  ·  ' + complete.prize + '. ' + complete.effect)
  if (end && p.journey && route !== 'trial' && !complete) {
    news.push(p.journey.names.length + ' of 5 names kept.' + (p.journey.names.length ? ' Choose a keepsake in the register next time.' : ' Each district holds a name.'))
  }
  put('news', news.join(' '))
  if (mapping) {
    const j = p.journey, o = j.path.at(-1)
    el('description').textContent = j.prompt ? 'Choose a ' + ({ starter:'first boon', route:'route', reward:'boon', fate:'future' })[j.prompt] + ' to continue.' : p.goal.line
    put('boons', j.path.map(r => r.name).join('  ›  '))
    const room = rooms[o.roomId]
    if (!j.prompt && (!room.landmark || j.landmark) && !(o.roomId === 'altar' && j.trial)) put('how', room.hint)
    if (o.prize && j.cleared < p.stage) news.push('On clear  ·  ' + o.prize + '  ·  ' + o.bonus)
    if (!j.trial && !j.prompt) news.push(j.names.length + ' of 5 names recovered.')
    put('news', news.join(' '))
  } else put('boons', took.length ? 'Boons  ·  ' + took.join(', ') : '')
  el('goals').hidden = route === 'trial' || !intro && !won
  if (intro || won) showGoals()
  el('vows').hidden = !intro
  for (const b of el('vows').children) {
    b.hidden = b.dataset.open && (!recall('won') || route === 'trial') || journey() && b.dataset.id === 'prayer'
    b.setAttribute('aria-pressed', String(list('extras').includes(b.dataset.id)))
    if (b.dataset.id === 'tonight') {
      const top = dayBest(today())
      b.textContent = 'Tonight’s vigil' + (top ? '  ·  best ' + top.toLocaleString('en-US') : '')
    }
  }
  const start = route === 'trial' ? 'Try ' + trials[trial].name : journey() ? 'Begin pilgrimage' : 'Begin siege'
  el('start').textContent = { intro: ready ? start : 'Loading', pause: 'Resume', end: won ? onward ? 'Stand the Second Watch' : close.again : 'Stand up again' }[name]
  el('lobby').textContent = route === 'trial' ? 'Other trials' : won ? close.rest : 'Leave run'
  el('ease').hidden = !(lost && p.stage === 7 && p.retries > 0 && !night.steady)
  el('title').hidden = el('selection').hidden = el('worlds').hidden = !intro
  el('restart').hidden = intro || won && !onward
  el('restart').textContent = won ? close.again : lost ? 'New night' : 'Restart run'
  el('lobby').hidden = intro
  helping(false)
  panel('worlds', false)
  panel('settings', !minster && won && route !== 'trial')
  panel('ledger', false)
  el('compare').hidden = route !== 'trial'
  el('settings').hidden = !intro
  el('details').hidden = !intro
  el('ledger').hidden = !intro || route !== 'pilgrimage'
  if (intro) appearance()
  const quick = Number(recall(recordKey('time')))
  el('record').textContent = best ? 'Best ' + best.toLocaleString('en-US') + (quick ? '  ·  Fastest win ' + clockText(quick) : '') : route === 'trial' ? 'Trial run  ·  No story progress' : journey() ? 'Seven rooms  ·  Five names  ·  One night' : 'Seven stages'
  if (minster) {
    el('location').textContent = minster.name + '   /   Minster'
    el('journeys').hidden = el('ease').hidden = true
    el('lobby').hidden = end
    el('lobby').textContent = intro ? 'War map' : 'Leave for war map'
    el('start').textContent = end ? 'War map' : intro && ready ? 'Enter the minster' : el('start').textContent
    el('restart').hidden = !end
    el('restart').textContent = 'Deploy again'
    for (const b of el('vows').children) b.hidden = !['steady','slow'].includes(b.dataset.id)
    if (end) {
      reportButton(p)
      const result = p.journey.result, last = result?.view.last
      put('how', !result?.applied ? result?.error || 'This turn was already resolved.' :
        minster.name + '   ·   ' + (last.delta >= 0 ? '+' : '') + last.delta + '% control. ' +
          (!result.saved ? 'Browser storage unavailable.' : result.view.dawn ? result.view.dawn.name + ' ready in the field.' : last.dispatch || result.view.order.line))
    }
  }
  document.exitPointerLock?.()
  if (!choices().includes(document.activeElement)) el('start').focus({ preventScroll: true })
}
function controlsGuide() {
  const labels = controls.labels()
  if (front) return guide(labels) + fieldHud.guide(labels.pad)
  return guide(labels) + (journey() && !labels.pad ? '<div><kbd>M</kbd><span>Room map and boons</span></div>' : '')
}
function helping(on) { el('guide').innerHTML = controlsGuide(); el('guide').hidden = !on; if (on) el('guide').scrollIntoView({ block: 'nearest' }); el('help').setAttribute('aria-expanded', String(on)); el('help').textContent = on ? 'Hide controls' : 'Controls' }
// Each goal met gives a colour of edging for the armour. Press it to wear it.
function showGoals() {
  const wearing = recall('trim.' + chosen), title = document.createElement('b'); title.textContent = 'Goals for the ' + chosen[0].toUpperCase() + chosen.slice(1)
  el('goals').replaceChildren(title, ...goalsFor(chosen, journey()).map(d => {
    const ok = list('deeds').includes(d.id), o = document.createElement(ok ? 'button' : 'span'); o.textContent = d.line; if (!ok) return o
    const on = wearing === d.id; o.type = 'button'; o.style.setProperty('--trim', d.trim); o.setAttribute('aria-pressed', String(on)); o.title = on ? 'Go back to the usual edging' : 'Wear this edging'
    o.onclick = () => { remember('trim.' + chosen, on ? '' : d.id); if (mode() === 'intro') choose(chosen); else showGoals() }; return o
  }))
}
function pause() { if (playing() && !stage.play.state.over) { stage.view.playing = false; setMode('pause') } }
addEventListener('keydown', e => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.code !== 'KeyM' || !stage?.play.state.journey) return
  if (playing()) pause()
  else if (mode() === 'pause') begin(false)
})
addEventListener('keydown', e => {
  if (mode() === 'end' && e.code === 'KeyN' && !e.repeat && !e.altKey && !e.ctrlKey && !e.metaKey) el('sortie')?.click()
  if (!front || e.repeat || e.metaKey || e.ctrlKey || e.altKey || !stage || !playing() || stage.play.state.offer) return
  if (e.code === 'KeyB') stage.play.signal()
  if (e.code === 'KeyT') stage.play.cycle(e.shiftKey ? -1 : 1)
})
// In the menu the class stands in the world, turned to face the player.
function pose() { stage.view.night = {}; stage.play.reset(); stage.play.state.yaw = front ? Math.PI : 0; stage.play.state.events.length = 0; Object.assign(stage.view, { playing: false, clip: 'idle', time: 0, azimuth: front ? 155 : -25, elevation: 3, distance: 5, shoulder: innerWidth < innerHeight ? 0 : -1.5 }) }
function begin(fresh) {
  if (!ready || playing() || dark || el('register').open) return
  // The enemies are still being made ready behind the menu: go in as soon as they are.
  if (!manned) { eager = fresh ?? true; el('start').textContent = 'Opening the gates…'; return }
  if (fresh && fresh !== 'again') { stage.view.night = tonight(); if (!front && route !== 'trial') remember('nights', Math.min(999, stage.view.night.nights + 1)) }
  Object.assign(stage.input, { charge: false, burst: false, slash: false, parry: false, special: false, cast: false }); over = 0; if (fresh === 'again' && stage.play.retry()) { choosing = false; stage.view.azimuth = 180; stage.view.elevation = 12 } else if (fresh) { stage.play.reset(); choosing = false; stage.view.azimuth = 180; stage.view.elevation = 12 }
  Object.assign(stage.view, { playing: true, distance: 6.4, shoulder: innerWidth < innerHeight ? .8 : 1.6 }); sound.wake(); setMode('play'); document.activeElement?.blur(); if (!stage.play.state.offer) controls.grab(); last = performance.now()
}
// What the big button does: carry on, fight the same stage again, or start over.
const watching = on => remember('extras', [...list('extras').filter(id => id !== 'watch'), ...(on ? ['watch'] : [])].join())
function go() {
  if (campaign && mode() === 'end') return board()
  if (mode() === 'end' && onward) watching(true)
  begin(mode() === 'pause' ? false : mode() === 'end' && stage.play.state.over === 'lost' ? 'again' : true)
}
function lobby() { pose(); setMode('intro') }
// The last tenth is lighting the scene and drawing everything once.
const loading = (n, all) => { if (!ready) el('start').textContent = `Loading ${Math.floor(90 * n / Math.max(1, all))}%` }
// Opens the fight once everything in it has been drawn.
async function man() { const mine = casting; await stage.rest(); if (mine !== casting) return; manned = true; if (eager !== null) { const how = eager; eager = null; begin(how) } }
// The class is standing there: let the player in.
function open() { ready = true; el('start').disabled = false; lobby(); man() }
async function choose(name) {
  const mine = ++casting; manned = false; eager = null; chosen = name; remember('class', name); for (const b of el('classes').children) b.setAttribute('aria-pressed', String(b.dataset.name === name))
  ready = false; el('start').disabled = true; portrait(name); setMode('intro'); foundry?.open([name]); if (!stage) return
  try {
    // The new armour's shaders are built here too, never in the first fight.
    await stage.rebuild(dress(name)); if (mine === casting) open()
  } catch (error) { if (mine === casting) fail(error) }
}
const choices = () => playing() ? [] : [...el(el('register').hidden ? 'menu' : 'register').querySelectorAll('button')].filter(b => !b.disabled && b.getClientRects().length)
arrowKeys(choices)
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.1, Math.max(0, now - last) / 1000); last = now
  // While the cards are up the mouse is free and the fight's buttons are off.
  const upgrade = !!stage.play.state.offer; if (playing() && upgrade !== choosing) { choosing = upgrade; controls.clear(); upgrade ? document.exitPointerLock?.() : controls.grab() }
  const pad = controls.sample(dt), keys = controls.labels()
  if (words !== keys && !playing()) {
    words = keys
    el('guide').innerHTML = controlsGuide()
    el('device').textContent = keys.pad ? 'Controller connected' : 'Keyboard and mouse. To use a controller, press any button on it.'
    const hint = document.querySelector('#sortie kbd')
    if (hint) hint.textContent = keys.pad ? keys.special : 'N'
  }
  if (mode() === 'end' && el('sortie') && pad.edge & 8) el('sortie').click()
  else if (el('register').open && pad.edge & (2 | 512)) closeBook()
  else if (pad.edge & 512) playing() ? pause() : go()
  else if (mode() === 'pause' && pad.edge & 2) begin(false)
  else if (!playing() && pad.edge & 1) { const b = document.activeElement; b?.tagName === 'BUTTON' ? b.click() : el('start').click() }
  else if (!playing() && pad.edge & 0xf000) { const list = choices(), at = document.activeElement; (list.includes(at) ? neighbour(list, at, directions[31 - Math.clz32(pad.edge & 0xf000)]) : el('start')).focus() }
  else if (campaign && !playing() && pad.edge & 2) board()
  if (playing() && upgrade) hud.pad(pad.edge)
  else if (front && playing()) {
    if (pad.edge & (1 << 12)) stage.play.signal()
    if (pad.edge & (3 << 14)) stage.play.cycle(pad.edge & (1 << 14) ? -1 : 1)
  }
  if (dark) return; stage.tick(dt); const p = stage.play.state
  if (mode() === 'intro') { stage.view.clip = 'idle'; stage.view.time = (stage.view.time + dt) % stage.duration() }
  sound.mute(!playing()); sound.score(p, dt); sound.whine(p, dt); if (playing()) hud.show(p, { left: stage.play.left(), keys, aim: stage.input.aim, project: stage.project, calm: stage.view.calm })
  if (front && playing()) fieldHud.show(p, keys, stage.input.aim)
  if (campaign && playing() && p.over) {
    const destination = p.field || p.journey
    if (!destination.result) submitReport(p)
  }
  // Let the last blow land and the dead settle before the result comes up.
  if (playing() && p.over && (over += dt) > (p.over === 'won' ? 3 : .8)) { stage.view.playing = false; setMode('end') }
  if (ready || playing()) { stage.draw(); if (posed) unveil() }
}
for (const x of extras) { const b = document.createElement('button'); b.type = 'button'; b.dataset.id = x.id; if (x.open) b.dataset.open = 1; b.textContent = x.name; b.title = x.line; b.onfocus = b.onpointerenter = () => { el('details').textContent = x.line }; b.onclick = () => { const on = list('extras'); remember('extras', (on.includes(x.id) ? on.filter(id => id !== x.id) : [...on, x.id]).join()); b.setAttribute('aria-pressed', String(list('extras').includes(x.id)))
    if (mode() === 'intro') { el('description').textContent = invitation(); appearance() }
  }
  el('vows').append(b) }
el('start').onclick = go; el('restart').onclick = restart; el('lobby').onclick = campaign ? board : lobby; el('help').onclick = () => helping(el('guide').hidden)
el('ease').onclick = () => { remember('extras', [...new Set([...list('extras'), 'steady'])].join()); stage.view.night = { ...stage.view.night, steady: true, falls: count('falls') }; begin('again') }
// The browser can take the graphics away at any time. Stop the fight, say so, and
// carry on when it comes back; if it does not, a reload is the only way.
el('world').addEventListener('webglcontextlost', e => { e.preventDefault(); if (dark) return; pause(); el('description').textContent = 'The picture was lost. Getting it back…'; el('start').disabled = true; dark = setTimeout(() => { el('description').textContent = 'The picture did not come back. Load the page again to go on.'; el('start').disabled = false; el('start').textContent = 'Load again'; el('start').onclick = () => location.reload() }, 5000) })
el('world').addEventListener('webglcontextrestored', () => { clearTimeout(dark); dark = 0; el('start').onclick = go; el('start').disabled = !ready; if (mode() === 'pause') el('description').textContent = 'The picture is back.' })
el('audio').onclick = () => { cfg.audio = !cfg.audio; book.save(); listen() }
el('full').hidden = !document.fullscreenEnabled; el('full').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})
el('world').addEventListener('click', () => { if (playing() && !controls.aiming()) controls.grab() })
addEventListener('keydown', e => { if (e.code === 'Escape' && !e.repeat) { if (!el('register').hidden) closeBook(); else pause() } }); addEventListener('blur', pause); document.addEventListener('visibilitychange', () => { if (document.hidden) pause() })
const shakes = { signal: [140, .44, .23], supply: [90, .23, .26], lift: [350, .26, .74], dashcut: [65, .22, .64], cutHit: [74, .55, .28], sunblade: [55, .08, .55], catch: [44, .12, .24], gravebind: [115, .36, .09], gravebreak: [170, .66, .33], charged: [40, .1, .5], onbeat: [35, .15, .5], vented: [160, .8, .5], loaded: [40, .3, .2], knock: [60, .25, 0], lamp: [160, .3, .2], doorshut: [400, 1, .4], pound: [600, .9, .3], tombcrack: [200, .8, .4], crash: [300, 1, .5], toll: [350, .5, .3], breach: [200, .6, .3], turned: [260, .2, .5], swept: [120, .8, .4], maimed: [70, .4, .5], kneel: [200, .3, .1], slab: [900, .3, .1], landed: [70, .55, .3], parried: [90, .9, .9], execute: [120, .5, .5], severed: [160, 1, .6], rammed: [80, .8, .3], wallhit: [60, .5, .3], guard: [80, .7, .4], blocked: [50, .2, .6], evaded: [70, .1, .6], howl: [200, .15, .3], won: [500, .6, .6], wounded: [130, .8, .5], burst: [260, 1, .8], charge: [60, .3, .3], slam: [120, .5, .2], locked: [90, .1, .6] }
function feel(events, doc) { for (const e of events) { const s = e.type === 'landed' && e.heavy ? [130, 1, .6] : e.type === 'shot' ? [45, doc.combat.slug > 2 ? .7 : .12, .35] : e.type === 'impact' && e.hold ? [70, 1, .8] : e.type === 'release' ? { medium: [120, .7, .5], big: [260, 1, .8], final: [500, 1, 1] }[e.size] : shakes[e.type]; if (s) controls.rumble(...s) } }
el('crest').setAttribute('d', vigil.emblem)
for (const t of [...themes, vigil]) { const card = worldCard(t, () => { if (t === vigil) return; cfg.theme = t.id; book.save(); location.assign('/') }); card.setAttribute('aria-pressed', String(t === vigil)); el('themes').append(card) }
// A picture of the class in the menu, taken by tools/poster.cjs, stands in for
// the world until the world can be drawn. No picture, no harm.
const poster = el('poster'); let posed = true
const portrait = name => { posed = true; const src = `/design/posters/${name}.jpg`; if (!poster.src.endsWith(src)) poster.src = src; poster.hidden = false; poster.style.opacity = 1 }
function unveil() { posed = false; poster.style.opacity = 0; setTimeout(() => { if (!posed) poster.hidden = true }, 600) }
async function run() {
  listen(); const design = fetch(new URL('./vigil.json', import.meta.url)).then(r => { if (!r.ok) throw Error('The design file is missing'); return r.json() }), making = startForge({ keep: true, onCast: loading, packs: ['grain', 'world', 'foes', 'suit'] }), compiled = compileStudio(); making.catch(() => {}); compiled.catch(() => {})
  // The menu works at once; only the big button waits.
  file = await design; chosen = Object.hasOwn(file.classes, recall('class') ?? '') ? recall('class') : file.class; portrait(chosen)
  for (const name of Object.keys(file.classes)) { const b = document.createElement('button'); b.type = 'button'; b.dataset.name = b.textContent = name; b.onclick = () => { if (name !== chosen) choose(name) }; el('classes').append(b); b.setAttribute('aria-pressed', String(name === chosen)) }
  words = controls.labels(); el('guide').innerHTML = guide(words); setMode('intro')
  foundry = await making; foundry.open([chosen]); const code = await compiled; let worn = chosen
  const built = await createStage(el('world'), code, dress(worn), foundry, { game: true, front }), size = () => built.resize(Math.max(1, innerWidth), Math.max(1, innerHeight)); size(); addEventListener('resize', size)
  built.listen((events, doc) => {
    if (route === 'trial') {
      for (const e of events) if (e.type === 'trialClear') remember(recordKey('clear'), e.time.toFixed(1))
    }
    if (route === 'pilgrimage' && events.some(e => e.type === 'found')) {
      remember('register', knownNames([...names(), ...stage.play.state.journey.names]).join())
    }
    sound.hear(events, doc, { ...stage.play.state, aim: stage.input.aim }); hud.hear(events, stage.play.state); feel(events, doc) }); built.view.calm = cfg.steady
  while (worn !== chosen) { worn = chosen; await built.rebuild(dress(worn)) } // someone chose while it loaded
  stage = built; stage.set({ subject: 'play', playing: false }); pose(); last = performance.now(); requestAnimationFrame(frame)
  // The sound device opens while the shaders are built elsewhere; the score is written behind the menu.
  const mine = casting, warmed = stage.warm(k => { if (mine === casting) el('start').textContent = `Loading ${90 + Math.floor(9 * k)}%` }); setTimeout(sound.prepare); await warmed; setTimeout(sound.compose, 600); if (mine === casting) open()
}
run().catch(fail)
