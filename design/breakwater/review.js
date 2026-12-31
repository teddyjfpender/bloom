// The same view travels through the URL, the feedback notebook and the
// live studio bridge. Only documented values reach the renderers.
import { guns, acceptsMod, modDeck, modern } from '../../breakwater/data/guns.js'
import { refits } from '../../breakwater/data/shop.js'
import { runs, SIX_NAMES, openingPair, DEAD_LETTERS, letterGun } from '../../breakwater/data/runs.js'
import { kin } from '../../breakwater/data/kin.js'

export const weapons = guns.flatMap((g, id) => g?.name ? [id] : [])
export const enemies = kin.map((_, i) => i)
export const clips = {
  weapon: ['idle', 'aim', 'fire', 'reload', 'inspect', 'sprint'],
  zombie: ['idle', 'walk', 'run', 'accelerate', 'attack', 'fall', 'revive'],
  map: [], play: []
}
export const subjects = Object.keys(clips)
export const names = { weapon: 'Weapons', zombie: 'Zombies', map: 'Island', play: 'Playtest' }
export const defaults = {
  subject: 'weapon', gun: 20, enemy: 0, mods: 0, refit: false, grip: 'weapon', focus: 'weapon',
  location: 'yard', night: false, power: true, open: false, round: 1, run: 0, route: 1, legacy: 0, wind: 1, kit: 0,
  seed: 11, clip: 'idle', time: 0, playing: true, speed: 1,
  azimuth: 0, elevation: 8, zoom: 1, overlay: 'none', light: 'studio', intensity: 1
}
export const options = {
  subject: subjects, run:runs.map((_,i)=>i), route:[1,2], legacy:[0,1,2], wind:[0,1,2], kit:[0,1,2,3], gun: weapons, enemy: enemies, grip: ['weapon', 'held', 'first'],
  focus: ['weapon', 'grip', 'sights', 'muzzle'], overlay: ['none', 'skeleton', 'wireframe'],
  light: ['studio', 'daylight', 'dusk']
}
export const limits = { time: [0, 86400], seed: [1, 65535], round: [1, 60], mods: [0, 1023], speed: [.05, 2],
  azimuth: [-360, 360], elevation: [-80, 85], zoom: [.35, 5], intensity: [.25, 2] }
export const cameraHome = { azimuth: 0, elevation: 8, zoom: 1, focus: 'weapon' }
export const fits = gun => modDeck.reduce((mask, { bit }) => acceptsMod(gun, bit) ? mask | bit : mask, 0)
export const isModel = v => v.subject === 'weapon' || v.subject === 'zombie'
export const frames = time => Math.round(time * 60)
export const title = (v, locations) => v.subject === 'weapon' ? guns[v.gun].name : v.subject === 'zombie' ? kin[v.enemy].name
  : v.subject === 'map' ? locations[v.location] : v.run ? runs[v.run].name+' · '+(v.round===4 ? 'Landing' : 'Wave '+v.round) : 'Round ' + v.round
export const startClip = subject => subject === 'zombie' ? 'run' : 'idle'

export function update(view, patch, locations) {
  const v = { ...view }, changed = patch.subject !== undefined && patch.subject !== v.subject
  if (changed) Object.assign(v, cameraHome, { clip: startClip(patch.subject), overlay: 'none', playing: patch.subject !== 'play' })
  if (changed || ['clip', 'gun', 'enemy', 'location', 'seed', 'round', 'run', 'route', 'legacy', 'wind', 'kit'].some(k => k in patch && patch[k] !== v[k])) v.time = 0
  if (patch.location && patch.location !== v.location) Object.assign(v, cameraHome)
  for (const [key, value] of Object.entries(patch)) {
    if (!Object.hasOwn(defaults, key)) throw Error('Invalid studio setting ' + key)
    const [min, max] = limits[key] ?? [-Infinity, Infinity]
    if (typeof value !== typeof defaults[key] ||
      (typeof value === 'number' && (!Number.isFinite(value) || value < min || value > max)) ||
      (['round', 'seed', 'mods'].includes(key) && !Number.isInteger(value)) ||
      (options[key] && !options[key].includes(value)) || (key === 'location' && !Object.hasOwn(locations, value))) {
      throw Error('Invalid studio setting ' + key)
    }
    v[key] = value
  }
  if (v.run<2 || v.run===DEAD_LETTERS || (v.run!==view.run && !('legacy' in patch))) v.legacy=0
  if (v.run && v.subject==='play') {
    if (v.run!==view.run && !('round' in patch)) v.round=1
    if (v.run===DEAD_LETTERS) {
      // A continuous run starts at the first bell. No campaign route or
      // prior decision carries in, and the refit is issued by Watch.
      v.round=1
      v.route=1
      v.kit=0
      v.gun=letterGun(v.gun)
    }
    if (v.round>(v.run===1 ? 4 : 3)) throw Error('Invalid studio setting round for '+runs[v.run].name)
  }
  if (isModel(v) && !clips[v.subject].includes(v.clip)) throw Error('Unknown clip for ' + names[v.subject])
  if (!isModel(v)) v.clip = 'idle'
  const relay=v.subject==='play' && v.run===SIX_NAMES
  if (relay && !modern.includes(v.gun)) v.gun=modern[0]
  v.mods &= fits(relay ? openingPair(v.gun,v.round)[0] : v.gun)
  if (!refits[v.gun]) v.refit = false
  if (v.clip === 'reload' && !guns[v.gun].reserve) v.clip = 'idle'
  if (v.grip === 'first') v.focus = 'weapon'
  return v
}

export function viewURL(v, pin, base) {
  const url = new URL('/design/', base)
  url.searchParams.set('game', 'breakwater')
  // A playtest has live inputs. Its link can restore the setup only. The
  // notebook keeps the original time and the marked capture separately.
  if (v.subject === 'play') {
    v = { ...v, time: 0, ...cameraHome }
    pin = null
  }
  for (const [k, value] of Object.entries(v)) {
    if (value === defaults[k] && !['subject', 'clip'].includes(k)) continue
    url.searchParams.set(k, String(k !== 'time' && typeof value === 'number' ? Number(value.toFixed(6)) : value))
  }
  if (pin) for (const k of ['x', 'y']) url.searchParams.set(k, pin[k].toFixed(5))
  if (pin?.aspect) url.searchParams.set('aspect', pin.aspect.toFixed(6))
  return url.href
}

export function readURL(url, locations) {
  const params = new URL(url).searchParams, patch = {}
  for (const [k, value] of params) {
    if (!Object.hasOwn(defaults, k)) continue
    if (typeof defaults[k] === 'boolean' && !['true', 'false'].includes(value)) throw Error('Invalid studio setting ' + k)
    patch[k] = typeof defaults[k] === 'number' ? Number(value) : typeof defaults[k] === 'boolean' ? value === 'true' : value
  }
  if (patch.subject === 'play') return { view:update(defaults, { ...patch, time:0 }, locations), pin:null }
  const pin = { x: Number(params.get('x')), y: Number(params.get('y')) }
  const aspect = Number(params.get('aspect'))
  if (aspect >= .15 && aspect <= 10) pin.aspect = aspect
  return { view: update(defaults, patch, locations), pin: ['x', 'y'].every(k => params.has(k) && pin[k] >= 0 && pin[k] <= 1) ? pin : null }
}
