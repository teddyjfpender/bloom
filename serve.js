// Run with Node or Bun. A missing WAD only affects the classic mode.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { files } from './site.js'

const routes = new Map([
  ['/', '/afterglow/index.html'], ['/afterglow', '/afterglow/index.html'],
  ['/afterglow/', '/afterglow/index.html'], ['/classic', '/index.html'], ['/play', '/index.html'],
])
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.wasm': 'application/wasm', '.png': 'image/png', '.blood': 'text/plain; charset=utf-8',
}
const server = createServer(async (req, res) => {
  const path = req.url.split('?')[0]
  const file = files.get(routes.get(path) || path)
  if (file) {
    try {
      const data = await readFile(new URL(file, import.meta.url))
      res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream',
        'Cache-Control': 'no-cache' })
      return res.end(data)
    } catch (e) {
      if (e.code !== 'ENOENT') console.error(e.message)
    }
  }
  res.writeHead(404).end('Not found')
})
server.listen(Number(process.env.PORT ?? 47935), '127.0.0.1', () => {
  console.log('http://127.0.0.1:' + server.address().port)
})
