// Design studio server. It owns the design document, watches the sources and
// relays requests from agents to the browser tab the user is watching.
import { createServer } from 'node:http'
import { readFile, writeFile, rename } from 'node:fs/promises'
import { watch } from 'node:fs'
import { extname, join, normalize, sep, basename, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { files } from '../site.js'
import { apply, resolve, schema } from './schema.js'

// Needed by the studio only, so kept out of the game's public list.
const studioFiles = new Map([['/three/utils/BufferGeometryUtils.js', 'node_modules/three/examples/jsm/utils/BufferGeometryUtils.js']])

const gameRoutes = new Map([
  ['/', '/afterglow/index.html'], ['/afterglow', '/afterglow/index.html'], ['/afterglow/', '/afterglow/index.html'],
  ['/classic', '/index.html'], ['/play', '/index.html'],
  ['/vigil/war', '/design/war/index.html'], ['/vigil/war/', '/design/war/index.html'],
  ['/vigil/trials', '/design/trials/index.html'], ['/vigil/trials/', '/design/trials/index.html'],
  ['/vigil', '/design/game.html'], ['/vigil/', '/design/game.html'],
  ['/breakwater', '/breakwater/index.html'], ['/breakwater/', '/breakwater/index.html'],
])
const root = fileURLToPath(new URL('..', import.meta.url))
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webm': 'video/webm', '.blood': 'text/plain; charset=utf-8' }

export async function startStudio({ port = 47936, docPath = join(root, 'design/vigil.json'), watching = true } = {}) {
  let onDisk = await readFile(docPath, 'utf8'), doc = JSON.parse(onDisk), revision = 1, saving = Promise.resolve()
  const tabs = new Map(), waiting = new Map(), undo = [], log = []
  let nextId = 1, active = 0
  const note = entry => { log.push({ at: new Date().toISOString(), ...entry }); if (log.length > 200) log.shift() }
  const send = (tab, event, data) => tab.res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
  const broadcast = (event, data) => { for (const tab of tabs.values()) send(tab, event, data) }
  // Rename into place so a reader never sees half a document.
  const save = () => saving = saving.catch(() => {}).then(async () => {
    const temp = docPath + '.tmp'
    onDisk = JSON.stringify(doc, null, 2) + '\n'; await writeFile(temp, onDisk)
    await rename(temp, docPath)
  })
  async function change(patch, by, name = doc.class) {
    const { next, changes } = apply(doc, patch, name)
    if (changes.length) {
      undo.push(doc); if (undo.length > 100) undo.shift()
      doc = next; revision++
      await save(); note({ kind: 'design', by, class: name, changes }); broadcast('design', { doc: resolve(doc), revision, changes: name === doc.class ? changes : [], by, class: name })
    }
    return { revision, class: name, changes }
  }
  // Someone edited the document outside the studio: take theirs, never write over it.
  async function adopt() {
    await saving; const text = await readFile(docPath, 'utf8').catch(() => onDisk); if (text === onDisk) return
    try { const next = JSON.parse(text); resolve(next); undo.push(doc); doc = next; onDisk = text; revision++; note({ kind: 'design', by: 'file' }); broadcast('design', { doc: resolve(doc), revision, changes: [], by: 'file' }) } catch (error) { note({ kind: 'error', error: 'design document: ' + error.message }) }
  }
  async function choose(name, by) {
    resolve(doc, name)
    if (name !== doc.class) { undo.push(doc); if (undo.length > 100) undo.shift(); doc = { ...doc, class: name }; revision++; await save(); note({ kind: 'class', by, class: name }); broadcast('design', { doc: resolve(doc), revision, changes: [], by, class: name, chosen: true }) }
    return { revision, class: name, classes: Object.keys(doc.classes) }
  }
  async function revert(by) {
    if (!undo.length) throw Error('Nothing to undo')
    doc = undo.pop(); revision++
    await save(); note({ kind: 'undo', by }); broadcast('design', { doc: resolve(doc), revision, changes: [], by })
    return { revision, remaining: undo.length }
  }
  // The most recently focused tab is the one the user is looking at.
  function ask(command, args, timeout = 20000) {
    const tab = tabs.get(active) ?? [...tabs.values()].at(-1)
    if (!tab) throw Error(`No studio tab is open. Ask the user to open http://127.0.0.1:${server.address().port}/design/`)
    const id = nextId++
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { waiting.delete(id); reject(Error(`The studio tab did not answer "${command}". It may be in the background or have failed; check status for errors.`)) }, timeout)
      waiting.set(id, { resolve, reject, timer, tab: tab.id })
      send(tab, 'command', { id, command, args })
    })
  }
  const body = async req => {
    let size = 0; const parts = []
    for await (const part of req) { size += part.length; if (size > 24e6) throw Error('Request too large'); parts.push(part) }
    return JSON.parse(Buffer.concat(parts).toString() || '{}')
  }
  const server = createServer(async (req, res) => {
    const json = (code, data) => res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(data))
    // Only this machine may drive the studio: refuse rebinding hosts and foreign pages.
    const own = `127.0.0.1:${server.address().port}`, hosts = [own, own.replace('127.0.0.1', 'localhost')]
    if (!hosts.includes(req.headers.host)) return json(403, { error: 'Unexpected host' })
    if (req.headers.origin && !hosts.includes(req.headers.origin.replace(/^http:\/\//, ''))) return json(403, { error: 'Unexpected origin' })
    try {
      const url = new URL(req.url, 'http://x'), path = decodeURIComponent(url.pathname)
      if (path === '/api/events') {
        const id = nextId++
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' })
        const tab = { id, res, errors: [], state: null }
        tabs.set(id, tab); active = id
        send(tab, 'hello', { id, doc: resolve(doc), revision, schema })
        return req.on('close', () => {
          tabs.delete(id); if (active === id) active = [...tabs.keys()].at(-1) ?? 0
          for (const [key, w] of waiting) if (w.tab === id) { clearTimeout(w.timer); waiting.delete(key); w.reject(Error('The studio tab closed')) }
        })
      }
      if (path.startsWith('/api/')) {
        if (path === '/api/status') return json(200, { url: `http://${own}/design/`, revision, class: doc.class, classes: Object.keys(doc.classes), canUndo: undo.length, activeTab: active,
          tabs: [...tabs.values()].map(({ id, state, errors }) => ({ id, state, errors })), log: log.slice(-20) })
        if (path === '/api/design') return json(200, { doc: resolve(doc, new URL(req.url, 'http://x').searchParams.get('class') ?? undefined), revision, schema })
        if (req.method !== 'POST') return json(405, { error: 'Use POST' })
        if (!/^application\/json/.test(req.headers['content-type'] ?? '')) return json(415, { error: 'Send JSON' })
        const input = await body(req)
        if (path === '/api/change') return json(200, await change(input.patch ?? {}, input.by ?? 'studio', input.class))
        if (path === '/api/class') return json(200, await choose(String(input.class), input.by ?? 'studio'))
        if (path === '/api/undo') return json(200, await revert(input.by ?? 'studio'))
        if (path === '/api/command') return json(200, { result: await ask(String(input.command), input.args ?? {}, input.timeout) })
        if (path === '/api/tab') {
          const tab = tabs.get(input.id); if (!tab) return json(404, { error: 'Unknown tab' })
          if (input.focus) active = tab.id
          if (input.state) tab.state = input.state
          if (input.error) { tab.errors.push(String(input.error).slice(0, 2000)); tab.errors.splice(0, tab.errors.length - 20); note({ kind: 'error', tab: tab.id, error: input.error }) }
          return json(200, {})
        }
        if (path === '/api/reply') {
          const w = waiting.get(input.id); if (!w) return json(404, { error: 'No such request' })
          clearTimeout(w.timer); waiting.delete(input.id)
          input.error ? w.reject(Error(input.error)) : w.resolve(input.result)
          return json(200, {})
        }
        return json(404, { error: 'Unknown endpoint' })
      }
      // Load the same game in an isolated preview without opening a player's
      // saves, starting audio or polling the pad behind the editor.
      if (path === '/design/breakwater/game.html') {
        const html = await readFile(join(root, 'breakwater/index.html'), 'utf8')
        const prelude = '<script>Object.defineProperty(window,"localStorage",{value:null});Object.defineProperty(navigator,"getGamepads",{value:()=>[],configurable:true});window.AudioContext=undefined</script>'
        return res.writeHead(200, { 'Content-Type': types['.html'], 'Cache-Control': 'no-store' }).end(html.replace('<head>', '<head>' + prelude))
      }
      const lens = /^\/three\/(postprocessing|shaders)\/(\w+)\.js$/.exec(path)
      let file = lens ? `node_modules/three/examples/jsm/${lens[1]}/${lens[2]}.js` : studioFiles.get(path) ?? files.get(gameRoutes.get(path) ?? path)
      if (!file && (path === '/design' || path.startsWith('/design/'))) {
        const home = path === '/design' || path === '/design/'
        const breakwater = path === '/design/breakwater' || path === '/design/breakwater/' || (home && url.searchParams.get('game') === 'breakwater')
        const local = normalize(breakwater ? 'design/breakwater/index.html' : home ? 'design/index.html' : path.slice(1))
        if (local.startsWith('design' + sep) && /\.(html|css|js|json|wasm)$/.test(local)) file = local
      }
      if (!file) return res.writeHead(404).end('Not found')
      const data = await readFile(join(root, file))
      res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' }).end(data)
    } catch (error) {
      if (error.code === 'ENOENT') return res.writeHead(404).end('Not found')
      json(400, { error: error.message })
    }
  })
  const watchers = []
  if (watching) {
    let timer, reading; const changed = new Set(), file = basename(docPath)
    watchers.push(watch(dirname(docPath), (_, name) => { if (name === file) { clearTimeout(reading); reading = setTimeout(adopt, 80) } }))
    for (const dir of ['design', 'design/forge', 'design/breakwater', 'afterglow', 'afterglow/studio', 'breakwater']) watchers.push(watch(join(root, dir), { recursive: dir === 'breakwater' }, (_, name) => {
      if (!name || !/\.(js|css|html|wasm|blood|bin)$/.test(name)) return
      changed.add(dir + '/' + name); clearTimeout(timer)
      timer = setTimeout(() => { const list = [...changed]; changed.clear(); note({ kind: 'source', files: list }); broadcast('source', { files: list }) }, 150)
    }))
  }
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve) })
  return { url: `http://127.0.0.1:${server.address().port}`, async close() { watchers.forEach(w => w.close()); for (const t of tabs.values()) t.res.end(); server.closeAllConnections(); await new Promise(r => server.close(r)); await saving } }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const studio = await startStudio({ port: Number(process.env.STUDIO_PORT ?? 47936), ...(process.env.STUDIO_DOC && { docPath: process.env.STUDIO_DOC }) })
  console.log(studio.url + '/design/')
}
