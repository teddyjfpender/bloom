import { lend } from '../arms/noise.js'
// Sound. BLOCKOUT: short made-up noises placed left and right, so that nobody is
// struck without hearing it come. The systems' owner replaces them.
export function createSound() {
  let ctx, out, hiss, level = .7; const lately = new Map()
  // Opening the sound device can take a quarter of a second, so it is done while loading and only woken by the first press.
  const prepare = () => { if (!ctx) try { ctx = new AudioContext(); out = ctx.createDynamicsCompressor(); const g = ctx.createGain(); g.gain.value = level; out.connect(g).connect(ctx.destination); out.gain_ = g; lend(ctx, out); hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = hiss.getChannelData(0); let q = 7; for (let i = 0; i < d.length; i++) d[i] = (q = q * 16807 % 2147483647) / 1073741823.5 - 1 } catch { } }, wake = () => { prepare(); ctx?.resume?.() }
  const env = (g, t, gain, time, rise = .002) => { g.gain.setValueAtTime(1e-4, t); g.gain.linearRampToValueAtTime(gain, t + rise); g.gain.exponentialRampToValueAtTime(1e-4, t + time) }
  const at = pan => { const p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(out); return p }
  const air = (to, f, f2, q, time, gain, type = 'bandpass', rise) => { const t = ctx.currentTime, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = hiss; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f2, t + time); env(g, t, gain, time, rise); s.connect(b).connect(g).connect(to); s.start(t, Math.random() * .9); s.stop(t + time) }
  const tone = (to, f, f2, time, gain, type = 'sine', rise) => { const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + time); env(g, t, gain, time, rise); o.connect(g).connect(to); o.start(t); o.stop(t + time) }
  return {
    prepare, wake, volume(v) { level = v; if (out) out.gain_.gain.value = v }, ready: () => ctx?.state === 'running',
    step({ events, me, look }) {
      if (ctx?.state !== 'running') return; const now = ctx.currentTime
      for (const e of events) {
        // The same sound no more than once in 35 ms.
        if (now - (lately.get(e.tag) ?? -1) < .035) continue; lately.set(e.tag, now)
        const dx = e.x - me.x, dz = e.z - me.z, d = Math.hypot(dx, dz), pan = d < .5 ? 0 : (dx * Math.cos(look.yaw) - dz * Math.sin(look.yaw)) / Math.max(d, 1) * .8, k = 1 / (1 + d * d / 60), to = at(pan), r = .94 + Math.random() * .12
        if (e.tag <= 20) continue // the weapons' own sounds are in arms/noise.js
        if (e.tag === 1 && !e.a) { const big = e.kind === 2 || e.kind === 3; air(to, big ? 2600 : 3400, 300, .5, big ? .32 : .2, .9, 'lowpass'); tone(to, (big ? 120 : 165) * r, 42, big ? .26 : .16, .8); air(to, 700, 220, .8, big ? .8 : .5, .12, 'bandpass', .02) }
        else if (e.tag === 2) tone(to, 1900, 1500, .03, .16, 'square'); else if (e.tag === 3) { tone(to, 1300 * r, 900, .035, .12, 'square'); air(to, 4200, 2400, 2, .05, .22) }
        else if (e.tag === 5) air(to, 500, 1900, 1.2, .16, .3, 'bandpass', .05); else if (e.tag === 30) { air(to, 900 * r, 240, .8, .11, .55 * k, 'lowpass'); if (e.kind === 1) tone(to, 1450 * r, 700, .07, .22 * k, 'triangle') }
        else if (e.tag === 31) { air(to, 420, 120, .7, .28, .6 * k, 'lowpass'); tone(to, 95 * r, 45, .24, .5 * k) } else if (e.tag === 33) { tone(to, 150 * r, 330 * r, .34, .24 * k, 'sawtooth', .12); air(to, 700, 1300, 3, .34, .35 * k, 'bandpass', .12) }
        else if (e.tag === 41) tone(to, 110 * r, 60, .13, .5 * k, 'triangle'); else if (e.tag === 42) { air(to, 1200, 400, 1, .18, .6 * k); tone(to, 260, 110, .1, .3 * k, 'square') } else if (e.tag === 50) { tone(to, 110, 44, .3, .9); air(to, 520, 160, .7, .22, .8, 'lowpass') }
        else if (e.tag === 53) air(to, 420 * r, 170, .8, .07, .16, 'lowpass'); else if (e.tag === 55) air(to, 300, 90, .7, .12, .3, 'lowpass'); else if (e.tag === 56) air(to, 900, 400, .7, .5, .2, 'bandpass', .04); else if (e.tag === 57) air(to, 1800, 700, .7, .2, .18)
        else if (e.tag === 80) { tone(at(0), 98, 97, 2.6, .35, 'sawtooth', .5); tone(at(0), 147, 146, 2.6, .2, 'sawtooth', .5) } else if (e.tag === 81) tone(at(0), 392, 390, 1.6, .2, 'triangle', .02); else if (e.tag === 87) { tone(to, 70, 38, .9, .7, 'triangle', .05); air(to, 260, 90, .7, .9, .5, 'lowpass', .1) }
        else if (e.tag === 84 && now - (lately.get('coin') ?? -1) > .1) { lately.set('coin', now); tone(at(0), 1320, 1310, .09, .05, 'triangle') } else if (e.tag === 86) tone(at(0), 660, 990, .16, .2, 'triangle')
      }
    }
  }
}
