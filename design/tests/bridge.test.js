import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { startStudio } from '../server.mjs'
import { casting, mapNames } from '../casting.js'
import { acts, builds, fates } from '../horde.js'
import { clips } from '../motion.js'
import { schema, check, get, resolve } from '../schema.js'

const source = fileURLToPath(new URL('../vigil.json', import.meta.url))
async function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), 'studio-')), docPath = join(dir, 'vigil.json')
  copyFileSync(source, docPath)
  const studio = await startStudio({ port: 0, docPath, watching: false })
  const p = spawn(process.execPath, [fileURLToPath(new URL('../mcp.mjs', import.meta.url))], { env: { ...process.env, STUDIO_PORT: new URL(studio.url).port } })
  const replies = new Map(); let id = 0
  createInterface({ input: p.stdout }).on('line', l => { const m = JSON.parse(l); replies.get(m.id)?.(m) })
  t.after(async () => { p.kill(); await studio.close(); rmSync(dir, { recursive: true }) })
  const rpc = (method, params) => new Promise(r => { replies.set(++id, r); p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n') })
  const call = async (name, args = {}) => (await rpc('tools/call', { name, arguments: args })).result
  return { studio, docPath, rpc, call }
}
// A stand-in for the browser page: reads events and answers commands.
async function openTab(url, answer) {
  const stop = new AbortController(), res = await fetch(url + '/api/events', { signal: stop.signal }), events = []
  const post = (path, data) => fetch(url + '/api/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
  ;(async () => {
    let buffer = ''
    for await (const chunk of res.body.pipeThrough(new TextDecoderStream())) {
      buffer += chunk; const parts = buffer.split('\n\n'); buffer = parts.pop()
      for (const part of parts) {
        const event = /event: (.*)/.exec(part)[1], data = JSON.parse(/data: (.*)/.exec(part)[1]); events.push({ event, data })
        if (event === 'command') { const { id, ...rest } = data; try { await post('reply', { id, result: answer(rest) }) } catch (e) { await post('reply', { id, error: e.message }) } }
      }
    }
  })().catch(() => {})
  while (!events.length) await new Promise(r => setTimeout(r, 5))
  return { events, close: () => stop.abort() }
}
test('every class sets every value and nothing undocumented', () => {
  const file = JSON.parse(readFileSync(source)), { class: chosen, classes, ...shared } = file; assert.ok(classes[chosen])
  for (const [name, own] of Object.entries(classes)) {
    for (const path of Object.keys(schema)) check(path, get(resolve(file, name), path))
    assert.deepEqual(Object.entries({ ...shared, ...own }).flatMap(([g, v]) => Object.keys(v).map(k => g + '.' + k)).sort(), Object.keys(schema).sort())
  }
})
test('classes can be selected, edited apart and undone', async t => {
  const { docPath, call } = await setup(t), read = () => JSON.parse(readFileSync(docPath)), before = read()
  await call('select_class', { class: 'sexton' }); assert.equal(read().class, 'sexton')
  await call('change_settings', { patch: { 'blade.length': 1.9 }, class: 'vesper' }); await call('change_settings', { patch: { 'kit.helm': 'lantern' } })
  assert.equal(read().classes.vesper.blade.length, 1.9); assert.equal(read().classes.sexton.kit.helm, 'lantern'); assert.deepEqual(read().classes.warden, before.classes.warden)
  assert.equal(JSON.parse((await call('list_settings', { class: 'vesper', group: 'blade' })).content[0].text).settings[0].value, 1.9)
  for (const bad of [{ class: 'nobody' }, { class: '__proto__' }]) assert.equal((await call('select_class', bad)).isError, true)
  assert.equal((await call('change_settings', { patch: { 'kit.gun': 'laser' } })).isError, true)
  for (let i = 0; i < 3; i++) await call('undo'); assert.deepEqual(read(), before)
})
test('an agent edit reaches the open tab, is saved, and can be undone', async t => {
  const { studio, docPath, rpc, call } = await setup(t), tab = await openTab(studio.url, () => ({}))
  t.after(tab.close)
  assert.equal((await rpc('initialize', { protocolVersion: '2025-06-18' })).result.serverInfo.name, 'bloom-design-studio')
  assert.ok((await rpc('tools/list')).result.tools.every(x => x.description && x.inputSchema))
  const before = resolve(JSON.parse(readFileSync(docPath))).blade.windup
  assert.ok(!(await call('change_settings', { patch: { 'blade.windup': .5 } })).isError)
  assert.equal(resolve(JSON.parse(readFileSync(docPath))).blade.windup, .5)
  await new Promise(r => setTimeout(r, 30))
  assert.deepEqual(tab.events.at(-1).data.changes, [{ path: 'blade.windup', from: before, to: .5 }])
  await call('undo'); assert.equal(resolve(JSON.parse(readFileSync(docPath))).blade.windup, before)
})
test('an invalid patch changes nothing', async t => {
  const { docPath, call } = await setup(t), before = readFileSync(docPath, 'utf8')
  for (const patch of [{ 'blade.windup': .5, 'blade.length': 99 }, { 'nope.x': 1 }, { 'palette.plate': 'red' }, { '__proto__.x': 1 }]) assert.equal((await call('change_settings', { patch })).isError, true)
  assert.equal(readFileSync(docPath, 'utf8'), before)
})
test('commands reach the tab, errors come back, and a missing tab is explained', async t => {
  const { studio, call } = await setup(t)
  assert.match((await call('screenshot')).content[0].text, /No studio tab is open/)
  const tab = await openTab(studio.url, ({ command, args }) => { if (command === 'screenshot') return { image: 'AAAA', width: args.width }; throw Error('bad ' + command) })
  t.after(tab.close)
  const shot = await call('screenshot', { width: 640 })
  assert.deepEqual(shot.content[0], { type: 'image', data: 'AAAA', mimeType: 'image/png' })
  assert.match((await call('inspect')).content[0].text, /bad inspect/)
})
test('other sites, rebinding hosts and paths outside the studio are refused', async t => {
  const { studio } = await setup(t), url = new URL(studio.url)
  const status = (path, headers) => new Promise((resolve, reject) => request({ host: '127.0.0.1', port: url.port, path, headers }, r => { r.resume(); resolve(r.statusCode) }).on('error', reject).end())
  assert.equal(await status('/api/status', { Host: 'evil.example' }), 403)
  assert.equal(await status('/api/status', { Origin: 'http://evil.example' }), 403)
  for (const path of ['/design/..%2fpackage.json', '/design/server.mjs', '/package.json']) assert.equal(await status(path, {}), 404)
  assert.equal(await status('/api/status', {}), 200)
})
test('every module the page imports is served', async t => {
  const { studio } = await setup(t), seen = new Set(), queue = ['/design/app.js', '/design/breakwater/app.js', '/design/breakwater/weapons.js', '/design/breakwater/zombies.js'], root = new URL(studio.url).origin
  while (queue.length) {
    const path = queue.pop(); if (seen.has(path)) continue; seen.add(path)
    const res = await fetch(root + path); assert.equal(res.status, 200, path)
    if (path.startsWith('/three/')) continue
    for (const [, name] of (await res.text()).matchAll(/^(?:import|export) .*?from '([^']+)'/gm)) queue.push(name === 'three' ? '/three/three.module.js' : name.startsWith('three/addons/') ? '/three/' + name.slice(13) : new URL(name, root + path).pathname)
  }
  assert.ok(['/three/postprocessing/Pass.js', '/design/glow.js', '/design/horde.js', '/design/impact.js', '/design/foes.js', '/design/run.js', '/design/lens.js', '/design/forge.js', '/design/cast.js', '/design/sound.js', '/design/cinders.js', '/design/breakwater/stage.js', '/breakwater/view/foundry.js'].every(p => seen.has(p)))
})
test('the page can load everything the game library names', async t => {
  const { studio } = await setup(t), root = new URL(studio.url).origin
  assert.equal(casting.length, 16); assert.equal(new Set(casting.map(c => c.id)).size, 16); assert.equal(mapNames.length, 4)
  for (const path of ['/design/library.js', '/design/forge-worker.js', '/design/forge/forge.wasm', '/design/casting.js', '/afterglow/actors.js', '/afterglow/arena.js', '/afterglow/daylight.js', '/afterglow/studio/assets.js', '/afterglow/studio/motion.js', '/afterglow/studio/worker.js']) assert.equal((await fetch(root + path)).status, 200, path)
})
test('the tools offer every enemy, move and clip the page knows, and driving can parry and choose', async t => {
  const { rpc } = await setup(t), tools = Object.fromEntries((await rpc('tools/list')).result.tools.map(x => [x.name, x.inputSchema.properties]))
  assert.deepEqual(tools.view.foe.enum, ['all', ...builds]); assert.deepEqual(tools.view.act.enum, [...acts, ...fates.slice(1)]); assert.deepEqual(tools.view.clip.enum, [...clips, 'reload']); assert.ok(tools.view.subject.enum.includes('foes'))
  assert.equal(tools.drive.parry.type, 'boolean'); assert.equal(tools.drive.choose.type, 'number')
})
test('the studio switches games and only the embedded preview suppresses player storage', async t => {
  const { studio } = await setup(t)
  async function page(path) {
    const res = await fetch(studio.url + path)
    assert.equal(res.status, 200, path)
    return res.text()
  }
  for (const path of ['/design', '/design/']) assert.match(await page(path), /src="\/design\/app.js"/)
  for (const path of ['/design?game=breakwater', '/design/?game=breakwater', '/design/breakwater', '/design/breakwater/']) {
    const html = await page(path)
    assert.match(html, /src="\/design\/breakwater\/app.js"/)
    assert.match(html, /href="\/design\/">Ashen Vigil/)
  }
  const preview = await page('/design/breakwater/game.html')
  assert.match(preview, /localStorage.*getGamepads.*AudioContext.*[\s\S]+src="\/breakwater\/main.js"/)
  const game = await page('/breakwater')
  assert.match(game, /src="\/breakwater\/main.js"/)
  assert.doesNotMatch(game, /localStorage|getGamepads|AudioContext/)
})

test('the active Breakwater tab handles preview edits and feedback without writing Vigil', async t => {
  const { studio, docPath, call } = await setup(t), before = readFileSync(docPath)
  const tab = await openTab(studio.url, ({ command, args }) =>
    command === 'feedback' && args.id ? { id:args.id, image:'AAAA', mimeType:'image/jpeg' } : { command, args })
  t.after(tab.close)
  const res = await fetch(studio.url + '/api/tab', { method:'POST', headers:{ 'Content-Type':'application/json' },
    body:JSON.stringify({ id:tab.events[0].data.id, focus:true, state:{ game:'breakwater' } }) })
  assert.equal(res.status, 200)
  const answer = async (name, args) => JSON.parse((await call(name, args)).content[0].text)
  assert.equal((await answer('list_settings')).command, 'settings')
  const patch = { gun:20, mods:3, time:.7, playing:false }
  assert.deepEqual(await answer('change_settings', { patch }), { command:'breakwater_view', args:patch })
  assert.equal((await answer('undo')).command, 'undo')
  assert.equal((await answer('breakwater_feedback')).command, 'feedback')
  assert.deepEqual((await call('breakwater_feedback', { id:'a' })).content[0], { type:'image', data:'AAAA', mimeType:'image/jpeg' })
  assert.deepEqual(readFileSync(docPath), before)
})
