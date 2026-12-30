// Impact frames: on a great blow the picture turns to ink for two to four
// frames. Blood decides the beat, the strokes and the safety limits
// (afterglow/studio/impact.blood); lens.js draws them.
const WORDS = 16 + 8 + 512 + 4 + 5760 + 84, OUT = 16, RAYS = 24, WEB = 540, SLAB = WEB + 5760
export const kinds = ['cut', 'slam', 'parry', 'execute', 'boss'], webQuads = 360, slabCount = 14
// What each blow is inked with: the page, the ink, one colour for anything
// burning, and whether the page itself is black. No page is bright white or red.
export const inks = {
  cut: { page: [.74, .69, .60], ink: [.022, .018, .022], hot: [.86, .30, .08], night: 0 },
  slam: { page: [.70, .63, .52], ink: [.028, .020, .016], hot: [.88, .36, .10], night: 0 },
  parry: { page: [.90, .87, .78], ink: [.018, .020, .030], hot: [.95, .66, .24], night: 1 },
  execute: { page: [.88, .80, .66], ink: [.020, .010, .012], hot: [.92, .34, .08], night: 1 },
  boss: { page: [.66, .67, .68], ink: [.014, .014, .024], hot: [.90, .32, .10], night: 0 }
}
function open(code) {
  const e = new WebAssembly.Instance(code).exports; e.__wasm_call_ctors?.()
  const base = e.blood_alloc(WORDS * 4, 16); if (!base) throw Error('Could not allocate the impact frames')
  const f = new Float32Array(e.memory.buffer, base, WORDS); f.fill(0); return { f, run: task => e.impact(base, task) }
}
export function createImpact(code, { calm = false } = {}) {
  const { f, run } = open(code), at = [0, 0, 0], dir = [1, 0, 0], shock = { radius: 0, strength: 0, flat: 1 }; let small = false; run(3)
  const frame = { at, dir, kind: 'cut', mode: 0, amount: 0, zoom: 1, lines: 0, slash: 0, seed: 0, rays: f.subarray(RAYS, RAYS + 512), shock }
  return {
    // Comfort mode: strokes and a faint ring only, never the whole picture.
    calm,
    // A lite hit keeps the strokes and the ring and leaves the picture alone. To
    // Blood, half calm means just that.
    // dir is the way the blow travels: a yaw in radians, or [x, y, z].
    hit({ x = 0, y = 1.2, z = 0, power = .6, kind = 'cut', dir: way = 0, seed, lite = false } = {}) {
      const id = kinds.indexOf(kind); if (id < 0) throw Error('Unknown impact ' + kind)
      // An inked picture finishes before another blow is taken.
      if (f[3] && f[11] && (f[14] || f[2] < f[12])) return false
      f[0] = this.calm ? 1 : lite ? .5 : 0; small = lite; f[4] = at[0] = x; f[5] = at[1] = y; f[6] = at[2] = z; f[7] = power; f[8] = id; f[9] = seed === undefined ? (f[9] + 1) % 9973 : Math.abs(Math.floor(seed)) % 9973
      if (typeof way === 'number') { dir[0] = Math.sin(way); dir[1] = 0; dir[2] = Math.cos(way) } else { dir[0] = way?.[0] ?? way?.x ?? 1; dir[1] = way?.[1] ?? way?.y ?? 0; dir[2] = way?.[2] ?? way?.z ?? 0 }
      run(1); return true
    },
    step(dt) {
      f[10] = dt; run(0); if (!f[3]) return null
      frame.mode = f[OUT]; frame.kind = kinds[frame.mode - 1]; frame.amount = f[OUT + 1]; frame.zoom = f[OUT + 2]; frame.lines = f[OUT + 3]; frame.slash = f[OUT + 7]; frame.seed = f[9] + Math.max(0, f[13]) * 17
      // A lite hit keeps its strokes to the blow itself, off the edges of the picture.
      if (small) { frame.lines *= .7; for (let i = RAYS + 1; i < RAYS + 512; i += 4) if (f[i] > 2.9) f[i] = 0 }
      shock.radius = f[OUT + 4]; shock.strength = f[OUT + 5]; shock.flat = f[OUT + 6]; return frame
    },
    // Dropping a picture part way still counts as a change, so the rest stands.
    clear() { f[3] = 0 }
  }
}
// A web of cracks: four corners a quad, each x, z, across and out along the
// crack; and the slabs it heaves up, each x, z, yaw, lean, size and delay.
export function createFractures(code) {
  const { f, run } = open(code), out = { quads: 0, web: f.subarray(WEB, WEB + 5760), slabs: f.subarray(SLAB, SLAB + 84) }
  return (span, seed) => { f[536] = span; f[538] = seed; run(2); out.quads = f[537]; return out }
}
// The one cheap noise that inks strokes and tears flame, for any shader here.
export const brush = `
  float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
  float tear(vec2 p){ return n2(p)*.55+n2(p*2.1+7.)*.29+n2(p*4.3+3.)*.16; }\n`
