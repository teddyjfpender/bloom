// Open sky and the country beyond the bounds of each expedition. The last
// ring of mountains stays right in the world, so crags and forests pass one
// another as the player crosses a valley.
import * as T from 'three'
import { grain, fast } from './surface.js'

const colours = {
  shoals: {
    key: 0xffeac2, fill: 0x95bed5, rim: 0xa8e4ff, ground: 0x726260,
    keyPower: 3.5, fillPower: 1.65, rimPower: 1.3, env: .52, az: -.44, elevation: .59,
    fog: 0x8dabb0, density: .0072, sun: 0xffb966, low: .135, sky: 0x214765, cloud: 0x394459, light: 0xffeed8
  },
  caldera: {
    key: 0xffcc91, fill: 0x959ecb, rim: 0xff8746, ground: 0x99623e,
    keyPower: 3.8, fillPower: 1.4, rimPower: 1.6, env: .40, az: -.52, elevation: .52,
    fog: 0x946056, density: .0078, sun: 0xff6230, low: .18, sky: 0x201931, cloud: 0x392638, light: 0xff8853
  },
  pines: {
    key: 0xffe4bb, fill: 0x88afd9, rim: 0xaad1ff, ground: 0xa7b8d6,
    keyPower: 3.1, fillPower: 1.6, rimPower: 1.5, env: .45, az: .115, elevation: .52,
    fog: 0x9cb1c3, density: .0067, sun: 0xffc287, low: .19, sky: 0x2c5893, cloud: 0x7c8bb1, light: 0xffe7cd
  }
}

export function daylight(id) {
  const c = colours[id], ray = angle => new T.Vector3(Math.sin(c.az) * Math.cos(angle), Math.sin(angle), -Math.cos(c.az) * Math.cos(angle))
  const lighting = { ...c, dir: ray(c.elevation) }
  const veil = { density: c.density, range: 319.9, fog: new T.Color(c.fog), sun: new T.Color(c.sun), dir: ray(c.low) }
  return { lighting, veil }
}

export function randomStream(seed) {
  let state = seed
  return () => (state = Math.imul(1664525, state) + 1013904223 >>> 0) / 4294967296
}
const ease = x => x * x * (3 - 2 * x)
const mix = (a, b, k) => a + (b - a) * k
const rise = (a, b, x) => ease(Math.max(0, Math.min(1, (x - a) / (b - a))))
const random = randomStream(7331), grid = Float32Array.from({ length: 65536 }, random)
export function fleck(x, z) {
  const i = Math.floor(x), j = Math.floor(z), u = ease(x - i), v = ease(z - j)
  const a = i & 255, b = (i + 1) & 255, c = (j & 255) << 8, d = ((j + 1) & 255) << 8
  return mix(mix(grid[a + c], grid[b + c], u), mix(grid[a + d], grid[b + d], u), v)
}

// The field stays level. Past its lip are a storm beach, a shelf of
// clinker or a glacial valley. Sample this once per vertex and tree.
export function relief(id, x, z) {
  const d = Math.max(Math.abs(x), Math.abs(z)) - 86
  if (d <= 0) return 0
  const wave = fleck(.048 * x, .048 * z), line = rise(0, 13, d), bank = rise(3, 44, d)
  let h = 0, u = x * .018, v = z * .018
  for (let i = 1; i > .025; i *= .54) {
    h += (1 - Math.abs(fleck(u, v) * 2 - 1)) * i
    const a = 1.75 * u + v
    v = 1.75 * v - u + .63
    u = a
  }
  if (id === 'shoals') {
    const headland = rise(-25, 50, x + 26 * wave + Math.max(0, z - 82))
    return line * mix(-6 + 2 * wave, 3 * wave + bank * (26 * h - 15), headland)
  }
  const peaks = rise(15, 84, d + wave * 20)
  if (id === 'caldera') {
    const r = Math.hypot(x - 50, z + 154)
    const cone = 78 - 1.35 * Math.max(12, r) + 12 * (h - 1) - 14 * rise(13, 0, r)
    return line * Math.max(cone, (h - .9) * 5 + bank * (20 * h - 16) + peaks * 14)
  }
  const ridge = .7 + .48 * fleck(x * .014 + 1, z * .012)
  const valley = .26 + .74 * rise(16, 137, Math.abs(x - 36))
  return line * ((h - .7) * 5 + bank * (9 * h - 7) + peaks * (54 * h - 32) * ridge * valley)
}

function atmosphere({ id, veil, clock }) {
  const c = colours[id], sky = new T.Mesh(new T.SphereGeometry(270, 36, 20), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false,
    uniforms: {
      ...grain, clock, sunWay: { value: veil.dir }, haze: { value: veil.fog }, dawn: { value: veil.sun },
      zenith: { value: new T.Color(c.sky) }, nimbus: { value: new T.Color(c.cloud) },
      silver: { value: new T.Color(c.light) }, cover: { value: id === 'pines' ? .55 : .445 }
    },
    vertexShader: `
      varying vec3 skyWay;
      void main(){
        skyWay=position;
        gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;
      }`,
    fragmentShader: fast + `
      varying vec3 skyWay;
      uniform float clock,cover;
      uniform vec3 sunWay,haze,dawn,zenith,nimbus,silver;
      void main(){
        vec3 ray=normalize(skyWay);
        float alt=max(ray.y,0.), d=length(ray-sunWay), sun=max(dot(ray,sunWay),0.);
        vec3 horizon=haze*.78+dawn*(.012+.10*pow(sun,14.));
        vec3 air=mix(horizon,zenith,1.-exp(-alt*4.5));
        float blaze=exp(-d*5.);
        air+=dawn*(.09*pow(sun,5.)+1.6*blaze+16.*exp(-d*61.));
        // Two layers of wind. A thin high sheet moves slowly above the
        // nearer banks and catches the colour of the low sun.
        vec3 p=vec3(ray.xz*(1.35/(alt+.09)),1.);
        vec3 q=p+vec3(clock*.012,0.,0.);
        float sheet=fbm(q*vec3(.56,2.5,1.));
        air+=silver*(.36*pow(sheet,2.)+14.*(1.-smoothstep(.026,.028,d)));
        vec3 w=.68*p+vec3(.036*clock,.006*clock,31.);
        w.z+=.62*sheet;
        float heavy=.68*fbm(w)+.32*fbm(2.4*w+sheet*.58);
        float fine=fbm(w*6.+sheet*.24);
        heavy+=.19*(fine-.52);
        float mass=smoothstep(cover-.067,cover+.105,heavy);
        float light=1.-smoothstep(cover-.04,cover+.23,heavy);
        vec3 clouds=nimbus*(.58+fine*.98)+silver*(.24+blaze*1.6)*light*light+dawn*blaze*.24;
        air=mix(air,clouds,mass);
        gl_FragColor=vec4(mix(horizon,air,1.-exp(-alt*19.)),1.);
      }`
  }))
  sky.name = 'Firmament'
  sky.frustumCulled = false
  sky.renderOrder = 2
  return sky
}

// A shared edge at ±86 encloses the flat part. Angular facets on distant
// peaks pitch the snow into bands where a windward face becomes a cliff.
function uplands({ id }) {
  const positions = [], faces = [], n = 108, rings = 72, width = n * 4
  for (let i = 0; i <= rings; i++) {
    const r = 86 + 1.12 * i + .014 * i * i
    for (let j = 0; j < width; j++) {
      const t = 2 * (j % n) / n - 1
      const x = r * (j < n ? t : j < 2 * n ? 1 : j < 3 * n ? -t : -1)
      const z = r * (j < n ? -1 : j < 2 * n ? t : j < 3 * n ? 1 : -t)
      positions.push(x, relief(id, x, z), z)
      if (i > 0) {
        const a = (i - 1) * width + j, b = (i - 1) * width + (j + 1) % width
        faces.push(a, b, b + width, a, b + width, a + width)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setIndex(faces)
  geo.computeVertexNormals()
  const m = new T.MeshStandardMaterial({ roughness: .86 })
  m.customProgramCacheKey = () => 'uplands-' + id
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, grain)
    s.vertexShader = 'varying vec3 crest,north;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ncrest=position; north=normal;')
    s.fragmentShader = fast + '\nvarying vec3 crest,north;\n' + s.fragmentShader.replace('#include <color_fragment>', `
      vec3 summit=normalize(north);
      float ridge=fbm(crest*vec3(.09,.21,.09)),grit=fbm(crest*vec3(.64,.29,.64)),peak=smoothstep(12.,59.,crest.y);
      float face=smoothstep(.44,.75,summit.y+.55*(grit-.49)+.26*peak);
      float strata=.60+.84*grit+.31*(ridge-.5);
      diffuseColor.rgb=strata*${id === 'pines' ? 'mix(vec3(.092,.102,.124),vec3(.68,.75,.86),face)' : id === 'caldera' ? 'mix(vec3(.033,.026,.032),vec3(.123,.079,.069),face)' : 'mix(vec3(.065,.077,.085),vec3(.14,.164,.088),face)'};
      ${id === 'caldera' ? 'vec2 basin=crest.xz-vec2(50.,-154.); float vent=length(basin),fan=atan(basin.y,basin.x)*15.+8.1*ridge+grit*.8; float lava=1.-smoothstep(.0,.67,abs(sin(fan)*1.26+.47)); totalEmissiveRadiance+=vec3(3.53,.43,.028)*(lava*lava+.052)*(1.-smoothstep(11.,59.,vent));' : ''}`)
      .replace('#include <normal_fragment_maps>', 'normal=bump(-vViewPosition,normal,grit,.85,faceDirection);')
  }
  const mesh = new T.Mesh(geo, m)
  mesh.name = 'Watershed'
  return mesh
}

function water({ veil, clock }) {
  const g = new T.PlaneGeometry(640, 640).rotateX(-Math.PI / 2)
  const m = new T.ShaderMaterial({
    uniforms: { ...grain, clock, ray: { value: veil.dir } },
    vertexShader: 'varying vec3 at; void main(){at=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);}',
    fragmentShader: fast + `
      varying vec3 at;
      uniform vec3 ray;
      uniform float clock;
      void main(){
        vec2 p=at.xz;
        float t=clock*.59,chop=fbm(vec3(p*vec2(.35,.68),t*.42));
        float swell=fbm(vec3(p*vec2(.056,.083),t*.32));
        float a=sin(.49*p.y+.14*p.x-chop*3.+t*1.6+swell*13.);
        float b=sin(.93*p.y-.31*p.x+chop*5.-t*1.3+swell*8.);
        float fine=fbm(vec3(p*vec2(.7,2.1),t));
        vec3 n=normalize(vec3(.07*a-.14*b+.42*(fine-.5),1.,.13*b+.53*(chop-.5)));
        vec3 out_=normalize(cameraPosition-at);
        float glint=pow(max(0.,dot(reflect(-out_,n),ray)),64.);
        float foam=smoothstep(1.38,1.75,a*.6+b*.6+fine);
        vec3 salt=mix(vec3(.015,.065,.087),vec3(.19,.33,.41),pow(1.-max(0.,dot(out_,n)),4.));
        gl_FragColor=vec4(salt+foam*.38+vec3(2.8,1.55,.7)*glint,1.);
      }`
  })
  const mesh = new T.Mesh(g, m)
  mesh.name = 'Tide'
  mesh.position.y = -1.55
  return mesh
}

export function horizon(ctx) {
  const sky = atmosphere(ctx)
  ctx.root.add(sky, uplands(ctx))
  if (ctx.id === 'shoals') ctx.root.add(water(ctx))
  return sky
}
