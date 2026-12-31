// An opt-in chart, projected on x/z like the keeper’s log. The last blow
// and earlier contacts each select their own attacker, even before arrival.
import { kin } from '../data/kin.js'
import { map, floors, edges, blocks, floorAt } from '../data/map.js'

const hazards = [
  ['Mooring block', 'When the Diver lifts a block, move across the throw.'],
  ['Blast', 'Put more distance between you and the explosion.'],
  ['Live water', 'Leave the water before setting off a charge.'],
  ['Wave', 'Get off the Mole when the swell comes in.'],
  ['Lightning', 'Move clear of the strike before it lands.'],
  ['Deep water', 'Make for the nearest steps as the tide comes in.'],
  ['Burning glass', 'Cross behind the beam as it follows the dead.'],
  ['Stator', 'Stay outside the spinning core in the hall.'],
  ['Boat cradle', 'Keep to the sides of the boathouse when the boat runs.'],
  ['Deep freeze', 'Leave the ice cellar before the cold sets in.'],
  ['Crane hook', 'Wait for the hook to pass before you cross.']
]
const approach = { 1:'Wall', 3:'Window', 5:'Inlet' }
const areas = [ ...map.floors, ...map.ramps ]

function entryName(entry) {
  const area = areas[floorAt(entry.x, entry.z)]
  const name = area?.name
  if (!name || !area.box) return approach[entry.kind]
  const [x,z,r,b] = area.box
  const distances = [entry.z-z,r-entry.x,b-entry.z,entry.x-x]
  const edge = ['North','East','South','West'][distances.indexOf(Math.min(...distances))]
  return `${name} · ${edge.toLowerCase()} ${approach[entry.kind].toLowerCase()}`
}

const source = h => kin[h.kind]?.name ?? hazards[h.kind-32]?.[0] ?? 'Impact'
function counter(h) {
  if (hazards[h.kind-32]) return hazards[h.kind-32][1]
  if (h.grip) return 'Use the boathook to break the grip before it drains your health.'
  if (h.act === 4) return 'Cut across the leap as the Slip coils. It can’t turn in the air.'
  if (h.act === 6) return 'Bait the charge into a wall and step aside to crack its plate.'
  if (h.kind === 5) return 'Back out of the burst. Keep more than 3.2 m between you.'
  if (h.kind === 7) return h.act === 12 ? 'Jump the low shock wave, then take a shot at the hose.' : 'Sever the hose, then aim for the exposed helmet.'
  return 'Sidestep when the shoulder drops. Hook a running Hand low to trip it.'
}
const seconds = ticks => (ticks/60).toFixed(2)
const short = value => +value.toFixed(2)
export function brief(tape, h=tape.at(-1).hit) {
  const attack = h.grip ? 'Grip' : ({2:'Lunge',4:'Pounce',6:'Charge',8:'Burst',10:'Swing',11:'Slam',12:'Shock wave'})[h.act]
  return {
    name:source(h),
    contact:h.side ? `${h.side} · ${h.distance.toFixed(1)} m` : 'Environmental damage',
    entry:h.entry && entryName(h.entry),
    attack:h.began ? `${attack ?? 'Strike'} · ${seconds(h.tick-h.began)} s to contact` : attack,
    tip:counter(h)
  }
}

// Fit both tracks to the same north-up chart. A long pursuit may have
// started before the clip. Never draw a straight line across a missing leg.
function bounds(tape) {
  let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity
  function add(x,z) { l=Math.min(l,x); r=Math.max(r,x); t=Math.min(t,z); b=Math.max(b,z) }
  // Keep the scale and walls stationary when the next threat changes.
  const seen=new Set()
  for (const {hit} of tape) {
    if (!hit?.id || seen.has(hit.id)) continue
    seen.add(hit.id)
    if (hit.entry) add(hit.entry.x,hit.entry.z)
    for (const p of tape) if (p.id[hit.slot]===hit.id) add(p.xz[hit.slot*2],p.xz[hit.slot*2+1])
  }
  for (const p of tape) add(p.x,p.z)
  const height = Math.max(15,b-t+6,(r-l+6)/1.48), width = height*1.48
  return { x:(l+r-width)/2, z:(t+b-height)/2, width, height }
}

function card(tape) {
  const {x,z,width,height} = bounds(tape)
  const scale = width/30
  const paths = (tests) => edges.filter(tests).map(({box:[x,z,r,b]})=>`M${x} ${z}L${r} ${b}`).join('')
  const rect = ({box:[x,z,r,b],round}) => `<rect x="${x}" y="${z}" width="${r-x}" height="${b-z}" rx="${round ? (r-x)/2 : 0}"/>`
  const arrivals = tape.some(p=>p.hit?.entry) ? '<g id="trace-entry"><path d="M0 -.57L.57 0 0 .57 -.57 0Z" fill="#19313b" stroke="#ffc163" stroke-width=".14"/></g>' : ''
  const grid = `<pattern id="trace-grid" width="2" height="2" patternUnits="userSpaceOnUse"><path d="M2 0H0V2" fill="none" stroke="#8eb5b41c" stroke-width=".06"/></pattern>`
  return `<svg viewBox="${x} ${z} ${width} ${height}" role="img" aria-label="Your route in teal. The approaching attacker is ringed in coral. North is up.">
    <defs>${grid}</defs>
    <g fill="#214146">${floors.filter(f=>!f.reach).map(rect).join('')}</g>
    <rect x="${x}" y="${z}" width="${width}" height="${height}" fill="url(#trace-grid)"/>
    <g fill="#10262b" stroke="#527376" stroke-width=".07">${blocks.map(rect).join('')}</g>
    <g fill="none" stroke-linecap="round"><path stroke="#95b7af" stroke-width=".13" d="${paths(e=>!e.door)}"/>
      ${Object.keys(map.doors).map((_,i)=>`<path data-gate="${1<<i}" stroke="#ab9272" stroke-width=".22" stroke-dasharray=".45 .24" d="${paths(e=>e.door===i+1)}"/>`).join('')}
      <path id="trace-me" stroke="#83dccb" stroke-width="${.15*scale}"/>
      <path id="trace-foe" stroke="#ff876f" stroke-width="${.15*scale}" stroke-dasharray="${.34*scale} ${.28*scale}"/>
    </g>${arrivals}<g id="trace-actors"></g>
    <g fill="#e0ece6" stroke="#e0ece6" transform="translate(${x+1.3*scale} ${z+1.35*scale}) scale(${scale})"><path d="M0 -.58L.36 .5 0 .21 -.36 .5Z" stroke="none"/><text x="0" y="1.41" text-anchor="middle" stroke="none" font-size=".78">N</text></g>
    <g transform="translate(${x+1.3*scale} ${z+height-1.1*scale})"><path d="M0 -${.24*scale}V0H5V-${.24*scale}" stroke-width="${.09*scale}" fill="none" stroke="#c6d9d2"/><text fill="#c6d9d2" font-size="${.72*scale}" x="${5+.35*scale}" y=".1">5 m</text></g>
  </svg>`
}

function report(tape,h) {
  const info=brief(tape,h)
  const label = (title,body) => body ? `<dt>${title}</dt><dd>${body}</dd>` : ''
  const hits=tape.filter(p=>p.hit)
  const title=h===tape.at(-1).hit ? 'Final blow' : 'Hit '+(hits.findIndex(p=>p.hit===h)+1)+' of '+hits.length
  const from=h.entry ? info.entry+' · '+seconds(h.tick-h.entry.tick)+' s earlier' : null
  return `<h2>${title}</h2><strong>${info.name}</strong><p>${info.contact}</p>
    <dl>${label('Entered through',from)}${label('Attack',info.attack)}</dl>
    <p class="counter">${info.tip}</p>`
}

function legend(h) {
  return `<span class="player">You</span>${h.id ? '<span class="attacker">Attacker</span>' : ''}${h.entry ? '<span class="entry">Entry</span>' : ''}<span>Other dead</span>`
}

export function review(tape, button) {
  const h = tape.at(-1).hit
  const span = h.tick-tape[0].tick
  const at = tick => short(100*(tick-tape[0].tick)/(span||1))
  const ticks = tape.filter(p=>p.hit).map(p=>`<i style="left:${at(p.tick)}%" title="${source(p.hit)} · ${seconds(h.tick-p.tick)} s before fall"></i>`).join('')
  return `<section class="trace">
    <div class="plot">${card(tape)}
      <div class="stamp"><span id="trace-clock"></span><b id="trace-vitals"></b></div>
      <div class="legend">${legend(h)}</div>
    </div>
    <div class="report" aria-live="polite">${report(tape,h)}</div>
    </section>
    <div class="spool"><div>${ticks}</div><input id="scrub" type="range" min="0" max="${span}" value="${span}" aria-label="Time in the final approach"></div>
    ${button('roll','Play','Real time') + button('earlier','Previous hit','L1 / LB') + button('later','Next hit','R1 / RB') + button('back','Back','Results')}`
}

function path(tape,end,slot,id) {
  let d='', lastX, lastZ
  for (let i=0;i<=end;i++) {
    const p=tape[i]
    if (id && p.id[slot]!==id) { lastX=undefined; continue }
    const x=id?p.xz[slot*2]:p.x, z=id?p.xz[slot*2+1]:p.z
    if (x===lastX && z===lastZ) continue
    const move=lastX===undefined || (lastX-x)**2+(lastZ-z)**2>4
    d+=`${move?'M':'L'}${short(x)} ${short(z)}`
    lastX=x; lastZ=z
  }
  return d
}

function figures(p,h,scale) {
  let ink=''
  for(let i=0;i<p.id.length;i++) {
    if (!p.id[i] || p.id[i]===h.id) continue
    ink+=`<circle cx="${p.xz[i*2]}" cy="${p.xz[i*2+1]}" r="${.24*scale}" fill="${p.entering[i]?'none':'#c8d3c6'}" stroke="#c8d3c6" stroke-width="${.07*scale}"/>`
  }
  const seen = h.id && p.id[h.slot]===h.id
  const close = h.id && p.tick===h.tick
  if (seen || close) {
    const x=close?h.x:p.xz[h.slot*2], z=close?h.z:p.xz[h.slot*2+1]
    const winding=h.began && p.tick>=h.began
    ink+=`<g transform="translate(${x} ${z}) scale(${scale})" fill="#ff8067"><circle r=".36"/><circle r="${winding ? .8 : .6}" stroke="#ff8067" stroke-width=".1" fill="none"/></g>`
  }
  // Positive Watch yaw turns to the left. The pointer shows heading, not FOV.
  return ink+`<g transform="translate(${p.x} ${p.z}) rotate(${-p.yaw*180/Math.PI}) scale(${scale})"><path fill="#83dccb" stroke="#0e2428" stroke-width=".09" d="M0 -1.05L.55 .56 0 .3 -.55 .56Z"/></g>`
}

export function mountReview(root,tape) {
  const $ = id => root.querySelector('#'+id)
  const fatal=tape.at(-1).hit, start=tape[0].tick, scale=bounds(tape).width/30
  const scrub=$('scrub'), roll=$('roll'), gates=root.querySelectorAll('[data-gate]')
  const contacts=tape.filter(p=>p.hit).map(p=>p.hit)
  const hits=contacts.map(h=>h.tick)
  const entry=$('trace-entry'), details=root.querySelector('.report'), key=root.querySelector('.legend')
  let frame=0, at=fatal.tick, index=-1, current=null
  function show(tick) {
    at=Math.min(fatal.tick,Math.max(start,tick))
    scrub.value=at-start
    const i=tape.findLastIndex(p=>p.tick<=at)
    if (i===index) return
    index=i
    const p=tape[i], time=fatal.tick-p.tick
    const h=contacts.find(h=>p.tick<=h.tick)
    if (h!==current) {
      current=h
      details.innerHTML=report(tape,h)
      key.innerHTML=legend(h)
      if (entry) {
        entry.style.display=h.entry ? '' : 'none'
        if (h.entry) entry.setAttribute('transform',`translate(${h.entry.x} ${h.entry.z}) scale(${scale})`)
      }
    }
    const label=time?'−'+seconds(time)+' s':'Fall'
    $('trace-clock').textContent=label
    $('trace-vitals').textContent=Math.ceil(p.hp)+' HP'
    scrub.setAttribute('aria-valuetext',time ? seconds(time)+' seconds before fall, '+Math.ceil(p.hp)+' health' : 'Fall')
    $('trace-me').setAttribute('d',path(tape,i))
    $('trace-foe').setAttribute('d',h.id ? path(tape,i,h.slot,h.id) : '')
    for (const gate of gates) gate.style.display=p.open & +gate.dataset.gate ? 'none' : ''
    if (entry && h.entry) entry.style.opacity=p.tick<h.entry.tick ? .42 : 1
    $('trace-actors').innerHTML=figures(p,h,scale)
  }
  function stop() {
    if (frame) cancelAnimationFrame(frame)
    frame=0
    roll.firstElementChild.textContent='Play'
  }
  function toggle() {
    if (frame) return stop()
    const from=at===fatal.tick ? start : at, began=performance.now()
    function play(now) {
      show(from+Math.floor((now-began)*.06))
      if (at<fatal.tick && !document.hidden) frame=requestAnimationFrame(play)
      else stop()
    }
    roll.firstElementChild.textContent='Pause'
    show(from)
    frame=requestAnimationFrame(play)
  }
  function seek(tick) { stop(); show(tick) }
  function jump(sign) {
    seek(sign<0 ? hits.findLast(t=>t<at)??start : hits.find(t=>t>at)??fatal.tick)
  }
  scrub.oninput=()=>seek(start+Number(scrub.value))
  show(fatal.tick)
  return { stop, toggle, jump, step:sign=>seek(at+sign*30) }
}
