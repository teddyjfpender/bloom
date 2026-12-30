// The rules by themselves, for tests and bots: no page, no clock.
import { readFileSync } from 'node:fs'
import { held, rooms } from '../abi.js'
import { packDeck } from '../data/deck.js'
const code = new WebAssembly.Module(readFileSync(new URL('../wasm/watch.wasm', import.meta.url)))
export function start(seed = 1, night) {
  const e = new WebAssembly.Instance(code, {}).exports; e.__wasm_call_ctors?.()
  const words = e.watch_words() >>> 0, [deck, s] = rooms(e, ['Deck'], ['State', words])
  packDeck(deck, seed, night); e.boot(s.ptr, deck.ptr)
  const rig = {
    s, me: s.me, world: s.world, input: s.input, deck, e, seq: 0, events: [],
    // keys: names from abi.held; stick: [x, y]. Presses are found from what was held before.
    tick(keys = [], stick = [0, 0]) {
      let down = 0; for (const k of keys) down |= held[k]; const i = s.input
      i.pressed = down & ~i.held; i.held = down; i.move_x = stick[0]; i.move_y = stick[1]; i.seq = ++rig.seq
      e.tick(s.ptr); rig.events = Array.from({ length: s.event_count }, (_, n) => { const v = s.events[n]; return { tag: v.tag, who: v.who, kind: v.kind, value: v.value, x: v.x, y: v.y, z: v.z, nx: v.nx, ny: v.ny, nz: v.nz, a: v.a, b: v.b } }); return rig.events
    },
    run(ticks, keys, stick) { const all = []; for (let n = 0; n < ticks; n++) all.push(...rig.tick(keys, stick)); return all },
    ask(what, choice) { s.input.choice = choice; e.ask(s.ptr, what) },
    // Turn to look at a point. Yaw 0 looks along -z and grows to the left.
    face(x, z, y) { const dx = x - s.me.x, dz = z - s.me.z; s.input.yaw = Math.atan2(-dx, -dz); if (y !== undefined) s.input.pitch = Math.atan2(y - s.me.y - s.me.eye, Math.hypot(dx, dz)) },
    // The middle of a head, by where the foe lies in the list.
    head: f => { const i = s.foes.indexOf(f); return [0, 1, 2].map(n => e.head_at(s.ptr, i, n)) },
    foes: () => s.foes.filter(f => f.on && f.state !== 8), hash() { let h = 2166136261; for (let i = 0; i < words; i++) h = Math.imul(h ^ s.u[i], 16777619); return h >>> 0 }
  }
  return rig
}
