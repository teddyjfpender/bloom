// The memory the rules share with the page, in one place. Every word is 32 bits.
// `node breakwater/tools/abi.mjs` writes blood/abi.blood and the memory block in
// DESIGN.md from this file, so change it here and run that, then rebuild.
const s = text => text.trim().split(/\s+/).map(w => { const [name, kind] = w.split(':'), [, t, n] = /^([uf])(\d*)$/.exec(kind); return [name, t, +(n || 1)] })
export const structs = {
  Input: s('seq:u held:u pressed:u view:u move_x:f move_y:f yaw:f pitch:f cam_x:f cam_y:f cam_z:f assist:f choice:u flags:u spare:u2'),
  Arm: s('id:u refit:u mag:u reserve:u charge:f heat:f state:u t:f a:f b:f c:f d:f mods:u'),
  Me: s('x:f y:f z:f vx:f vy:f vz:f yaw:f pitch:f eye:f ground:f wade:f stance:u air:u hp:f hp_max:f hurt:f hurt_yaw:f slide:f sprint:f mantle:f down:f act:u act_t:f act_len:f slot:u aim:f kick_x:f kick_y:f spread:f held_by:u target:u target_far:f muzzle_blocked:u salvage:u earned:u kills:u heads:u gaffs:u ink:u5 lifelines:u parts:u belt:u belts:u tins:u line_cool:f gaff_cool:f use_kind:u use_id:u use_cost:u use_k:f use_why:u streak:u streak_t:f carry:u stride:f dip:f target_foe:u spare:u2'),
  Foe: s('on:u kind:u state:u act:u u:f x:f y:f z:f yaw:f vx:f vy:f vz:f fwd:f side:f hp:f hp_max:f role:u lost:u plate:f wet:f shock:f burn:f slow:f tether:u seed:u size:f fresh:u fate:u blow_x:f blow_y:f blow_z:f nx:f ny:f nz:f nh:f hit_high:f hit_side:f reel:f look:f way:u'),
  Thing: s('on:u kind:u state:u owner:u ttl:f x:f y:f z:f vx:f vy:f vz:f a:f b:f c:f d:f link:u'),
  Cable: s('on:u kind:u count:u state:u tension:f length:f spin:f spare:f node:f96'),
  World: s('round:u phase:u phase_t:f clock:f left:u alive:u tide:u next:u3 special:u water:f water_to:f storm:f wind_x:f wind_z:f sweep:f power:u open:u shut:u shut_t:f trap:u6 trap_t:f6 haul_at:u haul_t:f haul_a:u haul_b:u tank:f crane:f crane_to:f quest:u quest_bits:u quest_t:f boss:u boss_phase:u bolt_t:f bolt_x:f bolt_z:f boat:u boat_t:f over:u night:u boards:u turn_x:f turn_z:f spare:u9 remaining:u'),
  // Short runs. A post is a physical pickup or signal radius.
  Station: s('x:f z:f radius:f ticks:u'),
  // A voluntary refill route in survival. A preview never buys or spends.
  Supply: s('tracking:u gun:u source:u cost:u x:f z:f guide_x:f guide_z:f distance:f expires:f climb:u'),
  Mission: s('mode:u route:u post:u progress:u target:u inside:u stage:u secured:u scores:u2 finish:f guide_x:f guide_z:f distance:f climb:u legacy:u charge:u'),
  Event: s('tag:u who:u kind:u value:f x:f y:f z:f nx:f ny:f nz:f a:f b:f'),
  // Rules tables, packed from data/*.js and handed over once by boot().
  Floor: s('x0:f z0:f x1:f z1:f h0:f h1:f axis:u door:u zone:u roof:f hole:f reach:f'),
  Wall: s('x0:f z0:f x1:f z1:f base:f top:f door:u floor:u nx:f nz:f'),
  Block: s('x0:f z0:f x1:f z1:f base:f top:f round:u'),
  Spot: s('kind:u id:u x:f z:f zone:u price:u'),
  Fitting: s('bit:u station:u next:u price:u fits:u'),
  Link: s('kind:u needs:u ax:f az:f bx:f bz:f'),
  Gun: s('damage:f head:f rate:f mag:u reserve:u reload:f pellets:u cone:f kick:f pierce:u range:f fall:f fuel:f refit_damage:f refit_mag:u price:u auto:u single:u extra:u boost:f'),
  Kin: s('hp:f walk:f run:f girth:f tall:f mass:f reach:f harm:f windup:f recover:f turn:f pay:u'),
  Tally: s('count:u alive:u gap:f hp:f lurch:f run:f tide:u special:u slip:u crier:u plater:u netter:u buoy:u lantern:u turns:u cutters:f'),
  // Packets of the drawing modules.
  Gore: s('kind:u foe:u x:f y:f z:f nx:f ny:f nz:f amount:f speed:f wet:f spare:u'),
  Mark: s('head_x:f head_y:f head_z:f core_x:f core_y:f core_z:f grip_x:f grip_y:f grip_z:f lamp:f'),
  Mote: s('x:f y:f z:f size:f spin:f life:f kind:u tone:f'),
  Stain: s('x:f y:f z:f nx:f ny:f nz:f size:f turn:f kind:u wet:f age:f stretch:f')
}
export const packs = {
  State: [['input', 'Input', 1], ['me', 'Me', 1], ['arms', 'Arm', 2], ['foes', 'Foe', 32], ['things', 'Thing', 96], ['cables', 'Cable', 2], ['world', 'World', 1], ['mission', 'Mission', 1], ['event_count', 'u', 1], ['events', 'Event', 256], ['supply', 'Supply', 1]],
  Deck: [['seed', 'u', 1], ['floors_n', 'u', 1], ['walls_n', 'u', 1], ['blocks_n', 'u', 1], ['spots_n', 'u', 1], ['links_n', 'u', 1], ['tide', 'f', 4], ['start', 'f', 3], ['floors', 'Floor', 32], ['walls', 'Wall', 160], ['blocks', 'Block', 48], ['spots', 'Spot', 96], ['links', 'Link', 16], ['guns', 'Gun', 27], ['kin', 'Kin', 8], ['tally', 'Tally', 32], ['doors', 'u', 12], ['inks', 'u', 8], ['mods', 'Fitting', 10], ['mode', 'u', 1], ['posts', 'Station', 8], ['voyage', 'u', 3]],
  DeadPack: [['count', 'u', 1], ['dt', 'f', 1], ['water', 'f', 1], ['calm', 'u', 1], ['eye', 'f', 4], ['foes', 'Foe', 32], ['hits_n', 'u', 1], ['hits', 'Event', 64], ['floors_n', 'u', 1], ['blocks_n', 'u', 1], ['floors', 'Floor', 32], ['blocks', 'Block', 48], ['first', 'u', 8], ['many', 'u', 8], ['gore_n', 'u', 1], ['gore', 'Gore', 64], ['marks', 'Mark', 32], ['rows', 'f', 26496]],
  HandsPack: [['dt', 'f', 1], ['third', 'u', 1], ['water', 'f', 1], ['ground', 'f', 1], ['me', 'Me', 1], ['arms', 'Arm', 2], ['cables', 'Cable', 2], ['eye', 'f', 6], ['bones', 'f', 960], ['parts', 'f', 256], ['muzzle', 'f', 8]],
  SprayPack: [['dt', 'f', 1], ['task', 'u', 1], ['water', 'f', 1], ['gore_n', 'u', 1], ['motes_n', 'u', 1], ['stains_n', 'u', 1], ['wind', 'f', 2], ['floors_n', 'u', 1], ['walls_n', 'u', 1], ['floors', 'Floor', 32], ['walls', 'Wall', 160], ['gore', 'Gore', 128], ['motes', 'Mote', 3072], ['stains', 'Stain', 512]],
  SeaPack: [['dt', 'f', 1], ['clock', 'f', 1], ['water', 'f', 1], ['storm', 'f', 1], ['wind', 'f', 2], ['pokes_n', 'u', 1], ['spare', 'u', 1], ['pokes', 'f', 256], ['ground', 'f', 16704], ['height', 'f', 16704], ['foam', 'f', 16704], ['blood', 'f', 16704], ['launch', 'f', 7]]
}
export const wide = kind => structs[kind] ? structs[kind].reduce((n, f) => n + f[2], 0) : 1
export const sizeOf = pack => packs[pack].reduce((n, [, kind, count]) => n + wide(kind) * count, 0)
// Codes used by the page and by tests; the rules have the same numbers.
export const held = Object.fromEntries('fire aim jump slide sprint reload swap use gaff belt change tide torch inspect'.split(' ').map((n, i) => [n, 1 << i]))
export const phases = ['slack', 'fighting', 'turn', 'ending', 'boat'], tides = ['ebb', 'half', 'flood', 'surge']

// Reading and writing by name. One class a struct, its fields on the prototype,
// so state.foes[3].hp costs what a typed array costs.
const classes = Object.fromEntries(Object.entries(structs).map(([kind, fields]) => {
  class Row { constructor(f, u, at) { this.f = f; this.u = u; this.at = at } copy(from) { this.u.set(from.u.subarray(from.at, from.at + size), this.at); return this } }
  let at = 0; const size = wide(kind)
  for (const [name, t, n] of fields) {
    const o = at, key = t; at += n
    // `u` is a field of Foe as well as the name of the whole-number view, so the view hides behind it.
    const prop = name === 'u' ? 'k' : name
    if (n > 1) Object.defineProperty(Row.prototype, prop, { get() { return this[key].subarray(this.at + o, this.at + o + n) } })
    else Object.defineProperty(Row.prototype, prop, { get() { return this[key][this.at + o] }, set(v) { this[key][this.at + o] = v } })
  }
  return [kind, Row]
}))
export function view(pack, f, u, base = 0) {
  const out = { f, u, base, words: sizeOf(pack), at: {} }; let at = base
  for (const [name, kind, count] of packs[pack]) {
    const o = at, size = wide(kind); at += size * count; out.at[name] = o
    if (classes[kind]) out[name] = count === 1 ? new classes[kind](f, u, o) : Array.from({ length: count }, (_, i) => new classes[kind](f, u, o + i * size))
    else if (count > 1) out[name] = (kind === 'u' ? u : f).subarray(o, o + count)
    else Object.defineProperty(out, name, { enumerable: true, get: () => (kind === 'u' ? u : f)[o], set: v => { (kind === 'u' ? u : f)[o] = v } })
  }
  return out
}
// Room in a module's memory for each pack named, all taken before any is looked
// at, because taking more can move the memory. `ptr` is what its functions take.
export function rooms(exports, ...wanted) {
  const at = wanted.map(([pack, words = sizeOf(pack)]) => [pack, words, exports.blood_alloc(words * 4, 16) >>> 0]); if (at.some(a => !a[2])) throw Error('No memory for the rules')
  return at.map(([pack, words, ptr]) => { const u = new Uint32Array(exports.memory.buffer, ptr, words); u.fill(0); return Object.assign(view(pack, new Float32Array(exports.memory.buffer, ptr, words), u), { ptr, words }) })
}
export async function load(source) {
  const made = source instanceof WebAssembly.Module ? await WebAssembly.instantiate(source) : (await WebAssembly.instantiate(source)).instance
  made.exports.__wasm_call_ctors?.(); return made.exports
}
