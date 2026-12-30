// Shared 32-bit words in the @repr(C) prefix of State. The ABI test checks
// offsets against the Blood declarations, including struct and array strides.
const PLAYER = 12, ENEMY = PLAYER + 35, ENEMY_WORDS = 16, DROP = ENEMY + 32 * ENEMY_WORDS
const WALL = DROP + 32 * 4, COUNT = WALL + 12 * 10
const EVENT_WORDS = 15, COVER = COUNT + 1 + 128 * EVENT_WORDS
const PROGRESS = COVER + 1 + 64 * 5
const PREVIEWS = PROGRESS + 11, REPAIR = PREVIEWS + 2 * 8
const TRAVERSAL = REPAIR + 4, SPORE = TRAVERSAL + 6, LIP = SPORE + 32 * 8
const PARKOUR = LIP + 3
const tags = ['', 'shot', 'hit', 'crit', 'kill', 'hurt', 'pickup', 'build',
  'break', 'blocked', 'wave', 'reload', 'spawn', 'pulse', 'upgrade', 'slash', 'dash', 'pierce', 'repair',
  'jump', 'land', 'mantle', 'spore', 'burst', 'dent', 'bump', 'kick', 'dive', 'slam', 'ram']
const slots = n => Array.from({ length: n }, () => ({}))
const idle = {}

function check(cover) {
  if (cover.length > 64 || cover.some(b => b.length !== 5 ||
      !b.every(Number.isFinite) || b[2] <= 0 || b[3] <= 0 || b[4] <= 0)) {
    throw new RangeError('Expected at most 64 finite [x, z, width, depth, height] boxes')
  }
}

/** With no explicit bytes, instantiate the vendored Blood module beside this file. */
export async function createSim(cover = [], bytes) {
  check(cover)
  if (!bytes) {
    const response = await fetch(new URL('./sim.wasm', import.meta.url))
    if (!response.ok) throw new Error('Could not load sim.wasm')
    bytes = await response.arrayBuffer()
  }
  const { instance } = await WebAssembly.instantiate(bytes)
  const { memory, tick } = instance.exports
  const offset = memory.grow(1) * 65536
  const f = new Float32Array(memory.buffer, offset)
  const u = new Uint32Array(memory.buffer, offset)
  const player = {}, enemies = slots(32), drops = slots(32), walls = slots(12)
  const pool = slots(128), events = []
  const previews = slots(2), repair = {}, spores = slots(32)

  let oldEnemies=0
  function read(reset=false) {
    const p = player, i = PLAYER
    p.x = f[i]
    p.y = f[i+1]
    p.z = f[i+2]
    p.vx = f[i+3]
    p.vy = f[i+4]
    p.vz = f[i+5]
    p.forward = f[i+6]
    p.strafe = f[i+7]
    p.slide = f[i+8]
    p.crouch = f[i+9]
    p.sprint = f[i+10]
    p.hit = f[i+11]
    p.reload = f[i+12]
    p.recoil = f[i+13]
    p.air = !!u[i+14]
    p.weapon = u[i+15]
    p.hp = u[i+16]
    p.shield = u[i+17]
    p.scrap = u[i+18]
    p.score = u[i+19]
    p.kills = u[i+20]
    p.wave = u[i+21]
    p.waves = 5
    p.remaining = u[i+22]
    p.status = u[i+23]
    p.intermission = u[i+24] / 60
    p.cooldown = u[i+25] / 60
    p.ammo = u[i+26+p.weapon]
    p.reserve = u[i+29+p.weapon]
    p.capacity = u[i+32+p.weapon]
    p.level = u[PROGRESS + p.weapon]
    p.dashCooldown = u[PROGRESS+3] / 60
    p.melee = u[PROGRESS+4] / 24
    p.dash = u[PROGRESS+5] / 12
    // Predicted central ray, including the barrel obstruction check. 0 misses,
    // 1 hits cover, 2 hits a body and 3 is a headshot.
    p.target = u[PROGRESS+6]
    p.targetDistance = f[PROGRESS+7]
    p.blocked = !!u[PROGRESS+8]
    p.chain = u[PROGRESS+9]
    p.chainTime = u[PROGRESS+10] / 60
    // Mantle progresses from the first frame through 1, then rests at 0.
    // Grip coordinates stay on the original world-space lip through a turn.
    p.floor = f[TRAVERSAL]
    p.mantle = f[TRAVERSAL+1]
    p.vault = !!u[TRAVERSAL+2]
    p.canMantle = !!u[TRAVERSAL+3]
    p.mantleHeight = f[TRAVERSAL+4]
    p.landedSpeed = f[TRAVERSAL+5]
    p.gripX = f[LIP]
    p.gripY = f[LIP+1]
    p.gripZ = f[LIP+2]
    p.wallX = f[PARKOUR]
    p.wallZ = f[PARKOUR+1]
    p.brace = u[PARKOUR+2]/12
    p.kick = u[PARKOUR+3]/22
    p.canKick = !!u[PARKOUR+4]
    p.dive = Math.min(1,Math.max(0,u[PARKOUR+5]-1)/10)
    p.slam = u[PARKOUR+6]/16
    p.canDive = !!u[PARKOUR+7]
    // Refresh the previous extent once on contraction so dead creatures
    // disappear. Drops, defenses and spores expose high-water marks.
    const enemyCount=u[PARKOUR+8], wallCount=u[PARKOUR+9]
    const endEnemy=reset?enemies.length:Math.max(enemyCount,oldEnemies)
    const endWall=reset?walls.length:wallCount
    const endDrop=reset?drops.length:Math.min(p.kills,drops.length)
    const endSpore=reset?spores.length:u[PARKOUR+10]
    oldEnemies=enemyCount
    for (let j = 0; j < endSpore; j++) {
      const spore = spores[j], a = SPORE + j*8
      spore.active = u[a+7] > 0
      spore.x = f[a]
      spore.y = f[a+1]
      spore.z = f[a+2]
      spore.kind = u[a+6]
    }
    for (let j = 0; j < endEnemy; j++) {
      const e = enemies[j], a = ENEMY + j*ENEMY_WORDS
      e.x = f[a]
      e.z = f[a+1]
      e.speed = f[a+4]
      e.attack = f[a+5]
      e.ranged = e.attack > 0 && u[a+11] === 65533
      e.hit = f[a+6]
      e.death = f[a+7]
      e.stagger = f[a+15]
      e.kind = u[a+8]
      e.hp = u[a+9]
      e.active = e.hp > 0 || e.death > 0
      e.yaw = e.active ? Math.atan2(-f[a+2], -f[a+3]) : 0
    }
    for (let j = 0; j < endDrop; j++) {
      const d = drops[j], b = DROP + j*4
      d.x = f[b]
      d.z = f[b+1]
      d.kind = u[b+2]
      d.active = u[b+3] > 0
    }
    for (let j = 0; j < endWall; j++) {
      const w = walls[j], a = WALL + j*10
      w.x = f[a]
      w.z = f[a+1]
      w.width = f[a+2]
      w.depth = f[a+3]
      w.height = f[a+4]
      w.hp = u[a+5]
      w.active = w.hp > 0
      w.kind = u[a+6]
      w.yaw = w.active ? Math.atan2(-f[a+7], -f[a+8]) : 0
    }
    // Both placements are valid for the current tick only. The Blood commit
    // repeats the same test after movement, before any scrap is consumed.
    for (let j = 0; j < previews.length; j++) {
      const q = previews[j], a = PREVIEWS + j*8
      q.kind = j
      q.x = f[a]
      q.z = f[a+1]
      q.width = f[a+2]
      q.depth = f[a+3]
      q.height = f[a+4]
      q.cost = u[a+5]
      q.code = u[a+7]
      q.valid = q.code === 0
      q.index = q.valid ? u[a+6] : -1
      q.yaw = j === 1 ? Math.atan2(f[2], f[3]) : q.depth > q.width ? Math.PI/2 : 0
    }
    const selected = walls[u[REPAIR]]
    repair.active = !!selected
    repair.index = selected ? u[REPAIR] : -1
    repair.kind = selected?.kind ?? -1
    repair.hp = selected?.hp ?? 0
    repair.x = selected?.x ?? 0
    repair.y = (selected?.height ?? 0) * .5
    repair.z = selected?.z ?? 0
    repair.amount = u[REPAIR+1]
    repair.cost = u[REPAIR+2]
    repair.code = u[REPAIR+3]
    repair.valid = repair.code === 0
    events.length = u[COUNT]
    for (let j = 0; j < events.length; j++) {
      const e = pool[j], a = COUNT + 1 + j*EVENT_WORDS
      e.type = tags[u[a]]
      e.x = f[a+1]
      e.y = f[a+2]
      e.z = f[a+3]
      e.kind = u[a+4]
      e.value = u[a+5]
      e.fromX = f[a+6]
      e.fromY = f[a+7]
      e.fromZ = f[a+8]
      e.nx = f[a+9]
      e.ny = f[a+10]
      e.nz = f[a+11]
      e.headshot = !!(u[a+12] & 1)
      e.blocked = !!(u[a+12] & 2)
      e.wall = (u[a+12] >>> 8)-1
      e.chain = u[a+13]
      e.cost = u[a+14]
      events[j] = e
    }
  }

  // The application retains these objects. Events must be consumed before
  // advancing the next tick (especially when catching up after a slow frame).
  function reset() {
    u.fill(0)
    u[COVER] = cover.length
    cover.forEach((b, j) => f.set(b, COVER + 1 + j * 5))
    tick(offset)
    read(true)
  }

  // Move to another map. The run starts again, since nobody could stand
  // where they were with different walls around them.
  function place(next) {
    check(next)
    cover = next
    reset()
  }

  function step(k = idle) {
    const yaw = k.yaw ?? 0
    f[0] = k.forward ?? 0
    f[1] = k.strafe ?? 0
    f[2] = Math.sin(yaw)
    f[3] = Math.cos(yaw)
    f[4] = k.camera?.x ?? player.x
    f[5] = k.camera?.y ?? player.y + 1.4
    f[6] = k.camera?.z ?? player.z
    f[7] = k.direction?.x ?? -f[2]
    f[8] = k.direction?.y ?? 0
    f[9] = k.direction?.z ?? -f[3]
    u[10] = k.weapon ?? player.weapon
    u[11] = (k.jump ? 1 : 0) | (k.sprint ? 2 : 0) | (k.crouch ? 4 : 0) |
      (k.aim ? 8 : 0) | (k.fire ? 16 : 0) | (k.reload ? 32 : 0) |
      (k.build ? 64 : 0) | (k.turret ? 128 : 0) | (k.pulse ? 256 : 0) |
      (k.upgrade ? 512 : 0) | (k.melee ? 1024 : 0) | (k.dash ? 2048 : 0) |
      (k.repair ? 4096 : 0) | (k.mantle ? 8192 : 0)
    tick(offset)
    read()
  }
  reset()
  return { player, enemies, walls, drops, events, previews, repair, spores, reset, place, step }
}
