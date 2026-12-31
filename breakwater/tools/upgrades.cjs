// Run through drive.cjs in a fresh browser. Put the player within reach
// and give enough salvage for the route. Buy, equip, swap and restart only
// through the normal bindings and menu. The rules advance at 60 Hz.
const assert = require('node:assert/strict')
module.exports = async function upgrades({ page, shot }) {
  await page.locator('#start').click()
  await page.evaluate(async () => {
    await Promise.all([bw.parts.world.rest, bw.parts.hands.rest])
    bw.hold(true)
    bw.keep.taught = 9
    bw.state.me.salvage = 2000
    bw.state.world.phase_t = 99
  })
  const draw = n => page.evaluate(n => {
    // Pace offscreen frames instead of queuing the whole encounter at once.
    const gl = bw.renderer.getContext(), pixel = new Uint8Array(4)
    for (let i = 0; i < n; i++) {
      bw.draw(1 / 60)
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
    }
  }, n)
  const key = async (code, ticks) => {
    await page.keyboard.down(code)
    await draw(ticks)
    await page.keyboard.up(code)
    await draw(3)
  }
  const pad = async (button, ticks) => {
    await page.evaluate(i => press(i, true), button)
    await draw(ticks)
    await page.evaluate(i => press(i, false), button)
    await draw(3)
  }
  const visit = async name => {
    await page.evaluate(async name => {
      const { uses } = await import('/breakwater/data/uses.js')
      const u = uses.find(u => u.key === name)
      Object.assign(bw.state.me, { x: u.x + 2.12 * u.nx, z: u.z + 2.12 * u.nz, y: u.base, vx: 0, vy: 0, vz: 0 })
      bw.controls.look.yaw = Math.atan2(u.nx, u.nz)
      bw.controls.look.pitch = -.075
    }, name)
    await draw(12)
    assert.ok(await page.locator('#use').isVisible(), name)
  }
  const check = async (id, mods, cash, mag) => {
    const info = await page.evaluate(() => {
      const { me, arms } = bw.state, arm = arms[me.slot]
      return [arm.id, arm.mods, me.salvage, arm.mag, document.querySelector('#gun small i')?.textContent ?? '']
    })
    assert.deepEqual(info, [id, mods, cash, mag, ['', '+ MAG', '+ FAST', '+ MAG / FAST'][mods]])
  }
  const prompt = () => page.locator('#use').innerText()
  const plates = () => page.evaluate(() => bw.parts.world.signs.boards.filter(b => b.u.kind === 28).map(b => b.line))
  await visit('mod extended')
  assert.match(await prompt(), /Keeper's Revolver.*Incompatible/)
  assert.deepEqual(await plates(), ['SWITCH GUNS', '750'])
  await key('KeyF', 18)
  await check(1, 0, 2000, 6)
  await visit('gun picket')
  assert.match(await prompt(), /Picket.*750/)
  await shot('picket')
  await key('KeyF', 37)
  await check(20, 0, 1250, 30)
  // Without moving, look across the seam between the two work surfaces.
  assert.deepEqual(await page.evaluate(() => {
    const { me } = bw.state
    Object.assign(me, { x: 8, z: 9.5 })
    return bw.parts.world.signs.boards.filter(b => b.u.kind === 28).map(({ u }) => {
      bw.controls.look.yaw = Math.atan2(me.x - u.x, me.z - u.z)
      bw.draw(1 / 60)
      return me.use_id
    })
  }), [1, 2])
  await visit('mod extended')
  assert.deepEqual(await plates(), ['500', '750'])
  assert.match(await prompt(), /30 → 45 rounds/)
  assert.equal(await page.locator('#use kbd').innerText(), 'F')
  await shot('extended')
  await key('KeyF', 19)
  await check(20, 1, 750, 45)
  assert.match(await prompt(), /Fitted to Picket/)
  await pad(12, 1) // D-pad up changes view and label style.
  await visit('mod rapid')
  assert.match(await prompt(), /25%.*chain bursts/)
  assert.equal(await page.locator('#use kbd').innerText(), 'R1')
  await shot('rapid')
  await pad(5, 21)
  await check(20, 3, 0, 45)
  assert.match(await prompt(), /Fitted to Picket/)
  assert.deepEqual(await plates(), ['FITTED', 'FITTED'])
  await shot('fitted')
  await page.keyboard.press('Tab')
  assert.match(await page.locator('#log .map').innerText(), /Extended mags ✓.*Rapid fire ✓/s)
  await shot('map')
  await page.locator('#log button').nth(2).click()
  assert.match(await page.locator('#log .body').innerText(), /45 \/ 45 loaded.*✓ Extended mags.*✓ Rapid fire/s)
  await shot('loadout')
  await page.keyboard.press('Tab')
  await key('Digit1', 24)
  await check(1, 0, 0, 6)
  assert.match(await prompt(), /750 short/)
  await key('Digit2', 24)
  await check(20, 3, 0, 45)
  // A live trigger hold must cycle the purchased action. Verify both the
  // visible fallen body before the reset and the cleared yard afterwards.
  await page.evaluate(() => {
    const { me, foes } = bw.state
    Object.assign(me, { x: 3, y: 0, z: 15 })
    Object.assign(foes[0], { on: 1, state: 1, x: 3, z: 7, size: 1, hp: 100, hp_max: 100, seed: 5 })
    bw.controls.look.yaw = 0
    bw.controls.look.pitch = -.05
    bw.menu.setView(0)
    press(6, true)
  })
  await draw(18)
  await pad(7, 60)
  await page.evaluate(() => press(6, false))
  const enemyVisible = () => page.evaluate(() => bw.parts.horde.mesh.children.some(o => o.visible))
  assert.deepEqual(await page.evaluate(() => {
    const { me, arms } = bw.state
    return [arms[me.slot].mag, me.kills]
  }), [33, 1])
  assert.ok(await enemyVisible())
  await shot('fallen')
  await page.evaluate(() => { bw.state.me.salvage = 10000 })
  // Cycle the other four entries on each bench through the actual bindings.
  for (const [station, bits, next, buy] of [
    ['mod extended', [4,16,64,256], () => key('KeyG',1), () => key('KeyF',18)],
    ['mod rapid', [8,32,128,512], () => pad(15,1), () => pad(5,18)]
  ]) {
    await visit(station)
    for (const bit of bits) {
      await next()
      assert.equal(await page.evaluate(() => bw.state.me.use_id), bit)
      assert.ok(await page.locator('#use .cycle samp').innerText())
      if (bit === 8 || bit === 4) await shot('choose-' + bit)
      await buy()
      assert.match(await prompt(), /Fitted to Picket/)
    }
  }
  assert.equal(await page.evaluate(() => bw.state.arms[bw.state.me.slot].mods), 1023)
  await shot('all-fitted')
  await page.keyboard.press('Escape')
  await page.evaluate(() => bw.hold(false))
  await page.locator('#again').click()
  await page.locator('#again').click()
  await page.waitForFunction(() => document.body.dataset.view === 'play' && !document.querySelector('#gun small i'))
  await check(1, 0, 500, 6)
  assert.deepEqual(await page.evaluate(() => bw.state.arms.map(a => a.mods)), [0, 0])
  assert.equal(await enemyVisible(), false)
  assert.equal(await page.locator('#gain .upgrade').count(), 0)
  console.log('Picket, all ten upgrades, keyboard and controller, log, weapon swaps and fresh night passed')
}
