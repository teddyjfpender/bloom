// The pose module with the map laid under it, for tests and tools: no page.
import { rooms, structs } from '../abi.js'
const wide = name => structs[name].reduce((n, [, , c]) => n + c, 0)
export const layMap = (pack, deck) => { pack.floors_n = deck.floors_n; pack.blocks_n = deck.blocks_n; for (const [k, name] of [['floors', 'Floor'], ['blocks', 'Block']]) pack.u.set(deck.u.subarray(deck.at[k], deck.at[k] + wide(name) * pack[k].length), pack.at[k]) }
export function morgue(bytes, deck) { const e = new WebAssembly.Instance(new WebAssembly.Module(bytes), {}).exports; e.__wasm_call_ctors?.(); const [p] = rooms(e, ['DeadPack', e.dead_words() >>> 0]); p.dt = 1 / 60; layMap(p, deck); return { p, run: () => e.dead(p.ptr) } }
