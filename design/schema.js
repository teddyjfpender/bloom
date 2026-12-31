// Every live-tunable value, with its unit, limits and the source that uses it.
// The page, the server and the MCP tools all read this table.
const n = (min, max, unit, about, source) => ({ type: 'number', min, max, unit, about, source })
const o = (options, about, source) => ({ type: 'choice', options, about, source })
const c = (about, source) => ({ type: 'color', about, source })
const body = 'design/warden.js', world = 'design/world.js', fx = 'design/vfx.js', stage = 'design/stage.js'
const motion = 'afterglow/studio/vigil.blood'
// How each weapon strikes: Blood's swing style, when in the strike it lands
// (0 to 1), how directly a foe must stand ahead (cosine of the half angle) and
// how much more than its set damage it does: a cleaver halves a pilgrim in two.
export const weapons = { cleaver: { style: 0, contact: .5, cone: .1, bite: 1.34 }, maul: { style: 1, contact: .86, cone: .85 }, glaive: { style: 2, contact: .8, cone: .82 }, fist: { style: 3, contact: .8, cone: .8, bite: .9 } }
// The second light blow is a wide backhand whatever the weapon, so it lands in mid sweep.
export const backhand = { contact: .5, cone: .1 }
export const contactTime = (doc, clip) => doc.blade.windup + doc.blade.strike * (clip === 'return' ? backhand : weapons[doc.kit.weapon]).contact
export const shotsPerBurst = doc => Math.ceil(Math.fround(1.08 * doc.gun.rate))
const kit = 'design/forge/kit.blood', rules = 'design/play.js'
export const schema = {
  'kit.helm': o(['lantern', 'casket', 'halo', 'grille'], 'Helm shape', kit), 'kit.back': o(['bell', 'ossuary', 'buttress', 'boiler'], 'Back piece', kit),
  'kit.shoulders': o(['tower', 'headstones', 'vanes', 'anvils'], 'Shoulder armour', kit), 'kit.weapon': o(Object.keys(weapons), 'Melee weapon and its strike: cut, smash, thrust or punch', kit),
  'kit.gun': o(['rotary', 'mortar', 'longgun'], 'Gun', kit),
  'combat.health': n(20, 300, '', 'Starting health', rules), 'combat.cut': n(1, 10, '', 'Damage per light strike; a pilgrim has 8', rules),
  'combat.slug': n(1, 10, '', 'Damage per shot', rules), 'combat.splash': n(0, 5, 'm', 'Blast radius of a shot', rules),
  'combat.tempo': n(.8, 2.4, 'x', 'How fast strikes and flinches play out in a fight', rules),
  'body.height': n(1.8, 3.2, 'm', 'Sole to helm crown', body),
  'body.hunch': n(0, 1, '', 'How far the helm sinks into the carapace', body),
  'body.bulk': n(.7, 1.6, 'x', 'Torso and limb girth', body),
  'body.shoulders': n(.7, 1.9, 'x', 'Pauldron size and shoulder span', body),
  'body.helm': n(.5, 1.4, 'x', 'Helm size', body),
  'body.bell': n(.6, 1.5, 'x', 'Back-mounted furnace bell size', body),
  'body.stance': n(.7, 1.4, 'x', 'Distance between the boots', motion),
  'palette.plate': c('Main armour plate', body), 'palette.trim': c('Bronze edging', body),
  'palette.cloth': c('Tabard and wraps', body), 'palette.bone': c('Heraldry and seals', body),
  'palette.under': c('Joints and undersuit', body), 'palette.ember': c('Furnace, eye slit and blade heat', body),
  'finish.plateRoughness': n(.1, 1, '', 'Plate roughness', body), 'finish.plateMetal': n(0, 1, '', 'Plate metalness', body),
  'finish.emberGlow': n(0, 6, 'x', 'Emission strength', body), 'finish.wear': n(0, 1, '', 'Bare metal along edges', body),
  'blade.length': n(.4, 2.4, 'm', 'Greatblade length from the guard', body), 'blade.width': n(.1, .45, 'm', 'Greatblade width', body),
  'blade.windup': n(.1, .9, 's', 'Swing anticipation', motion), 'blade.strike': n(.06, .4, 's', 'Swing contact arc', motion),
  'blade.recover': n(.15, 1.2, 's', 'Return to guard', motion), 'blade.arc': n(60, 220, 'deg', 'Swept angle', motion),
  'blade.lunge': n(0, 1.4, 'm', 'Forward step during the strike', motion),
  'gun.length': n(.6, 1.6, 'm', 'Grip to muzzle', body), 'gun.bore': n(.02, .1, 'm', 'Barrel radius', body),
  'gun.rate': n(.4, 16, 'shots/s', 'Fire rate', motion), 'gun.recoil': n(0, .3, 'm', 'Kick along the barrel', motion),
  'gun.climb': n(0, 14, 'deg', 'Muzzle rise per shot', motion), 'gun.spin': n(0, 40, 'rad/s', 'Barrel rotation', motion),
  'gait.stride': n(.9, 2.6, 'm', 'Distance per full cycle', motion), 'gait.cadence': n(.4, 1.8, 'cycles/s', 'Walk cadence', motion),
  'gait.bob': n(0, .15, 'm', 'Vertical pelvis travel', motion), 'gait.sway': n(0, .15, 'm', 'Weight shift over the planted boot', motion),
  'gait.stomp': n(0, 1, '', 'Sharpness of the heel drop', motion),
  'gait.run': n(2, 9, 'm/s', 'Running speed in a fight; sprinting adds a third', rules),
  'gait.turn': n(2, 16, '1/s', 'How quickly the body turns to its aim', rules),
  'light.key': c('Key light', stage), 'light.keyPower': n(0, 10, '', 'Key intensity', stage),
  'light.azimuth': n(-180, 180, 'deg', 'Key direction around the subject', stage), 'light.elevation': n(-10, 89, 'deg', 'Key height', stage),
  'light.fill': c('Fill light', stage), 'light.fillPower': n(0, 6, '', 'Fill intensity', stage),
  'light.rim': c('Rim light', stage), 'light.rimPower': n(0, 10, '', 'Rim intensity', stage),
  'light.exposure': n(.2, 3, 'x', 'Exposure', stage),
  'vfx.muzzle': n(0, 3, 'x', 'Muzzle flash', fx), 'vfx.tracer': n(0, 3, 'x', 'Tracer brightness', fx),
  'vfx.sparks': n(0, 3, 'x', 'Impact sparks', fx), 'vfx.trail': n(0, 3, 'x', 'Blade trail', fx),
  'vfx.smoke': n(0, 3, 'x', 'Furnace smoke', fx), 'vfx.dust': n(0, 3, 'x', 'Boot dust', fx),
  'world.fog': c('Fog', world), 'world.fogDensity': n(0, .08, '1/m', 'Fog density', world), 'world.sky': c('Sky tint', world),
  'world.sun': c('Dying sun', world), 'world.spires': n(.4, 1.8, 'x', 'Spire height', world),
  'world.growth': n(0, 1, '', 'How much alien growth and how many monoliths', world), 'world.planet': c('Ringed planet', world),
  'world.vein': c('Glowing veins in the ground', world), 'world.veins': n(0, 3, 'x', 'Vein brightness', world),
  'world.ash': n(0, 1, '', 'Falling ash', world), 'world.embers': n(0, 1, '', 'Rising embers', world),
}
export function get(doc, path) { return path.split('.').reduce((o, k) => o?.[k], doc) }
export function check(path, value) {
  const s = Object.hasOwn(schema, path) ? schema[path] : null
  if (!s) throw Error(`Unknown setting "${path}". Use list_settings to see valid paths.`)
  if (s.type === 'color') {
    if (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value)) throw Error(`${path} needs a #rrggbb colour`)
    return value.toLowerCase()
  }
  if (s.type === 'choice') { if (!s.options.includes(value)) throw Error(`${path} must be one of ${s.options.join(', ')}`); return value }
  if (typeof value !== 'number' || !Number.isFinite(value)) throw Error(`${path} needs a number`)
  if (value < s.min || value > s.max) throw Error(`${path} must be between ${s.min} and ${s.max} ${s.unit}`.trim())
  return value
}
// The saved file holds shared groups plus one set of groups per class. Code
// that draws, plays or lists settings reads one class at a time.
export function resolve(file, name = file.class) {
  if (!Object.hasOwn(file.classes, name)) throw Error(`Unknown class "${name}". Classes: ${Object.keys(file.classes).join(', ')}`)
  return { ...file, ...file.classes[name], class: name }
}
// Validate the entire patch before changing anything.
export function apply(file, patch, name = file.class) {
  const next = structuredClone(file), view = resolve(next, name), changes = []
  for (const [path, raw] of Object.entries(patch)) {
    const value = check(path, raw), [group, key] = path.split('.')
    if (view[group][key] !== value) changes.push({ path, from: view[group][key], to: value })
    view[group][key] = value
  }
  return { next, changes }
}
