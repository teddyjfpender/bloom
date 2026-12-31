// What the player needs to know in a fight, named for the device in their hands.
// The studio and the game share it. The middle of the screen stays clear.
import { kinds } from './foes.js'
import { charge, opening, strikeLabel } from './play.js'
import { grave, sun } from './techniques.js'
import { fusionById } from './powers.js'
import { lessons, speakers } from './campaign.js'
import { createPilgrimHud, movePrompt } from './pilgrim-hud.js'
export { lessons }
const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])
const actions = [
  ['aim', 'Aim'], ['fire', 'Fire'], ['parry', 'Parry'],
  ['strike', 'Strike'], ['dash', 'Dash'], ['dashStrike', 'Dash cut'],
  ['special', 'Sunblade'], ['cast', 'Gravebind'], ['burst', 'Furnace']
]
function keycap(keys, id, compact = false) {
  const name = keys[id]
  if (compact && !keys.pad && (id === 'aim' || id === 'fire')) {
    return `<kbd class="mouse" aria-label="${esc(name)}"><svg aria-hidden="true" viewBox="0 0 18 24"><rect x="2" y="1" width="14" height="22" rx="7" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 3Q4 4 4 8v2h4Z" transform="${id === 'aim' ? 'translate(18 0)scale(-1 1)' : ''}"/></svg></kbd>`
  }
  const shape = !keys.pad ? 'key' : ['strike', 'dash', 'special', 'cast'].includes(id) ? 'face' : 'shoulder'
  return `<kbd class="${shape}">${esc(name)}</kbd>`
}
export const guide = keys => [
  ['move', 'Move'], ['look', 'Look around'], ['sprint', keys.pad ? 'Click to sprint' : 'Hold to sprint'], ['pause', 'Pause'],
  ['aim', 'Aim'], ['fire', 'Fire'], ['strike', 'Strike twice, then hold to cleave'], ['parry', 'Parry gold glints'],
  ['dash', 'Dash through rings and clear of red'], ['burst', 'Furnace blast when full'],
  ['collect', 'Collect a boon or choose a path at the medallion'],
  ['dashStrike', 'Dash cut', 'Strike during a dash, or press both together.'],
  ['special', 'Sunblade', `Throw a returning blade. Aim with ${keys.pad ? 'the left stick' : 'movement keys'} or stand still to use the camera.`],
  ['cast', 'Gravebind', `Slow foes at your feet. The circle bursts after ${grave.life} seconds.`]
].map(([id, action, detail]) => `<div data-id="${id}"${detail ? ' class="technique"' : ''}>${keycap(keys, id)}<span>${detail ? `<b>${action}</b> ${detail}` : action}</span></div>`).join('') +
  '<div class="pairing">Sunblade deals double damage on its return through Gravebind.</div>'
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
      if (!seen(now)) return ''
      if (p.journey && p.stage > 2 && !now.l.due) return ''
      if (now.l.id === 'execute' && (p.field?.deployment || p.journey?.deployment)) {
        const target = p.prey || p.foes.find(opening)
        if (target && opening(target)) {
          const action = strikeLabel(target)
          return p.prey ? keys.strike + '  ' + action : 'Close in or dash cut to ' + action[0].toLowerCase() + action.slice(1)
        }
      }
      return p.journey && now.l.id === 'move' ? movePrompt(p, keys) : now.l.say(keys)
    },
    get left() { return core() }
  }
}
const pads = { left: 14, right: 15, take: 0 }
export function createHud(root, { taught = false, onTaught, onChoose = () => {}, onRedraw = () => false, onNextTrial = () => false } = {}) {
  root.innerHTML = `<div id="edges">${'<i></i>'.repeat(6)}</div><div id="marks">${'<i><b></b></i>'.repeat(5)}</div>
<div id="goal"><small></small><b></b><span></span><em></em><i class="fill"></i></div><div id="tally"><b></b><span></span></div>
<div id="top"><div id="boss" hidden><b></b><i class="fill"></i><i class="fill poise"></i><span></span></div><div id="lesson" role="status"></div></div>
<div id="banner" role="status"></div><div id="voice" role="status"><small></small><span></span></div><div id="hint" hidden><kbd></kbd><span></span></div><div id="aim"></div>
<div id="pickup" hidden>
  <svg class="seal" viewBox="-20 -20 40 40" aria-hidden="true">
    <circle r="15" stroke="currentColor" fill="none"/>
    <path d="M0-20 4-10 14-14 10-4 20 0 10 4 14 14 4 10 0 20-4 10-14 14-10 4-20 0-10-4-14-14-4-10Z" fill="currentColor"/>
    <circle r="10.8" fill="var(--enamel)" stroke="#48200b"/>
    <path class="star" d="M0-10 2.4-2.4 9 0 2.4 2.4 0 10-2.4 2.4-9 0-2.4-2.4Z" fill="#fff3ba"/>
    <path class="needle" d="M5-9 2 2-5 9-2-2Z" fill="#fff3ba"/>
  </svg>
  <div role="status"><kbd></kbd><b></b></div>
  <span><svg viewBox="-9 -9 18 18" aria-hidden="true"><path d="M0-9 7 7 0 4-7 7Z"/></svg><em></em></span>
</div>
<div id="bars"><div id="fusionCue" hidden><small>Fusion</small><b></b><em></em></div><div id="health"><span>Armour</span><i class="fill"></i></div><div id="heat"><span>Gun heat</span><i class="fill"></i></div><div id="furnace"><span>Furnace</span><i class="fill"></i></div></div>
<div id="centre"><div id="prompt" hidden><kbd></kbd><span>Execute</span></div><div id="cut" hidden><kbd></kbd>Dash cut</div><div id="combo"><i></i><i></i><i></i></div><div id="arm" hidden><i></i><i></i><i></i><i></i><span></span></div></div><div id="moves" aria-label="Combat controls"></div>
<div id="offer" role="dialog" aria-label="Choose an upgrade" hidden><h2>Choose an upgrade</h2><div class="cards">${Array.from({ length: 14 }, (_, i) => i + 1).map(n => `<button type="button"><small>${n}</small><b></b><span></span></button>`).join('')}</div><p></p></div>`
  const el = q => root.querySelector(q), all = q => [...root.querySelectorAll(q)], arrows = all('#edges i'), marks = all('#marks i'), pips = all('#combo i'), notches = all('#arm i'), cards = all('#offer button'), parts = {}
  const get = q => parts[q] ??= el(q), text = (q, s) => { const o = get(q); if (o.textContent !== s) o.textContent = s }, fill = (q, k) => get(q).style.setProperty('--k', Math.max(0, Math.min(1, k || 0)).toFixed(3)), on = (q, name, yes) => get(q).classList.toggle(name, !!yes), show = (q, yes) => { get(q).hidden = !yes }
  const tutor = createTutor({ taught, onTaught }), called = {}; let timer, shown, chips = {}, offered = null, opened = 0, picked = 1, ghost = 1, then = 0, sayUntil = 0, stoked = 0, repairUntil = 0, repaired = 0, alerts = []
  const pilgrim = createPilgrimHud(root, cards, esc, redraw, changeTrial)
  // The simulation checks both reach and line of sight before enabling
  // the key. Show a compass bearing until then.
  function pickup(p, aim, keys) {
    const field = p.field, pin = field?.waypoint
    // The nearest drop takes precedence when in reach. Otherwise honour
    // an explicit pin even if the player crosses another cleared site.
    const drop = !p.reward?.near && pin?.siteId && pin.id === field.pin ? pin : p.reward
    const visible = drop?.ready && !p.offer && !p.over && !p.tale?.hint && !p.victim &&
      !p.staged && p.clip !== 'death' && p.tale?.phase !== 'dawn' &&
      (!field || drop.near || field.pin === drop.id || !field.pin && !field.active && Math.hypot(drop.x - p.x, drop.z - p.z) < 16)
    if (get('#pickup').hidden === !!visible) show('#pickup', !!visible)
    if (!visible) return
    const fork = drop.kind === 'route'
    on('#pickup', 'route', fork)
    on('#pickup', 'close', drop.near)
    show('#pickup kbd', drop.near)
    show('#pickup span', !drop.near)
    text('#pickup kbd', drop.near ? keys.collect : '')
    text('#pickup b', fork ? 'Choose path' : 'Collect boon')
    if (!drop.near) {
      const dx = drop.x - p.x, dz = drop.z - p.z
      text('#pickup em', Math.round(Math.hypot(dx, dz)) + ' m')
      get('#pickup span svg').style.rotate = (Math.atan2(dx, -dz) + aim).toFixed(3) + 'rad'
    }
  }
  function combatKeys(keys) {
    const moves = get('#moves')
    moves.innerHTML = actions.map(([id, action]) => {
      const count = id === 'dash' ? '<i class="charges" aria-hidden="true"><i></i><i></i></i>' : ''
      const clock = id === 'special' || id === 'cast' ? '<small></small>' : ''
      return `<div data-id="${id}">${keycap(keys, id, true)}<span>${action}${count}</span>${clock}</div>`
    }).join('')
    chips = Object.fromEntries([...moves.children].map(c => [c.dataset.id, c]))
    text('#prompt kbd', keys.strike)
    text('#cut kbd', keys.strike)
  }
  // Leave the bindings visible throughout a recharge. Only update the
  // numerals when the next tenth changes, and never announce zero early.
  function cooldown(chip, wait, duration) {
    const tenths = wait > 0 ? Math.ceil(wait * 10) : 0
    if (chip.tenths !== tenths) {
      chip.tenths = tenths
      chip.lastElementChild.textContent = tenths ? (tenths / 10).toFixed(1) + 's' : ''
      chip.classList.toggle('ready', !tenths)
    }
    if (tenths) chip.style.setProperty('--charge', Math.max(0, 1 - wait / duration).toFixed(3))
  }
  function readiness(p) {
    const dashing = p.clip === 'charge' && p.time < charge.moving && !p.dashCut
    const dashes = p.dashes ?? (p.ready > 0 ? 0 : 1)
    const double = dashes > 1 || p.boons?.includes('secondwind')
    chips.dash.classList.toggle('double', !!double)
    chips.dash.classList.toggle('two', dashes > 1)
    chips.dash.classList.toggle('off', !dashes)
    chips.dashStrike.classList.toggle('off', !dashes && !dashing)
    chips.dashStrike.classList.toggle('window', dashing)
    show('#cut', dashing && !p.prey)
    cooldown(chips.special, p.sunWait, sun.wait)
    cooldown(chips.cast, p.bindWait, grave.wait)
    chips.burst.classList.toggle('ready', p.furnace >= 1)
    chips.burst.classList.toggle('off', p.furnace < 1)
    chips.fire.classList.toggle('off', p.locked)
  }
  function changeTrial() {
    if (open() && pilgrim.active && onNextTrial()) opened = Infinity
  }
  function redraw() {
    if (open() && pilgrim.active && onRedraw()) opened = Infinity
  }
  function banner(title, line, tone = '') { const b = document.createElement('b'), s = document.createElement('span'); b.textContent = title; s.textContent = line; get('#banner').replaceChildren(b, s); get('#banner').className = 'on ' + tone; clearTimeout(timer); timer = setTimeout(() => get('#banner').classList.remove('on'), 2600) }
  // A moment's grace stops a mashed button from choosing.
  const open = () => offered && performance.now() - opened > 450
  const point = i => {
    const many = offered.length
    picked = (i + many) % many
    cards.forEach((c, n) => c.classList.toggle('on', n === picked))
    cards[picked].focus({ preventScroll: true })
    pilgrim.point(picked)
  }
  const take = i => {
    if (!open() || !offered[i]) return
    if (pilgrim.active) opened = Infinity
    onChoose(i)
  }
  cards.forEach((c, i) => {
    c.onclick = e => { if (e.detail || pilgrim.active) take(i) }
    c.onpointerenter = () => { if (offered && !pilgrim.active) point(i) }
    // The cursor can still be resting on a card from the previous draft.
    c.onpointermove = e => {
      if (!pilgrim.active || e.pointerType === 'touch') return
      pilgrim.input(false)
      if (picked !== i) point(i)
    }
  })
  function choices(p, keys, now, calm, deviceChange) {
    const next = p.offer?.length ? p.offer : null
    if (next !== offered) {
      offered = next
      if (!next || !p.journey) pilgrim.close()
      show('#offer', !!next)
      if (next) {
        opened = p.journey?.prompt === 'starter' ? now - 350 : now
        cards.forEach((c, i) => { c.hidden = i >= next.length })
        get('#offer .cards').className = 'cards' + (next.length > 5 ? ' many' : next.length > 3 ? ' four' : '')
        get('#banner').classList.remove('on')
        if (p.journey) pilgrim.open(p, calm)
        else next.forEach((o, i) => { called[o.id] = o.name; cards[i].children[1].textContent = o.name; cards[i].children[2].textContent = o.line })
        point(p.journey ? 0 : 1)
        deviceChange = true
      } else if (root.contains(document.activeElement)) document.activeElement.blur()
    }
    if (!deviceChange || !next) return
    if (pilgrim.active) pilgrim.input(keys.pad, keys.dash)
    else text('#offer p', keys.pad ? `Left stick to pick, ${keys.dash} to take it` : next.length > 5 ? 'Arrow keys and Enter, or click a card' : `Press 1 to ${next.length}, or click a card`)
  }
  addEventListener('keydown', e => {
    if (!offered || e.metaKey || e.ctrlKey || root.getClientRects().length === 0 || getComputedStyle(root).visibility === 'hidden') return
    const way = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 }[e.code], n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1]
    if (way) point(picked + way)
    else if (pilgrim.active && e.code === 'KeyR') { if (!e.repeat) redraw() }
    else if (pilgrim.active && e.code === 'KeyT') { if (!e.repeat) changeTrial() }
    else if (pilgrim.active && e.code === 'Tab') point(picked + (e.shiftKey ? -1 : 1))
    else if (pilgrim.active && ['KeyW', 'KeyS'].includes(e.code)) point(picked + (e.code === 'KeyW' ? -1 : 1))
    else if (/^Arrow(Up|Down)$/.test(e.code)) {
      const stride = pilgrim.active ? 1 : offered.length > 5 ? 5 : 0
      if (stride) point(picked + (e.code === 'ArrowUp' ? -stride : stride))
    } else if (n) { if (n <= offered.length && !e.repeat) { point(n - 1); take(n - 1) } }
    else if (['Enter', 'NumpadEnter', 'Space'].includes(e.code)) { if (!e.repeat) take(picked) }
    else return
    pilgrim.input(false)
    e.preventDefault(); e.stopImmediatePropagation()
  }, true)
  return {
    // The names of the upgrades taken so far, for the pause screen.
    taken: ids => ids.map(id => called[id]).filter(Boolean),
    // New presses on the pad while the cards are up.
    pad(edge) {
      if (!offered || !edge) return
      pilgrim.input(true)
      const stride = pilgrim.active ? 1 : offered.length > 5 ? 5 : 0
      if (edge & 1 << pads.left) point(picked - 1)
      else if (edge & 1 << pads.right) point(picked + 1)
      else if (stride && edge & 1 << 12) point(picked - stride)
      else if (stride && edge & 1 << 13) point(picked + stride)
      if (pilgrim.active && edge & 1 << 3) redraw()
      else if (pilgrim.active && edge & 1 << 2) changeTrial()
      else if (edge & 1 << pads.take) take(picked)
    },
    hear(events, p) { for (const e of events) { tutor.hear(e)
      if (e.type === 'vesper' && !p?.tale?.again && !(p?.journey?.trial && e.n === 1)) banner(p?.goal?.title ?? `Stage ${e.n}`, `${p?.journey ? 'Room' : 'Stage'} ${e.n} of ${p?.stages ?? 7}`)
      // Heard but not seen: fire about to rise near you, the side the gates will open on, a body on the floor.
      const [life, near, tone] = { omen: [1.3, 8, 'red'], turned: [3, 99, 'warn'], floored: [1.2, 9, 'down'], maimed: [1.6, 9, 'down'] }[e.type] ?? []; if (life && Math.hypot(e.x - p.x, e.z - p.z) < near) alerts.push({ x: e.x, z: e.z, tone, until: performance.now() + life * 1000 })
      if (e.type === 'lesson') sayUntil = performance.now() + 5000
      if (e.type === 'evaded' && e.repaired) { repaired = Math.round(e.repaired); repairUntil = performance.now() + 1400 }
      if (e.type === 'supply') banner('Supplies recovered', 'Armour, fuel and one fleet strike')
      if (e.type === 'withdrew') banner('Withdrew from ' + e.name, 'Choose another site or return to try again')
      if (e.type === 'lift' && !p?.field?.blockade) banner('The fleet answers', 'Hold the ring')
      if (e.type === 'silence') banner(e.title ?? 'Stage cleared', '')
      if (e.type === 'prize') banner('Trouble answered', 'Four upgrades to choose from next time'); if (e.type === 'tombcrack') banner('The hollow tomb', 'Armour mended. Furnace full.'); if (e.type === 'deed' && p?.tale?.phase !== 'dawn') banner('Goal met', e.line)
      if (e.type === 'parried') { on('#combo', 'flash', false); void get('#combo').offsetWidth; on('#combo', 'flash', true) } } },
    show(p, { left = 0, keys, aim = 0, project, calm = false }) {
      const now = performance.now(), dt = Math.min(.1, (now - then) / 1000); then = now
      pilgrim.room(p, keys)
      choices(p, keys, now, calm, shown !== keys)
      if (shown !== keys) { shown = keys; combatKeys(keys) }
      pickup(p, aim, keys)
      if (pilgrim.active) return
      // A drawing is not written over: titles and prompts wait for a small one, and
      // everything steps aside for a great one.
      const drawn = calm ? null : p.staged; root.classList.toggle('drawn', !!drawn); root.classList.toggle('bare', !!drawn && drawn.size !== 'medium')
      // Once the last lamp is lit there is nothing left to read or press.
      root.classList.toggle('still', p.tale?.phase === 'dawn'); if (p.tale?.phase === 'dawn') get('#banner').classList.remove('on')
      const health = p.health / p.full; ghost = Math.max(health, ghost - dt * .35); fill('#health', health); get('#health').style.setProperty('--g', ghost.toFixed(3)); fill('#heat', p.heat); fill('#furnace', p.furnace)
      const power = p.lastFusion && fusionById[p.lastFusion.id]
      const active = !!power && p.clock - p.lastFusion.at < 1.55 && !p.over && !p.offer
      show('#fusionCue', active)
      if (active) {
        const cue = get('#fusionCue'), count = p.activations[power.id]
        if (cue.dataset.family !== power.family) cue.dataset.family = power.family
        text('#fusionCue b', power.name)
        text('#fusionCue em', count > 1 ? '×' + count : '')
      }
      text('#health span', now < repairUntil ? 'Armour  +' + repaired : 'Armour')
      on('#health', 'low', health < .3); on('#heat', 'locked', p.locked)
      // What this class's own weapon is saving up. Every mark goes away when there is nothing to say.
      const arm = p.arms ?? {}, hot = !!arm.red && !p.locked && p.heat >= arm.red, full = arm.charge >= 1
      on('#heat', 'red', hot); on('#heat', 'zone', arm.red); text('#heat span', p.locked ? 'Overheated: strike to cool it' : hot ? 'In the red: strike' : 'Gun heat')
      show('#arm', (arm.gains && arm.run > 0 || arm.loaded > 0) && !p.offer && !p.over); notches.forEach((o, i) => { o.hidden = !arm.gains; o.classList.toggle('on', i < arm.run) }); text('#arm span', arm.gains ? arm.run >= arm.gains ? `Hold ${keys.strike} to spend it` : 'Momentum' : 'Big shot loaded'); on('#arm', 'full', arm.gains ? arm.run >= arm.gains : arm.loaded > 0)
      fill('#aim', arm.charge); on('#aim', 'charge', arm.charge > 0); on('#aim', 'full', full)
      // A ring closes on the sight and meets it when a second tap counts double.
      const beat = arm.tempo && p.clip === 'fire' && !arm.charge && !arm.early && arm.age < arm.tempo[1] ? arm.age : -1; on('#aim', 'beat', beat >= 0); on('#aim', 'now', beat >= arm.tempo?.[0]); if (beat >= 0) get('#aim').style.setProperty('--b', Math.max(1, 1 + 1.5 * (1 - beat / arm.tempo[0])).toFixed(3))
      on('#furnace', 'ready', p.furnace >= 1); text('#furnace span', p.furnace >= 1 ? 'Furnace ready' : 'Furnace')
      readiness(p)
      on('#aim', 'on', p.sight); on('#aim', 'rest', p.clip !== 'fire')
      const urgent = p.cues?.reduce((a, c) => (c.k > .25 && (!a || c.k > a.k) ? c : a), null); chips.parry.classList.toggle('gold', !!urgent && !urgent.red); chips.dash.classList.toggle('red', !!urgent?.red)
      text('#tally b', (p.score ?? 0).toLocaleString('en-US')); text('#tally span', `${p.streak > 4 ? `×${Math.min(8, 1 + Math.floor(p.streak / 5))}  ·  ` : ''}${clockText(p.clock)}`)
      const g = p.goal, boss = p.boss && !p.boss.out ? p.boss : null; on('#goal', 'plain', !!boss); show('#goal', !!g && g.type !== 'dawn')
      if (g) {
        let stage = p.journey?.trial && p.stage === 1 ? 'Trial' : g.type === 'walk' ? `Next, stage ${p.stage + 1} of ${p.stages}` : `${p.journey ? 'Room' : 'Stage'} ${p.stage} of ${p.stages}`
        let title = g.title
        if (p.field) {
          const { name, exit, deployment: op, caches } = p.field
          const sites = p.journey.cleared + (op.chapter === 3 ? '/5 sites' : exit.open ? ' secured' : '/3 sites')
          const cargo = op.chapter === 2 ? '  ·  ' + caches.filter(c => c.taken).length + ' aboard' : ''
          stage = name + '  ·  ' + sites + cargo + (exit.open ? '  ·  Exit open' : '')
          const site = p.field.waypoint, b = (site?.status === 'open' || site?.siteId) && site.prize
          // The compass already carries the live distance.
          if (site?.siteId && g.type === 'hold') title = site.name
          text('#goal em', b ? (b.needs ? 'Fusion  ·  ' : site.siteId ? '' : 'Boon  ·  ') + b.name + (b.unlock ? ' → ' + b.unlock : '') : '')
        } else text('#goal em', '')
        text('#goal small', stage + (g.type === 'slay' && left ? `  ·  ${left} left` : ''))
        text('#goal b', title ?? ''); text('#goal span', g.line ?? ''); fill('#goal', g.progress)
      }
      const said = p.tale?.say, tip = p.tale?.hint; on('#voice', 'on', said && !p.offer); if (said) { text('#voice small', speakers[said.who]); text('#voice span', said.text) } show('#hint', !!tip && !p.offer); if (tip) { text('#hint kbd', p.tale.risk ? `Hold ${keys.strike}` : keys.strike); text('#hint span', tip) }
      show('#boss', !!boss); if (boss) { text('#boss b', names[boss.kind] ?? boss.kind); text('#boss span', boss.reel > 0 ? 'He is open. Strike!' : p.journey?.seals.length ? g.line : 'Fill the lower bar, then strike.'); fill('#boss', boss.hp / boss.max); const poise = boss.reel > 0 ? 1 : (boss.poise ?? 0) / kinds[boss.kind].poise; get('#boss').style.setProperty('--p', Math.max(0, Math.min(1, poise)).toFixed(3)); on('#boss', 'open', boss.reel > 0) }
      if (p.prey) text('#prompt span', strikeLabel(p.prey))
      show('#prompt', !!p.prey && !p.offer); pips.forEach((o, i) => o.classList.toggle('on', i < (p.combo ?? 0))); on('#combo', 'full', p.combo === 2); on('#combo', 'heavy', p.keen > 1)
      // Point at whoever is out of view: the goal and an unseen blow first. The
      // arrows keep to the sides, lower the further round, clear of the fight.
      const bearing = (x, z) => { const a = Math.atan2(p.x - x, p.z - z) - aim; return Math.atan2(Math.sin(a), Math.cos(a)) }, seen = innerWidth > innerHeight * 1.2 ? .72 : .4, lost = []
      p.foes.forEach((f, i) => { if (f.out) return; const a = bearing(f.x, f.z), d = Math.hypot(f.x - p.x, f.z - p.z), cue = p.cues?.find(c => c.i === i); if (Math.abs(a) > seen) lost.push({ a, d: cue ? -9 : d, tone: cue ? cue.red ? 'red' : 'gold' : f.mark ? 'goal' : p.threats?.some(t => t.i === i && t.k > .35) ? 'near' : '' }) })
      alerts = alerts.filter(o => o.until > now); for (const o of alerts) { const a = bearing(o.x, o.z); if (Math.abs(a) > seen) lost.push({ a, d: { red: -8, warn: -7, down: 3 }[o.tone], tone: o.tone }) }
      const lead = !p.field?.waypoint?.siteId && (['hold', 'walk', 'lamp'].includes(g?.type) || g?.type === 'boss' && p.journey?.seals.length)
      if (lead && Math.hypot(g.x - p.x, g.z - p.z) > g.r) { const a = bearing(g.x, g.z); if (Math.abs(a) > seen) lost.push({ a, d: -5, tone: 'goal' }) }
      lost.sort((a, b) => a.d - b.d); arrows.forEach((o, i) => { const f = lost[i]; o.className = f?.tone ?? ''; o.style.opacity = f ? f.d < 0 ? 1 : Math.max(.25, .9 - f.d / 18) : 0; if (f) { o.style.left = f.a > 0 ? '4.5%' : '95.5%'; o.style.top = 34 + 44 * (Math.abs(f.a) - seen) / (Math.PI - seen) + '%'; o.style.rotate = -f.a + 'rad' } })
      const pins = !project ? [] : [...(lead && Math.hypot(g.x - p.x, g.z - p.z) > g.r ? [[g.x, 1.6, g.z]] : []),
        ...p.foes.filter(f => !f.out && f.mark).map(f => [f.x, f.kind === 'prior' ? 4 : 2.6, f.z, f])]
      marks.forEach((o, i) => {
        const m = pins[i], at = m && project(m[0], m[1], m[2])
        const ok = at?.ahead && at.x > .04 && at.x < .96 && at.y > .1 && at.y < .8
        o.style.opacity = ok ? 1 : 0
        if (!ok) return
        o.style.left = at.x * 100 + '%'
        o.style.top = at.y * 100 + '%'
        const foe = m[3], d = Math.hypot(m[0] - p.x, m[2] - p.z)
        const ready = foe && (p.field?.deployment || p.journey?.deployment) && opening(foe)
        o.classList.toggle('open', !!ready)
        let label = foe ? '' : Math.round(d) + ' m'
        if (ready) {
          const move = p.prey === foe ? keys.strike : p.dashes && d < 6.1 ? keys.dashStrike : 'Close in'
          label = move + '  ·  ' + Math.ceil(foe.reel * 10) / 10 + ' s'
        }
        if (o.firstChild.textContent !== label) o.firstChild.textContent = label
      })
      // What the enemy has learnt outranks what the player has yet to learn.
      if (p.furnace < 1) stoked = now
      const trial = p.journey?.trial && p.stage === 1
      const taughtBy = trial ? (p.stageClock < 8 && p.tale?.phase === 'fight' ? movePrompt(p, keys) : '') : tutor.step(p, aim, keys, p.offer || p.over ? 0 : dt)
      const warn = !trial && now < sayUntil ? p.lesson?.text : ''
      const site = p.journey?.landmark
      const nearby = site && Math.hypot(p.x - site.x, p.z - site.z) <= site.r
      const secret = !site ? '' : site.kind === 'bell'
        ? nearby ? keys.strike + ' to ring the bell and stun the guard' : 'Strike beneath the bell to stun the guard.'
        : 'Kill by the green tomb to heal and refill the furnace.'
      const endangered = p.moonWarning != null && !p.victim && !p.over && !p.offer
      const reversed = p.moonCounter > 0 && p.clock - p.moonCounter < .8
      const moon = endangered ? p.prey ? keys.strike + '  Execute to disarm'
        : !p.dashes ? 'Leave the red circle' : p.moonWarning < .36 ? keys.dash + '  Dash now' : 'Blood Moon  ·  Time your dash'
        : reversed ? 'Blast returned  ·  Dash restored' : ''
      const battery = p.field?.blockade, shell = battery?.shot
      const flightLeft = shell ? shell.due - p.clock : 0
      const inside = shell && Math.hypot(shell.x - p.x, shell.z - p.z) <= shell.r
      const guard = inside && (!endangered || p.moonWarning > flightLeft)
      const crossing = guard ? flightLeft < .33 ? keys.parry + '   Parry now!' : 'Black Keel  ·  ' + keys.parry + '  Return shell or dodge'
        : endangered ? '' : battery?.returning ? 'Shell returned' : battery?.hitAt != null && p.clock - battery.hitAt < 2
        ? 'Blockade broken  ·  Furnace full' : ''
      on('#lesson', 'moon', !!(guard || endangered))
      on('#lesson', 'shell', !!guard)
      on('#lesson', 'reversed', !guard && !endangered && !!(reversed || crossing))
      if (guard) fill('#lesson', flightLeft / (shell.due - shell.start))
      else if (endangered) fill('#lesson', p.moonWarning / .85)
      const brand = p.journey?.brand ? 'Draw them into the red mark. Dash clear with ' + keys.dash + '.' : ''
      text('#lesson', p.offer || p.over || ['last', 'dawn'].includes(p.tale?.phase) ? '' : crossing || moon || brand || warn || (nearby && secret) || taughtBy || (p.stageClock < 4 && secret) || (p.furnace >= 1 && !tutor.left && now - stoked < 6000 ? `Furnace ready. Press ${keys.burst} to blast nearby foes.` : '')); on('#lesson', 'enemy', warn)
    }
  }
}
