// The Ashen Vigil as a game: pick a class, fight through seven stages, win or fall.
// It reads the same design file as the studio, so tuning there shows up here.
import { createStage } from './stage.js'
import { startForge } from './forge.js'
import { createSound } from './sound.js'
import { clockText, createHud, guide } from './hud.js'
import { takeControls } from './controls.js'
import { resolve } from './schema.js'
import { boons, toNextRank } from './run.js'
import { addNight, helpLine, nightLine, readNights } from './nights.js'
import { deeds, defeatLine, endings, modifiers, secondWatch, secretLine, seedFor, steady, whyYouFell } from './campaign.js'
import { compileStudio } from '../afterglow/studio/generate.js'
import { profiles } from '../afterglow/preferences.js'
import { themes, vigil } from '../afterglow/themes.js'
import { worldCard } from '../afterglow/cards.js'
import { arrowKeys, directions, neighbour } from '../afterglow/navigate.js'
const el = id => document.getElementById(id), body = document.body
const today = () => new Date().toLocaleDateString('en-CA')
const extras = [{ id: 'watch', open: true, ...secondWatch }, ...modifiers.map(m => ({ ...m, open: true })), { id: 'tonight', open: true, name: "Tonight's vigil", line: 'One night, the same for everyone who plays today.' }, { id: 'steady', ...steady }, { id: 'slow', name: 'Longer warnings', line: 'Every blow is shown for a third longer.' }]
const list = key => (recall(key) ?? '').split(',').filter(Boolean), chalk = n => n > 40 ? `${n}` : ('||||/ '.repeat(Math.floor(n / 5)) + '|'.repeat(n % 5)).trim()
// Whatever the browser kept may be damaged, so a count is always a whole number in reach.
const count = key => { const n = Math.floor(Number(recall(key))); return n > 0 ? Math.min(999, n) : 0 }
// The best score on one day's shared night.
const dayBest = day => { const [when, score] = (recall('tonight') ?? '').split(':'); return when === day && Number(score) > 0 ? Math.floor(Number(score)) : 0 }
function tonight() { const on = recall('won') ? list('extras') : list('extras').filter(id => ['steady', 'slow'].includes(id)); return { watch: on.includes('watch') ? 2 : 1, mods: modifiers.map(m => m.id).filter(id => on.includes(id)), steady: on.includes('steady'), slow: on.includes('slow'), falls: count('falls'), nights: count('nights'), done: list('deeds'), seed: on.includes('tonight') ? seedFor(today()) : 0, dated: on.includes('tonight'), day: today(), vary: on.includes('tonight') || count('nights') > 0, owed: count('owed'), heard: heard(), gift: worn(chosen)?.gift ?? null, id: Date.now() } }
// How many nights each lesson was given on, so that nobody is told the same thing for ever.
function heard() { try { const o = JSON.parse(recall('heard') ?? '{}'); return o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).filter(([, n]) => Number.isInteger(n) && n > 0)) : {} } catch { return {} } }
const worn = name => deeds[name]?.find(d => d.id === recall('trim.' + name) && list('deeds').includes(d.id)), named = id => boons.find(b => b.id === id)?.name ?? ''
// The class in the edging the player earned and chose to wear.
const dress = name => { const doc = resolve(file, name), d = worn(name); return d ? { ...doc, palette: { ...doc.palette, trim: d.trim } } : doc }
const about = {
  warden: 'A balanced fighter. Wide sweeping cleaver and a rotary gun.',
  sexton: 'The heaviest armour. Slow, brutal glaive thrusts and a mortar that clears groups.',
  vesper: 'Fast and lightly armoured. Quick thrusts, and a long gun that hits hard.',
  stoker: 'A brawler. A crushing furnace fist and the fastest gun.'
}
let storage; try { storage = window.localStorage } catch { }
const remember = (key, value) => { try { storage?.setItem('bloom.vigil.' + key, value) } catch { } }, recall = key => { try { return storage?.getItem('bloom.vigil.' + key) } catch { } }
// Sound, comfort and look speed follow the player's settings in the main menu.
const book = profiles(storage, matchMedia('(prefers-reduced-motion: reduce)').matches), cfg = book.active.settings
const sound = createSound(), hud = createHud(el('hud'), { taught: recall('lessons') === '2', onTaught: () => remember('lessons', '2'), onChoose: i => stage.play.choose(i) }), mode = () => body.dataset.view, playing = () => mode() === 'play'
let words, stage, file, foundry, chosen, best = Number(recall('best')) || 0, last = performance.now(), ready = false, casting = 0, choosing = false, over = 0, manned = false, eager = null, onward = false, dark = 0
const listen = () => { sound.volume(cfg.audio ? cfg.volume / 100 : 0); el('audio').title = cfg.audio ? 'Mute game sound' : 'Enable game sound'; el('audio').setAttribute('aria-pressed', String(cfg.audio)) }
const fail = error => { console.error(error); ready = false; el('poster').hidden = true; el('description').textContent = 'Could not load the Ashen Vigil. ' + (error.message ?? error); el('start').disabled = true }
const tally = p => `Stage ${p.stage} of ${p.stages}  ·  ${clockText(p.clock)}  ·  ${p.felled} destroyed  ·  ${p.score.toLocaleString('en-US')} points`
const controls = takeControls(el('world'), { stage: () => stage, live: () => playing() && !stage.play.state.offer && !stage.play.state.over, onLost: pause, onLock: on => { if (!on && !stage.play.state.offer && !stage.play.state.over) pause() }, look: () => ({ mouse: cfg.mouse / 100, stick: cfg.stickSpeed / 100, invert: cfg.invert, rumble: cfg.rumble && !cfg.steady }) })
function setMode(name) {
  body.dataset.view = name; const p = stage?.play.state ?? {}; el('menu').hidden = name === 'play'; controls.clear()
  if (name === 'end') { best = Math.max(best, p.score); remember('best', best) }
  const night = stage?.view.night ?? {}, met = p.tale?.deeds.filter(d => d.done).map(d => d.id) ?? []
  const won = name === 'end' && p.over === 'won', first = won && !recall('won'), took = name === 'intro' ? [] : (p.boons ?? []).map(named).filter(Boolean)
  if (name === 'end') { remember('deeds', [...new Set([...list('deeds'), ...met])].join()); if (won) { remember('won', 1); remember('owed', 0) } else { remember('falls', Math.min(999, count('falls') + 1)); remember('owed', Math.min(9, count('owed') + 1)) }
    remember('log', JSON.stringify(addNight(readNights(recall('log')), { id: night.id, day: night.day ?? today(), name: chosen, won, rank: p.rank, stage: p.stage, work: p.work, clock: p.clock, falls: p.retries, mark: p.tale.event?.mark, watch: p.tale.watch }))); if (night.dated && p.score > dayBest(night.day)) remember('tonight', `${night.day}:${p.score}`) }
  if (won) { const quick = Number(recall('time')) || Infinity; if (p.clock < quick) remember('time', p.clock) }
  const falls = count('falls'), close = endings[p.tale?.watch] ?? endings[1], put = (id, text, hide) => { el(id).textContent = text; el(id).hidden = hide ?? !text }, lost = name === 'end' && !won
  // After a morning won on the first watch, the next night offered is the harder one.
  onward = won && p.tale.watch === 1; const ways = [p.tale?.watch === 2 && secondWatch.name, ...modifiers.filter(m => night.mods?.includes(m.id)).map(m => m.name), night.steady && steady.name].filter(Boolean)
  body.dataset.result = name === 'end' ? won ? 'won' : 'lost' : ''; el('headline').textContent = { pause: 'Paused', end: won ? close.title : defeatLine(falls) }[name] ?? ''; put('rank', won && p.rank ? `Rank ${p.rank}` : '')
  el('description').textContent = { intro: about[chosen] + ' Seven lamps, one night, and something knocking.', pause: '', end: won ? `${close.line} ${p.tale.answered > 5 ? secretLine : ''}` : whyYouFell(p.last) }[name] ?? ''
  put('how', won ? toNextRank(p) : lost ? 'Standing up again keeps your upgrades and lowers your rank.' : '')
  put('stats', name === 'intro' || name === 'loading' ? '' : [tally(p), night.dated && `Tonight's best ${dayBest(night.day).toLocaleString('en-US')}`, lost && `Nights lost ${chalk(falls)}`, name === 'end' && ways.length && ways.join(', ')].filter(Boolean).join('  ·  '))
  put('news', first ? `New: ${secondWatch.name}. More are still on the road. Five ways to change the night are in the menu too.` : lost && count('nights') === 1 && !p.retries ? 'From the next night on, the hunts move about the minster and you choose the way.' : lost ? helpLine(count('owed')) : '')
  // The last few nights, for whoever wants to look back.
  const past = readNights(recall('log')); el('past').hidden = name !== 'intro' || !past.length; if (name !== 'intro') looking(false); el('nights').replaceChildren(...past.slice(0, 6).map(o => { const row = document.createElement('div'); row.append(...nightLine(o).map(t => { const s = document.createElement('span'); s.textContent = t; return s })); return row }))
  el('goals').hidden = name !== 'intro' && !won; showGoals(); el('vows').hidden = name !== 'intro'; for (const b of el('vows').children) { b.hidden = b.dataset.open && !recall('won'); b.setAttribute('aria-pressed', String(list('extras').includes(b.dataset.id))); if (b.dataset.id === 'tonight') { const top = dayBest(today()); b.textContent = `Tonight's vigil${top ? `  ·  best ${top.toLocaleString('en-US')}` : ''}` } }
  put('boons', took.length ? 'Upgrades: ' + took.join(', ') : '')
  el('start').textContent = { intro: ready ? 'Play solo' : 'Loading', pause: 'Resume', end: won ? onward ? 'Stand the Second Watch' : close.again : 'Stand up again' }[name] ?? ''; el('lobby').textContent = won ? close.rest : 'Leave run'
  // Twice felled by the Prior, the easier setting is one press away.
  el('ease').hidden = !(lost && p.stage === 7 && p.retries > 0 && !night.steady)
  el('title').hidden = el('classes').hidden = el('themes').hidden = name !== 'intro'; el('headline').hidden = name === 'intro'; el('restart').hidden = name !== 'pause' && name !== 'end' || won && !onward; el('restart').textContent = won ? close.again : lost ? 'New night' : 'Restart run'; el('lobby').hidden = name === 'intro'
  // The buttons are shown until the first night is under way, and after that when asked for.
  helping(name === 'intro' && !count('nights'))
  el('record').textContent = best ? 'Best ' + best.toLocaleString('en-US') + (Number(recall('time')) ? `  ·  Fastest win ${clockText(Number(recall('time')))}` : '') : 'Seven stages'
  if (name !== 'play') { document.exitPointerLock?.(); if (!choices().includes(document.activeElement)) el('start').focus({ preventScroll: true }) }
}
function looking(on) { el('nights').hidden = !on; el('past').setAttribute('aria-expanded', String(on)); el('past').textContent = on ? 'Hide nights' : 'Past nights'; if (on) helping(false) }
function helping(on) { if (on) looking(false); el('guide').hidden = !on; el('help').setAttribute('aria-expanded', String(on)); el('help').textContent = on ? 'Hide controls' : 'Controls' }
// Each goal met gives a colour of edging for the armour. Press it to wear it.
function showGoals() {
  const wearing = recall('trim.' + chosen), title = document.createElement('b'); title.textContent = 'Goals for the ' + chosen[0].toUpperCase() + chosen.slice(1) + '. Each opens a way to start.'
  el('goals').replaceChildren(title, ...(deeds[chosen] ?? []).map(d => {
    const ok = list('deeds').includes(d.id), o = document.createElement(ok ? 'button' : 'span'); o.textContent = ok ? `${d.line} Start with ${named(d.gift)}.` : d.line; if (!ok) { o.title = `Opens a start with ${named(d.gift)}`; return o }
    const on = wearing === d.id; o.type = 'button'; o.style.setProperty('--trim', d.trim); o.setAttribute('aria-pressed', String(on)); const what = on ? 'Go back to the usual edging and start with nothing.' : `Wear this edging and start with ${named(d.gift)}. The first lamp then deals no card.`; o.title = what; if (mode() === 'intro') o.onfocus = o.onpointerenter = () => { el('description').textContent = what }
    o.onclick = () => { remember('trim.' + chosen, on ? '' : d.id); if (mode() === 'intro') choose(chosen); else showGoals() }; return o
  }))
}
function pause() { if (playing()) { stage.view.playing = false; setMode('pause') } }
// In the menu the class stands in the world, turned to face the player.
function pose() { stage.play.reset(); stage.play.state.yaw = 0; stage.play.state.events.length = 0; Object.assign(stage.view, { playing: false, clip: 'idle', time: 0, azimuth: -25, elevation: 3, distance: 5, shoulder: innerWidth < innerHeight ? 0 : -1.5 }) }
function begin(fresh) {
  if (!ready || playing() || dark) return
  // The enemies are still being made ready behind the menu: go in as soon as they are.
  if (!manned) { eager = fresh ?? true; el('start').textContent = 'Opening the gates…'; return }
  if (fresh && fresh !== 'again') { stage.view.night = tonight(); remember('nights', Math.min(999, stage.view.night.nights + 1)) }
  Object.assign(stage.input, { charge: false, burst: false, slash: false, parry: false }); over = 0; if (fresh === 'again' && stage.play.retry()) { choosing = false; stage.view.azimuth = 180; stage.view.elevation = 12 } else if (fresh) { stage.play.reset(); choosing = false; stage.view.azimuth = 180; stage.view.elevation = 12 }
  Object.assign(stage.view, { playing: true, distance: 6.4, shoulder: innerWidth < innerHeight ? .8 : 1.6 }); sound.wake(); setMode('play'); document.activeElement?.blur(); if (!stage.play.state.offer) controls.grab(); last = performance.now()
}
// What the big button does: carry on, fight the same stage again, or start over.
const watching = on => remember('extras', [...list('extras').filter(id => id !== 'watch'), ...(on ? ['watch'] : [])].join())
const go = () => { if (mode() === 'end' && onward) watching(true); begin(mode() === 'pause' ? false : mode() === 'end' && stage.play.state.over === 'lost' ? 'again' : true) }
function lobby() { pose(); setMode('intro') }
// The last tenth is lighting the scene and drawing everything once.
const loading = (n, all) => { if (!ready) el('start').textContent = `Loading ${Math.floor(90 * n / Math.max(1, all))}%` }
// Opens the fight once everything in it has been drawn.
async function man() { const mine = casting; await stage.rest(); if (mine !== casting) return; manned = true; if (eager !== null) { const how = eager; eager = null; begin(how) } }
// The class is standing there: let the player in.
function open() { ready = true; el('start').disabled = false; lobby(); man() }
async function choose(name) {
  const mine = ++casting; manned = false; eager = null; chosen = name; remember('class', name); for (const b of el('classes').children) b.setAttribute('aria-pressed', String(b.dataset.name === name))
  ready = false; el('start').disabled = true; portrait(name); setMode('intro'); foundry?.open([name]); if (!stage) return
  try {
    // The new armour's shaders are built here too, never in the first fight.
    await stage.rebuild(dress(name)); if (mine === casting) open()
  } catch (error) { if (mine === casting) fail(error) }
}
const choices = () => playing() ? [] : [...el('menu').querySelectorAll('button')].filter(b => !b.disabled && b.getClientRects().length)
arrowKeys(choices)
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.1, Math.max(0, now - last) / 1000); last = now
  // While the cards are up the mouse is free and the fight's buttons are off.
  const upgrade = !!stage.play.state.offer; if (playing() && upgrade !== choosing) { choosing = upgrade; controls.clear(); upgrade ? document.exitPointerLock?.() : controls.grab() }
  const pad = controls.sample(dt), keys = controls.labels(); if (words !== keys && !playing()) { words = keys; el('guide').innerHTML = guide(keys); el('device').textContent = keys.pad ? 'Controller connected' : 'Keyboard and mouse. To use a controller, press any button on it.' }
  if (pad.edge & 512) playing() ? pause() : go()
  else if (mode() === 'pause' && pad.edge & 2) begin(false)
  else if (!playing() && pad.edge & 1) { const b = document.activeElement; b?.tagName === 'BUTTON' ? b.click() : el('start').click() }
  else if (!playing() && pad.edge & 0xf000) { const list = choices(), at = document.activeElement; (list.includes(at) ? neighbour(list, at, directions[31 - Math.clz32(pad.edge & 0xf000)]) : el('start')).focus() }
  if (playing() && upgrade) hud.pad(pad.edge)
  if (dark) return; stage.tick(dt); const p = stage.play.state
  if (mode() === 'intro') { stage.view.clip = 'idle'; stage.view.time = (stage.view.time + dt) % stage.duration() }
  sound.mute(!playing()); sound.score(p, dt); sound.whine(p, dt); if (playing()) hud.show(p, { left: stage.play.left(), keys, aim: stage.input.aim, project: stage.project })
  // Let the last blow land and the dead settle before the result comes up.
  if (playing() && p.over && (over += dt) > (p.over === 'won' ? 3 : .8)) { stage.view.playing = false; setMode('end') }
  if (ready || playing()) { stage.draw(); if (posed) unveil() }
}
for (const x of extras) { const b = document.createElement('button'); b.type = 'button'; b.dataset.id = x.id; if (x.open) b.dataset.open = 1; b.textContent = x.name; b.title = x.line; b.onfocus = b.onpointerenter = () => { el('description').textContent = x.line }; b.onclick = () => { const on = list('extras'); remember('extras', (on.includes(x.id) ? on.filter(id => id !== x.id) : [...on, x.id]).join()); b.setAttribute('aria-pressed', String(list('extras').includes(x.id))) }; el('vows').append(b) }
el('start').onclick = go; el('restart').onclick = () => begin(true); el('lobby').onclick = lobby; el('help').onclick = () => helping(el('guide').hidden); el('past').onclick = () => looking(el('nights').hidden)
el('ease').onclick = () => { remember('extras', [...new Set([...list('extras'), 'steady'])].join()); stage.view.night = { ...stage.view.night, steady: true, falls: count('falls') }; begin('again') }
// The browser can take the graphics away at any time. Stop the fight, say so, and
// carry on when it comes back; if it does not, a reload is the only way.
el('world').addEventListener('webglcontextlost', e => { e.preventDefault(); if (dark) return; pause(); el('description').textContent = 'The picture was lost. Getting it back…'; el('start').disabled = true; dark = setTimeout(() => { el('description').textContent = 'The picture did not come back. Load the page again to go on.'; el('start').disabled = false; el('start').textContent = 'Load again'; el('start').onclick = () => location.reload() }, 5000) })
el('world').addEventListener('webglcontextrestored', () => { clearTimeout(dark); dark = 0; el('start').onclick = go; el('start').disabled = !ready; if (mode() === 'pause') el('description').textContent = 'The picture is back.' })
el('audio').onclick = () => { cfg.audio = !cfg.audio; book.save(); listen() }
el('full').hidden = !document.fullscreenEnabled; el('full').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})
el('world').addEventListener('click', () => { if (playing() && !controls.aiming()) controls.grab() })
addEventListener('keydown', e => { if (e.code === 'Escape' && !e.repeat) pause() }); addEventListener('blur', pause); document.addEventListener('visibilitychange', () => { if (document.hidden) pause() })
const shakes = { charged: [40, .1, .5], onbeat: [35, .15, .5], vented: [160, .8, .5], loaded: [40, .3, .2], knock: [60, .25, 0], lamp: [160, .3, .2], elite: [260, .5, .3], thief: [120, .2, .6], letin: [500, .6, .2], woken: [160, .4, .4], doorshut: [400, 1, .4], pound: [600, .9, .3], tombcrack: [200, .8, .4], crash: [300, 1, .5], toll: [350, .5, .3], breach: [200, .6, .3], turned: [260, .2, .5], swept: [120, .8, .4], maimed: [70, .4, .5], kneel: [200, .3, .1], slab: [900, .3, .1], landed: [70, .55, .3], parried: [90, .9, .9], execute: [120, .5, .5], severed: [160, 1, .6], rammed: [80, .8, .3], wallhit: [60, .5, .3], guard: [80, .7, .4], blocked: [50, .2, .6], evaded: [70, .1, .6], howl: [200, .15, .3], won: [500, .6, .6], wounded: [130, .8, .5], burst: [260, 1, .8], charge: [60, .3, .3], slam: [120, .5, .2], locked: [90, .1, .6] }
function feel(events, doc) { for (const e of events) { const s = e.type === 'landed' && e.heavy ? [130, 1, .6] : e.type === 'shot' ? [45, doc.combat.slug > 2 ? .7 : .12, .35] : shakes[e.type]; if (s) controls.rumble(...s) } }
el('crest').setAttribute('d', vigil.emblem)
for (const t of [...themes, vigil]) { const card = worldCard(t, () => { if (t === vigil) return; cfg.theme = t.id; book.save(); location.assign('/') }); card.setAttribute('aria-pressed', String(t === vigil)); el('themes').append(card) }
// A picture of the class in the menu, taken by tools/poster.cjs, stands in for
// the world until the world can be drawn. No picture, no harm.
const poster = el('poster'); let posed = true
const portrait = name => { posed = true; const src = `/design/posters/${name}.jpg`; if (!poster.src.endsWith(src)) poster.src = src; poster.hidden = false; poster.style.opacity = 1 }
function unveil() { posed = false; poster.style.opacity = 0; setTimeout(() => { if (!posed) poster.hidden = true }, 600) }
async function run() {
  listen(); const design = fetch(new URL('./vigil.json', import.meta.url)).then(r => { if (!r.ok) throw Error('The design file is missing'); return r.json() }), making = startForge({ keep: true, onCast: loading, packs: ['grain', 'world', 'foes', 'suit'] }), compiled = compileStudio(); making.catch(() => {}); compiled.catch(() => {})
  // The menu works at once; only the big button waits.
  file = await design; chosen = Object.hasOwn(file.classes, recall('class') ?? '') ? recall('class') : file.class; portrait(chosen)
  for (const name of Object.keys(file.classes)) { const b = document.createElement('button'); b.type = 'button'; b.dataset.name = b.textContent = name; b.onclick = () => { if (name !== chosen) choose(name) }; el('classes').append(b); b.setAttribute('aria-pressed', String(name === chosen)) }
  words = controls.labels(); el('guide').innerHTML = guide(words); setMode('intro')
  foundry = await making; foundry.open([chosen]); const code = await compiled; let worn = chosen
  const built = await createStage(el('world'), code, dress(worn), foundry, { game: true }), size = () => built.resize(Math.max(1, innerWidth), Math.max(1, innerHeight)); size(); addEventListener('resize', size)
  built.listen((events, doc) => { for (const e of events) if (e.type === 'lesson' && e.id) { const all = heard(), night = built.view.night ?? {}; if ((all[e.id] ?? 0) === (night.heard?.[e.id] ?? 0)) remember('heard', JSON.stringify({ ...all, [e.id]: Math.min(9, (all[e.id] ?? 0) + 1) })) } sound.hear(events, doc, { ...stage.play.state, aim: stage.input.aim }); hud.hear(events, stage.play.state); feel(events, doc) }); built.view.calm = cfg.steady
  while (worn !== chosen) { worn = chosen; await built.rebuild(dress(worn)) } // someone chose while it loaded
  stage = built; stage.set({ subject: 'play', playing: false }); pose(); last = performance.now(); requestAnimationFrame(frame)
  // The sound device opens while the shaders are built elsewhere; the score is written behind the menu.
  const mine = casting, warmed = stage.warm(k => { if (mine === casting) el('start').textContent = `Loading ${90 + Math.floor(9 * k)}%` }); setTimeout(sound.prepare); await warmed; setTimeout(sound.compose, 600); if (mine === casting) open()
}
run().catch(fail)
