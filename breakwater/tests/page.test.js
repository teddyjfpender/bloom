import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { breakwater, files } from '../../site.js'
import { createFlash } from '../view/flash.js'
const root = new URL('../../', import.meta.url)
test('everything the page asks for is on the public list', () => {
  const seen = new Set(), queue = ['/breakwater/main.js', '/breakwater/view/forge-worker.js', '/breakwater/loop/style.css', '/breakwater/index.html']
  while (queue.length) { const at = queue.pop(); if (seen.has(at)) continue; seen.add(at); assert.ok(files.has(at), at + ' is not served'); assert.ok(existsSync(new URL(files.get(at), root)), at); if (!at.endsWith('.js')) continue
    for (const m of readFileSync(new URL(files.get(at), root), 'utf8').matchAll(/^(?:import|export)\b[^;\n]*?from\s*['"]([^'"]+)['"]/gm)) if (m[1] !== 'three') queue.push(m[1].startsWith('three/addons/') ? m[1].replace('three/addons', '/three') : new URL(m[1], 'http://x' + at).pathname) }
  assert.ok(seen.size > 30); for (const n of ['watch', 'dead', 'hands', 'spray', 'sea', 'forge']) assert.ok(breakwater.has(`/breakwater/wasm/${n}.wasm`)); for (const at of breakwater.keys()) assert.ok(!/tests|tools|\.blood|\.md/.test(at), at)
})
test('the flash purse gives at most one a second, and nothing in comfort mode', () => {
  const f = createFlash(); let n = 0; for (let i = 0; i < 600; i++) { f.step(1 / 60); if (f.ask(1)) n++ } assert.equal(n, 8); assert.ok(f.given.every((t, i, list) => !i || t - list[i-1] >= 1.35)); const calm = createFlash({ calm: () => true }); calm.step(5); assert.equal(calm.ask(1), 0)
})
