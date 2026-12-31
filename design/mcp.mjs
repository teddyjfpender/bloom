// MCP server over stdio. Every tool talks to the running design studio, so the
// agent sees and edits exactly what the user has on screen.
import { createInterface } from 'node:readline'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { casting, mapNames } from './casting.js'
import { clips as takes, options, limits } from './breakwater/review.js'
import { locations } from './breakwater/island.js'

const base = `http://127.0.0.1:${process.env.STUDIO_PORT ?? 47936}`
const root = fileURLToPath(new URL('..', import.meta.url))
async function api(path, input) {
  let res
  try { res = await fetch(base + '/api/' + path, input && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ by: 'agent', ...input }) }) }
  catch { throw Error(`The studio is not running at ${base}. Start it with "npm run design".`) }
  const data = await res.json()
  if (!res.ok) throw Error(data.error)
  return data
}
// A machine-specific toolchain can be described in .toolchain/env.sh (ignored by git).
const build = `if [ -f .toolchain/env.sh ]; then . ./.toolchain/env.sh; fi
command -v "\${BLOOD:-blood}" >/dev/null || { echo 'Blood compiler not found. Install Blood, or export BLOOD in .toolchain/env.sh.'; exit 127; }
if [ "$1" = breakwater ]; then exec sh breakwater/build.sh; fi
sh afterglow/studio/build.sh && exec sh design/forge/build.sh`
const ask = async (command, args, timeout) => (await api('command', { command, args, timeout })).result
const text = data => [{ type: 'text', text: typeof data === 'string' ? data : JSON.stringify(data, null, 1) }]
const picture = ({ image, ...rest }) => [{ type: 'image', data: image, mimeType: 'image/png' }, ...text(rest)]
const num = description => ({ type: 'number', description }), str = (description, values) => ({ type: 'string', description, ...(values && { enum: values }) })
const subjects = ['character', 'roster', 'foes', 'blade', 'gun', 'world', 'combat', 'play', 'cast', 'map']
const clips = ['idle', 'walk', 'fire', 'slash', 'hit', 'death', 'combo', 'return', 'charge', 'burst', 'run', 'cleave', 'whirl', 'parry', 'rend', 'crush', 'reap', 'skewer', 'kneel', 'reload']
const foes = ['all', 'pilgrim', 'wick', 'warder', 'cantor', 'bearer', 'prior', 'vastling'], acts = ['roam', 'claw', 'pounce', 'slam', 'rush', 'throw', 'reel', 'sweep', 'roar', 'gripped', 'bash', 'fall', 'part', 'burst', 'behead']
const tool = (description, properties, run, required = [], readOnly = false) => ({ description, inputSchema: { type: 'object', properties, required, additionalProperties: false }, annotations: { readOnlyHint: readOnly }, run })

const activeBreakwater = async () => {
  const { activeTab, tabs } = await api('status')
  return tabs.find(t => t.id === activeTab)?.state?.game === 'breakwater'
}
const breakwaterClips = [...new Set(Object.values(takes).flat())]
const eitherClip = str('Animation', [...new Set([...clips, ...breakwaterClips])])
const range = key => ({ type: 'number', minimum: limits[key][0], maximum: limits[key][1] })
const bool = { type: 'boolean' }
const tools = {
  breakwater_view: tool('Change a Breakwater studio tab. Use list_settings for IDs. Pause and set time in seconds to reproduce a frame. Changing playtest loadout restarts the round.', {
    subject: str('Review mode', options.subject), gun: { type:'integer', enum:options.gun }, enemy: { type:'integer', enum:options.enemy },
    clip: str('Animation for this subject', breakwaterClips), time:range('time'), playing:bool, speed:range('speed'),
    mods: { ...range('mods'), type:'integer', description:'Fitting bits, 1 for extended mags and 2 for rapid fire. Unsupported fittings are removed.' },
    grip: str('Weapon presentation', options.grip), focus: str('Close-up', options.focus), refit:bool,
    location: str('Island location', Object.keys(locations)), night:bool, power:bool, open:bool,
    run: { type:'integer', enum:options.run, description:'0 survival, 1 Last Boat, 2 Dead Air, 3 Bell Hunt' },
    route: { type:'integer', enum:options.route, description:'Story branch 1 or 2 when starting on a later wave' },
    seed: { ...range('seed'), type:'integer' }, round: { ...range('round'), type:'integer' },
    azimuth:range('azimuth'), elevation:range('elevation'), zoom:range('zoom'),
    overlay:str('Diagnostic overlay', options.overlay), light:str('Light rig', options.light), intensity:range('intensity')
  }, async args => text(await ask('breakwater_view', args, 60000))),
  breakwater_feedback: tool('Read feedback in the active local Breakwater studio. Omit id for notes and view links, or give an id to see the original marked frame.', {
    id: str('ID returned in the notes list')
  }, async args => {
    const result = await ask('feedback', args)
    if (!args.id) return text(result)
    const { image, mimeType, ...note } = result
    return [{ type:'image', data:image, mimeType }, ...text(note)]
  }, [], true),
  status: tool('Start here. Shows open studio tabs, what the user is viewing (subject, clip, time, camera, selection), browser errors and recent changes.', {}, async () => text(await api('status')), [], true),
  list_settings: tool('List live settings with current value, unit, limits, meaning and source file.', { group: str('Only this group, such as kit, body, blade, gun, gait, combat, light, vfx or world'), class: str('Read this class; default is the one on screen') }, async ({ group, class: name }) => {
    if (!name && await activeBreakwater()) return text(await ask('settings', {}))
    const { doc, schema, revision } = await api('design' + (name ? '?class=' + encodeURIComponent(name) : ''))
    return text({ revision, class: doc.class, classes: Object.keys(doc.classes), settings: Object.entries(schema).filter(([k]) => !group || k.startsWith(group + '.')).map(([path, s]) => ({ path, value: path.split('.').reduce((o, k) => o[k], doc), ...s })) })
  }, [], true),
  change_settings: tool('Change one or more settings. The open browser updates at once. The whole patch is rejected if any value is invalid.', { patch: { type: 'object', description: 'Setting path to value, for example {"blade.windup":0.42,"palette.cloth":"#6b2026"}' }, class: str('Change this class; default is the one on screen. Light, vfx and world are shared by all.') }, async ({ patch, class: name }) => text(!name && await activeBreakwater() ? await ask('breakwater_view', patch, 60000) : await api('change', { patch, class: name })), ['patch']),
  select_class: tool('Put a playable class on screen: warden (balanced), sexton (heavy), vesper (fast) or stoker (powered fist). Use the roster subject to compare them side by side.', { class: str('Class name') }, async args => text(await api('class', args)), ['class']),
  undo: tool('Undo the last settings change.', {}, async () => text(await activeBreakwater() ? await ask('undo', {}) : await api('undo', {}))),
  view: tool('Choose Ashen Vigil subjects, clips, playback and camera. For Breakwater use breakwater_view.', { subject: str('What to show. foes lines up the enemies; cast and map load the shipped game\'s own characters and maps.', subjects), foe: str('Enemy for the foes subject', foes), act: str('What the enemy does in the foes subject; the last four are ways to die', acts), who: str('Game character for the cast subject', casting.map(c => c.id)), map: str('Game map for the map subject', mapNames), clip: str('Animation', clips), time: num('Seconds into the clip'), playing: { type: 'boolean' }, speed: num('Playback rate, 0.05 to 2'), azimuth: num('Camera degrees around the subject; 0 is the front'), elevation: num('Camera degrees above the horizon'), distance: num('Camera distance in metres'), focus: str('Joint or part name to centre'), overlay: str('Diagnostic overlay', ['none', 'skeleton', 'wireframe', 'clay', 'normals']) }, async args => text(await ask('view', args, 60000))),
  drive: tool('Play the current class for a moment in the play view, then report position, health, stage, goal, boss, enemies, events and any upgrade on offer. It stops early at an upgrade or the end of a run.', { seconds: num('0.1 to 10'), forward: num('-1 to 1'), strafe: num('-1 to 1'), fire: { type: 'boolean' }, slash: { type: 'boolean', description: 'Tap strike three times a second; also executes a glowing enemy in reach' }, cleave: { type: 'boolean', description: 'Hold strike down for heavy cleaves' }, parry: { type: 'boolean', description: 'Parry at the start' }, choose: num('Take this upgrade (1 is the first) when some are on offer, then play on'), sprint: { type: 'boolean' }, aim: { type: 'boolean', description: 'Hold the gun up' }, charge: { type: 'boolean', description: 'Dash toward the stick. Combine with slash for a dash cut.' }, special: { type: 'boolean', description: 'Throw the returning Sunblade' }, cast: { type: 'boolean', description: 'Cast Gravebind at your feet' }, burst: { type: 'boolean', description: 'Open the furnace once it is full' }, turn: num('Degrees to turn the aim first; positive is right'), stage: num('Start a fresh run at this stage, 1 to 7'), reset: { type: 'boolean' } }, async args => text(await ask('drive', args, 60000))),
  screenshot: tool('Capture the studio view as the user sees it.', { width: num('Pixels, 256 to 1600') }, async args => picture(await ask('screenshot', args)), [], true),
  contact_sheet: tool('Capture evenly spaced frames across a clip in one image, labelled with times. Best way to judge an animation.', { clip: eitherClip, frames: num('4 to 16'), azimuth: num('Camera degrees around the subject') }, async args => picture(await ask('contact_sheet', args, 60000)), ['clip'], true),
  inspect: tool('Identify what is at a point in the view: part, joint, material, world position, and the settings and source that control it. Without x and y, describes what the user last clicked.', { x: num('0 left to 1 right'), y: num('0 top to 1 bottom') }, async args => text(await ask('inspect', args)), [], true),
  measure_clip: tool('Measure a clip: duration, phase and event times, foot sliding, blade tip speed and reach, muzzle travel, ground penetration, armour overlapping armour (which parts, how deep, when) and joint pops.', { clip: eitherClip }, async args => text(await ask('measure', args, 60000)), ['clip'], true),
  measure_model: tool('Report size, triangles, draw calls and bounds for each part of a subject.', { subject: str('Subject', subjects) }, async args => text(await ask('model', args)), [], true),
  rebuild_blood: tool('Compile the Blood sources to WebAssembly after editing a .blood file. The browser reloads when it succeeds. Returns compiler errors.', {}, async () => {
    const game = await activeBreakwater() ? 'breakwater' : 'vigil'
    const { code, out } = await new Promise((resolve, reject) => {
      const p = spawn('sh', ['-c', build, 'build', game], { cwd: root }); let out = ''
      p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d); p.on('error', reject); p.on('close', code => resolve({ code, out }))
    })
    if (code) throw Error('Blood build failed\n' + out.slice(-6000))
    return text(out.trim() || 'Built')
  }),
}
const write = message => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n')
const versions = ['2025-06-18', '2025-03-26', '2024-11-05']
async function handle({ id, method, params = {} }) {
  if (id === undefined) return
  if (method === 'initialize') return write({ id, result: { protocolVersion: versions.includes(params.protocolVersion) ? params.protocolVersion : versions[0], capabilities: { tools: {} }, serverInfo: { name: 'bloom-design-studio', version: '0.1.0' },
    instructions: 'Call status first. In Breakwater use breakwater_feedback, breakwater_view, inspect, screenshot and contact_sheet. Its settings change the local preview. To ship changes edit the indicated Breakwater sources. In Vigil, use inspect to map what the user points at to a setting or source file. Prefer change_settings for tunable values; edit the source file for shape changes (the browser reloads by itself) and call rebuild_blood after editing .blood files. Every world\'s map is plain data in afterglow/maps.js. Check animation work with contact_sheet and measure_clip.' } })
  if (method === 'ping') return write({ id, result: {} })
  if (method === 'tools/list') return write({ id, result: { tools: Object.entries(tools).map(([name, { run, ...rest }]) => ({ name, ...rest })) } })
  if (method === 'tools/call') {
    const entry = Object.hasOwn(tools, params.name) ? tools[params.name] : null
    if (!entry) return write({ id, error: { code: -32602, message: 'Unknown tool ' + params.name } })
    try { return write({ id, result: { content: await entry.run(params.arguments ?? {}) } }) }
    catch (error) { return write({ id, result: { isError: true, content: text(error.message) } }) }
  }
  write({ id, error: { code: -32601, message: 'Unknown method ' + method } })
}
createInterface({ input: process.stdin }).on('line', line => {
  if (!line.trim()) return
  let message
  try { message = JSON.parse(line) } catch { return write({ id: null, error: { code: -32700, message: 'Invalid JSON' } }) }
  handle(message)
})
