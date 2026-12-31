// The harbour office paints every plate. One static sheet contains the enamel,
// lamps, individual type and worn ironwork. Only the UVs of changed plates move.
// No DOM markers, additional lights, per-frame canvas painting or texture uploads.
import * as T from 'three'
import { ensurePack } from '../view/foundry.js'
import { castings } from '../arms/castings.js'
import { modernNight } from '../data/guns.js'
import { uses, ways, alternatives, jamb, iconPath, createKnown, leverState, signLine, OFF, READY, SHORT, DARK, LACKS, OPEN, DONE } from '../data/uses.js'
import { modRows } from '../data/guns.js'
import { mods } from '../data/shop.js'
import { fittings, hangGun, paintFittings } from './racks.js'
const SIZE = 2048, W = 336, H = 132
const family = '"Avenir Next Condensed", "Arial Narrow", "Roboto Condensed", sans-serif'
const symbols = ['#000', '#ffbf60', '#ffcc7d', '#a9b7ae', '#94cccd', '#90edd0', '#84958c']
const width = { door: 1.94, gun: 1.44, radio: .97, mod: 1.56, story: 1.05, bench: 1.48, tank: 1.44, window: 1.04, trap: 1.06, power: 1.28, lever: .54 }
const metal = [1380, 1476, 100, 80], wear = [0, 1680, 768, 170], rail = [0, 1880, 768, 112], lamp = i => [i * 112, 1460, 108, 108]
const halo = [1552, 1800, 224, 224], rim = [1792, 1800, 224, 224]
const nothing = [2012, 2012, 1, 1], letters = " ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'-.&"
const brass = new Set(['door', 'gun', 'mod', 'power', 'lever'])
const tint = symbols.map(hex => new T.Color(hex))
function paint() {
  const card = document.createElement('canvas')
  card.width = card.height = SIZE
  const c = card.getContext('2d')
  c.textBaseline = 'middle'
  c.textAlign = 'center'
  const shade = (x, y, w, h, color) => { c.fillStyle = color; c.fillRect(x, y, w, h) }
  const dot = (x, y, size, color) => { c.beginPath(); c.arc(x, y, size, 0, 2 * Math.PI); c.fillStyle = color; c.fill() }
  const plates = new Map(), widths = []
  function title(u) {
    const word = u.name.toUpperCase(), key = u.sort + word
    if (plates.has(key)) return plates.get(key)
    const row = 120, i = plates.size, x = i % 6 * W, y = Math.floor(i / 6) * row
    if (y + row > lamp(0)[1]) throw new Error('Sign atlas full')
    c.save()
    c.translate(x, y)
    c.scale(1, row / H)
    // One wordmark, a stamped pictogram and a dark strip for the price or
    // state. Directions and supplies are brass, services are pale sea glass.
    const rim = brass.has(u.sort) ? '#edbe6c' : '#a8dbcd'
    shade(1, 1, W - 2, H - 2, '#0d1515')
    shade(5, 5, W - 10, H - 11, '#926f43')
    shade(6, 6, W - 12, H - 15, '#1a3539')
    shade(7, 7, W - 14, 2, '#557578')
    shade(10, 10, 87, H - 21, rim)
    shade(102, 70, 221, 51, '#080e0f')
    c.save()
    c.translate(20, u.count ? 26 : 32)
    c.scale(2.8, 2.8)
    c.strokeStyle = '#182e32'
    c.lineJoin = c.lineCap = 'round'
    c.lineWidth = 1.9
    c.stroke(new Path2D(iconPath(u.sort)))
    c.restore()
    if (u.count) for (let j = 0; j < u.count; j++) shade(20 + 14 * j, 101, 11, 6, j === u.choice ? '#152a2c' : '#9e763c')
    let size = 43
    do c.font = '600 ' + size + 'px ' + family
    while (c.measureText(word).width > 225 && --size >= 34)
    c.fillStyle = '#fff4db'
    c.fillText(word, 211, 42, 209)
    for (let j = 0; j < 4; j++) {
      const xx = j < 2 ? 15 : W - 15, yy = j % 2 ? H - 16 : 15
      dot(xx, yy, 4.3, '#121412'); dot(xx, yy - 1, 3.2, '#b0a488')
      shade(xx - 2, yy - 1, 5, 1, '#483d30')
    }
    for (let k = 0; k < 80; k++) {
      const r = Math.sin(k * 91.2 + i * 37), t = Math.cos(k * 12.5 + i * 27)
      shade(6 + (r + 1) * 160, (k & 1 ? 8 : H - 10) + t * 4, 4 * r, 2 * t, '#663519aa')
    }
    c.restore()
    const area = [x + 2, y + 2, W - 4, row - 4]
    plates.set(key, area)
    return area
  }
  // A full lamp, hollow lamp, dead bolt, missing key, hourglass and tick.
  for (let i = 1; i < symbols.length; i++) {
    const [x, y] = lamp(i), hue = symbols[i]
    c.save()
    c.translate(x + 54, y + 54)
    dot(0, 0, 52, '#101719'); dot(0, 0, 49, '#766649'); dot(0, 0, 45, '#121819')
    c.beginPath(); c.arc(0, 0, 45, 0, Math.PI * 2); c.clip()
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
  // Opaque type on the same dark backing as its strip. Alpha-tested
  // lettering loses thin strokes to mip maps, especially on oblique views.
  shade(0, 1576, SIZE, 88, '#080e0f')
  c.font = '600 44px ' + family
  c.fillStyle = '#fff'
  for (let i = 0; i < letters.length; i++) {
    widths.push(Math.min(42, Math.ceil(c.measureText(letters[i]).width)) + 2)
    c.fillText(letters[i], i * 46 + 23, 1620, 42)
  }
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
  for (const area of [halo, rim]) {
    const [x, y, w, h] = area, cx = x + w / 2, cy = y + h / 2
    const glow = c.createRadialGradient(cx, cy, 0, cx, cy, w / 2)
    if (area === halo) {
      glow.addColorStop(0, '#fff')
      glow.addColorStop(.22, '#ffffff8a')
      glow.addColorStop(.55, '#ffffff26')
    } else {
      glow.addColorStop(0, '#ffffff15')
      glow.addColorStop(.42, '#ffffff25')
      glow.addColorStop(.56, '#ffffffa9')
      glow.addColorStop(.62, '#fff')
      glow.addColorStop(.70, '#ffffff50')
    }
    glow.addColorStop(1, '#ffffff00')
    shade(x, y, w, h, glow)
  }
  const map = new T.CanvasTexture(card)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  // Two shallow direction strips fit in one title slot. Paint these
  // last so the two ends of a passage share the existing atlas.
  const exits = new Map()
  function heading(name) {
    if (exits.has(name)) return exits.get(name)
    const i = plates.size + Math.floor(exits.size / 2)
    const x = i % 6 * W, y = Math.floor(i / 6) * 120 + exits.size % 2 * 60
    if (y + 60 > lamp(0)[1]) throw new Error('Sign atlas full')
    c.save()
    c.translate(x, y)
    c.scale(1, 60 / H)
    shade(0, 0, W, H, '#111e20')
    shade(4, 5, W - 8, H - 10, '#cda761')
    shade(7, 8, W - 14, H - 16, '#142e32')
    c.strokeStyle = '#efbe6b'
    c.lineWidth = 6
    c.lineJoin = c.lineCap = 'round'
    for (const edge of [36, W-36]) {
      c.beginPath()
      c.moveTo(edge, 88)
      c.lineTo(edge, 44)
      c.moveTo(edge-15, 60)
      c.lineTo(edge, 44)
      c.lineTo(edge+15, 60)
      c.stroke()
      for (const k of [17,H-17]) dot(edge, k, 3, '#93744b')
    }
    c.font = '700 44px ' + family
    c.fillStyle = '#fff1cc'
    c.fillText(name.toUpperCase(), W/2, H/2, W-125)
    c.restore()
    const area = [x+1, y+1, W-2, 58]
    exits.set(name, area)
    return area
  }
  return { map, title, widths, heading }
}

export function notices({ foundry, flares, state: initial }) {
  const root = new T.Group(), { map, title, widths, heading } = paint(), known = createKnown()
  const points = [], index = [], soft = [], fixed = [], boards = [], racks = []
  // Local right is (nz,0,-nx). Floor scuffs lie on the approach side.
  function tile(u, x, y, z, w, h, area, floor = false) {
    const id = points.length / 3
    for (const [a, b] of [[-1, 1], [-1, -1], [1, -1], [1, 1]]) {
      const right = x + a * w / 2, out = z - (floor ? b * h / 2 : 0)
      points.push(u.x + right * u.nz + out * u.nx, u.y + y + (floor ? 0 : b * h / 2), u.z - right * u.nx + out * u.nz)
    }
    const indices = area === halo || area === rim ? soft : index
    indices.push(id, id + 1, id + 2, id, id + 2, id + 3)
    fixed.push([id, area ?? nothing])
    return id
  }
  // Rolled sides and a dark backing keep the signs solid when approaching
  // side-on, or turning back in an open passage. Share the ironwork atlas.
  function casing(u, y, out, w, h, depth) {
    const back = tile(u, 0, y, out - depth, -w, h)
    const faces = [back], mid = out - depth / 2
    for (const sign of [-1, 1]) {
      const right = w * sign / 2
      const edge = { x: u.x + u.nz * right + u.nx * mid, y: u.y + y, z: u.z - u.nx * right + u.nz * mid,
        nx: u.nz * sign, nz: -u.nx * sign }
      faces.push(tile(edge, 0, 0, 0, depth, h))
      faces.push(tile(u, 0, y + sign * h / 2, mid, w * sign, depth, null, true))
    }
    return faces
  }
  function add(u, parent) {
    const w = u.low ? 1.64 : width[u.sort] ?? 1.29, h = w * H / W
    const out = u.sort === 'door' || parent ? .04 : 0
    const face = tile(u, 0, 0, out, w, h)
    const light = tile(u, -.123 * w, -.23 * h, out + .004, .128 * w, .128 * w)
    const type = Array.from({ length: 18 }, () => tile(u, 0, -.23 * h, out + .005, 0, h * .34))
    const board = { u, parent, face, light, type, w, out, line: null, look: -1 }
    board.shell = casing(u, 0, out, w, h, .047)
    board.glow = tile(u, -.123 * w, -.23 * h, out + .012, .36 * w, .36 * w, halo)
    if (u.sort === 'gun') board.strip = tile(u, 0, u.base + 1.80 - u.y, .307 - u.off, 1.54, .37, halo)
    if (u.kind === 28) {
      const row = modRows[u.id - 1]
      board.areas = Object.fromEntries(row.map((bit, i) => [bit, title({
        sort: u.sort, name: mods[bit].name, choice: i, count: row.length
      })]))
      fittings(u, tile, metal)
    } else board.area = title(u)
    const alt = alternatives.get(u)
    if (alt) board.stock = [{ u, area: board.area }, { u: alt, area: title(alt) }]
    if (u.post && u.kind !== 20) {
      const high = u.y - u.base
      board.post = tile(u, 0, -high / 2, -.048, .092, high)
      board.shell.push(...casing(u, -high / 2, -.048, .092, high, .08))
    }
    if (u.sort === 'door') {
      const high = u.base - u.y
      tile(u, 0, high + 3.02, .013, u.wide + .16, .17, rail)
      tile(u, 0, high + .022, .29, u.wide, .42, wear, true)
      for (const side of [-1, 1]) {
        if (u.low) tile(u, side * .62, (high + 3) / 2, .018, .064, high + 3, metal)
        const dx = side * (u.wide / 2 - .025)
        tile(u, dx, high + 1.5, -.01, .128, 3, metal)
        for (const y of [.4, 2.56]) tile(u, dx, high + y, .012, .17, .32, rail)
        add({ ...jamb(u, side), name: 'Bulkhead', sort: 'lever' }, u)
      }
      board.wheel = tile(u, .28 * u.wide, high + 1.15, -.019, .57, .57, rim)
      board.seam = tile(u, 0, high + .033, .007, u.wide - .2, .023)
    }
    boards.push(board)
  }
  for (const u of uses) add(u)
  for (const b of boards) if (b.u.sort === 'door') {
    // Stepping out of the passage, the front of the far leaf names
    // the room behind you. Its reverse names the room ahead.
    const other = ways.find(u => u.id === b.u.id && u !== b.u)
    b.heading = heading(other.name)
  }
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
  // Share the same plate vertices, atlas and colours. All spill, wheel
  // highlights and hood lamps together cost one depth-tested additive pass.
  const spill = new T.BufferGeometry()
  spill.setAttribute('position', pos); spill.setAttribute('uv', uv); spill.setAttribute('color', colors); spill.setIndex(soft)
  const glow = new T.MeshBasicMaterial({ map, vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false })
  const halos = new T.Mesh(spill, glow)
  halos.name = 'Station lights'
  halos.raycast = () => {} // Studio picks the casting underneath the spill.
  root.add(halos)
  const dim = [.001, 1, .92, .51, .81, .85, .29]
  function write(b, status) {
    const { face, light, post, type, u, w, out } = b, line = signLine(status), look = status.look
    if (b.look === look && b.line === line && b.mod === status.mod) return false
    b.mod = status.mod
    if (b.areas) b.area = b.areas[b.mod]
    if (b.look < 0 || (b.look === OFF) !== (look === OFF)) {
      for (const id of b.shell) ink(id, look === OFF ? nothing : metal, .29)
    }
    if (b.heading) {
      // shell[0] already faces inward. Share that quad without another
      // face, draw call, depth offset or separate material.
      const pass = look === DONE
      ink(b.shell[0], look===OFF ? nothing : pass ? b.heading : metal, pass ? .52 : .29)
    }
    b.look = look
    b.line = line
    // Keep destination plaques on the overhead rails after the leaves open.
    const visible = look !== OFF
    const brightness = (u.kind === 28 || u.kind === 30) && look === DONE ? .54 : dim[look]
    ink(face, visible ? b.area : nothing, brightness)
    ink(light, visible ? lamp(look) : nothing, look === READY ? 2.4 : look === SHORT ? 1.54 : brightness)
    ink(b.glow, halo, look === READY ? .44 : 0, tint[READY])
    if (b.strip !== undefined) ink(b.strip, halo, look === READY ? .27 : 0, tint[READY])
    if (b.wheel !== undefined) ink(b.wheel, rim, look === READY ? .27 : look === SHORT ? .042 : 0, tint[READY])
    if (post !== undefined) ink(post, visible ? metal : nothing)
    if (b.seam !== undefined) ink(b.seam, visible && look !== DONE ? [1400, 1500, 1, 1] : nothing, 16, tint[look])
    let total = 0
    for (const ch of line) total += widths[Math.max(0, letters.indexOf(ch))]
    const scale = Math.min(.34 * H / 54 / W, .48 / total)
    let cursor = .193 - total * scale / 2
    for (let i = 0; i < type.length; i++) {
      const id = type[i], n = visible && i < line.length ? Math.max(0, letters.indexOf(line[i])) : 0
      const span = widths[n]
      ink(id, n > 0 ? [46 * n + 23 - span / 2, 1593, span, 54] : nothing, 1.38 * brightness, tint[look])
      if (n > 0) for (let j = 0; j < 4; j++) {
        const dx = w * (cursor + (j < 2 ? 0 : span * scale))
        pos.setX(id + j, u.x + dx * u.nz + (out + .005) * u.nx)
        pos.setZ(id + j, u.z - dx * u.nx + (out + .005) * u.nz)
      }
      cursor += span * scale
    }
    return true
  }
  // The hands' pack request is shared. Do not delay entering the yard.
  let modern = false
  const near = u => u.x * u.x + u.z * u.z
  const guns = uses.filter(u => u.kind === 20).sort((a, b) => near(a) - near(b))
  const mounted = new Set()
  const packs = ensurePack(foundry, 'hands', castings).then(() => ensurePack(foundry, 'arms', castings))
  // Only build the chosen models. The player can change sets during
  // startup, so check after yielding and reuse any previous work.
  async function stock() {
    for (const u of guns) {
      const alt = alternatives.get(u), item = modern && alt ? alt : u
      if (mounted.has(item)) continue
      await new Promise(resolve => setTimeout(resolve, 14))
      if (mounted.has(item) || (alt && modern !== (item === alt))) continue
      const rack = hangGun(root, item, foundry)
      if (!rack) continue
      rack.userData.edition = alt ? +modern : -1
      rack.visible = false
      racks.push(rack)
      mounted.add(item)
    }
  }
  const warn = e => console.warn('Could not hang wall guns', e)
  const load = packs.then(() => {
    changeStock(modernNight(initial?.world))
    return stock()
  }).catch(warn)
  let next = -1, last = -1, lastMod = 0, lastSalvage = -1, paused = false
  function changeStock(selected) {
    modern = selected
    for (const b of boards) if (b.stock) Object.assign(b, b.stock[+modern], { look: -1 })
    next = -1
  }
  return { root, boards, racks, load, step({ state, camera, events, calm, dt }) {
    const w = state.world
    if (modern !== modernNight(w)) {
      changeStock(modernNight(w))
      packs.then(stock).catch(warn)
    }
    glow.opacity = calm ? .9 : .89 + .11 * Math.sin(w.clock * 2.5)
    // Pausing can stop the clock between two price updates. Draw the
    // final offer on the same frame as the card, then leave it cached.
    if (last > w.clock || (!paused && dt === 0)) next = -1
    paused = dt === 0
    last = w.clock
    known.watch(state)
    for (const rack of racks) {
      const edition = rack.userData.edition
      if (edition >= 0 && edition !== +modern) { rack.visible = false; continue }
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
    if (w.clock < next && !paid && selection === lastMod && state.me.salvage === lastSalvage && !events.some(e => e.tag === 88 || e.tag === 66)) return
    lastMod = selection
    lastSalvage = state.me.salvage
    next = w.clock + .08
    let changed = false
    for (const board of boards) {
      const mode = state.mission?.mode
      const unrelated = mode && (board.u.kind===50 || board.u.kind===14 && (mode!==1 || !w.boat))
      const status = unrelated ? { look:OFF } : board.parent ? leverState(state, board.parent, known) : board.u.now(state, known)
      if (write(board, status)) changed = true
    }
    if (changed) pos.needsUpdate = uv.needsUpdate = colors.needsUpdate = true
  } }
}
