import { guns, acceptsMod, modern, EXTENDED, RAPID } from '../../breakwater/data/guns.js'
import { mods, modEffect, refits, winds, kits } from '../../breakwater/data/shop.js'
import { runs, SIX_NAMES, openingPair, DEAD_LETTERS } from '../../breakwater/data/runs.js'
import { letters } from '../../breakwater/data/letters.js'
import { provision } from '../../breakwater/loop/voyage.js'
import { kin } from '../../breakwater/data/kin.js'
import { icon } from './icons.js'
import { enemies, weapons, isModel, limits, fits } from './review.js'
import { locations } from './island.js'

export function element(tag, text, style) {
  const e = document.createElement(tag)
  if (style) e.className = style
  if (text !== undefined) e.textContent = text
  return e
}
export function button(title, action, symbol) {
  const b = element('button', symbol ? '' : title)
  if (symbol) { b.append(icon(symbol)); b.ariaLabel = b.title = title }
  b.type = 'button'
  b.onclick = action
  return b
}
export const pressed = (e, on) => e.setAttribute('aria-pressed', String(!!on))
const label = (name, input) => {
  const field = element('label', undefined, 'field')
  field.append(element('span', name), input)
  return field
}

export function showPanel(box, v, apply) {
  box.replaceChildren()
  function group(name) {
    const section = element('section', undefined, 'group')
    section.append(element('h3', name))
    box.append(section)
    return section
  }
  function choice(key, name, pairs, cycle = false) {
    const input = element('select')
    input.id = key
    input.ariaLabel = name
    for (const [id, title] of pairs) input.add(new Option(title, id))
    input.value = v[key]
    input.onchange = () => apply({ [key]: typeof v[key] === 'number' ? +input.value : input.value })
    if (!cycle) return label(name, input)
    const stepper = element('div', undefined, 'stepper')
    const move = dir => { input.selectedIndex = (input.selectedIndex + dir + pairs.length) % pairs.length; input.onchange() }
    stepper.append(input, button('Previous ' + name, () => move(-1), 'left'), button('Next ' + name, () => move(1), 'right'))
    return stepper
  }
  function segments(key, name, list) {
    const group = element('div', undefined, 'segmented')
    group.role = 'group'
    group.ariaLabel = name
    for (const [id, text] of Object.entries(list)) {
      const b = button(text, () => apply({ [key]: id }))
      pressed(b, id === v[key])
      group.append(b)
    }
    return group
  }
  function check(key, title) {
    const input = element('input')
    input.id = key
    input.type = 'checkbox'
    input.checked = v[key]
    input.onchange = () => apply({ [key]: input.checked })
    return label(title, input)
  }
  function integer(key, title) {
    const input = element('input')
    const [min, max] = limits[key]
    Object.assign(input, { id: key, type: 'number', value: v[key], min, max })
    input.onchange = () => {
      if (input.value && input.validity.valid) apply({ [key]: +input.value })
      else input.value = v[key]
    }
    return label(title, input)
  }

  if (v.subject === 'weapon' || v.subject === 'play') {
    if (v.subject === 'play') {
      const play = group('Playtest')
      play.append(choice('run','Run',runs.map((r,i)=>[i,r.name])))
      if (v.run===DEAD_LETTERS) {
        play.append(element('p','Two minutes from the first bell. '+letters[v.gun].task+' for double points.','panel-note'))
      } else if (v.run) {
        const waves = runs[v.run].plan.map((name,i)=>[i+1,(i+1)+' · '+name])
        if (v.run===1) waves.push([4,'Hold the landing'])
        play.append(choice('round','Start',waves))
        if (v.run>1) {
          const prior=runs[v.run-1]
          play.append(choice('legacy','From '+prior.name,[[0,'Standalone'],...prior.routes.map((r,i)=>[i+1,r.name])]))
          if (v.legacy) play.append(element('p',provision(v.run,v.legacy),'panel-note'))
        }
        if (v.round>1) play.append(choice('route','Route',runs[v.run].routes.map((r,i)=>[i+1,r.name])))
      } else play.append(integer('round', 'Start round'),check('power','Power on'),check('open','Open doors'))
      play.append(choice('wind','Wind',winds.map((w,i)=>[i,w.name])))
      if (v.run!==DEAD_LETTERS) play.append(choice('kit','Starting kit',kits.map((k,i)=>[i,k.name])))
      play.append(integer('seed','Seed'),
        element('p', 'Press Play to use a controller or keyboard. Click the scene to aim with the mouse. WASD moves, R reloads, Esc pauses. Setup changes restart the round.', 'panel-note'))
    }
    const arm = group(v.subject === 'weapon' ? 'Weapon' : 'Loadout')
    const relay=v.subject==='play' && v.run===SIX_NAMES
    const attack=v.subject==='play' && v.run===DEAD_LETTERS
    const pair=relay ? openingPair(v.gun,v.round) : null
    const active=pair?.[0] ?? v.gun
    arm.append(choice('gun', relay ? 'Opening weapon' : 'weapon', (relay || attack ? modern : weapons).map(id => [id, guns[id].name]), true))
    if (v.subject === 'weapon') {
      arm.append(segments('grip', 'Presentation', { weapon: 'Model', held: 'Held', first: 'First person' }))
      if (v.grip !== 'first') arm.append(choice('focus', 'Focus', [['weapon','Full weapon'],['grip','Grip'],['sights','Sights'],['muzzle','Muzzle']]))
    }
    if (relay) arm.append(element('p','Issued pair · '+pair.map(id=>refits[id]).join(' + '),'panel-note'))
    else if (attack) arm.append(element('p','Issued refit · '+refits[v.gun]+' · Extended Mags · Rapid Fire','panel-note'))
    else if (v.subject==='play' && v.run===3 && refits[v.gun]) arm.append(element('p','Issued refit · '+refits[v.gun],'panel-note'))
    else if (refits[v.gun]) arm.append(check('refit', 'Refit · ' + refits[v.gun]))
    if (fits(active)) {
      const list = element('div', undefined, 'checks')
      for (const [id, mod] of Object.entries(mods)) {
        const field = element('label'), input = element('input')
        const issued=attack && (+id===EXTENDED || +id===RAPID)
        Object.assign(input, { type: 'checkbox', checked: issued || !!(v.mods & +id), disabled: issued || !acceptsMod(active, +id) })
        field.title = issued ? 'Issued for Dead Letters' : input.disabled ? 'Unavailable on this weapon' : modEffect({ id:active, refit:relay || attack || v.refit, mods:v.mods }, +id)
        input.onchange = () => apply({ mods: v.mods ^ +id })
        field.append(input, mod.name)
        list.append(field)
      }
      group(relay ? 'Fittings · '+guns[active].name : 'Fittings').append(list)
    }
  } else if (v.subject === 'zombie') {
    group('Zombie').append(choice('enemy', 'zombie', enemies.map(i => [i, kin[i].name]), true), integer('seed', 'Variant seed'))
  } else {
    group('Location').append(choice('location', 'location', Object.entries(locations), true),
      check('night','Night'), check('power','Power on'), check('open','Open doors'))
  }
  if (isModel(v)) {
    const input = element('input'), out = element('output'), field = label('Intensity', input)
    Object.assign(input, { type: 'range', id: 'intensity', min: limits.intensity[0], max: limits.intensity[1], step: .05, value: v.intensity })
    const read = () => { out.value = Math.round(input.value * 100) + '%' }
    input.oninput = () => { read(); apply({ intensity: +input.value }, { slide: true }) }
    input.onchange = () => apply({ intensity: +input.value }, { end: true })
    read()
    field.append(out)
    group('Viewport').append(segments('overlay', 'Overlay', { none: 'Shaded', skeleton: 'Skeleton', wireframe: 'Wireframe' }),
      choice('light', 'Light', [['studio','Studio'],['daylight','Daylight'],['dusk','Dusk']]), field)
  }
}

export function showMetrics(list, metrics) {
  const labels = Object.keys(metrics)
  if (list.dataset.labels !== labels.join()) {
    list.dataset.labels = labels.join()
    list.replaceChildren(...labels.flatMap(k => [element('dt', k), element('dd')]))
  }
  labels.forEach((key, i) => {
    const dd = list.children[2*i+1], val = metrics[key]
    const text = typeof val === 'number' ? val.toLocaleString('en-US') : String(val)
    if (dd.textContent !== text) dd.textContent = text
  })
}
