import { letters, letterIndex, delivered } from '../data/letters.js'
import { letterGun } from '../data/runs.js'
import { guns, modern, capacity, EXTENDED, RAPID } from '../data/guns.js'

// Side views are rendered from the shipped castings by tools/armoury.mjs.
// No live extra camera or game meshes are needed to open this menu.
const image = id => `<img alt="" src="/breakwater/stills/gun-${id}.webp" draggable="false">`
const notes = {
  21: 'Full reserves and a fast draw',
  22: 'Tight grouping on the move',
  23: 'Precision first shot when aimed',
  24: '2.6× scope and deep penetration',
  25: 'Crouch to steady a long burst',
  26: 'Aim to narrow the spread'
}
export function locker(id = 1) {
  return `<button id="armoury"><span class="locker-label">Armoury</span>${image(id)}
    <span>${guns[id].name}</span><small>${id === 1 ? '6 modern weapons' : 'Modern racks'}</small>
    <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m7 4 6 6-6 6" fill="none" stroke="currentColor" stroke-width="2"/></svg></button>`
}
export function armoury(selected = 1, attack) {
  if (attack) selected=letterGun(selected)
  const tag = id => `id="equip-${id}" aria-pressed="${id === selected}"`
  const cards = modern.map(id => {
    const g = guns[id]
    if (attack) {
      const { goal, label }=letters[id]
      const best=attack.mail[letterIndex(id,attack.settings.wind)]
      return `<button ${tag(id)} class="weapon">
        <span class="category">${delivered(attack.mail,id) ? 'Delivered' : label+' · '+goal}</span>
        ${image(id)}
        <strong>${g.name}</strong><small>${letters[id].task}</small>
        <span class="figures"><span><b>${capacity({id,refit:1,mods:EXTENDED|RAPID})}</b> RDS</span>
        <span><b>${best.high||'–'}</b> BEST</span></span>
      </button>`
    }
    return `<button ${tag(id)} class="weapon">
      <span class="category">${g.role}</span>
      ${image(id)}
      <strong>${g.name}</strong><small>${notes[id]}</small>
      <span class="figures"><span><b>${g.mag}</b> RDS</span><span><b>${Math.round(g.rate * 60)}</b> RPM</span><span><b>${g.damage}${g.pellets > 1 ? '×' + g.pellets : ''}</b> DMG</span></span>
    </button>`
  }).join('')
  if (attack) return cards + `<p class="issue mail-note">All six refits have Extended Mags and Rapid Fire. Survive to deliver each letter. Deliver all six for a reply.</p><button id="back">Back</button>`
  return cards + `<button ${tag(1)} class="classic">${image(1)}<span>${guns[1].name}<small>Classic weapon racks</small></span></button>
    <button id="back">Back</button>
    <p class="issue">Modern primaries start with one spare magazine. Buy ammo at the matching rack. Tonight’s tide always uses the classic set.</p>`
}
