// What the player needs to know in a fight, named for the device in their hands.
// The studio and the game share it. The middle of the screen stays clear.
import { kinds } from './foes.js'
import { lessons, speakers } from './campaign.js'
import { elites, eventWords, families } from './nights.js'
import { pairLine } from './run.js'
export { lessons }
const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])
const actions = [['strike', 'Strike'], ['parry', 'Parry'], ['dash', 'Dash'], ['fire', 'Fire'], ['aim', 'Aim'], ['special', 'Furnace blast']]
export const guide = k => [['move', 'Move'], ['look', 'Look around'], ['sprint', k.pad ? 'Sprint (click)' : 'Sprint (hold)'], ['strike', 'Strike twice, then hold to cleave'], ['parry', 'Parry gold glints'], ['dash', 'Dash clear of red, through rings'], ['fire', 'Fire'], ['aim', 'Aim'], ['special', 'Furnace blast'], ['pause', 'Pause']].map(([id, what]) => `<div><kbd>${esc(k[id])}</kbd><span>${what}</span></div>`).join('')
export const clockText = t => `${Math.floor((t ?? 0) / 60)}:${String(Math.floor((t ?? 0) % 60)).padStart(2, '0')}`
const names = { pilgrim: 'Pilgrim', wick: 'Wick', warder: 'Warder', cantor: 'Cantor', bearer: 'Bearer', prior: 'The Prior', vastling: 'Vastling' }
// Each lesson stays up until the player has done it: words, then how many times
// something must happen, or a test of the moment. The last three wait for their chance.
// Keeps the place in the lessons, apart from the page so it can be tested.
export function createTutor({ taught = false, onTaught = () => {} } = {}) {
  const left = taught ? [] : [...lessons], none = { swing: 0, cleave: 0, parried: 0, charge: 0, execute: 0, returned: 0, guard: 0, cooled: 0, burst: 0 }, broke = new Map(); let total = { ...none }, turned = 0, clock = 0, last, held = 0, now = null, kept = null, told = taught; const core = () => left.filter(l => !l.late).length
  // Each lesson counts from when it was first shown, so breaking off loses nothing.
  const show = l => { held = 0; now = l ? { l, from: { ...total }, turned, at: clock } : null }
  // One that has been up for a while steps aside, and comes back once, later on.
  const seen = o => { const age = clock - o.at; return !!o.l.due || age < 12 || age > 40 && age < 52 }
  return {
    hear(e) { if (e.type in none) total[e.type]++; if (e.type === 'swing' && e.clip === 'cleave') total.cleave++ },
    // Later lessons come up as their moment does, in any order. The first gold
    // glint, red glint and glowing enemy break in on whatever is being taught.
    step(p, aim, keys, dt = 1 / 60) {
      clock += dt; turned += last === undefined ? 0 : Math.abs(Math.atan2(Math.sin(aim - last), Math.cos(aim - last))) * 57.3; last = aim
      if (!left.length) return ''
      if (!now && kept) { now = kept; kept = null; held = 0 }
      if (now ? !now.l.due : left[0].due) { const l = left.find(l => l.due?.(p) && (!now || !broke.get(l))); if (l) { if (now) { broke.set(l, true); kept = now } show(l) } }
      if (!now) { if (left[0].due) return ''; show(left[0]) }
      const n = Object.fromEntries(Object.keys(none).map(k => [k, total[k] - now.from[k]]))
      if (now.l.met(p, n, turned - now.turned)) { if ((held += dt) > .45) { left.splice(left.indexOf(now.l), 1); now = null; if (!core() && !told) { told = true; onTaught() }; return '' } }
      else if (now.l.due) { held = now.l.due(p) ? 0 : held + dt; if (held > 2.5) { now = null; return '' } }
      return seen(now) ? now.l.say(keys) : ''
    },
    get left() { return core() }
  }
}
const pads = { left: 14, right: 15, take: 0 }
export function createHud(root, { taught = false, onTaught, onChoose = () => {} } = {}) {
  root.innerHTML = `<div id="edges">${'<i></i>'.repeat(6)}</div><div id="marks">${'<i><b></b></i>'.repeat(5)}</div>
<div id="goal"><small></small><b></b><span></span><i class="fill"></i></div><div id="tally"><b></b><span></span></div>
<div id="top"><div id="boss" hidden><b></b><i class="fill"></i><i class="fill poise"></i><span></span></div><div id="lesson" role="status"></div></div>
<div id="banner" role="status"></div><div id="voice" role="status"><small></small><span></span></div><div id="hint" hidden><kbd></kbd><span></span></div><div id="aim"></div>
<div id="bars"><div id="health"><span>Armour</span><i class="fill"></i></div><div id="heat"><span>Gun heat</span><i class="fill"></i></div><div id="furnace"><span>Furnace</span><i class="fill"></i></div></div>
<div id="centre"><div id="prompt" hidden><kbd></kbd><span>Execute</span></div><div id="combo"><i></i><i></i><i></i></div><div id="arm" hidden><i></i><i></i><i></i><i></i><span></span></div></div><div id="moves"></div>
<div id="offer" role="dialog" aria-label="Choose an upgrade" hidden><h2>Choose an upgrade</h2><div class="cards">${Array.from({ length: 18 }, (_, i) => i + 1).map(n => `<button type="button"><small>${n}</small><b></b><span></span><em hidden></em></button>`).join('')}</div><p></p></div>`
  const el = q => root.querySelector(q), all = q => [...root.querySelectorAll(q)], arrows = all('#edges i'), marks = all('#marks i'), pips = all('#combo i'), notches = all('#arm i'), cards = all('#offer button'), parts = {}
  const get = q => parts[q] ??= el(q), text = (q, s) => { const o = get(q); if (o.textContent !== s) o.textContent = s }, fill = (q, k) => get(q).style.setProperty('--k', Math.max(0, Math.min(1, k || 0)).toFixed(3)), on = (q, name, yes) => get(q).classList.toggle(name, !!yes), show = (q, yes) => { get(q).hidden = !yes }
  const tutor = createTutor({ taught, onTaught }), called = {}; let timer, shown, chips = {}, offered = null, opened = 0, picked = 1, ghost = 1, then = 0, sayUntil = 0, stoked = 0, alerts = []
  function banner(title, line, tone = '', stay = 2600) { const b = document.createElement('b'), s = document.createElement('span'); b.textContent = title; s.textContent = line; get('#banner').replaceChildren(b, s); get('#banner').className = 'on ' + tone; clearTimeout(timer); timer = setTimeout(() => get('#banner').classList.remove('on'), stay) }
  // A moment's grace stops a mashed button from choosing.
  const open = () => offered && performance.now() - opened > 450
  const point = i => { const many = offered?.length ?? 3; picked = (i + many) % many; cards.forEach((c, n) => c.classList.toggle('on', n === picked)); cards[picked].focus({ preventScroll: true }) }
  const take = i => { if (open() && offered[i]) onChoose(i) }
  cards.forEach((c, i) => { c.onclick = e => { if (e.detail) take(i) }; c.onpointerenter = () => { if (offered) point(i) } })
  addEventListener('keydown', e => {
    if (!offered || e.metaKey || e.ctrlKey || root.getClientRects().length === 0 || getComputedStyle(root).visibility === 'hidden') return
    const way = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 }[e.code], n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1]
    if (way) point(picked + way); else if (offered.length > 5 && /^Arrow(Up|Down)$/.test(e.code)) point(picked + (e.code === 'ArrowUp' ? -5 : 5)); else if (n) { if (n <= offered.length) { point(n - 1); take(n - 1) } } else if (['Enter', 'NumpadEnter', 'Space'].includes(e.code)) { if (!e.repeat) take(picked) } else if (e.code !== 'ArrowUp' && e.code !== 'ArrowDown') return
    e.preventDefault(); e.stopImmediatePropagation()
  }, true)
  return {
    // The names of the upgrades taken so far, for the pause screen.
    taken: ids => ids.map(id => called[id]).filter(Boolean),
    // New presses on the pad while the cards are up.
    pad(edge) { if (!offered) return; if (edge & 1 << pads.left) point(picked - 1); if (edge & 1 << pads.right) point(picked + 1); if (offered.length > 5 && edge & 1 << 12) point(picked - 5); if (offered.length > 5 && edge & 1 << 13) point(picked + 5); if (edge & 1 << pads.take) take(picked) },
    hear(events, p) { for (const e of events) { tutor.hear(e)
      if (e.type === 'vesper' && !p?.tale?.again) banner(p?.goal?.title ?? `Stage ${e.n}`, `Stage ${e.n} of ${p?.stages ?? 7}`)
      // Heard but not seen: fire about to rise near you, the side the gates will open on, a body on the floor.
      const [life, near, tone] = { omen: [1.3, 8, 'red'], turned: [3, 99, 'warn'], floored: [1.2, 9, 'down'], maimed: [1.6, 9, 'down'] }[e.type] ?? []; if (life && Math.hypot(e.x - p.x, e.z - p.z) < near) alerts.push({ x: e.x, z: e.z, tone, until: performance.now() + life * 1000 })
      if (e.type === 'lesson') sayUntil = performance.now() + 5000
      if (e.type === 'silence') banner(e.title ?? 'Stage cleared', '')
      if (e.type === 'prize') banner('Trouble answered', 'Four upgrades to choose from next time'); if (e.type === 'elite') banner(e.name, e.line, '', 3800); if (['thief', 'stolen', 'caught', 'letin'].includes(e.type)) banner(...eventWords[e.type], '', 3800); if (e.type === 'tombcrack') banner('The hollow tomb', 'Armour mended. Furnace full.'); if (e.type === 'deed' && p?.tale?.phase !== 'dawn') banner('Goal met', e.line)
      if (e.type === 'parried') { on('#combo', 'flash', false); void get('#combo').offsetWidth; on('#combo', 'flash', true) } } },
    show(p, { left = 0, keys, aim = 0, project }) {
      const now = performance.now(), dt = Math.min(.1, (now - then) / 1000); then = now
      if (shown !== keys) { shown = keys; get('#moves').innerHTML = actions.map(([id, what]) => `<div data-id="${id}"><kbd>${esc(keys[id])}</kbd><span>${what}</span></div>`).join(''); chips = Object.fromEntries([...get('#moves').children].map(c => [c.dataset.id, c])); text('#prompt kbd', keys.strike); text('#offer p', keys.pad ? `Left stick to pick, ${keys.dash} to take it` : 'Press 1, 2 or 3, or click a card') }
      // Once the last lamp is lit there is nothing left to read or press.
      root.classList.toggle('still', p.tale?.phase === 'dawn'); if (p.tale?.phase === 'dawn') get('#banner').classList.remove('on')
      const health = p.health / p.full; ghost = Math.max(health, ghost - dt * .35); fill('#health', health); get('#health').style.setProperty('--g', ghost.toFixed(3)); fill('#heat', p.heat); fill('#furnace', p.furnace)
      on('#health', 'low', health < .3); on('#heat', 'locked', p.locked)
      // What this class's own weapon is saving up. Every mark goes away when there is nothing to say.
      const arm = p.arms ?? {}, hot = !!arm.red && !p.locked && p.heat >= arm.red, full = arm.charge >= 1
      on('#heat', 'red', hot); on('#heat', 'zone', arm.red); text('#heat span', p.locked ? 'Overheated: strike to cool it' : hot ? 'In the red: strike' : 'Gun heat')
      show('#arm', (arm.gains && arm.run > 0 || arm.loaded > 0) && !p.offer && !p.over); notches.forEach((o, i) => { o.hidden = !arm.gains; o.classList.toggle('on', i < arm.run) }); text('#arm span', arm.gains ? arm.run >= arm.gains ? `Hold ${keys.strike} to spend it` : 'Momentum' : 'Big shot loaded'); on('#arm', 'full', arm.gains ? arm.run >= arm.gains : arm.loaded > 0)
      fill('#aim', arm.charge); on('#aim', 'charge', arm.charge > 0); on('#aim', 'full', full)
      // A ring closes on the sight and meets it when a second tap counts double.
      const beat = arm.tempo && p.clip === 'fire' && !arm.charge && !arm.early && arm.age < arm.tempo[1] ? arm.age : -1; on('#aim', 'beat', beat >= 0); on('#aim', 'now', beat >= arm.tempo?.[0]); if (beat >= 0) get('#aim').style.setProperty('--b', Math.max(1, 1 + 1.5 * (1 - beat / arm.tempo[0])).toFixed(3))
      on('#furnace', 'ready', p.furnace >= 1); text('#furnace span', p.furnace >= 1 ? 'Furnace ready' : 'Furnace')
      chips.special.classList.toggle('off', p.furnace < 1); chips.special.classList.toggle('ready', p.furnace >= 1); chips.dash.classList.toggle('off', p.ready > 0); chips.fire.classList.toggle('off', p.locked); on('#aim', 'on', p.sight); on('#aim', 'rest', p.clip !== 'fire')
      const urgent = p.cues?.reduce((a, c) => (c.k > .25 && (!a || c.k > a.k) ? c : a), null); chips.parry.classList.toggle('gold', !!urgent && !urgent.red); chips.dash.classList.toggle('red', !!urgent?.red)
      text('#tally b', (p.score ?? 0).toLocaleString('en-US')); text('#tally span', `${p.streak > 4 ? `×${Math.min(8, 1 + Math.floor(p.streak / 5))}  ·  ` : ''}${clockText(p.clock)}`)
      const g = p.goal, boss = p.boss && !p.boss.out ? p.boss : null; on('#goal', 'plain', !!boss); show('#goal', !!g && g.type !== 'dawn'); if (g) { text('#goal small', g.type === 'walk' ? `Next, stage ${p.stage + 1} of ${p.stages}` : `Stage ${p.stage} of ${p.stages}${g.type === 'slay' && left ? `  ·  ${left} left` : ''}`); text('#goal b', g.title ?? ''); text('#goal span', p.tale?.ways && g.type === 'walk' ? [g.line, ...p.tale.ways.map(o => `${o.title}: ${o.place}${o.deals ? `, ${families[o.deals].toLowerCase()} upgrades` : ''}`)].join('\n') : g.line ?? ''); fill('#goal', g.progress) }
      const said = p.tale?.say, tip = p.tale?.hint; on('#voice', 'on', said && !p.offer); if (said) { text('#voice small', speakers[said.who]); text('#voice span', said.text) } show('#hint', !!tip && !p.offer); if (tip) { text('#hint kbd', (p.tale.heavy ?? p.tale.risk) ? `Hold ${keys.strike}` : keys.strike); text('#hint span', tip) }
      show('#boss', !!boss); if (boss) { text('#boss b', names[boss.kind] ?? boss.kind); text('#boss span', boss.reel > 0 ? 'He is open. Strike!' : 'Fill the lower bar, then strike.'); fill('#boss', boss.hp / boss.max); const poise = boss.reel > 0 ? 1 : (boss.poise ?? 0) / kinds[boss.kind].poise; get('#boss').style.setProperty('--p', Math.max(0, Math.min(1, poise)).toFixed(3)); on('#boss', 'open', boss.reel > 0) }
      show('#prompt', !!p.prey && !p.offer); pips.forEach((o, i) => o.classList.toggle('on', i < (p.combo ?? 0))); on('#combo', 'full', p.combo === 2); on('#combo', 'heavy', p.keen > 1)
      // Point at whoever is out of view: the goal and an unseen blow first. The
      // arrows keep to the sides, lower the further round, clear of the fight.
      const bearing = (x, z) => { const a = Math.atan2(p.x - x, p.z - z) - aim; return Math.atan2(Math.sin(a), Math.cos(a)) }, seen = innerWidth > innerHeight * 1.2 ? .72 : .4, lost = []
      p.foes.forEach((f, i) => { if (f.out) return; const a = bearing(f.x, f.z), d = Math.hypot(f.x - p.x, f.z - p.z), cue = p.cues?.find(c => c.i === i); if (Math.abs(a) > seen) lost.push({ a, d: cue ? -9 : d, tone: cue ? cue.red ? 'red' : 'gold' : f.mark ? 'goal' : p.threats?.some(t => t.i === i && t.k > .35) ? 'near' : '' }) })
      alerts = alerts.filter(o => o.until > now); for (const o of alerts) { const a = bearing(o.x, o.z); if (Math.abs(a) > seen) lost.push({ a, d: { red: -8, warn: -7, down: 3 }[o.tone], tone: o.tone }) }
      const lead = ['hold', 'walk', 'lamp'].includes(g?.type); const goals = !lead ? [] : (g.type === 'walk' && p.tale?.ways || [g]).filter(o => Math.hypot(o.x - p.x, o.z - p.z) > o.r); for (const o of goals) { const a = bearing(o.x, o.z); if (Math.abs(a) > seen) lost.push({ a, d: -5, tone: 'goal' }) }
      lost.sort((a, b) => a.d - b.d); arrows.forEach((o, i) => { const f = lost[i]; o.className = f?.tone ?? ''; o.style.opacity = f ? f.d < 0 ? 1 : Math.max(.25, .9 - f.d / 18) : 0; if (f) { o.style.left = f.a > 0 ? '4.5%' : '95.5%'; o.style.top = 34 + 44 * (Math.abs(f.a) - seen) / (Math.PI - seen) + '%'; o.style.rotate = -f.a + 'rad' } })
      const pins = !project ? [] : [...goals.map(o => [o.x, 1.6, o.z, 1, goals.length > 1 || p.tale?.ways ? `${o.title}  ·  ` : '']), ...p.foes.filter(f => !f.out && f.mark).map(f => [f.x, (f.kind === 'prior' ? 4 : 2.6), f.z, 0, f.thief ? 'Thief' : elites[f.twist]?.name ?? ''])]
      marks.forEach((o, i) => { const m = pins[i], at = m && project(m[0], m[1], m[2]), ok = at?.ahead && at.x > .04 && at.x < .96 && at.y > .1 && at.y < .8; o.style.opacity = ok ? 1 : 0; if (ok) { o.style.left = at.x * 100 + '%'; o.style.top = at.y * 100 + '%'; const far = m[4] + (m[3] ? `${Math.round(Math.hypot(m[0] - p.x, m[2] - p.z))} m` : ''); if (o.firstChild.textContent !== far) o.firstChild.textContent = far } })
      // What the enemy has learnt outranks what the player has yet to learn.
      if (p.furnace < 1) stoked = now
      const taughtBy = tutor.step(p, aim, keys, p.offer || p.over ? 0 : dt), warn = now < sayUntil ? p.lesson?.text : ''
      text('#lesson', p.offer || p.over || ['last', 'dawn'].includes(p.tale?.phase) ? '' : warn || taughtBy || (p.furnace >= 1 && !tutor.left && now - stoked < 6000 ? `Furnace ready: ${keys.special} blasts everything around you` : '')); on('#lesson', 'enemy', warn)
      const next = p.offer?.length ? p.offer : null
      if (next !== offered) { offered = next; show('#offer', !!next); if (next) { opened = now; cards.forEach((c, i) => { c.hidden = i >= next.length }); get('#offer .cards').className = 'cards' + (next.length > 5 ? ' many' : next.length > 3 ? ' four' : ''); if (!keys.pad) text('#offer p', next.length > 5 ? 'Arrow keys and Enter, or click a card' : `Press 1 to ${next.length}, or click a card`); get('#banner').classList.remove('on'); next.forEach((o, i) => { called[o.id] = o.name; cards[i].children[1].textContent = o.name; cards[i].children[2].textContent = o.line; const pair = pairLine(o.id, p.boons ?? []), kind = families[o.family]; cards[i].children[0].textContent = i + 1 + (kind ? `  ·  ${kind}` : ''); cards[i].children[3].hidden = !pair; if (pair) cards[i].children[3].textContent = `With ${pair.with}: ${pair.line}` }); text('#offer h2', p.tale?.picks ? 'Choose two upgrades' : 'Choose an upgrade'); point(1) } else if (root.contains(document.activeElement)) document.activeElement.blur() }
    }
  }
}
