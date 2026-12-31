import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
import { files } from '../../site.js'

test('the loopback server exposes both games and the exact Afterglow module list', async t => {
  const server=spawn(process.execPath,[fileURLToPath(new URL('../../serve.js',import.meta.url))],
    {env:{...process.env,PORT:'0'},stdio:['ignore','pipe','inherit']})
  t.after(()=>server.kill())
  const [line]=await once(server.stdout,'data')
  const url=new URL(String(line).trim())
  const get=path=>fetch(new URL(path,url))
  assert.match(await (await get('/')).text(),/Afterglow/)
  for (const path of ['/classic','/play']) {
    assert.match(await (await get(path)).text(),/doom\.wasm/)
  }
  for (const [path] of files) {
    if(path==='/doom1.wad') continue
    const response=await get(path)
    assert.equal(response.status,200,path)
    if(path.endsWith('.wasm')) assert.equal(response.headers.get('content-type'),'application/wasm')
    if(path.endsWith('.js')) assert.match(response.headers.get('content-type'),/javascript/)
    await response.arrayBuffer()
  }
  // Follow every import from the Vigil's page, so a new module cannot be left off the list.
  assert.match(await (await get('/vigil')).text(),/src="\/design\/game\.js"/)
  const seen=new Set(),queue=['/design/game.js','/design/forge-worker.js','/design/vigil.json','/design/hud.css','/design/game.css']
  while(queue.length) {
    const path=queue.pop()
    if(seen.has(path)) continue
    seen.add(path)
    const response=await get(path)
    assert.equal(response.status,200,path)
    if(!path.endsWith('.js')) continue
    for(const [,to] of (await response.text()).matchAll(/^(?:import|export)\b[^;]*?from\s*['"]([^'"]+)['"]|new URL\('([^']+)'/gm).map(m=>[0,m[1]??m[2]])) {
      if(to==='three') continue
      queue.push(to.startsWith('three/addons/')?to.replace('three/addons','/three'):new URL(to,'http://x'+path).pathname)
    }
  }
  assert.ok(seen.size>30)
  for (const path of ['/node_modules/three/package.json','/package.json','/afterglow/sim/sim.test.js']) {
    assert.equal((await get(path)).status,404)
  }
})
