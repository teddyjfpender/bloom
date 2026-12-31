import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { html } from '../../tools/offline.mjs'
import { files, vigil } from '../../site.js'

test('offline export contains only public modules, both exact Wasm binaries and the worker',()=>{
  const encoded=html.match(/\}\)\('([a-zA-Z0-9+/]+=*)'\)/)[1]
  const modules=JSON.parse(gunzipSync(Buffer.from(encoded,'base64')))
  const scripts=[...files.keys()].filter(p=>p.endsWith('.js') && !vigil.has(p)).map(p=>'bloom'+p)
  assert.deepEqual(Object.keys(modules),scripts)
  for(const src of Object.values(modules)){
    assert.doesNotMatch(src,/import\.meta\.url/)
    for(const [,dep] of src.matchAll(/\bfrom\s*["'](bloom\/[^'"]+|\.\.?\/[^'"]+)['"]/g))
      assert.ok(modules[dep],'unresolved offline dependency '+dep)
  }
  for(const [script,wasm] of [['sim/sim','sim/sim'],['studio/generate','studio/studio']]){
    const src=modules['bloom/afterglow/'+script+'.js']
    const data=src.match(/data:application\/wasm;base64,([a-zA-Z0-9+/]+=*)/)[1]
    assert.deepEqual(Buffer.from(data,'base64'),readFileSync(new URL('../'+wasm+'.wasm',import.meta.url)))
  }
  assert.match(modules['bloom/afterglow/studio/assets.js'],/new Worker\(__BLOOM_WORKER__\)/)
  assert.doesNotMatch(html,/<script[^>]+src=|href="\/classic"|href="\/afterglow/)
  assert.ok(html.includes('GNU GENERAL PUBLIC LICENSE'))
})
