// Run with Node or Bun. A missing WAD only affects the classic mode.
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname } from 'node:path'
import { files } from './site.js'

const routes = new Map([
  ['/', '/afterglow/index.html'], ['/afterglow', '/afterglow/index.html'],
  ['/afterglow/', '/afterglow/index.html'], ['/classic', '/index.html'], ['/play', '/index.html'],
  ['/vigil/war', '/design/war/index.html'], ['/vigil/war/', '/design/war/index.html'],
  ['/vigil/trials', '/design/trials/index.html'], ['/vigil/trials/', '/design/trials/index.html'],
  ['/vigil', '/design/game.html'], ['/vigil/', '/design/game.html'],
  ['/breakwater', '/breakwater/index.html'], ['/breakwater/', '/breakwater/index.html'],
])
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webm': 'video/webm', '.blood': 'text/plain; charset=utf-8',
}
const server = createServer(async (req, res) => {
  const path = req.url.split('?')[0]
  const file = files.get(routes.get(path) || path)
  if (file) {
    try {
      // The browser asks each time, and is only sent what has changed since.
      const at = new URL(file, import.meta.url), { mtimeMs, size } = await stat(at), tag = `"${size.toString(36)}-${Math.floor(mtimeMs).toString(36)}"`
      const head = { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache', ETag: tag }
      if (req.headers['if-none-match'] === tag) return res.writeHead(304, head).end()
      const data = await readFile(at)
      return res.writeHead(200, head).end(data)
    } catch (e) {
      if (e.code !== 'ENOENT') console.error(e.message)
    }
  }
  res.writeHead(404).end('Not found')
})
server.listen(Number(process.env.PORT ?? 47935), '127.0.0.1', () => {
  console.log('http://127.0.0.1:' + server.address().port)
})
