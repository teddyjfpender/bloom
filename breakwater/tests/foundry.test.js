import test from 'node:test'
import assert from 'node:assert/strict'
import { createFoundry, ensurePack, keyOf } from '../view/foundry.js'

test('retiring the sculptor drains pending and queued jobs even when another worker fails', async t => {
  // A minimal valid module. Only the workers would use its exports.
  t.mock.method(globalThis, 'fetch', async () => new Response(Uint8Array.of(0, 97, 115, 109, 1, 0, 0, 0)))
  const old = globalThis.Worker, crew = [], jobs = []
  let started
  const firstJob = new Promise(resolve => { started = resolve })
  globalThis.Worker = class {
    constructor() { crew.push(this) }
    postMessage({ id }) {
      jobs.push(() => this.onmessage({ data: { id, out: [] } }))
      started()
    }
    terminate() { this.stopped = true }
  }
  t.after(() => { if (old) globalThis.Worker = old; else delete globalThis.Worker })
  const f = createFoundry({ hands: 1 })
  const first = f.pack('yard'), second = f.pack('dead'), last = f.pack('arms')
  f.rest()
  await firstJob
  assert.equal(crew.length, 1)
  assert.ok(!crew[0].stopped)
  const failure = assert.rejects(first, /failed to load/)
  crew[0].onerror({ message: 'failed to load' })
  await failure
  assert.ok(crew[0].stopped)
  assert.equal(crew.length, 2)
  f.rest()
  assert.ok(!crew[1].stopped)
  jobs[1]()
  await second
  assert.ok(!crew[1].stopped)
  jobs[2]()
  await last
  assert.ok(crew[1].stopped)
})

test('rack and first-person assembly recover the same missing layer exactly once', async () => {
  const full = {wear: Uint8Array.of(75,70)}
  const made = new Map([[keyOf(310),full],[keyOf(311),null]])
  const calls=[]
  const foundry = {
    made, pack: async () => 2,
    async cast(form,layer,size,voxel) {
      calls.push([form,voxel])
      const piece = { wear:Uint8Array.of(64,230) }
      made.set(keyOf(form,layer,size),piece)
      return piece
    }
  }
  const list = [310,311,312,102].map(form=>({form,pack:form===102?'yard':'arms',voxel:.001}))
  const first=ensurePack(foundry,'arms',list)
  assert.equal(first,ensurePack(foundry,'arms',list))
  assert.equal(await first,3)
  assert.deepEqual(calls,[[312,.001]])
  assert.deepEqual([...made.get(keyOf(310)).wear],[75,70])
  assert.deepEqual([...made.get(keyOf(312)).wear],[128,25])
  await ensurePack(foundry,'yard',list)
  assert.deepEqual([...made.get(keyOf(102)).wear],[64,230])
})
