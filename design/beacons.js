// The objective layer uses the same coordinates, statuses and trigger radii as
// the expedition. Only the five marked stone posts occupy the walking plane.
import * as T from 'three'
import { castBeacon } from './beacon-art.js'
import { fieldRules, gunshipAt, keelAt } from './fronts.js'
import { keepLit } from './flares.js'
import { fast, grain, parting } from './surface.js'

const PI = Math.PI, TAU = 2 * PI, clamp = x => Math.min(1, Math.max(0, x))
const smooth = u => { const x = clamp(u); return x * x * (3 - 2 * x) }
const pale = new T.Color(1.20, .78, .32), amber = new T.Color(1.44, .36, .06)
const sea = new T.Color(.064, 1.18, .866), frost = new T.Color(.36, .82, 1.26)
const spark = new T.Color(1.15, 1.09, .73), purple = new T.Color(.77, .37, 1.43)
const postKinds = ['relay', 'hunt', 'convoy', 'choir', 'forge']

// One instanced batch for the entire front, including the extraction.
// Six curved strips mark a circumference without shading its entire interior.
const SHAFT = 0, GLINT = 1, RIM = 2, DIAL = 3, THREAD = 4, HELIX = 5, CINDER = 6, SMOKE = 7
const vary = `varying vec2 p; varying vec4 paint,shape; varying float kind,phase,nearby;
  uniform float clock;
`
const vertexShader = vary + `
  attribute vec4 origin, hue, size_, path_;
  uniform vec3 posts[5];
  void main(){
    vec3 at=origin.xyz;
    kind=origin.w; phase=path_.w; p=position.xy;
    shape=size_; paint=hue;
    float w=shape.x, h=shape.y, a=shape.z, t=p.x*.5+.5;
    vec3 eye=cameraPosition-at;
    vec3 right=vec3(eye.z,0.,-eye.x)/max(.001,length(eye.xz));
    if(kind<.5 || kind>6.5){
      // A shaft of air standing upright, whatever the camera pitch.
      at+=right*p.x*w; at.y+=h*(.5+.5*p.y);
    } else if(kind<1.5){
      at+=vec3(vec4(mat2(cos(a),sin(a),-sin(a),cos(a))*(p*shape.xy),0.,0.)*viewMatrix);
    } else if(kind<2.5){
      a+=t*1.0471975512;
      at.xz+=vec2(sin(a),cos(a))*(w+h*p.y); p.x=a/6.283185307;
    } else if(kind<3.5){
      at.xz+=p*w;
    } else if(kind<4.5){
      vec3 direction=path_.xyz;
      at+=direction*t;
      at.y+=sin(t*3.141593)*h;
      direction.y+=3.141593*h*cos(t*3.141593);
      vec3 side=cross(direction,eye);
      at+=side*(p.y*w/max(.001,length(side)));
    } else if(kind<5.5){
      // A strand curling up from the floor into the turning wheels.
      float curve=a+t*shape.w;
      at.y+=t*h;
      at.xz+=vec2(sin(curve),cos(curve))*(w*(1.-.92*t)+p.y*phase);
    } else {
      vec3 tail=path_.xyz, side=cross(tail,eye);
      at+=tail*t+side*(p.y*w/max(.001,length(side)));
    }
    vec4 here=viewMatrix*vec4(at,1.);
    nearby=smoothstep(.75,2.8,-here.z);
    // Hide the glare along with its post when the shoulder camera
    // passes behind one. Leave the pad and the foot of its arc visible.
    bool thread=kind>3.5 && kind<4.5;
    if(kind<1.5 || thread || kind>6.5){
      vec2 foot=thread ? origin.xz+path_.xz : origin.xz;
      for(int i=0;i<5;i++) if(posts[i].z>0. && distance(posts[i].xy,foot)<1.7)
        nearby*=1.-posts[i].z*(thread?smoothstep(.04,.4,t):1.);
    }
    gl_Position=projectionMatrix*here;
  }`

const fragmentShader = vary + fast + `
  float line(float d,float w){
    float px=min(.048,.64*fwidth(d))+.001;
    return 1.-smoothstep(w-px,w+px,abs(d));
  }
  void main(){
    vec3 c=paint.rgb, col=vec3(0.);
    float u=p.x*.5+.5, h=p.y*.5+.5, y=abs(p.y), alpha=0., seed=shape.w;
    if(kind<.5){
      // Long ribbons of dust in the light. Break up the outer fringe
      // while keeping the hot narrow core visible against a bright sky.
      float m=n31(vec3(p.x*3.,h*11.-clock*.5,seed));
      float drift=sin(h*13.+seed+clock*.42)*.052;
      float x=abs(p.x-drift*h);
      float fringe=pow(.5+.5*sin(p.x*63.+h*4.+m*6.),4.);
      float light=exp(-x*52.)*1.7+exp(-x*13.)*.48+exp(-x*3.4)*(.18+fringe*.27)*m;
      float fade=smoothstep(0.,.07,h)*(1.-smoothstep(.04,1.,h));
      col=c*light*fade;
    } else if(kind<1.5){
      float r=length(p), star=exp(-abs(p.x)*64.)+exp(-y*64.);
      col=c*(1.72*exp(-r*6.)+star*pow(max(0.,1.-r),2.)*phase);
    } else if(kind<2.5){
      float d=abs(fract(p.x*seed+.5)-.5);
      float tick=line(d,.037), gold=step(p.x,phase);
      float rail=line(p.y,.048)+.44*line(p.y+.34,.032);
      float marks=tick*(1.-smoothstep(.22,.68,y));
      float dot_=line(abs(p.y)+d*3.-.48,.061);
      float count=gold*line(p.y-.22,.122);
      col=c*(rail+.86*marks+.42*dot_+1.3*count+.40*exp(-y*4.));
      alpha=.38*(1.-smoothstep(.31,.75,y));
    } else if(kind<3.5){
      // A worn, inlaid dial underfoot. There is no raised lip to snag a
      // foot. The large dial lights the next tooth as the lift winds up.
      float r=length(p);
      if(r>1.) discard;
      float a=atan(p.x,p.y+.00001)/6.2831853+.5;
      float fret=abs(fract(a*12.+.5)-.5);
      float tooth=abs(fract(a*60.+.5)-.5);
      float earth=n31(vec3(p*6.,.6)), grit=n31(vec3(p*74.,3.));
      float rim=line(r-.939,.012)+.67*line(r-.786,.009);
      float bit=line(tooth,.055)*line(r-.866,.045);
      float rose=line(abs(r-.613)+fret*.59-.269,.009);
      float seam=line(r-.404,.018)+line(r-.35,.008);
      float pointer=line(abs(p.x)+abs(p.y)*.63-.172,.024)+line(r-.084,.017);
      float locks=step(.01,phase)*line(r-.832,.019)*step(a,phase);
      float pulse=exp(-abs(r-fract(clock*.31)) * 22.);
      float ink=rim+bit*.56+.77*rose+seam+.92*pointer;
      float disk=1.-smoothstep(.94,.997,r);
      alpha=disk*(.88-.19*grit);
      vec3 stone=vec3(.025,.03,.044)*(.41+earth+.62*grit);
      col=stone*alpha+disk*c*(ink*(.28+.61*grit)+locks*1.65+pulse*.14+.034);
    } else if(kind<4.5){
      float wave=p.y-.16*sin(u*19.+clock*2.+seed);
      float core=exp(-abs(wave)*19.);
      float wire=exp(-abs(wave-.32*sin(u*36.-clock*3.))*25.);
      float stream=pow(.5+.5*cos((u*4.-clock*phase)*6.283185),6.);
      col=c*(.48*exp(-y*3.)+core*.81+wire*.45+stream*(core+wire));
    } else if(kind<5.5){
      float filament=exp(-abs(p.y-.31*sin(u*13.+clock*3.))*26.);
      float stream=pow(.5+.5*cos(u*21.-clock*4.8),6.);
      col=c*(.74*exp(-y*3.2)+exp(-y*24.)+filament*(.41+stream))*sin(u*3.141593);
    } else if(kind<6.5){
      col=c*exp(-y*4.3)*sin(3.141593*u)*(.26+2.*u);
    } else {
      float a=n31(vec3(p.x*5.,p.y*3.-.49*clock,seed));
      float b=n31(vec3(p.x*8.,p.y*7.-.72*clock,seed+7.));
      float d=abs(p.x-.22*sin(h*4.+clock*.16)*h)+.52*(.55-a)+.19*(.5-b);
      alpha=(1.-smoothstep(.02,.26+h*.55,d))*smoothstep(0.,.08,h)*(1.-smoothstep(.15,1.,h))*.67;
      col=vec3(.053,.052,.057)*alpha*(.64+a)+c*alpha*(.16+b)*exp(-h*8.);
    }
    float power=paint.a*nearby;
    if(power*max(max(col.r,col.g),max(col.b,alpha))<.002) discard;
    gl_FragColor=vec4(col*power,min(.98,alpha*power));
  }`

const LIMIT = 512
function lights(root) {
  const plane = new T.PlaneGeometry(2, 2, 14, 1)
  const g = new T.InstancedBufferGeometry()
  g.index = plane.index; g.setAttribute('position', plane.attributes.position)
  function lane(name) {
    const a = new T.InstancedBufferAttribute(new Float32Array(4 * LIMIT), 4).setUsage(T.DynamicDrawUsage)
    g.setAttribute(name, a); return a
  }
  const origin = lane('origin'), size = lane('size_'), dye = lane('hue'), path = lane('path_')
  const clock = { value: 0 }
  const material = new T.ShaderMaterial({
    uniforms: { clock, posts: parting.posts, ...grain }, vertexShader, fragmentShader,
    side: T.DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false,
    blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor
  })
  const mesh = new T.Mesh(g, material)
  mesh.name = 'Signals'; mesh.frustumCulled = false; mesh.renderOrder = 2
  root.add(mesh)
  g.instanceCount = 0
  let n = 0
  function add(kind, x, y, z, hue, energy, width, height, turn = 0, seed = 0, phase = 0, dx = 0, dy = 0, dz = 0) {
    if (n >= LIMIT || energy <= .002) return
    origin.setXYZW(n, x, y, z, kind)
    size.setXYZW(n, width, height, turn, seed)
    dye.setXYZW(n, hue.r, hue.g, hue.b, energy)
    path.setXYZW(n++, dx, dy, dz, phase)
  }
  function rim(x, y, z, hue, energy, r, width, ticks, progress = 0) {
    for (let i = 0; i < 6; i++) add(RIM, x, y, z, hue, energy, r, width, i * PI / 3, ticks, progress)
  }
  return {
    add, rim,
    begin(t) { n = 0; clock.value = t },
    flush() {
      g.instanceCount = n
      for (const a of [origin, size, dye, path]) {
        a.clearUpdateRanges()
        if (n) { a.addUpdateRange(0, n * 4); a.needsUpdate = true }
      }
    },
    dispose() { g.dispose(); material.dispose() }
  }
}

export function createBeacons() {
  const root = new T.Group()
  root.name = 'Field instruments'
  root.visible = false
  const posts = Object.fromEntries(postKinds.map(k => [k, castBeacon(k)]))
  const lift = castBeacon('lift'), cache = castBeacon('cache', 4)
  const tender = castBeacon('tender'), keel = castBeacon('keel')
  const instruments = [...Object.values(posts), lift, cache, tender, keel]
  for (const instrument of instruments) root.add(instrument.body)
  const light = lights(root), { add, rim } = light
  const cargo = new T.Object3D(), shots = new Map()
  let field, times = new WeakMap(), now = 0, wind = 0, dim = 1, player, boons = 0, bonus = -2
  function clear() {
    root.visible = false; field = player = null; bonus = -2; shots.clear()
    times = new WeakMap()
    light.begin(0); light.flush()
  }
  // Reading the field, rather than consuming one-shot events, also makes
  // the first rendered frame of an already secured site show the right state.
  function changed(o, value) {
    let mark = times.get(o)
    if (!mark) { mark = { value, time: -100 }; times.set(o, mark) }
    else if (mark.value !== value) { mark.value = value; mark.time = now }
    return now - mark.time
  }
  const distance = o => Math.hypot(o.x - player.x, o.z - player.z)
  function flare(x, y, z, hue, power, size) {
    add(GLINT, x, y, z, hue, power, size, size * .66, 0, 0, 1.1)
  }
  function scatter(x, y, z, age, hue, count, reach) {
    if (age >= 1.25) return
    for (let i = 0; i < count; i++) {
      const t = age - (i % 4) * .031
      if (t < 0) continue
      const a = i * 2.39996, k = .35 + .65 * ((i * .792) % 1), v = reach * k
      const dx = Math.cos(a) * v, dz = Math.sin(a) * v, vy = 2.4 + 6.9 * ((i * .268) % 1)
      const height = y + t * (vy - 8.8 * t)
      if (height < .03) continue
      const power = 2.4 * clamp(1.25 - age) * dim
      add(CINDER, x + t * dx, height, z + t * dz, i % 3 ? hue : spark, power, .049, 0, 0, 0, 0, dx * .043, (vy - 17.6 * t) * .043, dz * .043)
    }
  }
  function success(x, z, hue, age, r) {
    if (age >= .96) return
    const u = age / .96
    rim(x, .07, z, hue, 1.41 * dim * (1 - u), 1 + r * (2 * u - u * u), .37, 24)
    add(SHAFT, x, .13, z, hue, 1.2 * (1 - u) * dim, 3.5 * (1 - u), 5 + u * 22)
    scatter(x, .31, z, age, hue, 19, 6)
  }
  function pad(site, o, y, live, cleared) {
    const age = changed(o, !!o.lit)
    const hue = o.lit ? sea : live ? amber : pale, progress = o.lit ? 1 : o.progress ?? 0
    const power = cleared ? .35 : live ? 1.13 : .71
    add(DIAL, o.x, .042, o.z, hue, power, fieldRules.pad, 0, 0, 0, progress)
    rim(o.x, .054, o.z, hue, power, fieldRules.pad, .29, 24, progress)
    if (!cleared) {
      // An empty pad is fed by the instrument. The current reverses as
      // soon as the player lights it, bringing the captured energy home.
      add(THREAD, o.x, .14, o.z, hue, power * .81, .15, .89, 0, o.x, o.lit ? 1.9 : -.72, site.x - o.x, y - .14, site.z - 4 - o.z)
      add(SHAFT, o.x, .09, o.z, hue, .67, 1.87, 2.91)
      if (distance(o) < 10) keepLit(o.x, .55, o.z, hue, 6.8 * power, 4.3)
    }
    if (o.lit) success(o.x, o.z, sea, age, fieldRules.pad)
  }
  function post(o) {
    const art = posts[o.kind], { body, lantern: y } = art, x = o.x, z = o.z - 4
    const age = changed(o, o.status), span = distance(o)
    const active = o.status === 'active', secured = o.status === 'cleared'
    const color = secured ? sea : active ? amber : pale
    const focus = field.pin === o.id || field.waypoint === o
    const pulse = Math.exp(-age * 3) * dim
    const raised = secured ? smooth(age / .68) : 0
    const power = (active ? 1.51 : secured ? .71 : 1.07) + pulse * 2.7
    body.visible = true; body.position.set(x, 0, z)
    body.rotation.y = Math.atan2(-x, Math.max(33, 78 - z)) * .48
    art.pose(field.id, wind, color, power, raised, active ? 1 : 0, pulse)
    // The distant plume shortens once a post has been taken. Close up,
    // leave the centre clear so a swing can be read against the banner.
    const tall = secured ? 6 : active ? 32 : focus ? 30 : 22
    const gain = (active || focus ? 1.12 : secured ? .46 : .85) * (.68 + .45 * smooth(span / 48))
    add(SHAFT, x, y - .64, z, color, gain, 1.44 + .017 * span, tall, 0, x + z)
    flare(x, y, z, color, .56 + pulse, 1.87 + span * .023)
    if (span < 18) keepLit(x, 3.55, z + .27, color, power * 10, 7.4)
    if (o.kind === 'forge') {
      for (let i = -2; i <= 2; i++) {
        const dx = i * .81, a = body.rotation.y
        add(SMOKE, x + dx * Math.cos(a), y - Math.abs(i) * .66 - .21, z - dx * Math.sin(a), color, secured ? .4 : .92, i ? 1.14 : 1.75, i ? 5 : 8, 0, i * 4)
      }
    }
    if (secured) {
      success(x, z, sea, age, 10.2)
      scatter(x, y, z, age, spark, 21, 6)
    } else if (span < 33 && (!field.active || active)) {
      rim(o.x, .058, o.z, color, active ? .46 : .6, fieldRules.approach, .31, 60)
    }
    if (span < 37) for (const p of o.pads ?? []) pad(o, p, y, active, secured)
    if (active && o.kind === 'convoy' && player.goal?.type === 'hold' && player.goal.r === 3.2) {
      const r = player.goal.r
      add(DIAL, o.x, .042, o.z, sea, .88, r, 0)
      rim(o.x, .057, o.z, sea, .93, r, .32, 24)
      add(SHAFT, o.x, .09, o.z, sea, .72, 1.96, 4.8)
    }
  }

  function cargoHold(list) {
    const mesh = cache.body
    cache.pose(field.id, wind, purple, 1.42, 0, 0, 0)
    mesh.count = 0
    for (const o of list) {
      const age = changed(o, !!o.taken)
      if (o.taken && age >= 1.25) continue
      const t = wind * 1.36 + o.z, size = o.taken ? 1 - smooth(age / .42) : 1
      const x = player.x + (o.x - player.x) * size, z = player.z + (o.z - player.z) * size
      const y = 1.32 + Math.sin(t * 1.85) * .117 + (1 - size) * .4
      if (size > .001) {
        cargo.position.set(x, y, z); cargo.rotation.set(.126, t + (1 - size) * 5, -.11)
        cargo.scale.setScalar(size); cargo.updateMatrix()
        mesh.setMatrixAt(mesh.count++, cargo.matrix)
        add(SHAFT, x, .06, z, purple, .78 * size, 1.35, 9.42)
        rim(x, .073, z, purple, .79 * size, fieldRules.cache, .21, 18)
        flare(x, y, z, purple, .97 * size, 1.39)
        if (distance(o) < 9) keepLit(x, y, z, purple, 5.6 * size, 4.2)
      }
      if (o.taken) {
        success(o.x, o.z, purple, age, 2.9)
        flare(x, y, z, spark, 1.16 * (1 - age) * dim, 1.09)
      }
    }
    mesh.visible = mesh.count > 0
    if (mesh.visible) mesh.instanceMatrix.needsUpdate = true
  }
  function extraction(o) {
    const { x, z, open, hot } = o, r = fieldRules.extraction, span = distance(o)
    const age = changed(o, !!open)
    const k = open ? smooth(age / .97) : 0, p = clamp(o.progress ?? 0)
    const color = hot ? frost : open ? sea : pale
    const power = hot ? 1.4 + p * .51 : open ? 1.25 : .23
    const { body, lantern: y } = lift
    body.visible = true; body.position.set(x, 0, z)
    body.rotation.y = Math.atan2(-x, 68 - z)
    lift.pose(field.id, wind, color, power, k, p, 0)
    if (open) {
      success(x, z, sea, age, r + 2.4)
      add(SHAFT, x, y - 1, z, color, power, 3.74 + .016 * span, 48)
      flare(x, y, z, color, 1.09, 3.23 + .038 * span)
    }
    if (span > 39) return
    const energy = open ? 1.02 : .28
    add(DIAL, x, .041, z, color, energy, r, 0, 0, 0, p)
    rim(x, .056, z, color, energy, r, .42, 36, p)
    if (!open) return
    keepLit(x, 1.75, z, color, 13 * power, 6.95)
    // The first strands lift from the engraved rim. Three more sweep up
    // when boarding starts, tightening as the nine seconds count down.
    const count = hot ? 6 : 3
    for (let i = 0; i < count; i++) {
      const a = i * TAU / count - wind * .54 - p * 4.7
      add(HELIX, x, .057, z, i % 2 ? sea : frost, .75 * k, r * (.98 - .24 * p), y, a, 2.4 + p, .18)
    }
    if (!hot) return
    add(SHAFT, x, .06, z, frost, (.469 + .31 * p) * dim, 3.4, y * 1.46)
    for (let i = 0; i < 29; i++) {
      const t = (i * .637 + wind * .61 + p * .37) % 1
      const a = i * 2.4 + t, d = 3.21 * (1 - t)
      add(CINDER, x + Math.cos(a) * d, .12 + t * y, z + Math.sin(a) * d, i % 2 ? frost : spark, 1.14 * Math.sin(t * PI) * dim, .041, 0, 0, 0, 0, -.09 * Math.cos(a), .42 + p * .31, -.09 * Math.sin(a))
    }
  }

  function crossing(b) {
    const { x, y, z, yaw, bank, pitch } = keelAt(b, now)
    const age = b.hitAt == null ? -1 : now - b.hitAt
    if (age >= 6) return
    const gun = b.shot && now - b.shot.start < .105
    keel.body.visible = true
    keel.body.position.set(x, y, z)
    keel.body.rotation.set(bank, yaw, pitch, 'YXZ')
    keel.pose(field.id, wind, amber, gun ? 3.1 * dim : 1, 0, 0, 0)
    if (age >= 0) {
      // Smoke hangs over the positions already flown through.
      scatter(x, y+1, z, age, amber, 30, 15)
      for (const side of [-1, 1]) {
        const ignition = age - (side === 1 ? .55 : .18)
        if (ignition < 0) continue
        const dx = x + 5 * side * Math.cos(yaw), dz = z - 5 * side * Math.sin(yaw)
        scatter(dx, y + 3.5, dz, ignition, amber, 16, 12)
        const fire = dim * (1.15 + .4 * Math.sin(wind * 16 + side))
        flare(dx, y + 3, dz, amber, fire + dim * Math.max(0, 2.6 - ignition * 7), 5.7)
        add(SHAFT, dx, y + 1, dz, amber, fire, 2.7, 4.8)
      }
      for (let i = 0; i < 7 && i * .22 < age; i++) {
        const past = keelAt(b, now - i * .22)
        add(SMOKE, past.x, past.y + 3 + i * .62, past.z, amber, dim * (1 - i * .11), 3, 8, 0, i*6)
      }
      flare(x, y+2, z, amber, dim * (1.6 + Math.max(0, 3 - 5*age)), 8)
      return
    }
    flare(x, y, z, amber, gun ? 4 * dim : 1, gun ? 7 : 1.44)
    if (b.blast && now - b.blast.at < 1.25) scatter(b.blast.x, .2, b.blast.z, now - b.blast.at, amber, 20, 7)
    const ray = b.shot || b.returning
    if (!ray) return
    const { from, start, due } = ray, target = ray.to ?? ray
    const life = due - start, t = clamp((now - start) / life)
    const hue = b.returning ? sea : pale
    if (b.shot) {
      rim(ray.x, .115, ray.z, amber, 1.43 * dim, ray.r, .29, 32)
      rim(ray.x, .13, ray.z, pale, 1.8 * dim, .22 + (ray.r - .22) * (1-t), .21, 8)
      if (due - now < .33) flare(ray.x, .54, ray.z, pale, .92 * dim, 3.4)
    }
    // Match the projectile and its tail to the shot clock in both directions.
    const dx = target.x - from.x, dz = target.z - from.z
    const height = u => from.y * (1-u) + target.y * u + 4.905 * u * (1-u) * life * life
    const px = from.x + t*dx, py = height(t), pz = from.z + t*dz
    flare(px, py, pz, hue, 2.6 * dim, 1.95)
    for (let i = 0; i < 6; i++) {
      const u = t - i * .032
      if (u <= 0) break
      const step = Math.min(u, .032)
      add(CINDER, from.x+u*dx, height(u), from.z+u*dz, hue, dim*(2.5-i*.35), .22 - i*.021,
        0, 0, 0, 0, dx*step, height(u)-height(u-step), dz*step)
    }
    if (py < 6) keepLit(px, py, pz, hue, 22*dim, 6)
  }

  // The bombardment always arrives on the simulator's impact beat. A shot
  // leaves the active list on impact, so keep its last point for the sparks.
  function fleet(strikes) {
    const ship = field.deployment?.ship
    const tint = ship === 'pines' ? frost : ship === 'shoals' ? sea : ship === 'caldera' ? amber : pale
    if (field.deployment) {
      const { x, y, z, yaw, bank, pitch } = gunshipAt(now)
      const gun = strikes.some(o => Math.abs((1-o.k)*o.life - .88) < .065)
      tender.body.visible = true
      tender.body.position.set(x, y, z)
      tender.body.rotation.set(bank, yaw, pitch, 'YXZ')
      tender.pose(field.id, wind, tint, gun ? 2.2*dim : 1.06, ship === 'pines' ? 1 : ship === 'shoals' ? .68 : 0, .28, 0)
      flare(x, y, z, tint, gun ? 3.4*dim : .78, gun ? 7.2 : 1.68)
      if (gun) keepLit(x, y - .15, z, tint, 32*dim, 7)
    }
    for (const o of strikes) {
      if (!shots.has(o)) shots.set(o, null)
      const left = (1 - o.k) * o.life
      const flight = o.from ? .88 : .4
      if (left > flight) continue
      const from = o.from ?? gunshipAt(now + left - flight)
      // Sample the same parabola for the nose and both streaks. The
      // origin stays fixed while the tender flies on after the shot.
      const dx = (from.x - o.x) / flight, dz = (from.z - o.z) / flight
      const height = t => .15 + (from.y - .15) * t / flight + 4.905 * t * (flight - t)
      const x = o.x + dx * left, z = o.z + dz * left, y = height(left)
      const power = 1.45 * dim * smooth((flight - left) * 13)
      const trail = (age, hue, size) => {
        const t = Math.min(age, flight - left), h = height(left + t)
        if (t > .001) add(CINDER, x + dx*t, h, z + dz*t, hue, power, size, 0, 0, 0, 0, -dx*t, y-h, -dz*t)
      }
      trail(.186, tint, .21)
      trail(.109, spark, .106)
      flare(x, y, z, tint, power * 1.48, 1.26)
      if (left < .11) keepLit(x, y, z, tint, 12 * power, 6)
    }
    for (const [o, at] of shots) if (!strikes.includes(o)) {
      if (at === null) shots.set(o, now)
      const age = now - (at ?? now)
      if (age >= 1.25) { shots.delete(o); continue }
      scatter(o.x, .29, o.z, age, tint, 22, 9.8)
      flare(o.x, .52, o.z, tint, 1.8 * dim * clamp(1 - age * 3), o.r)
    }
  }
  function update(state, calm = false) {
    if (!state?.field) {
      if (field) clear()
      return
    }
    const t = state.clock
    if (state.field !== field || t < now) {
      clear(); field = state.field
      boons = state.boons?.length ?? 0
    }
    player = state; now = t; dim = calm ? .34 : 1
    wind = calm ? t * .42 : t
    root.visible = true
    light.begin(wind)
    for (const art of instruments) art.body.visible = false
    if (field.blockade) crossing(field.blockade)
    for (const site of field.sites) post(site)
    extraction(field.exit)
    cargoHold(field.caches)
    fleet(field.strikes ?? [])
    const total = state.boons?.length ?? 0
    if (total > boons) bonus = now
    boons = total
    if (now - bonus < 1.25) {
      const age = now - bonus
      scatter(state.x, .15, state.z, age, pale, 18, 2.7)
      rim(state.x, .05 + age * 2.67, state.z, pale, clamp(1 - age) * dim, 1.36, .22, 12)
    }
    light.flush()
  }
  function dispose() {
    clear(); light.dispose()
    for (const instrument of instruments) instrument.dispose()
  }
  return { root, update, clear, dispose }
}
