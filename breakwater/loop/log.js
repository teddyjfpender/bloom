// The keeper's log: time stops while it is open. Four pages on L1 and R1: the
// map, with what is worth walking to; her pages and the Long Call; the deeds;
// and what is on you.
import { blocks, edges, floors, map } from '../data/map.js'
import { DONE, LACKS, OFF, OPEN, READY, firstWant, uses } from '../data/uses.js'
import { guns } from '../data/guns.js'
import { inks } from '../data/ink.js'
import { machines, oaths, refits } from '../data/shop.js'
import { deeds, pages, steps } from '../data/lines.js'
import { inkMarks } from './signs.js'
// The lamps of the signs, drawn small: the same six shapes, in the same colours.
const looks = ['', ['#ffc266', '<circle r=".72" style="fill:#ffc266"/>'], ['#d08a3c', '<circle r=".60"/>'], ['#8ab4ff', '<path d="M.25-.85L-.35 0 .35.05-.2.85"/>'], ['#d8d0b8', '<path d="M0-.8L.8 0 0 .8-.8 0Z"/>'], ['#62dcae', '<path d="M-.75 0H.75" stroke-width=".46"/>'], ['#7b8582', '<path d="M-.55.55L.55-.55"/>']]
const shape = (n, size = 1, x = 0, z = 0) => `<g class="look" transform="translate(${x} ${z}) scale(${size})" stroke="${looks[n][0]}" stroke-width=".28">${looks[n][1]}</g>`
const tabs = ['Map', 'Her log', 'On you', 'Deeds']
export function createLog(root, { keep, sound, known } = {}) {
  let at = 0, state, words = {}, open = false
  const sheets = [chart, story, body, done]
  function draw() { root.innerHTML = `<nav>${tabs.map((t, i) => `<button class="${i === at ? 'on' : ''}" data-i="${i}">${t}</button>`).join('')}<span><kbd>${words.belt ?? 'Q'}</kbd><kbd>${words.use ?? 'F'}</kbd></span></nav><section class="${['map', 'story', 'body', 'deeds'][at]}">${sheets[at]()}</section><footer><kbd>${words.log ?? 'Tab'}</kbd> Close</footer>`; root.hidden = false; open = true }
  root.addEventListener?.('click', e => { const t = e.target.closest?.('nav button'); if (t) api.turn(+t.dataset.i - at) })
  function chart() {
    const w = state.world, o = w.open, me = state.me, live = w.clock > 0, box = (b, fill, more = '') => `<rect x="${b[0]}" y="${b[1]}" width="${b[2] - b[0]}" height="${b[3] - b[1]}" fill="${fill}" ${more}/>`, shut = f => f.door && !(o & 1 << f.door - 1)
    // The place names stand clear of the things sold there.
    const names = map.floors.filter(f => f.box).map(f => `<text x="${(f.box[0] + f.box[2]) / 2}" y="${(f.box[1] + f.box[3]) / 2 + (f.id === 'yard' ? 5.2 : f.id === 'mole' ? 1.6 : .5)}" class="n">${f.name}</text>`).join('')
    // One mark to a way, and no more words than tell where to go: the price of what can be had now or soon.
    const seen = new Set(), stands = uses.map(u => { const n = u.now(state, known?.()); if (n.look === OFF || u.sort === 'bulkhead' || u.sort === 'window' && n.look === DONE || u.sort === 'story' && (n.look === LACKS || n.look === DONE) || u.sort === 'boat' && n.look === LACKS || u.sort === 'door' && (n.look === OPEN || seen.has(u.id))) return null; if (u.sort === 'door') seen.add(u.id); return { u, n } }).filter(Boolean), want = live ? firstWant(state) : null
    const marks = stands.map(({ u, n }) => { const twin = u.sort === 'door' && uses.find(o => o.sort === 'door' && o.id === u.id && o !== u), x = twin ? (u.x + twin.x) / 2 : u.at[0], z = twin ? (u.z + twin.z) / 2 : u.at[1], low = x > 0 && z < 0 || u.sort === 'haul' || u.id === 4 && u.sort === 'ink' || u.sort === 'power' || u.sort === 'bench' && u.id !== 5, small = u.sort === 'window', say = small ? '' : u.sort === 'door' ? n.price ?? '' : `${u.name}${n.price && n.look !== DONE ? ` ${n.price}` : ''}`, main = u === want || twin && twin === want
      return `${main ? `<circle cx="${x}" cy="${z}" r="1.5" fill="none" stroke="#ffc266" stroke-width=".22" stroke-dasharray=".7 .5"/>` : ''}${shape(n.look, small ? .5 : .82, x, z)}<text x="${x}" y="${z + (low ? 1.95 : -1.05)}" class="s${n.look === READY ? ' can' : n.look === DONE || n.look === OPEN ? ' past' : ''}">${say}</text>` }).join('')
    return `<svg viewBox="-39.5 -25 79 60" role="img" aria-label="Map">${floors.filter(f => !f.reach).map(f => { const wet = Math.max(0, w.water - Math.min(f.h0, f.h1 ?? f.h0)); return box(f.box, shut(f) ? '#33261d' : wet > .85 ? '#0f3038' : wet > .05 ? '#22505a' : '#3a4a4c', 'stroke="#0d1719" stroke-width=".25"') }).join('')}${blocks.map(b => b.round ? `<circle cx="${(b.box[0] + b.box[2]) / 2}" cy="${(b.box[1] + b.box[3]) / 2}" r="${(b.box[2] - b.box[0]) / 2}" fill="#647779"/>` : box(b.box, '#647779')).join('')}${edges.filter(e => e.door && !(o & 1 << e.door - 1)).map(e => `<line x1="${e.box[0]}" y1="${e.box[1]}" x2="${e.box[2]}" y2="${e.box[3]}" stroke="#ffbf5e" stroke-width=".5"/>`).join('')}${names}${marks}${live ? `<g transform="translate(${me.x} ${me.z}) rotate(${-me.yaw * 180 / Math.PI})"><circle r="1.7" fill="#fff3"/><path d="M0 -1.4L.95 1 0 .5-.95 1Z" fill="#fff"/></g>` : ''}</svg><ul class="legend">${[['Ready now', 1], ['Costs more than you have', 2], ['Needs the current', 3], ['Something else first', 4], ['Working', 5], ['Done', 6]].map(([t, n]) => `<li><svg viewBox="-1.1 -1.1 2.2 2.2">${shape(n)}</svg>${t}</li>`).join('')}</ul>`
  }
  function story() {
    const w = state.world, known = keep.pages, found = w.quest_bits & 63, all = known | found, q = Math.min(7, w.quest), now = steps[q]
    const list = steps.map((s, i) => `<li class="${i < q ? 'done' : i === q ? 'now' : ''}"><b>${i < Math.max(q + 1, keep.step + 1) || keep.ended ? s.title : '. . .'}</b>${i === q ? `<p>${s.hint}</p>${keep.plain || keep.ended ? `<p class="plain">${s.plain}</p>` : ''}` : ''}</li>`).join('')
    return `<div class="call"><h2>The Long Call</h2><ol>${list}</ol></div><div class="leaves">${pages.map((p, i) => all >> i & 1 ? `<article><h3>${p.title}</h3><p>${p.text}</p></article>` : `<article class="gone"><h3>Page ${i + 1}</h3><p>${p.where}</p></article>`).join('')}</div>`
  }
  function body() {
    const m = state.me, w = state.world, arms = [0, 1].map(k => state.arms[k]).filter(a => a.id), sworn = oaths.filter((_, i) => w.spare[3] >> i & 1)
    return `<div><h2>In hand</h2>${arms.map(a => `<article><h3>${guns[a.id].name}${a.refit ? `, ${refits[a.id]}` : ''}</h3><p>${machines[a.id]?.line ?? `${guns[a.id].mag} rounds, ${a.reserve} spare`}</p></article>`).join('')}${Object.entries(machines).filter(([id]) => m.parts & 1 << id - 5).map(([id, k]) => `<article class="part"><h3>${k.part}</h3><p>For ${k.name}. Bench in the ${k.room}</p></article>`).join('')}</div><div><h2>On your skin</h2>${[...m.ink].filter(Boolean).map(i => `<article class="tat">${inkMarks[i - 1]}<h3>${inks[i - 1].name}</h3><p>${inks[i - 1].line}</p></article>`).join('') || '<p>Nothing yet. Seven to choose from, four places to put them.</p>'}</div>${sworn.length ? `<div><h2>Sworn</h2>${sworn.map(k => `<article><h3>${k.name}</h3><p>${k.line}</p></article>`).join('')}</div>` : ''}`
  }
  function done() { return deeds.map((d, i) => `<article class="${keep.deeds >>> i & 1 ? 'done' : ''}"><h3>${d.name}</h3><p>${d.how}</p></article>`).join('') }
  const api = {
    get isOpen() { return open }, get tab() { return at }, open(s, w = {}) { state = s; words = w; draw(); sound?.play?.('paper', { to: 'menu', loud: .7 }) }, close() { root.hidden = true; open = false },
    turn(by) { at = (at + by + tabs.length) % tabs.length; draw(); sound?.play?.('paper', { to: 'menu', loud: .5 }) },
    scroll(by) { const s = root.querySelector('section'); if (s) s.scrollTop += by },
    // The pad's presses: L1 and R1 or left and right turn the page, up and down move it. True if it should shut.
    press(edge) { if (edge & (1 << 4 | 1 << 14)) api.turn(-1); if (edge & (1 << 5 | 1 << 15)) api.turn(1); if (edge & 1 << 12) api.scroll(-160); if (edge & 1 << 13) api.scroll(160); return !!(edge & (1 << 17 | 1 << 9 | 1 << 8 | 3)) }
  }
  return api
}
