// Wind in the maritime grasses, and the old spruce wood. Each of the
// walkable trees has a trunk matching a Blood collider. The outlying forest
// has a cheaper cutout at the back of the mountainside.
import * as T from 'three'
import { parts, surface } from './surface.js'
import { fleck, randomStream, relief } from './horizon.js'

const tau = Math.PI * 2

// Paint a bough and a distant tree at plant time. All the side shoots,
// gaps and fresh snow are present in the mip chain, right to the horizon.
function needles(whole) {
  const size = whole ? 512 : 256, pixels = new Uint8Array(size * size * 4)
  const dice = randomStream(whole ? 5626 : 418)
  function dot(x, y, r, rgb) {
    const x0 = Math.max(Math.floor(x - r), 0), x1 = Math.min(Math.ceil(x + r), size - 1)
    const y0 = Math.max(Math.floor(y - r), 0), y1 = Math.min(Math.ceil(y + r), size - 1)
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      if ((i - x) ** 2 + (j - y) ** 2 > r * r) continue
      const p = 4 * (i + size * j)
      pixels[p] = rgb[0]; pixels[p + 1] = rgb[1]; pixels[p + 2] = rgb[2]; pixels[p + 3] = 255
    }
  }
  function branch(x, y, a, b, r, shade) {
    const n = Math.ceil(Math.hypot(a, b) * 1.5)
    for (let i = 0; i <= n; i++) {
      const k = i / n
      dot(x + a * k, y + b * k, .55 + (1 - k) * r, shade)
    }
  }
  const side = () => dice() < .5 ? -1 : 1
  function spray(x, y, dx, dy, depth) {
    const green = [19, 38, 33], snow = dice() > depth
    branch(x, y, dx, dy, 3.6, green)
    for (let j = 0; j < 38; j++) {
      const t = j / 39, k = .25 * (1 - .7 * t) * (.53 + .66 * dice()), dir = side()
      const a = x + dx * t, b = y + dy * t
      let u = (dx * .8 + dy * dir) * k, v = (dy * .8 - dx * dir) * k
      if (whole) { u *= .6; v = v * .64 + 3 }
      const c = 15 + dice() * 32 + t * 26, twig = [c, c * 1.32, c * 1.23]
      branch(a, b, u, v, 2.6, twig)
      for (let l = 0; l < 7; l++) {
        const q = dice(), offset = side()
        branch(a + u * q, b + v * q, .27 * (u + v * offset), .27 * (v - u * offset), .62, twig)
      }
      if (snow && dice() < .62 && (!whole || v > 0)) {
        const frost = 96 + 55 * t + 36 * dice()
        dot(a + u * .55, b + v * .55, 1.4 + dice() * 3, [frost, frost + 11, frost + 18])
      }
    }
  }
  const m = size * .5
  branch(m, 0, 0, size - 2, whole ? 11 : 6, [46, 38, 33])
  if (whole) {
    for (let i = 0; i < 120; i++) {
      const t = .14 + i / 140, dx = side() * m * .86 * (1 - t) ** .68 * (.12 + .92 * dice())
      spray(m, size * t, dx, Math.abs(dx) * (.29 * dice() - .39), .4 + .42 * dice())
    }
  } else {
    for (let i = 0; i < 32; i++) {
      const t = i / 32, dx = (i % 2 ? -1 : 1) * m * (.43 + .41 * dice()) * (1 - t ** 1.45)
      spray(m, size * t, dx, Math.min(size * (.97 - t), 29 + 24 * dice()), .36 + .25 * dice())
    }
  }
  const map = new T.DataTexture(pixels, size, size)
  map.generateMipmaps = true
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.anisotropy = 4
  map.colorSpace = T.SRGBColorSpace
  map.needsUpdate = true
  return map
}

function limbs(high) {
  const v = [], n = [], uv = [], ix = [], tint = [], dice = randomStream(181)
  const count = high ? 107 : 3
  for (let i = 0; i < count; i++) {
    const a = i * (high ? 2.4 : Math.PI / 3), c = Math.cos(a), s = Math.sin(a)
    const t = i / count, h = .366 + .619 * t, drop = .116 + dice() * .26
    const length = high ? (.184 + .081 * dice()) * (1 - t) ** .71 : 1
    const base = v.length / 3, steps = high ? 3 : 1
    for (let j = 0; j <= steps; j++) {
      const k = j / steps
      for (let l = -1; l <= 1; l++) {
        const reach = high ? k * length : 0, span = high ? l * length * .43 : l * .252
        const up = high ? h - length * (drop * k + .181 * Math.abs(l) + .082 * Math.sin(k * Math.PI)) : k
        v.push(c * reach + s * span, up, s * reach - c * span)
        n.push(.61 * c + l * s * .38, .71, .61 * s - l * c * .38)
        uv.push((l + 1) * .5, k)
        const tone = high ? .41 + .31 * k + .34 * t : .84
        tint.push(tone, tone, tone)
        if (j && l > -1) {
          const q = base + j * 3 + l + 1
          ix.push(q - 4, q, q - 1, q - 4, q - 3, q)
        }
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(v, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(n, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
  g.setIndex(ix)
  return g
}

// Per-member gusts, shared clock. Grass sinks at the edge of the draw
// distance, well below the horizon of the shoulder camera.
function wind(clock, map) {
  const m = new T.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, map, roughness: .91, alphaTest: map ? .32 : 0, side: T.DoubleSide })
  m.customProgramCacheKey = () => map ? 'bough' : 'tussock'
  m.onBeforeCompile = s => {
    s.uniforms.clock = clock
    s.vertexShader = 'uniform float clock; varying vec3 vGround;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 foot=instanceMatrix[3].xyz;
      float breeze=.53*sin(clock*2.6+dot(foot.xz,vec2(.24,.47)))+.28*cos(clock*1.5+foot.z*.72);
      vec3 gust=vec3(1.,0.,.4)*breeze;
      ${map ? 'transformed+=gust*.008*position.y*position.y;' : 'transformed.y*=1.-smoothstep(38.,55.,distance(cameraPosition,foot)); transformed+=gust*.24*transformed.y*transformed.y;'}
      vGround=(instanceMatrix*vec4(transformed,1.)).xyz;`)
    s.fragmentShader = 'varying vec3 vGround;\n' + s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal*=faceDirection;')
  }
  return map ? parts(m) : m
}

function firs(ctx, yard) {
  const { front, clock } = ctx, { add } = yard, dice = randomStream(23)
  const bark = parts(surface('stone', { color: 0x584238, roughness: .99, wear: .45 }))
  const trunk = new T.CylinderGeometry(.013, 1, 1, 14, 8).translate(0, .5, 0)
  const v = trunk.attributes.position, shade = []
  for (let i = 0; i < v.count; i++) {
    const y = v.getY(i), x = v.getX(i), z = v.getZ(i)
    const radius = .66 + .17 * fleck(x * 3, z * 3) + .59 * Math.exp(-y * 17)
    v.setXYZ(i, x * radius + .17 * y, y, z * radius)
    shade.push(.91, .48)
  }
  trunk.setAttribute('wear', new T.Float32BufferAttribute(shade, 2))
  trunk.computeVertexNormals()
  const boughs = limbs(true), shadow = limbs(false), needles_ = needles(false), forest_ = needles(true)
  const leaves = wind(clock, needles_), grove = wind(clock, forest_)
  function tree(x, z, y, height, radius, near) {
    const crown = height * (.83 + dice() * .28), opts = { yaw: tau * dice(), sy: height, y, tint: .74 + .44 * dice() }
    if (near) {
      add('pine bark', trunk, bark, x, z, { ...opts, s: radius })
      add('needles', boughs, leaves, x, z, { ...opts, s: crown })
    } else add('fir woods', shadow, grove, x, z, { ...opts, s: crown, shade: false })
  }
  for (const [x, z] of front.stones.slice(front.sites.length)) {
    tree(x, z, -.12, 16.8 + dice() * 8.6, .98, true)
  }
  for (const [x,z,w,d,yaw] of front.walls) {
    const count = Math.ceil(Math.max(w, d) * .71)
    for (let j = 0; j < count; j++) {
      const t = (2 * j + .32 + dice() * 1.36) / count - 1
      const u = (w > d ? t : 1.3 * dice() - .65) * w, v = (d > w ? t : 1.3 * dice() - .65) * d
      const height = 15 + dice() * 12
      tree(x + u * Math.cos(yaw) + v * Math.sin(yaw), z - u * Math.sin(yaw) + v * Math.cos(yaw), -.13, height, height * .029, true)
    }
  }
  for (let j = 0; j < 1920; j++) {
    const edge = j % 4, r = 90 + 72 * dice() ** 1.5, along = (2 * dice() - 1) * r
    const x = edge % 2 ? along : edge ? -r : r, z = edge % 2 ? edge === 1 ? r : -r : along
    const y = relief(ctx.id, x, z), high = 13 + 18 * dice()
    if (y > 43 || fleck(.05 * x, .05 * z) < .22) continue
    tree(x, z, y - 1.7, high * (1 - Math.max(0, y - 11) * .016), high * .027, r < 93 || r - high * .26 < 86.5)
  }
  return [needles_, forest_]
}

function tussock(id) {
  const dice = randomStream(6443), p = [], n = [], rgb = [], ix = []
  const frost = id === 'pines', tint = new T.Color(frost ? 0xb59473 : 0x98914d)
  for (let j = 0; j < 26; j++) {
    const a = tau * dice(), s = Math.sin(a), c = Math.cos(a)
    const x = .64 * (dice() - .5), z = .64 * (dice() - .5), h = .3 + .72 * dice(), d = .12 + .35 * dice(), w = .024 + .015 * dice()
    const base = p.length / 3
    for (const [t, l] of [[0,-1],[0,1],[.67,-.61],[.67,.61],[1,0]]) {
      p.push(x + d * c * t * t + w * s * l, h * t, z + d * s * t * t - w * c * l)
      n.push(-c * .63, .71, -s * .63)
      const k = .24 + t * (.48 + dice())
      rgb.push(tint.r * k, tint.g * k, tint.b * k)
    }
    ix.push(base, base + 1, base + 3, base, base + 3, base + 2, base + 2, base + 3, base + 4)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(n, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  g.setIndex(ix)
  return g
}

function groundCover(ctx, yard) {
  const { field, id, clock } = ctx, { add } = yard, dice = randomStream(513), winter = id === 'pines'
  const blades = id === 'caldera' ? null : tussock(id), tuft = blades && wind(clock, null)
  const pebble = new T.DodecahedronGeometry(1, 0), gravel = new T.MeshStandardMaterial({ color: id === 'caldera' ? 0x504442 : winter ? 0x666d70 : 0x826e54, roughness: .87 })
  for (let j = 0; j < 51000; j++) {
    const x = 172 * dice() - 86, z = 172 * dice() - 86
    if (field.sample(x, z, 3) < .5 || field.sample(x, z, 1) < .51) continue
    const path = field.sample(x, z, 0), rock = field.sample(x, z, 2), noise = fleck(x * .12, z * .12)
    const margin = Math.min(1, path * 2) * (1.55 - .77 * rock)
    if (j < 17000) {
      if (noise + .46 * dice() + .32 * margin < .98) continue
      const s = (.03 + dice() ** 3 * .29) * margin
      add('gravel', pebble, gravel, x, z, { s, sy: s * .59, yaw: dice() * tau, limit: 38, shade: false, tint: .54 + dice() })
    } else if (blades && path > .34 && rock > 0) {
      const cover = (noise + .42 * fleck(x * .57, z * .57) + .15 * dice()) * margin
      if (cover < (winter ? .78 : .68)) continue
      const s = Math.min(.91, .24 + .67 * dice()) * Math.min(1.4, cover)
      add('rushes', blades, tuft, x, z, { s, sy: s * (winter ? .64 : .87), yaw: tau * dice(), tint: .54 + .91 * dice(), shade: false, limit: 55 })
    }
  }
}

export function groves(ctx, yard) {
  const maps = ctx.id === 'pines' ? firs(ctx, yard) : []
  groundCover(ctx, yard)
  return () => { for (const t of maps) t.dispose() }
}
