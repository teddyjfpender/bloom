// Title, set-up, settings, records, pause, the choices and the end. Every page
// is a grid: D-pad, stick and arrows move by where the buttons are, ✕ presses,
// ○ goes back, and where you are always shows.
import { arrowKeys, directions, neighbour } from '../../afterglow/navigate.js'
import { deeds, rankOf } from '../data/lines.js'
import { guns } from '../data/guns.js'
import { daily, kits, oaths, winds } from '../data/shop.js'
import { choices } from './keep.js'
import { initial, allowed, commands, keyLabel } from './bindings.js'
import { buttonNames, physicalKey, remap } from '../../afterglow/preferences.js'
const time = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`, date = n => `${n % 100}.${Math.floor(n / 100) % 100}`
export const endings = { 1: 'fell', 2: 'left by boat', 3: 'brought them home' }
// The settings page: [id, name, values, text for a value]. own: this game's; the rest are the player's for every world.
const percent = v => v ? v + '%' : 'Off'
const wide = v => Math.round(2 * Math.atan(Math.tan(v * Math.PI / 360) * 1.54) * 180 / Math.PI)
export const options = [
  ['view', 'Camera', choices.view, v => ['First person', 'Third person'][v], 1], ['invert', 'Look up and down', [false, true], v => v ? 'Inverted' : 'Normal'], ['stickSpeed', 'Stick speed', [60, 80, 100, 125, 150, 200], v => v + '%'],
  ['ads', 'Speed while aiming', [30, 40, 54, 70, 85, 100], v => v + '%'], ['mouse', 'Mouse speed', [50, 75, 100, 125, 150, 200], v => v + '%'], ['help', 'Aim help on a pad', choices.help, v => v ? v + '%' : 'Off', 1],
  ['fov', 'Field of view', [50, 57, 64, 72, 82], v => wide(v) + '°'], ['volume', 'Sound', [0, 20, 40, 55, 70, 85, 100], v => v ? v + '%' : 'Off'], ['rumble', 'Rumble', [false, true], v => v ? 'On' : 'Off'],
  ['blood', 'Blood', choices.blood, v => ({ full: 'Full', less: 'Less', brine: 'Dark water' })[v], 1], ['steady', 'Comfort mode', [false, true], v => v ? 'No flashes, no shake' : 'Off'], ['subs', 'Words for the wireless', choices.subs, v => v ? 'Shown' : 'Hidden', 1],
  ['words', 'Size of words', choices.words, v => v === 'large' ? 'Large' : 'Normal', 1],
  ['blur', 'Motion blur', [0, 25, 50, 75, 100, 125, 150], percent],
  ['shake', 'Camera shake', choices.shake, percent, 1], ['bob', 'Weapon bob', choices.bob, percent, 1],
  ['surge', 'Sprint field of view', choices.surge, percent, 1], ['deadzone', 'Stick dead zone', [4, 8, 11, 14, 18, 22, 26, 32], percent]
]
export function createMenu(root, { book, keep, sound, onStart, onLobby, onRestart, onChange, onLog, onChoose, controller = () => "" }) {
  const cfg = () => book.active.settings, own = keep.settings, esc = s => String(s).replace(/[<&]/g, c => ({ '<': '&lt;', '&': '&amp;' })[c]); let page = 'loading', back = 'intro', told = {}, words = null, armed = ''
  root.innerHTML = '<header><h1></h1><p id="line" role="status"></p></header><div id="grid" class="grid"></div><footer id="keys"></footer>'
  const $ = id => root.querySelector('#' + id), items = () => [...$('grid').querySelectorAll('button')].filter(b => !b.disabled), shown = () => !['play', 'log'].includes(document.body.dataset.view)
  const b = (id, name, small = '', cls = '', more = '') => `<button id="${id}" class="${cls}" ${more}><span>${name}</span>${small ? `<small>${small}</small>` : ''}</button>`, gap = '<i class="row"></i>', head = t => `<h2>${t}</h2>`
  const valueOf = ([id, , list, , mine]) => { const v = mine ? own[id] : id === 'volume' && !cfg().audio ? 0 : cfg()[id]; return list.includes(v) ? v : list.reduce((a, c) => Math.abs(c - v) < Math.abs(a - v) ? c : a) }
  const locked = id => cfg().steady && ['blur','shake','bob','surge'].includes(id)
  function change(o, by = 1) { const [id, , list, , mine] = o, v = list[(list.indexOf(valueOf(o)) + by + list.length) % list.length]; if (mine) { own[id] = v; keep.save() } else { cfg()[id] = v; if (id === 'volume') cfg().audio = v > 0; book.save() } onChange(id); paint(id) }
  let capture = null, lastPad = ''
  const controlsLine = () => page === 'keyboard' ? 'Choose an action, then press a key or a mouse button. Esc cancels.'
    : controller() ? 'Connected · ' + controller().replace(/\s*\(Vendor:.+$/i, '') + '. Choose an action, then press a button. ' + buttonNames(cfg().prompts,controller())[9] + ' cancels.'
      : 'Pair a controller in Bluetooth settings or connect by USB, then press a button.'
  const controlsGrid = pad => {
    const names = buttonNames(cfg().prompts,controller()), map = keep.layout.pad ?? cfg().pad
    return commands.map(([id,label,key,i]) => {
      if (pad ? i == null : !key) return ''
      const waiting = capture?.id === id
      return b('bind-' + id, label, waiting ? 'Listening…' : pad ? names[map[i]] : keyLabel(keep.layout.keys[id]), waiting ? 'on' : '')
    }).join('') + gap + b('reset','Reset bindings',pad ? 'Use profile buttons' : 'Default keys','') + b('back','Back')
  }
  function bindings(name) { title(name === 'keyboard' ? 'Keyboard & mouse' : 'Controller'); go(name); $('line').textContent = controlsLine() }
  function assign(value) {
    const { id, index } = capture
    capture = null
    if (page === 'controller') remap(keep.layout.pad ??= cfg().pad.slice(), index, value)
    else remap(keep.layout.keys,id,value)
    keep.save(); onChange('layout'); $('line').textContent = controlsLine(); paint('bind-' + id)
  }
  function cancel() { const at = capture.id; capture = null; $('line').textContent = controlsLine(); paint('bind-' + at) }
  const pages = {
    loading: () => b('start', told.go || 'Loading', '', 'big', 'disabled'),
    intro: () => { const day = daily(), left = keep.count; return b('start', 'Take the watch', keep.best[own.wind] ? `Best, ${winds[own.wind].name}: round ${keep.best[own.wind]}` : 'Outpost 44. Night one', 'big') + b('day', "Tonight's tide", keep.dayDone ? `Stood today: round ${keep.dayRound}` : `${oaths[Math.log2(day.oaths)].name}. ${kits[day.kit].name}`, 'side')
      + head('How hard it blows') + winds.map((w, i) => b('wind' + i, w.name, w.line, own.wind === i ? 'on third' : 'third', `aria-pressed="${own.wind === i}"`)).join('') + head('What you came with') + kits.map((k, i) => b('kit' + i, k.name, k.line, own.kit === i ? 'on' : '', `aria-pressed="${own.kit === i}"`)).join('') + gap
      + b('book', "Keeper's log", `${left} of 24 deeds`) + b('records', 'Records', keep.nights ? `${keep.nights} nights` : 'None yet') + b('settings', 'Settings') + b('lobby', 'Leave') },
    settings: () => b('keyboard','Keyboard & mouse','Edit bindings','third') + b('controller','Controller',controller() ? 'Connected · Edit buttons' : 'Connect or edit buttons','third') + b('back','Back','','third')
      + options.map(o => locked(o[0]) ? b('set-' + o[0], o[1], 'Off · Comfort mode', 'third', 'disabled') : b('set-' + o[0], o[1], o[3](valueOf(o)), 'third')).join(''),
    keyboard: () => controlsGrid(false), controller: () => controlsGrid(true),
    records: () => { const top = Object.entries(keep.arms).sort((a, b) => b[1] - a[1]).slice(0, 4); return `<div class="sheet"><div><h2>Furthest</h2>${winds.map((w, i) => `<p><b>${keep.best[i] || '–'}</b> ${w.name}${keep.best[i] ? ` <em>${rankOf(keep.best[i])}</em>` : ''}</p>`).join('')}${keep.ended ? `<p><b>${keep.ended}</b> times brought home</p>` : ''}</div><div><h2>What did it</h2>${top.map(([id, n]) => `<p><b>${n}</b> ${esc(+id === 0 ? 'Boathook' : +id === 12 ? 'Traps and the sea' : guns[id]?.name ?? '')}</p>`).join('') || '<p>Nothing yet</p>'}</div><div><h2>Last nights</h2>${keep.runs.slice(0, 6).map(r => `<p><b>${r.round}</b> ${endings[r.how] ?? ''} <em>${r.kills} down, ${time(r.secs)}, ${date(r.on)}</em></p>`).join('') || '<p>None yet</p>'}</div></div>` + b('back', 'Back') },
    pause: () => b('start', 'Resume', '', 'big') + b('book', "Keeper's log", 'Map, pages, deeds', 'side') + b('settings', 'Settings') + b('again', armed === 'again' ? 'Sure? Press again' : 'Start over') + b('lobby', armed === 'lobby' ? 'Sure? Press again' : 'Leave'),
    oath: () => (told.answers ?? []).map((n, i) => b('pick' + i, oaths[n].name, oaths[n].line, 'card third')).join(''),
    ending: () => b('pick0', 'Bring them home', 'Dawn. The log is closed.', 'card') + b('pick1', 'Keep the watch', 'Put the light out. The rounds go on.', 'card'),
    end: () => `<div class="sheet">${(told.sheet ?? []).map(([n, t]) => `<div><p><b>${n}</b> ${t}</p></div>`).join('')}</div>${told.fresh?.length ? `<p class="fresh">${told.fresh.map(n => `<b>${deeds[n].name}</b> ${deeds[n].how}`).join('<br>')}</p>` : ''}` + b('start', 'Stand up again', told.next ?? '', 'big') + b('home', 'Another night', 'Change the wind or the kit', 'side') + b('book', "Keeper's log", `${keep.count} of 24 deeds`) + b('records', 'Records') + b('lobby', 'Leave')
  }
  function paint(at) { $('grid').className = 'grid ' + page; $('grid').innerHTML = pages[page](); const w = words, list = page === 'pause' || page === 'intro' && !keep.nights ? [['Move', w?.move], ['Look', w?.look], ['Fire', w?.fire], ['Aim', w?.aim], ['Boathook', w?.gaff], ['Use, buy, mend', w?.use], ['Run', w?.sprint], ['Slide', w?.slide], ['Jump', w?.jump], ['Reload', w?.reload], ['Change weapon', w?.swap], ['Belt tool', w?.belt], ['Camera', w?.view], ['Log and map', w?.log]] : []
    $('keys').innerHTML = w ? list.map(([a, c]) => `<span><b>${c}</b>${a}</span>`).join('') : ''; const to = !at ? null : (root.querySelector('#' + at) ?? root.querySelector('#set-' + at)); (to ?? root.querySelector('#start:enabled') ?? items()[0])?.focus({ preventScroll: true }) }
  function go(name, at) { page = name; capture = null; armed = ''; root.scrollTop = 0; paint(at); if (at) document.activeElement?.scrollIntoView?.({ block: 'nearest' }) }
  const heads = { settings: ['Settings', ''], records: ['Records', ''], intro: ['Breakwater', 'Hold the light station. What the sea took comes back with every tide.'], pause: ['Paused', ''] }
  function sub(name) { back = page; title(...heads[name]); go(name) } function title(a, c = '') { root.querySelector('h1').textContent = a; $('line').textContent = c }
  function leave() { const from = page; if (page === 'keyboard' || page === 'controller') { title(...heads.settings); go('settings',from); return } title(...(back === 'intro' ? heads.intro : told.head ?? heads[back] ?? heads.pause)); go(back, from) }
  // Leaving a night in the middle is asked twice, on the same button.
  const sure = (id, then) => { if (page !== 'pause' || armed === id) { armed = ''; then() } else { armed = id; paint(id) } }
  const press = id => {
    if (id === 'keyboard' || id === 'controller') return bindings(id)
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
    if (!capture) return
    e.stopImmediatePropagation(); e.preventDefault()
    if (e.repeat) return
    if (e.code === 'Escape') return cancel()
    if (page === 'keyboard' && allowed(physicalKey(e.code))) assign(physicalKey(e.code))
  }, true)
  addEventListener('mousedown', e => {
    if (page !== 'keyboard' || !capture || e.button > 4) return
    e.preventDefault(); e.stopImmediatePropagation(); assign('mouse' + e.button)
  }, true)
  root.addEventListener('contextmenu',e => { if (page === 'keyboard') e.preventDefault() })
  root.addEventListener('click', e => { const t = e.target.closest?.('button'); if (t && !t.disabled) press(t.id) }); root.addEventListener('focusin', () => sound?.play?.('move', { to: 'menu', loud: .25 })); arrowKeys(() => shown() ? items() : [])
  addEventListener('keydown', e => { if (!shown() || e.repeat) return; if (e.code === 'Escape' || e.code === 'Backspace') { e.preventDefault(); api.back() } })
  const api = {
    get page() { return page }, get view() { return own.view }, setView(v) { own.view = v; keep.save(); if (page === 'settings') paint('view') },
    back() { if (capture) cancel(); else if (['settings','records','keyboard','controller'].includes(page)) leave(); else if (page === 'pause') onStart(); else if (page === 'end') api.show('intro') },
    // name: loading, intro, pause, oath, ending or end. fresh: deeds done tonight. sheet: [number, word] pairs.
    show(name, given = {}) { told = { ...given, head: [given.title ?? heads[name]?.[0] ?? 'Breakwater', given.line ?? heads[name]?.[1] ?? ''] }; words = given.words ?? words; document.body.dataset.view = name; title(...told.head); go(name) },
    // The names of the buttons, when the player picks up the pad or puts it down.
    words(w) { words = w; const at = document.activeElement?.id; if (shown()) paint(at) },
    // Back from the log: the page that was up, as it was.
    again() { document.body.dataset.view = ['settings', 'records'].includes(page) ? back : page; paint('book') },
    // The pad's new presses while a menu is up. A value also goes back and forth on L1 and R1.
    press(edge) {
      if (!shown()) return
      if (lastPad !== controller()) {
        lastPad = controller()
        if (page === 'controller' && !capture) $('line').textContent = controlsLine()
        if (page === 'settings' || page === 'controller') paint(document.activeElement?.id)
      }
      if (!edge) return
      if (capture) {
        if (edge & 1 << 9) cancel()
        else if (page === 'controller') for (let i = 0; i < 16; i++) if (edge & 1 << i) { assign(i); break }
        return
      }
      const list = items(), at = list.includes(document.activeElement) ? document.activeElement : null; for (const [i, way] of Object.entries(directions)) if (edge & 1 << i) { const to = at ? neighbour(list, at, way) : list[0]; to?.focus({ preventScroll: true }); to?.scrollIntoView?.({ block: 'nearest' }) }
      const set = at && options.find(o => 'set-' + o[0] === at.id); if (set && edge & (1 << 4 | 1 << 5)) change(set, edge & 1 << 4 ? -1 : 1); if (edge & 1) (at ?? list[0])?.click(); else if (edge & 2) api.back(); else if (edge & 1 << 9 && ['intro', 'pause', 'end'].includes(page)) press('start')
    }
  }
  return api
}
