// Browser test for the actual title menu, saved issue, island, weapon racks,
// pad inputs, ADS, reloads and a return to the classic daily.
const assert = require('node:assert/strict')
module.exports = async function modern({ page, tap, shot, rest }) {
  const active = () => page.evaluate(() => document.activeElement?.id)
  const night = () => page.evaluate(() => {
    const { me, arms, world } = bw.state
    return [arms[me.slot].id, world.spare[6] >>> 8, bw.keep.settings.weapon]
  })
  await page.evaluate(() => Promise.all([bw.parts.world.rest, bw.parts.world.signs.load, bw.parts.hands.rest]))
  await tap(13)
  assert.equal(await active(), 'armoury')
  await tap(0)
  assert.equal(await active(), 'equip-1')
  await page.evaluate(() => Promise.all(Array.from(document.querySelectorAll('.armoury img'), i => i.decode())))
  await shot('armoury')
  const normal = page.viewportSize()
  for (const [width,height] of [[390,844],[768,600],[1280,720]]) {
    await page.setViewportSize({width,height})
    assert.ok(await page.evaluate(() => document.querySelector('#menu').scrollWidth <= innerWidth &&
      [...document.querySelectorAll('.armoury button')].every(b => b.scrollWidth <= b.clientWidth + 1)))
  }
  await page.setViewportSize(normal)
  await page.keyboard.press('Escape')
  assert.equal(await active(), 'armoury')
  await page.keyboard.press('Enter')
  // Each choice starts from the same menu. Reveal the selected gun behind
  // it and verify the deck and signs even before entering a live game.
  for (const id of [21,22,24,25,26,1]) {
    await page.locator('#equip-' + id).click()
    assert.equal(await active(), 'start')
    assert.deepEqual(await night(), [id, id===1 ? 0 : id,id])
    await page.locator('#armoury').click()
    assert.equal(await active(),'equip-' + id)
  }
  await tap(12)
  await tap(12)
  for (let i = 0; i < 2 && await active() !== 'equip-23'; i++) await tap(15)
  assert.equal(await active(),'equip-23')
  await tap(0)
  assert.equal(await active(),'start')
  await tap(0)
  await page.waitForFunction(() => document.body.dataset.view === 'play')
  await rest(400)
  assert.deepEqual(await night(),[23,23,23])
  await page.evaluate(() => {
    bw.hold(true)
    bw.state.world.phase_t = 999
    bw.keep.taught = 9
  })
  const draw = async n => page.evaluate(n => {
    const gl = bw.renderer.getContext(), pixel = new Uint8Array(4)
    for (let i = 0; i < n; i++) {
      bw.draw(1/60)
      if (i % 5 === 4 || i === n-1) gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
    }
  }, n)
  const button = async (i,frames) => {
    await page.evaluate(i => press(i,true),i)
    await draw(frames)
    await page.evaluate(i => press(i,false),i)
  }
  await draw(24)
  await shot('meridian')
  await button(6,12)
  assert.equal(await page.evaluate(() => bw.state.me.aim),1)
  await shot('optic')
  await button(7,24)
  await draw(15)
  const mag = await page.evaluate(() => bw.state.arms[0].mag)
  assert.ok(mag < 29 && mag >= 25)
  await button(2,3)
  await draw(41)
  await shot('exchange')
  await draw(60)
  assert.deepEqual(await page.evaluate(() => [bw.state.arms[0].mag,bw.state.arms[0].reserve]), [30,mag])
  const rack = async id => {
    await page.evaluate(id => {
      const { u } = bw.parts.world.signs.boards.find(b => b.u.kind === 20 && b.u.id === id)
      Object.assign(bw.state.me, { x:u.x+u.nx*2.12, y:u.base, z:u.z+u.nz*2.12, vx:0,vy:0,vz:0 })
      bw.controls.look.yaw = Math.atan2(u.nx,u.nz)
      bw.controls.look.pitch = -.065
    }, id)
    await draw(15)
    const info = await page.evaluate(id => {
      const { boards, racks } = bw.parts.world.signs
      const { u } = boards.find(b => b.u.kind === 20 && b.u.id === id)
      return [bw.state.me.use_id, ...racks.filter(m => m.visible && m.userData.mount.key === u.key).map(m => m.userData.mount.id)]
    }, id)
    assert.deepEqual(info, [id,id])
  }
  await rack(23)
  assert.match(await page.locator('#use').innerText(), /Meridian.*475/)
  await shot('rack')
  await button(5,44)
  assert.equal(await page.evaluate(() => bw.state.arms[0].reserve),180)
  await page.evaluate(() => { bw.state.world.open = 511 })
  for (const id of [21,22,24,25,26]) await rack(id)
  await page.evaluate(() => { bw.hold(false); bw.menu.show('intro') })
  await page.locator('#day').click()
  await page.waitForFunction(() => document.body.dataset.view === 'play')
  assert.deepEqual(await night().then(a => a.slice(1)),[0,23])
  assert.equal(await page.evaluate(() => bw.state.arms[0].id),1)
  await rest(250)
  assert.ok(await page.evaluate(() => !bw.parts.world.signs.boards.some(b => b.u.kind === 20 && b.u.id >= 21)))
  console.log('All six modern choices, keyboard and pad navigation, optics, firing, reload, rack meshes and daily reset passed')
}
