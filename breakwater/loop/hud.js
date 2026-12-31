// During play the centre stays precise. Four extra marks show the edge of
// a wide spread. The armorer's detailed catalogue stays in the log.
import * as T from 'three'
import { runIcon } from './run-art.js'
import { createDanger } from './danger.js'
import { acceptsMod, capacity, EXTENDED, RAPID, guns, modernNight, scoped as hasScope, modStation, modRows } from '../data/guns.js'
import { inks } from '../data/ink.js'
import { map } from '../data/map.js'
import { doorNames, iconPath, useFor, useOf } from '../data/uses.js'
import { left as leavings, machines, modEffect, mods, oaths, prices, mastery, refits, traps } from '../data/shop.js'
import { deeds, steps } from '../data/lines.js'
import { hasDetails } from './bindings.js'
import { createOrders, diverOrder } from './orders.js'
import { runs, crewOf, SIX_NAMES, DEAD_LETTERS } from '../data/runs.js'
import { boat, inkMarks, leftMarks, tideMark, tideNames } from './signs.js'
const el = (id, html = '') => { const d = document.createElement('div'); d.id = id; d.innerHTML = html; return d }
export { doorNames }
const steps50 = { 1: 'Swing the crane over', 2: 'Break the shackle', 3: 'Lift the prism', 4: 'Set the prism', 5: 'Open the hut', 6: 'Tap his sign', 7: 'Light the lamp', 8: 'Ring the bell', 9: 'Fire the flare', 10: 'Get aboard', 11: 'Take the page', 12: 'Take the key', 13: 'Take the part', 14:'Take the fuel', 15:'Take the field dressings' }
export const hauled = id => id === 20 ? 'Everything loaded' : id === 21 ? 'Carbide tins' : guns[id]?.name ?? ''
const armName = a => a.refit ? refits[a.id] ?? guns[a.id].name : guns[a.id].name
const bits = Object.keys(mods).map(Number), badges = ['']
export function fittedBadge(mask) {
  if (badges[mask] === undefined) {
    const on = bits.filter(bit => mask & bit)
    badges[mask] = on.length > 2 ? on.length + ' FITTED' : on.map(bit => mods[bit].mark).join(' / ')
  }
  return badges[mask]
}
// What the use button would do here, and why not. [what, reason, cost, target?]
export function offerOf(state, sign = useOf(state)) {
  if (!state.me.use_kind) return
  const m = state.me, id = m.use_id, holds = state.arms[0].id === id || state.arms[1].id === id
  if (m.use_kind === 28) {
    const arm = state.arms[m.slot]
    const why = arm.mods & id || m.use_why === 6 ? 'Fitted' : m.use_why === 23 ? 'Incompatible' :
      m.stance >= 2 ? 'Stand up' : m.act === 3 ? 'Switching guns' : m.use_why === 1 ? `${m.use_cost - m.salvage} short` : null
    return [mods[id].name, why, m.use_cost, armName(arm) || 'No weapon']
  }
  const what = { 3: 'Board the window', 10: 'Throw the turbines', 12: `Refit ${guns[id]?.name}`, 20: holds ? `${guns[id]?.name} rounds` : guns[id]?.name, 21: `${m.use_cost === 250 ? 'Take' : 'Build'} ${guns[id]?.name}`, 22: inks[id - 1]?.name, 23: 'Rescue line', 24: 'Carbide tins', 25: 'Winch up a net', 26: traps[id], 30: `Open ${sign?.name ?? doorNames[id]}`, 31: 'Drop the bulkhead', 40: hauled(id), 50: id === 13 && sign?.name ? `Take the ${sign.name}` : steps50[id] }[m.use_kind]
  const why = [null, `${m.use_cost - m.salvage} short`, 'no current', `needs the ${machines[id]?.part}`, 'needs a storm strike', 'no bare skin left', 'full', 'in slack water', 'at ebb tide', 'needs the tower key', 'raise the bell first', 'sign Tam off first', 'from round 12', 'wait for Edda'][m.use_why]
  const timer = m.use_kind === 26 && m.use_why === 6
  const reason = m.use_why === 24 ? (state.mission.mode===DEAD_LETTERS ? 'Dead Letters · keep your refit' : 'Six Names · keep both guns') : timer ? `${state.world.trap[id] === 2 ? 'cooling' : 'running'} ${Math.ceil(state.world.trap_t[id])}s` : m.use_kind === 12 && m.use_why === 6 ? 'refitted' : m.stance >= 2 ? 'stand up' : why
  return what && [m.use_kind === 24 && m.use_why === 6 ? 'Tins' : what, reason, m.use_cost]
}
const verbs = { 20: 'Buy', 22: 'Ink', 23: 'Buy', 24: 'Buy', 26: 'Start', 40: 'Take' }
function fitting(arm, id, [what, why, cost, name], words, station) {
  const row = modRows[modStation(id) - 1]
  const track = row.map(bit => {
    const status = arm.mods & bit ? 'owned' : acceptsMod(arm.id, bit) ? '' : 'off'
    return `<i class="${status}${bit === id ? ' current' : ''}"></i>`
  }).join('')
  const cycle = `<div class="cycle">${station.category}<div aria-hidden="true">${track}</div>${row.indexOf(id) + 1} / ${row.length}<samp>${words.change}</samp>Next</div>`
  const stats = acceptsMod(arm.id, id) ? ' · ' + modEffect(arm, id) : ''
  if (why === 'Fitted') return `${what}<small>Fitted to ${name}${stats}</small>${cycle}`
  const action = why ? '' : `<span>Hold</span><kbd>${words.use}</kbd>Fit `
  return `${action}${why ? what : what.toLowerCase()}<b>${cost}</b><small>${name}${stats}${why ? `<em>${why}</em>` : ''}</small>${cycle}`
}
const sub = state => {
  const m = state.me, id = m.use_id
  if (m.use_kind === 20 && id === 20 && !state.arms.some(a => a.id === id)) return `Three-round burst · ${guns[id].mag} rounds`
  return m.use_kind === 50 && id === 6 ? '–  · –  – –   (' + state.world.spare[4] + '/5)' : m.use_kind === 22 ? inks[id - 1]?.short : m.use_kind === 21 ? machines[id]?.line : ''
}
// A net holds at the boots and can be cut in any direction. A Hand
// must be caught by the hook's forward arc or hit with a shot.
export function gripHint(state,words) {
  const me=state.me, holder=state.foes[me.held_by-1]
  if (!holder?.on || me.down>0 || state.world.over || !words.gaff) return ''
  const key='<kbd>'+words.gaff+'</kbd>'
  return holder.kind===4 ? key+'Cut the net' : 'Face the grabber · '+key+'Strike'
}

// Mention the opening once per fight, on a successful boathook knockdown.
// The jump must clear the jacket before the runner begins to sit up.
export function jumpHint(state,words,i) {
  const f=state.foes[i],m=state.me
  if (!words.jump || state.world.over || m.down>0 || m.air || m.held_by || m.wade>.4 || !f?.on || f.kind!==0 ||
      f.state!==7 || f.k>=.91 || Math.abs(f.y-m.y)>.22) return ''
  const dx=f.x-m.x,dz=f.z-m.z
  if (dx*dx+dz*dz>7.29 || dx*Math.sin(m.yaw)+dz*Math.cos(m.yaw)>-.3) return ''
  return '<kbd>'+words.jump+'</kbd>Jump over the fallen'
}

const lessons = [['move', c => `<kbd>${c.move}</kbd>Move`], ['gaff', c => `<kbd>${c.gaff}</kbd>Boathook, up close`], ['fire', c => `<kbd>${c.aim}</kbd>Aim<kbd class="two">${c.fire}</kbd>Fire`], ['use', c => `Hold <kbd class="two">${c.use}</kbd>to buy, open and mend`], ['sprint', c => `<kbd>${c.sprint}</kbd>Run round them`]]
// The front edge always follows live health. Leave a short, contrasting
// trail behind a hit, then close it. Health pickups and respawns reset it.
export function createVitals() {
  let last = 0, ceiling = 0, life = 0, delay = 0
  const status = { hp: 0, max: 0, value: 1, trail: 1, note: '', mode: '' }
  return (me, dt, steady = false) => {
    const max = Math.max(1, me.hp_max), hp = Math.max(0, Math.min(max, me.hp)), value = hp / max
    if (max !== ceiling || hp > last || hp === 0) {
      status.trail = value
      life = delay = 0
    } else if (hp < last) {
      status.trail = Math.max(last / max, status.trail)
      const loss = Math.ceil(last) - Math.ceil(hp)
      if (loss > 0) status.note = '−' + loss
      life = .92
      delay = .24
    }
    life = Math.max(0, life - dt)
    delay = Math.max(0, delay - dt)
    if (!delay) status.trail = Math.max(value, status.trail - dt * 1.15)
    if (steady) status.trail = value
    status.hp = Math.ceil(hp)
    status.max = Math.ceil(max)
    status.value = value
    status.mode = me.down > 0 ? 'down' : value <= .34 ? 'critical' : life ? 'hit' : ''
    if (!life) status.note = me.down > 0 ? 'Down' : value <= .34 ? 'Low' : ''
    last = hp
    ceiling = max
    return status
  }
}
const strokes = 'M-10 -10L-2 -2M10 -10L2 -2M-10 10L-2 2M2 2L10 10'
const reticle = `<svg viewBox="-13 -13 26 26" aria-hidden="true"><path d="${strokes}" stroke="#081015" stroke-width="4.3"/><path d="${strokes}" stroke="currentColor" stroke-width="2.3"/><circle r="1.1" fill="currentColor"/></svg><i></i><i></i><i></i><i></i>`
const health = '<i aria-hidden="true"></i><b></b><span></span><strong></strong><u><em></em><i></i></u>'
const noises = { 1: 'Wall scrape', 3: 'Rattling boards', 5: 'Splash' }
const sides = ['Ahead','Ahead right','Right','Rear right','Behind','Rear left','Left','Ahead left']
// Keep the caption fixed to the sound source while the keeper turns.
// The short arrow describes the entrance only. It cannot track the enemy.
export function entranceCaption(source, me, yaw) {
  const bearing = Math.atan2(source.x - me.x, me.z - source.z) + yaw
  const sector = Math.round(bearing * 4 / Math.PI) & 7
  return `<i style="transform:rotate(${sector * 45}deg)"></i>${noises[source.kind]}<b>${sides[sector]}</b>`
}
// Give an area for the last audible groan, including on a connecting ramp.
// Look up the closest named room only when the sound plays.
export function lastHeardArea(x, z) {
  let nearest = Infinity, area = ''
  for (const { box, name } of map.floors) if (box) {
    const d = Math.hypot(Math.max(0,box[0]-x,x-box[2]),Math.max(0,box[1]-z,z-box[3]))
    if (d < nearest) { nearest = d; area = name }
  }
  return area
}
export function createHud(root, { keep } = {}) {
  root.innerHTML = ''; const need = { cross: reticle, letterAim: runIcon('letter'), block: '⊘', tick: '<i></i><i></i><i></i><i></i>', round: '', health, tides: '', left: '', cash: '', gain: '', gun: '', other: '', belt: '', inks: '', luck: '', use: '', say: '', lesson: '', where: '', sense: '', chief: '<b></b><u><i></i><em></em></u><small hidden></small>', task: '<b></b><u><i></i></u>', down: '<b></b><u><i></i></u>', streak: '', goal: '', words: '', deed: '', carry: '', arrival: '', proc:'', fps: '' }, o = {}
  for (const k in need) root.append(o[k] = el(k, need[k]))
  const orders = createOrders(root)
  let activeUntil=0, lastSkill=0
  const was = {}, v = new T.Vector3(), [, hp, cap, change, bar] = o.health.children
  let vital = createVitals(), source = null, soundAt = -9, area = '', heardAt = -9
  o.health.setAttribute('role', 'meter')
  o.health.setAttribute('aria-label', 'Health')
  o.health.setAttribute('aria-valuemin', 0)
  o.letterAim.hidden = true
  o.fps.hidden = true
  const set = (k, text) => { if (was[k] !== text) o[k].innerHTML = was[k] = text }, show = (k, on) => { if (o[k].hidden === !!on) o[k].hidden = !on }, wide = (node, k) => { const s = (Math.max(0, Math.min(1, k)) * 100).toFixed(1) + '%'; if (node.style.width !== s) node.style.width = s }
  let jumpFoe=-1, jumpSeed=0, jumpRound=-1
  const danger=createDanger(o.where,o.sense,new T.Vector3())
  let mark = 0, call = 0, queue = [], praise = 0, lag = 1, speech = 0
  const learnt = i => { if (keep && keep.taught === i) { keep.taught++; keep.save() } }, shout = (text, small = '', time = 3) => { o.say.innerHTML = text + (small ? `<small>${small}</small>` : ''); call = time }
  const pop = (text, cls = '') => { const d = document.createElement('div'); d.className = cls; d.textContent = text; o.gain.append(d); setTimeout(() => d.remove(), 1000); while (o.gain.children.length > 5) o.gain.firstChild.remove() }
  // Project from the sign itself, never the player's aim. Keep the ticket
  // below the reticle and clear of silhouettes in either camera.
  function ticket(sign, camera, foes) {
    const width = innerWidth, height = innerHeight, pad = Math.min(width * .5, 12 + was.ticketWidth / 2)
    if (sign) v.set(sign.x, sign.y, sign.z).project(camera)
    if (!sign || v.z >= 1 || v.z <= -1) v.set(0, 0, 0)
    const x = Math.max(pad, Math.min(width - pad, width * (.5 + v.x * .5)))
    let bottom = v.y
    if (sign?.kind === 20 || sign?.kind === 28 || sign?.kind === 30) {
      const y = sign.kind === 30 ? sign.y - .34 : sign.base + 1.22
      v.set(sign.x, y, sign.z).project(camera)
      if (v.z < 1 && v.z > -1) bottom = v.y
    }
    // Reserve the bottom strip for vitals, ammunition and subtitles. Long
    // fittings and large text need more clearance than a simple buy prompt.
    const preferred = height * Math.max(.60, Math.min(.74, .54 - bottom * .5))
    const limit = height - was.ticketHeight - 128
    const y = Math.round(Math.min(preferred, Math.max(height / 2 + 25, limit)))
    let place = x
    for (const enemy of foes) {
      if (enemy.state === 0) continue
      v.set(enemy.x, enemy.y + 1.6 * enemy.size, enemy.z).project(camera)
      if (v.z >= 1 || v.z <= -1 || Math.abs(v.x) > 1.2 || height * (.5 - v.y * .5) > y + was.ticketHeight) continue
      const ex = width * (.5 + v.x * .5)
      v.set(enemy.x, enemy.y, enemy.z).project(camera)
      if (height * (.5 - v.y * .5) < y - 12 || Math.abs(ex - place) > pad + 32) continue
      place = ex > width * .5 ? pad : width - pad
    }
    const offset = `translate3d(${Math.round(place)}px,${y}px,0) translateX(-50%)`
    if (was.place !== offset) o.use.style.transform = was.place = offset
  }
  return {
    shout, fps: o.fps,
    // A line from the wireless. Off by a setting; the voice is still heard.
    clearSubtitle() { speech = 0; o.words.style.opacity = 0 },
    subtitle(name, text, time) { if (keep && !keep.settings.subs) return; o.words.innerHTML = `<b>${name}</b>${text}`; speech = time },
    reset() { o.letterAim.hidden=true; jumpFoe=jumpRound=-1; orders.reset(); activeUntil=lastSkill=0; o.proc.hidden=true; source = null; soundAt = heardAt = -9; area = ''; o.arrival.hidden = true; vital = createVitals(); danger.reset(); queue = []; mark = call = praise = speech = 0; lag = 1; for (const k of ['say', 'deed', 'words', 'gain']) o[k].innerHTML = ''; for (const k in was) delete was[k] },
    step({ dt, state, me, events, look, camera, view, words, foes, calm }) {
      const { me: now, world: w } = state, over = w.over > 0, arm = state.arms[now.slot], g = guns[arm.id] ?? guns[1], other = state.arms[1 - now.slot], left = w.spare[0]
      const mission = state.mission, run = runs[mission.mode]
      orders.step(state,look.yaw,words.swap,words.jump,words.gaff)
      const captions = keep?.settings.entries ?? 'behind'
      if (source && (w.clock - soundAt > 1.25 || captions === 'off')) source = null
      if (events.length && captions !== 'off' && w.clock - soundAt > 2.2) {
        let distance = 22
        for (const e of events) if (e.tag === 40 && noises[e.kind]) {
          const dx = e.x-now.x, dz = e.z-now.z, d = Math.hypot(dx,dz)
          if (d >= distance || (captions === 'behind' && dx*Math.sin(look.yaw) + dz*Math.cos(look.yaw) <= 0)) continue
          distance = d
          source = { x:e.x, z:e.z, kind:e.kind }
          soundAt = w.clock
        }
      }
      show('arrival', !!source)
      if (source) set('arrival', entranceCaption(source, now, look.yaw))
      for (const e of events) {
        if (e.tag === 101 && mastery[e.kind]) {
          if (w.clock >= activeUntil || lastSkill !== e.kind) {
            set('proc',mastery[e.kind])
            lastSkill=e.kind
          }
          activeUntil=w.clock+1.25
        }
        if (e.tag === 103) {
          if (e.b) pop(crewOf(e.kind).name+' · Tag recovered','upgrade')
          else if (e.a===2) pop('+2 marks','upgrade')
        }
        if (e.tag === 102 && e.kind===7) pop('Charged hook · '+e.value+' down','upgrade')
        if (e.tag === 102 && e.kind===6) pop(guns[e.value].name+' · Spare magazine','upgrade')
        if (e.tag === 102 && e.kind===1) pop(e.value===2 ? 'Dressings · +1 life' : 'Fuel secured','upgrade')
        if (e.tag === 102 && e.kind===2) pop('Signal sent · Reserves full','upgrade')
        if (e.tag === 102 && e.kind===3) pop('Signal +'+e.value+'s','upgrade')
        if (e.tag === 102 && e.kind===4) pop(e.a ? 'Joss · +'+e.a+' reserve' : 'Horn · Reload now','upgrade')
        if (e.tag === 102 && e.kind===5) pop((mission.legacy===2?'Dressings · Pulse ':'Signal pulse · ')+e.value+'/2','upgrade')
        if (e.tag===43 && mission.mode===3 && mission.legacy) pop(mission.legacy===1?'Valve open · 9s':g.reserve?'Deckhand · Gun refilled':'Hose cut','upgrade')
        if (e.tag === 46) { area = lastHeardArea(e.x,e.z); heardAt = w.clock }
        if (e.tag === 99) pop('✓ ' + mods[e.kind].name, 'upgrade')
        if (e.tag===30 && e.a===2 && jumpRound!==w.round && jumpHint(state,words,e.who)) {
          jumpFoe=e.who
          jumpSeed=state.foes[e.who].seed
          jumpRound=w.round
        }
        if (e.tag === 30 && e.a >= 0 && (mark < .16 || e.kind === 1)) { mark = .16; o.tick.className = e.kind === 1 ? 'head' : '' }
        if (e.tag === 31) { mark = .28; o.tick.className = 'kill' + (state.foes[e.who]?.lost & 16 ? ' head' : '') } if (e.tag === 50) danger.hit(e)
        if (e.tag===80 && mission.mode===DEAD_LETTERS)
          shout(e.value===1?'Two minutes':'Bell '+e.value+' / 3',e.value===1?'Chain kills for up to 4×':'Spare rounds delivered',1.6)
        else if (e.tag === 80 && mission.mode) shout('Wave '+e.value+' / 3',e.value===1 ? run.name : w.special===3 ? 'The Hush' : w.special===4 ? 'The Diver' : run.routes[mission.route-1]?.name,1.85)
        if (e.tag === 80 && !mission.mode) { const s = { 1: ['Blackout', 'Every lamp is out. Trust none you see'], 2: ['Big Water', 'Get above it'], 3: ['The Hush', 'They cannot see. Walk'], 4: ['The Diver', 'Cut her hose'] }[w.special]; shout(`<i>${e.value}</i>${s?.[0] ?? ''}`, s?.[1] ?? ['The sea is out', '', 'The water is coming up', 'Get above the water'][e.kind], 3.6) }
        if (e.tag === 81 && !mission.mode) shout('Slack water', e.value < 4 ? 'Mend, buy, open the way' : '', 2.6); if (e.tag===104) pop('+'+e.value+' pts'+(e.b ? ' · Double' : ''),e.b ? 'upgrade' : '')
        if (e.tag === 84 && mission.mode!==DEAD_LETTERS && e.value > 9) pop('+' + e.value, e.kind === 10 ? 'big' : ''); if (e.tag === 61) shout('Wave!', 'Off the mole', 2)
        if (e.tag === 45) shout('They know your way round', 'Turn, or take another road', 2.6); if (e.tag === 43 && !mission.mode) shout('Hose severed', 'Aim for the helmet', 1.6); if (e.tag === 83 && e.kind > 19) pop('Something washed up', 'big')
        if (e.tag === 86 && e.kind === 60) shout(leavings[e.value]?.[0] ?? '', leavings[e.value]?.[1] ?? '', 2.2); if (e.tag === 86 && e.kind === 61) shout(`The ${machines[e.value]?.part}`, `For ${machines[e.value]?.name}, ${machines[e.value]?.room}`, 3.4)
        if (e.tag === 89) shout(inks[e.kind - 1].name, inks[e.kind - 1].short, 2.8); if (e.tag === 91) shout(guns[e.kind].name, machines[e.kind].line, 3.4); if (e.tag === 92) shout(refits[e.kind], guns[e.kind].name, 3); if (e.tag === 93) shout('A page', `Read it: ${words.log}`, 3)
        if (e.tag === 96) { const s = { 1: ['A boat stands off', 'Flare gun, west end of the mole'], 2: ['Hold the landing', ''], 3: ['The boat is in', 'Go!'] }[e.kind]; if (s) shout(...s, 3.4) }
        if (e.tag === 98) { if (e.kind >= 100) shout(oaths[e.kind - 100].name, oaths[e.kind - 100].line, 3.4); else { const d = keep?.deed(e.kind); if (d) queue.push(d) } }
        if (e.tag === 94) { const s = { 1: ['Hold the hall', 'Twelve seconds'], 3: ['The tower key', ''], 21: ['One chain gone', ''], 22: ['Hold the reef', 'One minute'], 28: ['The bell is up', 'Room for a fifth tattoo'], 30: ['The Long Tide', 'Aim the light. Stay in the court'], 33: ['Edda', 'She cannot be killed'], 34: ['Ring the bell', 'East of the tower'], 36: ['The watch goes on', ''] }[e.kind] ?? (e.kind > 10 && e.kind < 17 ? [steps[e.kind - 11].title, 'Done'] : null); if (s) shout(...s, 3.2) }
        if (e.tag === 5) learnt(1); if (e.tag === 1) learnt(2); if (e.tag === 86 || e.tag === 87) learnt(3); if (e.tag === 66 && e.kind === 1) shout('Current', 'Traps, lift, tank and lamps', 3)
      }
      if (Math.hypot(me.vx, me.vz) > 3) learnt(0); if (Math.hypot(me.vx, me.vz) > 5.6) learnt(4)
      if (was.over !== over) root.classList.toggle('over', was.over = over)
      show('proc',activeUntil>w.clock && lastSkill===arm.id && arm.refit)
      const health = vital(now, dt, calm)
      if (was.hp !== health.hp) {
        hp.textContent = was.hp = health.hp
        o.health.setAttribute('aria-valuenow', health.hp)
      }
      if (was.max !== health.max) {
        cap.textContent = '/ ' + (was.max = health.max)
        o.health.setAttribute('aria-valuemax', health.max)
      }
      if (was.note !== health.note) change.textContent = was.note = health.note
      if (was.mode !== health.mode) o.health.className = was.mode = health.mode
      if (was.trail !== health.trail) bar.firstChild.style.transform = `scaleX(${was.trail = health.trail})`
      if (was.hpBar !== health.value) bar.lastChild.style.transform = `scaleX(${was.hpBar = health.value})`
      const radius = Math.round(Math.tan(now.spread) * innerHeight / (2 * Math.tan(camera.fov * Math.PI / 360)))
      if (was.radius !== radius) o.cross.style.setProperty('--radius', (was.radius = radius) + 'px')
      const cls = (now.target === 4 ? 'line on' : now.target === 3 ? 'head on' : now.target === 2 ? 'on' : '') +
        (me.aim > .6 && !view.body ? ' aim' : '') + (radius >= 17 ? ' wide' : '')
      if (o.cross.className !== cls) o.cross.className = cls
      const stopped = view.third > .5 && now.muzzle_blocked
      // The Lookout has a physical etched reticle when fully shouldered.
      const scoped = hasScope(arm.id) && !view.body && me.aim > .96
      show('cross', !stopped && !scoped); show('block', stopped)
      // The sight itself may be etched into the gun. Keep the envelope
      // separate so it also works through the Osprey scope.
      show('letterAim', mission.mode === DEAD_LETTERS && mission.inside && !stopped)
      mark = Math.max(0, mark - dt)
      if (was.mark !== mark) {
        was.mark = mark
        o.tick.style.opacity = Math.min(1, mark * 9)
        o.tick.style.setProperty('--out', (21 + Math.max(0, mark - .2) * 60).toFixed(1) + 'px')
      }
      // Where the night has got to.
      o.round.classList.toggle('long', w.round >= 100)
      set('round', w.phase === 3 ? '' : w.round ? String(w.round) : ''); set('tides', tideMark(w.tide, true) + [...w.next].map(t => tideMark(t)).join('') + `<span>${tideNames[w.tide]}</span>`)
      const slack = w.phase === 0
      if (w.remaining !== 1 || w.phase !== 1 || w.clock - heardAt > 3.5) area = ''
      const heard = area && keep?.settings.subs ? ' · Heard near ' + area : ''
      const tuning = mission.mode === 2 && mission.progress < mission.target || mission.mode === SIX_NAMES && mission.progress < mission.target*2
      const nearGoal = mission.mode && !w.remaining && (tuning || mission.post===1 || mission.post===2)
      set('left', mission.mode===DEAD_LETTERS ? (slack?'First bell':'Bell '+mission.stage+' / 3') : w.phase === 1 ? (nearGoal ? '' : w.remaining > 5 ? `${w.remaining}` : `${w.remaining} left${heard}`) : slack && w.round ? `<b>${Math.max(0, Math.ceil(w.phase_t))}</b> hold <kbd>${words.tide}</kbd>` : slack ? 'They are coming' : '')
      set('cash', String(now.salvage)); o.cash.classList.toggle('double', (left & 255) === 4)
      // In the hand, on the back, on the belt.
      const name = armName(arm), machine = g.machine, badge = fittedBadge(arm.mods)
      const reload = now.act !== 2 && !arm.mag && arm.reserve ? ` <kbd>${words.reload}</kbd>` : ''
      const lowStock=!mission.mode && !state.supply?.tracking && g.reserve && arm.reserve+arm.mag <= capacity(arm)
      const supplyKey=lowStock ? `<em><kbd>${words.log ?? 'Tab'}</kbd> Find ammo</em>` : ''
      const fitted = badge ? `<i>+ ${badge}</i>` : ''
      set('gun', !arm.id ? '' : machine ? `<b>${Math.floor(arm.mag)}</b><small>${name}</small><u><i style="width:${Math.round(Math.min(1, arm.charge) * 40) * 2.5}%"></i></u>` : `<b>${arm.mag}</b><span>${arm.reserve}</span><small>${name}${fitted}${reload}</small>`)
      const style = (!machine && arm.mag <= Math.ceil(capacity(arm) * .2) ? 'low' : '') + (badge ? ' fitted' : '')
      if (style !== o.gun.className) o.gun.className = style
      set('other', supplyKey + (supplyKey && other.id ? ' · ' : '') + (other.id ? `${other.refit ? refits[other.id] : guns[other.id].name}${guns[other.id].machine ? '' : ` ${other.mag + other.reserve}`}` : '')); set('belt', now.belts ? (now.belt === 1 ? `<kbd>${words.belt}</kbd>Line${now.line_cool > 0 ? ` ${Math.ceil(now.line_cool)}` : ''}` : `<kbd>${words.belt}</kbd>Tins ${now.tins}`) : ''); o.belt.classList.toggle('off', now.belt === 1 ? now.line_cool > 0 : !now.tins)
      set('inks', [...now.ink].filter(Boolean).map(i => inkMarks[i - 1]).join('')); set('luck', leftMarks[left & 255] ? `${leftMarks[left & 255]}<b>${Math.ceil((left >>> 8) / 60)}</b>` : ''); set('carry', now.carry ? 'Hands full' : '')
      set('streak', now.streak > 2 ? `<b>${now.streak}</b>${[...Array(8)].map((_, i) => `<i class="${i < now.streak % 8 || now.streak % 8 === 0 ? 'on' : ''}"></i>`).join('')}` : ''); if (now.streak > 2) o.streak.style.opacity = Math.min(1, now.streak_t)
      // What is in reach.
      const escape=now.held_by ? gripHint(state,words) : ''
      // The opening is short. An idle shop or trap can wait, but keep
      // showing progress when the player has already started a hold.
      const leap=jumpFoe>=0 && state.foes[jumpFoe].seed===jumpSeed ? jumpHint(state,words,jumpFoe) : ''
      if (!leap) jumpFoe=-1
      const sign = useFor(state), offer = !escape && (!leap || now.use_k>0) && offerOf(state, sign)
      show('use', offer && !(now.down > 0))
      if (offer && !(now.down > 0)) {
        const [what, why, cost] = offer, more = sub(state), verb = verbs[now.use_kind]
        const button = now.use_kind === 50 && now.use_id === 6 ? '' : '<span>Hold</span>'
        const icon = `<svg class="stamp" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${iconPath(sign?.sort)}"/></svg>`
        const details = hasDetails(state.me) && words.details ? `<div class="more"><samp>${words.details}</samp>Details</div>` : ''
        const action = now.use_kind === 28 ? fitting(arm, now.use_id, offer, words, sign) :
          `${button}<kbd>${words.use}</kbd>${verb ? verb + ' ' : ''}${what}${cost ? `<b>${cost}</b>` : ''}${why ? `<em>${why}</em>` : more ? `<small>${more}</small>` : ''}`
        const html = `<div class="offer">${icon}<div>${action}</div>${details}</div><u></u>`
        if (html !== was.use || was.window !== innerWidth || was.height !== innerHeight || was.text !== document.body.dataset.words) {
          set('use', html)
          o.use.className = why === 'Fitted' ? 'fitted' : why ? 'no' : ''
          was.ticketWidth = o.use.offsetWidth
          was.ticketHeight = o.use.offsetHeight
          was.window = innerWidth
          was.height = innerHeight
          was.text = document.body.dataset.words
        }
        ticket(sign, camera, foes)
        wide(o.use.lastChild, now.use_k)
      }
      // The three bars: her, the job in hand, the last seconds.
      const boss = w.boss ? state.foes[w.boss - 1] : null
      show('chief', boss)
      if (boss) {
        const k=boss.hp/boss.hp_max, title=w.phase===3?'Edda':'The Diver'
        lag=Math.max(k,lag-dt*.25)
        set('goal','')
        if (o.chief.firstChild.textContent!==title) o.chief.firstChild.textContent=title
        wide(o.chief.querySelector('i'), k)
        wide(o.chief.querySelector('em'), lag)
      } else lag=1
      const job = w.phase === 3 && w.quest_bits & 1 << 17 ? null : w.spare[5] === 1 ? ['Turbines', w.quest_t] : w.spare[5] === 2 ? [me.z > 17 && me.z < 28 ? 'The bell' : 'Get back to the reef', w.quest_t] : w.spare[5] === 3 ? [Math.hypot(me.x - 27, me.z - 3) < 17 ? 'The lamp' : 'Back to the light', w.quest_t / 180] : w.boat === 2 && !mission.mode ? [Math.hypot(me.x + 33, me.z - 28.5) < 20 ? 'The boat' : 'Back to the landing', 1 - w.boat_t / 75] : w.haul_at && w.haul_t > 0 && !w.haul_a ? ['The net', 1 - w.haul_t / 6] : null
      if (boss) {
        // Bell Hunt already has this information on the objective card.
        const line=o.chief.lastElementChild
        const weak=mission.mode || job ? null : diverOrder(state)
        if (line.hidden===!!weak) line.hidden=!weak
        if (weak && line.textContent!==weak.cue) line.textContent=weak.cue
      }
      show('task', job); if (job) { if (was.job !== job[0]) o.task.firstChild.textContent = was.job = job[0]; wide(o.task.querySelector('i'), job[1]) } show('down', now.down > 0 && !w.over); if (now.down > 0) { o.down.firstChild.textContent = 'Shoot one to stand up'; wide(o.down.querySelector('i'), now.down / 12) }
      call -= dt; o.say.style.opacity = call > 0 ? 1 : 0; speech -= dt; o.words.style.opacity = speech > 0 ? 1 : 0; praise -= dt; if (praise < -.4 && queue.length) { const d = queue.shift(); o.deed.innerHTML = `<b>${d.name}</b>${d.how}`; praise = 4 } o.deed.className = praise > 0 ? 'on' : ''
      const bonus = !mission.mode || !slack || !w.round || w.phase_t < 6 ? '' :
        w.round===1 && mission.mode!==3 && mission.mode!==SIX_NAMES && now.salvage>=500 ? 'Fit Fast Reload at the yard bench' :
        mission.mode===2 && tuning ? mission.legacy===1 ? 'Headshot kills inside the circle save two seconds' : 'Headshot kills inside the circle save a second' :
        mission.mode===1 && w.round===2 ? 'Sea gate open · Turn right for the landing' : ''
      const l = !mission.mode && lessons[keep?.taught ?? 9]
      show('lesson', escape || !offer && (leap || (l || bonus) && w.clock > 0 && call <= 0))
      if (escape || l || leap || bonus) set('lesson',escape || leap || bonus || l[1](words))
      danger.step(dt,now,foes,camera,look.yaw)
      // In slack water, once the basics are known, one line on what is worth doing next.
      if (!boss) set('goal', !mission.mode && slack && w.round && call < 0 && !offer ? goalOf(state, keep) : '')
    }
  }
}
// The next thing worth doing, in five words. The same order a good player would take.
export function goalOf(state, keep) {
  const m = state.me, w = state.world, r = w.round, s = m.salvage, part = [5, 6, 7, 8, 9, 10].find(id => m.parts & 1 << id - 5)
  if (w.quest === 5 && r >= 10) return 'Tam is waiting. Open the hut'; if (w.quest === 6 && r >= 11) return 'Light the lamp'; if (w.boat === 1) return `${boat}Leave, or stay`
  if (r === 1 && !w.open) {
    const arm = state.arms[m.slot]
    const rifle = modernNight(w) ? 23 : 20
    if (arm.id !== rifle && !state.arms[1].id && s >= guns[rifle].price) return guns[rifle].name + ' by the generator gate'
    if (acceptsMod(arm.id, EXTENDED) && !(arm.mods & EXTENDED) && s >= prices.mod[EXTENDED]) return 'Extended mags on the east wall'
    if (arm.mods & EXTENDED && !(arm.mods & RAPID) && s >= prices.mod[RAPID]) return 'Rapid fire on the east wall'
    if (s >= 750) return 'Open the Boathouse'
    if (s >= guns[13].price && !state.arms[1].id && state.arms[0].id === 1) return 'Signal .45 by the generator gate'
    return 'Mend the shutter'
  }
  if (!w.power && r > 1) return w.open & 2 ? 'Start the turbines' : 'The hall has power'; if (part && s >= 1500) return `Build ${guns[part].name}`; if (w.tank >= 1 && s >= 4000) return 'Refit in the Ice Cellar'
  if (r > 8 && ![...m.ink].includes(1) && s >= 500 && !m.lifelines) return 'Buy a life in the yard'; if (![...m.ink].some(Boolean) && s >= 2000) return 'Get a tattoo'; if (w.quest === 3 && w.tide === 0) return 'The wreck is bare'; return ''
}
