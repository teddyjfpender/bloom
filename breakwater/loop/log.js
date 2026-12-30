// The keeper's log: time stops while it is open. Four pages on L1 and R1: the
// map, with what is worth walking to; her pages and the Long Call; the deeds;
// and what is on you.
import { blocks, floors, map, spots } from '../data/map.js'
import { guns } from '../data/guns.js'
import { ways, READY, DONE, signLine } from '../data/uses.js'
import { inks } from '../data/ink.js'
import { machines, oaths, refits } from '../data/shop.js'
import { deeds, pages, steps } from '../data/lines.js'
import { inkMarks } from './signs.js'
const tabs = ['Map', 'Her log', 'On you', 'Deeds']
export function createLog(root, { keep, sound } = {}) {
  let at = 0, state, words = {}, open = false
  const sheets = [chart, story, body, done]
  function draw() { root.innerHTML = `<nav>${tabs.map((t, i) => `<button class="${i === at ? 'on' : ''}" data-i="${i}">${t}</button>`).join('')}<span><kbd>${words.belt ?? 'Q'}</kbd><kbd>${words.use ?? 'F'}</kbd></span></nav><section class="${['map', 'story', 'body', 'deeds'][at]}">${sheets[at]()}</section><footer><kbd>${words.log ?? 'Tab'}</kbd> Close</footer>`; root.hidden = false; open = true }
  root.addEventListener?.('click', e => { const t = e.target.closest?.('nav button'); if (t) api.turn(+t.dataset.i - at) })
  function chart() {
    const w = state.world, o = w.open & ~w.shut, me = state.me, live = w.clock > 0, box = (b, fill, more = '') => `<rect x="${b[0]}" y="${b[1]}" width="${b[2] - b[0]}" height="${b[3] - b[1]}" fill="${fill}" ${more}/>`, shut = f => f.door && !(o & 1 << f.door - 1), dot = (x, z, c, t, dy = -1) => `<circle cx="${x}" cy="${z}" r=".55" fill="${c}"/><text x="${x}" y="${z + dy}" class="s">${t}</text>`, has = id => state.arms[0].id === id || state.arms[1].id === id, inked = new Set(me.ink)
    // The place names stand clear of the things sold there.
    const names = map.floors.filter(f => f.box).map(f => `<text x="${(f.box[0] + f.box[2]) / 2}" y="${(f.box[1] + f.box[3]) / 2 + (f.id === 'yard' ? 5.2 : f.id === 'mole' ? 1.6 : .5)}" class="n">${f.name}</text>`).join('')
    const marks = spots.map(s => { const [x, z] = s.at; return s.kind === 20 ? dot(x, z, '#ffbf5e', guns[s.id].name) : s.kind === 21 ? dot(x, z, me.parts & 1 << s.id - 5 ? '#ff7a5c' : has(s.id) ? '#efe9da' : '#8fa6a3', guns[s.id].name, s.id === 5 ? -1 : 1.6) : s.kind === 22 && !inked.has(s.id) ? dot(x, z, '#7fd4c4', inks[s.id - 1].name, x > 0 && z < 0 || s.id === 4 ? 1.6 : -1) : s.kind === 12 ? dot(x, z, w.tank >= 1 ? '#ff7a5c' : '#8fa6a3', 'Refit') : s.kind === 10 && !w.power ? dot(x, z, '#ff7a5c', 'Turbines', 1.7) : s.kind === 14 && w.boat ? dot(x, z, '#ff7a5c', 'Boat') : s.kind === 25 ? dot(x, z, '#8fa6a3', 'Net', 1.6) : '' }).join('')
    const routes = ways.map(u => {
      const status = u.now(state)
      if (status.look === DONE) return ''
      const [x, z] = u.at, ready = status.look === READY, width = u.wide / 2
      const line = `<line x1="${x - u.nz * width - u.nx * .9}" y1="${z + u.nx * width - u.nz * .9}" x2="${x + u.nz * width - u.nx * .9}" y2="${z - u.nx * width - u.nz * .9}" stroke="${ready ? '#ffbf5e' : '#a9b5b3'}" stroke-width=".48" ${ready ? '' : 'stroke-dasharray=".42 .24"'}><title>${u.name} · ${signLine(status)}</title></line>`
      if (u.nx + u.nz < 0) return line
      const [a, b, c, d] = floors.find(f => f.door === u.id).box
      return line + `<text x="${(a + c) / 2}" y="${(b + d) / 2 + .43}" class="fare${ready ? '' : ' locked'}">${status.time ? status.time + 's' : u.price}</text>`
    }).join('')
    return `<svg viewBox="-39.5 -25 79 60" role="img" aria-label="Map">${floors.filter(f => !f.reach).map(f => { const wet = Math.max(0, w.water - Math.min(f.h0, f.h1 ?? f.h0)); return box(f.box, shut(f) ? '#33261d' : wet > .85 ? '#0f3038' : wet > .05 ? '#22505a' : '#3a4a4c', 'stroke="#0d1719" stroke-width=".25"') }).join('')}${blocks.map(b => b.round ? `<circle cx="${(b.box[0] + b.box[2]) / 2}" cy="${(b.box[1] + b.box[3]) / 2}" r="${(b.box[2] - b.box[0]) / 2}" fill="#647779"/>` : box(b.box, '#647779')).join('')}${routes}${names}${marks}${live ? `<g transform="translate(${me.x} ${me.z}) rotate(${-me.yaw * 180 / Math.PI})"><circle r="1.7" fill="#fff3"/><path d="M0 -1.4L.95 1 0 .5-.95 1Z" fill="#fff"/></g>` : ''}</svg><ul class="legend"><li class="gun">Guns</li><li class="ink">Tattoos</li><li class="iron">Machines</li><li class="now">Ready now</li><li class="door">Can open</li><li class="closed">Locked</li></ul>`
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
    press(edge) { if (edge & (1 << 4 | 1 << 14)) api.turn(-1); if (edge & (1 << 5 | 1 << 15)) api.turn(1); if (edge & 1 << 12) api.scroll(-160); if (edge & 1 << 13) { if (at === 0) return true; api.scroll(160) } return !!(edge & (1 << 17 | 1 << 9 | 1 << 8 | 3)) }
  }
  return api
}
