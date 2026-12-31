// Sound. Every sample is made in Blood while the page loads (blood/sound, in a
// worker); this file decides which is heard, from where, how loud and through
// which room. A blow from behind is always heard before it lands: its voice
// goes through the slower, truer kind of panning and is never dropped.
import { floors } from '../data/map.js'
import { createScore } from './score.js'
export const RATE = 32000
// name: [number in voices.blood, how many versions, arg]
export const bank = {
  shot1: [1, 3], shot2: [2, 2], shot3: [3, 2], shot4: [4, 4], shot5: [5, 1], shot6: [6, 2], shot7: [7, 1], shot8: [8, 2], shot9: [9, 1], shot10: [10, 1], shot11: [11, 3],
  shot13: [160, 3], shot14: [161, 2], shot15: [162, 2], shot16: [163, 2], shot17: [164, 4], shot18: [165, 2], shot19: [166, 2], shot20: [167, 3],
  shot21: [168, 3], shot22: [169, 4], shot23: [170, 3], shot24: [171, 3], shot25: [172, 4], shot26: [173, 3],
  ledge: [174, 3], sill: [175, 3], tide: [176, 3],
  feed: [177, 2], stagger: [178, 2], catch: [179, 2], settle: [180, 2], cinder: [181, 2], hurl: [182, 2],
  dry: [12, 2], round: [13, 3], clip: [14, 2], shut: [15, 2], bolt: [16, 2], draw: [17, 2], brass: [18, 3],
  swing: [20, 3], thud: [21, 4], skull: [22, 3], cut: [23, 3], body: [24, 3], tear: [25, 2], snap: [26, 2],
  moan: [30, 5], windup: [31, 4], run: [32, 4], die: [33, 3], breath: [34, 1], call: [35, 1], gurgle: [36, 2], scrape: [37, 1], net: [38, 1], swell: [39, 1], burst: [40, 1], knock: [41, 1], gasp: [42, 1],
  step: [50, 4], wade: [51, 4], plank: [52, 3], plate: [53, 2], land: [54, 1], slide: [55, 1], splash: [56, 2], leap: [57, 1],
  batter: [60, 3], board: [61, 2], nail: [62, 2], door: [63, 1], slam: [64, 1], spin: [65, 1], power: [66, 1], winch: [67, 1], strike: [68, 1], arc: [69, 1], stake: [70, 2], thunder: [71, 3], wave: [72, 1], draws: [73, 1],
  horn: [80, 1], slack: [81, 1], turn: [82, 1], dark: [83, 1], bell: [84, 1], deed: [85, 1],
  coin: [90, 3], buy: [91, 1], no: [92, 1], paper: [93, 1], part: [94, 1], ink: [95, 1], move: [96, 2], pick: [97, 1], left: [98, 1],
  hurt: [100, 3], heart: [101, 1], up: [102, 1], down: [103, 1], dit: [110, 1], dah: [111, 1], click: [112, 1],
  sea: [120, 1], wind: [121, 1], rain: [122, 1], roof: [123, 1], hum: [124, 1], static: [125, 1], reel: [126, 1],
  bow: [130, 1], keys: [131, 1], drum: [132, 2], hull: [133, 2], chain: [134, 2], choir: [135, 1], brassy: [136, 1], tick: [137, 2]
}
// Give every starter, entrance and attack cue one playable sample
// before spending time on variations, room responses or long ambience.
const first = new Set(['shot1', 'shot2', 'shot21', 'shot22', 'shot23', 'shot24', 'shot25', 'shot26', 'dry', 'round', 'shut', 'draw', 'swing', 'thud', 'skull', 'cut', 'body', 'windup', 'moan', 'ledge', 'sill', 'tide', 'step', 'hurt', 'coin', 'horn', 'sea', 'wind', 'move', 'pick'])
// rooms: the sound card's own rate, which the browser insists on for echoes.
export function jobs(rooms = RATE) {
  const list = []; for (const [name, [id, many, arg = 0]] of Object.entries(bank)) for (let k = 0; k < many; k++) list.push({ key: name + k, id, seed: id * 131 + k * 7 + 3, arg })
  for (let who = 0; who < 3; who++) for (let v = 0; v < 5; v++) for (const start of [0, 8, 16]) list.push({ key: `say${who}${v}${start}`, id: 150 + who, seed: 900 + v * 7 + start, arg: v + start })
  for (let r = 0; r < 3; r++) for (let side = 0; side < 2; side++) list.push({ key: `room${r}${side}`, id: 200, seed: 50 + r * 2 + side, arg: r, rate: rooms })
  const opening=[], variations=[], later=[]
  for (const job of list) {
    if (!first.has(job.key.slice(0,-1))) later.push(job)
    else if (job.key.endsWith('0')) opening.push(job)
    else variations.push(job)
  }
  return opening.concat(variations,later)
}
const zoneRoof = (x, z) => floors.find(f => x >= f.box[0] && x <= f.box[2] && z >= f.box[1] && z <= f.box[3])
// Which room a place sounds like: 0 open air, 1 a hall, 2 stone and ice.
export const roomOf = (x, z) => { const f = zoneRoof(x, z); return !f?.roof ? 0 : f.id === 'cellar' || f.id === 'cellarRamp' ? 2 : 1 }
export function createSound() {
  let ctx, g, level = .7, asked = false, hushed = 0, heart = 0, zone = -1, lately = new Map(), low = 1, talk = 0; const kept = new Map(), live = new Set(), beds = {}, feet = new Map(), throats = new Map(); let score
  const gain = (v, to) => { const n = ctx.createGain(); n.gain.value = v; n.connect(to); return n }, filter = (type, f, to, q = .7) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n }
  // Opening the sound device can take a quarter of a second, so it is done while loading and only woken by the first press.
  function prepare() {
    if (ctx) return; try { ctx = new AudioContext({ latencyHint: 'interactive' }) } catch { return }
    const out = gain(level, ctx.destination), cap = ctx.createDynamicsCompressor(); Object.assign(cap, {}); cap.threshold.value = -9; cap.knee.value = 6; cap.ratio.value = 12; cap.attack.value = .002; cap.release.value = .16; cap.connect(out)
    // Everything of the world goes through one filter: it shuts as you are hurt, and under water.
    const world = filter('lowpass', 20000, cap), own = gain(1, world), dead = gain(1, world), place = gain(.9, world), bed = gain(.8, world), music = gain(.55, cap), radio = gain(.9, cap), menu = gain(.6, cap)
    const send = gain(1, world), rooms = [0, 1, 2].map(() => { const c = ctx.createConvolver(), v = gain(0, send); c.normalize = true; c.connect(v); return { c, v } }), wet = ctx.createGain(); for (const r of rooms) wet.connect(r.c)
    gain(.30, wet); const ownWet = gain(.26, wet), deadWet = gain(.34, wet), placeWet = gain(.5, wet); own.connect(ownWet); dead.connect(deadWet); place.connect(placeWet)
    g = { out, cap, world, own, dead, place, bed, music, radio, menu, rooms }; score = createScore({ ctx, out: music, play: note })
  }
  function ask() {
    if (asked || typeof Worker === 'undefined') return; asked = true; const w = new Worker(new URL('./sound-worker.js', import.meta.url), { type: 'module' })
    w.onmessage = ({ data }) => { if (data.done) { w.terminate(); return } const b = ctx?.createBuffer(1, Math.max(1, data.wave.length), data.key.startsWith('room') ? ctx.sampleRate : RATE); if (!b) return; b.copyToChannel(data.wave, 0); kept.set(data.key, b)
      if (pending) flushShot()
      const r = /^room(\d)1$/.exec(data.key); if (r) { const a = kept.get(`room${r[1]}0`), n = Math.min(a.length, b.length), two = ctx.createBuffer(2, n, ctx.sampleRate); two.copyToChannel(a.getChannelData(0).subarray(0, n), 0); two.copyToChannel(data.wave.subarray(0, n), 1); g.rooms[+r[1]].c.buffer = two } }
    w.onerror = () => w.terminate(); w.postMessage({ url: new URL('../wasm/sound.wasm', import.meta.url).href, rate: RATE, jobs: jobs(ctx.sampleRate) })
  }
  const pickOf = name => {
    const n = bank[name]?.[1] ?? 1
    return kept.get(name + Math.floor(Math.random() * n)) ?? kept.get(name + '0')
  }
  // A sound with no place: the player's own, the menu, the radio.
  function play(name, { to = 'own', loud = 1, rate = 1, at = 0, vary = .05, buffer } = {}) {
    const b = buffer ?? pickOf(name); if (!b || ctx?.state !== 'running') return null; const s = ctx.createBufferSource(), v = gain(loud, typeof to === 'string' ? g[to] : to); s.buffer = b; s.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary); s.connect(v); s.start(ctx.currentTime + at); live.add(s); s.onended = () => { live.delete(s); v.disconnect() }; return { s, v }
  }
  // One that comes from somewhere. true: panned by ear shape, for what must be placed.
  function from(name, x, y, z, { to = 'dead', loud = 1, rate = 1, near = 2.4, sure = false, vary = .06, at = 0, range = 60 } = {}) {
    if (ctx?.state !== 'running' || !sure && live.size > 44) return null; const b = pickOf(name); if (!b) return null; const d = Math.hypot(x - ear.x, z - ear.z); if (d > range) return null
    const p = ctx.createPanner(), s = ctx.createBufferSource(), v = ctx.createGain(); p.panningModel = sure && d > .8 ? 'HRTF' : 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = near; p.rolloffFactor = 1.1; p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; v.gain.value = loud; s.buffer = b; s.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary)
    // Air takes the top off what is far away.
    const f = d > 9 ? filter('lowpass', Math.max(900, 15000 / (1 + (d / 14) ** 2)), v) : null; s.connect(f ?? v); v.connect(p); p.connect(g[to]); s.start(ctx.currentTime + at); live.add(s); s.onended = () => { live.delete(s); p.disconnect() }; return { s, v, p }
  }
  function note(name, { at, rate, loud, long, to }) { const b = pickOf(name); if (!b) return; const s = ctx.createBufferSource(), v = ctx.createGain(); s.buffer = b; s.playbackRate.value = rate; v.gain.setValueAtTime(loud, at); if (long) { v.gain.setValueAtTime(loud, at + long); v.gain.setTargetAtTime(0, at + long, .18) } s.connect(v); v.connect(to); s.start(at); if (long) s.stop(at + long + 1.2); s.onended = () => v.disconnect() }
  function bed(name, want, dt, { rate = 1, to = 'bed' } = {}) {
    let b = beds[name]; if (!b) { if (want < .01 || !kept.has(name + 0)) return; const s = ctx.createBufferSource(), v = gain(0, g[to]); s.buffer = kept.get(name + 0); s.loop = true; s.connect(v); s.start(); b = beds[name] = { s, v, at: 0 } }
    b.at += (want - b.at) * (1 - Math.exp(-dt * 2.2)); b.v.gain.value = b.at; b.s.playbackRate.value = rate; if (b.at < .003 && want < .01) { b.s.stop(); b.v.disconnect(); delete beds[name] }
  }
  // Not the same sound twice in this many seconds.
  const again = (key, gap) => { const t = ctx.currentTime; if (t - (lately.get(key) ?? -9) < gap) return false; lately.set(key, t); return true }
  // Loud things push the music and the weather down for a moment, so that they are loud.
  const duck = (depth, time) => { for (const n of [g.music, g.bed]) { const v = n.gain, base = n === g.music ? .55 : .8, t = ctx.currentTime; v.cancelScheduledValues(t); v.setValueAtTime(v.value, t); v.linearRampToValueAtTime(base * depth, t + .02); v.setTargetAtTime(base, t + .06, time) } }
  // Keep one pending ignition while Web Audio wakes or the worker
  // finishes the opening sample. Never replay a queue after a stall.
  let pending
  function reportShot(id) {
    return play('shot' + id, { loud: report[id] ?? .85, vary: id >= 21 ? .027 : .04 })
  }
  function waitForShot(id) {
    if (level > 0 && !hushed && id >= 21 && id <= 26) {
      pending = { id, until: performance.now() + 75, end: ctx.currentTime + .075 }
    }
  }
  function flushShot() {
    if (!pending) return
    if (hushed || level <= 0 || performance.now() > pending.until || ctx.currentTime > pending.end) {
      pending = null
    } else if (ctx.state === 'running' && kept.has('shot' + pending.id + '0')) {
      reportShot(pending.id)
      pending = null
    }
  }
  const ear = { x: 0, y: 0, z: 0 }, big = { 2: 1, 3: 1, 9: 1, 15: 1, 16: 1, 24: 1, 26: 1 }
  const report = {
    1: .9, 2: 1, 3: 1, 4: .62, 11: .8, 15: 1, 16: 1, 17: .67, 20: .72,
    21: .8, 22: .52, 23: .68, 24: .94, 25: .63, 26: .87
  }
  const ground = (x, z) => roomOf(x, z) === 1 && zoneRoof(x, z).id !== 'generator' ? 'plank' : zoneRoof(x, z)?.id === 'generator' ? 'plate' : 'step'
  // Delay the return from the target a little, never the trigger.
  // Cap travel time so distant hits still match the visible reaction.
  function travel(e) {
    return Math.min(.055, .013 + Math.hypot(e.x - ear.x, e.z - ear.z) / 343)
  }
  // Local workings stay with the weapon. Impacts come from the target.
  const refits = {
    21: { key: 'feed', loud: .15, at: .042 },
    22: { key: 'stagger', loud: .20, at: .014, spatial: true },
    23: { key: 'catch', loud: .14, at: .034 },
    24: { key: 'settle', loud: .17, at: .087 },
    25: { key: 'cinder', loud: .20, at: .015, spatial: true },
    26: { key: 'hurl', loud: .22, at: .053, spatial: true }
  }
  let accent
  function quietAccent() {
    if (accent && live.has(accent.s)) {
      const t = ctx.currentTime
      accent.v.gain.setTargetAtTime(0, t, .004)
      accent.s.stop(t + .018)
    }
    accent = null
  }
  function reward(e, calm) {
    const cue = refits[e.kind]
    if (!cue || ctx.currentTime - (lately.get('warning') ?? -9) < .25 || !again('refit', .34)) return
    const loud = cue.loud * (calm ? .6 : 1)
    accent = cue.spatial
      ? from(cue.key, e.x, e.y, e.z, { loud, near: 6, at: cue.at + travel(e), vary: .035 })
      : play(cue.key, { loud, at: cue.at, vary: .025 })
  }
  const hear = {
    1(e) {
      if (e.a) return
      const id = e.kind || 1
      pending = null
      if (!reportShot(id)) waitForShot(id)
      // Keep the suppressed report quiet in the mix as well as at source.
      if (id !== 22) duck(big[id] ? .35 : .6, big[id] ? .35 : .14)
      if (id === 2) play('bolt', { at: .34, loud: .5 })
      if (id >= 21 && id <= 26) {
        // One landing per casing. Short rapid bursts share the later
        // tinkles instead of scheduling a new audio source for each.
        if (id === 26) play('plank', { at: .51, rate: 1.36, loud: .11 })
        else if (again('case', .096)) {
          const pitch = id <= 22 ? 1.17 : id === 24 || id === 25 ? .83 : 1.03
          play('brass', { at: .49 + Math.random() * .12, rate: pitch, loud: id === 22 ? .085 : .135 })
        }
      } else if (id < 5 || id === 11 || id === 13 || id === 14 || id === 16 || id === 17 || id === 20) {
        play('brass', { at: .42 + Math.random() * .2, loud: .16 })
      }
    },
    2() { play('dry', { loud: .6 }) }, 3(e) { play(e.kind === 1 ? 'round' : e.kind === 2 ? 'shut' : e.kind === 5 ? 'clip' : 'draw', { loud: .5 }) }, 4() { play('draw', { loud: .45 }) }, 5() { play('swing', { loud: .5 }) },
    6(e) { if (e.kind === 9) from('thud', e.x, e.y, e.z); else play('shot5', { loud: .8 }) }, 7(e) { play('cut', { loud: 1 }); play('stake', { rate: .7, loud: .9 }); if (e.value > 0) from('tear', e.x, e.y, e.z, { loud: 1.2, sure: true }); duck(.3, .3) },
    8(e) { from('swell', e.x, e.y, e.z, { rate: 1.8, loud: .5 }) }, 9(e) { if (e.kind === 55) from('stake', e.x, e.y, e.z, { loud: .4 }); else play('leap', { loud: .6 }) }, 10(e) { if (e.kind === 1) { play('shot7', { loud: .9 }); duck(.35, .4) } }, 11(e) { from('stake', e.x, e.y, e.z, { to: 'place' }); if (e.value) from('splash', e.x, e.y, e.z, { loud: .5 }) },
    12(e) { if (again('arc', .09)) from('arc', e.x, e.y, e.z, { to: 'place', loud: e.kind ? 1.1 : .6, rate: 1 + Math.random() * .3 }) }, 13(e) { if (e.kind === 2) from('shot9', e.x, e.y, e.z, { loud: .5, rate: 1.3 }); else { play('shot9', { rate: e.kind ? .8 : 1.15, loud: 1 }); duck(.25, .5) } },
    14(e) { from('draws', e.x, e.y, e.z, { to: 'place', loud: 1.1, near: 5 }) }, 15(e) { from('burst', e.x, e.y, e.z, { to: 'place', loud: 1.3, rate: .75, near: 6 }); duck(.35, .4) }, 16(e) { from(e.kind ? 'splash' : 'shot3', e.x, e.y, e.z, { to: 'place', near: 5, rate: .85 }) }, 17(e) { from('burst', e.x, e.y, e.z, { to: 'place', near: 7, rate: .6, loud: 1.4 }); duck(.3, .5) }, 18() { play('swing', { rate: 1.4, loud: .6 }) }, 19() { play('winch', { rate: 2.4, loud: .3 }) }, 20() { play('part', { rate: 1.3, loud: .6 }) },
    30(e, f, modern) {
      if (!again('hit', .02)) return
      // A shell can hit the body before a head pellet. Let the
      // head strike speak once. Leave the longer rifle blast room.
      if (modern === 26 && e.kind !== 1) e = f.events.find(hit => hit.tag === 30 && hit.kind === 1) ?? e
      const at = modern ? travel(e) + (modern === 24 ? .018 : 0) : 0
      if (e.kind === 1) {
        from('skull', e.x, e.y, e.z, { loud: modern ? .51 : .8, near: 5, at })
        play('snap', { loud: modern ? .135 : .35, at })
      } else from('thud', e.x, e.y, e.z, { loud: modern ? .56 : .8, near: 4, at })
    },
    31(e, f, modern) {
      if (!again('fell', .05)) return
      const foe = f.state.foes[e.who], head = foe?.lost & 16
      // Watch posts both a hit and a fall on a lethal round. Keep the
      // single positioned hit, the voice and the body landing later.
      const hit = modern && f.events.some(o => o.tag === 30 && o.who === e.who)
      if (!hit) from(head ? 'skull' : e.kind === 2 || e.kind === 6 ? 'cut' : 'thud', e.x, e.y + 1, e.z,
        { loud: 1.1, near: 6, at: modern ? travel(e) : 0 })
      if (!head && again('die', .25)) from('die', e.x, e.y + 1.4, e.z,
        { loud: .7, rate: 1 / (foe?.size || 1), at: modern ? .087 : 0 })
      from('body', e.x, e.y, e.z, { at: .38 + Math.random() * .14, loud: .55 })
    },
    32(e) { if (again('tear', .06)) from('tear', e.x, e.y + 1, e.z, { loud: .8, near: 4 }) },
    // The one that matters: he is about to strike.
    33(e, f) { const foe = f.state.foes[e.who], kind = foe?.kind ?? 0, name = ['windup', 'gurgle', 'breath', 'scrape', 'net', 'swell', 'windup', 'gasp'][kind] ?? 'windup'; from(name, e.x, e.y, e.z, { loud: kind === 7 ? 1.6 : 1.25, near: 4.5, sure: true, rate: (kind === 7 ? .7 : 1) / (foe?.size || 1) }) },
    34(e) { from('call', e.x, e.y + 1.6, e.z, { loud: 1.7, near: 9, sure: true }); duck(.4, .8) }, 35(e) { from('leap', e.x, e.y, e.z, { sure: true, near: 5 }); from('gurgle', e.x, e.y, e.z, { rate: 1.6, sure: true }) }, 36(e) { from('slam', e.x, e.y, e.z, { to: 'place', near: 6 }) }, 37(e) { from('swing', e.x, e.y, e.z, { near: 5, sure: true, rate: .7 }) }, 38(e) { from('burst', e.x, e.y, e.z, { to: 'place', near: 7, loud: 1.3 }); duck(.35, .4) }, 39(e) { from('moan', e.x, e.y + 1.5, e.z, { rate: 1.2 }) },
    40(e, distance) {
      if (!again('entry', .115)) return
      const wet = e.kind === 5, boards = e.kind === 3
      const name = wet ? 'tide' : boards ? 'sill' : 'ledge'
      const height = wet ? .36 : boards ? 1.12 : .82
      // One panner carries both the surface contact and the breath. The
      // louder attack warning keeps priority even when the room is busy.
      if (from(name, e.x, e.y + height, e.z, {
        to: 'place', loud: wet ? .78 : .71, near: 4.6, sure: distance < 18, vary: .045
      })) lately.set('entry' + e.value, ctx.currentTime)
    },
    41(e) { from('batter', e.x, e.y + 1, e.z, { to: 'place', loud: 1, near: 3.4 }) }, 42(e) { from('board', e.x, e.y + 1, e.z, { to: 'place', loud: 1, near: 4 }) }, 43(e) { from('gasp', e.x, e.y + 2, e.z, { near: 9, sure: true, loud: 1.4 }); duck(.3, 1) }, 44(e) { from('knock', e.x, e.y + 2, e.z, { near: 12, loud: 1.5, sure: true }) }, 45() { play('turn', { to: 'place', rate: .8, loud: .35 }) },
    46(e) { from('moan', e.x, e.y, e.z, { sure: true, near: 11, range: 90, loud: 1.05, rate: .83 }) },
    50(e) { play('hurt', { loud: Math.min(1.2, .6 + e.value / 60) }); duck(.3, .5) }, 51() { play('down', { loud: 1 }); duck(.15, 2) }, 52() { play('up', { loud: 1 }) }, 53(e) { play(f0.wade > .06 ? 'wade' : ground(f0.x, f0.z), { loud: .20 }) }, 54() { play('leap', { loud: .25 }) }, 55(e) { play('land', { loud: Math.min(.8, .2 + e.value * .07) }) }, 56() { play('slide', { loud: .45 }) }, 57(e) { from('splash', e.x, e.y, e.z, { to: 'place', loud: .6 }) }, 58(e) { if (again('stone', .03)) from('stake', e.x, e.y, e.z, { to: 'place', loud: .4, rate: 1.6 + Math.random() * .5 }) },
    60() { play('wave', { to: 'place', loud: .35, rate: .6 }) }, 61() { play('draws', { to: 'place', loud: .8 }) }, 62(e) { play('wave', { to: 'place', loud: 1 }); duck(.4, 1) }, 63(e) { const far = Math.hypot(e.x - ear.x, e.z - ear.z); if (far < 8) play('strike', { to: 'place', loud: 1 }); play('thunder', { to: 'place', loud: far < 14 ? 1 : .55, at: Math.min(2.4, far / 60) }) }, 64(e) { from(['part', 'arc', 'winch', 'gasp', 'winch', 'draws'][e.kind] ?? 'power', e.x, e.y, e.z, { to: 'place', near: 7, loud: 1 }) }, 65() { play('dark', { to: 'place', loud: .25, rate: 1.4 }) }, 66(e) { from('power', e.x, e.y, e.z, { to: 'place', near: 12, loud: 1.2 }) }, 67(e) { from('slam', e.x, e.y, e.z, { to: 'place', near: 12, loud: 1.2 }) },
    80(e, f) { const s = f.state.world.special; if (s === 3) return; play('horn', { to: 'place', loud: .8, vary: 0 }); if (s === 1) play('dark', { to: 'place', loud: .9, at: 1.1 }) }, 81() { play('slack', { to: 'place', loud: .5, vary: 0 }) }, 82(e) { from('turn', e.x, 4, e.z, { to: 'place', loud: 1.6, near: 18, sure: true, vary: 0 }) }, 83(e) { if (e.kind === 14) from('knock', e.x, 3, e.z, { near: 14, loud: 1.7, sure: true }); else if (e.kind > 19) from('left', e.x, e.y, e.z, { to: 'place', near: 5 }); else if (e.kind === 2) play('draws', { to: 'place', loud: 1 }); else if (e.kind === 4) play('knock', { to: 'place', loud: .7, rate: .8 }) },
    84() { if (again('coin', .1)) play('coin', { to: 'menu', loud: .16 }) }, 85() { if (again('no', .3)) play('no', { to: 'menu', loud: .5 }) }, 86(e) { play(e.kind === 60 ? 'left' : e.kind === 61 ? 'part' : e.kind === 3 ? 'nail' : 'buy', { to: 'menu', loud: .7 }) }, 87(e) { from('door', e.x, 1, e.z, { to: 'place', near: 6, loud: 1.2 }) }, 88(e) { play(e.value ? 'slam' : 'door', { to: 'place', loud: .8 }) }, 89() { play('ink', { to: 'menu', loud: .8 }) }, 90() { play('winch', { to: 'place', loud: .8 }) }, 91() { play('power', { to: 'menu', loud: .7 }); play('ink', { to: 'menu', loud: .6, at: .3 }) }, 92() { play('strike', { to: 'place', loud: .9 }) }, 93() { play('paper', { to: 'menu', loud: .9 }) },
    94(e) { if (e.kind > 10 && e.kind < 18) play('ink', { to: 'menu', loud: .7, at: .4 }); const s = { 1: ['spin', 1], 3: ['part', 1], 20: ['winch', 1], 21: ['stake', 1.2], 22: ['winch', 1], 23: ['part', .8], 24: ['part', 1], 25: ['door', .8], 27: ['no', .5], 28: ['bell', .9], 29: ['stake', .6], 30: ['bell', .6], 31: ['horn', .7], 32: ['horn', .9], 33: ['knock', 1.2], 35: ['bell', 1.2], 36: ['dark', 1] }[e.kind]; if (s) play(s[0], { to: 'place', loud: s[1], vary: 0 }); if (e.kind === 35) duck(.1, 5) },
    102(e) {
      if (e.kind===1) play('part',{loud:.7})
      if (e.kind===2 || e.kind===5) {
        play('click',{to:'radio',loud:.35})
        play(e.kind===5 ? 'stake' : 'shut',{to:'radio',at:.08,rate:.84,loud:.55})
      }
      if (e.kind===4) from('horn',e.x,e.y,e.z,{near:14,range:45,loud:.52,rate:1.14})
    },
    100() { play('shut', { loud: .34, rate: 1.45 }) },
    99(e) {
      play(e.kind === 1 ? 'clip' : 'bolt', { rate: e.kind === 1 ? .94 : 1.16, loud: .85 })
      play('shut', { at: .12, rate: 1.17, loud: .6 })
    },
    96(e) { play(e.kind === 2 ? 'strike' : e.kind === 4 ? 'slack' : 'turn', { to: 'place', loud: .6, rate: e.kind === 2 ? 1.5 : 1.2, vary: 0 }) }, 98() { play('deed', { to: 'menu', loud: .55, vary: 0 }) }
  }
  // Speech schedules the whole line in advance. Fade its syllables on
  // a new watch or an ending, leaving the other radio tones alone.
  const spoken = []
  function silence() {
    if (!ctx) return
    for (const voice of spoken) {
      if (!voice || !live.has(voice.s)) continue
      voice.v.gain.setTargetAtTime(0,ctx.currentTime,.009)
      voice.s.stop(ctx.currentTime+.04)
    }
    spoken.length=0
    talk=0
  }
  let f0 = { x: 0, z: 0, wade: 0 }, whine = null, lastClock = 0
  const api = {
    prepare() { prepare(); if (ctx) ask() }, wake() { api.prepare(); ctx?.resume?.() }, volume(v) { level = v; if (!v) pending = null; if (g) g.out.gain.setTargetAtTime(v, ctx.currentTime, .02) }, ready: () => ctx?.state === 'running', loaded: () => kept.size, play: (n, o) => play(n, o), count: () => live.size,
    // While a menu or the log is up: the world drops away, the tune stays.
    rest(on, name) { if (on) pending = null; if (!g || hushed === +on) { if (on && ctx?.state === 'running') { score.step({ mood: name === 'end' ? 'end' : 'menu', heat: 0 }); bed('sea', .3, .016) } return } hushed = +on; for (const n of [g.own, g.dead, g.place]) n.gain.setTargetAtTime(on ? 0 : n === g.place ? .9 : 1, ctx.currentTime, .08); g.bed.gain.setTargetAtTime(on ? .3 : .8, ctx.currentTime, .2) },
    // Speech, as it comes over the set: a sound for each syllable, no words. who: 0 Tam, 1 Edda, 2 Joss. Returns how long it takes.
    silence,
    speak(text, who) {
      silence()
      const list = syllables(text)
      let t = .16
      const on = ctx?.state === 'running'
      if (on) spoken.push(play('click', { to:'radio', loud:.4 }))
      for (const s of list) {
        const b = kept.get(`say${who}${s.vowel}${s.start}`)
        if (on && b) spoken.push(play('', { buffer:b, to:'radio', at:t, loud:.34*s.push, vary:0, rate:s.lift*(who===1 ? .96 : 1) }))
        t+=s.long
      }
      if (on) {
        spoken.push(play('click', { to:'radio', loud:.3, at:t+.1 }))
        talk=ctx.currentTime+t
      }
      return t+.3
    },
    step(f) {
      if (ctx?.state !== 'running') {
        if (ctx) for (const e of f.events) if (e.tag === 1 && !e.a) waitForShot(e.kind)
        return
      }
      const { me, state, look, events, foes } = f, w = state.world, dt = Math.max(.001, f.dt), l = ctx.listener, cy = Math.cos(look.yaw), sy = Math.sin(look.yaw); f0 = me; ear.x = me.x; ear.z = me.z
      if (l.positionX) { const t = ctx.currentTime; l.positionX.setValueAtTime(me.x, t); l.positionY.setValueAtTime(me.y + 1.6, t); l.positionZ.setValueAtTime(me.z, t); l.forwardX.setValueAtTime(-sy, t); l.forwardY.setValueAtTime(0, t); l.forwardZ.setValueAtTime(-cy, t) } else { l.setPosition(me.x, me.y + 1.6, me.z); l.setOrientation(-sy, 0, -cy, 0, 1, 0) }
      if (w.clock < lastClock) { lately.clear(); pending = null; quietAccent() }
      lastClock = w.clock
      // New arrivals may share a tick or an opening. Prioritise the
      // closest distinct entrance without delaying or stacking warnings.
      let entry, earned, warning = false, distance = 31
      // Watch emits impacts before the report, including several
      // pellets. Identify the gun once and only cue a confirmed effect.
      const modern = events.find(e => e.tag === 1 && !e.a && e.kind >= 21 && e.kind <= 26)?.kind
      for (const e of events) {
        if (e.tag === 101) { earned = e; continue }
        if (e.tag === 33 || e.tag === 34 || e.tag === 35 || e.tag === 43 || e.tag === 50) warning = true
        if (e.tag !== 40) { hear[e.tag]?.(e, f, modern); continue }
        if (ctx.currentTime - (lately.get('entry' + e.value) ?? -9) < .85) continue
        const d = Math.hypot(e.x - ear.x, e.z - ear.z)
        if (d < distance) { entry = e; distance = d }
      }
      if (entry) hear[40](entry, distance)
      if (pending) flushShot()
      if (warning || entry) {
        lately.set('warning', ctx.currentTime)
        quietAccent()
      } else if (earned) reward(earned, f.calm)
      // Their feet and throats. A shuffle a stride, from the few who are nearest; nobody comes up behind without them.
      const near = []; let close = 0, runs = 0; for (const o of foes) { if (o.state === 8 || o.state === 0) continue; const d = Math.hypot(o.x - me.x, o.z - me.z); if (d < 22) near.push({ o, d }); if (d < 12) { close++; if (Math.hypot(o.vx, o.vz) > 4) runs++ } } near.sort((a, b) => a.d - b.d)
      for (const [i, { o, d }] of near.slice(0, 7).entries()) {
        const v = Math.hypot(o.vx, o.vz), key = o.at; let m = feet.get(key) ?? Math.random(); m += v * dt / (v > 4 ? 1.25 : .85); if (m > 1) { m -= 1; from(o.wet > .5 && o.y < w.water ? 'wade' : ground(o.x, o.z), o.x, o.y, o.z, { loud: (v > 4 ? .75 : .5) * (o.kind === 3 || o.kind === 7 ? 1.7 : 1), rate: o.kind === 7 ? .55 : .86, near: 2.2 }) } feet.set(key, m)
        let t = throats.get(key) ?? Math.random() * 3; t -= dt; if (t < 0) { t = v > 4 ? 1.6 + Math.random() * 1.6 : 3 + Math.random() * 4; if (o.kind < 2 || o.kind === 6) from(v > 4 ? 'run' : 'moan', o.x, o.y + 1.5, o.z, { loud: v > 4 ? .9 : .7, near: 3, rate: 1 / (o.size || 1), sure: i < 2 }); else if (o.kind === 7) from('gasp', o.x, o.y + 2.4, o.z, { near: 8, rate: .8 }); else if (o.kind === 5) from('swell', o.x, o.y + 1, o.z, { loud: .4 }) } throats.set(key, t)
      }
      if (feet.size > 160) { feet.clear(); throats.clear() }
      // What a machine does for as long as the trigger is held: light whines, the note builds, the cable groans.
      const arm = state.arms[me.slot], line = state.cables[0], [loud, pitch, shape] = w.over ? [0, 60, 'sine'] : arm.id === 7 ? [arm.b * .12, 740 + 320 * arm.charge, 'triangle'] : arm.id === 9 ? [arm.a * .28, 40 + arm.a * 9, 'sawtooth'] : arm.id === 6 ? [.010 + .05 * arm.b, 58 + arm.mag * 1.2, 'sawtooth'] : arm.id === 8 ? [.018 * arm.charge + .02 * arm.b, 100, 'square'] : arm.id === 5 && line.on ? [.010 + .05 * line.tension, 70 + 130 * line.tension, 'sawtooth'] : [0, 60, 'sine']
      if (!whine && loud > .001) { const o = ctx.createOscillator(), v = gain(0, g.own), k = filter('lowpass', 900, v); o.connect(k); o.start(); whine = { o, v } }
      if (whine) { if (whine.o.type !== shape) whine.o.type = shape; whine.o.frequency.setTargetAtTime(pitch, ctx.currentTime, .04); whine.v.gain.setTargetAtTime(loud, ctx.currentTime, .05) }
      // The room you stand in.
      const now = roomOf(me.x, me.z); if (now !== zone) { zone = now; g.rooms.forEach((r, i) => r.v.gain.setTargetAtTime(i === now ? [.9, .75, 1][i] : 0, ctx.currentTime, .15)) }
      const inside = now > 0, storm = w.storm; bed('sea', (inside ? .22 : .5) * (.6 + .4 * storm), dt); bed('wind', (inside ? .16 : .44) * (.4 + .8 * storm), dt, { rate: .9 + .25 * storm }); bed('rain', inside ? .05 : .34 * (.35 + .8 * storm), dt); bed('roof', inside && now === 1 ? .5 * (.4 + .7 * storm) : 0, dt)
      const hall = Math.hypot(Math.max(0, Math.abs(me.x) - 8), Math.max(0, Math.abs(me.z + 14) - 7)); bed('hum', w.power && !(w.special === 1 && w.phase) ? .34 / (1 + hall * hall / 14) : 0, dt); bed('reel', w.spare[5] === 2 ? .5 : 0, dt); const hut = Math.hypot(me.x - 20.75, me.z + 13); bed('static', hut < 9 ? .2 * (1 - hut / 9) : 0, dt)
      // Hurt shuts the ears and opens the heart.
      const hurt = 1 - state.me.hp / state.me.hp_max, want = state.me.down > 0 ? .06 : hurt > .5 ? 1 - (hurt - .5) * 1.7 : 1; low += (want - low) * (1 - Math.exp(-dt * 5)); g.world.frequency.value = 380 * (20000 / 380) ** Math.max(0, low); heart -= dt; if (hurt > .5 && heart < 0) { heart = state.me.down > 0 ? 1.1 : .95 - .4 * hurt; play('heart', { to: 'music', loud: 1.1 * hurt + .3 }) }
      g.music.gain.value; const mood = w.over ? 'end' : w.phase === 3 ? 'long' : w.boss ? 'boss' : w.special === 3 && w.phase === 1 ? 'hush' : w.phase === 0 || w.phase === 4 && !foes.length ? 'slack' : w.special === 1 ? 'dark' : 'fight'
      score.step({ mood, heat: Math.min(1, close / 9 + runs * .08 + Math.min(.35, w.round * .022) + (hurt > .6 ? .15 : 0)), round: w.round, home: w.over === 3 })
      if (talk > ctx.currentTime) g.music.gain.setTargetAtTime(.34, ctx.currentTime, .1)
    }
  }
  return api
}
// The shape of a line said aloud: one entry a syllable, with how long, how high and how it starts.
export function syllables(text) {
  const out = [], words = text.split(/\s+/).filter(Boolean), total = Math.max(1, words.length)
  for (const [i, raw] of words.entries()) { const word = raw.toLowerCase().replace(/[^a-z]/g, ''), end = /[.!?…]$/.test(raw) ? 2 : /[,;:]$/.test(raw) ? 1 : 0, ask = /\?/.test(raw), parts = word.match(/[^aeiouy]*[aeiouy]+/g) ?? (word ? [word] : [])
    if (parts.length > 1 && /[^l]e$|[^td]ed$/.test(word)) parts.pop()
    for (const [k, p] of parts.entries()) { const v = (/[aeiouy]/.exec(p) ?? ['e'])[0], last = k === parts.length - 1; out.push({ vowel: { a: 0, e: 1, i: 2, y: 2, o: 3, u: 4 }[v], start: /^[sfhzx]|^th|^ch/.test(p) ? 16 : /^[bcdgkpqt]/.test(p) ? 8 : 0, push: k === 0 ? 1 : .7, lift: 1.10 - .16 * (i / total) + (k === 0 && word.length > 3 ? .06 : 0) + (ask && last ? .2 : 0) - (end === 2 && !ask && last ? .08 : 0), long: (last ? .185 : .145) + (last && end ? end * .17 : 0) }) } }
  return out
}
