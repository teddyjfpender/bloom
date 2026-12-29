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
  for (const path of ['/node_modules/three/package.json','/package.json','/afterglow/sim/sim.test.js']) {
    assert.equal((await get(path)).status,404)
  }
})
