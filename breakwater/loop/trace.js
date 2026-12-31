// Only Watch writes this history, one call after each 60 Hz tick. No pixels,
// input, saves or wall-clock time. Keep a pose every third tick plus impacts.
import { direction } from './danger.js'

const slots = 32, windowTicks = 8 * 60, size = 192
function blank() {
  return { tick: 0, x: 0, z: 0, yaw: 0, hp: 0, open: 0, hit: null,
    id: new Uint32Array(slots), xz: new Float32Array(slots * 2), entering: new Uint8Array(slots) }
}

// Divide the bearing into eight sectors relative to the keeper at contact.
// In particular, a hit behind the left shoulder remains there across ±π.
export function side(x, z, yaw) {
  if (!x && !z) return 'Close'
  return ['Front','Front right','Right','Rear right','Behind','Rear left','Left','Front left'][Math.round(direction(x,z,yaw)*4/Math.PI)&7]
}

export function createTrace() {
  const poses = Array.from({ length:size }, blank)
  const actors = Array.from({ length:slots }, () => ({ seed:-1, id:0, entry:null, began:0, act:0 }))
  let tick, count, next, serial, down

  function clear() { count = next = 0; down = false }
  function reset() {
    clear()
    tick = serial = 0
    for (const a of actors) a.seed = -1
  }

  // A slot can be recycled and its 16-bit appearance seed can repeat.
  // An entrance always starts a fresh track, even with an identical seed.
  function actor(slot, f, entry = null) {
    const a = actors[slot]
    if (entry || f.seed !== a.seed) {
      a.id = ++serial
      a.seed = f.seed
      a.entry = entry
      a.began = a.act = 0
    }
    return a
  }

  function blow(s, e) {
    const slot = e.who
    const f = s.foes[slot]
    const a = f && e.a === f.kind ? actor(slot, f) : null
    // A grip can drain health long after a wind-up. Never call a stale
    // warning the lead time for a later hit or a different attack.
    const act = a && a.began && a.act === f.act && e.kind !== 3 && tick - a.began <= 150 ? a.act : 0
    return { tick, kind:e.a, slot, id:a?.id, entry:a?.entry, act, began:act ? a.began : 0,
      side:a ? side(e.nx,e.nz,s.me.yaw) : '', distance:e.b, amount:e.value, grip:e.kind === 3 && !!a,
      x:e.x + e.b*e.nx, z:e.z + e.b*e.nz }
  }

  function step(s) {
    const me = s.me
    tick++
    // Freeze on the actual loss of health, including a 12 s wait for rescue.
    // After a rescue the following attempt gets its own unbroken timeline.
    if (down) {
      if (me.hp <= 0) return
      clear()
    }
    let hit = null
    for (let i=0; i<s.event_count; i++) {
      const e = s.events[i]
      if (e.tag === 40 && e.who < slots) {
        actor(e.who, s.foes[e.who], { tick, kind:e.kind, x:e.x, z:e.z })
      } else if (e.tag === 33 && e.who < slots) {
        const a = actor(e.who, s.foes[e.who])
        a.began = tick
        a.act = e.kind
      } else if (e.tag === 50) hit = blow(s,e)
    }
    if (me.hp <= 0) down = true
    if (tick % 3 && !hit && !down && count) return
    const p = poses[next]
    next = (next+1) % size
    count = Math.min(size,count+1)
    p.tick = tick
    p.hit = hit
    p.x = me.x
    p.z = me.z
    p.yaw = me.yaw
    p.hp = me.hp
    p.open = s.world.open & ~s.world.shut
    for (let i=0; i<slots; i++) {
      const f = s.foes[i]
      if (!f?.on || f.state === 8) { p.id[i] = 0; continue }
      p.id[i] = actor(i,f).id
      p.xz[2*i] = f.x
      p.xz[2*i+1] = f.z
      p.entering[i] = +(f.state === 0)
    }
  }

  function read() {
    if (!count || !down) return null
    const last = poses[(next+size-1)%size]
    if (!last.hit) return null
    const tape = []
    for (let i=count; i>0; i--) {
      const p = poses[(next+size-i)%size]
      if (last.tick-p.tick <= windowTicks) tape.push(p)
    }
    return tape
  }

  reset()
  return { step, read, reset }
}
