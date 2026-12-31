// Impact frames: a great blow is staged. The fight all but stops as it lands, the
// picture turns to ink and stands at its strongest pose, then lets go. Blood
// decides the beat, the strokes and the safety limits (afterglow/studio/impact.blood);
// play.js holds the fight still for it, lens.js draws it.
//
// To ask for one, from inside the rules: impact(kind, size, [x, y, z], dir).
//   kind  one of `kinds`, which picks the drawing.
//   size  'small' (strokes only), 'medium' (.20 to .26 s of ink), 'big' (.60 to .90 s)
//         or 'final' (1.4 s, for the end of the night).
//   dir   the way the blow travels: a yaw in radians, or [x, y, z].
// Asking too often is safe: whatever comes too soon is drawn a size smaller.
const HEAD = 24, OUT = HEAD, RAYS = OUT + 8, SPAN = RAYS + 512, WEB = SPAN + 4, SLAB = WEB + 5760, WORDS = SLAB + 84
export const kinds = ['cut', 'slam', 'parry', 'execute', 'boss', 'sweep', 'burst', 'ring', 'thrust'], sizes = ['small', 'medium', 'big', 'final'], webQuads = 360, slabCount = 14
const powers = [.5, .65, .95, 1], stages = ['', 'gather', 'ink', 'release']
// What each blow is inked with: the page, the ink, one colour for anything
// burning, and whether the page itself is black. No page is bright white or red.
export const inks = {
  cut: { page: [.74, .69, .60], ink: [.022, .018, .022], hot: [.86, .30, .08], night: 0 },
  slam: { page: [.70, .63, .52], ink: [.028, .020, .016], hot: [.88, .36, .10], night: 0 },
  parry: { page: [.90, .87, .78], ink: [.018, .020, .030], hot: [.95, .66, .24], night: 1 },
  execute: { page: [.88, .80, .66], ink: [.020, .010, .012], hot: [.92, .34, .08], night: 1 },
  boss: { page: [.66, .67, .68], ink: [.014, .014, .024], hot: [.90, .32, .10], night: 0 },
  sweep: { page: [.76, .72, .64], ink: [.016, .018, .026], hot: [.88, .38, .12], night: 0 },
  burst: { page: [.88, .74, .52], ink: [.024, .012, .010], hot: [.94, .44, .12], night: 1 },
  ring: { page: [.68, .74, .72], ink: [.012, .020, .026], hot: [.80, .56, .24], night: 1 },
  thrust: { page: [.78, .75, .70], ink: [.016, .016, .024], hot: [.90, .40, .12], night: 0 }
}
function open(code) {
  const e = new WebAssembly.Instance(code).exports; e.__wasm_call_ctors?.()
  const base = e.blood_alloc(WORDS * 4, 16); if (!base) throw Error('Could not allocate the impact frames')
  const f = new Float32Array(e.memory.buffer, base, WORDS); f.fill(0); return { f, run: task => e.impact(base, task) }
}
const nth = (list, name, what) => { const i = list.indexOf(name); if (i < 0) throw Error(`Unknown impact ${what} ${name}`); return i }
// Busy from the moment a blow lands until its picture lets go.
const busy = f => !!f[3] && !!f[11] && f[2] < f[15] + f[12]
function land(f, run, kind, size, calm = false) { if (busy(f)) return false; f[0] = +calm; f[8] = nth(kinds, kind, 'kind'); f[16] = nth(sizes, size, 'size'); f[7] = powers[f[16]]; run(1); return true }
// The beat alone, for the rules: how fast the world turns while a blow is staged.
export function createBeat(code) {
  const { f, run } = open(code), beat = { pace: 1, stage: '', kind: '', size: '', gather: 0, hold: 0 }; run(3)
  return Object.assign(beat, {
    get busy() { return busy(f) },
    hit(kind, size) { if (!land(f, run, kind, size)) return false; if (f[11]) Object.assign(beat, { kind, size, gather: f[15], hold: f[12] }); return !!f[11] },
    step(dt) { if (!f[3]) { f[1] = Math.min(99, f[1] + dt); beat.stage = ''; return beat.pace = 1 } f[10] = dt; run(4); beat.stage = f[11] ? stages[f[19]] : ''; return beat.pace = f[18] },
    clear() { run(3); beat.pace = 1; beat.stage = '' }
  })
}
export function createImpact(code, { calm = false } = {}) {
  const { f, run } = open(code), at = [0, 0, 0], dir = [1, 0, 0], shock = { radius: 0, strength: 0, flat: 1 }; let small = false; run(3)
  const frame = { at, dir, blaze: 0, kind: 'cut', size: 'small', stage: '', mode: 0, amount: 0, zoom: 1, lines: 0, slash: 0, seed: 0, boil: 0, out: 0, shear: 0, sink: 0, drawn: 0, still: false, rays: f.subarray(RAYS, RAYS + 512), shock }
  return {
    // Comfort mode: the same pause, with strokes and a faint ring only, never the whole picture.
    calm,
    hit({ x = 0, y = 1.2, z = 0, kind = 'cut', size = 'medium', dir: way = 0, seed } = {}) {
      if (busy(f)) return false
      const old = f[9]; f[9] = seed === undefined ? (old + 1) % 9973 : Math.abs(Math.floor(seed)) % 9973; const flying = f[3] && f[11]; land(f, run, kind, size, this.calm); if (flying && size === 'small') { f[9] = old; return false }
      // How it is drawn: 1 shows bone through black bodies, 2 burns them away in fire.
      small = !f[11]; frame.size = size; frame.blaze = this.calm || small ? 0 : size === 'final' || kind === 'burst' ? 2 : size === 'medium' ? 1 : (f[9] * 7 + 3) % 5 < 3 ? 2 : 1; at[0] = f[4] = x; at[1] = f[5] = y; at[2] = f[6] = z
      if (typeof way === 'number') { dir[0] = Math.sin(way); dir[1] = 0; dir[2] = Math.cos(way) } else { dir[0] = way?.[0] ?? way?.x ?? 1; dir[1] = way?.[1] ?? way?.y ?? 0; dir[2] = way?.[2] ?? way?.z ?? 0 }
      return true
    },
    step(dt) {
      f[10] = dt; run(0); if (!f[3]) return null
      frame.mode = f[OUT]; frame.kind = kinds[frame.mode - 1]; frame.stage = stages[f[19]]; frame.amount = f[OUT + 1]; frame.zoom = f[OUT + 2]; frame.lines = f[OUT + 3]; frame.slash = f[OUT + 7]; frame.seed = f[9]; frame.boil = f[9] + Math.max(0, f[13]) * 17
      frame.out = f[20]; frame.shear = f[21]; frame.sink = f[22]; frame.drawn = f[23]; frame.still = f[18] <= 0
      // A small blow keeps its strokes to itself, off the edges of the picture.
      if (small) { frame.lines *= .7; for (let i = RAYS + 1; i < RAYS + 512; i += 4) if (f[i] > 2.9) f[i] = 0 }
      shock.radius = f[OUT + 4]; shock.strength = f[OUT + 5]; shock.flat = f[OUT + 6]; return frame
    },
    // Dropping a picture part way still counts as a change, so the rest stands.
    clear() { f[3] = 0; f[18] = 1 }
  }
}
// A web of cracks: four corners a quad, each x, z, across and out along the
// crack; and the slabs it heaves up, each x, z, yaw, lean, size and delay.
export function createFractures(code) {
  const { f, run } = open(code), out = { quads: 0, web: f.subarray(WEB, WEB + 5760), slabs: f.subarray(SLAB, SLAB + 84) }
  return (span, seed) => { f[SPAN] = span; f[SPAN + 2] = seed; run(2); out.quads = f[SPAN + 1]; return out }
}
// The one cheap noise that inks strokes and tears flame, for any shader here.
export const brush = `
  float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
  float tear(vec2 p){ return n2(p)*.55+n2(p*2.1+7.)*.29+n2(p*4.3+3.)*.16; }\n`
