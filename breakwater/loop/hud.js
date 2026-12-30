// What the player is told while playing. BLOCKOUT: plain, but true: the lines of
// the crosshair stand exactly as far out as a round can stray.
import { guns } from '../data/guns.js'
const el = (id, html = '') => { const d = document.createElement('div'); d.id = id; d.innerHTML = html; return d }
const lessons = [['move', c => `<kbd>${c.move}</kbd>Move`], ['gaff', c => `<kbd>${c.gaff}</kbd>Strike with the boathook`], ['fire', c => `<kbd>${c.aim}</kbd>Aim <kbd style="margin-left:14px">${c.fire}</kbd>Fire`], ['use', c => `<kbd>${c.use}</kbd>Hold at a door, a gun or a broken window`]]
export function createHud(root) {
  const cross = el('cross', '<i class="dot"></i><i class="u"></i><i class="d"></i><i class="l"></i><i class="r"></i>'), block = el('block', '✕'), tick = el('tick', '<i style="transform:rotate(45deg) translateY(-12px)"></i><i style="transform:rotate(135deg) translateY(-12px)"></i><i style="transform:rotate(225deg) translateY(-12px)"></i><i style="transform:rotate(315deg) translateY(-12px)"></i>'), round = el('round'), left = el('left'), cash = el('cash'), gain = el('gain'), gun = el('gun'), use = el('use'), say = el('say'), lesson = el('lesson'), where = el('where'), fps = el('fps')
  root.append(cross, block, tick, round, left, cash, gain, gun, use, say, lesson, where, fps); const [, up, dn, lt, rt] = cross.children, was = {}; fps.hidden = true; block.hidden = true
  const set = (node, text) => { if (was[node.id] !== text) node.innerHTML = was[node.id] = text }
  let mark = 0, call = 0, blows = [], taught = 0, told = ''; try { taught = Number(localStorage.getItem('bloom.breakwater.lessons')) || 0 } catch { }
  const learnt = i => { if (taught !== i) return; taught++; try { localStorage.setItem('bloom.breakwater.lessons', taught) } catch { } }
  const shout = (text, small = '', time = 3) => { say.innerHTML = text + (small ? `<small>${small}</small>` : ''); call = time }
  return {
    shout, fps,
    reset() { blows = []; mark = call = 0 },
    step({ dt, state, me, events, look, camera, view, words, foes }) {
      const { me: now, world: w } = state, arm = state.arms[now.slot], g = guns[arm.id]
      for (const e of events) {
        if (e.tag === 30 && e.a >= 0) { if (mark < .16 || e.kind === 1) { mark = .16; tick.className = e.kind === 1 ? 'head' : '' } }
        if (e.tag === 31) { mark = .26; tick.className = 'kill' + (state.foes[e.who]?.lost & 16 ? ' head' : '') }
        if (e.tag === 50) blows.push({ x: e.nx, z: e.nz, t: 1.2 })
        if (e.tag === 80) shout(`Round ${e.value}`, ['The tide is out', '', 'The water is coming up', 'Get above the water'][e.kind], 3); if (e.tag === 81) shout('Slack water', 'Mend, buy, open the way')
        if (e.tag === 84) { const d = document.createElement('div'); d.textContent = '+' + e.value; gain.append(d); setTimeout(() => d.remove(), 1100); while (gain.children.length > 5) gain.firstChild.remove() }
        if (e.tag === 5) learnt(1); if (e.tag === 1) learnt(2); if (e.tag === 86 || e.tag === 87) learnt(3)
      }
      if (Math.hypot(me.vx, me.vz) > 3) learnt(0)
      const px = innerHeight / 2 / Math.tan(camera.fov * Math.PI / 360), gap = Math.max(3, Math.tan(now.spread) * px + 2); up.style.transform = `translateY(${-gap - 9}px)`; dn.style.transform = `translateY(${gap}px)`; lt.style.transform = `translateX(${-gap - 9}px)`; rt.style.transform = `translateX(${gap}px)`
      const cls = (now.target === 3 ? 'head on' : now.target === 2 ? 'on' : '') + (me.aim > .6 && !view.body ? ' aim' : ''); if (cross.className !== cls) cross.className = cls
      // Third person only: where the round will really land when something near stops it.
      const stopped = view.third > .5 && now.muzzle_blocked; cross.hidden = !!stopped; block.hidden = !stopped; block.style.left = block.style.top = '50%'
      mark = Math.max(0, mark - dt); tick.style.opacity = Math.min(1, mark * 9)
      set(round, w.round ? String(w.round) : ''); set(left, w.phase === 1 ? `${w.left + w.alive} left` : w.phase === 0 ? `Next round in ${Math.max(0, Math.ceil(w.phase_t))}` : ''); set(cash, String(now.salvage)); set(gun, arm.id ? `<b>${arm.mag}</b><span> / ${arm.reserve}</span><small>${g.name}${now.act === 2 ? ' · reloading' : ''}</small>` : ''); gun.className = arm.mag <= Math.ceil(g.mag * .2) ? 'low' : ''
      const what = { 30: 'Open the way', 3: 'Board the window', 10: 'Start the generator', 20: guns[now.use_id]?.name + (state.arms[0].id === now.use_id || state.arms[1].id === now.use_id ? ' rounds' : '') }[now.use_kind], why = { 1: `needs ${now.use_cost}`, 6: 'you are full' }[now.use_why]
      use.hidden = !what; if (what) { set(use, `<kbd>${words.use}</kbd>${what}${why ? ' · ' + why : now.use_cost ? ' · ' + now.use_cost : ''}<u></u>`); use.className = why ? 'no' : ''; use.lastChild.style.width = now.use_k * 100 + '%' }
      call -= dt; say.style.opacity = call > 0 ? 1 : 0; const l = lessons[taught]; lesson.hidden = !l || !w.clock; if (l) set(lesson, l[1](words))
      // Where the last blows came from, and who is close behind.
      let marks = ''; const bearing = (x, z) => { const a = Math.atan2(-x, -z) - look.yaw; return Math.atan2(Math.sin(a), Math.cos(a)) }
      for (const b of blows) { b.t -= dt; if (b.t > 0) marks += `<i style="transform:rotate(${(-bearing(b.x - now.x, b.z - now.z)).toFixed(2)}rad);opacity:${Math.min(1, b.t * 2).toFixed(2)}"></i>` } blows = blows.filter(b => b.t > 0)
      for (const f of foes) { const x = f.x - now.x, z = f.z - now.z, d = Math.hypot(x, z), a = bearing(x, z); if (d < 3.4 && Math.abs(a) > .9 && f.state !== 0) marks += `<i class="back" style="transform:rotate(${(-a).toFixed(1)}rad);opacity:${(1.2 - d / 3.4).toFixed(1)}"></i>` }
      if (marks !== told) where.innerHTML = told = marks
    }
  }
}
