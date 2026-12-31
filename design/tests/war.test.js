import test from 'node:test'
import assert from 'node:assert/strict'
import { initialWar, warKey, isCampaign, readWar, loadCampaign, describeWar, planOperation, settleWar, finishOperation, startOperation, controlGain, minsterGain } from '../war.js'
import { fronts } from '../fronts.js'

function field(state, id, n = 3, caches = 0, outcome = 'extracted') {
  return {
    ...planOperation(state, id, state.turn * 55 + 4),
    sites: fronts[id].sites.slice(0, n).map(site => site.id),
    caches: fronts[id].caches.slice(0, caches).map(c => c.id),
    outcome, risks: 0, rooms: []
  }
}
function minster(state, id, risks = 0) {
  return {
    ...planOperation(state, id, 651, 'minster'), sites: [], caches: [], risks,
    rooms: ['yard','garden','choir','court','crossing','yard','altar'], outcome: 'extracted'
  }
}

test('the board and the play adapter quote the same operation and control award', () => {
  const w = initialWar(), view = describeWar(w)
  assert.deepEqual(view.fronts.map(f => f.threat), [1,3,2])
  for (const f of view.fronts) {
    const op = field(w, f.id)
    assert.equal(op.priority, f.priority)
    assert.equal(op.threat, f.threat)
    assert.equal(settleWar(w, op).last.delta, controlGain(f, 3))
    assert.equal(settleWar(w, field(w, f.id, 5)).last.delta, controlGain(f, 5))
    assert.equal(settleWar(w, minster(w, f.id)).last.delta, minsterGain(f))
  }
  assert.throws(() => planOperation(w, '__proto__', 123))
  assert.throws(() => planOperation(w, 'shoals', 0))
  assert.throws(() => planOperation(w, 'pines', 2, 'typo'))
})

test('one deployment per turn, no duplicate or partial rewards', () => {
  const original = initialWar()
  const receipt = field(original, 'shoals')
  const after = settleWar(original, receipt)
  assert.deepEqual(original, initialWar())
  assert.equal(after.turn, 2)
  assert.equal(after.progress, 1)
  assert.equal(after.control.pines, original.control.pines - 3)
  assert.equal(settleWar(after, receipt), after)
  assert.equal(settleWar(after, field(original, 'caldera')), after)
  assert.equal(planOperation(after,'pines',5).support, 'secondwind')
  const lost = settleWar(after, field(after, 'caldera', 0, 0, 'fallen'))
  assert.equal(lost.last.delta, -6)
  assert.equal(lost.victories, 1)
  assert.equal(planOperation(lost, 'pines', 5).support, null)
})

test('orders cross mission types, require different fronts and survive a campaign rollover', () => {
  const first = initialWar()
  let w = settleWar(first, field(first, 'shoals', 5))
  assert.equal(w.control.pines, first.control.pines)
  w = settleWar(w, minster(w, 'shoals'))
  assert.equal(w.progress, 1)
  w = settleWar(w, minster(w, 'pines'))
  assert.equal(w.chapter, 2)
  assert.equal(w.last.order, 1)
  assert.ok(describeWar(w).last.dispatch)
  assert.ok(planOperation(w, 'pines', 5).reinforced)
  w = settleWar(w, field(w, 'caldera', 3, 4, 'fallen'))
  assert.equal(w.progress, 0)
  w = settleWar(w, minster(w, 'pines', 5))
  assert.equal(w.progress, 3)
  w = settleWar(w, field(w, 'pines', 3, 4))
  assert.equal(w.chapter, 3)
  w = settleWar(w, minster(w, 'caldera', 3))
  assert.equal(w.chapter, 3)
  w = settleWar(w, field(w, 'caldera', 5))
  assert.equal(w.chapter, 1)
  assert.equal(w.cycle, 2)
  assert.equal(w.progress, 0)
  assert.deepEqual(w.flags, [])
  assert.ok(isCampaign(JSON.parse(JSON.stringify(w))))
})

test('a malformed report or an invalid stored campaign cannot change progress', () => {
  const w = initialWar(), r = field(w,'pines'), m = minster(w,'pines')
  for (const bad of [null, {}, [], { ...r, sites: [] }, { ...r, version: 2 }, { ...r, frontId: 'caldera' },
    { ...r, sites: ['hunt','hunt','hunt'] }, { ...r, caches: ['unknown'] }, { ...r, seed: NaN },
    { ...r, outcome: 'victory' }, { ...r, mode: 'minster' }, { ...m, rooms: m.rooms.slice(0,6) },
    { ...m, risks: -1 }, { ...m, sites: r.sites }, { ...m, rooms: [...m.rooms.slice(0,6), 'court'] }
  ]) assert.equal(settleWar(w, bad), w)
  for (const data of ['', 'null', '{', '[]', JSON.stringify({ ...w, control: {} }),
    JSON.stringify({ ...w, chapter: 9 }), JSON.stringify({ ...w, flags: ['garden'] })]) {
    assert.deepEqual(loadCampaign({ getItem: () => data }), initialWar())
  }
})

test('local adapter persists completed turns and tolerates private browsing', () => {
  const store = new Map()
  const storage = { setItem: (k,v) => store.set(k,v), getItem: key => store.get(key) }
  const op = startOperation('caldera', 59, 'field', storage)
  const r = field(initialWar(), 'caldera')
  assert.equal(op.key, r.key)
  const first = finishOperation(r, storage)
  assert.ok(first.saved)
  assert.equal(finishOperation(r, storage).applied, false)
  assert.equal(readWar(storage).turn, 2)
  assert.equal(JSON.parse(store.get(warKey)).victories, 1)
  const denied = { getItem() { throw new Error('denied') }, setItem() { throw new Error('denied') } }
  const next = finishOperation(field(loadCampaign(denied), 'shoals'), denied)
  assert.equal(next.saved, false)
  assert.equal(next.applied, true)
})

test('control, threat and turn history stay bounded across a long mixed campaign', () => {
  let w = initialWar()
  for (let i = 0; i < 640; i++) {
    const id = ['shoals','pines','caldera'][i % 3]
    w = settleWar(w, i % 4 === 0 ? minster(w, id, i % 5) : field(w, id, 3 + i % 3, i % 4, i % 5 ? 'extracted' : 'fallen'))
    assert.equal(w.turn, i + 2)
    assert.ok(isCampaign(w))
    for (const a of describeWar(w).fronts) {
      assert.ok(a.threat >= 1 && a.threat <= 5)
      assert.ok(a.control >= 0 && a.control <= 100)
    }
  }
  assert.ok(w.cycle > 12)
  assert.ok(JSON.stringify(w).length < 1024)
})

test('a host issues one seed, can reject a racing deployment and owns both mission types', () => {
  let snapshot = initialWar(), commits = 0, reject = true
  const adapter = {
    read: () => snapshot,
    seedFor: ({ mode, turn }) => turn * 55 + 4 + Number(mode === 'minster'),
    commit({ expectedTurn, report, next }) {
      commits++
      if (expectedTurn !== snapshot.turn || reject) return false
      assert.deepEqual(settleWar(snapshot, report), next)
      snapshot = next
      return true
    }
  }
  const request = field(snapshot, 'shoals')
  assert.equal(request.key, startOperation('shoals', 997, 'field', adapter).key)
  assert.equal(finishOperation(request, adapter).applied, false)
  assert.deepEqual(snapshot, initialWar())
  reject = false
  assert.equal(finishOperation(request, adapter).saved, true)
  assert.equal(finishOperation(request, adapter).applied, false)
  assert.equal(commits, 2)
  const contract = startOperation('pines', 6050, 'minster', adapter)
  assert.equal(contract.seed, 115)
  assert.equal(contract.support, 'secondwind')
  const record = { ...minster(snapshot, 'pines'), ...contract }
  const broken = { ...adapter, commit() { throw new Error('offline') } }
  assert.ok(finishOperation(record, broken).error)
  assert.equal(snapshot.turn, 2)
  assert.equal(finishOperation(record, adapter).applied, true)
  assert.equal(readWar(adapter).chapter, 2)
})

test('a readable save at quota keeps the next turn in memory, then accepts a newer snapshot', () => {
  let data = JSON.stringify(initialWar())
  const storage = { getItem: () => data, setItem: () => { throw Error('quota') } }
  const record = field(initialWar(), 'caldera')
  assert.equal(finishOperation(record, storage).saved, false)
  assert.equal(readWar(storage).turn, 2)
  assert.equal(finishOperation(record, storage).applied, false)
  data = JSON.stringify(settleWar(initialWar(), field(initialWar(), 'shoals')))
  assert.equal(readWar(storage).last.id, 'shoals')
})
