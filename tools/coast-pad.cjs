// Optional real-time playtest. Use an isolated browser, steer with two
// simulated sticks and the ordinary controller buttons, and measure actual
// rendered frames. No adjustments to the clock, world or player state.
// VIGIL_URL=http://127.0.0.1:47945/vigil node tools/coast-pad.cjs [runs] [offset]
// Set RAID=1 for an established fleet defending a front against one of
// three raiding companies. MINSTER=1 plays through the seven chambers.
// MOON=1 adds Blood Moon. COUNTER=1 reacts to its countdown.
// PAIR=1 carries the accepted campaign from each minster to its next
// field mission. CUES=1 captures the duel and dawn choices.
// REDEPLOY=8 plays eight missions in each tab, sampling the idle renderer
// and the collected heap at each debrief. Use independently of PAIR.
// WIDTH and HEIGHT are physical viewport pixels.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright')
const { mkdirSync } = require('node:fs')
const { join } = require('node:path')
const url = process.env.VIGIL_URL || 'http://127.0.0.1:47945/vigil'
const paired = process.env.PAIR === '1'
const repeat = Number(process.env.REDEPLOY || 1)
if (!Number.isInteger(repeat) || repeat < 1 || (paired && repeat > 1)) throw Error('Use a positive REDEPLOY count with standalone missions')
const out = process.env.OUT, width = Number(process.env.WIDTH || 1280), height = Number(process.env.HEIGHT || 720)
const total = Number(process.argv[2] || 1), offset = Number(process.argv[3] || 0)
if (out) mkdirSync(out, { recursive: true })

async function drive({ id, starter, sweep, limit, risk, counter, paired, refuge }) {
  const { createWays, clear } = await import('/design/arena.js')
  const { fronts } = await import('/design/fronts.js')
  const p = stage.play, s = p.state, f = s.field, pad = window.pad
  const map = f ? fronts[id] : s.arena
  const path = createWays(f ? map : (await import('/afterglow/maps.js')).maps.necropolis)
  const radius = f ? 2.12 : 1.92
  const deployment = f?.deployment ?? s.journey.deployment
  if (f) path(map, 0, 68, 0, 50, radius)
  const dist = a => Math.hypot(s.x - a.x, s.z - a.z)
  const aim = a => Math.atan2(s.x - a.x, s.z - a.z)
  const wrap = r => Math.atan2(Math.sin(r), Math.cos(r))
  const log = window.log = { frames: [], position: [], events: {}, chosen: [], errors: [], route: [], over: null }
  const oldStep = p.step
  p.step = function (...args) {
    const n = s.events.length
    oldStep(...args)
    for (const e of s.events.slice(n)) {
      log.events[e.type] = (log.events[e.type] || 0) + 1
      if (e.type === 'vesper') log.route.push([+s.clock.toFixed(1), e.roomId, s.journey.path.at(-1).task, s.wounds])
      if (['contact','silence','lift','withdrew'].includes(e.type)) log.route.push([+s.clock.toFixed(1), e.id || e.type, s.wounds])
    }
  }
  const start = performance.now()
  let last, offer, picked, way, steerAt = 0, parryAt = 0, slamAt = 0, dashing = 0, note = 0
  let minWidth = Infinity, launcher, lo = 1, maxAlive = 0, turn = 0
  let lastPhase = '', choiceAt = 0, collectAt = 0, dropId
  const button = n => pad.buttons[n] = 1
  function frame(now) {
    const seconds = (now - start) / 1000
    pad.axes.fill(0)
    pad.buttons.fill(0)
    if (!Number.isFinite(s.x + s.z + s.health + s.clock + s.furnace)) log.errors.push('Invalid pose')
    if (offer && offer !== s.offer) {
      log.chosen.push(offer[picked].id)
      offer = null
      way = null
    }
    if (s.over || seconds > limit || log.errors.length) {
      p.step = oldStep
      log.over = s.over || 'timeout'
      Object.assign(log, { time: Math.round(s.clock), elapsed: Math.round(seconds), kills: s.felled, wounds: s.wounds,
        lowest: Math.round(100 * lo), hp: Math.ceil(s.health), sites: s.journey.cleared, shaders: window.links - launcher,
        minWidth, maxAlive, goal: s.goal?.title, aimDelta: Math.round(turn),
        threat: deployment.threat, raid: deployment.raid?.site, support: deployment.support,
        captain: f?.exit.captain?.name, bounty: f?.exit.bounty ?? !!s.journey.bounty, rank: s.rank,
        dawn: deployment.dawn?.id ?? null, turn: deployment.turn })
      return
    }
    if (s.offer) {
      if (offer !== s.offer) {
        offer = s.offer
        if (s.journey.prompt === 'route') log.route.push([+s.clock.toFixed(1), s.journey.path.at(-1).roomId, s.journey.path.at(-1).task, s.wounds])
        choiceAt = now + 710
        const favoured = offer.findIndex(b => b.needs || b.fusion || b.unlock)
        if (paired && offer.some(o => o.captain)) picked = Number(risk)
        else if (paired && s.journey.prompt === 'fate') picked = Number(refuge)
        else if (s.journey.prompt === 'route') picked = favoured >= 0 ? favoured : Number(risk || s.health > .7*s.full)
        else picked = favoured >= 0 ? favoured : Math.max(0, offer.findIndex(b => b.family === starter))
      }
      if (now >= choiceAt) {
        const card = document.querySelector('#offer [aria-keyshortcuts="' + (picked + 1) + '"]')
        if (card) button(card.classList.contains('on') ? 0 : 15)
        choiceAt = now + 105
      }
      last = null
    } else if ((s.reward || s.goal) && stage.view.playing) {
      if (last) log.frames.push([Math.round((now - last) * 10) / 10, lastPhase])
      last = now
      lastPhase = !f ? s.stage === 7 ? 'exit' : s.tale.phase === 'fight' ? 'fight' : 'travel'
        : f.exit.hot ? 'exit' : f.active ? 'fight' : 'travel'
      launcher ??= window.links
      lo = Math.min(lo, s.health / s.full)
      minWidth = Math.min(minWidth, document.getElementById('world').width)
      const foes = s.foes.filter(a => !a.out && !a.bound && !a.gripped)
      maxAlive = Math.max(maxAlive, foes.length)
      const ranked = a => dist(a) - (a.mark ? 2.1 : 0) - (a.reel && (a.vow || a.kind === 'prior') ? 12 : 0)
      const foe = foes.sort((a,b) => ranked(a) - ranked(b))[0]
      const seal = !f && s.journey.seals.filter(o => o.progress < 1).sort((a,b) => dist(a) - dist(b))[0]
      const finish = foe?.reel && (foe.vow || foe.kind === 'prior')
      const reward = s.reward, lamp = s.goal?.type === 'lamp'
      const g = reward ?? (f || lamp ? s.goal : finish ? foe : seal || foe || s)
      if (dropId !== reward?.id) {
        dropId = reward?.id
        way = null
      }
      const d = foe ? dist(foe) : Infinity, near = dist(g)
      const t = s.clock
      if (t >= note) {
        note = t + 1
        log.position.push([+t.toFixed(2), +s.x.toFixed(2), +s.z.toFixed(2), reward?.kind ?? s.goal?.title, s.clip, s.health, s.felled, foes.length])
      }
      // Pin open sites by cycling the D-pad once evacuation becomes available.
      if (!reward && sweep && f && !f.active && s.journey.cleared >= 3 && s.journey.cleared < 5 &&
          !f.sites.includes(f.waypoint) && now >= slamAt) {
        button(15)
        slamAt = now + 65
      }
      if (t >= steerAt || !way) {
        way = path(map, s.x, s.z, g.x, g.z, radius)
        steerAt = t + (f ? .18 : .09)
      }
      const heading = Math.PI - stage.view.azimuth * Math.PI / 180
      const lane = Math.atan2(s.x - way[0], s.z - way[1])
      const delta = wrap((d < 13 ? aim(foe) : lane) - heading)
      if (Math.abs(delta) > .025) pad.axes[2] = -Math.sign(delta) * Math.min(1, .18 + Math.sqrt(Math.abs(delta)) * 1.24)
      const walk = wrap(lane - heading)
      if (near > (reward ? 1.2 : g === seal ? 1 : g.type === 'hold' ? Math.min(2.1, g.r * .72) : 1.95)) {
        pad.axes[0] = -Math.sin(walk)
        pad.axes[1] = -Math.cos(walk)
        if (!stage.input.sprint && !f?.active && near > 11) button(10)
      }
      if (reward) {
        // Let the item settle. Tap down once it is in reach, then release
        // before the first card frame. Do not dash past it or cycle the map.
        if (reward.near && now >= collectAt) {
          button(13)
          collectAt = now + 250
        }
        turn += Math.abs(delta)
        requestAnimationFrame(frame)
        return
      }
      const close = foes.filter(a => dist(a) < 5).length
      if (t > parryAt && s.cues.some(c => dist(s.foes[c.i]) < 4.5)) {
        button(4)
        parryAt = t + .89
      }
      if (d < 3.65 && s.bindWait <= 0 && Math.floor(now/83) % 2) button(1)
      if (d < 11 && Math.abs(delta) < .49 && s.sunWait <= 0 && Math.floor(now/90) % 2) button(3)
      if (s.furnace >= 1 && close >= 3 && Math.floor(now/79) % 2) button(5)
      if ((close >= 4 || foe?.mark && d < 10) && f?.signals && Math.abs(delta) < .45 && !f.strikes.length && Math.floor(now/190) % 2) button(12)
      if (lamp) {
        if (near < g.r && now % 365 < 100) button(2)
      } else if (g === seal) {
        if (near > 2 && near < 4.5 && s.dashes && t >= dashing) {
          button(0)
          dashing = t + .6
        }
      } else if (s.prey || d < 3.6) {
        const hold = foe?.kind === 'warder' && !foe.bare || foe?.kind === 'bearer'
        if (s.prey || (hold ? now % 635 < 438 : now % 221 < 110)) button(2)
      } else if (d < 14 && !s.locked && Math.abs(delta) < .51 && clear(map,s.x,s.z,foe.x,foe.z)) {
        if (s.arms?.charge < .95 || !s.arms?.charge) button(7)
      }
      if (!lamp && g !== seal && d > 3.45 && d < 5.9 && s.dashes && Math.abs(delta) < .44 && Math.abs(walk) < .6 && t >= dashing) {
        button(0)
        button(2)
        dashing = t + .98
      }
      if (counter && s.moonWarning > 0 && !s.prey) {
        if (s.dashes) {
          // Release the button between a travelling dash and a counter.
          pad.buttons[0] = 0
          if (s.moonWarning < .135 && dashing - t < .68) {
            button(0)
            dashing = t + .98
          }
        } else if (!pad.axes[0] && !pad.axes[1]) pad.axes[0] = 1
      }
      const mortar = f?.blockade?.shot
      if (counter && mortar && dist(mortar) <= mortar.r && !(s.moonWarning > 0 && s.moonWarning < mortar.due - t)) {
        pad.buttons[0] = pad.buttons[2] = pad.buttons[5] = 0
        pad.buttons[4] = Number(mortar.due - t <= .166)
      }
      turn += Math.abs(delta)
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}

function aggregate(list) {
  const frames = list.map(a => a[0]).sort((a,b) => a-b)
  const n = frames.length
  return { n, fps: Math.round(10000 * n / frames.reduce((a,b) => a+b, 0))/10,
    p95: frames[Math.floor(.95 * n)], p99: frames[Math.floor(.99 * n)], above50: frames.filter(t => t > 50).length }
}

async function resources(page, session, expectedTurn) {
  // A retained ElementHandle here would keep the previous card and its
  // listener alive while sampling the next deployment.
  await page.locator('#sortie').waitFor()
  const graphics = await page.evaluate(turn => {
    if (vigilCampaign.read().turn !== turn + 1 || reports.length !== 1 ||
        reports[0].turn !== turn || reports[0].feats.streak > reports[0].kills) {
      throw Error('Invalid campaign turn or highlights')
    }
    return stage.allocations()
  }, expectedTurn)
  await session.send('HeapProfiler.collectGarbage')
  const { usedSize, backingStorageSize } = await session.send('Runtime.getHeapUsage')
  const { documents, nodes, jsEventListeners } = await session.send('Memory.getDOMCounters')
  return { ...graphics, heap: usedSize, buffers: backingStorageSize, documents, nodes, jsEventListeners }
}

async function play(browser, index, inherited = null) {
  const id = ['shoals','pines','caldera'][index % 3]
  const suit = ['warden','sexton','vesper','stoker'][Math.floor(index / 3) % 4]
  const sweep = process.env.SWEEP ? process.env.SWEEP === '1' : index % 2 === 1
  const minster = paired ? !inherited : process.env.MINSTER === '1'
  const moon = process.env.MOON === '1' || process.env.MOON === 'alternate' && Math.floor(index / 6) % 2 === 1
  const counter = process.env.COUNTER === '1'
  const limit = Number(process.env.LIMIT || (minster ? 270 : 180))
  const errors = []
  const page = await browser.newPage({ viewport: { width, height } })
  try {
    page.setDefaultTimeout(75000)
    page.on('pageerror', e => errors.push(String(e)))
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
    const raid = process.env.RAID === '1'
    const session = repeat > 1 ? await page.context().newCDPSession(page) : null
    if (session) await page.route('**/design/stage.js', async route => {
      const response = await route.fetch()
      const body = (await response.text()).replace('return { settled: () => settling,',
        'return { allocations: () => ({ ...renderer.info.memory, programs: renderer.info.programs.length }), settled: () => settling,')
      await route.fulfill({ response, body })
    })
    await page.addInitScript(({ seed, turn, id, inherited }) => {
      window.pad = { id: 'DualSense', connected: true, index: 0, mapping: 'standard', axes: [0,0,0,0], buttons: Array(17).fill(0) }
      navigator.getGamepads = () => [window.pad]
      const gl = WebGL2RenderingContext.prototype, link = gl.linkProgram
      window.links = 0
      gl.linkProgram = function (...args) { window.links++; return link.apply(this, args) }
      window.redeploy = 0
      window.reports = []
      addEventListener('vigil:report', e => window.reports.push(e.detail))
      let snapshot = null
      window.vigilCampaign = {
        read: () => snapshot,
        seedFor: () => seed + window.redeploy * 9811,
        commit: ({ next }) => { snapshot = next; return true }
      }
      window.startWar = w => {
        if (turn) {
          Object.assign(w, { turn, chapter: 3, cycle: 3, victories: 15,
            control: { shoals: 22, pines: 39, caldera: 36, [id]: 66 },
            ships: { shoals: 2, pines: 1, caldera: 2 } })
        }
        snapshot = inherited ?? w
      }
    }, { seed: 17 + 8971 * index + Number(!!inherited), turn: raid ? 17 + Math.floor(index / 12) % 3 : 0, id, inherited })
    await page.route('**/design/game.js', async route => {
      const response = await route.fetch()
      const source = "import { initialWar } from './war.js'; window.startWar(initialWar());\n" +
        (await response.text()).replace("stage.set({ subject: 'play'", "window.stage = stage; stage.set({ subject: 'play'")
      await route.fulfill({ response, body: source })
    })
    const sponsor = ['shoals','pines','caldera'][(index + Math.floor(index / 3)) % 3]
    await page.goto(url + (minster ? '?minster=' : '?front=') + id + (raid ? '&ship=' + sponsor : '') + (moon ? '&moon=1' : ''))
    const wait = () => page.waitForFunction(() => window.stage && !document.getElementById('start').disabled)
    await wait()
    const choice = page.locator('#classes [data-name="' + suit + '"]')
    if (await choice.getAttribute('aria-pressed') !== 'true') {
      await choice.click()
      await wait()
    }
    await page.evaluate(() => stage.rest())
    let previous
    for (let round = 0; round < repeat; round++) {
      const starter = ['blade','dash','gun'][(Math.floor(index / 12) + round) % 3]
      if (round) {
        await page.evaluate(round => { window.redeploy = round; reports.length = 0 }, round)
        await page.click('#restart')
      } else await page.evaluate(() => pad.buttons[9] = 1)
      await page.waitForSelector('#offer.starter')
      await page.evaluate(() => pad.buttons[9] = 0)
      if (session) await page.evaluate(() => {
        const s = stage.play.state
        if (s.over || s.felled || s.victim || s.streak || s.executions || s.rushTarget ||
            Object.values(s.feats).some(Boolean)) throw Error('Previous mission survived deployment')
      })
      await page.evaluate(drive, { id, starter, sweep, limit, counter, risk: index % 2 === 0, paired, refuge: Math.floor(index / 3) % 2 === 1 })
      const name = index + '-' + id + '-' + suit + (paired && minster ? '-minster' : '') + (session ? '-' + round : '')
      const done = page.waitForFunction(() => !!window.log?.over, null, { timeout: 1000 * (limit + 25) })
      if (out) {
        const path = join(out, name)
        if (minster && paired && process.env.CUES) {
          for (const prompt of ['bounty', 'dawn']) {
            const found = await Promise.race([
              done.then(() => false),
              page.waitForFunction(kind => {
                const state = stage.play.state
                return kind === 'bounty' ? state.offer?.some(o => o.captain) : state.journey.prompt === 'fate'
              }, prompt, { timeout: 115000 }).then(() => true, () => false)
            ])
            if (!found) break
            await page.waitForTimeout(360)
            await page.screenshot({ path: path + '-' + prompt + '.jpg', quality: 91 })
          }
        } else if (counter && moon && process.env.CUES) {
          for (const cue of ['moon', 'reversed']) {
            const found = await Promise.race([
              done.then(() => false),
              page.waitForSelector('#lesson.' + cue, { timeout: 20000 }).then(() => true, () => false)
            ])
            if (found) await page.screenshot({ path: path + '-' + cue + '.jpg', quality: 90 })
          }
        }
        for (let i = 0; i < 8; i++) {
          const stop = await Promise.race([done.then(() => true), page.waitForTimeout([3000,3300,6000,9000,11000,13000,17000,22000][i])])
          if (stop) break
          await page.screenshot({ path: path + '-' + i + '.jpg', quality: 86 })
        }
      }
      await done
      const log = await page.evaluate(() => ({ ...window.log, reports: window.reports }))
      if (session && log.over === 'timeout') throw Error('Redeploy pilot timed out')
      if (session) {
        log.round = round
        log.memory = await resources(page, session, log.turn)
        if (round && log.turn !== previous + 1) throw Error('Deployment skipped a turn')
        previous = log.turn
      }
      const { frames, position, ...stats } = log
      if (out) require('node:fs').writeFileSync(join(out, name + '.json'), JSON.stringify(log))
      const groups = Object.fromEntries(['fight','travel','exit'].map(k => [k,aggregate(frames.filter(a => a[1] === k))]))
      console.log(JSON.stringify({ index, id, suit, starter, minster, moon, counter, sweep, width, height, ...stats, frames: aggregate(frames), ...groups, errors: [...log.errors, ...errors], trail: position.slice(-3) }))
      if (!round && raid && ((!inherited && !log.raid) || !log.support)) process.exitCode = 1
      if (inherited && (log.dawn !== inherited.dawn || log.turn !== inherited.turn)) throw Error('Mismatched campaign transfer')
      if (errors.length || log.errors.length || log.reports.length !== 1 || log.shaders || log.over === 'timeout') process.exitCode = 1
      if (paired && minster && log.reports.length) return await page.evaluate(() => vigilCampaign.read())
      if (session && round + 1 < repeat && process.env.BREATHER_MS) await page.waitForTimeout(+process.env.BREATHER_MS)
    }
  } catch (error) {
    const diagnostic = await page.evaluate(() => ({
      stage: !!window.stage, start: document.getElementById('start')?.innerText, screen: document.body.innerText.slice(0, 330)
    })).catch(() => null)
    console.error(JSON.stringify({ index, errors, diagnostic }))
    if (out) await page.screenshot({ path: join(out, 'failure-' + index + '.jpg') }).catch(() => {})
    throw error
  } finally { await page.close() }
}

async function main() {
  // Catch module load failures before launching a multi-hour local pilot.
  if (!process.env.VIGIL_URL) await Promise.all([import('../design/hud.js'), import('../design/field-hud.js')])
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-angle=' + (process.env.ANGLE ?? 'metal')] })
  try {
    for (let i = 0; i < total; i++) {
      const next = await play(browser, offset + i)
      if (next) await play(browser, offset + i, next)
      if (process.env.BREATHER_MS) await new Promise(resolve => setTimeout(resolve, +process.env.BREATHER_MS))
    }
  } finally { await browser.close() }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
