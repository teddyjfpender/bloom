// The game is paused while these details are open. Reading a sign never
// spends salvage, moves an item or starts a hold on the player's behalf.
import { acceptsMod, capacity, guns, modRows, modStation, reserveCapacity } from '../data/guns.js'
import { inks } from '../data/ink.js'
import { machines, modEffect, mods, prices, refits, refitEffects } from '../data/shop.js'
import { iconPath, useFor } from '../data/uses.js'
import { hasDetails } from './bindings.js'
import { offerOf } from './hud.js'

const places = {
  10:'Generator Hall', 12:'Plating tank', 20:'Weapon rack', 21:'Workbench', 22:'Tattoo chair',
  23:'Belt tool', 24:'Belt tool', 25:'Net winch', 26:'Trap', 30:'Passage', 31:'Bulkhead',
  40:'Salvage', 50:'Watch log'
}
const instructions = {
  10:'Start both turbines, then defend the hall for twelve seconds.',
  23:'Aim at a mooring ring and use the line to pull yourself across. Allow six seconds between throws.',
  24:'Equip the tins on your belt. Throw one into a crowd and move clear.',
  25:'Haul up a random supply or weapon. Stay close to collect the catch.',
  26:'Draw the dead into the trap before you start it. Let it cool between uses.',
  30:'Opens this route from both sides. Look for the striped threshold to find your way back.',
  31:'Block this passage for twelve seconds. Check which side you want to be on first.',
  40:'Collect this drop before it disappears.'
}
const story = {
  1:'At ebb tide, swing the crane out toward the wreck.',
  2:'Break all three shackles on the wreck, then defend the winch.',
  3:'Carry the prism to the lift at the base of the tower. You cannot sprint while carrying it.',
  4:'The lamp needs three prisms. Bring them here one at a time.',
  5:'Open the wireless hut in slack water and use the key inside.',
  7:'Light the lamp and defend the court. Aim the beam at the dead.',
  8:'Ring for Edda when she reaches the court.',
  9:'Signal the relief boat from the Mole.',
  10:'Board the boat to leave the island.',
  11:'Read the recovered page in the keeper’s log.',
  12:'Take the tower key from the fallen Diver.',
  13:'Carry this part to the matching workbench to build a machine.',
  14:'Bring the fuel to the west landing. It cuts the boat’s approach to 30 seconds.',
  15:'These dressings give you a lifeline. Hold the west landing for 45 seconds.'
}
const stats = pairs => `<dl>${pairs.map(([n,v]) => `<div><dt>${n}</dt><dd>${v}</dd></div>`).join('')}</dl>`
function weapon(state, id) {
  const g = guns[id], carried = state.arms.find(a => a.id === id)
  if (carried) return `<p>Restock your ${carried.refit ? refits[id] : g.name}.</p>` +
    stats([['Loaded',carried.mag],['Reserve',carried.reserve],['Full reserve',reserveCapacity(carried)]])
  const choice = state.arms.every(a => a.id) ? 'Replaces ' + guns[state.arms[state.me.slot].id].name : 'Fills the spare slot'
  const action = id === 20 ? 'Three-round burst' : g.auto ? 'Automatic' : 'Single shot'
  return `<p>${g.role ? g.role + ' · ' : ''}${action} · ${choice}</p>` + stats([
    ['Damage',g.pellets > 1 ? g.damage + ' × ' + g.pellets : g.damage],['Capacity',g.mag],
    ['Reserve',g.reserve],[g.single ? 'Per round' : 'Reload',g.reload + ' s']
  ])
}
function fittings(arm, id, name, words) {
  const rows = modRows[modStation(id) - 1].map(bit => {
    const ok = acceptsMod(arm.id, bit), installed = arm.mods & bit
    const effect = ok ? modEffect(arm,bit) : 'Incompatible'
    return `<li class="${bit===id?'current':''}"><b>${mods[bit].name}</b>
      <span>${effect}</span><strong>${installed?'Fitted':ok?prices.mod[bit]:'—'}</strong></li>`
  })
  return `<p>${name} · Press <kbd data-action="change">${words.change}</kbd> in play to cycle fittings.</p><ul>${rows.join('')}</ul>`
}
function description(state, target, words) {
  const m = state.me, id = m.use_id, arm = state.arms[m.slot]
  switch (m.use_kind) {
    case 20: return weapon(state,id)
    case 28: return fittings(arm,id,target,words)
    case 12: {
      const gun = guns[arm.id]
      return `<p>Refit as ${refits[arm.id] ?? gun.name}</p>` +
        (refitEffects[arm.id] ? `<p>${refitEffects[arm.id]}</p>` : '') + (gun.reserve ? stats([
        ['Damage', '×' + gun.refit_damage],['Capacity',capacity({ id:arm.id, mods:arm.mods, refit:1 })]
      ]) : '')
    }
    case 21: return `<p>${machines[id].line}.</p>`
    case 22: return `<p>${inks[id - 1].line}.</p>`
    case 50: return `<p>${story[id]}</p>`
    default: return `<p>${instructions[m.use_kind]}</p>`
  }
}
export function stationCard(state, words) {
  const m = state.me
  if (!hasDetails(m) || state.world.over) return
  const sign = useFor(state), offer = offerOf(state, sign)
  if (!offer) return
  const [title, why, cost, target] = offer
  const where = m.use_kind === 28 ? sign.category + ' bench' : places[m.use_kind]
  const icon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${iconPath(sign?.sort)}"/></svg>`
  const hint = why ? `<strong class="blocked">${why}</strong>` : `<span>Hold <kbd data-action="use">${words.use}</kbd> in play</span>`
  const card = `<div class="receipt">${icon}<div><small>Cost</small><b>${cost || 'Free'}</b></div>
      <div><small>Your salvage</small><b>${m.salvage}</b></div>${hint}</div>
    ${description(state,target,words)}`
  return { title, line: where + '  ·  Paused', card, words }
}
