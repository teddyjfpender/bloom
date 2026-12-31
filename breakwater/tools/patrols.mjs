// Play short watches using the public Watch inputs only. No bonus
// health, teleporting or custom enemies. The choice is made as soon as it is
// offered. Keep the full slack interval.
// node breakwater/tools/patrols.mjs [number of seeds] [first seed]
// MODE=3 WIND=1 ROUTE=2 GUN=21,23 PROFILE=regular TRACE=1 for a specific job.
// BUY=16 tries to buy Bandolier during the first slack. Zero skips shopping.
// One JSON record per run on stdout. Diagnostics on stderr. Like all bot
// trials these are repeatable combat comparisons, not human win rates.
import { start } from '../tests/rig.js'
import { field, gridOf, sees } from './bot.mjs'
import { turnTo } from './keeper.js'
import { spots } from '../data/map.js'
import { guns, modern, capacity, reserveCapacity, modStation, modPrices, acceptsMod } from '../data/guns.js'
import { posts, runs, LAST_BOAT, DEAD_AIR, BELL_HUNT, SIX_NAMES, openingPair, DEAD_LETTERS } from '../data/runs.js'

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
const clamp = (x, m) => Math.max(-m, Math.min(m, x))
const round = x => Math.round(x*100)/100
const cell = (x,z) => Math.floor((x+36)*2) + Math.floor((z+24)*2)*144
const dist = (a,b) => Math.hypot(b.x-a.x, b.z-a.z)
const angle = (a,b) => Math.atan2(a.x-b.x, a.z-b.z)
const ways = Array.from({ length: 20 }, (_,i) => [Math.sin(i*Math.PI/10), Math.cos(i*Math.PI/10)])
const mapCache = new Map()
// Inputs change at 9–15 Hz. react counts ticks to acquire a new target,
// turn is radians/second, help compensates part of the visible recoil.
const profiles = {
  novice: { think: 7, turn: 3.6, react: 18, error: .045, head: .2, help: .16, hurry: 2.8 },
  regular: { think: 5, turn: 4.8, react: 12, error: .026, head: .62, help: .46, hurry: 3.7 },
  skilled: { think: 4, turn: 6.2, react: 8, error: .015, head: .90, help: .74, hurry: 4.5 }
}
function seeded(n) {
  return () => ((n = Math.imul(n ^ n >>> 15, 0x2c1b3c6d) + 0x6d2b79f5 | 0) >>> 0) / 4294967296
}

// Steering samples short, walkable directions and favours ones that lead to
// the next marked location. Drop the objective briefly to evade a crowd.
function direction(s, near, target, previous, profile) {
  const { me, world: w } = s
  const open = w.open & ~w.shut, grid = gridOf(open, w.water)
  let path
  if (target) {
    const key = [open,Math.round(w.water*5),cell(target.x,target.z)].join('/')
    path = mapCache.get(key)
    if (!path) {
      path = field(grid,target.x,target.z)
      if (mapCache.size > 90) mapCache.clear()
      mapCache.set(key,path)
    }
  }
  const danger = near[0]?.d < profile.hurry + .25*near.filter(a => a.d < 6).length
  if (target && dist(me,target) < target.stop && (!danger || target.use)) return [0,0]
  if (!target && !near.length) return [0,0]
  const here = path?.[cell(me.x,me.z)] ?? 0
  let best = -Infinity, move = [0,0]
  for (const way of ways) {
    const [dx,dz] = way
    let score = (dx*previous[0]+dz*previous[1]) * (target ? .22 : .95)
    let progress = -99, risk = 0, end = 0
    for (let k = 1; k <= 10; k++) {
      const x = me.x + dx*k*.45, z = me.z + dz*k*.45, i = cell(x,z)
      if (!grid[i]) break
      end = k
      if (!(k%2)) for (const { f, d } of near) {
        if (d > 11) break
        const margin = f.kind === 7 ? 2.0 : 0
        const gap = Math.hypot(f.x-x+f.vx*k*.043,f.z-z+f.vz*k*.043) - margin
        risk += (gap < 1.25 ? 3 : gap < 2.4 ? 1.5 : gap < 3.8 ? .35 : 0)
      }
      if (path) {
        const left = path[i]
        const gain = Math.min(here,100) - Math.min(left,100)
        progress = Math.max(progress, gain - .07*k)
        if (!danger && left < target.stop*.8) break
      }
    }
    if (!end) continue
    if (path) score += progress * (danger && !target.use ? .65 : 1.7)
    else score += .2*end - .025*Math.hypot(me.x+dx*end,me.z+dz*end-8)
    if (danger && !target?.use) score += end*.27
    score -= risk * (target?.use ? .25 : 1)
    if (score > best) { best = score; move = way }
  }
  return move
}

// Aim for visible hose segments just outside the body silhouette. Let Watch
// decide whether cover, an enemy or the suit itself gets in the way.
function hoseSight(s, boss) {
  const c = s.cables[1], me = s.me
  if (!c.on || c.state || !boss?.state) return null
  let best = 30, at = null
  for (let i = 2; i < c.count-1; i++) {
    const p = { x:c.node[3*i], y:c.node[3*i+1], z:c.node[3*i+2] }
    const d = dist(me,p)
    if (d > 21 || p.y < s.world.water-.25 || d < .7 || dist(p,boss) < 1.45) continue
    // Walk around the suit to get a usable angle. Do not expend a full
    // magazine trying to shoot a hose through an armoured body.
    const x = p.x-me.x, z = p.z-me.z
    const t = ((boss.x-me.x)*x+(boss.z-me.z)*z)/(d*d)
    if (t>0 && t<1 && Math.hypot(me.x+x*t-boss.x,me.z+z*t-boss.z)<.7) continue
    const cost = d + 2*Math.abs(wrap(angle(me,p)-me.yaw))
    if (cost < best && sees(me.x,me.z,p.x,p.z,s.world.open & ~s.world.shut)) {
      best = cost
      at = p
    }
  }
  return at
}
// The campaign uses this same pilot. A retry varies the pilot seed, keeping
// the Watch seed, aiming skill, reaction times and movement rules fixed.
export function createPilot(r, skill, seed, fitting = 0, picket = false, signature = false) {
  if (!Object.hasOwn(profiles, skill)) throw Error('Unknown keeper profile')
  const profile = profiles[skill]
  const { s, me, world: w, input } = r, m = s.mission
  const random = seeded(seed*7919+381)
  // Classic nights have the Picket on the yard rack. The relay locks
  // replacement guns, so retain its issued pair regardless of the policy.
  const rack = picket && m.mode !== SIX_NAMES && spots.find(p => p.kind===20 && p.id===20)
  const station = rack || fitting && spots.find(p => p.kind===28 && p.id===modStation(fitting))
  if (fitting && (!station || !acceptsMod(s.arms[0].id, fitting))) throw Error('invalid fitting')
  let previous = [0,0], mark, lock = 0, high, dx, dy, last, fired = -100
  function think(t) {
    const arm = s.arms[me.slot], g = guns[arm.id]
    const near = r.foes().filter(f => f.state !== 0 && f.hp > 0)
      .map(f => ({ f, d:dist(me,f) })).sort((a,b) => a.d-b.d)
    const danger = near[0]?.d < profile.hurry
    const boss = w.boss ? s.foes[w.boss-1] : null
    const open = w.open & ~w.shut
    const hose = hoseSight(s,boss)
    const exposed = boss?.act === 14
    // The bot can hear enemies outside the sight line. It only aims at
    // visible targets and waits for the same reticle signal as the player.
    let target = null, best = Infinity
    for (const { f,d } of near) {
      if (d > 28 || !sees(me.x,me.z,f.x,f.z,open)) continue
      const score = d + Math.abs(wrap(angle(me,f)-me.yaw))*2.4 - (f === mark ? 1.8 : 0)
        + (f === boss ? exposed ? -18 : 18 : 0)
      if (score < best) { best = score; target = f }
    }
    const line = hose && (!target || target === boss || dist(me,target) > 7)
    if (line) target = hose
    else if (boss && target === boss && !exposed && !me.down) target = null
    const d = target ? dist(me,target) : 100
    const keys = new Set()
    let goal
    const shop = station && w.phase===0 && w.round===1 && w.phase_t>1.5 &&
      (rack ? !s.arms.some(a=>a.id===rack.id) && me.salvage>=guns[rack.id].price
        : !(arm.mods&fitting) && me.salvage>=modPrices[fitting])
    const use = !shop && m.mode === LAST_BOAT && (m.post === 1 || m.post === 2 || w.boat === 3)
    if (shop) {
      goal = {x:station.at[0], z:station.at[1], stop:.9, use:true}
    } else if (m.post && (m.mode === LAST_BOAT || m.progress < m.target)) {
      const post = posts[m.post]
      // The landing sign is at the outer edge of the pier. Defend the
      // approach inside the circle, then walk right up to the boat.
      goal = { ...post, stop:use ? .85 : post.radius*.55, use }
      if (m.post===3 && !use) { goal.x += 5.5; goal.stop = 2.6 }
    } else if (boss?.state && !danger && (!target || line && d>8 || !arm.mag && !arm.reserve)) {
      const p = line ? target : boss
      if (line || dist(me,boss) > 10) goal = { x:Math.round(p.x), z:Math.round(p.z), stop:line ? 4 : 7 }
    } else if (!target && w.remaining < 5 && near.length && t%240 < 200) {
      const p = near[0].f
      goal = { x:Math.round(p.x), z:Math.round(p.z), stop:2 }
    }
    let move = direction(s,near,goal,previous,profile)
    if (move[0] || move[1]) previous = move
    let yaw = me.yaw, pitch = 0
    const intended = use && (w.boat === 3 ? 10 : 13 + m.post)
    if (shop && dist(me,goal) < 1.55) {
      yaw = angle(me,goal)
      const ready = rack ? me.use_kind===20 && me.use_id===rack.id && !me.use_why
        : me.use_kind===28 && modStation(me.use_id)===station.id
      if (ready) {
        move = [0,0]
        keys.add(rack || me.use_id===fitting ? 'use' : 'change')
      }
    } else if (use && dist(me,goal) < 1.65) {
      yaw = angle(me,goal)
      if (me.use_kind === 50 && me.use_id === intended && !me.use_why) {
        move = [0,0]
        keys.add('use')
      }
    } else if (target) {
      const marker = line ? 'hose' : target
      if (marker !== mark) {
        mark = marker
        lock = t + profile.react
        high = random() < profile.head
      }
      if (t%20 < profile.think || lock > t) {
        dx = (random()+random()-1)*profile.error
        dy = (random()+random()-1)*profile.error*.8
      }
      let x = target.x, y = target.y, z = target.z
      if (!line) {
        [x,y,z] = r.head(target)
        if (!(target===boss && exposed) && (!high || g.pellets > 1 || d < 2) && !(target.lost&12)) y -= .38
        x += target.vx*profile.think/120
        z += target.vz*profile.think/120
      }
      yaw = Math.atan2(me.x-x,me.z-z) + dx - me.kick_x*profile.help
      pitch = Math.atan2(y-me.eye-me.y,Math.hypot(x-me.x,z-me.z)) + dy - me.kick_y*profile.help
      if ((d>5 || arm.id===24 || line || target===boss && exposed) && me.down<=0) keys.add('aim')
      if (t>=lock && d < 1.8 && !me.down && target!==boss && me.gaff_cool<=0) keys.add('gaff')
      else if (arm.mag && t>=lock && me.target>=2 && (!line || Math.abs(wrap(yaw-me.yaw)) < .03 && Math.abs(pitch-me.pitch) < .035)
        && (g.auto || t-fired>=7)) {
        keys.add('fire')
        fired = t
      }
      if (line && d < 1.55 && !me.down && me.gaff_cool<=0) keys.add('gaff')
    } else if (goal && dist(me,goal)>goal.stop) {
      yaw = Math.atan2(-move[0],-move[1])
      if (me.sprint>.3) keys.add('sprint')
    } else if (near.length) yaw = angle(me,near[0].f)
    else yaw += .08
    if (arm.reserve && (!arm.mag || (!w.phase || !target && !danger) && arm.mag < .48*capacity(arm)) && me.act!==2 && !keys.has('use')) keys.add('reload')
    if (m.mode===SIX_NAMES && !me.down && m.scores[me.slot]===m.target && m.scores[1-me.slot]<m.target) {
      keys.delete('fire')
      keys.delete('gaff')
      keys.delete('reload')
      if (me.act!==3) keys.add('swap')
    }
    if (signature && m.mode===DEAD_LETTERS && !me.down) {
      // Try the tactic from the weapon card. A belt gun needs room to
      // crouch. Release the stance to escape if a runner gets close.
      if (arm.id===25 && t%(profile.think*4)===0 && me.stance<=1) {
        const brace=!!target && !danger && d>=6 && arm.mag && me.act!==2
        if (Boolean(brace)!==(me.stance===1)) keys.add('slide')
      }
      if (arm.id===23 && target && !danger) keys.add('aim')
      if (arm.id===26 && target && d>4 && d<9 && arm.mag && near.length<4)
        keys.delete('fire')
    }
    if (me.down) move = [0,0]
    return { keys, move, yaw, pitch }
  }
  return t => {
    if (!last || t%profile.think===0) last = think(t)
    else {
      last.keys.delete('gaff')
      last.keys.delete('reload')
      last.keys.delete('change')
      last.keys.delete('swap')
      last.keys.delete('slide')
      if (!guns[s.arms[me.slot].id].auto) last.keys.delete('fire')
    }
    const [x,z] = last.move
    input.yaw = turnTo(input.yaw,last.yaw,profile.turn/60)
    input.pitch += clamp(last.pitch-input.pitch, profile.turn/80)
    const c = Math.cos(input.yaw), sn = Math.sin(input.yaw)
    return r.tick([...last.keys],[x*c-z*sn,-x*sn-z*c])
  }
}

export function patrol(seed, mode, weapon, wind, route, profile = 'regular', cap = 245, trace = false, fitting = 0) {
  if (!runs[mode]?.routes || !Number.isInteger(mode) || ![1,2].includes(route) || ![0,1,2].includes(wind) ||
      !Object.hasOwn(profiles, profile) || (weapon!==1 && !modern.includes(weapon)) || !Number.isFinite(cap) || cap <= 0) {
    throw Error('Expected a short mode, route 1 or 2, wind 0–2, gun 1 or 21–26, a known profile and positive time limit')
  }
  const r = start(seed,{ mode, weapon, wind })
  const { s, me, world: w } = r, m = s.mission, a = s.arms[0]
  if (m.mode !== mode || a.id !== (mode===SIX_NAMES ? openingPair(weapon)[0] : weapon)) throw Error('incorrect loadout')
  const think = createPilot(r, profile, seed, fitting)
  const result = {
    seed, mode, weapon, wind, route, profile, fitting, bought:0, starts:[], clears:[],
    shots:0, hits:0, damage:0, hpMin:me.hp, downs:0, struck:0, reloads:0, ammoMin:100,
    whileLoading:0, mastery:0, hoseHits:0, cuts:0, bossHits:0, bossHeads:0,
    bonus:0, tags:0, spares:0, switches:0, startsLoading:0, suit:0, firstBoss:null, firstCut:null, fell:null
  }
  let near = 0, active = 0, low = 0, dry = 0, loading = 0, t = 0, last = 0, pause = 0, post = 0
  let boss, hp
  for (; t < cap*60 && !w.over; t++) {
    if (w.spare[1] === 3) r.ask(1, route-1)
    const before = me.act, owner = w.boss, sealed = s.cables[1].state===0
    const events = think(t)
    const time = round((t+1)/60)
    if (w.boss) {
      result.firstBoss ??= time
      boss = w.boss
      hp = s.foes[boss-1].hp
    } else if (boss) result.fell ??= time
    if (w.phase) {
      active++
      if (s.foes.some(f => f.on && f.state && f.state!==8 && dist(me,f)<3)) near++
      if (me.hp < .4*me.hp_max) low++
      // Capture the trough before free end-of-wave supplies. Terminal
      // reserves alone cannot distinguish a dry run from a comfortable one.
      const held=s.arms[me.slot]
      const supply = 100*(held.mag+held.reserve)/(capacity(held)+reserveCapacity(held))
      result.ammoMin = Math.min(result.ammoMin,supply)
      if (!held.mag && !held.reserve) dry++
      if (me.act === 2) loading++
      if (me.act === 2 && before!==2) result.startsLoading++
      if (m.inside) post++
      if (events.some(e=>e.tag===30 || e.tag===50)) {
        pause = Math.max(pause,t-last)
        last = t
      }
    } else last = t
    result.hpMin = Math.min(result.hpMin,me.hp)
    for (const e of events) {
      if (e.tag===1 && !e.a) result.shots++
      if (e.tag===99) result.bought=e.kind
      if (e.tag===3 && e.kind===2 && e.value>0 && w.phase) result.reloads++
      if (e.tag===30 && e.a===1) {
        result.hits++
        if (e.kind===4) result.hoseHits++
        else if (owner && e.who+1===owner) {
          result.bossHits++
          if (e.kind===1) result.bossHeads++
          if (sealed) result.suit++
        }
      }
      if (e.tag===43) { result.cuts++; result.firstCut ??= time }
      if (e.tag===50) { result.damage+=e.value; result.struck++; if (before===2) result.whileLoading++ }
      if (e.tag===51) result.downs++
      if (e.tag===80) result.starts.push(time)
      if (e.tag===81) result.clears.push(time)
      if (e.tag===101) result.mastery++
      if (e.tag===4) result.switches++
      if (e.tag===103 && e.b) result.tags++
      if (e.tag===103 && e.a===2) result.bonus++
      if (e.tag===102 && e.kind===6) result.spares++
      if (e.tag===102 && e.kind===3) result.bonus+=e.value
    }
    if (trace && (t%180===0 || events.some(e=>[43,50,51,80,81,102].includes(e.tag)))) {
      console.error(time,w.round,w.phase,w.remaining,'post',m.post,m.inside,m.progress,'xz',round(me.x),round(me.z),
        'ammo',a.mag,a.reserve,'hp',round(me.hp),'k',me.kills, w.boss ? ['boss',round(hp),round(s.cables[1].tension)] : '', events.map(e=>e.tag).join(','))
    }
  }
  return Object.assign(result,{
    win:w.over===runs[mode].win, over:w.over, stage:w.round, secs:round(t/60), hp:round(me.hp),
    damage:round(result.damage), hpMin:round(result.hpMin), kills:me.kills, heads:me.heads, gaff:me.gaffs,
    ammo:a.mag+a.reserve, ammoMin:round(result.ammoMin), active:round(active/60), near:round(near/60), low:round(low/60),
    dry:round(dry/60), reload:round(loading/60), post:round(post/60), pause:round(Math.max(pause,t-last)/60),
    boat:w.boat, hpBoss:w.boss ? round(hp) : 0, remaining:w.remaining, at:[round(me.x),round(me.z)]
  })
}

const choices = (key,all) => process.env[key] ? process.env[key].split(',').map(Number) : all
if (process.argv[1]?.endsWith('patrols.mjs')) {
  const count = Number(process.argv[2] ?? 1), from = Number(process.argv[3] ?? 1)
  if (!Number.isSafeInteger(count) || count < 1 || !Number.isSafeInteger(from)) throw Error('Expected a positive count and integer seed')
  for (let seed=from;seed<from+count;seed++) {
    for (const mode of choices('MODE',[BELL_HUNT,DEAD_AIR,LAST_BOAT,SIX_NAMES]))
      for (const wind of choices('WIND',[1,0,2]))
        for (const route of choices('ROUTE',[1,2]))
          for (const id of choices('GUN',modern))
            console.log(JSON.stringify(patrol(seed,mode,id,wind,route,process.env.PROFILE,Number(process.env.CAP||245),!!process.env.TRACE, Number(process.env.BUY||0))))
  }
}
