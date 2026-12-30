import { createStage, subjects } from './stage.js'
import { clips } from './motion.js'
import { casting, mapNames } from './casting.js'
import { createSound } from './sound.js'
import { startForge } from './forge.js'
import { compileStudio } from '../afterglow/studio/generate.js'
const el = id => document.getElementById(id), post = (path, data) => fetch('/api/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }).then(async r => { const d = await r.json(); if (!r.ok) throw Error(d.error); return d })
const sound = createSound(); let opened; const loaded = new Promise(r => { opened = r })
let tab = 0, stage, schema, doc, toastTimer
const toast = text => { el('toast').textContent = text; el('toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { el('toast').hidden = true }, 4500) }
const report = error => { console.error(error); toast(String(error.message ?? error)); if (tab) post('tab', { id: tab, error: error.stack ?? String(error) }).catch(() => {}) }
addEventListener('error', e => report(e.error ?? Error(e.message))); addEventListener('unhandledrejection', e => report(e.reason))
const share = () => { if (tab && stage) { sessionStorage.view = JSON.stringify(stage.view); post('tab', { id: tab, state: stage.state() }).catch(() => {}) } }
const buttons = (box, list, choose) => list.map(name => { const b = document.createElement('button'); b.textContent = name; b.dataset.name = name; b.onclick = () => { b.blur(); choose(name); sync(); share() }; box.append(b); return b })
const tabs = buttons(el('subjects'), subjects, subject => go({ subject })), clipButtons = buttons(el('clips'), [...clips, 'reload'], clip => stage.set({ clip, playing: true }))
// Game subjects load their module the first time, so changing view can wait.
async function go(args) { if (['cast', 'map'].includes(args.subject ?? stage.view.subject)) toast('Loading from the game…'); try { await stage.prepare(args); el('toast').hidden = true; const s = stage.set(args); sync(); share(); return s } catch (e) { report(e); throw e } }
for (const [id, list, key] of [['who', casting.map(c => [c.label, c.id]), 'who'], ['map', mapNames.map(m => [m, m]), 'map']]) { for (const [label, value] of list) el(id).append(new Option(label, value)); el(id).onchange = e => go({ [key]: e.target.value }).catch(() => {}) }
let classButtons = []
function roster() { el('classes').replaceChildren(); classButtons = buttons(el('classes'), Object.keys(doc.classes), name => { post('class', { class: name, by: 'user' }).catch(report) }) }
function sync() {
  for (const b of classButtons) b.setAttribute('aria-pressed', b.dataset.name === doc.class)
  const v = stage.view; for (const b of tabs) b.setAttribute('aria-pressed', b.dataset.name === v.subject); for (const b of clipButtons) b.setAttribute('aria-pressed', b.dataset.name === v.clip)
  const has = stage.clipList(); for (const b of clipButtons) b.hidden = !has.includes(b.dataset.name)
  const game = v.subject === 'cast' || v.subject === 'map'; for (const box of el('settings').children) box.hidden = game && box.dataset.group !== 'light'
  el('who').value = v.who; el('map').value = v.map; el('who').hidden = v.subject !== 'cast'; el('map').hidden = v.subject !== 'map'; el('classes').hidden = v.subject === 'cast' || v.subject === 'map'; el('clips').hidden = v.subject === 'map'
  el('play').textContent = v.playing ? 'Pause' : 'Play'; el('overlay').value = v.overlay; el('speed').value = String(v.speed); el('time').max = stage.duration()
}
let bannerTimer; function banner(title, line) { el('banner').replaceChildren(Object.assign(document.createElement('b'), { textContent: title }), Object.assign(document.createElement('span'), { textContent: line })); el('banner').classList.add('on'); clearTimeout(bannerTimer); bannerTimer = setTimeout(() => el('banner').classList.remove('on'), 2600) }
const rows = new Map(), pending = {}; let sending
function queue(path, value) { pending[path] = value; clearTimeout(sending); sending = setTimeout(() => { const patch = { ...pending }; for (const k in pending) delete pending[k]; post('change', { patch, by: 'user' }).catch(report) }, 60) }
function panel() {
  const groups = Map.groupBy(Object.entries(schema), ([p]) => p.split('.')[0]); el('settings').replaceChildren()
  for (const [group, list] of groups) {
    const box = document.createElement('details'), title = document.createElement('summary'); box.open = ['kit', 'body', 'blade'].includes(group); title.textContent = box.dataset.group = group; box.append(title)
    for (const [path, s] of list) {
      const row = document.createElement('label'), name = document.createElement('span'), input = document.createElement(s.type === 'choice' ? 'select' : 'input'), out = document.createElement('output')
      row.className = 'row'; row.title = s.about + (s.unit ? ` (${s.unit})` : ''); name.textContent = path.split('.')[1].replace(/([A-Z])/g, ' $1').toLowerCase(); if (s.type === 'choice') { for (const x of s.options) input.append(new Option(x)); row.classList.add('choice') } else input.type = s.type === 'color' ? 'color' : 'range'
      if (s.type === 'number') Object.assign(input, { min: s.min, max: s.max, step: (s.max - s.min) / 200 })
      input.oninput = () => { const v = s.type === 'number' ? Number(input.value) : input.value; out.textContent = v; queue(path, v) }
      row.append(name, input, out); box.append(row); rows.set(path, { row, input, out, box })
    }
    el('settings').append(box)
  }
  fill()
}
function fill(changes = []) { for (const [path, r] of rows) { const v = path.split('.').reduce((o, k) => o[k], doc); if (document.activeElement !== r.input || r.input.type === 'color') r.input.value = v; r.out.textContent = typeof v === 'number' ? Math.round(v * 1000) / 1000 : v; r.row.classList.toggle('changed', changes.some(c => c.path === path)) } for (const c of changes) rows.get(c.path).box.open = true }
const commands = { view: async a => { await stage.prepare(a); const s = stage.set(a); sync(); return s }, screenshot: a => stage.screenshot(a), contact_sheet: a => stage.sheet(a), inspect: a => { const s = stage.inspect(a); show(s); return s }, measure: a => stage.measure(a.clip), model: a => stage.model(a.subject), drive: a => { const s = stage.drive(a); sync(); return s } }
function show(s) {
  const box = el('picked'), b = document.createElement('b'), t = document.createElement('span'); b.textContent = s.part + (s.joint ? ` · ${s.joint}` : ''); t.textContent = s.source; box.replaceChildren(b, t); box.hidden = false
  const linked = Array.isArray(s.settings) ? s.settings : Object.keys(s.settings); for (const [path, r] of rows) r.row.classList.toggle('linked', linked.includes(path)); for (const p of linked) if (rows.has(p)) rows.get(p).box.open = true
}
const events = new EventSource('/api/events')
events.addEventListener('hello', async e => {
  const hello = JSON.parse(e.data); tab = hello.id; doc = hello.doc; schema = hello.schema; el('link').textContent = 'Live'
  if (stage) { await stage.rebuild(doc); fill(); sync(); return share() }
  try {
    stage = await createStage(el('view'), await compileStudio(), doc, await startForge()); panel(); roster()
    try { const { subject, clip, ...v } = JSON.parse(sessionStorage.view); await stage.prepare({ subject, ...v }); stage.set({ subject, who: v.who, map: v.map }); stage.set({ clip }); stage.set({ ...v, focus: '' }) } catch { }
    new ResizeObserver(([r]) => { stage.resize(Math.max(1, r.contentRect.width), Math.max(1, r.contentRect.height)); stage.draw() }).observe(el('view').parentElement)
    stage.listen((events, doc) => { sound.hear(events, doc); for (const e of events) { if (e.type === 'vesper') banner(`Vesper ${e.n}`, ['', 'The dead rise', 'Wicks among them: shoot them early', 'Bearers slam where the ring fills'][Math.min(3, e.n)] || ''); if (e.type === 'silence') banner('Silence', 'Armour mended') } })
    sync(); share(); opened(); let last = performance.now()
    const frame = now => { requestAnimationFrame(frame); const dt = Math.min(.1, (now - last) / 1000); last = now; if (held.has('mouse0')) stage.input.slash = true; stage.tick(dt); sound.mute(stage.view.subject !== 'play' || !stage.view.playing); stage.draw(); el('time').value = stage.view.time; const p = stage.play.state, on = stage.view.subject === 'play'; el('hud').hidden = !on; if (on) { for (const [id, k] of [['health', p.health / p.full], ['heat', p.heat], ['furnace', p.furnace]]) el(id).style.setProperty('--k', k); el('heat').classList.toggle('locked', p.locked); el('furnace').classList.toggle('ready', p.furnace >= 1); el('tally').textContent = `Vesper ${p.vesper} · ${p.score}${p.streak > 4 ? ` · ×${Math.min(8, 1 + Math.floor(p.streak / 5))}` : ''}` } el('clock').textContent = `${stage.view.time.toFixed(2)} / ${stage.duration().toFixed(2)} s` }
    requestAnimationFrame(frame)
  } catch (error) { report(error) }
})
events.onerror = () => { el('link').textContent = 'Reconnecting…' }
events.addEventListener('design', e => { const d = JSON.parse(e.data); doc = d.doc; if (!stage) return loaded.then(() => stage.rebuild(doc)).then(() => { fill(); sync(); share() }, report); stage.rebuild(doc).then(() => { sync(); share() }, report); fill(d.changes); if (d.by === 'agent') toast(d.chosen ? `Agent selected the ${d.class}` : 'Agent changed ' + (d.changes.map(c => c.path).join(', ') || 'a setting back')) })
events.addEventListener('source', e => { const { files } = JSON.parse(e.data); if (files.every(f => f.endsWith('.blood'))) return toast('Blood source changed. Rebuild to see it.'); if (files.some(f => /^(design\/.*\.(js|css|html)|.*\.wasm)$/.test(f) && !/server|mcp/.test(f))) { share(); setTimeout(() => location.reload(), 60) } })
events.addEventListener('command', async e => { const { id, command, args } = JSON.parse(e.data); try { await loaded; await stage.settled(); if (!commands[command]) throw Error('Unknown command ' + command); await post('reply', { id, result: await commands[command](args) }) } catch (error) { post('reply', { id, error: error.message }) } share() })
const canvas = el('view'); let drag
const held = new Set(), codes = { KeyW: [0, 1], KeyS: [0, -1], KeyA: [-1, 0], KeyD: [1, 0] }, typing = e => /^(INPUT|SELECT|BUTTON)$/.test(e.target.tagName)
function steer() { const i = stage.input; i.x = i.y = 0; for (const c of held) { i.x += codes[c]?.[0] ?? 0; i.y += codes[c]?.[1] ?? 0 } i.fire = held.has('KeyF') || held.has('mouse2') }
addEventListener('keydown', e => { if (!stage || stage.view.subject !== 'play' || typing(e) || e.metaKey || e.ctrlKey) return; sound.wake(); if (e.code === 'KeyE') stage.input.slash = true; if (['ShiftLeft', 'Space'].includes(e.code) && !e.repeat) { stage.input.charge = true; e.preventDefault() } if (e.code === 'KeyQ' && !e.repeat) stage.input.burst = true; held.add(e.code); steer() })
addEventListener('keyup', e => { held.delete(e.code); if (stage) steer() }); addEventListener('blur', () => { held.clear(); if (stage) steer() })
// In play the first click takes the mouse: left cuts, right fires, Esc lets go.
const aiming = () => document.pointerLockElement === canvas
canvas.oncontextmenu = e => { if (stage?.view.subject === 'play') e.preventDefault() }
addEventListener('mousemove', e => { if (aiming()) { stage.view.azimuth -= e.movementX * .13; stage.view.elevation = Math.min(38, Math.max(-8, stage.view.elevation + e.movementY * .08)) } })
addEventListener('mousedown', e => { if (aiming()) { held.add('mouse' + e.button); steer() } }); addEventListener('mouseup', e => { held.delete('mouse' + e.button); if (stage) steer() })
document.addEventListener('pointerlockchange', () => { held.clear(); if (stage) steer() })
canvas.onpointerdown = e => { if (aiming()) return; if (stage?.view.subject === 'play' && !e.altKey) { sound.wake(); stage.view.playing = true; sync(); canvas.requestPointerLock()?.catch?.(() => {}); return } drag = { x: e.clientX, y: e.clientY, moved: 0 }; canvas.setPointerCapture(e.pointerId) }
canvas.onpointermove = e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.moved += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY; stage.orbit(dx, dy) }
canvas.onpointerup = e => { if (drag && drag.moved < 5) { const r = canvas.getBoundingClientRect(); show(stage.inspect({ x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height })) } drag = null; share() }
canvas.addEventListener('wheel', e => { e.preventDefault(); stage.zoom(Math.exp(e.deltaY * .001)) }, { passive: false })
el('play').onclick = () => { stage.view.playing = !stage.view.playing; sync(); share() }; el('time').oninput = e => { stage.view.playing = false; stage.view.time = Number(e.target.value); sync() }; el('time').onchange = share
el('speed').onchange = e => { stage.set({ speed: Number(e.target.value) }); share() }; el('overlay').onchange = e => { stage.set({ overlay: e.target.value }); share() }; el('undo').onclick = () => post('undo', { by: 'user' }).catch(report)
addEventListener('focus', () => { if (tab) post('tab', { id: tab, focus: true }).catch(() => {}) })
