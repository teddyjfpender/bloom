import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { stampOf, unpack } from '../../design/casts.js'
import { assemble, keeper as player, kits } from '../arms/weapons.js'
import { openForge } from '../view/cast.js'
import { load, rooms } from '../abi.js'
import { acceptsMod, EXTENDED, RAPID, guns } from '../data/guns.js'
// The arms by themselves: a keeper who can be put in any pose, one frame at a time.
const code = new WebAssembly.Module(readFileSync(new URL('../wasm/hands.wasm', import.meta.url)))
async function keeper(id, third = 0) {
  const e = await load(code), [p] = rooms(e, ['HandsPack']); Object.assign(p.me, { hp: 100, hp_max: 100, eye: 1.62, slot: 0 }); Object.assign(p.arms[0], { id, mag: guns[id].mag, reserve: 50, charge: 1 }); p.third = third; p.water = -3; p.eye.set([0, 0, 9, 9, 9, 0])
  const at = b => [3, 7, 11].map(k => p.bones[b * 12 + k]), step = (n = 1) => { for (let i = 0; i < n; i++) { p.dt = 1 / 60; p.eye[2] += p.dt; p.eye[3] += p.dt; p.eye[4] += p.dt; p.eye[5] += p.dt; e.hands(p.ptr) } }
  return { p, at, step, instant: () => e.hands(p.ptr), far: (a, b) => Math.hypot(...a.map((v, i) => v - b[i])) }
}
const all = guns.map((g, i) => i).filter(i => i && guns[i])
test('every weapon, in both views: the bones are whole, and the muzzle is out in front of the hand', async () => {
  for (const id of all) for (const third of [0, 1]) { const k = await keeper(id, third); k.step(90); assert.ok(k.p.bones.every(Number.isFinite), `${guns[id].name}: not a number`)
    for (const b of [2, 20]) { const m = k.p.bones.subarray(b * 12, b * 12 + 12), len = Math.hypot(m[0], m[4], m[8]); assert.ok(len === 0 || Math.abs(len - 1) < .02, `${guns[id].name}: hand ${b} is stretched to ${len}`) }
    assert.ok([0, 1, 2].every(i => Number.isFinite(k.p.muzzle[i]))); if (!third) assert.ok(k.p.muzzle[2] < k.at(2)[2] + .02 && k.p.muzzle[2] < -.2, `${guns[id].name}: muzzle at ${k.p.muzzle[2]}`) }
})
test('nothing snaps: aim, shot, reload, blow, swap and run each move the hands smoothly', async () => {
  for (const id of all) { const k = await keeper(id), m = k.p.me; k.step(60); let last = [2, 20].map(k.at), worst = 0, when = ''
    const go = (n, name, each) => { for (let i = 0; i < n; i++) { each?.(i / n, i); k.step(); const now = [2, 20].map(k.at); now.forEach((v, h) => { const d = k.far(v, last[h]); if (d > worst) { worst = d; when = name } }); last = now } }
    go(20, 'aim', t => { m.aim = t }); go(20, 'lower', t => { m.aim = 1 - t }); k.p.eye[2] = 0; go(40, 'shot'); m.act = 2; m.act_len = 2; go(120, 'reload', (t, i) => { m.act_t = i / 60 }); m.act = 0; m.act_t = 0; go(40, 'after'); go(60, 'run', (t, i) => { m.vz = -6.2 * Math.min(1, t * 4); m.stride += .17 }); go(40, 'stop', () => { m.vz = 0 })
    assert.ok(worst < .16, `${guns[id].name}: ${worst.toFixed(3)} m in one frame during ${when}`) }
})

const sights = new Map([[1, .0535], [2, .053], [3, .048], [4, .047], [13, .0415], [14, .053], [15, .047], [16, .081], [17, .053], [18, .056], [19, .052], [20, .083], [21, .055], [22, .072], [23, .096], [24, .081], [25, .082], [26, .073]])
const transform = (p, b, x, y, z) => [0, 4, 8].map(row => {
  const i = 12 * b + row
  return p.bones[i] * x + p.bones[i + 1] * y + p.bones[i + 2] * z + p.bones[i + 3]
})

test('sights follow the current aim tick and hold the centre through turns, slides, jumps and fire', async () => {
  for (const [id, height] of sights) {
    const k = await keeper(id), { p } = k
    p.parts[25] = 1
    p.me.vz = -8.4
    k.step(35)
    const hip = k.at(56)
    p.me.aim = .15
    k.step()
    assert.ok(k.far(hip, k.at(56)) > .001, guns[id].name)
    p.me.aim = 1
    for (let i = 0; i < 60; i++) {
      p.me.stance = i < 15 ? 2 : 0
      p.me.air = i >= 15 && i < 30 ? 1 : 0
      p.me.stride += .13
      p.me.dip = Math.sin(i * .21) * .045
      p.eye[0] = Math.cos(i) * 9
      p.eye[1] = Math.sin(i) * 4
      if (i === 4) p.eye[2] = 0
      k.step()
      for (const z of [-.65, .06]) {
        const [x, y] = transform(p, 56, 0, height, z)
        assert.ok(Math.hypot(x, y) < .00001, `${guns[id].name} sight left centre on frame ${i}`)
      }
    }
    p.me.aim = .8
    k.step()
    assert.ok(Math.abs(k.at(56)[0]) > .001, guns[id].name)
  }
})

test('a shot kicks on the event frame and a dry click trips the trigger without firing', async () => {
  for (const [id] of sights) {
    const k = await keeper(id), { p } = k
    k.step(40)
    const rest = k.at(56), trigger = [...p.bones.slice(68 * 12, 69 * 12)]
    p.parts[24] = 1
    k.step()
    assert.ok(k.far(rest, k.at(56)) < .005)
    assert.notDeepEqual([...p.bones.slice(68 * 12, 69 * 12)], trigger)
    k.step(30)
    p.dt = 0
    p.eye[2] = 0
    k.instant()
    assert.ok(k.at(56)[2] > rest[2] + .009, guns[id].name)
    k.step(100)
    assert.ok(k.far(rest, k.at(56)) < .001, guns[id].name)
  }
})

test('revolver carries each round to the chamber and releases it on the next reload stage', async () => {
  for (const third of [0, 1]) for (const speed of [1, .67]) {
    const k = await keeper(1, third), { p } = k
    p.arms[0].mag = 3
    k.step(45)
    p.me.act = 2
    const stage = (len, feeding = false) => {
      p.me.act_len = len * speed
      for (let i = 0; i < 16; i++) {
        p.me.act_t = p.me.act_len * i / 16
        k.step()
        if (feeding && i < 12) assert.ok(k.far(k.at(66), k.at(20)) < .113)
      }
    }
    stage(.28)
    assert.deepEqual(k.at(66), [0, 0, 0])
    stage(.24, true)
    const round = k.at(66)
    p.arms[0].mag++
    p.me.act_t = 0
    k.step()
    assert.ok(k.far(round, k.at(63)) < .003, 'brass shifted at the handoff')
    p.me.act = 0
    p.eye[2] = 0
    k.instant()
    assert.deepEqual(k.at(66), [0, 0, 0])
    assert.ok(k.far(k.at(57), transform(p, 56, 0, -.010, -.054)) < .00001)
    assert.ok(k.far(transform(p, 57, 0, .010, 0), transform(p, 56, 0, 0, -.054)) < .00001)
  }
})

test('each rig has its current Bloodshot casting, including every mobile action', async () => {
  const forge = readFileSync(new URL('../wasm/forge.wasm', import.meta.url)), pieces = new Map()
  for (const name of ['hands', 'arms']) {
    const pack = unpack(gunzipSync(readFileSync(new URL(`../casts/${name}.bin`, import.meta.url))))
    assert.equal(pack.stamp, stampOf(forge), name)
    for (const [key, mesh] of pack.casts) pieces.set(key, mesh)
  }
  const get = (f, l) => pieces.get(`${f}:${l}:0:0:0`)
  for (const id of all) {
    const { solid, glass, table } = assemble(kits[id], get, true)
    assert.ok(table.length <= 16 && table.length > 0)
    assert.ok(table.every(v => Number.isInteger(v.kind)))
    assert.ok(solid.some(o => o.bone === 56), guns[id].name)
    assert.ok([...solid, ...glass].every(o => o.mesh.index.length && o.bone < 80))
    if (sights.has(id)) assert.ok(solid.some(o => o.bone === 68))
    assert.ok(solid.every(o => o.bone !== 69 && o.bone !== 70), 'upgrades appeared on the wall')
    const held = assemble(kits[id], get, true, true)
    assert.ok(held.table.length <= 16, guns[id].name)
    for (const [mod, bone] of [[EXTENDED, 69], [RAPID, 70]]) {
      assert.equal(held.solid.some(o => o.bone === bone), acceptsMod(id, mod), guns[id].name)
    }
    if (id === 20) {
      const mag = held.solid.find(o => o.bone === 57)
      assert.ok(mag.at[2] > .12, 'Picket magazine belongs behind the trigger')
    }
  }

  // Skin the right hand exactly as the vertex shader does, carry its points
  // into the weapon's space, and ask the forge for signed surface distance.
  const sculpt = openForge(new WebAssembly.Module(forge))
  for (const [id, form, pin] of [[1, 300, .006], [13, 371, .006], [20, 379, -.008]]) {
    const { p, step } = await keeper(id)
    step(40)
    const hand = player(get).arms[0], pts = hand.mesh.position, points = new Float32Array(pts.length), fingers = []
    const base = transform(p, 56, 0, 0, 0), offset = 56 * 12
    for (let i = 0; i < pts.length; i += 3) {
      const x = pts[i], y = pts[i + 1], z = pts[i + 2]
      const [a, b, weight] = hand.rig(x, y, z), first = transform(p, a, x, y, z), second = transform(p, b, x, y, z)
      const t = Math.round(weight * 255) / 255
      fingers.push(t < .5 ? a : b)
      for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) {
        points[i + j] += p.bones[offset + k * 4 + j] * (first[k] + (second[k] - first[k]) * t - base[k])
      }
    }
    const frame = sculpt.feel({ form }, points)
    for (let i = 0; i < points.length; i += 3) { points[i + 1] += .028; points[i + 2] += pin }
    const trigger = sculpt.feel({ form: 304 }, points)
    for (const bone of [2, 5, 8, 11, 14, 17]) {
      let gap = Infinity
      for (let i = 0; i < fingers.length; i++) if (fingers[i] === bone) gap = Math.min(gap, bone === 5 ? trigger[i] : frame[i])
      assert.ok(Math.abs(gap) < .003, `${guns[id].name} bone ${bone}, contact at ${(gap * 1000).toFixed(2)} mm`)
    }
    assert.ok(Math.min(...frame, ...trigger) > -.003, guns[id].name)
  }
})

test('inspection rolls each weapon through two poses without slipping either wrist or touching the trigger', async () => {
  for (const third of [0, 1]) {
    const profiles = new Set()
    for (const id of all) {
      const { p, step, at, far } = await keeper(id, third)
      const held = id === 8 ? [20] : [2, 20] // The other hand holds a separate stake.
      const name = guns[id].name
      step(20)
      const hip = at(56), grip = held.map(b => far(at(b), hip))
      let previous = [at(2), at(20)], first
      p.me.act = 6
      p.me.act_len = 1.75
      for (let i = 0; i <= 105; i++) {
        p.me.act_t = i / 60
        step()
        for (const [j, b] of held.entries()) assert.ok(Math.abs(far(at(b), at(56)) - grip[j]) < .0001, name)
        if ((id === 20 || id === 23) && !third) {
          const forearm = transform(p, 1, 0, 0, .055)
          const side = [0, 1, 2].reduce((s, i) => s + (forearm[i] - at(56)[i]) * p.bones[56 * 12 + i * 4], 0)
          assert.ok(side > .045, 'the forearm crosses the magazine')
        }
        for (const [j, b] of [2, 20].entries()) {
          assert.ok(far(at(b), previous[j]) < .04, name)
          assert.ok(far(at(b - 1), at(b)) < .00001, name)
          const cos = [2, 6, 10].reduce((s, k) => s + p.bones[12 * b + k] * p.bones[12 * (b - 1) + k], 0)
          assert.ok(cos > (third ? 0 : .39), name)
          previous[j] = at(b)
        }
        if (i === 28 || i === 73) {
          assert.ok(far(at(56), hip) > .042, name)
          const barrel = transform(p, 56, 0, 0, -.4)
          if (first) {
            assert.ok(far(first, barrel) > .048, name)
            profiles.add([...first, ...barrel].map(x => x.toFixed(2)).join(','))
          } else first = barrel
          if (sights.has(id)) {
            const finger = transform(p, 5, -.033, .003, -.183)
            const pin = id === 1 || id === 13 || id === 18 || id === 21 ? [-.028, -.006] : id === 2 || id === 14 || id === 16 || id === 24 ? [-.028, .018] : id === 3 || id === 15 || id === 19 ? [-.034, .028] : [-.028, .008]
            assert.ok(far(finger, transform(p, 68, 0, ...pin)) > .035, name)
          }
        }
      }
      assert.ok(far(hip, at(56)) < .005, name)
    }
    assert.equal(profiles.size, all.length)
  }
})

test('interrupting an inspection restores the sight on the aim tick and the muzzle on the firing frame', async () => {
  for (const [id, height] of sights) {
    const k = await keeper(id), { p, step, at, far } = k
    step(20)
    const hip = at(56)
    const inspect = () => {
      Object.assign(p.me, { act: 6, act_t: .55, act_len: 1.75, aim: 0 })
      step()
      p.me.act = 0
    }
    inspect()
    p.me.aim = 1
    step()
    const [x, y] = transform(p, 56, 0, height, -.25)
    assert.ok(Math.hypot(x, y) < .00001)
    inspect()
    step(6)
    assert.ok(far(hip, at(56)) < .0001, guns[id].name)
    inspect()
    p.eye[2] = 0
    k.instant()
    assert.ok(far(hip, at(56)) < .070)
    assert.ok(at(56)[2] > hip[2] + .009, guns[id].name)
  }
})

test('case ports follow the opening chambers, sliding action and separate Wreck Gun receivers', async () => {
  for (const id of [1, 11, 13, 15, 18, 19, 20]) {
    const { p, step, far } = await keeper(id)
    step(20)
    p.me.act = 2
    p.me.act_t = .56
    p.me.act_len = 1.4
    p.arms[0].mag = 0
    step(10)
    const n = ({ 1: 6, 11: 2, 13: 1, 15: 2, 18: 1, 19: 4, 20: 1 })[id]
    assert.equal(p.parts[60], n)
    for (let i = 0; i < n; i++) {
      const at = [...p.parts.slice(42 + i * 3, 45 + i * 3)]
      const a = i * Math.PI / 3
      const expected = {
        1: [58, .0132 * Math.sin(a), .0132 * Math.cos(a), .054],
        11: [56, i ? .072 : -.072, .022, -.140],
        13: [57, .013, .027, -.049],
        15: [57, i ? .015 : -.015, .018, -.020],
        18: [57, 0, .024, .010],
        19: [57, i % 2 ? .012 : -.012, i < 2 ? .027 : .003, -.020],
        20: [56, .023, .017, .148]
      }[id]
      assert.ok(far(at, transform(p, ...expected)) < .0001, guns[id].name)
      if (!i) assert.ok(far(at, p.muzzle.slice(3, 6)) < .00001)
    }
  }
})

test('support wrist and fingers stay on the moving feed through extraction and seating', async () => {
  for (const [id, bone] of [[4,57],[13,58],[17,59],[20,57],[21,58],[22,57],[23,57],[25,59],[26,57]]) for (const third of [0,1]) {
    const k = await keeper(id,third), {p,step,at,far} = k
    p.arms[0].mods = 1023
    p.arms[0].mag = 0
    step(30)
    Object.assign(p.me,{act:2,act_len:1})
    // Track three non-collinear points on the feed against the wrist, the
    // index and thumb. A rotation or a translation would change distances.
    const contacts = () => [[0,0,0],[.1,0,0],[0,.1,.1]].flatMap(xyz => {
      const pt = transform(p,bone,...xyz)
      return [20,23,35].map(j => far(pt,at(j)))
    })
    let rest,travel = 0
    for (let i=17; i<=57; i++) {
      p.me.act_t=i/100
      step()
      const now = contacts()
      rest ??= now
      assert.ok(now.every((x,j)=>Math.abs(x-rest[j])<.0001), `${guns[id].name} slipped at ${i}% in view ${third}`)
      travel=Math.max(travel,far(at(56),at(bone)))
      assert.deepEqual(p.bones.slice(73*12,74*12),p.bones.slice(bone*12,bone*12+12))
    }
    assert.ok(travel>.18,guns[id].name)
  }
})

test('the box and bullpup loaders only need charging on an empty reload', async () => {
  for (const id of [4,20,22,23,26]) for (const mag of [0,1]) {
    const {p,step,at,far}=await keeper(id)
    p.arms[0].mag=mag
    step(30)
    Object.assign(p.me,{act:2,act_len:1,act_t:.83})
    step()
    const seated=transform(p,56,...(id===20||id===23?[0,0,0]:[.016,.026,-.04]))
    assert.equal(far(seated,at(58))>.045,mag===0)
  }
})

test('cancelling mid-reload keeps the support hand in motion and returns it before full aim', async () => {
  for (const id of [4,13,17,20,21,22,23,25,26]) {
    const {p,step,instant,at,far}=await keeper(id)
    p.arms[0].mods=1023
    step(20)
    Object.assign(p.me,{act:2,act_t:.38,act_len:1})
    step()
    const old=[2,20,23,35].map(at)
    p.eye[2]=p.me.act=p.me.act_t=0
    instant()
    assert.ok(far(old[0],at(2))<.12,guns[id].name)
    for(const [j,b] of [20,23,35].entries()) assert.ok(far(old[j+1],at(b))<.0001)
    p.me.aim=1
    step(8)
    const pose=at(20)
    step(25)
    assert.ok(far(pose,at(20))<.01,guns[id].name)
  }
})

test('lowered muzzles clear a wall, then aim and fire keep their original deadlines', async () => {
  for (const id of sights.keys()) for (const third of [0,1]) {
    const {p,step,instant,at,far}=await keeper(id,third)
    p.arms[0].mods=1023
    p.parts[25]=1
    p.parts[101]=1.55
    for(const distance of [1,.85,.75,.6,.45,.325]) {
      p.parts[100]=distance
      step(35)
      assert.ok(distance+p.muzzle[2]>.035, guns[id].name+' at '+distance+' m, camera '+third)
    }
    p.me.aim=1
    step()
    assert.ok(third || Math.abs(at(56)[0])<.00001)
    p.me.aim=0
    step(30)
    p.dt=0
    p.eye[2]=0
    instant()
    const muzzle = [...p.muzzle]
    p.parts[100]=0
    instant()
    assert.ok(far(muzzle,p.muzzle)<.0001,'a shot has no residual wall motion')
  }
})

test('the Riveter feed clears the supporting forearm through inspect, reload and aim', async () => {
  for (const third of [0,1]) {
    const {p,step,at}=await keeper(17,third)
    Object.assign(p.arms[0],{mods:1023,mag:1})
    const m=p.me
    for(let i=0;i<340;i++) {
      m.act=i<106?6:i>=220?2:0
      m.act_len=m.act===6?1.75:2
      m.act_t=m.act===6?i/60:(i-220)/60
      m.vz=i>120&&i<164?-8.4:0
      m.aim=i>164&&i<202?Math.min(1,(i-164)/7,(202-i)/6):0
      step()
      for(let k=0;k<=16;k++) {
        // Measure a tapered arm in the box's local coordinates, including
        // the lid end of the reload when the support hand travels around it.
        const t=.25*k/16, origin=at(69)
        const d=transform(p,19,0,0,t).map((x,j)=>x-origin[j])
        const gap=[-.153,-.044,-.145].map((x,j)=>{
          const q=d.reduce((s,v,r)=>s+v*p.bones[69*12+r*4+j],0)
          return Math.max(0,Math.abs(q-x)-[.035,.061,.038][j])
        })
        assert.ok(Math.hypot(...gap)>.032+.09*t,'forearm at frame '+i+' camera '+third)
      }
    }
  }
})

test('each boot stays planted in world space during loaded stance, heel to ball', async () => {
  for(const hz of [30,60,120]) for(const speed of [3.55,5.15,8.4]) {
    const {p,instant}=await keeper(20,1)
    const m=p.me, stride=1.6+.36*Math.max(0,(speed-5.15)/3.25)
    m.vz=-speed
    p.dt=1/hz
    for(const i of [0,1]) {
      let previous, count=0
      for(let j=0;j<2*hz;j++) {
        m.stride=j*speed/hz/stride
        m.z=-j*speed/hz
        instant()
        const k=(m.stride*.5+.5*i)%1
        const q=k*stride*2/(.56+.19*p.parts[110])
        if(q<.31||q>.7) {previous=null; continue}
        const [x,y,z]=transform(p,43+3*i,(i?-1:1)*.103,0,.016)
        assert.ok(Math.abs(y)<.001)
        if(previous) assert.ok(Math.hypot(x-previous[0],m.z+z-previous[1])<.0015)
        previous=[x,m.z+z]
        count++
      }
      assert.ok(count>1, [hz,speed,i].join(' '))
    }
  }
})

test('upgrades ride their own mechanisms in both views and come off on the same tick', async () => {
  for (const id of sights.keys()) for (const third of [0, 1]) {
    const { p, step, at, far } = await keeper(id, third)
    const matrix = b => p.bones.slice(b * 12, b * 12 + 12)
    const box = ({ 4: 57, 13: 58, 17: 59, 19: 57, 20: 57, 21: 58, 22: 57, 23: 57, 25: 59, 26: 57 })[id] ?? 56
    const barrel = [1, 13, 15, 18, 19].includes(id) ? 57 : 56
    step(30)
    const selector = transform(p, 59, -.023, .011, .042)
    p.arms[0].mods = RAPID | 4 | 8 | 256 | (acceptsMod(id, EXTENDED) ? EXTENDED : 0)
    step()
    if (id === 20) assert.ok(far(selector, transform(p, 59, -.023, .011, .042)) > .02)
    Object.assign(p.me, { act: 2, act_len: 1.45 })
    for (let i = 0; i < 86; i++) {
      p.me.act_t = i / 60
      step()
      if (p.arms[0].mods & EXTENDED) assert.deepEqual(matrix(69), matrix(box), guns[id].name)
      assert.deepEqual(matrix(70), matrix(barrel), guns[id].name)
      assert.deepEqual(matrix(71), matrix(barrel), guns[id].name)
      assert.deepEqual(matrix(72), matrix(56), guns[id].name)
      assert.deepEqual(matrix(73), matrix(box), guns[id].name)
      if (id === 20 && i === 31) assert.ok(far(at(69), at(56)) > .2)
    }
    p.arms[0].mods = 0
    step()
    for (const bone of [69, 70, 71, 72, 73]) assert.ok(matrix(bone).every(x => !x), guns[id].name)
  }
})

test('optic frames, reciprocating parts and fitted crowns agree through every shot', async () => {
  for (const [id, muzzle, carrier, stroke, port] of [
    [21, -.171, 57, .036, [57, .013, .027, -.049]],
    [22, -.462, 58, .066, [56, .020, .0185, -.110]],
    [23, -.453, 58, .064, [56, .023, .017, .148]],
    [24, -.750, 57, .072, [56, .014, .026, -.036]],
    [25, -.556, 58, .064, [56, .020, .0185, -.110]],
    [26, -.515, 58, .066, [56, .020, .0185, -.110]]
  ]) for (const third of [0, 1]) for (const mods of [0, RAPID | 8]) {
    const { p, step, far, at } = await keeper(id, third)
    const label = guns[id].name + ' camera ' + third + ' mods ' + mods
    p.arms[0].mods = mods
    p.me.aim = 1
    step(40)
    const centre = () => transform(p, 56, 0, 0, .18)
    const seat = far(centre(), at(carrier))
    const grip = [2, 20].map(b => far(at(56), at(b)))
    const lens = kits[id].parts.find(([form]) => form === 324)
    assert.equal(lens[1], id === 21 ? 57 : 56)
    p.arms[0].mag--
    p.eye[2] = 0
    let excursion = 0
    for (let i = 0; i < 22; i++) {
      step()
      const crown = transform(p, 56, 0, id === 21 ? .022 : .0185, muzzle - (mods & 8 ? .018 : 0))
      assert.ok(far(crown, p.muzzle) < .00001, label + ' muzzle moved off the barrel')
      assert.ok(far(transform(p, ...port), p.muzzle.slice(3)) < .00001, label + ' case port')
      const [, b, o] = lens
      if (!third) {
        const [x, y] = transform(p, b, ...o.at)
        assert.ok(Math.hypot(x, y) < .00001, label + ' moving sight')
      }
      for (const [j, wrist] of [2, 20].entries()) {
        assert.ok(Math.abs(far(at(56), at(wrist)) - grip[j]) < .0001, label + ' lost grip')
      }
      excursion = Math.max(excursion, seat - far(centre(), at(carrier)))
    }
    assert.ok(excursion > stroke * .83, label + ' incomplete stroke ' + excursion)
    assert.ok(Math.abs(seat - far(centre(), at(carrier))) < .00001, label + ' return to battery')
  }
})
