// Brief lights: a parry, a shell, a heap of embers, a bolt on its way. Every
// lit surface, the smoke and the mist read the same short list, so whatever
// burns also shows on what is near it. The list is kept short by choosing the
// ones that matter most each frame; the rest go on ageing unseen.
import * as T from 'three'
export const FLARES = 8
const POOL = 48
export const flares = { flareAt: { value: Array.from({ length: FLARES }, () => new T.Vector4(0, -99, 0, 1)) }, flareHue: { value: Array.from({ length: FLARES }, () => new T.Vector3()) }, flareCount: { value: 0 } }
export const flareReach = `uniform vec4 flareAt[${FLARES}]; uniform vec3 flareHue[${FLARES}]; uniform int flareCount;
float flareFade(float d2,float r){ float k=max(0.,1.-d2/(r*r)); return k*k/(.30+d2); }\n`
// For a standard material: each brief light as a true one, gloss and all.
export const flareLit = here => `for(int i=0;i<${FLARES};i++){ if(i>=flareCount) break; vec3 to=flareAt[i].xyz-${here}; float d2=dot(to,to); if(d2>flareAt[i].w*flareAt[i].w) continue;
  directLight.direction=normalize((viewMatrix*vec4(to,0.)).xyz); directLight.color=flareHue[i]*flareFade(d2,flareAt[i].w); directLight.visible=true; RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight); }\n`
const list = Array.from({ length: POOL }, () => ({ life: 0, age: 0, x: 0, y: 0, z: 0, vy: 0, r: 0, g: 0, b: 0, power: 0, range: 1, hold: 0, now: 0, steady: false })), sorted = list.slice(); let next = 0
// Sudden light adds up. Past this much in half a second each new one is dimmer,
// so a flurry of blows glows steadily where it would have flickered.
let spent = 0; const ENOUGH = 90
export function ignite(x, y, z, { hue, power = 20, range = 6, life = .3, rise = 0, hold = 0 }) {
  const o = list[next]; next = (next + 1) % POOL; const k = ENOUGH / (ENOUGH + spent); spent += power * k
  Object.assign(o, { life, age: 0, x, y, z, vy: rise, r: hue.r, g: hue.g, b: hue.b, power: power * k, range, hold, now: 0, steady: false }); return o
}
// A light that is where it is for this frame only: a bolt, a barrel, a bed of embers.
const held = Array.from({ length: 16 }, () => ({ x: 0, y: 0, z: 0, r: 0, g: 0, b: 0, now: 0, range: 1, steady: true })); let holds = 0
export function keepLit(x, y, z, hue, power, range) { if (holds >= held.length || power <= .01) return; const o = held[holds++]; o.x = x; o.y = y; o.z = z; o.r = hue.r; o.g = hue.g; o.b = hue.b; o.now = power; o.range = range }
export function douse() { for (const o of list) o.life = 0; holds = 0; spent = 0; flares.flareCount.value = 0 }
// dim: how much of the sudden light to show, less in comfort mode and beside an inked picture.
export function burn(dt, x, z, dim = 1) {
  spent *= Math.exp(-dt * 3.2); let n = 0; sorted.length = 0
  for (const o of list) { if (!(o.life > 0)) continue; o.age += dt; if (o.age >= o.life) { o.life = 0; continue } o.y += o.vy * dt
    // Up in a frame or two, then away quickly at first and slowly at the end, the way hot metal fades.
    const u = Math.max(0, o.age - o.hold) / (o.life - o.hold), k = (1 - u) ** 2; o.now = o.power * k * Math.min(1, .55 + o.age * 30) * dim; sorted.push(o) }
  for (let i = 0; i < holds; i++) sorted.push(held[i]); holds = 0
  const worth = o => o.now * o.range / (1 + ((o.x - x) ** 2 + (o.z - z) ** 2) / 60); for (const o of sorted) o.worth = worth(o); sorted.sort((a, b) => b.worth - a.worth)
  // The least of those shown fades toward the first left out, so none blinks as they change places.
  const floor = sorted[FLARES]?.worth ?? 0
  for (const o of sorted) { if (n >= FLARES || o.now < .02) break; const k = o.now * (1 - floor / o.worth); flares.flareAt.value[n].set(o.x, o.y, o.z, o.range); flares.flareHue.value[n++].set(o.r * k, o.g * k, o.b * k) }
  flares.flareCount.value = n; return n
}
