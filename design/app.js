import { createStage, lineup, shows, subjects } from './stage.js'
import { clips } from './motion.js'
import { casting, mapNames } from './casting.js'
import { createSound } from './sound.js'
import { startForge } from './forge.js'
import { takeControls } from './controls.js'
import { createHud } from './hud.js'
import { compileStudio } from '../afterglow/studio/generate.js'
const el = id => document.getElementById(id), post = (path, data) => fetch('/api/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }).then(async r => { const d = await r.json(); if (!r.ok) throw Error(d.error); return d })
const sound = createSound(); let opened; const loaded = new Promise(r => { opened = r })
let tab = 0, stage, schema, doc, toastTimer
const toast = text => { el('toast').textContent = text; el('toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { el('toast').hidden = true }, 4500) }
const report = error => { console.error(error); toast(String(error.message ?? error)); if (tab) post('tab', { id: tab, error: error.stack ?? String(error) }).catch(() => {}) }
addEventListener('error', e => report(e.error ?? Error(e.message))); addEventListener('unhandledrejection', e => report(e.reason))
const share = () => { if (tab && stage) { sessionStorage.view = JSON.stringify(stage.view); post('tab', { id: tab, state: { game: 'vigil', ...stage.state() } }).catch(() => {}) } }
const buttons = (box, list, choose) => list.map(name => { const b = document.createElement('button'); b.textContent = name; b.dataset.name = name; b.onclick = () => { b.blur(); choose(name); sync(); share() }; box.append(b); return b })
const tabs = buttons(el('subjects'), subjects, subject => go({ subject })), clipButtons = buttons(el('clips'), [...clips, 'reload'], clip => stage.set({ clip, playing: true }))
// Which enemy the foes view shows, and what it is doing.
for (const [id, label, list] of [['act', 'What the enemy does', shows], ['foe', 'Enemy', lineup]]) { const s = document.createElement('select'); s.id = id; s.ariaLabel = label; s.append(...list.map(x => new Option(x))); s.onchange = () => go({ [id]: s.value, time: 0, playing: true }).catch(() => {}); el('map').after(s) }
// Game subjects load their module the first time, so changing view can wait.
async function go(args) { if (['cast', 'map'].includes(args.subject ?? stage.view.subject)) toast('Loading from the game…'); try { await stage.prepare(args); el('toast').hidden = true; const s = stage.set(args); sync(); share(); return s } catch (e) { report(e); throw e } }
for (const [id, list, key] of [['who', casting.map(c => [c.label, c.id]), 'who'], ['map', mapNames.map(m => [m, m]), 'map']]) { for (const [label, value] of list) el(id).append(new Option(label, value)); el(id).onchange = e => go({ [key]: e.target.value }).catch(() => {}) }
let classButtons = []
function roster() { el('classes').replaceChildren(); classButtons = buttons(el('classes'), Object.keys(doc.classes), name => { post('class', { class: name, by: 'user' }).catch(report) }) }
function sync() {
  for (const b of classButtons) b.setAttribute('aria-pressed', b.dataset.name === doc.class)
  const v = stage.view; for (const b of tabs) b.setAttribute('aria-pressed', b.dataset.name === v.subject); for (const b of clipButtons) b.setAttribute('aria-pressed', b.dataset.name === v.clip)
  const has = stage.clipList(); for (const b of clipButtons) b.hidden = !has.includes(b.dataset.name)
  const game = ['cast', 'map', 'foes'].includes(v.subject); for (const box of el('settings').children) box.hidden = game && box.dataset.group !== 'light'
  el('who').value = v.who; el('map').value = v.map; el('foe').value = v.foe; el('act').value = v.act; el('foe').hidden = el('act').hidden = v.subject !== 'foes'; el('who').hidden = v.subject !== 'cast'; el('map').hidden = v.subject !== 'map'; el('classes').hidden = ['cast', 'map', 'foes'].includes(v.subject); el('clips').hidden = v.subject === 'map' || v.subject === 'foes'
  el('play').textContent = v.playing ? 'Pause' : 'Play'; el('overlay').value = v.overlay; el('speed').value = String(v.speed); el('time').max = stage.duration()
}
const hud = createHud(el('hud'), { onChoose: i => stage.play.choose(i) })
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
    try { const { subject, clip, ...v } = JSON.parse(sessionStorage.view); await stage.prepare({ subject, ...v }); stage.set({ subject, who: v.who, map: v.map, foe: v.foe, act: v.act }); stage.set({ clip }); stage.set({ ...v, focus: '' }) } catch { }
    new ResizeObserver(([r]) => { stage.resize(Math.max(1, r.contentRect.width), Math.max(1, r.contentRect.height)); stage.draw() }).observe(el('view').parentElement)
    stage.listen((events, doc) => { sound.hear(events, doc, { ...stage.play.state, aim: stage.input.aim }); hud.hear(events, stage.play.state) })
    sync(); share(); opened(); let last = performance.now(), choosing = false
    const frame = now => { requestAnimationFrame(frame); const dt = Math.min(.1, Math.max(0, now - last) / 1000); last = now; const upgrade = stage.view.subject === 'play' && !!stage.play.state.offer; if (upgrade !== choosing) { choosing = upgrade; controls.clear(); upgrade ? document.exitPointerLock?.() : controls.grab() }
      const pad = controls.sample(dt); if (upgrade) hud.pad(pad.edge); if (stage.view.subject === 'play' && stage.play.state.over && pad.edge & 1) again(); stage.tick(dt); sound.mute(stage.view.subject !== 'play' || !stage.view.playing); sound.score(stage.play.state, dt); stage.draw(); el('time').value = stage.view.time; const on = stage.view.subject === 'play'; el('hud').hidden = !on; if (on) hud.show(stage.play.state, { left: stage.play.left(), keys: controls.labels(), aim: stage.input.aim, project: stage.project }); el('clock').textContent = `${stage.view.time.toFixed(2)} / ${stage.duration().toFixed(2)} s` }
    requestAnimationFrame(frame)
  } catch (error) { report(error) }
})
events.onerror = () => { el('link').textContent = 'Reconnecting…' }
events.addEventListener('design', e => { const d = JSON.parse(e.data); doc = d.doc; if (!stage) return loaded.then(() => stage.rebuild(doc)).then(() => { fill(); sync(); share() }, report); stage.rebuild(doc).then(() => { sync(); share() }, report); fill(d.changes); if (d.by === 'agent') toast(d.chosen ? `Agent selected the ${d.class}` : 'Agent changed ' + (d.changes.map(c => c.path).join(', ') || 'a setting back')) })
events.addEventListener('source', e => { const files = JSON.parse(e.data).files.filter(f => !f.startsWith('breakwater/') && !f.startsWith('design/breakwater/')); if (!files.length) return; if (files.every(f => f.endsWith('.blood'))) return toast('Blood source changed. Rebuild to see it.'); if (files.some(f => /^(design\/.*\.(js|css|html)|.*\.wasm)$/.test(f) && !/server|mcp/.test(f))) { share(); setTimeout(() => location.reload(), 60) } })
events.addEventListener('command', async e => { const { id, command, args } = JSON.parse(e.data); try { await loaded; await stage.settled(); if (!commands[command]) throw Error('Unknown command ' + command); await post('reply', { id, result: await commands[command](args) }) } catch (error) { post('reply', { id, error: error.message }) } share() })
const canvas = el('view'); let drag
const controls = takeControls(canvas, { stage: () => stage, live: () => stage?.view.subject === 'play' && !stage.play.state.offer && !stage.play.state.over })
// In the studio a finished run starts over on a click, a key or the pad.
const again = () => { const { over, clip } = stage.play.state; if (over && clip) { stage.play.reset(); controls.clear() } }
addEventListener('keydown', e => { if (stage?.view.subject === 'play') { sound.wake(); if (stage.play.state.over && !e.repeat && ['Enter', 'Space'].includes(e.code)) again() } })
canvas.onpointerdown = e => { if (controls.aiming()) return; if (stage?.view.subject === 'play' && !e.altKey) { sound.wake(); if (stage.play.state.over) again(); stage.view.playing = true; sync(); controls.grab(); return } drag = { x: e.clientX, y: e.clientY, moved: 0 }; canvas.setPointerCapture(e.pointerId) }
canvas.onpointermove = e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.moved += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY; stage.orbit(dx, dy) }
canvas.onpointerup = e => { if (drag && drag.moved < 5) { const r = canvas.getBoundingClientRect(); show(stage.inspect({ x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height })) } drag = null; share() }
canvas.addEventListener('wheel', e => { e.preventDefault(); stage.zoom(Math.exp(e.deltaY * .001)) }, { passive: false })
el('play').onclick = () => { stage.view.playing = !stage.view.playing; sync(); share() }; el('time').oninput = e => { stage.view.playing = false; stage.view.time = Number(e.target.value); sync() }; el('time').onchange = share
el('speed').onchange = e => { stage.set({ speed: Number(e.target.value) }); share() }; el('overlay').onchange = e => { stage.set({ overlay: e.target.value }); share() }; el('undo').onclick = () => post('undo', { by: 'user' }).catch(report)
addEventListener('focus', () => { if (tab) post('tab', { id: tab, focus: true }).catch(() => {}) })
