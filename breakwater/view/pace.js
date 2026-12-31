import { createPace as adaptive } from '../../design/pace.js'

// The browser presents at its own refresh rate. High refresh can budget
// for more than 60 draws without changing Watch's 60 Hz rules. Require a
// sustained run of short intervals before treating a display as faster.
// A missed presentation is not evidence of a slower monitor.
export function createPace(mode='balanced') {
  let pace=adaptive(), rate=60, fresh=0, elapsed=0
  return {
    get rate() { return rate },
    get share() { return pace.share },
    reset(preference=mode) {
      mode=preference
      pace=adaptive()
      rate=60
      fresh=elapsed=0
    },
    step(dt,quiet) {
      if (dt<=0) return false
      if (mode==='fast' && rate<120) {
        if (dt<.0145 && dt>.003) { fresh++; elapsed+=dt }
        else fresh=elapsed=0
        if (fresh===18) {
          const hz=fresh/elapsed
          rate=Math.max(rate,hz>=113 ? 120 : hz>=94 ? 100 : hz>=85 ? 90 : 72)
          fresh=elapsed=0
        }
      }
      // The shared controller works in 60 Hz frame budgets. Converting
      // the display interval here leaves player input and physics alone.
      return pace.step(dt*rate/60, quiet, .72)
    },
    scene(density) {
      const fine=density>1.4
      const base=mode==='detail' ? fine ? .78 : 1 : mode==='fast' ? fine ? .52 : .74 : fine ? .62 : .85
      return base*pace.share
    },
    output(density) {
      return density>1.4 && (mode==='fast' || pace.share<.90) ? .85 : 1
    }
  }
}

// Hold the last 3D image after the camera, ink and sky have settled.
// Pad navigation, menu focus and audio continue at the display rate.
// Explicit draws (including a held studio frame) always bypass this.
export function createBackdrop() {
  let remaining=1
  return {
    invalidate() { remaining=1 },
    draw(dt,playing,manual) {
      if (playing || manual) { remaining=1; return true }
      if (remaining<=0) return false
      remaining-=Math.min(.1,dt)
      return true
    }
  }
}
