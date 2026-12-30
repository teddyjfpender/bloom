// Every sound is synthesised, so there is nothing to load or license.
export function createSound() {
  let ctx, out, hiss, drone
  const wake = () => {
    if (ctx) return ctx.resume(); ctx = new AudioContext(); out = ctx.createDynamicsCompressor(); const gain = ctx.createGain(); gain.gain.value = .5; out.connect(gain).connect(ctx.destination)
    hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    drone = ctx.createGain(); drone.gain.value = 0; drone.connect(out)
    for (const [f, g] of [[41, .16], [61.6, .09], [82.7, .05]]) { const o = ctx.createOscillator(), v = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = f; const low = ctx.createBiquadFilter(); low.frequency.value = 190; v.gain.value = g; o.connect(low).connect(v).connect(drone); o.start() }
  }
  const tone = (from, to, time, gain, type = 'sine', delay = 0) => { const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + time); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.0001, t + time); o.connect(g).connect(out); o.start(t); o.stop(t + time) }
  const air = (freq, q, time, gain, to = freq, type = 'bandpass', delay = 0) => { const t = ctx.currentTime + delay, n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); n.buffer = hiss; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(to, t + time); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.0001, t + time); n.connect(f).connect(g).connect(out); n.start(t, Math.random()); n.stop(t + time) }
  const bell = (f, gain, time) => [1, 2.01, 2.76, 5.4].forEach((k, i) => tone(f * k, f * k * .998, time / (1 + i * .6), gain / (1 + i * 1.4)))
  const play = {
    shot: d => { const heavy = d.combat.slug >= 3; tone(heavy ? 95 : 170, 38, heavy ? .4 : .11, .8, 'triangle'); air(heavy ? 700 : 1700, .7, heavy ? .4 : .10, .7, 260) },
    swing: () => air(380, 1.6, .34, .5, 1500, 'bandpass', .18), landed: () => { air(2600, 1.2, .10, .7, 700); tone(130, 42, .22, .9) },
    struck: () => air(900, 1, .07, .28, 300), felled: () => { air(420, .8, .5, .35, 90); tone(210, 55, .3, .25, 'sawtooth') },
    blast: () => { tone(88, 24, .8, 1); air(900, .4, .8, .8, 70, 'lowpass') }, slam: () => { tone(70, 26, .5, 1); air(320, .6, .4, .7, 80, 'lowpass') }, windup: () => tone(90, 230, .5, .12, 'sawtooth'),
    burst: () => { tone(120, 20, 1.4, 1.1); air(3000, .3, 1.2, 1, 90, 'lowpass'); bell(98, .35, 2.6) }, gather: () => tone(60, 420, .45, .3, 'sawtooth'), charge: () => { air(240, .8, .45, .8, 900); tone(75, 45, .3, .6) },
    wounded: () => { bell(330, .30, .35); tone(110, 50, .25, .8, 'triangle') }, boot: () => { tone(72, 34, .14, .5); air(2200, 2, .035, .10) }, locked: () => { air(5200, .8, 1, .4, 1400); bell(520, .12, .5) }, cooled: () => bell(880, .07, .25), vesper: () => { bell(131, .5, 4); bell(131, .4, 4) }, silence: () => bell(196, .3, 3)
  }
  return { wake, mute: on => { if (drone) drone.gain.setTargetAtTime(on ? 0 : .9, ctx.currentTime, .6) }, hear(events, doc) { if (ctx?.state === 'running') for (const e of events.slice(0, 8)) play[e.type]?.(doc, e) } }
}
