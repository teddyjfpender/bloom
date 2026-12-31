// The room salute is laid over the moving suit after locomotion and the
// springs have run. The normal two-bone solver then seats both gauntlets
// and both boots. It never enters attack timing or hit detection.
export const plantTime = .53
const duration = 1.35, freeTime = .91
const clamp = u => Math.max(0, Math.min(1, u))
const curve = (t, a, b) => { const u = clamp((t - a) / (b - a)); return u * u * (3 - 2 * u) }
const mix = (a, b, k) => a + (b - a) * k

function grip(doc) {
  const { weapon } = doc.kit
  const fist = weapon === 'fist', glaive = weapon === 'glaive'
  // The long glaive rakes farther forward. The furnace fist goes down
  // on its knuckles, with the shoulder above it and the legs deeply bent.
  const long = glaive ? clamp((doc.blade.length - 1.45) / .6) : 0
  return {
    fist, long, x: fist ? .991 : .945 - .094 * long, z: fist ? -.906 : -1.047 + .192 * long,
    pitch: fist ? -1.434 : -1.4 + .155 * long, yaw: fist ? -.09 : -.41, roll: fist ? 0 : .14
  }
}

// Nominal centre of the edge for the impact sound and dust, in metres
// relative to the suit. The forged surface itself sets the resting height.
export function victoryPoint(doc) {
  const g = grip(doc), scale = doc.body.height / 2.34
  const reach = (g.fist ? .44 * doc.blade.width / .3 : doc.blade.length) * Math.cos(g.pitch)
  const hook = doc.kit.weapon === 'glaive' ? .26 * doc.blade.width : 0
  return { x: scale * (g.x - Math.sin(g.yaw) * (reach - hook)), z: scale * (g.z - Math.cos(g.yaw) * (reach - hook)) }
}

// Once per casting, measure the farthest metal in the direction of the
// floor. A Stoker's knuckles end well short of the nominal trail tip.
// The blade joint uses YXZ. Yaw cannot change how far down a point is.
const heights = new WeakMap()
function support(doc, g, blade) {
  if (heights.has(blade)) return heights.get(blade)
  let depth = 0
  const x = -Math.cos(g.pitch) * Math.sin(g.roll)
  const y = -Math.cos(g.pitch) * Math.cos(g.roll), z = Math.sin(g.pitch)
  for (const mesh of blade?.children ?? []) {
    const p = mesh.geometry?.attributes.position
    if (!p) continue
    for (let i = 0; i < p.count; i++) depth = Math.max(depth, x * p.getX(i) + y * p.getY(i) + z * p.getZ(i))
  }
  if (depth > 0) { heights.set(blade, depth); return depth }
  return g.fist ? .44 * doc.blade.width / .3 : -z * doc.blade.length
}

export function victoryPose(base, state, doc, blade) {
  const v = state.victory
  if (!v || v.age <= 0 || v.age >= v.duration || v.weight === 0) return base
  const t = duration * v.age / v.duration
  const g = grip(doc), { fist, long } = g, floor = support(doc, g, blade)
  const q = { ...base }, weight = clamp(v.weight ?? 1)
  const rise = curve(t, 0, .31), relax = curve(t, .98, duration)
  const arm = weight * rise * (1 - relax)
  const set = (key, value, share = arm) => { q[key] = mix(base[key] ?? 0, value, share) }

  // Load the back leg, open the chest, then send the shoulder down just
  // before the grip. The feet retain the locations planted by the stride.
  const draw = curve(t, 0, .116) * (1 - curve(t, .116, .32))
  const bend = curve(t, .266, fist ? .551 : .574)
  const hold = bend * (1 - curve(t, .905, 1.166))
  const shock = curve(t, .491, .596) * (1 - curve(t, .596, .78))
  const tighten = curve(t, .75, .874) * (1 - curve(t, .874, .987))
  const body = weight * curve(t, 0, .184) * (1 - curve(t, 1.045, duration))
  set('px', -.046 + (fist ? .107 : .147) * hold - .016 * tighten, body)
  set('py', 1.023 - .055 * draw - (fist ? .332 : .142 - .046 * long) * hold - (fist ? .024 : .054) * shock - .027 * tighten, body)
  set('pz', .029 - (fist ? .076 : .105) * hold, body)
  set('pyaw', -.147 + .214 * hold, body)
  set('ppitch', -.031 - .075 * hold, body)
  set('proll', .022 - .056 * hold, body)
  set('syaw', -.057 + (fist ? .177 : .304) * hold, body)
  set('spitch', -.007 - (fist ? .514 : .228 - .077 * long) * hold - (fist ? .022 : .063) * shock, body)
  set('sroll', .107 - (fist ? .410 : .186 - .108 * long) * hold - .036 * shock, body)
  set('hyaw', -.119 + .224 * hold, body)
  set('hpitch', .067 + (fist ? .23 : -.052) * hold - .117 * shock + .14 * tighten, body)

  // Accelerate into a hard stop. While the grip is planted the body
  // settles over it, then pulls straight up before swinging the tool clear.
  const liftAt = fist ? .30 : .333
  const down = clamp((t - liftAt) / (plantTime - liftAt)) ** 2
  const drive = curve(t, .294, plantTime)
  const pry = curve(t, freeTime, 1.079)
  const high = fist ? 1.975 : 2.216 + .085 * long
  const aside = curve(t, 0, .183) * (1 - curve(t, .19, .327)) + curve(t, 1.036, 1.171) * (1 - curve(t, 1.174, duration))
  const arc = curve(t, .305, .442) * (1 - curve(t, .479, plantTime)) + curve(t, freeTime, .999) * (1 - curve(t, 1.021, 1.137))
  set('bx', mix(fist ? 1.052 : .93 - .028 * long, g.x, drive) + (fist ? .201 : .028) * arc)
  q.bx += (fist ? .087 : .164 - .017 * long) * aside * weight
  set('by', mix(high, floor, down) + (fist ? 1.113 : .409 - .112 * long) * pry)
  set('bz', mix(-.324, g.z, drive) + .305 * pry - (fist ? .107 : 0) * arc)
  q.bz += .066 * aside * weight
  if (fist) {
    // Keep the open end of the piston cuff on the forearm through
    // the lift. Turn the four knuckles down just before impact.
    const brace = curve(t, .373, plantTime) * (1 - curve(t, freeTime, 1.053))
    const curl = weight * curve(t, 0, .164) * (1 - curve(t, 1.162, duration))
    set('bpitch', mix(.221 - .45 * pry, g.pitch, brace), curl)
    set('byaw', mix(-.57 + .425 * aside, g.yaw, brace), curl)
  } else {
    set('bpitch', mix(-.905, g.pitch, curve(t, .274, .513)), weight * curve(t, .049, .329) * (1 - curve(t, .95, duration)))
    set('byaw', mix(-.29, g.yaw, drive))
    q.byaw += .387 * aside * weight
  }
  set('broll', mix(.397, g.roll, drive))
  set('gx', -.867 - .075 * hold)
  set('gy', 1.285 - .223 * hold - .074 * shock)
  set('gz', -.61 + .245 * hold)
  set('gpitch', -.104 - .203 * hold)
  set('gyaw', .211 + .22 * hold)
  // The shoulder lames slide on their mount as the cuff rises past them.
  q.salute = body
  set('heat', .55 + .36 * shock)
  const yaw = (v.yaw ?? 0) - (state.yaw ?? 0)
  set('rootYaw', Math.atan2(Math.sin(yaw), Math.cos(yaw)), body)
  return q
}
