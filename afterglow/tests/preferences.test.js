import assert from 'node:assert/strict'
import { test } from 'node:test'
import { preferences, profiles, remap, defaultPad, defaultKeys } from '../preferences.js'

function storage(value) {
  return {
    getItem(key){return key==='bloom.afterglow.best'?'895':value},
    setItem(_,data){value=data}
  }
}

test('guest scores migrate, profiles own their settings and the selected player survives reload',()=>{
  const local=storage()
  const book=profiles(local)
  assert.equal(book.active.best,895)
  book.active.settings.volume=27
  assert.equal(book.create('  Rose    Finch  '),'')
  assert.equal(book.active.name,'Rose Finch')
  assert.equal(book.active.best,0)
  assert.equal(book.active.settings.volume,27)
  book.active.best=1025
  const cfg=book.active.settings
  cfg.theme='medieval'
  cfg.volume=75
  remap(cfg.keys,'KeyD','KeyS')
  remap(cfg.keys,'KeyF','KeyD')
  remap(cfg.keys,'KeyA','KeyJ')
  remap(cfg.pad,0,3)
  remap(cfg.pad,2,0)
  book.save()
  const next=profiles(local,true)
  assert.deepEqual(next.active,book.active)
  assert.match(next.create('rose finch'),/already exists/)
  assert.match(next.create('   '),/callsign/)
  assert.equal(next.signIn(41),false)
  next.remove()
  assert.equal(next.active.name,'Guest')
  assert.equal(next.active.settings.volume,27)
  assert.deepEqual(next.active.settings.keys,defaultKeys)
  assert.deepEqual(next.active.settings.pad,defaultPad)
  next.remove()
  assert.equal(profiles(local).players.length,1)
})

test('preferences validate bindings, pause, ranges and unsupported display choices',()=>{
  const cfg=preferences({theme:'missing',cap:99,target:165,fov:460,deadzone:0,
    quality:'low',audio:'false',stickSpeed:NaN,pad:defaultPad.toReversed(),
    keys:{KeyW:'Escape',KeyS:'Tab',KeyP:'KeyW',KeyQ:'KeyW'}},true)
  assert.deepEqual([cfg.theme,cfg.cap,cfg.target,cfg.fov,cfg.deadzone],['afterglow',0,165,82,4])
  assert.ok(cfg.audio && cfg.steady && cfg.stickSpeed===100 && cfg.quality==='auto')
  assert.deepEqual(cfg.pad,defaultPad)
  assert.equal(new Set(Object.values(cfg.keys)).size,Object.keys(defaultKeys).length)
  assert.equal(cfg.keys.KeyS,'KeyS')
  assert.equal(cfg.keys.KeyP,'KeyW')
})

test('blocked storage, corrupt snapshots and full profile lists never prevent guest play',()=>{
  for(const local of [null,storage('{'),{getItem(){throw Error()},setItem(){throw Error()}}]) {
    const book=profiles(local)
    assert.equal(book.active.name,'Guest')
    assert.equal(book.saved,false)
    for(let i=1;i<=8;i++) assert.equal(book.create('Pilot '+i),'')
    assert.match(book.create('Overflow'),/eight/)
    assert.equal(book.signIn(0),true)
    assert.equal(book.active.name,'Guest')
  }
})

test('controller-only callsigns are unique and control prompts persist per player',()=>{
  const local=storage(),book=profiles(local)
  for(let i=0;i<8;i++) {
    const name=book.suggest()
    assert.ok(name.length<=20 && name!==book.suggest(name))
    assert.equal(book.create(name),'')
  }
  book.active.settings.prompts='shapes'
  book.save()
  assert.equal(profiles(local).active.settings.prompts,'shapes')
  assert.equal(profiles(local).players[0].settings.prompts,'auto')
  assert.equal(preferences({prompts:'unknown'}).prompts,'auto')
})
