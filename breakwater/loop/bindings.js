// Breakwater has different actions from the arena. Keep its key layout in
// the island logbook. A pad inherits the active profile until edited here.
import { buttonNames, defaultPad, keyName, remap, validKey } from '../../afterglow/preferences.js'

export const commands = [
  ['forward','Forward','KeyW'], ['back','Backpedal','KeyS'], ['left','Strafe left','KeyA'], ['right','Strafe right','KeyD'],
  ['sprint','Sprint','ShiftLeft',10], ['jump','Jump','Space',0], ['slide','Slide or crouch','KeyC',1],
  ['fire','Fire','mouse0',7], ['aim','Aim','mouse2',6], ['reload','Reload','KeyR',2], ['gaff','Boathook','KeyV',11],
  ['first','First weapon','Digit1'], ['second','Second weapon','Digit2'], ['swap','Switch weapons','KeyY',3],
  ['use','Use or buy','KeyF',5], ['tide','Call tide','KeyX'], ['belt','Belt tool','KeyQ',4], ['change','Cycle tool or mod','KeyG',15],
  ['torch','Torch','KeyL',14], ['view','Switch view','KeyT',12], ['log','Log and map','Tab',13], ['inspect','Inspect weapon','KeyI',8]
]
// Inspection opens the station card only while a contextual offer is
// present. Repairing windows and tapping the Morse key stay uninterrupted.
export const hasDetails = m => !!m && !m.down && (m.use_kind === 10 || m.use_kind === 12 ||
  m.use_kind >= 20 && m.use_kind <= 26 || m.use_kind === 28 || m.use_kind === 30 ||
  m.use_kind === 31 || m.use_kind === 40 || m.use_kind === 50 && m.use_id !== 6)

export const initial = Object.fromEntries(commands.filter(a => a[2]).map(([id,,code]) => [id,code]))
export const allowed = k => validKey(k) || ['mouse0','mouse1','mouse2','mouse3','mouse4','ControlLeft','Tab'].includes(k)
export const keyLabel = k => ({ mouse0:'Left click', mouse1:'Middle click', mouse2:'Right click', mouse3:'Mouse 4', mouse4:'Mouse 5', ControlLeft:'Ctrl' })[k] ?? keyName(k)
export function layout(data = {}) {
  const keys = { ...initial }
  for (const id of Object.keys(initial)) if (allowed(data?.keys?.[id])) remap(keys,id,data.keys[id])
  const pad = data?.pad
  return { keys, pad: Array.isArray(pad) && pad.length === 16 && pad[9] === 9 && defaultPad.every(i => pad.includes(i)) ? pad.slice() : null }
}
export function labels(onPad, id = '', keys = initial, pad = defaultPad, style = 'auto') {
  const names = buttonNames(style, id), words = { look: onPad ? 'Right stick' : 'Mouse', pause: onPad ? names[9] : 'Esc' }
  for (const [name,,code,i] of commands) if (onPad ? i != null : code) words[name] = onPad ? names[pad[i]] : keyLabel(keys[name])
  if (onPad) { words.move = 'Left stick'; words.tide = words.swap }
  else { words.move = [words.forward, words.left, words.back, words.right].join(' '); words.swap = words.first + ' / ' + words.second }
  words.details = words.inspect
  return words
}
