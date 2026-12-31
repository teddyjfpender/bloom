import { readWar, moonBrief, nextSortie } from './war.js'
import { siteIntel } from './fronts.js'
import { fusionById } from './powers.js'

const gold = '#ffcf7b', jade = '#88f7cd', red = '#ff735c', ivory = '#fff3ce'
const minutes = t => Math.floor(t / 60) + ':' + String(Math.floor(t) % 60).padStart(2, '0')
const radians = Math.PI * 2
const rewardAt = (s, site) => s.rewards?.find(drop => drop.siteId === site.id)

// Draw a north-up chart at rest and the same chart, heading up, in the field.
// The terrain layer is static. No texture readback or per-frame map rebuild.
function surveyChart(front) {
  const sheet = document.createElement('canvas')
  sheet.width = sheet.height = 688
  const c = sheet.getContext('2d')
  c.translate(344, 344)
  c.scale(4, 4)
  c.fillStyle = '#19191ae8'
  c.fillRect(-86, -86, 172, 172)
  c.fillStyle = { shoals: '#334f58', caldera: '#6b3021', pines: '#455460' }[front.id]
  for (const [x,z,w,d,a] of front.pools) {
    c.beginPath()
    c.ellipse(x, z, w, d, -a, 0, radians)
    c.fill()
  }
  c.lineWidth = .32
  c.strokeStyle = '#ffe3b41a'
  for (let i = -80; i <= 80; i += 20) {
    c.beginPath()
    c.moveTo(i, -86)
    c.lineTo(i, 86)
    c.moveTo(-86, i)
    c.lineTo(86, i)
    c.stroke()
  }
  c.fillStyle = '#ae9778'
  for (const [x,z,w,d,a] of front.walls) {
    c.save()
    c.translate(x, z)
    c.rotate(-a)
    c.fillRect(-w,-d,w * 2,d * 2)
    c.restore()
  }
  for (const [x,z] of front.stones) {
    c.beginPath()
    c.arc(x, z, 1.1, 0, radians)
    c.fill()
  }
  return function draw(canvas, s, aim, wide) {
    const g = canvas.getContext('2d'), edge = canvas.width / 2, r = wide ? 90 : 39
    const k = edge / r, p = s.field
    g.setTransform(k,0,0,k,edge,edge)
    g.clearRect(-r, -r, 2*r, 2*r)
    g.save()
    if (!wide) {
      g.beginPath()
      g.arc(0, 0, r, 0, radians)
      g.clip()
      g.fillStyle = '#120f12c9'
      g.fillRect(-r,-r,2*r,2*r)
      g.rotate(aim)
      g.translate(-s.x, -s.z)
    }
    g.drawImage(sheet, -86, -86, 172, 172)
    const arc = ({ x, z }, size, color, outline = 0) => {
      g.beginPath()
      g.arc(x, z, size, 0, radians)
      if (outline) { g.strokeStyle = color; g.lineWidth = outline; g.stroke() }
      else { g.fillStyle = color; g.fill() }
    }
    const diamond = (point, color, size) => {
      g.save()
      g.translate(point.x, point.z)
      g.rotate(Math.PI / 4)
      g.fillStyle = color
      g.fillRect(-size, -size, size * 2, size * 2)
      g.restore()
    }
    // A cleared site's medallion can lie outside the objective circle.
    // Draw it at the pickup point even when looking at the whole front.
    const medallion = (drop, radius) => {
      arc(drop, radius, '#591819')
      arc(drop, radius, gold, .65)
      g.beginPath()
      for (let i = 0; i < 8; i++) {
        const a = i * radians / 8, d = radius * (i % 2 ? .26 : .93)
        g.lineTo(drop.x + Math.cos(a) * d, drop.z + Math.sin(a) * d)
      }
      g.closePath()
      g.fillStyle = ivory
      g.fill()
    }
    const pin = p.waypoint
    if (pin) {
      g.beginPath()
      g.moveTo(s.x,s.z)
      g.lineTo(pin.x,pin.z)
      g.lineWidth = .55
      g.strokeStyle = '#f6d798ac'
      g.setLineDash([1.4,1.8])
      g.stroke()
      g.setLineDash([])
    }
    p.sites.forEach((site,i) => {
      const color = site.status === 'cleared' ? jade : site.status === 'active' ? '#ff922f' : gold
      arc(site, 6, color, .52)
      if (rewardAt(s, site)) return
      if (wide) {
        g.textAlign = 'center'
        g.fillStyle = color
        g.font = 'bold 7px Georgia'
        g.fillText(site.status === 'cleared' ? '✓' : String(i + 1), site.x, site.z + 2.1)
      } else diamond(site, color, 1.85)
      for (const pad of site.pads ?? []) if (!wide) arc(pad, 1.75, pad.lit ? jade : ivory, .7)
    })
    for (const cache of p.caches) if (!cache.taken) {
      g.fillStyle = '#9acedb'
      g.fillRect(cache.x - 2, cache.z - .55, 4, 1.1)
      g.fillRect(cache.x - .55, cache.z - 2, 1.1, 4)
      if (wide) {
        g.font = 'bold 6px system-ui'
        g.fillText(cache.label, cache.x + 4.7, cache.z + 2)
      }
    }
    arc(p.exit, 5, p.exit.open ? jade : '#a99785', .95)
    diamond(p.exit, p.exit.open ? jade : '#a99785', 1.6)
    for (const f of s.foes) if (!f.out) {
      if (f.mark) arc(f, 2.3, ivory, .54)
      arc(f, f.mark ? 1.55 : 1.02, red)
    }
    for (const drop of s.rewards ?? []) medallion(drop, wide ? 4.4 : 3.5)
    if (pin) arc(pin, wide ? 8 : pin.siteId ? 5 : 3.4, ivory, .6)
    g.translate(s.x,s.z)
    g.rotate(-aim)
    const size = wide ? 1.45 : 1
    g.scale(size, size)
    g.beginPath()
    g.moveTo(0,-3.7)
    g.lineTo(2.8,2.65)
    g.lineTo(0,1.5)
    g.lineTo(-2.8,2.65)
    g.closePath()
    g.strokeStyle = '#081116'
    g.lineWidth = .95
    g.stroke()
    g.fillStyle = '#fffefa'
    g.fill()
    g.restore()
    if (!wide) {
      const x = Math.sin(aim) * 34, z = -Math.cos(aim) * 34
      g.fillStyle = ivory
      g.textAlign = 'center'
      g.font = 'bold 5.5px Georgia'
      g.fillText('N', x, z + 2)
      if (pin && Math.hypot(pin.x - s.x, pin.z - s.z) > 34) {
        const heading = Math.atan2(pin.z - s.z, pin.x - s.x) + aim
        const edge = { x: 35 * Math.cos(heading), z: 35 * Math.sin(heading) }
        if (pin.siteId) medallion(edge, 3.4)
        else diamond(edge, pin === p.exit ? jade : gold, 2.1)
      }
    }
  }
}

// Both mission types use the same report. Only a saved turn can offer
// a direct trip to the next front. A retry keeps the current page intact.
export function debrief(el, s, keys) {
  const { result, report, deployment } = s.field ?? s.journey
  if (!result?.applied) return
  const { view } = result
  const here = view.fronts.find(f => f.id === report.frontId)
  const { area, task } = nextSortie(view), { feats } = report
  const panel = el('atlas')
  panel.hidden = false
  panel.setAttribute('aria-label', 'Mission report')
  el('menu').classList.add('mapping', 'debrief')
  el('menu').scrollTop = 0
  panel.innerHTML = '<div class="receipt"><div class="home-port"><span></span><b></b></div>' +
    '<div class="territory"><div></div><i></i></div><div class="trail"></div><div class="feats"></div></div>'
  const find = q => panel.querySelector(q)
  const add = (root, tag, line) => {
    const node = document.createElement(tag)
    node.textContent = line
    root.append(node)
    return node
  }
  const reached = deployment.control + view.last.delta
  find('.home-port span').textContent = here.name + '   ·   ' + (view.last.launched ? here.ship + ' sailed' : 'Control')
  find('.home-port b').textContent = deployment.control + '%  →  ' + reached + '%'
  find('.territory').style.setProperty('--before', deployment.control + '%')
  find('.territory').style.setProperty('--after', reached + '%')
  if (view.last.launched) add(find('.trail'), 'strong', 'Escort departed. ' + here.control + '% remain on shore.')
  if (view.last.blockade) add(find('.trail'), 'strong', 'Blockade broken. Both other ports gain up to 16% control.')
  const path = s.journey.path.slice(0, s.journey.cleared).map(room => room.name)
  if (path.length) add(find('.trail'), 'span', path.join('   ›   '))
  else add(find('.trail'), 'span', 'Fell before securing the first ' + (s.field ? 'site.' : 'room.'))
  const magic = Object.entries(report.activations).map(([id, n]) => fusionById[id].name + ' ×' + n)
  if (magic.length) add(find('.trail'), 'strong', 'Fusions   ·   ' + magic.join('   ·   '))
  const scores = [['Best streak', feats.streak], ['Executions', feats.executions],
    report.moon && feats.counters ? ['Counters', feats.counters] : feats.salvos && !report.blockade ? ['Salvos', feats.salvos] : ['Parries', feats.parries],
    ['Dodges', feats.evades]]
  for (const [name, value] of scores) add(add(find('.feats'), 'div', value), 'small', name)
  if (!result.saved) return
  const onward = add(panel, 'button', '')
  onward.id = 'sortie'
  onward.dataset.front = area.id
  add(onward, 'small', 'Next sortie   /   ' + view.order.title + '   ·   ' + view.order.progress + ' of ' + view.order.target)
  add(onward, 'b', area.name)
  add(onward, 'span', task)
  const action = add(onward, 'strong', 'Open briefing   →')
  const key = document.createElement('kbd')
  key.textContent = keys.pad ? keys.special : 'N'
  action.prepend(key)
  const params = new URLSearchParams({ front: area.id })
  if (report.ship) params.set('ship', report.ship)
  if (report.moon) params.set('moon', '1')
  onward.onclick = () => location.assign('/vigil?' + params)
}

export function createFieldHud(front, el, moon = false) {
  const chart = surveyChart(front)
  const instrument = document.createElement('aside')
  instrument.id = 'survey'
  instrument.hidden = true
  instrument.innerHTML = '<canvas width="384" height="384" aria-label="Local terrain"></canvas><span></span><small></small>'
  el('hud').append(instrument)
  const radar = instrument.firstChild, caption = radar.nextSibling, detail = caption.nextSibling
  const summary = () => {
    const war = readWar()
    return [war, war.fronts.find(area => area.id === front.id)]
  }
  const brief = () => {
    if (moon) return 'Take three sites to open evacuation. ' + moonBrief
    const [war, area] = summary()
    if (war.chapter === 3) return 'Take all five sites. At the lift, dodge Black Keel’s shells or parry one to double aid to other fronts.'
    return area.raid ? area.raid.name + ' threatens ' + front.name + '. ' + area.raid.tactic :
      'Take any three sites to open evacuation. Stay for all five to protect the other fronts.'
  }
  const put = (id, value) => { el(id).hidden = !value; el(id).textContent = value || '' }
  const draw = play => {
    const s = play.state, field = s.field
    const atlas = el('atlas')
    atlas.innerHTML = '<div class="etch">Field chart</div><div class="field-chart"><canvas width="688" height="688" aria-label="Front map, north at top"></canvas><div></div></div><div class="keyline">◆ Site　 + Supplies　 ◉ Evacuation　 <em>● Enemy</em></div>'
    if (s.rewards?.length) atlas.querySelector('.keyline').prepend('✦ Boon　 ')
    chart(atlas.querySelector('canvas'), s, s.aim, true)
    const list = atlas.querySelector('.field-chart div')
    for (const [i, site] of [...field.sites,field.exit].entries()) {
      const button = document.createElement('button'), exit = site === field.exit
      const drop = rewardAt(s, site), target = drop ?? site
      const done = site.status === 'cleared' && !drop, current = site === field.active || target.id === field.waypoint?.id
      button.type = 'button'
      button.disabled = done || (exit && !site.open) || !!field.active || !!s.offer
      button.setAttribute('aria-pressed', String(current))
      const action = drop ? 'Collect boon · ' + Math.round(Math.hypot(drop.x - s.x, drop.z - s.z)) + ' m'
        : done ? 'Secure' : exit ? site.open ? 'Open' : 'Take 3 sites' : siteIntel[site.kind].benefit
      button.innerHTML = '<strong>' + (exit ? '◉' : drop ? '✦' : done ? '✓' : i+1) + '</strong><span>' + site.name +
        '<small>' + action + '</small></span>'
      button.classList.toggle('unclaimed', !!drop)
      if (!exit) {
        button.title = action
        if (!done && !drop && field.deployment.raid?.site === site.id) {
          button.querySelector('small').textContent = 'Stop ' + field.deployment.raid.name
          button.classList.add('enemy')
        }
        if (!done && target.prize) {
          const gift = document.createElement('em')
          const b = target.prize
          gift.textContent = (b.needs ? 'Fusion · ' : '') + b.name + (b.unlock ? ' → ' + b.unlock : '')
          button.title = b.name + ' · ' + b.line + ' ' + action
          button.querySelector('span').append(gift)
        }
      }
      button.onclick = () => {
        if (!play.pin(target.id)) return
        draw(play)
        put('description', s.goal.line + (target.prize ? ' ' + target.prize.line : ''))
        el('start').focus()
      }
      list.append(button)
    }
    const stores = document.createElement('div')
    stores.className = 'field-caches'
    for (const cache of field.caches) {
      const button = document.createElement('button')
      button.type = 'button'
      button.disabled = cache.taken || !!field.active || !!s.offer
      button.setAttribute('aria-pressed', String(field.waypoint === cache))
      button.textContent = (cache.taken ? '✓ ' : '+ ') + cache.label +
        (cache.taken ? '  Taken' : '   ' + Math.round(Math.hypot(cache.x - s.x, cache.z - s.z)) + ' m')
      button.setAttribute('aria-label', 'Supply cache ' + cache.label + (cache.taken ? ' recovered' : ''))
      button.onclick = () => { if (play.pin(cache.id)) { draw(play); put('description', s.goal.line); el('start').focus() } }
      stores.append(button)
    }
    atlas.querySelector('.keyline').before(stores)
    if (s.journey.loadout.length) {
      const gifts = document.createElement('div')
      gifts.className = 'field-gifts'
      for (const boon of s.journey.loadout) {
        const gift = document.createElement('div')
        gift.innerHTML = '<b>' + boon.name + '</b> ' + boon.line
        gifts.append(gift)
      }
      atlas.append(gifts)
    }
  }
  function menu(name, play, ready, best, extras) {
    const intro = name === 'intro', end = name === 'end', pause = name === 'pause'
    const s = play?.state, field = s?.field, won = s?.over === 'won'
    const [war, area] = summary()
    const result = field?.result, last = result?.view.last
    document.body.dataset.result = end ? won ? 'won' : 'lost' : ''
    el('menu').classList.toggle('mapping', pause)
    el('atlas').hidden = !pause
    el('location').textContent = moon ? 'The Last Coast   /   Blood Moon' : 'Ashen Vigil   /   The Last Coast'
    el('world').setAttribute('aria-label', 'Ashen Vigil · ' + front.name)
    el('worldName').textContent = front.name
    el('title').hidden = el('selection').hidden = !intro
    el('worlds').hidden = el('ledger').hidden = el('compare').hidden = el('goals').hidden = el('ease').hidden = true
    el('journeys').hidden = true
    el('settings').hidden = !intro
    el('settings').textContent = 'Difficulty'
    el('details').textContent = 'Comfort settings carry between expeditions.'
    for (const button of el('vows').children) {
      button.hidden = !['steady','slow'].includes(button.dataset.id)
      button.setAttribute('aria-pressed', String(extras.includes(button.dataset.id)))
    }
    el('start').textContent = intro ? ready ? 'Deploy' : 'Loading' : pause ? 'Resume' : 'War map'
    el('restart').hidden = !end
    el('restart').textContent = 'Deploy again'
    el('lobby').hidden = end
    el('lobby').textContent = intro ? 'War map' : 'Leave for war map'
    el('record').textContent = [war.order.title, war.order.progress + ' / ' + war.order.target, best && 'Best ' + best.toLocaleString('en-US')].filter(Boolean).join('   ·   ')
    put('headline', intro ? '' : pause ? front.name : won ? 'Extracted' : 'Lost in the field')
    put('rank', end && won ? 'Rank ' + s.rank + (field.exit.bounty ? '   ·   Captain slain' : '') : '')
    const stores = field?.caches.filter(c => c.taken).length
    put('stats', intro ? 'Threat ' + area.threat + ' / 5   ·   ' + area.control + '% control' + (area.priority ? '   ·   Priority' : '') :
      [s.journey.cleared + ' / 5 sites', stores + (stores === 1 ? ' cache' : ' caches'), s.felled + ' slain', minutes(s.clock)].join('   ·   '))
    put('description', intro ? brief() : pause ? s.offer ? 'Resume to choose a boon.' : s.goal.line :
      !result?.applied ? result?.error || 'This turn was already resolved.' :
      (last.delta >= 0 ? '+' : '') + last.delta + '% control at ' + front.name + '. ' + (last.dispatch || (won ? area.reward + '.' : 'The fleet is regrouping.')))
    put('how', intro ? war.dawn ? war.dawn.name + ' · ' + war.dawn.line : '' : pause ?
      field.active ? 'Finish this objective to set your next course.' : s.rewards?.length ?
        'Select a starred site to return for its boon.' : 'Choose a route. Each site offers the boon shown in gold.' : war.order.line)
    put('boons', end ? s.journey.loadout.map(b => b.name).join('  ·  ') : '')
    put('news', end && result?.applied && !result.saved ? 'Browser storage unavailable. This result could not be saved.' : '')
    if (pause) draw(play)
  }
  let drawn = -1, lastState
  function show(s, keys, aim) {
    instrument.hidden = !!(s.offer || s.over)
    if (instrument.hidden) return
    if (lastState !== s.field || Math.abs(s.clock - drawn) > .048) {
      chart(radar, s, aim, false)
      drawn = s.clock
      lastState = s.field
    }
    const captionText = (keys.pad ? '↑' : 'B') + '  Fleet strike   ×' + s.field.signals
    const detailText = s.field.terrain || (s.field.sanctuary ? '✧ Sanctuary ready   ·   ' : '') +
      (keys.pad ? '← →  Waypoint' : 'T  Waypoint   ·   M  Map')
    if (caption.textContent !== captionText) caption.textContent = captionText
    if (detail.textContent !== detailText) detail.textContent = detailText
  }
  const guide = pad => '<div><kbd>' + (pad ? '↑' : 'B') + '</kbd><span>Call a fleet strike</span></div><div><kbd>' + (pad ? '← →' : 'T') + '</kbd><span>Change waypoint</span></div><div><kbd>' + (pad ? 'Options' : 'M') + '</kbd><span>Field chart and boons</span></div>'
  return { show, menu, brief, guide }
}
