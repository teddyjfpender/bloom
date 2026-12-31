// Every sound is synthesised, so there is nothing to load or license. The score
// is played into eight loops while the page loads, so the fight only turns them
// up and down; one-shot sounds are built as they happen.
const TEMPO = 125, BEAT = 60 / TEMPO, BARS = 8, LOOP = BARS * 4 * BEAT, TAIL = 1.6, RATE = 32000
export const stems = ['hush', 'pulse', 'drums', 'metal', 'bass', 'call', 'choir', 'boss']
const curve = hard => { const c = new Float32Array(513); for (let i = 0; i < 513; i++) c[i] = Math.tanh((i / 256 - 1) * hard); return c }
const note = n => 440 * 2 ** ((n - 69) / 12)
function noiseOf(ctx, seconds, seed = 7) { const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate), d = b.getChannelData(0); let q = seed; for (let i = 0; i < d.length; i++) d[i] = (q = q * 16807 % 2147483647) / 1073741823.5 - 1; return b }
// What everything is made of: a gliding tone, filtered noise, struck metal, and a note that is held.
// shade: a little higher or lower, louder or softer, so no two blows are the same one.
export function voices(ctx, hiss, shade = { pitch: 1, gain: 1, at: 0 }) {
  // A ramp may not end at nothing: a shell rolling to a stop asks for exactly that.
  const hold = (g, t, time, gain, attack) => { gain *= shade.gain; if (attack) { g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(gain, t + attack) } else g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(Math.max(1e-6, gain * .0025), t + time) }
  const tone = (out, t, from, to, time, gain, type = 'sine', attack = 0, bend = time) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(from * shade.pitch, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, to * shade.pitch), t + bend); hold(g, t, time, gain, attack); o.connect(g).connect(out); o.start(t); o.stop(t + time); return o }
  const air = (out, t, freq, to, q, time, gain, type = 'bandpass', attack = 0) => { const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); n.buffer = hiss; n.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq * shade.pitch, t); f.frequency.exponentialRampToValueAtTime(to * shade.pitch, t + time); hold(g, t, time, gain, attack); n.connect(f).connect(g).connect(out); n.start(t, (t * 7.31 + shade.at) % 1.5); n.stop(t + time) }
  const metal = (out, t, f, gain, time, ratios = [1, 2.01, 2.76, 5.4]) => ratios.forEach((k, i) => tone(out, t, f * k, f * k * .998, time / (1 + i * .6), gain / (1 + i * 1.2)))
  const pad = (out, t, f, time, gain, type = 'triangle', attack = .5, leave = 1) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.setValueAtTime(gain, t + Math.max(attack, time)); g.gain.linearRampToValueAtTime(0, t + Math.max(attack, time) + leave); o.connect(g).connect(out); o.start(t); o.stop(t + Math.max(attack, time) + leave) }
  return { tone, air, metal, pad }
}
// Eight bars in E, leaning on the flat second. Each stem is one layer of threat.
const roots = [28, 28, 29, 28, 28, 31, 29, 26]
// The tune of the vigil: [beat, note, beats]. It climbs, falls back and stops a
// step under home, every time, all night. Only `rest`, at the end, goes home.
const theme = [[0, 52, 3], [3, 53, 1], [4, 55, 2.5], [6.5, 53, 1.5], [8, 59, 3.5], [11.5, 57, .5], [12, 55, 2], [14, 53, 2], [16, 52, 3], [19, 55, 1], [20, 59, 2.5], [22.5, 60, 1.5], [24, 59, 2], [26, 57, 2], [28, 53, 1.5], [29.5, 50, 2.5]]
const home = [[0, 52, 3], [3, 54, 1], [4, 56, 2.5], [6.5, 54, 1.5], [8, 59, 3.5], [11.5, 57, .5], [12, 56, 2], [14, 54, 2], [16, 52, 3], [19, 56, 1], [20, 59, 2.5], [22.5, 61, 1.5], [24, 59, 2], [26, 57, 1], [27, 54, 1.5], [28.5, 51, 1.5], [30, 52, 9]]
const score = {
  // Alone in the dark: one low chord, wind, and the first four notes of the tune on a far bell, never the rest of it.
  hush({ pad, air, metal }, out, ctx) { const far = ctx.createBiquadFilter(); far.type = 'lowpass'; far.frequency.value = 1500; far.connect(out)
    for (const [bar, chord] of [[0, [40, 47, 52, 59]], [4, [38, 45, 52, 57]]]) for (const [i, n] of chord.entries()) for (const off of [.9975, 1.0025]) pad(far, bar * 4 * BEAT, note(n) * off, 16 * BEAT, [.060, .036, .024, .013][i], i ? 'sawtooth' : 'triangle', 1.5, 1.5)
    for (const bar of [0, 3, 6]) air(out, bar * 4 * BEAT, 380, 640 + bar * 40, 1.6, 5.4, .05, 'bandpass', 2.4)
    for (const [at, n, g] of [[4, 64, .11], [7, 65, .07], [8, 67, .10], [10.5, 65, .07], [24, 71, .08]]) metal(out, at * BEAT, note(n), g, 3.2, [1, 2.4, 3.9]) },
  // Something is out there: a heartbeat under a cold chord.
  pulse({ tone, air, pad }, out) { for (let bar = 0; bar < BARS; bar++) { const t = bar * 4 * BEAT; for (const b of [0, .5, 2, 2.5]) { const g = b % 1 ? .5 : 1; tone(out, t + b * BEAT, 92, 46, .30, .40 * g); tone(out, t + b * BEAT, 210, 92, .12, .20 * g, 'triangle'); air(out, t + b * BEAT, 420, 180, 1, .05, .12 * g, 'lowpass') } for (const n of [roots[bar] + 24, roots[bar] + 31, roots[bar] + 36]) pad(out, t, note(n), 4 * BEAT, .034, 'triangle', .5, .5); if (bar % 4 === 0) air(out, t, 300, 900, .8, 4, .06, 'bandpass', 2) } },
  drums({ tone, air }, out) {
    const kick = (t, g = 1) => { tone(out, t, 170, 48, .24, .62 * g, 'sine', 0, .08); tone(out, t, 420, 120, .05, .26 * g, 'triangle'); air(out, t, 3600, 900, .7, .018, .34 * g) }, snare = (t, g = 1) => { tone(out, t, 235, 158, .14, .34 * g, 'triangle'); air(out, t, 1900, 950, .5, .18, .55 * g); air(out, t, 5200, 3000, .7, .08, .34 * g) }, tom = (t, f, g) => { tone(out, t, f * 1.2, f * .7, .30, g * .7); air(out, t, 900, 300, .8, .06, .22) }
    for (let bar = 0; bar < BARS; bar++) { const t = bar * 4 * BEAT; for (const b of bar % 2 ? [0, .75, 1.5, 2.5, 3.25] : [0, .75, 2, 2.75]) kick(t + b * BEAT, b % 1 ? .75 : 1); snare(t + BEAT); if (bar % 4 === 1) snare(t + 3.75 * BEAT, .4); if (bar % 4 !== 3) snare(t + 3 * BEAT); else (bar === 7 ? [160, 160, 125, 125, 96, 96, 74, 74] : [125, 0, 125, 96, 0, 96, 125, 160]).forEach((f, i) => f && tom(t + (2 + i / 4) * BEAT, f, .45 + .04 * i)) }
  },
  metal({ air, metal }, out, ctx) { const side = x => { const p = ctx.createStereoPanner(); p.pan.value = x; p.connect(out); return p }, L = side(-.55), R = side(.55)
    for (let i = 0; i < BARS * 16; i++) { const t = i * BEAT / 4, s = i % 16; air(i % 2 ? L : R, t, 8200, 6400, 1.2, s % 4 === 2 ? .12 : .035, [.40, .14, .32, .18][s % 4], 'highpass'); if ([3, 6, 11, 14].includes(s) && i % 32 !== 3) metal(s % 2 ? L : R, t, s === 6 ? 742 : 610, .17, .16, [1, 1.71, 2.43, 3.9]) } },
  bass({ tone }, out, ctx) { const drive = ctx.createWaveShaper(), low = ctx.createBiquadFilter(), high = ctx.createBiquadFilter(), level = ctx.createGain(); drive.curve = curve(5); low.type = 'lowpass'; low.frequency.value = 1500; low.Q.value = 1.1; high.type = 'highpass'; high.frequency.value = 70; level.gain.value = .27; drive.connect(low).connect(high).connect(level).connect(out)
    // A gallop: long, short, short.
    for (let bar = 0; bar < BARS; bar++) for (let i = 0; i < 16; i++) { if (i % 4 === 1) continue; const lift = i === 14 ? 1 : i === 15 ? 3 : 0, f = note(roots[bar] + 12 + lift), t = (bar * 4 + i / 4) * BEAT, time = i % 4 === 0 ? BEAT * .46 : BEAT * .23; tone(drive, t, f, f, time, .5, 'sawtooth'); tone(drive, t, f * 2.007, f * 2.007, time, .26, 'sawtooth') } },
  // Low horns: the tune, as far as it ever gets.
  call({ tone }, out, ctx) { const drive = ctx.createWaveShaper(), low = ctx.createBiquadFilter(), level = ctx.createGain(); drive.curve = curve(2); low.type = 'lowpass'; low.frequency.setValueAtTime(800, 0); for (let i = 0; i < 4; i++) { low.frequency.linearRampToValueAtTime(2500, (i * 8 + 5) * BEAT); low.frequency.linearRampToValueAtTime(850, (i * 8 + 8) * BEAT) } level.gain.value = .32; drive.connect(low).connect(level).connect(out)
    for (const [at, n, long] of theme) for (const [step, g] of [[0, .32], [-12, .18], [-5, .13]]) for (const off of [.996, 1.004]) tone(drive, at * BEAT, note(n + step) * off * .985, note(n + step) * off, long * BEAT + .12, g, 'sawtooth', .07, .09) },
  // Voices over the top, answering in the gaps the horns leave.
  choir({ pad, air }, out, ctx) { const mouth = [[620, 5, 1], [1040, 7, .7], [2500, 8, .16]].map(([f, q, g]) => { const b = ctx.createBiquadFilter(), l = ctx.createGain(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; l.gain.value = g * 1.5; b.connect(l).connect(out); return b }), all = ctx.createGain(); for (const m of mouth) all.connect(m)
    for (const [at, n, long] of [[2, 64, 5], [7, 65, 3], [10, 67, 4], [14, 65, 3], [18, 64, 5], [23, 71, 3], [26, 72, 3], [29, 65, 3]]) { for (const [step, g] of [[0, .5], [-12, .5], [-5, .28]]) for (const off of [.993, 1, 1.007]) pad(all, at * BEAT, note(n + step) * off, long * BEAT, g * .16, 'sawtooth', .35, .5); air(all, at * BEAT, 1400, 900, .6, long * BEAT, .05, 'bandpass', .5) } },
  // The boss brings a tolling bell, doubled kicks and a grinding tritone.
  boss({ tone, air, metal }, out, ctx) { const drive = ctx.createWaveShaper(), low = ctx.createBiquadFilter(), high = ctx.createBiquadFilter(), level = ctx.createGain(); drive.curve = curve(7); low.type = 'lowpass'; low.frequency.value = 2100; high.type = 'highpass'; high.frequency.value = 80; level.gain.value = .16; drive.connect(low).connect(high).connect(level).connect(out)
    for (let bar = 0; bar < BARS; bar++) { const t = bar * 4 * BEAT; if (bar % 2 === 0) metal(out, t, note(52), .30, 3.4, [1, 1.19, 1.5, 2, 2.74, 4.1]); for (let i = 0; i < 16; i++) if (bar % 4 === 3 || i % 8 > 3) { tone(out, t + i * BEAT / 4, 140, 54, .10, .36, 'sine', 0, .05); air(out, t + i * BEAT / 4, 3600, 1500, .7, .015, .24) }
      for (const [b, n] of [[0, 0], [1.5, 6], [2, 6], [3.5, 1]]) for (const k of [0, 7, 12]) tone(drive, t + b * BEAT, note(roots[bar] + 12 + n + k), note(roots[bar] + 12 + n + k), (b === 0 ? 1.3 : .45) * BEAT, k > 7 ? .24 : .42, 'sawtooth') } }
}
// The end of the night. The same tune, slower, in the light, and this time it gets home.
const SLOW = .74, REST = 40 * SLOW + 3
function rest({ pad, air, metal }, out, ctx) {
  const warm = ctx.createBiquadFilter(), level = ctx.createGain(); warm.type = 'lowpass'; warm.frequency.setValueAtTime(700, 0); warm.frequency.linearRampToValueAtTime(2400, 24 * SLOW); warm.frequency.linearRampToValueAtTime(900, REST); level.gain.value = .5; warm.connect(level).connect(out)
  for (const [at, n, long] of home) { for (const [step, g] of [[0, .16], [12, .05], [-12, .10]]) for (const off of [.9975, 1.0025]) pad(warm, at * SLOW, note(n + step) * off, long * SLOW, g * .8, 'sawtooth', .12, long > 4 ? 3 : .35); if (long >= 2) metal(out, at * SLOW, note(n + 24), .045, 2.6, [1, 2.4]) }
  for (const [at, long, chord] of [[0, 8, [40, 47, 56, 59]], [8, 8, [44, 51, 56, 59]], [16, 4, [45, 52, 57, 61]], [20, 4, [40, 47, 56, 59]], [24, 3, [45, 52, 57, 61]], [27, 3, [47, 54, 57, 63]], [30, 10, [40, 47, 52, 56, 59, 64]]]) for (const n of chord) for (const off of [.998, 1.002]) pad(warm, at * SLOW, note(n) * off, long * SLOW, n < 50 ? .10 : .07, 'triangle', at ? .4 : 1.6, at === 30 ? 3 : 1)
  air(out, 0, 500, 1500, 1.2, REST - 1, .025, 'bandpass', 8); metal(out, 30 * SLOW, note(52), .16, 6, [1, 1.5, 2, 2.52, 4])
}
// Plays one stem into a buffer whose tail is folded over its own beginning.
export async function record(name, Offline = OfflineAudioContext) {
  if (name === 'rest') { const ctx = new Offline(2, Math.round(REST * RATE), RATE); rest(voices(ctx, noiseOf(ctx, 2)), ctx.destination, ctx); return ctx.startRendering() }
  const ctx = new Offline(2, Math.round((LOOP + TAIL) * RATE), RATE); score[name](voices(ctx, noiseOf(ctx, 2)), ctx.destination, ctx)
  const b = await ctx.startRendering(), n = Math.round(LOOP * RATE); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = n; i < d.length; i++) d[i - n] += d[i] } return b
}
// How loud each stem should be. Threat runs from 0, nobody left, to 1. Two or
// three of them get a heartbeat; the drums come in with a group, the horns with a crowd.
// alone: nobody left and nothing coming, on the way from one fight to the next.
export function blend(threat, boss, alone = false) { const from = (a, b) => Math.max(0, Math.min(1, (threat - a) / (b - a))); return { hush: alone && !boss ? 1 - from(0, .2) : 0, pulse: alone ? from(0, .3) * .9 : .9 - .45 * from(.4, .7), drums: from(.26, .52) * .85, bass: from(.42, .64), metal: .9 * from(.55, .78), call: from(.62, .86) * (boss ? .85 : 1), choir: from(.74, 1) * .9, boss: boss ? .9 : 0 } }
// The tune comes and goes in four eight-bar turns, or a long fight would be one loop.
export function arrange(mix, bar) {
  const turn = (bar >> 3) % 4, early = bar % 8 < 4, by = (more) => { const m = { ...mix }; for (const [k, x] of Object.entries(more)) m[k] *= x; return m }
  return turn === 0 ? by({ choir: early ? 0 : .5 }) : turn === 1 ? by({ call: 0, choir: .8 }) : turn === 2 ? by({ metal: early ? .4 : 1 }) : early ? by({ drums: .35, metal: .15, bass: .7, call: 0, boss: .8 }) : mix
}
const weight = { prior: 5, bearer: 2.5, warder: 1.4, cantor: 1.4 }
export function threatOf(p) {
  if (p.offer || p.over) return 0; let n = 0, near = 0; for (const f of p.foes ?? []) if (!f.out) { n += weight[f.kind] ?? 1; if (Math.hypot(f.x - p.x, f.z - p.z) < 5) near++ }
  return n && !p.tale?.hush ? Math.min(1, .22 + .055 * n + .025 * near + (p.health < p.full * .3 ? .2 : 0) + (p.boss && !p.boss.out ? .25 : 0)) : 0
}
// bench: an offline context to play into instead of the speakers, to measure it.
export function createSound(bench) {
  let ctx, out, dry, dirty, gain, music, veil, duck, level = .5, quiet = true, threat = 0, loops = null, began = 0, bar = -1, ending = null, dawn = null, loading, hiss, v; const last = {}, shade = { pitch: 1, gain: 1, at: 0 }, turns = {}
  const awake = () => !!ctx && (!!bench || ctx.state === 'running')
  // Opening the device can take a fifth of a second, so do it while loading. The
  // score is written afterwards, one stem at a time, so nothing waits for it.
  const prepare = () => {
    if (ctx) return loading; ctx = bench ?? new AudioContext(); out = ctx.createDynamicsCompressor(); out.threshold.value = -14; out.ratio.value = 6; out.attack.value = .002; out.release.value = .16; gain = ctx.createGain(); gain.gain.value = level; // Past the compressor a soft ceiling: a hall falling in rounds off instead of clipping.
    const trim = ctx.createGain(), roof = ctx.createWaveShaper(); trim.gain.value = .60; roof.curve = Float32Array.from({ length: 2049 }, (_, i) => { const x = (i / 1024 - 1) * 2.5, a = Math.abs(x); return Math.sign(x) * (a < .6 ? a : .6 + .38 * Math.tanh((a - .6) / .38)) }); const wide = ctx.createGain(); wide.gain.value = .4; out.connect(trim).connect(wide).connect(roof).connect(gain).connect(ctx.destination)
    hiss = noiseOf(ctx, 2); v = voices(ctx, hiss, shade)
    // A stone hall behind every blow.
    dry = ctx.createGain(); dry.gain.value = 1.9; const floor = ctx.createBiquadFilter(); floor.type = 'highpass'; floor.frequency.value = 34; const shelf = ctx.createBiquadFilter(); shelf.type = 'lowshelf'; shelf.frequency.value = 130; shelf.gain.value = -5; const edge = ctx.createBiquadFilter(); edge.type = 'highshelf'; edge.frequency.value = 1700; edge.gain.value = 5; dry.connect(floor).connect(shelf).connect(edge).connect(out)
    // Small speakers play nothing under 150 Hz, so the weight of a blow is also heard as the grit it makes higher up.
    const grit = ctx.createWaveShaper(), band = ctx.createBiquadFilter(), body = ctx.createBiquadFilter(), heft = ctx.createGain(); grit.curve = curve(7); body.type = 'lowpass'; body.frequency.value = 160; band.type = 'bandpass'; band.frequency.value = 420; band.Q.value = .5; heft.gain.value = .75; dry.connect(body).connect(grit).connect(band).connect(heft).connect(out); const hall = ctx.createConvolver(), send = ctx.createGain(), ring = ctx.createBuffer(2, ctx.sampleRate * 1.5, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = ring.getChannelData(c), h = noiseOf(ctx, 1.5, 11 + c * 90).getChannelData(0); let low = 0; for (let i = 0; i < d.length; i++) { low += (h[i] - low) * .28; d[i] = low * (1 - i / d.length) ** 3.2 } } hall.buffer = ring; send.gain.value = .22; dry.connect(send).connect(hall).connect(out)
    dirty = ctx.createWaveShaper(); dirty.curve = curve(6); const tame = ctx.createBiquadFilter(), soft = ctx.createGain(); tame.type = 'lowpass'; tame.frequency.value = 2600; soft.gain.value = .42; dirty.connect(tame).connect(soft).connect(dry)
    music = ctx.createGain(); music.gain.value = 0; duck = ctx.createGain(); veil = ctx.createBiquadFilter(); veil.type = 'lowpass'; veil.frequency.value = 16000; // The score leaves room: no rumble under the blows, and a dip where the warnings speak.
    const deep = ctx.createBiquadFilter(), room = ctx.createBiquadFilter(); deep.type = 'highpass'; deep.frequency.value = 42; room.type = 'peaking'; room.frequency.value = 1500; room.Q.value = .7; room.gain.value = -3; veil.connect(deep).connect(room).connect(duck).connect(music).connect(out)
    return loading = write().then(list => { ending = list.pop(); const at = began = ctx.currentTime + .06; loops = {}; list.forEach((b, i) => { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.loop = true; s.loopEnd = LOOP; g.gain.value = 0; s.connect(g).connect(veil); s.start(at); loops[stems[i]] = g }) }, error => console.warn('The score could not be made', error))
  }
  // Daybreak plays past the end screen, so it does not go through the fight's music.
  const rise = on => { if (dawn) { const { s, g } = dawn, t = ctx.currentTime; dawn = null; g.gain.setTargetAtTime(0, t, .4); s.stop(t + 3) } if (on && ending) { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = ending; g.gain.value = 2.2; s.connect(g).connect(out); s.start(ctx.currentTime + .02); dawn = { s, g } } }
  // The score steps back for a moment, so a warning or a great blow is heard.
  const giveWay = (t, to, long) => { duck.gain.cancelScheduledValues(t); duck.gain.setTargetAtTime(to, t, .012); duck.gain.setTargetAtTime(1, t + long, .18) }
  let compose; const written = new Promise(r => { compose = r }), write = async () => { await written; const list = []; for (const name of [...stems, 'rest']) { await new Promise(r => setTimeout(r, 40)); list.push(await record(name)) } return list }
  const wake = () => { prepare(); compose(); return ctx.resume() }
  // One-shots. `o` is where the sound comes from, `t` when it starts.
  const thud = (o, t, f, g, time = .3) => { v.tone(o, t, f * 2.4, f, time, g, 'sine', 0, time * .4); v.tone(o, t, f * 7, f * 3.2, time * .3, g * .30, 'triangle'); v.air(o, t, 1500, 200, .6, .05, g * .5, 'lowpass') }
  const clang = (o, t, f, g, time) => { v.metal(o, t, f, g, time, [1, 1.53, 2.31, 3.17, 4.9]); v.air(o, t, 6000, 3200, 1, .04, g) }
  const wet = (o, t, g) => { v.air(o, t, 1500, 260, 1.1, .20, g); v.air(o, t + .03, 700, 190, 2.4, .26, g * .8) }
  const whoosh = (o, t, low, high, time, g) => v.air(o, t, low, high, 1.5, time, g, 'bandpass', time * .5)
  const growl = (o, t, from, to, time, g) => { for (const k of [1, 1.02, 1.51]) v.tone(dirty, t, from * k, to * k, time, g * .5, 'sawtooth', time * .2); v.air(o, t, from * 9, to * 9, 3, time, g * .4, 'bandpass', time * .2) }
  // The Prior's three great calls, each lower and longer than the last: he
  // comes with his bell, breaks open like a struck kiln, and ends on a horn.
  const toll = [1, 1.19, 1.5, 2, 2.74]
  const calls = {
    1(o, t) { growl(o, t, 58, 40, 1.9, .9); v.metal(o, t, 73, .5, 4.2, toll); v.metal(o, t + .7, 88, .3, 3.4, toll); thud(o, t, 36, 1, .7); v.air(o, t, 1800, 120, .6, 1.3, .7, 'lowpass') },
    2(o, t) { growl(o, t, 74, 34, 1.8, 1); clang(o, t, 147, .34, 1.8); v.air(o, t, 5200, 300, .7, .5, .9); thud(o, t, 34, 1.1, .8); v.metal(o, t + .05, 65, .45, 4, toll); for (let i = 0; i < 5; i++) v.air(o, t + .10 + i * .07, 2400 - i * 320, 600, 2, .07, .5) },
    3(o, t) { growl(o, t, 92, 28, 2.6, 1.1); for (const k of [1, 1.006, 1.5]) v.tone(dirty, t + .15, 87 * k, 82 * k, 2, .3, 'sawtooth', .12); v.metal(o, t, 55, .55, 5, toll); thud(o, t, 30, 1.2, 1); for (let i = 1; i < 4; i++) thud(o, t + i * .34, 38, .8 - i * .15, .4); v.air(o, t, 3000, 80, .4, 1.8, 1, 'lowpass') }
  }
  const inked = {
    cut(o, t, k) { v.air(o, t, 9500, 2200, 1.4, .16, .7 * k); v.metal(o, t, 1480, .16 * k, .7, [1, 1.51, 2.76]) }, sweep(o, t, k) { whoosh(o, t, 500, 3200, .30, 1.1 * k); v.metal(o, t + .04, 1108, .13 * k, .7, [1, 1.51, 2.76]) },
    slam(o, t, k) { v.tone(o, t, 52, 24, .5, .8 * k); v.air(o, t, 1300, 160, .6, .22, .7 * k, 'lowpass') }, parry(o, t, k) { v.metal(o, t, 2093, .16 * k, 1.5, [1, 1.5, 2.41]); v.metal(o, t + .01, 1046, .12 * k, 1.3) },
    execute(o, t, k) { v.metal(o, t, 185, .30 * k, 1.1, [1, 1.41, 2.1, 3.3]); v.air(o, t, 6500, 900, 1, .16, .6 * k) }, boss(o, t, k) { v.metal(o, t, 73, .5 * k, 3, toll); v.tone(o, t, 48, 27, .8, .7 * k) },
    burst(o, t, k) { v.air(o, t, 2600, 300, .5, .4, .8 * k, 'lowpass'); v.tone(dirty, t, 80, 46, .4, .3 * k, 'sawtooth') }, ring(o, t, k) { v.metal(o, t, 392, .22 * k, 1.4, [1, 1.19, 1.5, 2]); v.tone(o, t, 98, 65, .5, .4 * k, 'triangle') }, thrust(o, t, k) { whoosh(o, t, 900, 5200, .22, 1.1 * k); v.metal(o, t, 740, .14 * k, .5) }
  }
  const play = {
    // A shearing throw followed by short vortices as the teeth pass.
    // The catch sounds only on contact, even on a very short throw.
    sunblade(o, t) {
      v.air(o, t, 6500, 900, 1.3, .25, .64)
      v.tone(o, t, 1280, 270, .30, .13, 'triangle', .018)
      for (let i = 0; i < 5; i++) whoosh(o, t + .045 * i, 750, 3400 - 270 * i, .083, .57 - .064 * i)
    },
    sunhit(o, t, e) {
      v.metal(o, t, e.returning ? 1270 : 930, .12, .29, [1, 1.71, 3.6])
      if (e.amplified) { thud(o, t, 59, .72, .24); v.air(o, t, 8500, 3100, .9, .16, .42) }
    },
    catch(o, t, e) {
      if (e.blocked) { clang(o, t, 290, .20, .42); return }
      v.air(o, t, 400, 3200, 1, .085, .6, 'bandpass', .046)
      clang(o, t + .035, 685, .17, .54); thud(o, t + .035, 88, .46, .16)
    },
    // Stone giving way, a pair of links going taut, then all the pins
    // breaking at once. Each follows its own simulation event.
    gravebind(o, t) {
      thud(o, t, 44, .76, .45)
      whoosh(o, t, 370, 2700, .53, .59)
      v.tone(o, t, 71, 235, .64, .17, 'triangle', .12)
    },
    bound(o, t) {
      clang(o, t, 1470, .082, .18)
      v.metal(o, t + .044, 823, .12, .28, [1, 1.89, 4.76])
    },
    gravebreak(o, t, e) {
      whoosh(o, t, 920, 215, .29, .96)
      thud(o, t + .022, 38, e.hits ? 1.2 : .73, .57)
      v.air(o, t + .018, 5200, 320, .72, .49, .67)
      for (let i = 0; i < 4; i++) v.metal(o, t + i * .031, 1750 - 312 * i, .061, .48, [1, 1.47, 3.26])
    },
    dashcut(o, t) {
      whoosh(o, t, 290, 4700, .24, 1.26)
      v.air(o, t + .063, 7300, 1900, 1, .19, .52, 'bandpass', .056)
    },
    cutHit(o, t) { thud(o, t, 64, .62, .2); v.metal(o, t, 540, .11, .27, [1, 2.33, 4.6]) },
    // A bell hitting stone, the singing edge of a thrown sword and the
    // much shorter crackle of a discharge. The forks share a sound.
    bellfall(o, t, e) {
      const k = e.echo ? .72 : 1
      thud(o, t, e.echo ? 55 : 40, k, .43)
      v.metal(o, t, e.echo ? 268 : 168, .23 * k, 1.32, toll)
      v.air(o, t, 900, 160, .62, .33, .66 * k, 'lowpass')
    },
    bloodrush(o, t) { v.tone(o, t, 180, 810, .26, .21, 'triangle', .035); v.air(o, t, 700, 4200, .8, .22, .22) },
    requiem(o, t, e) {
      whoosh(o, t, 900, 4800, e.life, .9)
      v.tone(o, t, 1150, 350, e.life, .13, 'triangle', .03)
      v.metal(o, t, e.execution ? 1080 : 730, .075, .58, [1, 1.76, 3.24])
    },
    stormglass(o, t, e) {
      v.air(o, t, 7200, 230, 1.4, .115, .55 + .3 * e.power)
      v.tone(o, t, 1300, 69, .065, .12 + .06 * e.power, 'sawtooth')
    },
    coldfront(o, t) { v.metal(o, t, 1490, .13, .78, [1, 1.43, 2.72]); v.air(o, t, 3400, 6000, .8, .52, .55) },
    // Each gun has a voice, and says how it is doing: spun up, hot, or carrying a full charge.
    shot(o, t, e, d) {
      if (e.gun === 'mortar') { v.tone(o, t, 150, 34, .34, 1, 'triangle', 0, .16); v.air(o, t, 620, 180, .8, .30, .7); v.metal(o, t + .05, 196, .10, .35); return }
      if (e.gun === 'longgun') { const k = e.lance ?? 0; v.tone(o, t, 210 - 90 * k, 40 - 12 * k, .13 + .45 * k, .75 + .4 * k, 'triangle'); v.air(o, t, 3800, 420, .7, .10 + .35 * k, .7 + .3 * k); if (k > .9) { v.air(o, t + .04, 1200, 90, .5, .8, .6, 'lowpass'); v.metal(o, t, 330, .14, 1.1) } else if (e.beat) v.metal(o, t, 990, .09, .3); return }
      const heavy = d.combat.slug >= 3, k = e.warm ? 1 - .35 * e.heat : 1 + .18 * (e.spin ?? 0); v.tone(o, t, (heavy ? 95 : 170) * k, 38, heavy ? .4 : .11, .8, 'triangle'); v.air(o, t, (heavy ? 700 : 1700) * k, 260, .7, heavy ? .4 : .10, .7)
    },
    // What the weapons save up and spend.
    momentum: (o, t, e) => v.metal(o, t + .03, [0, 294, 349, 440, 587][e.n] ?? 587, .13 + .03 * e.n, .4), spent(o, t) { v.tone(o, t, 294, 147, .30, .07, 'triangle') },
    charged(o, t) { v.metal(o, t, 1318, .13, .5); v.tone(o, t, 659, 662, .22, .10, 'triangle') }, onbeat: (o, t, e) => v.metal(o, t, 784 * [1, 1, 1.122, 1.335][e.n ?? 1], .11, .28), loaded(o, t) { v.air(o, t + .08, 2600, 1200, 2, .05, .3); v.metal(o, t + .10, 440, .13, .35) },
    redhot(o, t) { v.air(o, t, 900, 4200, 1.1, .5, .35, 'bandpass', .25); v.metal(o, t + .02, 196, .12, .7) }, vented(o, t, e) { const k = e.power; v.air(o, t, 2600, 140, .5, .25 + .7 * k, .4 + .6 * k, 'lowpass'); v.tone(o, t, 96, 26, .3 + .6 * k, .4 + .6 * k); if (e.red) { growl(o, t, 90, 40, .8, .5); v.air(o, t + .05, 5200, 1500, .8, .7, .35) } },
    reloaded(o, t) { v.air(o, t + .10, 1900, 900, 2, .05, .3); v.metal(o, t + .12, 247, .10, .3) }, stuck(o, t) { thud(o, t, 95, .35, .10); v.metal(o, t, 523, .10, .22) }, shellhop: (o, t, e) => v.metal(o, t, 392, Math.min(.12, .012 * e.speed), .2), headshot: (o, t) => v.metal(o, t, 1175, .20, .35), clink: (o, t, e) => v.metal(o, t, 2350, Math.min(.04, .012 * e.power), .12),
    swing(o, t, e) { e.clip === 'cleave' ? (whoosh(o, t + .22, 200, 1300, .5, 1.7), v.tone(o, t + .1, 55, 95, .5, .25, 'sine', .3)) : e.clip === 'whirl' ? (whoosh(o, t + .12, 260, 1500, .36, .6), whoosh(o, t + .34, 300, 1900, .36, .7)) : (whoosh(o, t + .12, 380, 2300, .28, 1.5), v.air(o, t + .16, 5200, 2600, 1.2, .14, .28, 'bandpass', .07)) },
    landed(o, t, e) { if (e.heavy) { thud(o, t, 38, 1.1, .5); wet(o, t, .8); clang(o, t, 210, .16, .4) } else { v.air(o, t, 2600, 700, 1.2, .10, .6); thud(o, t, 48, 1.2, .26); wet(o, t, .35) } },
    // The two blows of a finish: the first opens it, the last ends it.
    struck(o, t, e) { if (e.by === 'stormglass') return; if (e.by === 'shot') { v.air(o, t, 1900, 600, 1, .07, 1.3); v.tone(o, t, 280, 130, .06, .3, 'triangle') } else if (e.by !== 'execute') { wet(o, t, 1.3); v.air(o, t, 3400, 1300, 1.4, .06, 1.3); v.tone(o, t, 260, 110, .07, .3, 'triangle') } else if (e.n < 9) { thud(o, t, 54, .8, .25); v.air(o, t, 2400, 700, 1, .10, .7); wet(o, t, .6) } else { thud(o, t, 36, 1.1, .7); v.air(o, t, 5200, 900, .8, .16, .9); wet(o, t + .02, 1.1); clang(o, t, 196, .22, .9); v.air(o, t + .12, 900, 120, .6, .7, .5, 'lowpass') } },
    blocked(o, t) { clang(o, t, 480, .34, .3); v.air(o, t, 1100, 500, 1.6, .07, .8); thud(o, t, 82, .6, .15) }, guard(o, t) { clang(o, t, 250, .30, .9); v.air(o, t, 3800, 500, .6, .35, 1); for (let i = 0; i < 5; i++) v.air(o, t + .04 + i * .055, 1500 - i * 170, 480, 3, .06, .9 - i * .1); thud(o, t, 52, .8, .35) }, staggered(o, t) { v.metal(o, t, 392, .18, .6); growl(o, t, 150, 70, .35, .3) },
    felled(o, t, e) { v.air(o, t, 420, 90, .8, .5, .30); if (e.fate === 'burst') { v.air(o, t, 1800, 120, .4, .45, .7, 'lowpass'); thud(o, t, 40, .7, .4) } else if (e.fate === 'fall') thud(o, t + .32, 52, .45, .22); growl(o, t, e.kind === 'vastling' ? 420 : 170, e.kind === 'vastling' ? 130 : 60, .34, .22) },
    execute(o, t) { thud(o, t, 74, .6, .2); clang(o, t, 330, .12, .3); v.air(o, t + .05, 200, 2600, .9, .5, .4, 'bandpass', .42); v.tone(o, t + .02, 73, 110, .6, .3, 'triangle', .35) },
    severed(o, t) { v.air(o, t, 7000, 1600, 1, .12, .8); clang(o, t, 620, .2, .5); wet(o, t + .02, 1); thud(o, t + .02, 34, 1.1, .6) },
    parried(o, t) { clang(o, t, 880, .30, 1.6); clang(o, t, 1318, .18, 1.1); v.metal(o, t, 2637, .07, .8); v.air(o, t, 7000, 3800, .8, .05, .8); thud(o, t, 72, .6, .2) }, evaded(o, t) { whoosh(o, t, 2400, 500, .3, 1.1); v.tone(o, t, 660, 990, .35, .22, 'sine', .04) }, returned(o, t) { clang(o, t, 740, .3, .5); v.tone(o, t, 300, 1400, .3, .25, 'triangle') },
    locked(o, t) { v.air(o, t, 5200, 1400, .8, 1, .35); v.metal(o, t, 520, .12, .5) }, cooled: (o, t) => v.metal(o, t, 880, .16, .3), charge(o, t) { v.air(o, t, 240, 1100, .8, .42, .8); thud(o, t, 42, .7, .32) },
    rammed(o, t) { thud(o, t, 58, 1, .26); clang(o, t, 220, .26, .35); v.air(o, t, 1400, 260, .7, .22, .9) }, wallhit(o, t) { thud(o, t, 55, .9, .3); v.air(o, t, 900, 140, .5, .5, .6, 'lowpass'); v.air(o, t + .09, 2400, 900, 1, .3, .2) },
    gather(o, t) { v.tone(dirty, t, 60, 420, .45, .3, 'sawtooth', .3); v.air(o, t, 200, 4000, 1, .45, .5, 'bandpass', .4) }, burst(o, t) { v.tone(o, t, 120, 20, 1.4, 1.1); v.air(o, t, 3000, 90, .3, 1.2, 1, 'lowpass'); v.metal(o, t, 98, .3, 2.6) }, blast(o, t) { v.tone(o, t, 88, 24, .8, 1); v.air(o, t, 900, 70, .4, .8, .8, 'lowpass') },
    windup(o, t, e) { if (e.show) { const w = e.wind; v.air(o, t, 160, 1500 + 500 * e.show, 1.1, w, .7, 'bandpass', w * .9); v.tone(dirty, t, 38, 70 + 12 * e.show, w, .34, 'sawtooth', w * .85); v.metal(o, t, 82, .18, 2.2, toll); return }
      const big = e.kind === 'bearer' || e.kind === 'prior'; e.kind === 'vastling' ? growl(o, t, 260, 620, .28, .26) : growl(o, t, big ? 48 : 95, big ? 100 : 190, big ? .7 : .35, big ? .5 : .25); if (e.act === 'slam' || e.act === 'sweep') v.metal(o, t, 233, .10, .5) },
    slam(o, t) { v.tone(o, t, 74, 22, .8, 1.2); v.air(o, t, 500, 60, .5, .6, .9, 'lowpass'); v.air(o, t + .06, 2600, 700, .8, .4, .25) }, bolt(o, t) { v.tone(o, t, 900, 240, .34, .42, 'sawtooth'); v.air(o, t, 700, 2600, 2, .3, 1) }, boltHit(o, t) { v.air(o, t, 2200, 200, .7, .25, .5); thud(o, t, 60, .4, .2) },
    wounded(o, t, e) { v.tone(o, t, 110, 45, .28, .9, 'triangle'); clang(o, t, 196, .26, .4); v.air(o, t, 1100, 250, .7, .14, .5); if (e.n > 15) thud(o, t, 34, .8, .5) }, boot(o, t, e) { const n = Math.min(1.5, e.n ?? .7), low = e.side > 0 ? 1 : .92; v.tone(o, t, 78 * low, 28, .13 + .10 * n, .32 + .42 * n); v.air(o, t, 1500, 420, 1.2, .05 + .04 * n, .09 + .10 * n); v.metal(o, t + .012, 1150 * low, .010 + .008 * n, .07); if (n > .7) { v.tone(o, t, 46, 24, .30, .5 * (n - .5)); v.air(o, t + .03, 3200, 900, .8, .16, .05 * n) } },
    howl(o, t, e) { if (e.show) return calls[e.show](o, t); e.kind === 'prior' ? (growl(o, t, 62, 38, 1.7, .8), v.metal(o, t, 73, .4, 3, [1, 1.19, 1.5, 2.7])) : e.kind === 'vastling' ? (growl(o, t, 380, 880, .3, .3), growl(o, t + .28, 860, 230, .5, .34)) : growl(o, t, 130, 220, .6, .4) },
    plant(o, t) {
      thud(o, t, 48, .7, .25)
      clang(o, t + .007, 251, .21, .53)
      v.air(o, t + .03, 2500, 330, .8, .15, .24)
    },
    rewardReady(o, t) { v.metal(o, t, 1110, .075, .68, [1, 1.48, 2.15, 3.9]) },
    // A flare climbing, then the shell screaming down to meet it. The
    // impact itself comes from the blast event when the shell actually lands.
    signal(o, t) {
      thud(o, t, 81, .22, .65)
      v.air(o, t, 330, 2600, .6, .36, .38, 'bandpass')
      v.air(o, t + .36, 2900, 280, 1.8, .58, .54, 'bandpass', .38)
    },
    supply(o, t) { clang(o, t, 1020, .18, .46); v.air(o, t, 550, 3800, .9, .28, .29) },
    lift(o, t) { thud(o, t, 49, .5, .82); v.metal(o, t, 108, .38, 2.6, toll) },
    contact(o, t) { thud(o, t, 68, .24, .52); v.air(o, t, 440, 100, .8, .42, .32) },
    vesper(o, t) { v.metal(o, t, 131, .42, 3.4); v.tone(o, t, 55, 33, 1.6, .5) }, goal: (o, t) => v.metal(o, t, 262, .14, 1.2), silence(o, t) { [196, 247, 294].forEach((f, i) => v.metal(o, t + i * .12, f, .16, 2)) }, offer(o, t) { [330, 392, 494].forEach((f, i) => v.tone(o, t + i * .09, f, f, 1.4, .20, 'triangle', .02)) }, chosen(o, t) { clang(o, t, 330, .3, 1); v.tone(o, t, 165, 330, .5, .25, 'triangle', .1); thud(o, t, 48, .6, .3) },
    knock(o, t, e) { const g = { soft: .55, clear: 1.1, under: .8 }[e.how]; v.tone(o, t, 96, 58, .16, g, 'sine', 0, .05); v.air(o, t, 420, 160, 1.6, .06, g * .5, 'lowpass'); v.tone(o, t + .012, 190, 140, .05, g * .3, 'triangle') }, answer(o, t) { v.tone(o, t + .5, 104, 62, .2, .5, 'sine', 0, .05); v.tone(o, t + .5, 208, 200, .5, .05, 'triangle', .02) },
    lamp(o, t) { v.air(o, t, 300, 2400, .8, .7, .6, 'bandpass', .12); v.tone(o, t + .08, 98, 147, 1.4, .25, 'triangle', .2) }, relight(o, t) { play.lamp(o, t) }, snuff(o, t) { v.air(o, t, 2600, 180, .9, .8, .5); v.tone(o, t, 147, 73, 1.2, .3) },
    voice(o, t, e) { if (e.who === 'prior') growl(o, t, 58, 46, .9, .16); else v.tone(o, t, 262, 247, .7, .05, 'triangle', .1) }, doorshut(o, t) { v.tone(o, t, 62, 20, 1.8, 1.3); v.air(o, t, 700, 60, .5, 1.1, 1, 'lowpass'); clang(o, t + .05, 98, .4, 2.4) }, unsealed(o, t) { v.air(o, t, 160, 420, 1.2, 1.9, .5, 'bandpass', .5); v.tone(o, t, 44, 38, 2, .5, 'sine', .3) },
    retreat(o, t) { v.metal(o, t, 156, .3, 1.6); thud(o, t, 40, .9, .5) }, ringer(o, t, e) { v.metal(o, t, 110 + 20 * e.left, .4, 2.6, [1, 1.19, 1.5, 2.7]) }, scatter: (o, t) => growl(o, t, 900, 200, .7, .4), trouble(o, t) { v.metal(o, t, 98, .5, 3.4); growl(o, t + .3, 70, 110, .8, .5) }, prize(o, t) { [330, 415, 494, 659].forEach((f, i) => v.tone(o, t + i * .08, f, f, 1.2, .20, 'triangle', .02)) }, deed(o, t) { v.metal(o, t, 659, .16, 1.4) },
    hollow(o, t) { v.tone(o, t + .15, 150, 92, .5, .5, 'sine'); v.tone(o, t + .15, 300, 190, .3, .15, 'triangle') }, tombcrack(o, t) { v.air(o, t, 2400, 140, .5, .6, .9, 'lowpass'); thud(o, t, 42, 1, .4); v.tone(o, t + .1, 196, 294, 1, .2, 'triangle', .1) }, pound(o, t) { for (let i = 0; i < 7; i++) thud(o, t + i * .11, 40, .5 + .1 * i, .3) },
    slab(o, t) { v.air(o, t, 240, 90, .8, 2.4, .8, 'lowpass', .3); v.tone(o, t, 40, 32, 2.4, .5, 'sine', .3) }, climb(o, t, e) { const f = [330, 370, 415, 494, 554, 622, 659][e.n - 1]; v.tone(o, t, f, f, 2.2, .20, 'triangle', .04); v.metal(o, t, f * 2, .07, 2) }, daybreak(o, t) { rise(true); v.tone(o, t, 82, 82, 4, .10, 'triangle', 1.2) },
    bells(o, t) { for (const [d, f] of [[0, 98], [.7, 117], [1.3, 88]]) v.metal(o, t + d, f, .30, 3, [1, 1.19, 1.5, 2, 2.74]) }, walk(o, t) { v.tone(o, t, 165, 163, 1.6, .10, 'triangle', .3); v.metal(o, t + .2, 494, .06, 2) }, held(o, t) { v.metal(o, t, 392, .14, .9); v.metal(o, t + .10, 587, .12, 1.1) }, setoff(o, t) { v.metal(o, t, 1760, .20, .2); v.air(o, t, 5200, 2400, 2, .10, .8) }, rout: (o, t) => growl(o, t, 240, 110, .6, .35),
    // Each time the Prior is brought down, he answers lower.
    laid(o, t, e) { const n = e.phase ?? 1; thud(o, t, 40, 1.1, .8); v.air(o, t, 2200, 90, .5, 1.1, .9, 'lowpass'); v.metal(o, t, [0, 98, 87, 65][n] ?? 98, .4, 3.6, [1, 1.19, 1.5, 2, 2.74]); growl(o, t + .15, 170 - 30 * n, 48, 1.3, .7) },
    // The building's own voice. A warning is always a different sound from what it warns of.
    chip(o, t) { v.air(o, t, 2600, 900, 1.2, .08, .35); thud(o, t, 90, .25, .12) }, crack(o, t) { v.air(o, t, 3400, 500, .9, .22, .6); thud(o, t, 58, .6, .3); v.air(o, t + .12, 1800, 300, 1, .25, .25) },
    topple(o, t) { v.air(o, t, 130, 520, 1.4, .9, .7, 'bandpass', .5); v.tone(o, t, 52, 88, .9, .5, 'triangle', .4) }, crash(o, t) { v.tone(o, t, 70, 20, 1.1, 1.3); v.air(o, t, 1400, 70, .5, .9, 1, 'lowpass'); v.air(o, t + .1, 2600, 700, .9, .5, .3) }, shatter(o, t) { v.air(o, t, 2200, 180, .6, .5, .7, 'lowpass'); for (let i = 0; i < 4; i++) v.air(o, t + .08 + i * .07, 3000 - i * 400, 900, 1.6, .06, .22) },
    loosed(o, t) { for (let i = 0; i < 5; i++) v.metal(o, t + i * .07, 610 - i * 40, .10, .14); v.tone(o, t, 180, 90, .8, .25, 'triangle') }, sweep: (o, t) => whoosh(o, t, 130, 620, 1.2, 1.6), swept(o, t) { thud(o, t, 44, 1, .35); v.metal(o, t, 156, .3, 1.2) },
    omen(o, t) { v.air(o, t, 260, 1500, 1.6, 1.25, .5, 'bandpass', 1); v.tone(o, t, 70, 210, 1.25, .32, 'sawtooth', 1) }, flare(o, t) { v.air(o, t, 1500, 240, .5, 1.5, .8, 'lowpass'); v.tone(o, t, 64, 38, .9, .6) }, scorch: (o, t) => v.air(o, t, 4200, 1500, .8, .3, .35),
    toll(o, t, e) { v.metal(o, t, 98, .55, 4.2, [1, 1.19, 1.5, 2, 2.74]); v.tone(o, t, 49, 47, 2.4, .5, 'sine'); if (e.early) growl(o, t + .25, 70, 120, .7, .4) }, breach(o, t) { v.air(o, t, 900, 90, .5, .9, .8, 'lowpass'); thud(o, t, 40, .9, .5) },
    // Halfway: a horn from the side the gates will open on, well before they do.
    turned(o, t) { for (const [d, f] of [[0, 98], [.42, 131]]) for (const k of [1, 1.006, 1.5]) v.tone(dirty, t + d, f * k, f * k * .985, .7, .24, 'sawtooth', .08); v.tone(o, t, 98, 96, .5, .3, 'triangle', .05); v.tone(o, t + .42, 131, 128, .9, .35, 'triangle', .05) },
    floored(o, t) { thud(o, t, 62, .55, .22); v.metal(o, t + .03, 330, .06, .25) }, maimed(o, t) { v.air(o, t, 5200, 900, 1.2, .09, .5); wet(o, t + .01, .5); thud(o, t + .22, 80, .3, .14) },
    kneel(o, t) { thud(o, t + 1.35, 46, .6, .4); v.metal(o, t + 1.4, 220, .08, .8) },
    lesson(o, t) { v.metal(o, t, 185, .16, 1.1, [1, 1.41, 2.1]); growl(o, t, 80, 60, .5, .22) }, won(o, t) { if (!dawn) for (const [d, f] of [[0, 165], [.24, 247], [.48, 330], [.72, 415]]) { v.metal(o, t + d, f, .20, 3.4); v.tone(o, t + d, f, f, 2.4, .08, 'triangle', .05) } }, lost(o, t) { v.metal(o, t, 82, .5, 4.5, [1, 1.19, 1.5, 2.7]); v.tone(dirty, t, 110, 41, 2.4, .35, 'sawtooth', .1) },
    // A staged blow. The hit itself, a mark of its own for each kind, then the score
    // drops out and one low breath is held for as long as the picture is.
    impact(o, t, e) {
      const k = e.power ?? .5; v.tone(o, t, 66, 30, .55, .4 + .5 * k); v.air(o, t, 9000, 5000, .7, .05, .4); if (!e.hold) { v.air(o, t + .03, 1800, 120, .5, .5, .35, 'lowpass'); giveWay(t, .25, .24); return }
      const at = t + e.gather, long = e.hold; giveWay(t, .05, e.gather + long); inked[e.kind]?.(o, at, k); v.tone(dry, at, 41, 38, long, .30 * k, 'sine', long * .5); v.air(dry, at, 180, 420 + 500 * k, 1.4, long, .26 * k, 'bandpass', long * .85)
    },
    // And everything held back lands at once.
    release(o, t, e) { const k = { medium: .55, big: 1, final: 1.35 }[e.size] ?? .5; v.tone(o, t, 98, 24, .35 + .55 * k, .55 + .5 * k); v.air(o, t, 5200, 200, .5, .16 + .34 * k, .6 * k + .2, 'lowpass'); v.air(o, t, 700, 3400, 1.1, .22 * k, .5 * k, 'bandpass', .03); if (k > .9) v.air(o, t + .05, 900, 70, .4, .9 * k, .6, 'lowpass') }
  }
  // The same sound twice within a few milliseconds only makes noise.
  const gaps = { cutHit: .076, bound: .098, sunhit: .055, stormglass: .095, coldfront: .15, requiem: .075, felled: .07, landed: .05, blocked: .06, boot: .12, windup: .09, howl: .3, rammed: .05, wallhit: .08, boltHit: .05, bolt: .06, impact: .1, blast: .06, floored: .09, clink: .07, shellhop: .06, momentum: .08, struck: .05, maimed: .07, scorch: .3, chip: .08, omen: .4, flare: .4, shatter: .1, sweep: .3 }
  // Warnings, and how far the score gives way to each. Notes that belong to a tune stay in it.
  const warnings = { windup: .5, omen: .5, bolt: .45, turned: .3, crack: .5, topple: .35, loosed: .5, howl: .55, burst: .3, slam: .6, laid: .3, toll: .35, parried: .6 }
  const tuned = new Set(['won', 'climb', 'daybreak', 'offer', 'prize', 'silence', 'momentum', 'onbeat', 'charged', 'goal', 'deed', 'walk', 'held', 'answer', 'knock', 'vesper', 'toll', 'bells', 'ringer', 'trouble'])
  // Three steps apart and never the same one twice running, with a little drift on each.
  const drift = type => { const n = turns[type] = ((turns[type] ?? 0) + 1 + Math.floor(Math.random() * 2)) % 4, own = tuned.has(type); shade.pitch = own ? 1 : [1, .90, 1.09, .955][n] * (1 + .03 * (Math.random() - .5)); shade.gain = [1, .92, .96, 1.06][n]; shade.at = Math.random() * 1.4 }
  // What the weapon is doing between its sounds: barrels winding up, a shot
  // charging, a gauge near the red. One held note, turned up and down each frame.
  let hum = null, hot = false
  function whine(p, dt) {
    if (!awake()) return; const a = p.arms, idle = quiet || !a || p.over || p.offer, t = ctx.currentTime
    if (!hum) { const tone = ctx.createOscillator(), over = ctx.createOscillator(), low = ctx.createBiquadFilter(), g = ctx.createGain(), air = ctx.createBufferSource(), band = ctx.createBiquadFilter(), ag = ctx.createGain(); tone.type = 'sawtooth'; over.type = 'triangle'; low.type = 'lowpass'; band.type = 'bandpass'; band.Q.value = 2.5; g.gain.value = ag.gain.value = 0; air.buffer = hiss; air.loop = true; tone.connect(low); over.connect(low); low.connect(g).connect(dry); air.connect(band).connect(ag).connect(dry); for (const n of [tone, over, air]) n.start(); hum = { tone, over, low, g, band, ag } }
    // k: how far along it is. pitch, body and breath follow from it.
    const red = !!a?.red && !a.locked && p.heat >= a.red, k = idle ? 0 : a.red ? Math.max(0, (p.heat - .35) / .65) : a.tempo ? a.charge : a.gains ? a.spin : 0
    const [f, body, breath, at] = idle || k < .02 ? [hum.f ?? 90, 0, 0, 900] : a.red ? [58 + 40 * k, .025 + .05 * k + (red ? .03 : 0), .05 * k + (red ? .10 : 0), 500 + 2600 * k] : a.tempo ? [170 + 420 * k * k, .055 * k, .04 * k, 900 + 2600 * k] : [70 + 330 * k ** 1.4, .055 * k, .05 * k, 700 + 2300 * k]
    hum.f = f; for (const [n, v, slow] of [[hum.tone.frequency, f, .04], [hum.over.frequency, f * 2.01, .04], [hum.low.frequency, 300 + f * 4, .05], [hum.g.gain, body, .05], [hum.band.frequency, at, .05], [hum.ag.gain, breath, .06]]) if (Math.abs((n.heard ?? -1) - v) > v * .01 + 1e-4) { n.heard = v; n.setTargetAtTime(v, t, slow) }
    if (red && !hot && !idle) play.redhot(dry, t + .004); hot = red
  }
  return {
    prepare, compose: () => { prepare(); compose() }, wake, whine, get names() { return Object.keys(play) }, get ready() { return !!loops },
    volume(x) { level = x; if (gain) gain.gain.setTargetAtTime(x, ctx.currentTime, .05) },
    mute(on) { if (music && on !== quiet) { quiet = on; music.gain.cancelScheduledValues(ctx.currentTime); music.gain.setTargetAtTime(on ? 0 : 1.35, ctx.currentTime, on ? .12 : .4) } },
    // Called once a frame: the score follows the fight, and sinks under slow motion.
    score(p, dt) {
      if (!loops || quiet) return; const goal = threatOf(p), rate = goal > threat ? .7 : .4, tale = p.tale; threat += Math.max(-rate * dt, Math.min(rate * dt, goal - threat))
      // Layers come in on a half bar, like players. They may leave whenever they are not wanted.
      const now = Math.floor((ctx.currentTime - began) / (2 * BEAT)), beat = now !== bar, boss = !!p.boss && !p.boss.out && !p.over; bar = now; const mix = arrange(blend(threat, boss, !!tale && tale.phase !== 'fight' || !goal), Math.max(0, now >> 1))
      if (tale?.hush) for (const n of stems) mix[n] = 0; else if (p.stage === 5 && tale?.phase === 'fight') { if (tale.layers < 3) mix.metal = mix.call = mix.choir = 0; if (tale.layers < 2) mix.drums = 0 }
      for (const n of stems) { const was = loops[n].heard ?? -1; if (Math.abs(was - mix[n]) > .01 && (beat || mix[n] < was || n === 'boss')) { loops[n].heard = mix[n]; loops[n].gain.setTargetAtTime(mix[n], ctx.currentTime, mix[n] > was ? .10 : tale?.hush ? .5 : .35) } }
      const f = dawn ? 16000 : p.over || p.offer ? 700 : p.calm > 0 ? 1100 : 16000; if (veil.heard !== f) { veil.heard = f; veil.frequency.cancelScheduledValues(ctx.currentTime); veil.frequency.setTargetAtTime(f, ctx.currentTime, f > 9000 ? .16 : .05) }
    },
    // `at` is the listener: x, z and the way the camera faces.
    hear(events, doc, at) {
      if (!awake()) return; const t = ctx.currentTime + .004; let n = 0
      for (const e of events) { const f = play[e.type]; if (!f || t - (last[e.type] ?? -9) < (gaps[e.type] ?? .02) || n++ > 12) continue; last[e.type] = t; if (e.type === 'vesper' || e.type === 'lost') rise(false); drift(e.type); if (warnings[e.type]) giveWay(t, warnings[e.type], .32); let o = dry
        if (at && e.x !== undefined) { const dx = e.x - at.x, dz = e.z - at.z, far = Math.hypot(dx, dz); if (far > .6) { const g = ctx.createGain(); o = ctx.createStereoPanner(); g.gain.value = 1 / (1 + far * .07); o.pan.value = Math.max(-.75, Math.min(.75, (dx * Math.cos(at.aim) - dz * Math.sin(at.aim)) / (far + 1.5))); o.connect(g).connect(dry) } }
        f(o, t, e, doc) } shade.pitch = shade.gain = 1
    }
  }
}
