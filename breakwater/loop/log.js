// The keeper's log. Time stops while it is open.
import { blocks, floors, map, spots } from '../data/map.js'
import { acceptsMod, capacity, EXTENDED, RAPID, guns, modern, modernNight, replacement, modRows, modPrices, reserveCapacity } from '../data/guns.js'
import { uses, ways, READY, DONE, signLine } from '../data/uses.js'
import { inks } from '../data/ink.js'
import { machines, modEffect, mods, oaths, refits, refitEffects } from '../data/shop.js'
import { crewOf, duration } from '../data/runs.js'
import { deeds, pages, steps, lines, names, fourthTap } from '../data/lines.js'
import { journal, orderOf, supplyOrder } from './orders.js'
import { runIcon } from './run-art.js'
import { inkMarks } from './signs.js'
const stations = uses.filter(u => u.kind === 28)
const tabs = ['Map', 'Her log', 'On you', 'Deeds', 'Radio']
export function createLog(root, { keep, sound, chartAmmo, radio=()=>[] } = {}) {
  let at = 0, state, words = {}, open = false
  const sheets = [chart, story, body, done, wireless]
  function draw() { root.innerHTML = `<nav>${tabs.map((t, i) => `<button class="${i === at ? 'on' : ''}" data-i="${i}">${i===1 && state.mission.mode ? 'Orders' : t}</button>`).join('')}<span><kbd>${words.belt ?? 'Q'}</kbd><kbd>${words.use ?? 'F'}</kbd></span></nav><section class="${['map', 'story', 'body', 'deeds', 'radio'][at]}">${sheets[at]()}</section><footer><kbd>${words.log ?? 'Tab'}</kbd> Close</footer>`; root.hidden = false; open = true }
  function pin() {
    if (at || !chartAmmo || !supplyOrder(state)) return
    chartAmmo(1)
    draw()
    sound?.play?.('pick', { to:'menu', loud:.42 })
  }
  root.addEventListener?.('click', e => {
    if (e.target.closest?.('#ammo-pin')) return pin()
    const t=e.target.closest?.('nav button')
    if (t) api.turn(+t.dataset.i - at)
  })
  function chart() {
    const w = state.world, o = w.open & ~w.shut, me = state.me, live = w.clock > 0, box = (b, fill, more = '') => `<rect x="${b[0]}" y="${b[1]}" width="${b[2] - b[0]}" height="${b[3] - b[1]}" fill="${fill}" ${more}/>`, shut = f => f.door && !(o & 1 << f.door - 1), dot = (x, z, c, t, dy = -1) => `<circle cx="${x}" cy="${z}" r=".55" fill="${c}"/><text x="${x}" y="${z + dy}" class="s">${t}</text>`, has = id => state.arms[0].id === id || state.arms[1].id === id, inked = new Set(me.ink)
    // The place names stand clear of the things sold there.
    const names = map.floors.filter(f => f.box).map(f => `<text x="${(f.box[0] + f.box[2]) / 2}" y="${(f.box[1] + f.box[3]) / 2 + (f.id === 'yard' ? 5.2 : f.id === 'mole' ? 1.6 : .5)}" class="n">${f.name}</text>`).join('')
    const modern = modernNight(w)
    const entries = map.spawns.map(({ kind, at: [x,z] }) =>
      `<path transform="translate(${x} ${z})" fill="#ff8676" stroke="#151a1b" stroke-width=".17" d="M0 -.85 .8 .62H-.8Z"><title>${kind === 'water' ? 'Tidal entrance' : kind === 'shutter' ? 'Boarded window' : 'Sea wall'}</title></path>`).join('')
    const marks = spots.map(s => { const [x, z] = s.at; return s.kind === 20 ? dot(x, z, '#ffbf5e', guns[modern && replacement[s.id] || s.id].name, s.id === 20 || s.id === 15 ? 1.65 : -1) : s.kind === 21 ? dot(x, z, me.parts & 1 << s.id - 5 ? '#ff7a5c' : has(s.id) ? '#efe9da' : '#8fa6a3', guns[s.id].name, s.id === 5 ? -1 : 1.6) : s.kind === 22 && !inked.has(s.id) ? dot(x, z, '#7fd4c4', inks[s.id - 1].name, x > 0 && z < 0 || s.id === 4 || s.id === 1 ? 1.6 : -1) : s.kind === 12 ? dot(x, z, w.tank >= 1 ? '#ff7a5c' : '#8fa6a3', 'Refit') : s.kind === 10 && !w.power ? dot(x, z, '#ff7a5c', 'Turbines', 1.7) : s.kind === 14 && w.boat ? dot(x, z, '#ff7a5c', 'Boat') : s.kind === 25 ? dot(x, z, '#8fa6a3', 'Net', 1.6) : '' }).join('')
    const fittings = stations.map(u => {
      const [x, z] = u.at, status = u.now(state)
      const label = mods[status.mod].name + (status.look === DONE ? ' ✓' : ' ' + modPrices[status.mod])
      return `<g class="upgrade"><title>${u.category} · ${label} · ${signLine(status)}</title><path d="M${x} ${z - .67}l.67 .67-.67 .67-.67-.67Z"/><line x1="${x - 3.62}" x2="${x - .65}" y1="${z}" y2="${z}" stroke="#a8d1ff" stroke-width=".1"/><text class="s" x="${x - 4}" y="${z + .39}">${label}</text></g>`
    }).join('')
    const routes = ways.map(u => {
      const status = u.now(state)
      if (status.look === DONE) return ''
      const [x, z] = u.at, ready = status.look === READY, width = u.wide / 2
      const line = `<line x1="${x - u.nz * width - u.nx * .9}" y1="${z + u.nx * width - u.nz * .9}" x2="${x + u.nz * width - u.nx * .9}" y2="${z - u.nx * width - u.nz * .9}" stroke="${ready ? '#ffbf5e' : '#a9b5b3'}" stroke-width=".48" ${ready ? '' : 'stroke-dasharray=".42 .24"'}><title>${u.name} · ${signLine(status)}</title></line>`
      if (u.nx + u.nz < 0) return line
      const [a, b, c, d] = floors.find(f => f.door === u.id).box
      return line + `<text x="${(a + c) / 2}" y="${(b + d) / 2 + .43}" class="fare${ready ? '' : ' locked'}">${status.time ? status.time + 's' : u.price}</text>`
    }).join('')
    if (live && !state.mission.mode) chartAmmo?.(0)
    const ammo=live && chartAmmo ? supplyOrder(state) : null, s=state.supply
    const mark=ammo && s.source ? `<circle class="supply" cx="${s.x}" cy="${s.z}" r="1.1"><title>${ammo.detail}</title></circle>` : ''
    const prompt=ammo ? `<li class="resupply"><button id="ammo-pin" aria-pressed="${!!s.tracking}">
      <span>${runIcon('mag')}${ammo.name}</span>
      <b>${ammo.action}${s.distance>0 ? ' · '+Math.ceil(s.distance)+' m' : ''}</b>
      ${ammo.detail}
      <strong><kbd>${words.reload ?? 'R'}</kbd>${s.tracking ? 'Stop tracking' : 'Track ammo'}</strong>
    </button></li>` : ''
    const mission=state.mission.mode ? orderOf(state) : null, post=mission?.post
    const flag=post && (mission.track || mission.progress!==undefined) ? `<g transform="translate(${post.x} ${post.z})" fill="#9bffdf" stroke="#08171c" stroke-width=".26"><title>${mission.action}</title><circle r="${post.radius}" fill="#86ffce29" stroke="#9bffdf" stroke-width=".24"/><path d="M0 1.5-1.45-1v-1.3L0-3l1.45.7V-1Z"/></g>` : ''
    return `<svg viewBox="-39.5 -25 79 60" role="img" aria-label="Map">${floors.filter(f => !f.reach).map(f => { const wet = Math.max(0, w.water - Math.min(f.h0, f.h1 ?? f.h0)); return box(f.box, shut(f) ? '#33261d' : wet > .85 ? '#0f3038' : wet > .05 ? '#22505a' : '#3a4a4c', 'stroke="#0d1719" stroke-width=".25"') }).join('')}${blocks.map(b => b.round ? `<circle cx="${(b.box[0] + b.box[2]) / 2}" cy="${(b.box[1] + b.box[3]) / 2}" r="${(b.box[2] - b.box[0]) / 2}" fill="#647779"/>` : box(b.box, '#647779')).join('')}${routes}${entries}${names}${marks}${fittings}${mark}${flag}${live ? `<g transform="translate(${me.x} ${me.z}) rotate(${-me.yaw * 180 / Math.PI})"><circle r="1.7" fill="#fff3"/><path d="M0 -1.4L.95 1 0 .5-.95 1Z" fill="#fff"/></g>` : ''}</svg><ul class="legend">${prompt}${mission ? `<li class="order">${mission.action} · ${mission.detail}</li>` : ''}<li class="entry">Enemy entrances</li><li class="gun">Guns</li><li class="upgrade">Upgrades</li><li class="ink">Tattoos</li><li class="iron">Machines</li><li class="now">Ready now</li><li class="door">Can open</li><li class="closed">Locked</li></ul>`
  }
  function story() {
    if (state.mission.mode) return journal(state)
    const w = state.world, known = keep.pages, found = w.quest_bits & 63, all = known | found, q = Math.min(7, w.quest), now = steps[q]
    const list = steps.map((s, i) => `<li class="${i < q ? 'done' : i === q ? 'now' : ''}"><b>${i < Math.max(q + 1, keep.step + 1) || keep.ended ? s.title : '. . .'}</b>${i === q ? `<p>${s.hint}</p>${keep.plain || keep.ended ? `<p class="plain">${s.plain}</p>` : ''}` : ''}</li>`).join('')
    return `<div class="call"><h2>The Long Call</h2><ol>${list}</ol></div><div class="leaves">${pages.map((p, i) => all >> i & 1 ? `<article><h3>${p.title}</h3><p>${p.text}</p></article>` : `<article class="gone"><h3>Page ${i + 1}</h3><p>${p.where}</p></article>`).join('')}</div>`
  }
  function body() {
    const m = state.me, w = state.world, arms = [m.slot, 1 - m.slot].map(k => state.arms[k]).filter(a => a.id), sworn = oaths.filter((_, i) => w.spare[3] >> i & 1)
    function fittings(a) {
      return stations.map(station => {
        const shown = station.now(state).mod
        const rows = modRows[station.id - 1].map(bit => {
          const fits = acceptsMod(a.id, bit), fitted = !!(a.mods & bit)
          const effect = !fits ? 'Incompatible' : fitted && bit === EXTENDED ? '+' + guns[a.id].extra + ' rounds' : modEffect(a, bit)
          const price = !fitted && fits ? `<b>${modPrices[bit]}</b>` : ''
          const cls = !fits ? 'off' : fitted ? 'fitted' : ''
          return `<div class="upgrade ${cls}${shown === bit ? ' selected' : ''}">${price}${fitted ? '✓ ' : ''}${mods[bit].name}<small>${effect}</small></div>`
        }).join('')
        return `<div><h2>${station.category}</h2>${rows}</div>`
      }).join('')
    }
    const inventory = arms.map((a, i) => {
      const mode = a.id === 20 ? a.refit || a.mods & RAPID ? 'Hold fire to chain bursts' : 'Three-round burst' : guns[a.id]?.role ?? ''
      const ammo = machines[a.id]?.line ?? `${a.mag} / ${capacity(a)} loaded · ${a.reserve} / ${reserveCapacity(a)} spare`
      const special = a.refit && refitEffects[a.id] ? `<p>${refitEffects[a.id]}</p>` : ''
      const equipped = i && a.mods ? '<p class="fitted">✓ ' + modRows.flat().filter(bit => a.mods & bit).map(bit => mods[bit].name).join(' · ') + '</p>' : ''
      return `<article><h3>${a.refit && refits[a.id] ? refits[a.id] + ' · ' : ''}${guns[a.id].name}</h3><p>${ammo}${mode ? ' · ' + mode : ''}</p>${special}${equipped}</article>`
    })
    return `<div><h2>In hand</h2>${inventory[0] ?? ''}
      <article class="yard"><h3>Gunsmith · Signal Yard, east wall</h3><p><kbd>${words.change ?? 'G'}</kbd>Cycle <span>Hold <kbd>${words.use ?? 'F'}</kbd>Fit to this gun</span></p></article>
      <div class="catalogue">${arms.length ? fittings(arms[0]) : ''}</div></div>
      <div>${inventory[1] ? '<h2>On your back</h2>' + inventory[1] : ''}
${Object.entries(machines).filter(([id]) => m.parts & 1 << id - 5).map(([id, k]) => `<article class="part"><h3>${k.part}</h3><p>For ${k.name}. Bench in the ${k.room}</p></article>`).join('')}<h2>On your skin</h2>${[...m.ink].filter(Boolean).map(i => `<article class="tat">${inkMarks[i - 1]}<h3>${inks[i - 1].name}</h3><p>${inks[i - 1].line}</p></article>`).join('') || '<p>Nothing yet. Seven to choose from, four places to put them.</p>'}</div>${sworn.length ? `<div><h2>Sworn</h2>${sworn.map(k => `<article><h3>${k.name}</h3><p>${k.line}</p></article>`).join('')}</div>` : ''}`
  }
  function wireless() {
    const recent=radio().slice().reverse(), saved=keep.said ?? {}
    const heard=fourthTap.filter(({i}) => saved[i]>0)
    const tags=modern.filter((_,n) => keep.tags & 1<<n)
    const heading=(icon,title,n) =>
      `<h2>${runIcon(icon)}${title}<small>${n}</small></h2>`
    const message=(i,time) => {
      const {who,say}=lines[i]
      return `<article><h3 data-speaker="${who}">${names[who]}<small>${time}</small></h3><p>${say}</p></article>`
    }
    const messages=recent.map(({i,elapsed,round})=>{
      const stamp=round ? (state.mission.mode ? 'Wave ' : 'Round ')+round : 'Before the bell'
      return message(i,stamp+' · '+duration(elapsed))
    }).join('')
    const roster=tags.map(id=>{
      const {name,trade,line}=crewOf(id)
      return `<article><h3>${name}<small>${guns[id].name}</small></h3><p>${trade} · ${line}</p></article>`
    }).join('')
    const thread=heard.map(({i,round})=>message(i,'Round '+round)).join('')
    const missing=fourthTap.find(({i})=>!saved[i])
    const hint=missing ? `<p class="hint">The Long Call · ${lines[missing.i].on.startsWith('cleared:') ? 'Clear' : 'Reach'} round ${missing.round} to hear the next call.</p>` : ''
    const tonight=`<div class="calls">${heading('radio','This watch',recent.length ? 'Latest first' : 'Standing by')}
      ${messages || '<p>When the crew speak, their last 24 calls appear here. You can read them even with subtitles off.</p>'}</div>`
    const story=`<div>${heading('radio','The fourth tap',heard.length+' / '+fourthTap.length)}${thread}${hint}</div>`
    const roll=`<div>${heading('tags','Six Names',tags.length+' / '+modern.length)}
      ${roster || '<p>Fill a weapon tally in Six Names. Its owner’s tag stays here between watches.</p>'}</div>`
    return tonight+'<div class="saved">'+(state.mission.mode || !heard.length ? roll+story : story+roll)+'</div>'
  }
  function done() { return deeds.map((d, i) => `<article class="${keep.deeds >>> i & 1 ? 'done' : ''}"><h3>${d.name}</h3><p>${d.how}</p></article>`).join('') }
  const api = {
    get isOpen() { return open }, get tab() { return at }, open(s, w = {}) { state = s; words = w; draw(); sound?.play?.('paper', { to: 'menu', loud: .7 }) }, close() { root.hidden = true; open = false },
    turn(by) { at = (at + by + tabs.length) % tabs.length; draw(); sound?.play?.('paper', { to: 'menu', loud: .5 }) },
    scroll(by) { const s = root.querySelector('section'); if (s) s.scrollTop += by },
    // Match the bindings printed on the open chart. Back always closes it.
    key(e,name) {
      if (!open || name==='log') return false
      const key=e.code
      if (key==='Escape' || key==='Backspace') return 'close'
      if (name==='reload' && at===0) { if (!e.repeat) pin() }
      else if (name==='belt' || key==='ArrowLeft') { if (!e.repeat) api.turn(-1) }
      else if (name==='use' || key==='ArrowRight') { if (!e.repeat) api.turn(1) }
      else if (key==='ArrowUp' || key==='ArrowDown') api.scroll(key==='ArrowUp' ? -100 : 100)
      else return false
      return true
    },
    // The pad's presses: L1 and R1 or left and right turn the page, up and down move it. True if it should shut.
    press(edge) { if (edge & 1 << 2) pin(); if (edge & (1 << 4 | 1 << 14)) api.turn(-1); if (edge & (1 << 5 | 1 << 15)) api.turn(1); if (edge & 1 << 12) api.scroll(-160); if (edge & 1 << 13) { if (at === 0) return true; api.scroll(160) } return !!(edge & (1 << 17 | 1 << 9 | 1 << 8 | 3)) }
  }
  return api
}
