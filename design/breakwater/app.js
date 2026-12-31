import { createViewport } from './stage.js'
import { button, element, pressed, showPanel, showMetrics } from './panel.js'
import { createNotebook } from './notebook.js'
import { liveBridge } from './live.js'
import { icon } from './icons.js'
import { cameraHome, clips, defaults, enemies, frames, isModel, limits, names, options, readURL, subjects, title, update, viewURL, weapons } from './review.js'
import { locations } from './island.js'
import { guns } from '../../breakwater/data/guns.js'
import { kin } from '../../breakwater/data/kin.js'
import { mods } from '../../breakwater/data/shop.js'

const el = id => document.getElementById(id)
for (const b of document.querySelectorAll('[data-icon]')) b.prepend(icon(b.dataset.icon))
const surface = el('surface'), frame = el('game'), viewport = createViewport(el('view'), frame)
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))
let v = defaults, stage, pin, selected, toastTimer, live, pending, generation = 0
let last = performance.now(), tick = 0, sliding = false
const past = []
function toast(text) {
  el('toast').textContent = text
  el('toast').hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { el('toast').hidden = true }, 3800)
}
async function copy(text, message = 'Copied to clipboard') {
  try { await navigator.clipboard.writeText(text); toast(message) }
  catch { window.prompt('Copy this text', text) }
}
function saveFile(name, url) {
  const a = element('a')
  a.download = name
  a.href = url
  a.click()
}
const reviewURL = () => viewURL({ ...v, playing: false }, pin, location.href)
const duration = () => stage?.duration?.(v) ?? 0
const name = () => title(v, locations)
function state() {
  return { game: 'breakwater', ...v, title: name(), pin, selected, duration: duration(),
    metrics: stage?.metrics(), notes: book.count(), url: reviewURL() }
}
function commit() {
  if (!stage) return
  const link = viewURL(v, pin, location.href)
  if (location.href !== link) history.replaceState(null, '', link)
  live?.share()
}
function remember(view = v) {
  past.push({ ...view })
  if (past.length > 80) past.shift()
  el('undo').disabled = false
}
function mark(point, hit) {
  if (pin?.aspect && !point) viewport.resize()
  pin = point
  selected = hit
  el('pin').hidden = !pin
  const box = el('picked')
  box.hidden = !pin || book.visible()
  if (pin) {
    const { x, y } = pin
    const bounds = el('bounds')
    const left = bounds.offsetLeft + x*bounds.clientWidth, top = bounds.offsetTop + y*bounds.clientHeight
    el('pin').style.left = left + 'px'
    el('pin').style.top = top + 'px'
    el('part').textContent = hit?.part ?? 'Frame pin'
    el('source').textContent = [hit?.material, hit?.joint != null ? 'Joint ' + hit.joint : '', hit?.position, hit?.source, hit?.pose].filter(Boolean).join(' · ')
    const w = el('stage').clientWidth, h = el('stage').clientHeight
    box.style.left = clamp(left + (left > w*.57 ? -box.offsetWidth - 15 : 15), 6, w - box.offsetWidth - 6) + 'px'
    box.style.top = clamp(top - 22, 6, h - box.offsetHeight - 6) + 'px'
  }
  book.target()
}
function inspect(x, y, aspect = el('bounds').clientWidth / el('bounds').clientHeight) {
  if (x == null && y == null) return selected ?? { part:'No part selected', pin }
  if (![x, y].every(n => Number.isFinite(n) && n >= 0 && n <= 1)) throw Error('Expected normalized x and y coordinates')
  pause()
  const hit = stage.inspect(x, y)
  mark({ x, y, aspect }, hit)
  commit()
  return hit ?? { part:'Frame pin', pin }
}
function refreshTransport() {
  const total = duration(), model = isModel(v)
  if (book.visible()) book.target()
  el('clock').value = v.time.toFixed(2) + (model ? ' / ' + total.toFixed(2) : '') + ' s'
  if (model) {
    el('time').value = v.time
    el('stepcount').textContent = 'Frame ' + frames(v.time) + ' / ' + Math.round(total * 60)
  }
  el('zoomvalue').textContent = Math.round(v.zoom*100) + '%'
}
function draw(dt = 0) {
  if (!stage) return
  stage.pose(v, dt)
  refreshTransport()
  if (!dt || ++tick % 10 === 0) showMetrics(el('metrics'), stage.metrics())
}
function playback() {
  const play = el('play'), active = v.subject === 'play' && v.playing
  play.ariaLabel = v.playing ? 'Pause' : 'Play'
  play.title = play.ariaLabel + ' (Space)'
  play.replaceChildren(icon(v.playing ? 'pause' : 'play'))
  surface.hidden = active
  el('zoom').hidden = active
  el('home').hidden = active
  for (const b of el('clips').children) pressed(b, b.dataset.name === v.clip)
  el('time').max = Math.max(0, duration() - .001)
  if (![...el('speed').options].some(o => +o.value === v.speed)) el('speed').add(new Option(v.speed + '×', v.speed))
  el('speed').value = v.speed
  book.target()
}
function sync() {
  document.body.dataset.subject = v.subject
  const model = isModel(v)
  const items = (v.subject === 'weapon' || v.subject === 'play') ? weapons : v.subject === 'zombie' ? enemies : Object.keys(locations)
  const index = items.indexOf(v.subject === 'map' ? v.location : v.subject === 'zombie' ? v.enemy : v.gun)
  el('kind').textContent = (v.subject === 'map' ? 'Outpost 44' : names[v.subject]) + '   /   ' + String(index + 1).padStart(2, '0') + ' of ' + items.length
  el('item').textContent = name()
  document.title = name() + ' · Breakwater · Bloom Design'
  for (const b of el('subjects').children) pressed(b, b.dataset.name === v.subject)
  el('hint').textContent = v.subject === 'weapon' && v.grip === 'first' ? 'Scroll to zoom   ·   Click to inspect' : 'Drag to orbit   ·   Scroll to zoom   ·   Click to inspect'
  for (const id of ['tracks','time','sheet']) el(id).hidden = !model
  el('previous').disabled = !model
  el('clips').replaceChildren()
  for (const clip of clips[v.subject]) {
    const b = button(clip, () => change({ clip, time:0, playing:true }, { transport:true }))
    b.dataset.name = clip
    if (clip === 'reload' && !guns[v.gun].reserve) { b.disabled = true; b.title = 'This weapon has no reserve magazine' }
    el('clips').append(b)
  }
  showPanel(el('controls'), v, change)
  el('undo').disabled = !past.length
  playback()
}
function fail(error) {
  el('loading').classList.add('error')
  el('loading').hidden = el('retry').hidden = false
  el('status').textContent = error.message
  console.error(error)
  live?.error(error)
}
async function load(next, point) {
  const token = ++generation
  stage?.sleep?.()
  stage = undefined
  v = next
  mark(null, null)
  delete document.documentElement.dataset.ready
  el('loading').classList.remove('error')
  el('retry').hidden = true
  el('loading').hidden = false
  el('status').textContent = 'Loading ' + name() + '…'
  document.body.dataset.subject = v.subject
  for (const b of el('subjects').children) pressed(b, b.dataset.name === v.subject)
  const fresh = await viewport.load(v)
  if (token !== generation) return
  stage = fresh
  if (isModel(v)) v.time = Math.min(v.time, duration() - .001)
  viewport.resize(point?.aspect)
  sync()
  draw()
  if (point) inspect(point.x, point.y, point.aspect)
  last = performance.now()
  el('loading').hidden = true
  document.documentElement.dataset.ready = v.subject
  commit()
  return state()
}
function change(patch, opts = {}) {
  const next = update(v, patch, locations)
  if (next.subject === 'play' && v.subject !== 'play') next.time = 0
  if (v.subject === 'play' && ['mods','refit','power','open'].some(k => v[k] !== next[k])) next.time = 0
  if (!opts.undo && !opts.transport && !sliding) remember()
  sliding = !!opts.slide
  if (next.subject !== v.subject || !stage) {
    if (patch.playing === undefined && matchMedia('(prefers-reduced-motion: reduce)').matches) next.playing = false
    pending = load(next, opts.point).catch(fail)
    return pending
  }
  v = next
  if (isModel(v)) v.time = Math.min(v.time, duration() - .001)
  if (!opts.keepPin) mark(null, null)
  if (opts.transport) playback()
  else if (!opts.slide && !opts.end) sync()
  if (opts.point) viewport.resize(opts.point.aspect)
  if (opts.reset) stage.reset?.(v)
  draw(opts.dt)
  if (opts.point) inspect(opts.point.x, opts.point.y, opts.point.aspect)
  if (!opts.slide) commit()
  return state()
}
function undo() {
  if (!past.length) throw Error('Nothing to undo')
  return change(past.pop(), { undo:true })
}
function pause() {
  if (v.playing) change({ playing:false }, { transport:true, keepPin:true })
}
function step(dir) {
  if (!stage || (!isModel(v) && dir < 0)) return
  const time = Math.max(0, (frames(v.time) + dir) / 60)
  change({ time, playing:false }, { transport:true, dt:isModel(v) ? 0 : 1/60 })
}
function animate(now) {
  const dt = Math.min(.1, Math.max(0, (now - last) / 1000))
  last = now
  if (stage && v.playing && !document.hidden) {
    const delta = dt * v.speed
    v.time = (v.time + delta) % (duration() || 86400)
    try { draw(delta) } catch (error) { v.playing = false; fail(error) }
  }
  requestAnimationFrame(animate)
}

const pausedLink = () => copy(reviewURL(), v.subject === 'play' ? 'Playtest setup copied. Save feedback to keep the frame.' : 'Frame link copied')
function take(width = 1200, marker = false) {
  const c = stage.capture(clamp(Math.round(width), 256, 1600))
  if (marker && pin) {
    const ctx = c.getContext('2d'), radius = c.width * .01
    ctx.beginPath()
    ctx.arc(c.width * pin.x, c.height * pin.y, radius, 0, 2 * Math.PI)
    ctx.fillStyle = '#ffab63'
    ctx.fill()
    ctx.strokeStyle = 'white'
    ctx.lineWidth = 2
    ctx.stroke()
  }
  return c
}
function sheet({ frames: requested = 8, clip = v.clip, azimuth = v.azimuth } = {}) {
  if (!isModel(v)) throw Error('Choose a weapon or zombie animation first')
  const test = update(v, { clip, azimuth }, locations)
  if (test.clip !== clip) throw Error('Unavailable animation')
  const n = clamp(Math.round(requested), 4, 16), columns = Math.min(n, 4)
  const c = element('canvas'), tile = 400, h = Math.round(tile*el('view').height/el('view').width)
  c.width = columns * tile
  c.height = Math.ceil(n/columns)*(h+30)
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#111315'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.font = '13px monospace'
  ctx.fillStyle = '#e9edef'
  const length = stage.duration(test)
  try {
    for (let i = 0; i < n; i++) {
      test.time = i * length / n
      stage.pose(test)
      const x = i%columns*tile, y = Math.floor(i/columns)*(h+30)
      ctx.drawImage(el('view'),x,y,tile-1,h)
      ctx.fillText(name() + ' / ' + clip + '   ' + test.time.toFixed(3) + 's', x+10, y+h+20)
    }
    return c
  } finally { draw(); last = performance.now() }
}
const bytes = c => ({ image: c.toDataURL('image/png').split(',')[1], width:c.width, height:c.height })
const book = createNotebook({
  state, pause, copy, toast, snapshot: () => stage.snapshot?.(), capture: () => take(1100,true), saveFile, share: commit,
  show: () => mark(pin, selected), clear: () => el('clear').click(),
  restore: note => change({ ...note.view, playing:false }, { point:note.pin })
})
for (const key of subjects) {
  const b = button(names[key], () => {
    if (v.subject === key) return
    book.close()
    change({ subject:key })
  })
  b.dataset.name = key
  b.prepend(icon(key === 'play' ? 'playtest' : key))
  el('subjects').append(b)
}
for (const n of [.1,.25,.5,1,1.5,2]) el('speed').add(new Option(n + '×',n))
el('speed').onchange = () => change({ speed:+el('speed').value }, { transport:true, keepPin:true })
el('time').oninput = () => change({ time:+el('time').value, playing:false }, { transport:true })
el('previous').onclick = () => step(-1)
el('next').onclick = () => step(1)
// Keep a click on Pause from blurring the iframe and toggling twice.
el('play').onpointerdown = e => { if (v.subject === 'play' && v.playing) e.preventDefault() }
el('play').onclick = () => {
  change({ playing:!v.playing }, { transport:true })
  if (stage && v.subject === 'play' && v.playing) frame.contentWindow.focus()
}
el('reset').onclick = () => change({ time:0 }, { transport:true, reset:true })
el('home').onclick = () => change(cameraHome)
el('copy').onclick = pausedLink
el('undo').onclick = undo
el('clear').onclick = () => { mark(null, null); draw(); commit() }
el('camera').onclick = () => saveFile('breakwater-' + v.subject + '.png', take(1600,true).toDataURL())
el('sheet').onclick = () => saveFile('breakwater-' + v.clip + '.png', sheet().toDataURL())
el('screen').onclick = async () => {
  if (document.fullscreenElement) await document.exitFullscreen()
  else {
    try { await document.documentElement.requestFullscreen() }
    catch { document.body.classList.toggle('compact') }
  }
}
el('retry').onclick = () => location.reload()
document.addEventListener('fullscreenchange', () => document.body.classList.toggle('compact', !!document.fullscreenElement))
frame.addEventListener('islandpause', () => { if (v.subject === 'play') pause() })
function zoom(scale) {
  if (!stage) return
  change({ zoom:clamp(v.zoom*scale,...limits.zoom) }, { transport:true })
}
el('out').onclick = () => zoom(1/1.2)
el('in').onclick = () => zoom(1.2)
el('zoomvalue').onclick = () => zoom(1/v.zoom)
surface.onwheel = e => { e.preventDefault(); zoom(Math.exp(-e.deltaY*.0012)) }
let drag
surface.onpointerdown = e => {
  if (!stage || e.button !== 0 || !e.isPrimary) return
  drag = { x:e.clientX, y:e.clientY, start:v }
  surface.setPointerCapture(e.pointerId)
}
surface.onpointermove = e => {
  if (!drag || !e.isPrimary) return
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y
  if (!drag.moved && Math.hypot(dx,dy) < 4) return
  drag.moved = true
  if (v.subject === 'weapon' && v.grip === 'first') return
  mark(null,null)
  v = { ...v, azimuth:(drag.start.azimuth - dx*.38)%360, elevation:clamp(drag.start.elevation + dy*.32, ...limits.elevation) }
  draw()
}
surface.onpointerup = e => {
  if (!drag || !e.isPrimary) return
  const rect = surface.getBoundingClientRect()
  if (!drag.moved) inspect(clamp((e.clientX-rect.left)/rect.width,0,1),clamp((e.clientY-rect.top)/rect.height,0,1))
  else { remember(drag.start); commit() }
  drag = null
}
surface.onpointercancel = () => { drag = null }
// Pointer selection should leave Space available to pause the new clip.
for (const bar of [el('subjects'), el('clips')]) bar.addEventListener('click', e => {
  if (e.detail) e.target.closest('button')?.blur()
})
addEventListener('keydown', e => {
  if (!stage || el('capture').open || e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return
  if (e.key === 'Escape') {
    if (book.visible()) book.close()
    else if (pin) el('clear').click()
    else if (v.subject === 'play') pause()
    else document.body.classList.remove('compact')
    return
  }
  if (e.code === 'Space' && e.target.tagName === 'BUTTON') return // Native keyboard activation
  const id = { Space:'play', Comma:'previous', Period:'next', KeyF:'home', KeyN:'comments' }[e.code]
  if (id) { e.preventDefault(); el(id).click() }
})
new ResizeObserver(() => {
  if (!stage) return
  viewport.resize(pin?.aspect)
  draw()
  if (pin) mark(pin,selected)
}).observe(el('stage'))
document.addEventListener('visibilitychange', () => {
  last = performance.now()
  if (document.hidden && v.subject === 'play') pause()
})

const commands = {
  view: a => change(a),
  breakwater_view: a => change(a),
  screenshot: a => ({ ...bytes(take(a.width, true)), view:state() }),
  contact_sheet: a => ({ ...bytes(sheet(a)), view:state() }),
  inspect: a => inspect(a.x,a.y),
  model: () => state(),
  measure: ({ clip = v.clip }) => {
    if (!isModel(v)) throw Error('Choose a weapon or zombie clip')
    const sample = update(v, { clip, playing:false }, locations)
    if (sample.clip !== clip) throw Error('Unavailable animation')
    const length = stage.duration(sample), samples = []
    try {
      for (let i = 0; i <= 12; i++) {
        sample.time = length * i / 12
        stage.pose(sample)
        samples.push({ at: +sample.time.toFixed(4), ...stage.metrics() })
      }
      return { subject:v.subject, clip, length, samples }
    } finally { draw(); last = performance.now() }
  },
  settings: () => ({ view:v, limits, options:{ ...options, location:locations, clip:clips[v.subject] },
    guns: weapons.map(id => [id, guns[id].name]), enemies: kin.map(k => k.name), mods: Object.entries(mods).map(([bit,m]) => [+bit,m.name]) }),
  feedback: a => book.get(a.id),
  undo
}
let initial = { view: { ...defaults, playing: !matchMedia('(prefers-reduced-motion: reduce)').matches } }
try {
  const start = readURL(location.href, locations)
  if (start.view.subject !== 'play' && !new URL(location.href).searchParams.has('playing')) start.view.playing = initial.view.playing
  initial = start
} catch { toast('Invalid review link. Opened the Picket.') }
pending = load(initial.view, initial.pin).catch(fail)
live = liveBridge({ state, toast, commit, async command(name, args) {
  await pending
  if (!stage) throw Error(el('status').textContent)
  if (!Object.hasOwn(commands,name)) throw Error('Unsupported Breakwater command ' + name)
  return commands[name](args)
} })
requestAnimationFrame(animate)
