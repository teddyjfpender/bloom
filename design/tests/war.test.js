import test from 'node:test'
import assert from 'node:assert/strict'
import { initialWar, warKey, isCampaign, readWar, loadCampaign, describeWar, planOperation, settleWar, finishOperation, startOperation, controlGain, minsterGain, nextSortie, mountCampaign } from '../war.js'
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

test('the debrief helps finish the order, including when a raid points back to an already lit port', () => {
  let w = initialWar()
  w = settleWar(w, field(w, 'shoals'))
  const priority = nextSortie(describeWar(w))
  assert.equal(priority.area.id, 'caldera')
  w = settleWar(w, field(w, 'shoals'))
  assert.equal(describeWar(w).raid.id, 'shoals')
  assert.notEqual(nextSortie(describeWar(w)).area.id, 'shoals')
  w = settleWar(w, field(w, 'pines'))
  const supply = nextSortie(describeWar(w))
  assert.equal(supply.area.id, describeWar(w).raid.id)
  assert.ok(supply.task.includes(supply.area.raid.objective))
  assert.match(supply.task, /6 more caches/)
  w = settleWar(w, field(w, 'shoals', 3, 3))
  w = settleWar(w, field(w, 'caldera', 3, 2))
  assert.match(nextSortie(describeWar(w)).task, /1 more cache\./)
  w = settleWar(w, field(w, 'pines', 3, 1))
  assert.match(nextSortie(describeWar(w)).task, /all five/)
})

test('breaking the blockade doubles relief only after a full final crossing', () => {
  const start = initialWar(), third = { ...start, turn: 6, chapter: 3 }
  const broken = { ...field(third, 'caldera', 5), blockade: true }
  const victory = settleWar(third, broken), plain = settleWar(third, { ...broken, blockade: false })
  assert.equal(victory.last.blockade, true)
  assert.equal(victory.chapter, 1)
  for (const id of ['shoals','pines']) {
    assert.equal(victory.control[id], third.control[id] + 16)
    assert.equal(victory.control[id], plain.control[id] + 8)
  }
  const defeat = settleWar(third, { ...broken, outcome: 'fallen' })
  assert.equal(defeat.last.blockade, false)
  assert.ok(defeat.control.shoals < third.control.shoals)
  assert.equal(settleWar(start, { ...field(start, 'pines', 5), blockade: true }), start)
  assert.equal(settleWar(third, { ...field(third, 'pines', 4), blockade: true }), third)
  assert.equal(settleWar(third, { ...minster(third, 'pines'), blockade: true }), third)
  assert.equal(settleWar(third, { ...broken, blockade: 1 }), third)
  assert.equal(settleWar(victory, broken), victory)
})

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

test('sailing rescues a ship, releases the garrison and permanently offers its support after a defeat', () => {
  const start = initialWar()
  const first = settleWar(start, field(start, 'shoals', 5))
  const second = settleWar(first, field(first, 'shoals', 5))
  assert.equal(second.last.delta, 100 - first.control.shoals)
  assert.equal(second.last.launched, true)
  assert.equal(second.ships.shoals, 1)
  assert.equal(second.control.shoals, 25)
  assert.equal(describeWar(second).ships, 1)
  assert.match(describeWar(second).last.dispatch, /Kestrel/)
  const after = settleWar(second, field(second, 'caldera', 1, 0, 'fallen'))
  assert.equal(planOperation(after, 'pines', 89).support, null)
  for (const mode of ['field','minster']) {
    const op = planOperation(after, 'pines', 89, mode, 'shoals')
    assert.equal(op.support, 'secondwind')
    const record = { ...(mode === 'field' ? field(after, 'pines') : minster(after, 'pines')), ...op }
    assert.equal(settleWar(after, record).turn, after.turn + 1)
    assert.equal(settleWar(after, { ...record, ship: null }), after)
    assert.equal(settleWar(after, { ...record, ship: 'caldera' }), after)
  }
  assert.throws(() => planOperation(after, 'pines', 89, 'field', 'caldera'))
  assert.equal(startOperation('pines', 89, 'field', { getItem: () => JSON.stringify(after) }, 'pines').ship, null)
  assert.deepEqual(first.ships, initialWar().ships)
  assert.equal(isCampaign({ ...after, ships: { ...after.ships, pines: -1 } }), false)
})
test('old campaigns can embark without losing a turn, and passive control alone cannot launch a ship', () => {
  const state = initialWar()
  delete state.ships
  state.control.shoals = 98
  assert.ok(isCampaign(state))
  const a = settleWar(state, field(state, 'caldera', 5))
  const b = settleWar(a, field(a, 'pines'))
  assert.equal(b.control.shoals, 99)
  assert.equal(b.ships.shoals, 0)
  const c = settleWar(b, minster(b, 'shoals'))
  assert.equal(c.ships.shoals, 1)
  assert.equal(c.last.delta, 1)
})

test('the visible enemy move has consequences that match the selected operation', () => {
  const a = settleWar(initialWar(), field(initialWar(), 'shoals'))
  const b = settleWar(a, field(a, 'pines'))
  const view = describeWar(b)
  const defended = view.fronts.find(front => front.raid)
  const other = view.fronts.find(front => !front.raid)
  assert.equal(view.raid.id, defended.id)
  assert.equal(planOperation(b, defended.id, 12).raid.site, view.raid.site)
  assert.equal(planOperation(b, other.id, 12).raid, null)
  const raided = settleWar(b, field(b, other.id, 3))
  assert.equal(raided.control[defended.id], defended.control - view.raid.loss)
  assert.equal(raided.last.repelled, false)
  assert.notEqual(describeWar(raided).raid?.id, defended.id)
  for (const report of [field(b, defended.id), field(b, other.id, 5), minster(b, other.id)]) {
    const next = settleWar(b, report)
    assert.equal(next.last.repelled, true)
    assert.ok(next.control[defended.id] >= defended.control || next.last.launched)
  }
})

test('the optional captain is worth extra control only on a successful full sweep', () => {
  const w = initialWar(), normal = field(w, 'pines', 5)
  const win = settleWar(w, { ...normal, bounty: true })
  assert.equal(win.last.delta, settleWar(w, normal).last.delta + 8)
  assert.ok(win.last.bounty)
  const defeat = settleWar(w, { ...normal, bounty: true, outcome: 'fallen' })
  assert.equal(defeat.last.bounty, false)
  assert.equal(defeat.last.delta, settleWar(w, { ...normal, outcome: 'fallen' }).last.delta)
  for (const r of [field(w,'shoals',4), minster(w,'pines')]) assert.equal(settleWar(w, { ...r, bounty: true }), w)
})

test('Blood Moon is opt-in and bound to the same quoted reward in both deployment formats', () => {
  const w = initialWar()
  for (const base of [field(w, 'shoals'), minster(w, 'shoals', 2)]) {
    const op = planOperation(w, base.frontId, base.seed, base.mode, null, true)
    const r = { ...base, ...op }
    assert.notEqual(op.key, base.key)
    assert.equal(settleWar(w, r).last.delta, settleWar(w, base).last.delta + 10)
    assert.equal(settleWar(w, { ...r, moon: false }), w)
    assert.equal(settleWar(w, { ...base, moon: true }), w)
    assert.equal(settleWar(w, { ...r, moon: 1 }), w)
    assert.equal(settleWar(w, { ...r, outcome:'fallen' }).last.delta, settleWar(w, { ...base, outcome:'fallen' }).last.delta)
    const almost = { ...w, control:{ ...w.control, shoals:96 } }
    const rescue = settleWar(almost, r)
    assert.equal(rescue.last.delta, 4)
    assert.ok(rescue.last.launched)
    assert.equal(rescue.control.shoals, 25)
  }
  const seeds = []
  const adapter = { read:() => w, seedFor(o) { seeds.push(o); return 72 }, commit:() => true }
  assert.equal(startOperation('pines', 2, 'minster', adapter, null, true).key, '1/pines/minster/72/moon')
  assert.equal(seeds[0].moon, true)
})

test('a delayed host receives a single request per key and pays only after acceptance', async () => {
  let state = initialWar(), messages = 0, resolve
  const host = { read: () => state, commit: ({ next }) => {
    messages++
    return new Promise(accept => { resolve = () => { state = next; accept(true) } })
  } }
  const report = field(state, 'shoals')
  const saving = finishOperation(report, host)
  assert.equal(finishOperation({ ...report }, host), saving)
  assert.equal(readWar(host).turn, 1)
  assert.equal(messages, 1)
  resolve()
  assert.equal((await saving).saved, true)
  assert.equal(readWar(host).turn, 2)
  assert.equal((await finishOperation(report, host)).applied, false)
  assert.equal(messages, 1)
})
test('an asynchronous rejection can be retried and a concurrent conflict refreshes the map', async () => {
  let state = initialWar(), attempts = 0
  const host = { read: () => state, async commit({ next }) {
    attempts++
    if (attempts === 1) throw new Error('offline')
    if (attempts === 2) { state = next; return true }
    state = settleWar(state, field(state, 'caldera'))
    return false
  } }
  const report = minster(state, 'pines', 2)
  const retryable = await finishOperation(report, host)
  assert.ok(retryable.error)
  assert.equal(retryable.applied, false)
  assert.equal(state.turn, 1)
  assert.equal((await finishOperation(report, host)).saved, true)
  const conflict = await finishOperation(field(state, 'shoals'), host)
  assert.equal(conflict.applied, false)
  assert.equal(conflict.error, undefined)
  assert.equal(conflict.view.last.id, 'caldera')
  assert.equal(conflict.view.turn, 3)
})

test('winning a captain duel and the minster secures the bounty, with no credit for an early defeat', () => {
  const w = initialWar(), attempt = minster(w, 'caldera', 1)
  assert.equal(settleWar(w, { ...attempt, bounty:true }).last.delta, 36)
  assert.equal(settleWar(w, { ...attempt, bounty:true, rooms:attempt.rooms.slice(0, 5), outcome:'fallen' }), w)
  const defeat = settleWar(w, { ...attempt, bounty:true, rooms:attempt.rooms.slice(0, 6), outcome:'fallen' })
  assert.equal(defeat.last.bounty, false)
  assert.equal(defeat.last.delta, 0)
})
test('the decision at dawn stays with the fleet until a field attempt resolves', () => {
  const w = initialWar(), clear = minster(w, 'shoals')
  assert.equal(settleWar(w, { ...clear, fate:'fake' }), w)
  assert.equal(settleWar(w, { ...clear, fate:'road', outcome:'fallen' }), w)
  assert.equal(settleWar(w, { ...field(w,'pines'), fate:'refuge' }), w)
  for (const fate of ['refuge','road']) {
    const saved = settleWar(w, { ...clear, fate })
    assert.ok(isCampaign(saved))
    assert.equal(describeWar(saved).dawn.id, fate)
    assert.equal(planOperation(saved,'shoals',8,'minster').dawn, null)
    const failed = settleWar(saved, { ...minster(saved,'pines'), outcome:'fallen' })
    assert.equal(failed.dawn, fate)
    const r = field(failed,'caldera')
    assert.equal(r.dawn.id, fate)
    assert.ok(r.key.endsWith('/' + fate))
    assert.equal(settleWar(failed,{...r,key:r.key.slice(0,-fate.length-1)}),failed)
    for (const outcome of ['fallen','extracted']) assert.equal(settleWar(failed,{ ...r, outcome }).dawn, null)
  }
})

test('a parent can reuse a frame for different campaigns and invalidate the old mount', async t => {
  const frame = Object.assign(new EventTarget(), { localName: 'iframe', contentWindow: new EventTarget() })
  const original = globalThis.frameElement
  globalThis.frameElement = frame
  t.after(() => { if (original) globalThis.frameElement = original; else delete globalThis.frameElement })
  let w = initialWar(), deliver
  const seen = []
  frame.addEventListener('vigil:report', e => seen.push(e.detail.key))
  frame.contentWindow.addEventListener('vigil:war', () => seen.push('refresh'))
  const host = { read: () => w, commit: () => new Promise(resolve => { deliver = resolve }) }
  const first = mountCampaign(frame, host)
  assert.equal(frame.src, '/vigil/war')
  assert.throws(() => mountCampaign(frame, host, { mode: 'field' }))
  assert.throws(() => mountCampaign(frame, host, { ship: 'pines' }))
  assert.throws(() => mountCampaign(frame, host, { mode: 'minster', frontId: 'missing' }))
  assert.throws(() => mountCampaign(frame, { ...host, read: () => ({}) }))
  assert.throws(() => mountCampaign(frame, {}))
  const inFlight = finishOperation(field(w, 'caldera'))
  w = { ...initialWar(), turn: 10, victories: 6, ships: { shoals: 1, pines: 0, caldera: 0 } }
  const second = mountCampaign(frame, host, { mode: 'minster', frontId: 'pines', ship: 'shoals', moon: true })
  assert.equal(frame.src, '/vigil?minster=pines&ship=shoals&moon=1')
  first.refresh()
  first.close()
  deliver(true)
  await inFlight
  assert.deepEqual(seen, [])
  assert.equal(readWar().turn, 10)
  second.refresh()
  assert.deepEqual(seen, ['refresh'])
  second.close()
  assert.equal(frame.src, 'about:blank')
  assert.equal(frame.vigilCampaign, undefined)
})
