// Title, pause and end. BLOCKOUT. A grid: D-pad, stick and arrows move by where
// the buttons are, and the focus always shows.
import { arrowKeys, directions, neighbour } from '../../afterglow/navigate.js'
import { labels } from './input.js'
export function createMenu(root, { book, onStart, onLobby, onRestart, onChange }) {
  const cfg = () => book.active.settings, own = { view: 0 }; try { own.view = Number(localStorage.getItem('bloom.breakwater.view')) || 0 } catch { }
  root.innerHTML = `<h1></h1><p id="line" role="status"></p><div class="grid"><button id="start" disabled>Loading</button><button id="again" hidden>Start over</button><button id="eye"></button><button id="invert"></button><button id="sound"></button><button id="calm"></button><button id="lobby">Leave</button></div><div id="keys"></div>`
  const $ = id => root.querySelector('#' + id), items = () => [...root.querySelectorAll('button')].filter(b => !b.hidden && !b.disabled), shown = () => !['play', 'log'].includes(document.body.dataset.view)
  const paint = () => { const c = cfg(), put = (id, name, value) => { $(id).innerHTML = `${name}<small>${value}</small>` }; put('eye', 'Camera', own.view ? 'Third person' : 'First person'); put('invert', 'Look up and down', c.invert ? 'Inverted' : 'Normal'); put('sound', 'Sound', c.audio ? 'On' : 'Off'); put('calm', 'Comfort mode', c.steady ? 'On' : 'Off') }
  const flip = key => () => { cfg()[key] = !cfg()[key]; book.save(); paint(); onChange(key) }
  $('start').onclick = onStart; $('again').onclick = onRestart; $('lobby').onclick = onLobby; $('invert').onclick = flip('invert'); $('sound').onclick = flip('audio'); $('calm').onclick = flip('steady'); $('eye').onclick = () => { api.setView(1 - own.view); onChange('view') }; arrowKeys(() => shown() ? items() : [])
  const api = {
    get view() { return own.view }, setView(v) { own.view = v; try { localStorage.setItem('bloom.breakwater.view', v) } catch { } paint() },
    // name: loading, intro, pause or end.
    show(name, { title = 'Breakwater', line = '', go = '', ready = true, pad = false, id = '' } = {}) {
      document.body.dataset.view = name; root.querySelector('h1').textContent = title; $('line').textContent = line; $('start').textContent = go; $('start').disabled = !ready; $('again').hidden = name !== 'pause'; paint()
      const w = labels(pad, id); $('keys').innerHTML = [['Move', w.move], ['Look', w.look], ['Fire', w.fire], ['Aim', w.aim], ['Boathook', w.gaff], ['Use, buy, mend', w.use], ['Sprint', w.sprint], ['Slide', w.slide], ['Jump', w.jump], ['Reload', w.reload], ['Change weapon', w.swap], ['Camera', w.view], ['Map', w.log], ['Pause', w.pause]].map(([a, b]) => `<span><b>${b}</b> ${a}</span>`).join(''); if (ready) $('start').focus({ preventScroll: true })
    },
    // The pad's new presses while a menu is up.
    press(edge) { if (!edge || !shown()) return; const list = items(), at = list.includes(document.activeElement) ? document.activeElement : null; for (const [i, way] of Object.entries(directions)) if (edge & 1 << i) (at ? neighbour(list, at, way) : list[0])?.focus({ preventScroll: true }); if (edge & 1) (at ?? list[0])?.click(); else if (edge & 1 << 9) $('start').click() }
  }
  return api
}
