// The marches. The Blood simulation, map and renderer share a single plan in
// fronts.js. The marching surface is always at y=0, including shoals and ice.
import * as T from 'three'
import { createLookout } from './lookout.js'
import { keepLit } from './flares.js'
import { bask } from './glow.js'
import { fast, grain, parting } from './surface.js'
import { daylight, horizon } from './horizon.js'
import { weather } from './weather.js'
import { wilderness } from './wilderness.js'

// Wheel ruts linking the sites, interrupted in places by shallows or scree.
// A quarter-metre plan is enough to guide the paint and the placement of
// individual plants. No loop over the obstacles in the fragment shader.
const paths = {
  shoals: [
    [[0,86],[0,68],[0,50],[3,34],[3,18],[-6,3],[-2,-19],[0,-32],[1,-57],[-31,-62],[-38,-43]],
    [[0,50],[-14,47],[-28,39],[-49,18],[-50,-15],[-38,-43],[-18,-32],[0,-32],[14,-26],[26,-53],[38,-52],[54,-26],[46,11],[30,30],[16,39],[0,50]],
    [[-49,18],[-27,22],[-8,19],[3,18],[31,4],[46,11]]
  ],
  caldera: [
    [[0,86],[0,68],[0,49],[-6,34],[-7,17],[4,3],[0,-19],[3,-39],[21,-41],[25,-72]],
    [[0,49],[-11,32],[-32,28],[-48,30],[-63,15],[-61,-7],[-46,-23],[-43,-42],[-27,-61],[-6,-57],[21,-41],[33,-26],[36,2],[50,21],[33,31],[15,38],[0,49]],
    [[-61,-7],[-38,-3],[-26,4],[-7,17],[21,27],[33,31]]
  ],
  pines: [
    [[-7,86],[0,68],[0,50],[6,28],[6,11],[4,-7],[6,-31],[5,-50],[11,-63],[23,-77]],
    [[0,50],[-11,37],[-26,22],[-45,5],[-55,-11],[-58,-30],[-30,-50],[-16,-60],[5,-50],[14,-32],[29,-34],[46,-40],[53,-24],[59,2],[43,27],[17,41],[0,50]],
    [[-45,5],[-29,11],[-9,6],[4,-7],[28,-8],[46,-6],[59,2]]
  ]
}
const cap = x => Math.max(0, Math.min(1, x))
const distance = (x, z, w, d) => Math.hypot(Math.max(0, Math.abs(x) - w), Math.max(0, Math.abs(z) - d))

export function fieldMap(front) {
  const size = 688, rate = size / 172, pixels = new Uint8Array(size * size * 4).fill(255)
  function stamp(x, z, w, d, yaw, lane, reach, field) {
    const a = Math.cos(yaw), b = Math.sin(yaw), u = w * Math.abs(a) + d * Math.abs(b) + reach, v = d * Math.abs(a) + w * Math.abs(b) + reach
    const start = p => Math.max(0, Math.floor((p + 86) * rate)), stop = p => Math.min(size, Math.ceil((p + 86) * rate))
    const left = start(x - u), right = stop(x + u), top = start(z - v), bottom = stop(z + v)
    for (let j = top; j < bottom; j++) for (let i = left; i < right; i++) {
      const dx = (i + .5) / rate - 86 - x, dz = (j + .5) / rate - 86 - z
      const p = (j * size + i) * 4 + lane
      pixels[p] = Math.min(pixels[p], Math.round(cap(field(a * dx - b * dz, a * dz + b * dx)) * 255))
    }
  }
  for (const points of paths[front.id]) {
    const route = new T.CatmullRomCurve3(points.map(([x,z]) => new T.Vector3(x, 0, z)))
    const samples = route.getSpacedPoints(Math.ceil(route.getLength() * .24))
    for (let i = 1; i < samples.length; i++) {
      const a = samples[i - 1], b = samples[i], half = a.distanceTo(b) / 2
      stamp((a.x + b.x) / 2, (a.z + b.z) / 2, half, 0, Math.atan2(a.z - b.z, b.x - a.x), 0, 6, (x, z) => distance(x, z, half, 0) / 6)
    }
  }
  for (const [x, z, rx, rz, yaw] of front.pools) {
    stamp(x, z, rx, rz, yaw, 1, 7, (u, v) => .5 + (Math.hypot(u / rx, v / rz) - 1) * Math.min(rx, rz) / 5)
  }
  for (const [x, z, w, d, yaw] of front.walls) {
    stamp(x, z, w, d, yaw, 2, 6, (u, v) => Math.pow(distance(u, v, w, d) / 6, .4))
  }
  for (const [x, z] of front.stones) stamp(x, z, 0, 0, 0, 2, 6, (u, v) => Math.sqrt(cap((Math.hypot(u, v) - 1) / 4)))
  function clear({ x, z }, r) {
    stamp(x, z, 0, 0, 0, 3, r + 1, (u, v) => Math.hypot(u, v) - r)
  }
  for (const s of front.sites) {
    clear(s, 3)
    for (const pad of s.pads ?? []) clear(pad, 2.7)
  }
  for (const c of front.caches) clear(c, 2.4)
  clear(front.exit, 5.3)
  // The upper branches reach well beyond the moving key-light shadow.
  // Stamp their tapered silhouettes on the existing contact channel.
  if (front.id === 'pines') {
    const { dir } = daylight(front.id).lighting
    function crown(x, z, h) {
      const yaw = Math.atan2(dir.x, dir.z), d = h * .57, w = h * .25
      stamp(x - dir.x * h / dir.y * .62, z - dir.z * h / dir.y * .62, w, d, yaw, 2, 0, (u, v) => {
        const offset = Math.abs(u / w), rise = v / d
        return .21 + .79 * cap((Math.hypot(offset * (1 - .58 * rise), rise) - .31) * 1.36)
      })
    }
    for (const [x,z] of front.stones.slice(front.sites.length)) crown(x,z,19)
    for (const [x,z,w,d,a] of front.walls) for (let i = -2; i <= 2; i++) {
      const q = .41 * i * Math.max(w,d), angle = a + (d > w ? Math.PI / 2 : 0)
      crown(x + q * Math.cos(angle), z - q * Math.sin(angle), 21)
    }
  }
  const texture = new T.DataTexture(pixels, size, size)
  texture.magFilter = texture.minFilter = T.LinearFilter
  texture.needsUpdate = true
  function sample(x, z, channel) {
    const i = p => Math.min(size - 1, Math.max(0, Math.floor((p + 86) * rate)))
    return pixels[4 * (i(z) * size + i(x)) + channel] / 255
  }
  return { texture, sample }
}

function underfoot({ id, field, clock, shade, wake }) {
  const m = new T.MeshStandardMaterial({ roughness: .91 })
  m.customProgramCacheKey = () => 'field-' + id
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { ...grain, survey: { value: field.texture }, shade_: shade, clock, wake })
    s.vertexShader = 'varying vec3 land;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nland=position;')
    s.fragmentShader = fast + `
      varying vec3 land; uniform sampler2D survey,shade_; uniform float clock; uniform vec3 wake[3];
      float elevation_,wet_,rough_; vec3 slope_;
      // The distance between the two nearest cellular sites vanishes
      // where crusts touch. Warp those seams in each region's own scale.
      vec2 split_(vec2 q){
        vec2 cell=floor(q),f=fract(q); float a=8.,b=8.,seed=0.;
        for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){
          vec2 g=vec2(i,j),v=cell+g;
          vec2 shift=vec2(h31(vec3(v,1.12)),h31(vec3(v,8.78)));
          vec2 d=g+.11+.78*shift-f;
          float dd=dot(d,d);
          if(dd<a){ b=a; a=dd; seed=shift.x; }else b=min(b,dd);
        }
        return vec2(sqrt(b)-sqrt(a),seed);
      }
    ` + s.fragmentShader.replace('#include <color_fragment>', `
      vec2 p=land.xz;
      vec4 field=texture2D(survey,p/172.+.5);
      float ground=fbm(land*.117), dune=fbm(land*.61+7.), shale=fbm(land*3.5), grit=n31(land*76.);
      float width_=length(fwidth(p)), soft=min(1.,width_*5.);
      float ruts=field.x*6., track=1.-smoothstep(1.18,3.1,ruts+2.8*(ground-.5)+1.85*(shale-.5));
      float wheel=1.-smoothstep(.067,.17+.12*grit+width_,abs(ruts-1.1+.16*(dune-.5)));
      float brine=(.5-field.g)*5.+.61*(dune-.5)+.27*(shale-.5);
      float tide=smoothstep(-.045,.03,brine), damp=smoothstep(-1.3,0.,brine);
      float border=max(abs(p.x),abs(p.y));
      vec3 up=vec3(0.,1.,0.);
      Leaf sand=leaf(land,up,2.,1.3),grain_=leaf(land,up,4.,.29),flake=leaf(land,up,7.,2.3);
      float rubble=smoothstep(.38,.67,.6*ground+.6*shale-.12*track);
      float tone=(.58+ground*.78)*(.46+shale*.98)*(.70+grit*.39+.18*grain_.tone+.08*flake.tone);
      vec3 stone=vec3(.11,.10,.098),bed=vec3(.15),foam=vec3(.08);
      float slick=.0;
      #ifdef SHOALS
        stone=mix(vec3(.053,.070,.075),vec3(.187,.153,.11),dune);
        bed=mix(vec3(.23,.193,.128),vec3(.078,.104,.055),smoothstep(.36,.66,ground+.15*(dune-.5)));
        foam=mix(vec3(.081,.136,.122),vec3(.012,.059,.073),smoothstep(-.17,1.13,brine))*(.58+.72*ground);
        vec3 surge=vec3(p.x*.8,p.y*3.,clock*.7);
        float ripples=fbm(surge)+.41*n31(surge*3.);
        slope_=(sand.slope*.86+grain_.slope*.56);
        float train=sin(9.2*p.y+3.7*p.x+7.4*ripples+13.*dune+clock*1.86);
        float swell=sin(5.1*p.y-2.9*p.x+1.7*train+shale*3.-clock*.91);
        float waves=.17*train+.119*swell+.87*ripples;
        vec2 drops=p*1.4+13.7;
        float phase=fract(clock*.96+h31(vec3(floor(drops),5.)));
        vec2 offset=fract(drops)-.5;
        float ring=length(offset)-phase*.37;
        float splash=(1.-smoothstep(.007,.023+width_,abs(ring)))*(1.-phase)*(1.-soft);
        if(tide>.01) for(int i=0;i<3;i++){
          float age=clock-wake[i].z;
          if(age<0.||age>1.45) continue;
          float r=length(p-wake[i].xy)-.15-sqrt(age)*1.42;
          float lip=1.-smoothstep(.014,.087+width_,abs(r+.04*(shale-.5)));
          splash+=lip*(1.-smoothstep(.14,1.45,age))*3.1;
        }
        elevation_=(.019*waves+.004*splash)*tide;
        foam+=.036*waves+.083*splash+.086*smoothstep(.89,1.17,waves);
        foam+=smoothstep(.17,.0,abs(brine-.095+.25*(ripples-.65)))*smoothstep(.43,.74,ripples)*.26;
        slick=smoothstep(.63,.68,dune+.27*(ground-.5)+.18*(shale-.5));
      #elif defined(CALDERA)
        stone=mix(vec3(.052,.043,.040),vec3(.087,.082,.096),dune);
        bed=mix(vec3(.061,.040,.041),vec3(.128,.09,.077),ground);
        foam=vec3(.025,.012,.012);
        slope_=flake.slope*.95+sand.slope;
        elevation_=.002*grit;
        float molten=0.;
        if(brine>-1.25){
          float flow=fbm(vec3(p*vec2(.83,1.26),clock*.17));
          vec2 q=vec2(p.x,p.y*1.3)+vec2(dune*.7,flow*.55)+shale*.38;
          vec2 cell=split_(q*1.82);
          float vein=1.-smoothstep(.021,.18,cell.x+.13*(shale-.53));
          float scoria=smoothstep(.46,.74,.6*flow+.41*shale+.32*(cell.y-.48));
          molten=max(vein*(.34+.66*flow),scoria)*(.86+.32*grit);
        }
        float edge=exp(-abs(brine)*6.);
        totalEmissiveRadiance+=vec3(3.81,.33,.016)*(tide*(.025+molten*molten)+edge*.24);
        totalEmissiveRadiance+=vec3(1.18,.61,.16)*pow(molten,5.)*pow(damp,3.);
        slick=.7*smoothstep(.55,.67,dune+.19*(shale-.5));
      #else
        stone=mix(vec3(.076,.063,.058),vec3(.25,.23,.22),dune);
        float snow=smoothstep(.25,.53,ground+.16*(shale-.5)+.39*(dune-.5)-.145*wheel);
        bed=mix(vec3(.089,.081,.074),vec3(.45,.54,.68),snow);
        foam=mix(vec3(.031,.074,.128),vec3(.175,.325,.42),smoothstep(.29,.69,dune+.42*(shale-.5)));
        if(brine>-.05){
          vec2 q=p*.73+.36*vec2(dune,ground)+shale*.061;
          vec2 cell=split_(q);
          float crack=1.-smoothstep(.0,.014+width_*.48,cell.x);
          float rims=(1.-smoothstep(.011,.078,cell.x))*.09;
          foam+=rims+vec3(.31,.46,.48)*crack*(.48+.53*shale);
          foam+=.24*(1.-smoothstep(.03,.76,brine))*shale;
        }
        slope_=mix(sand.slope,.24*grain_.slope,snow);
        elevation_=.001*grit;
        slick=.28*wheel;
      #endif
      // Pitched, worn slabs on the broad route. At the shoulders individual
      // stones give way to short grass, ash or drifted snow.
      vec2 row=vec2(.96,.72);
      vec2 u=p/row+vec2(.5*mod(floor(p.y/row.y),2.),0.);
      float laid=h31(vec3(floor(u),1.));
      vec2 inset=min(fract(u),1.-fract(u))*row;
      float joint=min(inset.x,inset.y)+(shale-.5)*.06;
      float stoneTop=smoothstep(.006,.054+.25*width_,joint);
      float course=smoothstep(.48,.76,track+.32*(laid-.5)+.68*(shale-.5)+.5*(dune-.5));
      #ifdef PINES
        course*=.24*(1.-snow);
      #endif
      bed=mix(bed,stone,.52*rubble*(1.-track));
      bed=mix(bed,stone*(.5+laid*.9)*mix(.55,1.17,stoneTop),course);
      bed*=tone*(1.-.23*wheel)*(.81+.19*field.b);
      bed*=1.-.34*damp;
      diffuseColor.rgb=mix(bed,foam,tide)*texture2D(shade_,p/172.+.5).r;
      #ifdef PINES
        float pine=smoothstep(.13,1.,field.b+.58*(shale-.5));
        diffuseColor.rgb*=mix(vec3(.48,.62,.76),vec3(1.),pine);
      #endif
      wet_=max(tide,slick);
      rough_=mix(.82+.11*shale,.145+.11*shale,wet_);
      #ifdef CALDERA
        wet_*=.34;
      #endif
      slope_=mix(slope_*(.41+.47*rubble),sand.slope*1.08,course)*(1.-wet_*.94);
      elevation_+=(.09*ground+.034*dune+.026*shale+.002*grit-.016*wheel+course*(.03*stoneTop+.015*laid))*(1.-wet_)*(1.-soft);
      diffuseColor.rgb*=1.-smoothstep(81.,87.,border+dune*.6)*.28;
    `)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rough_;')
      .replace('#include <normal_fragment_maps>', 'normal=bump(-vViewPosition,normal,elevation_,1.,faceDirection); normal=dent(-vViewPosition,normal,land,slope_,faceDirection);')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a=1.-.82*wet_;')
    bask(s, 'land')
  }
  m.defines = { [id.toUpperCase()]: 1 }
  const floor = new T.Mesh(new T.PlaneGeometry(172, 172).rotateX(-Math.PI / 2), m)
  floor.name = 'Causeways'
  floor.receiveShadow = true
  return floor
}

function vantage(front, actor) {
  // Tall stones can pass between player and camera. The same fade as the
  // minster's pillars thins them without pulling the lens into the suit.
  const props = front.stones.map(([x, z], id) => ({ kind: 'pillar', id, x, z }))
  const lookout = createLookout({ ...front, stones: [], props })
  const state = { turn: 0, walls: front.walls, stones: front.stones, props: props.map(({ id }) => ({ id, state: 'standing' })) }
  return {
    reach: (from, way, far, shafts = true, pad) => lookout.cast(state, from, way, far, pad, shafts),
    seat(params) { actor.set(...params.body); return lookout.seat(state, params) },
    freshEyes: () => lookout.reset(),
    part(camera, at, posts = []) {
      const hero = parting.hero.value
      let k = 0
      for (const p of posts) if (at && p[2] > .001 && k < parting.posts.value.length) parting.posts.value[k++].set(...p)
      while (k < parting.posts.value.length) parting.posts.value[k++].set(0, 0, 0)
      if (!at) return hero.set(0, 0, 0)
      hero.copy(at).applyMatrix4(camera.matrixWorldInverse)
      const d = -hero.z
      hero.set(hero.x / d, hero.y / d, d)
    }
  }
}

export function createWilds(doc, foundry, front) {
  const { id } = front, { lighting, veil } = daylight(id)
  const root = new T.Group(), field = fieldMap(front), clock = { value: 0 }, mood = { sun: 1 }
  root.name = front.name
  const white = new T.DataTexture(new Uint8Array([255]), 1, 1, T.RedFormat)
  white.needsUpdate = true
  const shade = { value: white }
  const actor = new T.Vector2(...front.start), last = actor.clone()
  const wake = { value: Array.from({ length: 3 }, () => new T.Vector3(0,0,-2)) }
  const ember = new T.Color(1.1,.165,.018)
  let stride = 0
  function crossing(t) {
    if (id === 'shoals' && last.distanceToSquared(actor) > .59) {
      if (field.sample(actor.x, actor.y, 1) < .5) wake.value[stride++ % 3].set(actor.x, actor.y, t)
      last.copy(actor)
    }
    // A point inside the nearest pool lights the body from below. Use only
    // one of the lamps shared by combat and the objectives.
    if (id !== 'caldera') return
    let best = 7, atX, atZ
    for (const [x,z,w,d,yaw] of front.pools) {
      const c = Math.cos(yaw), s = Math.sin(yaw), u = actor.x - x, v = actor.y - z
      const r = Math.hypot((c*u - s*v) / w, (c*v + s*u) / d)
      const k = Math.min(.71 / Math.max(.01, r), .86), gap = Math.hypot(u,v) * (1 - k)
      if (gap < best) { best = gap; atX = x + u*k; atZ = z + v*k }
    }
    if (best < 7) keepLit(atX, .49, atZ, ember, (16 + 1.3 * Math.sin(t * 6)) * (1 - best / 7), 7)
  }
  const ctx = { wake, chimneys: [], shade, root, front, field, foundry, id, lighting, veil, clock }
  const sky = horizon(ctx)
  root.add(underfoot(ctx))
  const district = wilderness(ctx)
  weather(ctx)
  return {
    id, root, mood, sky, lighting, veil, sunDir: veil.dir, openAir: true,
    ...vantage(front, actor),
    setShade(texture) { shade.value = texture ?? white },
    cull: district.cull,
    update(t) { clock.value = t; crossing(t) },
    dispose() {
      const resources = new Set([field.texture, white])
      root.traverse(o => {
        if (o.geometry && !o.geometry.userData.shared) resources.add(o.geometry)
        if (o.material) resources.add(o.material)
        if (o.isInstancedMesh) resources.add(o)
      })
      district.dispose()
      for (const r of resources) r.dispose()
    }
  }
}
