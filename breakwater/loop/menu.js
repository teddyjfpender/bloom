// Title, set-up, settings, records, pause, the choices and the end. Every page
// is a grid: D-pad, stick and arrows move by where the buttons are, ✕ presses,
// ○ goes back, and where you are always shows.
import { arrowKeys, directions, neighbour } from '../../afterglow/navigate.js'
import { deeds, rankOf } from '../data/lines.js'
import { guns } from '../data/guns.js'
import { daily, kits, oaths, winds } from '../data/shop.js'
import { choices } from './keep.js'
import { campaignPage, suggestedWeapon, title as voyageTitle } from './voyage.js'
import { runList, runButton, replies, routeBook, briefing } from './runs.js'
import { runs, validRun, SIX_NAMES, openingPair, DEAD_LETTERS, letterGun } from '../data/runs.js'
import { letters, delivered, letterIndex } from '../data/letters.js'
import { review, mountReview, brief } from './moments.js'
import { armoury, locker } from './armoury.js'
import { controlPanel, nextStyle, livePad, padIcon } from './controller.js'
import { initial, allowed, commands } from './bindings.js'
import { buttonNames, physicalKey, remap } from '../../afterglow/preferences.js'
const time = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`, date = n => `${n % 100}.${Math.floor(n / 100) % 100}`
export const endings = { 1: 'fell', 2: 'left by boat', 3: 'brought them home', 5: 'sent the call', 6: 'broke the bell', 7: 'finished the roll', 8: 'held the island' }
// The settings page: [id, name, values, text for a value]. own: this game's; the rest are the player's for every world.
const percent = v => v ? v + '%' : 'Off'
const wide = v => Math.round(2 * Math.atan(Math.tan(v * Math.PI / 360) * 1.54) * 180 / Math.PI)
export const options = [
  ['view', 'Camera', choices.view, v => ['First person', 'Third person'][v], 1], ['invert', 'Look up and down', [false, true], v => v ? 'Inverted' : 'Normal'], ['stickSpeed', 'Stick speed', [60, 80, 100, 125, 150, 200], v => v + '%'],
  ['ads', 'Speed while aiming', [30, 40, 54, 70, 85, 100], v => v + '%'], ['mouse', 'Mouse speed', [50, 75, 100, 125, 150, 200], v => v + '%'], ['help', 'Aim help on a pad', choices.help, v => v ? v + '%' : 'Off', 1],
  ['fov', 'Field of view', [50, 57, 64, 72, 82], v => wide(v) + '°'], ['volume', 'Sound', [0, 20, 40, 55, 70, 85, 100], v => v ? v + '%' : 'Off'], ['rumble', 'Rumble', [false, true], v => v ? 'On' : 'Off'],
  ['blood', 'Blood', choices.blood, v => ({ full: 'Full', less: 'Less', brine: 'Dark water' })[v], 1], ['steady', 'Comfort mode', [false, true], v => v ? 'No flashes, no shake' : 'Off'], ['subs', 'Words for the wireless', choices.subs, v => v ? 'Shown' : 'Hidden', 1],
  ['entries', 'Entrance captions', choices.entries, v => ({ behind: 'Behind you', nearby: 'All nearby', off: 'Off' })[v], 1],
  ['words', 'Size of words', choices.words, v => v === 'large' ? 'Large' : 'Normal', 1],
  ['blur', 'Motion blur', [0, 25, 50, 75, 100, 125, 150], percent],
  ['shake', 'Camera shake', choices.shake, percent, 1], ['bob', 'Weapon bob', choices.bob, percent, 1],
  ['surge', 'Sprint field of view', choices.surge, percent, 1], ['deadzone', 'Stick dead zone', [4, 8, 11, 14, 18, 22, 26, 32], percent],
  ['quality', 'Graphics', choices.quality, v => ({ balanced: 'Balanced', fast: 'High refresh', detail: 'Fine detail' })[v], 1],
  ['fps', 'Frame rate', choices.fps, v => v ? 'Shown' : 'Hidden', 1]
]
function issueLetter(weapon,wind,mail) {
  const id=letterGun(weapon), l=letters[id]
  const best=mail[letterIndex(id,wind)].high
  const status=delivered(mail,id) ? 'Delivered' : 'Survive with '+l.goal+' qualifying kills'
  return `<div class="mail-issue"><b>${guns[id].name} · ${l.label}</b><span>${l.task} for double points.</span>
    <small>${status}${best ? ' · Best '+best+' pts' : ''} · Refitted · Extended Mags · Rapid Fire · Keeper kit</small></div>`
}

export function createMenu(root, { book, keep, sound, onStart, onLobby, onRestart, onVoyage, onChange, onLog, onChoose, controller = () => "" }) {
  const cfg = () => book.active.settings, own = keep.settings, esc = s => String(s).replace(/[<&]/g, c => ({ '<': '&lt;', '&': '&amp;' })[c]); let page = 'loading', back = 'intro', told = {}, words = null, armed = ''
  root.innerHTML = '<header><h1 id="menu-heading"></h1><p id="line" role="status"></p></header><div id="grid" class="grid"></div><footer id="keys"></footer>'
  const $ = id => root.querySelector('#' + id), items = () => [...$('grid').querySelectorAll('button')].filter(b => !b.disabled), shown = () => !['play', 'log'].includes(document.body.dataset.view)
  const b = (id, name, small = '', cls = '', more = '') => `<button id="${id}" class="${cls}" ${more}><span>${name}</span>${small ? `<small>${small}</small>` : ''}</button>`, gap = '<i class="row"></i>', head = t => `<h2>${t}</h2>`
  const valueOf = ([id, , list, , mine]) => { const v = mine ? own[id] : id === 'volume' && !cfg().audio ? 0 : cfg()[id]; return list.includes(v) ? v : list.reduce((a, c) => Math.abs(c - v) < Math.abs(a - v) ? c : a) }
  const locked = id => cfg().steady && ['blur','shake','bob','surge'].includes(id)
  function change(o, by = 1) { const [id, , list, , mine] = o, v = list[(list.indexOf(valueOf(o)) + by + list.length) % list.length]; if (mine) { own[id] = v; keep.save() } else { cfg()[id] = v; if (id === 'volume') cfg().audio = v > 0; book.save() } onChange(id); paint(id) }
  let endingIndex=0, replay=null
  let capture = null, lastPad = '', guideFrom = '', preview = null, testing = false
  const inGuide = () => page === 'controller' || page === 'keyboard'
  const controlsLine = () => {
    if (page === 'keyboard') return 'Choose an action, then press a key or mouse button. Esc cancels.'
    const exit = buttonNames(cfg().prompts,controller())[9]
    if (testing) return 'Move the sticks or press any button. Press ' + exit + ' or Esc to end the test.'
    if (capture) return 'Press a controller button. ' + exit + ' or Esc cancels.'
    if (!controller()) return 'Pair a controller in Bluetooth settings or connect by USB, then press a button.'
    return controller().replace(/\s*\(Vendor:.+$/i, '') + ' connected · Choose an action to rebind it.'
  }
  const controlsGrid = pad => controlPanel(pad,cfg(),keep.layout,controller(),capture,testing)
  function bindings(name) {
    if (!inGuide()) guideFrom = page
    go(name)
    title('Controls', controlsLine())
  }
  function testPad(on) {
    testing = on
    $('line').textContent = controlsLine()
    paint('test-pad')
  }
  function assign(value) {
    const { id, index } = capture
    capture = null
    if (page === 'controller') remap(keep.layout.pad ??= cfg().pad.slice(), index, value)
    else remap(keep.layout.keys,id,value)
    keep.save(); onChange('layout'); $('line').textContent = controlsLine(); paint('bind-' + id)
  }
  function cancel() { const at = capture.id; capture = null; $('line').textContent = controlsLine(); paint('bind-' + at) }
  const guide = () => b('controls',padIcon + 'Controls')
  const pages = {
    loading: () => b('start', told.go || 'Loading', '', 'big', 'disabled'),
    intro: () => { const day = daily(), left = keep.count; return b('start', own.mode ? 'Play '+runs[own.mode].name : 'Take the watch', own.mode ? runs[own.mode].style+' · '+runs[own.mode].length : keep.best[own.wind] ? `Best, ${winds[own.wind].name}: round ${keep.best[own.wind]}` : 'Outpost 44. Night one', 'big') + b('day', "Tonight's tide", keep.dayDone ? `Stood today: round ${keep.dayRound}` : `${oaths[Math.log2(day.oaths)].name}. ${kits[day.kit].name}`, 'side')
      + locker(own.mode===DEAD_LETTERS ? letterGun(own.weapon) : own.mode === SIX_NAMES ? openingPair(own.weapon)[0] : own.weapon) + runButton(own.mode) + head('How hard it blows') + winds.map((w, i) => b('wind' + i, w.name, w.line, own.wind === i ? 'on third' : 'third', `aria-pressed="${own.wind === i}"`)).join('') + (own.mode===DEAD_LETTERS ? issueLetter(own.weapon,own.wind,keep.mail) : head('What you came with') + kits.map((k, i) => b('kit' + i, k.name, own.mode === SIX_NAMES && i === 3 ? 'Extended Mags, no salvage' : k.line, own.kit === i ? 'on' : '', `aria-pressed="${own.kit === i}"`)).join('')) + gap
      + '<div class="menu-tools">' + b('book', "Keeper's log", `${left} of 24 deeds`) + b('records', 'Records', keep.nights ? `${keep.nights} nights` : 'None yet') + guide() + b('settings', 'Settings') + b('lobby', 'Leave') + '</div>' },
    armoury: () => armoury(own.weapon,own.mode===DEAD_LETTERS ? keep : null),
    runs: () => runList(keep),
    voyage: () => campaignPage(keep,armed==='reset-voyage'),
    branch: () => replies(told.routes),
    settings: () => b('keyboard','Keyboard & mouse','Edit bindings','third') + b('controller','Controller',controller() ? 'Connected · Edit buttons' : 'Connect or edit buttons','third') + b('back','Back','','third')
      + options.map(o => locked(o[0]) ? b('set-' + o[0], o[1], 'Off · Comfort mode', 'third', 'disabled') : b('set-' + o[0], o[1], o[3](valueOf(o)), 'third')).join(''),
    keyboard: () => controlsGrid(false), controller: () => controlsGrid(true),
    records: () => { const n=keep.voyage?.paths.length??0, cycle=n>1?b('read-path','Next ending',(endingIndex+1)+' of '+n):''
      const top = Object.entries(keep.arms).sort((a, b) => b[1] - a[1]).slice(0, 4); return `<div class="sheet"><div><h2>Furthest</h2>${winds.map((w, i) => `<p><b>${keep.best[i] || '–'}</b> ${w.name}${keep.best[i] ? ` <em>${rankOf(keep.best[i])}</em>` : ''}</p>`).join('')}${keep.ended ? `<p><b>${keep.ended}</b> times brought home</p>` : ''}</div><div><h2>What did it</h2>${top.map(([id, n]) => `<p><b>${n}</b> ${esc(+id === 0 ? 'Boathook' : +id === 12 ? 'Traps and the sea' : guns[id]?.name ?? '')}</p>`).join('') || '<p>Nothing yet</p>'}</div><div><h2>Last nights</h2>${keep.runs.slice(0, 6).map(r => `<p><b>${r.mode===DEAD_LETTERS ? (Number(r.points)||0)+' pts' : r.round}</b> ${r.campaign?'Campaign · ':''}${validRun(r.mode) ? runs[r.mode].name+' · ' : ''}${endings[r.how] ?? ''} <em>${r.kills} down, ${time(r.secs)}, ${date(r.on)}</em></p>`).join('') || '<p>None yet</p>'}</div></div>` + b('back','Back') + cycle + routeBook(keep,endingIndex) },
    details: () => told.card + b('start','Back to game'),
    pause: () => b('start', 'Resume', '', 'big') + b('book', "Keeper's log", 'Map, orders, radio', 'side') + guide() + b('settings', 'Settings') + b('again', armed === 'again' ? 'Sure? Press again' : 'Start over') + b('lobby', armed === 'lobby' ? 'Sure? Press again' : 'Leave'),
    oath: () => (told.answers ?? []).map((n, i) => b('pick' + i, (n === told.renew ? 'Renew • ' : '')+oaths[n].name, oaths[n].line, 'card third')).join(''),
    ending: () => b('pick0', 'Bring them home', 'Dawn. The log is closed.', 'card') + b('pick1', 'Keep the watch', 'Put the light out. The rounds go on.', 'card'),
    moments: () => review(told.tape,b),
    end: () => `${told.coda ? `<p class="coda">${told.coda}</p>` : ''}<div class="sheet">${(told.sheet ?? []).map(([n, t]) => `<div><p><b>${n}</b> ${t}</p></div>`).join('')}</div>${told.fresh?.length ? `<p class="fresh">${told.fresh.map(n => `<b>${deeds[n].name}</b> ${deeds[n].how}`).join('<br>')}</p>` : ''}` + b('start', told.play ?? (told.mode ? 'Replay '+runs[told.mode].name : 'Stand up again'), told.next ?? '', 'big')
      + (told.mode===DEAD_LETTERS
        ? b('armoury','Change gun','Choose another letter','side')
        : b('home','Another night','Change run, weapon or kit','side'))
      + (told.tape ? b('moments','Last moments',brief(told.tape).name+' · Review your fall') : '')
      + (told.mode===DEAD_LETTERS ? b('home','Another night') : '')
      + b('book',"Keeper's log",`${keep.count} of 24 deeds`) + b('records','Records') + b('lobby','Leave')
  }
  function paint(at) {
    const grid = $('grid')
    replay?.stop()
    grid.className = 'grid ' + page
    grid.innerHTML = pages[page]()
    replay = page === 'moments' ? mountReview(grid,told.tape) : null
    preview = page === 'controller' ? livePad(grid) : null
    const w = words, list = page === 'pause' || page === 'intro' && !keep.nights
      ? [['Move', w?.move], ['Look', w?.look], ['Fire', w?.fire], ['Use / buy', w?.use]] : []
    $('keys').innerHTML = w ? list.map(([a, c]) => `<span><b>${c}</b>${a}</span>`).join('') : ''
    const to = at && ($(at) ?? $('set-' + at))
    ;(to || root.querySelector('#start:enabled') || items()[0])?.focus({ preventScroll: true })
  }
  function go(name, at) {
    page = name
    if (page==='records') endingIndex=0
    capture = null
    testing = false
    armed = ''
    root.scrollTop = 0
    paint(at)
    if (at) document.activeElement?.scrollIntoView?.({ block: 'nearest' })
  }
  const heads = { moments:['Last moments','← → step half a second · Use the bumpers to jump between hits.'], runs: ['Choose a run', 'Choose a watch or follow the crew through four linked chapters.'], armoury: ['Armoury', 'Choose a starting weapon. Any modern choice equips six racks across the island.'], settings: ['Settings', ''], records: ['Records', 'Scroll with ↑ ↓ or the D-pad.'], intro: ['Breakwater', 'Hold the light station. Watch the striped walls and boarded windows.'], pause: ['Paused', ''] }
  function sub(name) { back = page; title(...heads[name]); go(name) } function title(a, c = '') { root.querySelector('h1').textContent = a; $('line').textContent = c }
  function leave() {
    const from = page
    if (page==='voyage') {
      title(...heads.runs)
      return go('runs','voyage')
    }
    if (inGuide()) {
      const settings = guideFrom === 'settings'
      title(...(settings ? heads.settings : told.head))
      go(guideFrom, settings ? from : 'controls')
      return
    }
    title(...(back === 'intro' ? heads.intro : told.head ?? heads[back] ?? heads.pause))
    go(back, from)
  }
  // Leaving a night in the middle is asked twice, on the same button.
  const sure = (id, then) => { if (page !== 'pause' || armed === id) { armed = ''; then() } else { armed = id; paint(id) } }
  const press = id => {
    if (id === 'moments' && page === 'end' && told.tape) return sub('moments')
    if (id === 'roll') return replay?.toggle()
    if (id === 'earlier' || id === 'later') return replay?.jump(id === 'earlier' ? -1 : 1)
    if(id==='read-path'){
      endingIndex=(endingIndex+1)%keep.voyage.paths.length
      paint(id)
      root.querySelector('.crossing')?.scrollIntoView({block:'nearest'})
      return
    }
    if (id==='voyage') {
      title(voyageTitle,'Four linked runs. Each decision changes the next chapter.')
      return go('voyage','sail')
    }
    if (id==='reset-voyage') {
      if (armed==='reset-voyage') return onVoyage(true)
      armed='reset-voyage'
      return paint(id)
    }
    if (id==='sail') return onVoyage(false,suggestedWeapon(keep))
    if (id==='own-weapon') return onVoyage(false)
    if (id==='start' && page==='end' && told.campaign) {
      if (told.finished) return sub('records')
      return onVoyage(false)
    }
    if (id === 'runs') {
      back = page
      title(...heads.runs)
      return go('runs','watch-'+own.mode)
    }
    if (page === 'runs' && id.startsWith('watch-')) {
      const choice = Number(id.slice(6))
      if (!choices.mode.includes(choice)) return
      own.mode = choice
      keep.save()
      sound?.play?.('pick',{ to:'menu', loud:.5 })
      onChange('mode')
      title(...heads.intro)
      return go('intro','start')
    }
    if (id === 'armoury') {
      back = page
      if (own.mode===DEAD_LETTERS) title('Armoury','Choose a refit. The totals show your best scores on '+winds[own.wind].name+'.')
      else title(...heads.armoury)
      return go('armoury', 'equip-' + (own.mode===DEAD_LETTERS ? letterGun(own.weapon) : own.weapon ?? 1))
    }
    if (page === 'armoury' && id.startsWith('equip-')) {
      const weapon = Number(id.slice(6))
      if (!choices.weapon.includes(weapon)) return
      own.weapon = weapon
      keep.save()
      sound?.play?.('pick', { to: 'menu', loud: .5 })
      onChange('weapon')
      if (back==='end') return api.show('intro')
      title(...heads.intro)
      return go('intro', 'start')
    }
    if (id === 'test-pad') return testPad(!testing)
    if (id === 'controls') return bindings('controller')
    if (id === 'keyboard' || id === 'controller') return bindings(id)
    if (id === 'prompts') {
      cfg().prompts = nextStyle(cfg().prompts)
      book.save(); onChange('layout'); $('line').textContent = controlsLine(); paint(id); return
    }
    if (id.startsWith('bind-')) {
      const [name,,,index] = commands.find(row => row[0] === id.slice(5))
      capture = { id: name, index }
      $('line').textContent = page === 'keyboard' ? 'Press a key or mouse button. Esc cancels.' : 'Press a controller button. ' + buttonNames(cfg().prompts,controller())[9] + ' cancels.'
      paint(id); return
    }
    if (id === 'reset') {
      if (page === 'keyboard') keep.layout.keys = { ...initial }; else keep.layout.pad = null
      capture = null; keep.save(); onChange('layout'); $('line').textContent = controlsLine(); paint(id); return
    }
    sound?.play?.('pick', { to: 'menu', loud: .5 }); const set = options.find(o => 'set-' + o[0] === id); if (set) return change(set); if (/^wind\d/.test(id)) { own.wind = +id.at(-1); keep.save(); return paint(id) } if (/^kit\d/.test(id)) { own.kit = +id.at(-1); keep.save(); return paint(id) } if (/^pick\d/.test(id)) return onChoose(+id.at(-1))
    ;({ start: () => onStart(), day: () => onStart(daily()), again: () => sure('again', onRestart), home: () => { api.show('intro') }, lobby: () => sure('lobby', onLobby), back: leave, settings: () => sub('settings'), records: () => sub('records'), book: () => onLog() })[id]?.()
  }
  // Capture before menu navigation, so arrows and the confirm button
  // can be rebound without activating a second action on the same press.
  addEventListener('keydown', e => {
    if (!capture && !testing) return
    e.stopImmediatePropagation(); e.preventDefault()
    if (e.repeat) return
    if (testing) { if (e.code === 'Escape' || e.code === 'Enter' || e.code === 'Space') testPad(false); return }
    if (e.code === 'Escape') return cancel()
    if (page === 'keyboard' && allowed(physicalKey(e.code))) assign(physicalKey(e.code))
  }, true)
  let boundOnDown = false
  addEventListener('mousedown', e => {
    boundOnDown = false
    if (page !== 'keyboard' || !capture || e.button > 4) return
    boundOnDown = true
    e.preventDefault(); e.stopImmediatePropagation(); assign('mouse' + e.button)
  }, true)
  root.addEventListener('contextmenu',e => { if (page === 'keyboard' || page === 'details') e.preventDefault() })
  root.addEventListener('click', e => {
    if (!shown()) return
    if (boundOnDown && e.detail) { boundOnDown = false; return }
    const t = e.target.closest?.('button')
    if (!t || t.disabled) return
    if (capture) return cancel()
    if (testing) return testPad(false)
    press(t.id)
  })
  function describe(e) {
    if (page !== 'runs') return
    const id = e.target.closest?.('button')?.id
    if (!id?.startsWith('watch-')) return
    const note=$('run-note')
    if (note.dataset.run===id) return
    note.dataset.run=id
    note.innerHTML=briefing(+id.slice(6),own.weapon)
  }
  // Opening the grid under a stationary cursor should leave the selected
  // briefing in place until the player deliberately points at another card.
  root.addEventListener('pointermove', describe)
  root.addEventListener('focusin', e => {
    describe(e)
    if (page!=='records') e.target.scrollIntoView({ block: 'nearest' })
    sound?.play?.('move', { to: 'menu', loud: .25 })
  })
  // A station card has a single action. Leave arrows available to a
  // player who uses one for Inspect.
  function scrollRecords(sign) { root.scrollTop+=sign*Math.max(80,Math.round(root.clientHeight*.55)) }
  root.addEventListener('keydown',e=>{
    if (replay && shown() && ['ArrowLeft','ArrowRight','ArrowDown','ArrowUp','Home','End'].includes(e.code)) {
      e.stopPropagation()
      if (e.target.id === 'scrub') return
      e.preventDefault()
      if (e.code==='Home' || e.code==='End') return replay.step(e.code==='Home'?-20:20)
      if (e.code==='ArrowRight' || e.code==='ArrowLeft') return replay.step(e.code==='ArrowRight'?1:-1)
      const to = e.code==='ArrowDown' ? $('back') : $('roll')
      to.focus()
      return
    }
    if (page!=='records' || !shown() || !['ArrowUp','ArrowDown','PageUp','PageDown'].includes(e.code)) return
    e.preventDefault()
    e.stopPropagation()
    scrollRecords(e.code.endsWith('Up')?-1:1)
  })
  arrowKeys(() => shown() && page !== 'details' ? items() : [])
  addEventListener('keydown', e => { if (!shown() || e.repeat) return; if (e.code === 'Escape' || e.code === 'Backspace') { e.preventDefault(); api.back() } })
  const api = {
    get page() { return page }, get view() { return own.view }, setView(v) { own.view = v; keep.save(); if (page === 'settings') paint('view') },
    back() {
      if (capture) cancel()
      else if (testing) testPad(false)
      else if (inGuide() || page === 'moments' || page === 'settings' || page === 'records' || page === 'armoury' || page === 'runs' || page === 'voyage') leave()
      else if (page === 'pause' || page === 'details') onStart()
      else if (page === 'end') api.show('intro')
    },
    // name: loading, intro, pause, details, oath, ending or end. fresh: deeds done tonight. sheet: [number, word] pairs.
    show(name, given = {}) {
      told = { ...given, head: [given.title ?? heads[name]?.[0] ?? 'Breakwater', given.line ?? heads[name]?.[1] ?? ''] }
      words = given.words ?? words
      document.body.dataset.view = name
      root.setAttribute('aria-labelledby','menu-heading')
      if (name === 'details' || name === 'branch') {
        root.setAttribute('role','dialog')
        root.setAttribute('aria-modal','true')
      } else {
        root.removeAttribute('role')
        root.removeAttribute('aria-modal')
      }
      title(...told.head)
      go(name)
    },
    // The names of the buttons, when the player picks up the pad or puts it down.
    words(w) {
      if (words === w) return
      words = w
      if (!shown() || inGuide() || replay) return
      if (page === 'details') {
        for (const key of $('grid').querySelectorAll('[data-action]')) key.textContent = words[key.dataset.action]
      } else paint(document.activeElement?.id)
    },
    // Back from the log: the page that was up, as it was.
    again() { document.body.dataset.view = ['settings', 'records'].includes(page) ? back : page; paint('book') },
    // The pad's new presses while a menu is up. A value also goes back and forth on L1 and R1.
    press(edge,raw) {
      if (!shown()) return
      if (lastPad !== controller()) {
        lastPad = controller()
        if (page === 'controller') {
          if (!lastPad) { capture = null; testing = false }
          $('line').textContent = controlsLine()
        }
        if (page === 'settings' || page === 'controller') paint(document.activeElement?.id)
      }
      preview?.(raw)
      if (!edge) return
      // A stick also produces virtual D-pad edges for navigation. Only
      // a physical press can trigger a binding or close the card.
      const pressed = i => (edge & 1 << i) && (raw?.buttons[i] ?? 1) > .3
      if (page === 'details' && (pressed(9) || pressed((keep.layout.pad ?? cfg().pad)[8]))) return api.back()
      if (testing) { if (edge & 1 << 9) testPad(false); return }
      if (capture) {
        if (edge & 1 << 9) return cancel()
        if (page === 'controller') for (let i = 0; i < 16; i++) if (pressed(i)) return assign(i)
        return
      }
      if (replay) {
        if (edge & 2) return api.back()
        if (edge & (1<<4|1<<5)) return replay.jump(edge & 1<<4 ? -1 : 1)
        if (edge & (1<<14|1<<15)) return replay.step(edge & 1<<14 ? -1 : 1)
        if (edge & (1<<12|1<<13)) return $(edge & 1<<12 ? 'roll' : 'back').focus()
        if (edge & 1) (document.activeElement?.closest('#grid button') ?? $('roll')).click()
        return
      }
      if(page==='records' && edge & (1<<12|1<<13)) return scrollRecords(edge&1<<12?-1:1)
      const list = items(), at = list.includes(document.activeElement) ? document.activeElement : null; for (const [i, way] of Object.entries(directions)) if (edge & 1 << i) { const to = at ? neighbour(list, at, way) : list[0]; to?.focus({ preventScroll: true }); to?.scrollIntoView?.({ block: 'nearest' }) }
      const set = at && options.find(o => 'set-' + o[0] === at.id); if (set && edge & (1 << 4 | 1 << 5)) change(set, edge & 1 << 4 ? -1 : 1); if (edge & 1) (at ?? list[0])?.click(); else if (edge & 2) api.back(); else if (edge & 1 << 9 && ['intro', 'pause', 'end'].includes(page)) press('start')
    }
  }
  return api
}
