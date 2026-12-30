// The one card that says what the use button would do: button, verb, name and
// price, hung just under the thing it is about. The ring round the button fills
// as it is held. When the answer is no it says so, and how much more is needed.
import * as T from 'three'
import { placeOf } from '../data/uses.js'
const nut = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linejoin="round"><path d="M5.5 2.5h9L19 10l-4.500 7.500h-9L1 10z"/><circle cx="10" cy="10" r="2.6"/></svg>'
const verbs = { 20: 'Buy', 22: 'Ink', 23: 'Buy', 24: 'Buy', 26: 'Start', 40: 'Take' }, doing = /^(Open|Build|Refit|Board|Throw|Drop|Winch up|Swing|Break|Lift|Set|Tap|Light|Ring|Fire|Get|Take) (.*)$/
// [verb, name, price or 0, the small line, allowed]
export function sayOf(state, offer, more = '') {
  const m = state.me, [what, why, cost] = offer, cut = doing.exec(what), short = m.use_why === 1
  return { verb: cut ? cut[1] : verbs[m.use_kind] ?? '', name: cut ? cut[2] : what, cost, note: short ? `${cost - m.salvage} more needed` : why ? why[0].toUpperCase() + why.slice(1) : more || '', ok: !why }
}
export function createPrompt(root, gain) {
  const v = new T.Vector3(), at = { x: 0, y: 0, on: false }; let was = '', last = null, paid = 0, cls = ''
  return {
    step({ dt, state, offer, more, events, camera, words }) {
      const m = state.me, done = events.find(e => [86, 87, 88, 89, 90, 91, 92].includes(e.tag) && !(e.tag === 86 && (e.kind > 59 || e.kind === 3)) && !(e.tag === 88 && !e.value) && !(e.tag === 90 && e.kind))
      if (done && last) { paid = .75; if (last.cost) { const d = document.createElement('div'); d.className = 'spent'; d.textContent = '-' + last.cost; gain?.append(d); setTimeout(() => d.remove(), 1000) } }
      if (events.some(e => e.tag === 85)) { root.classList.remove('shake'); void root.offsetWidth; root.classList.add('shake') }
      paid = Math.max(0, paid - dt); const say = offer ? sayOf(state, offer, more) : null; if (say && !(paid > 0)) last = say
      const show = paid > 0 ? last : say, place = say ? placeOf(state) : null
      if (show) { const text = `<span class="key"><kbd>${paid > 0 ? '✓' : words.use}</kbd></span><span class="what">${show.verb && paid <= 0 ? `<i>${show.verb}</i>` : ''}${show.name}</span><span class="cost">${show.cost ? nut + show.cost : ''}</span><small>${paid > 0 ? '' : show.note}</small>`; if (text !== was) root.innerHTML = was = text; root.style.setProperty('--held', paid > 0 ? 1 : m.use_k.toFixed(3)) }
      // Kept off the middle of the picture, where the next thing to shoot is, and off the edges.
      let x = innerWidth / 2, y = innerHeight * .63; if (place) { v.set(place.x, place.y, place.z).project(camera); if (v.z < 1) { x = (v.x + 1) / 2 * innerWidth; y = (1 - v.y) / 2 * innerHeight } }
      if (show && (say || !at.on)) { x = Math.min(innerWidth * .74, Math.max(innerWidth * .26, x)); y = Math.min(innerHeight * .76, Math.max(innerHeight * .63, y)); const k = at.on ? 1 - Math.exp(-dt * 14) : 1; at.x += (x - at.x) * k; at.y += (y - at.y) * k; root.style.transform = `translate(${at.x.toFixed(1)}px,${at.y.toFixed(1)}px) translate(-50%,-50%)` } at.on = !!show
      // Somebody close in front: the card thins so that he is seen through it.
      const busy = show && state.foes.some(f => f.on && f.state > 0 && f.state !== 8 && Math.hypot(f.x - m.x, f.z - m.z) < 4 && (f.x - m.x) * -Math.sin(m.yaw) + (f.z - m.z) * -Math.cos(m.yaw) > 0), next = `${show ? 'on' : ''}${show && !show.ok && paid <= 0 ? ' no' : ''}${paid > 0 ? ' paid' : ''}${busy ? ' busy' : ''}${root.classList.contains('shake') ? ' shake' : ''}`
      if (next !== cls) root.className = cls = next; root.hidden = false
    }
  }
}
