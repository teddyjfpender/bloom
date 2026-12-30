// The harbour office paints every plate. One static sheet contains the enamel,
// lamps, individual type and worn ironwork. Only the UVs of changed plates move.
// No DOM markers, additional lights, per-frame canvas painting or texture uploads.
import * as T from 'three'
import { ensurePack } from '../view/foundry.js'
import { castings } from '../arms/castings.js'
import { uses, jamb, createKnown, leverState, signLine, OFF, READY, SHORT, DARK, LACKS, OPEN, DONE } from '../data/uses.js'
import { modRows } from '../data/guns.js'
import { mods } from '../data/shop.js'
import { fittings, hangGun, paintFittings } from './racks.js'
const SIZE = 2048, W = 336, H = 132
const family = '"Avenir Next Condensed", "Arial Narrow", "Roboto Condensed", sans-serif'
const heading = { door: 'PASSAGE', gun: 'ARMOURY', mod: 'GUNSMITH', bench: 'WORKSHOP', trap: 'TRAP', ink: 'TATTOO', haul: 'SALVAGE', boat: 'LANDING', belt: 'SUPPLIES', window: 'REPAIR', tank: 'REFIT', story: 'STATION', power: 'GENERATOR', lever: '12 SEC' }
const symbols = ['#000', '#ffbf60', '#ffcc7d', '#a9b7ae', '#94cccd', '#90edd0', '#84958c']
const width = { door: 1.52, gun: 1.4, mod: 1.56, story: 1.05, bench: 1.48, tank: 1.44, window: 1.04, trap: 1.06, power: 1.56, lever: .54 }
const metal = [1380, 1476, 100, 80], wear = [0, 1680, 768, 170], rail = [0, 1880, 768, 112], lamp = i => [i * 112, 1460, 108, 108]
const nothing = [2012, 2012, 1, 1], letters = " ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'-.&"
const tint = symbols.map(hex => new T.Color(hex))
function paint() {
  const card = document.createElement('canvas')
  card.width = card.height = SIZE
  const c = card.getContext('2d')
  c.textBaseline = 'middle'
  c.textAlign = 'center'
  const shade = (x, y, w, h, color) => { c.fillStyle = color; c.fillRect(x, y, w, h) }
  const dot = (x, y, size, color) => { c.beginPath(); c.arc(x, y, size, 0, 2 * Math.PI); c.fillStyle = color; c.fill() }
  const plates = new Map()
  function title(u) {
    const word = u.name.toUpperCase(), key = u.sort + word
    if (plates.has(key)) return plates.get(key)
    const i = plates.size, x = i % 6 * W, y = Math.floor(i / 6) * H
    c.save()
    c.translate(x, y)
    shade(2, 2, W - 4, H - 4, '#161917')
    shade(4, 4, W - 8, H - 9, '#b1a17c')
    shade(7, 7, W - 14, H - 15, '#222e2e')
    shade(10, 10, W - 20, 2, '#5f736a')
    shade(101, 77, 216, 39, '#101919')
    c.font = '800 17px ' + family
    c.fillStyle = '#daba7c'
    c.fillText(u.category ?? heading[u.sort], 209, 24)
    c.font = '700 32px ' + family
    c.fillStyle = '#fff2d3'
    c.fillText(word, 209, 55, 215)
    for (let j = 0; j < 4; j++) {
      const xx = j < 2 ? 15 : W - 15, yy = j % 2 ? H - 15 : 15
      dot(xx, yy, 5.2, '#120f0b'); dot(xx, yy - 1, 3.7, '#b0a488')
      shade(xx - 3, yy - 1, 6, 1, '#483d30')
    }
    for (let k = 0; k < 80; k++) {
      const r = Math.sin(k * 91.2 + i * 37), t = Math.cos(k * 12.5 + i * 27)
      shade(6 + (r + 1) * 160, (k & 1 ? 9 : H - 10) + t * 4, 4 * r, 2 * t, '#663519aa')
    }
    c.restore()
    const area = [x + 2, y + 2, W - 4, H - 4]
    plates.set(key, area)
    return area
  }
  // A full lamp, hollow lamp, dead bolt, missing key, hourglass and tick.
  for (let i = 1; i < symbols.length; i++) {
    const [x, y] = lamp(i), hue = symbols[i]
    c.save()
    c.translate(x + 54, y + 54)
    dot(0, 0, 52, '#101719'); dot(0, 0, 49, '#766649'); dot(0, 0, 45, '#121819')
    c.strokeStyle = c.fillStyle = hue
    c.shadowColor = hue
    c.lineWidth = 8
    c.lineJoin = c.lineCap = 'round'
    if (i === READY) {
      c.shadowBlur = 18
      dot(0, 0, 31, hue); dot(-5, -6, 21, '#ffe6ac'); dot(-10, -14, 9, '#fffadf')
    } else if (i === SHORT) {
      c.shadowBlur = 8
      c.beginPath(); c.arc(0, 0, 31, 0, 7); c.stroke()
      shade(-16, -4, 32, 8, hue)
    } else if (i === DARK) c.fill(new Path2D('M3 -34L-21 4H-3L-10 34L23 -6H4L15 -34Z'))
    else if (i === LACKS) c.stroke(new Path2D('M0 -32L30 0L0 32L-30 0Z M0 -14V5 M0 15v1'))
    else if (i === OPEN) c.stroke(new Path2D('M-20 -26H20L-20 26H20Z'))
    else c.stroke(new Path2D('M-24 0L-6 20L24 -17'))
    c.restore()
  }
  c.font = '700 33px ' + family
  c.fillStyle = '#fff'
  for (let i = 1; i < letters.length; i++) c.fillText(letters[i], i * 33 + 16, 1622, 27)
  shade(...metal, '#645d4e')
  shade(metal[0] + 14, metal[1], 74, metal[3], '#343833')
  shade(metal[0] + 88, metal[1], 6, metal[3], '#887b63')
  // Scuffed yellow thresholds and riveted guide rails.
  const [x, y, w, h] = wear
  for (let i = 0; i < 2; i++) {
    const [a, b, l, t] = i ? rail : wear
    if (i) shade(a, b, l, t, '#242823')
    for (let j = 0; j < 12; j++) {
      c.fillStyle = i ? '#947747' : '#d9aa5b'
      c.fill(new Path2D(`M${a + j * 64} ${b + t - 18}l32 ${36 - t}h28l-32 ${t - 36}Z`))
    }
    if (i) {
      shade(a, b + 6, l, 6, '#807968')
      for (let j = 0; j < 6; j++) dot(64 + j * 128, b + t / 2, 10, '#262820')
    }
  }
  c.clearRect(x + 220, y, w - 440, h)
  for (let k = 0; k < 1400; k++) c.clearRect((k * 2.719 * k) % w, y + k * 1.73 % h, Math.sin(k * 5.1) * 18, 1 + k % 5)
  paintFittings(c, shade, dot, family)
  const map = new T.CanvasTexture(card)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return { map, title }
}

export function notices({ foundry, flares }) {
  const root = new T.Group(), { map, title } = paint(), known = createKnown()
  const points = [], index = [], fixed = [], boards = [], racks = []
  // Local right is (nz,0,-nx). Floor scuffs lie on the approach side.
  function tile(u, x, y, z, w, h, area, floor = false) {
    const id = points.length / 3
    for (const [a, b] of [[-1, 1], [-1, -1], [1, -1], [1, 1]]) {
      const right = x + a * w / 2, out = z - (floor ? b * h / 2 : 0)
      points.push(u.x + right * u.nz + out * u.nx, u.y + y + (floor ? 0 : b * h / 2), u.z - right * u.nx + out * u.nz)
    }
    index.push(id, id + 1, id + 2, id, id + 2, id + 3)
    fixed.push([id, area ?? nothing])
    return id
  }
  function add(u, parent) {
    const w = width[u.sort] ?? 1.29, h = w * H / W
    const face = tile(u, 0, 0, 0, w, h)
    const light = tile(u, -.34 * w, 0, .004, .27 * w, .27 * w)
    const type = Array.from({ length: 18 }, () => tile(u, 0, -.232 * h, .005, 0, h * .245))
    const board = { u, parent, face, light, type, w, line: null, look: -1 }
    if (u.kind === 28) {
      const row = modRows[u.id - 1]
      board.areas = Object.fromEntries(row.map((bit, i) => [bit, title({
        sort: u.sort, name: mods[bit].name, category: u.category.toUpperCase() + '   ' + (i + 1) + ' / ' + row.length
      })]))
      fittings(u, tile, metal)
    } else board.area = title(u)
    if (u.post && u.kind !== 20) board.post = tile(u, 0, (u.base - u.y) / 2, -.046, .092, u.y - u.base)
    if (u.sort === 'door') {
      const high = u.base - u.y
      tile(u, 0, high + 3.02, .013, u.wide + .16, .17, rail)
      tile(u, 0, high + .022, .29, u.wide, .42, wear, true)
      for (const side of [-1, 1]) {
        const dx = side * (u.wide / 2 - .025)
        tile(u, dx, high + 1.5, -.01, .128, 3, metal)
        for (const y of [.4, 2.56]) tile(u, dx, high + y, .012, .17, .32, rail)
        add({ ...jamb(u, side), name: 'Bulkhead', sort: 'lever' }, u)
      }
      board.seam = tile(u, 0, high + .033, .007, u.wide - .2, .023)
    }
    boards.push(board)
  }
  for (const u of uses) add(u)
  const g = new T.BufferGeometry(), pos = new T.Float32BufferAttribute(points, 3)
  const uv = new T.BufferAttribute(new Float32Array(pos.count * 2), 2), colors = new T.BufferAttribute(new Float32Array(pos.count * 3).fill(1), 3)
  function ink(id, area, gain = 1, hue = null) {
    const [x, y, w, h] = area, l = x / SIZE, r = (x + w) / SIZE, t = 1 - y / SIZE, b = 1 - (y + h) / SIZE
    uv.setXY(id, l, t); uv.setXY(id + 1, l, b); uv.setXY(id + 2, r, b); uv.setXY(id + 3, r, t)
    for (let i = id; i < id + 4; i++) colors.setXYZ(i, gain * (hue?.r ?? 1), gain * (hue?.g ?? 1), gain * (hue?.b ?? 1))
  }
  for (const [id, area] of fixed) ink(id, area)
  g.setAttribute('position', pos); g.setAttribute('uv', uv); g.setAttribute('color', colors); g.setIndex(index)
  const plates = new T.Mesh(g, new T.MeshBasicMaterial({ map, vertexColors: true, alphaTest: .36 }))
  plates.name = 'Enamel plates'
  root.add(plates)
  const dim = [.001, 1, .92, .51, .81, .85, .29]
  function write(b, status) {
    const { face, light, post, type, u, w } = b, line = signLine(status), look = status.look
    if (b.look === look && b.line === line && b.mod === status.mod) return false
    b.mod = status.mod
    if (b.areas) b.area = b.areas[b.mod]
    b.look = look
    b.line = line
    const visible = look && !(u.kind === 30 && look === DONE)
    const brightness = u.kind === 28 && look === DONE ? .62 : dim[look]
    ink(face, visible ? b.area : nothing, brightness)
    ink(light, visible ? lamp(look) : nothing, look === READY ? 2.4 : look === SHORT ? 1.54 : brightness)
    if (post !== undefined) ink(post, visible ? metal : nothing)
    if (b.seam !== undefined) ink(b.seam, visible ? [1400, 1500, 1, 1] : nothing, 16, tint[look])
    const step = Math.min(.057, .62 / line.length), k = Math.min(.062, step * 1.13)
    for (let i = 0; i < type.length; i++) {
      const id = type[i], n = visible && i < line.length ? letters.indexOf(line[i]) : -1
      ink(id, n > 0 ? [33 * n, 1601, 32, 42] : nothing, 1.36 * brightness, tint[look])
      if (n <= 0) continue
      for (let j = 0; j < 4; j++) {
        const dx = w * (.122 + (i - (line.length - 1) / 2) * step + (j < 2 ? -.5 : .5) * k)
        pos.setX(id + j, u.x + dx * u.nz + .005 * u.nx)
        pos.setZ(id + j, u.z - dx * u.nx + .005 * u.nz)
      }
    }
    return true
  }
  // The hands' pack request is shared. Do not delay entering the yard.
  const load = ensurePack(foundry, 'hands', castings).then(() => ensurePack(foundry, 'arms', castings)).then(async () => {
    // Hang the nearby weapons first and spread setup over paint intervals.
    const near = u => u.x * u.x + u.z * u.z
    const guns = uses.filter(u => u.kind === 20).sort((a, b) => near(a) - near(b))
    for (const u of guns) {
      await new Promise(resolve => setTimeout(resolve, 14))
      const rack = hangGun(root, u, foundry)
      if (rack) racks.push(rack)
    }
  }).catch(e => console.warn('Could not hang wall guns', e))
  let next = -1, last = -1, lastMod = 0
  return { root, boards, racks, load, step({ state, camera, events, calm }) {
    const w = state.world
    if (last > w.clock) next = -1
    last = w.clock
    known.watch(state)
    for (const rack of racks) {
      const { nx, nz } = rack.userData.mount, eye = camera.position
      const distance = rack.position.distanceToSquared(eye)
      rack.visible = distance < 28 ** 2 && (eye.x - rack.position.x) * nx + (eye.z - rack.position.z) * nz > .02
      const close = distance < (rack.userData.close ? 4.2 : 3.7) ** 2
      if (close !== rack.userData.close) {
        rack.userData.close = close
        const { start, near, far } = rack.geometry.userData.ranges
        rack.geometry.setDrawRange(close ? 0 : start, close ? near : far)
      }
    }
    const paid = events.find(e => e.tag === 87 || e.tag === 86 || e.tag === 89 || e.tag === 91 || e.tag === 92)
    if (paid && !calm) flares.add({ x: state.me.x - Math.sin(state.me.yaw) * .72, y: state.me.y + 1.65, z: state.me.z - Math.cos(state.me.yaw) * .72, hue: 0xffc782, power: 9, life: .38, far: 4.5 })
    const selection = state.me.use_kind === 28 ? state.me.use_id : 0
    if (w.clock < next && !paid && selection === lastMod && !events.some(e => e.tag === 88 || e.tag === 66)) return
    lastMod = selection
    next = w.clock + .08
    let changed = false
    for (const board of boards) {
      const status = board.parent ? leverState(state, board.parent, known) : board.u.now(state, known)
      if (write(board, status)) changed = true
    }
    if (changed) pos.needsUpdate = uv.needsUpdate = colors.needsUpdate = true
  } }
}
