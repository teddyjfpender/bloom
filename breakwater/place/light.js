// The lights of the place. Everything that stands still is lit by light.bin
// (glow.js); on top of that burn the four nearest lamps, one low sun or moon with
// a shadow, and the harbour lamp, a true moving spot with a shadow of its own.
// Every light is made at the start: one added later would rebuild every shader.
import * as T from 'three'
import { FIRES, SPECIAL, WEDGES, createGlow, hall, roofOver } from './glow.js'
import { harbour, lamps, moonWay, sunWay } from './lamps.js'
import { lampHue } from './surface.js'
import { open } from './open.js'
const mix = (a, b, k) => a + (b - a) * k, clamp = x => Math.min(1, Math.max(0, x)), blend = (a, b, k) => a.map((v, i) => mix(v, b[i], k))
// Dusk, then night. sky and key are the light itself; high, low and glow what the eye sees.
const dusk = { sky: [.62, .72, .76], key: [5.2, 2.5, .95], bounce: [4.4, 2.1, .85], high: [.034, .056, .070], low: [.098, .100, .092], glow: [.62, .25, .062], fog: [.066, .074, .073], air: [.42, .20, .065] }
const night = { sky: [.36, .51, .58], key: [1.04, 1.52, 1.82], bounce: [.80, 1.12, 1.32], high: [.014, .028, .043], low: [.037, .059, .071], glow: [.034, .060, .071], fog: [.023, .041, .048], air: [.036, .054, .063] }
export function createLight({ scene, lens, renderer, camera, flash, calm }) {
  const sun = new T.DirectionalLight(0xffffff, 1), way = new T.Vector3(...sunWay).normalize(); scene.add(sun, sun.target); sun.castShadow = true; sun.shadow.autoUpdate = false; sun.shadow.mapSize.set(1536, 1536); sun.shadow.bias = -.0005; sun.shadow.normalBias = .05; const reach = 25; Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 130 })
  const beam = new T.SpotLight(0xffe2b0, 0, 70, harbour.angle, .45, 1.1); beam.position.set(harbour.x, harbour.y, harbour.z); beam.castShadow = true; beam.shadow.autoUpdate = false; beam.shadow.mapSize.set(1024, 1024); beam.shadow.bias = -.002; beam.shadow.normalBias = .03; beam.shadow.camera.near = 1.2; scene.add(beam, beam.target)
  const glow = createGlow(renderer), hues = Array.from({ length: SPECIAL + lamps.length + WEDGES }, () => new T.Color(0)), held = Array.from({ length: FIRES }, () => ({ source: -1, k: 0 })), burn = lamps.map(() => 0), wob = new T.Color(), wayOf = new T.Vector3(), aim = new T.Vector3()
  const ready = open('../light.bin', true).then(d => glow.load(d)).catch(e => console.warn('No baked light', e)); lens.air.dir.value.copy(way); let beat = 0, wasPower = 0, since = 99, bolt = 0, boltTime = 1, twilight = -1
  const light = {
    key: way, ready, glow, sun, beam, burn, hues, sources: lamps, beamOn: 0,
    hear(events) { for (const e of events) if (e.tag === 63) { const got = flash.ask(.9); if (got) { boltTime = 0; bolt = got } } else if (e.tag === 66) since = 0 },
    step({ state, me, foes, dt, clock, real, torch }) {
      hall.handLamp.value += ((torch ? 1 : 0) - hall.handLamp.value) * (1 - Math.exp(-dt * (calm() ? 4 : 9)))
      const w = state.world, dark = w.special === 1 && w.phase !== 0, target = clamp((w.round - .6 + (w.phase === 0 ? 0 : .3)) / 4)
      twilight = twilight < 0 || !w.clock ? target : mix(twilight, target, 1 - Math.exp(-dt * .8))
      const n = twilight, t = clamp((n - .47) / .5), moon = t*t*(3-2*t), kind = {}
      for (const k in dusk) kind[k] = blend(dusk[k], night[k], n)
      way.set(...blend(sunWay, moonWay, moon)).normalize(); hall.skyDir.value.copy(way); lens.air.dir.value.copy(way)
      // One rise and one decay for each granted stroke. A denied
      // request leaves the sky untouched, including in comfort mode.
      boltTime = calm() ? 1 : boltTime + real
      const rise = clamp(boltTime / .115)
      const strike = boltTime < .95 ? bolt * .37 * rise * (2-rise) * Math.exp(-Math.max(0,boltTime-.115)*5.4) : 0
      light.strike = strike
      hall.storm.value = w.storm; hall.now.value = clock; hall.tideAt.value = w.water
      hall.skyHigh.value.setRGB(...kind.high).add(wob.setRGB(.30, .38, .46).multiplyScalar(strike)); hall.skyLow.value.setRGB(...kind.low).add(wob.multiplyScalar(.8)); hall.skyGlow.value.setRGB(...kind.glow); lens.air.fog.value.setRGB(...kind.fog).add(wob.setRGB(.05, .065, .08).multiplyScalar(strike)); lens.air.glare.value.setRGB(...kind.air); lens.air.haze.value = .0065 + .0085 * w.storm
      hues[0].setRGB(...kind.sky).add(wob.setRGB(1.5, 1.9, 2.3).multiplyScalar(strike)); hues[1].setRGB(...kind.bounce).multiplyScalar(1 - moon); hues[2].setRGB(...kind.bounce).multiplyScalar(moon).add(wob.setRGB(3, 3.8, 4.6).multiplyScalar(strike))
      sun.color.setRGB(...kind.key).add(wob.setRGB(5, 6.4, 7.6).multiplyScalar(strike)); sun.intensity = 1; const texel = 2 * reach / 1536 * 4, x = Math.round((me.x - Math.sin(me.yaw) * 9) / texel) * texel, z = Math.round((me.z - Math.cos(me.yaw) * 9) / texel) * texel; sun.target.position.set(x, 0, z); sun.position.copy(way).multiplyScalar(60).add(sun.target.position)
      // The lamps: a filament that takes a moment, a dynamo that is not steady, and a Blackout that puts out all but fire.
      since += dt; if (w.power !== wasPower) { wasPower = w.power; since = 0 } const powered = w.power && !dark
      lamps.forEach((l, i) => { const lit = l.on === 'fire' ? 1 : l.on === 'cell' ? dark ? 0 : powered ? 1 : .72 : l.on === 'quest' ? (w.quest >= 7 ? 1 : 0) : powered ? 1 : 0, shaky = calm() ? 1 : l.on === 'fire' ? .84 + .10 * Math.sin(clock * 9.1 + i * 3) * Math.sin(clock * 5.3 + i) + .06 * Math.sin(clock * 23 + i) : powered ? 1 - .5 * Math.max(0, Math.sin(clock * 41 + i * 2)) * (Math.sin(clock * .37 + i * 1.7) > .985 ? 1 : 0) : .9 + .1 * Math.sin(clock * 2.1 + i * 5)
        const start = lit > .5 && l.on !== 'fire' ? clamp(.18 + since * 2) : 1; burn[i] += (lit - burn[i]) * (1 - Math.exp(-(dt || .016) * (lit > burn[i] ? 5 : 9))); const b = burn[i] * shaky * start; hues[SPECIAL + i].setRGB(l.hue[0], l.hue[1], l.hue[2]).multiplyScalar(l.power * 1.6 * b); lampHue.value[Math.min(31, i + 1)].set(l.hue[0], l.hue[1], l.hue[2]).multiplyScalar(b * 2.6) })
      // Which four are near enough to be true lights.
      const worth = lamps.map((l, i) => ({ i, v: (hues[SPECIAL + i].r + hues[SPECIAL + i].g) * Math.max(0, 1.4 - Math.hypot(l.x - me.x + 2 * Math.sin(me.yaw), l.z - me.z + 2 * Math.cos(me.yaw)) / (l.r + 5)) / (1 + .02 * ((l.x - me.x) ** 2 + (l.z - me.z) ** 2)) * (Math.abs(l.y - me.y - 1.6) > 6 ? .2 : 1) })).sort((a, b) => b.v - a.v)
      const want = worth.slice(0, FIRES).filter(v => v.v > .002).map(v => v.i + SPECIAL), rate = 1 - Math.exp(-(dt || .016) * 6)
      for (const h of held) { const keep = h.source >= 0 && want.includes(h.source); h.k = keep ? h.k + (1 - h.k) * rate : h.k - (dt || .016) * 5; if (h.k <= 0) { h.k = 0; h.source = want.find(s => !held.some(o => o.source === s)) ?? -1 } }
      held.forEach((h, i) => { const f = hall.fireAt.value[i], c = hall.fireHue.value[i]; if (h.source < 0) { c.setRGB(0, 0, 0); f.set(0, -99, 0, 1); return } const l = lamps[h.source - SPECIAL]; f.set(l.x, l.y, l.z, l.r); c.copy(hues[h.source]).multiplyScalar(h.k) })
      // The harbour lamp goes round once in twelve seconds and drags its own pool of light over the walls.
      const on = powered ? 1 : 0; light.beamOn += (on - light.beamOn) * (1 - Math.exp(-(dt || .016) * 2)); const sx = Math.sin(w.sweep), cz = Math.cos(w.sweep); light.glass = (light.glass ?? 0) + ((w.trap[0] === 1 ? 1 : 0) - (light.glass ?? 0)) * (1 - Math.exp(-(dt || .016) * 5)); const g = light.glass
      // A sweep across a wall at arm’s length can light the entire view.
      // Ease the edge and limit peak irradiance in Comfort, including the
      // Burning Glass. Keep its aim and the timing of the sweep intact.
      const quiet = calm()
      beam.angle = mix(quiet ? .33 : harbour.angle, .085, g)
      beam.penumbra = quiet ? .92 : .66
      beam.intensity = (quiet ? mix(105, 170, g) : mix(620, 4600, g)) * light.beamOn
      beam.target.position.set(harbour.x + sx * harbour.out, 0, harbour.z + cz * harbour.out); if (g > .01 && w.spare[7]) { aim.set((w.spare[7] - 20000) / 100, 0, (w.spare[8] - 20000) / 100); beam.target.position.lerp(aim, g) }; // The two shadows take turns, a frame each.
      if (beat % 2 || beat < 4) sun.shadow.needsUpdate = true; if (beat % 2 === 0 && light.beamOn > .02 || beat < 4) beam.shadow.needsUpdate = true
      const turn = ((w.sweep / (2 * Math.PI)) % 1 + 1) % 1 * WEDGES; for (let i = 0; i < WEDGES; i++) { let d = Math.abs(turn - i); d = Math.min(d, WEDGES - d); hues[SPECIAL + lamps.length + i].setRGB(1, .83, .56).multiplyScalar((quiet ? 8 : 26) * light.beamOn * Math.max(0, 1 - d)) }
      if (beat++ % 2 === 0) glow.render(hues, held); glow.tread([{ x: me.x, y: me.y, z: me.z, r: .26, h: 1.7 }, ...foes.map(o => ({ x: o.x, y: o.y, z: o.z, r: .3 * (o.size || 1), h: 1.65 * (o.size || 1) }))], me.x, me.z)
      const e = lens.air, off = wayOf.copy(beam.target.position).sub(beam.position).normalize(); e.beamAt.value.set(harbour.x, harbour.y, harbour.z, (quiet ? mix(10, 22, g) : mix(30, 150, g)) * light.beamOn); e.beamWay.value.set(off.x, off.y, off.z, Math.cos(beam.angle)); e.thick.value = 1 + .8 * w.storm
      const under = roofOver(camera.position.x, camera.position.z) > camera.position.y ? 1 : 0; e.shelter.value += (under - e.shelter.value) * (1 - Math.exp(-(dt || .016) * 4))
      // The eye opens in the dark: slowly going in, quicker coming out.
      const see = mix(mix(1, 1.58, n), 2.05, e.shelter.value); renderer.toneMappingExposure += (see - renderer.toneMappingExposure) * (1 - Math.exp(-(dt || .016) * (see > renderer.toneMappingExposure ? 1.6 : 3)))
    }
  }
  return light
}
