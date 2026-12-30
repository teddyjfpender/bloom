// Physical button indices follow the browser's standard pad layout. The
// legends come from the same remap as the input sampler, even on a new pad.
import { buttonNames, defaultPad } from '../../afterglow/preferences.js'
import { commands, keyLabel } from './bindings.js'

const padShape = 'M7 6h10c3 0 4 4 5 10 .4 3-2 4-4 2l-3-3H9l-3 3c-2 2-4 1-4-2C3 10 4 6 7 6ZM6 10v4m-2-2h4m7 1h.1m2-2h.1'
const keyShape = 'M2 5h20v14H2ZM5 9h1m3 0h1m3 0h1m3 0h1M5 12h1m3 0h1m3 0h1m3 0h1M8 15h8'
const symbol = d => `<svg aria-hidden="true" viewBox="0 0 24 24" width="23" height="23"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/></svg>`
export const padIcon = symbol(padShape)
const face = [0,1,2,3]
const left = [6,4,8,12,14,15,13,10], right = [7,5,9,3,2,1,0,11]
const short = { slide:'Slide / crouch', change:'Cycle tool / mod', swap:'Swap / hold for tide',
  use:'Use / buy', inspect:'Inspect / details', view:'Switch view', log:'Log / map' }

export function padLayout(style, device, mapping = defaultPad) {
  const names = buttonNames(style, device)
  const layout = names.map((name, index) => ({ index, name, label:'Pause', id:'pause' }))
  for (const [id, text, , logical] of commands) {
    if (logical == null) continue
    const entry = layout[mapping[logical]]
    entry.id = id
    entry.label = short[id] || text
  }
  return layout
}

function diagram(rows) {
  const shapes = rows[0].name === '×'
  const dx = shapes ? 119 : 207, dy = shapes ? 159 : 248
  const lx = shapes ? 207 : 119, ly = shapes ? 248 : 159
  const hint = i => `<title>${rows[i].name} · ${rows[i].label}</title>`
  const part = (i,x,y,body) => `<g class="part" data-physical="${i}" transform="translate(${x} ${y})">${hint(i)}${body}</g>`
  const rubber = '<circle r="44" fill="#0a161a" stroke="#ffffff29" stroke-width="2"/><circle r="39" fill="url(#well)"/>'
  const stick = (i,x,y,label) => `
    <g transform="translate(${x} ${y})">${rubber}</g>
    ${part(i,x,y,`<g data-stick="${i-10}"><circle r="31" class="cap" stroke-width="3"/><circle r="24" fill="#08121577" stroke="#ffffff45"/>
      <circle r="28" fill="none" stroke="#ffffff29" stroke-width="2" stroke-dasharray="1 3"/><text y="5">${rows[i].name}</text></g>`)}
    <path d="M${x} ${y+47}V369" class="leader"/>
    <text x="${x}" y="394" class="stick-label">${label}</text>`
  const shoulder = (i,x,y,label) => part(i,x,y,`<rect x="-42" y="-16" width="84" height="32" rx="12" class="cap"/>
    <text y="5">${rows[i].name}</text>${label ? '<rect transform="scale(0,1)" data-pressure="'+i+'" x="-32" y="10" width="64" height="3" rx="1.5" fill="#ffc163"/>' : ''}`)
  const arrow = i => {
    const a = [0,180,270,90][i-12]
    return part(i,dx,dy,`<g transform="rotate(${a})"><path class="cap" d="M-12-41 Q0-45 12-41L11-15 0-5-11-15Z"/>
      <path class="glyph" d="M-6-24 0-31 6-24Z"/></g>`)
  }
  const action = i => part(i,[481,521,441,481][i],[199,159,159,119][i],`<circle r="18.7" fill="#04090d"/>
    <circle r="16.6" class="cap"/><text y="${shapes?7:6}" class="face">${rows[i].name}</text>`)
  const side = (i,x) => part(i,x,118,`<rect x="-9" y="-17" width="18" height="34" rx="9" class="cap"/>
    <path d="${i===8?'M-4-1h6v6h-6zM-2-4h6v6':'M-4-4h8m-8 4h8m-8 4h8'}" fill="none" stroke="currentColor" stroke-width="1.6"/>`)
  const grip = `<path d="M117 76C62 77 37 142 19 254 7 334 10 377 47 378 79 378 109 317 146 268L221 189 209 86Z" fill="url(#wing)" stroke="#869894" stroke-width="2"/>
    <path d="M23 310Q25 248 45 182L86 285 40 368Q20 357 23 310Z" fill="url(#knurl)" opacity=".4"/>
    <path d="M23 296Q42 163 63 133" stroke="#d6ebdf" fill="none" stroke-width="2" opacity=".36"/>`
  return `<svg viewBox="0 0 600 408" class="diagram" role="img" aria-label="Controller layout. Left stick moves, right stick looks. Choose an action beside the diagram to rebind its button.">
    <defs>
      <linearGradient id="shell" x2=".1" y2="1"><stop stop-color="#697e7d"/><stop offset=".37" stop-color="#34484a"/><stop offset="1" stop-color="#142329"/></linearGradient>
      <linearGradient id="wing" x2=".9" y2=".5"><stop stop-color="#4e6563"/><stop offset=".51" stop-color="#293e40"/><stop offset="1" stop-color="#09141a"/></linearGradient>
      <radialGradient id="well"><stop stop-color="#35484b"/><stop offset=".75" stop-color="#19252a"/><stop offset="1" stop-color="#090d11"/></radialGradient>
      <linearGradient id="cap" x2="0" y2="1"><stop stop-color="#465657"/><stop offset="1" stop-color="#121c22"/></linearGradient>
      <pattern id="knurl" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r=".9" fill="#cbded2"/></pattern>
    </defs>
    ${shoulder(6,121,24,true)}${shoulder(7,479,24,true)}
    ${shoulder(4,121,64)}${shoulder(5,479,64)}
    ${grip}<g transform="translate(600 0) scale(-1 1)">${grip}</g>
    <path d="M124 75Q300 85 476 75C549 71 583 201 505 232L438 277Q423 308 378 292L349 276H251L222 292Q177 308 162 277L95 232C17 201 51 71 124 75Z" fill="url(#shell)" stroke="#a9bcb4" stroke-width="1.8"/>
    <path d="M106 236 Q157 235 184 182H416Q443 235 494 236L437 275Q420 308 373 285L349 271H251L227 285Q180 308 163 275Z" fill="#0f2025"/>
    <circle cx="481" cy="159" r="65" fill="#16272955" stroke="#0e1a1d66" stroke-width="2"/>
    ${shapes ? '<path d="M204 87Q300 92 396 87L378 171Q376 184 359 184H241Q224 184 222 171Z" fill="#142428" stroke="#0b1419" stroke-width="4"/><path d="M209 94 226 170Q230 178 237 178H364Q373 178 376 170L391 94" fill="none" stroke="#84c7b6" stroke-width="2"/>' : ''}
    <g fill="#a5bab2"><path d="m300 109 6 18 17 6-17 6-6 18-6-18-17-6 17-6Z"/><circle cx="300" cy="133" r="15" stroke="#d1e6d6" fill="none"/></g>
    <g fill="url(#knurl)"><rect x="276" y="192" width="48" height="15" rx="6"/></g>
    <circle cx="${dx}" cy="${dy}" r="52" fill="#111f24" stroke="#ffffff2b" stroke-width="2"/>
    ${[12,13,14,15].map(arrow).join('')}${face.map(action).join('')}
    ${side(8,shapes?184:218)}${side(9,shapes?416:382)}
    ${stick(10,lx,ly,'Move')}${stick(11,393,248,'Look')}
  </svg>`
}

const styles = { auto:'Auto', abxy:'ABXY', shapes:'○ △ □ ×', bayx:'BAYX' }
export const nextStyle = style => {
  const all = Object.keys(styles)
  return all[(all.indexOf(style) + 1) % all.length]
}

export function controlPanel(pad, settings, layout, device, capture = null, testing = false) {
  const row = ({ id, name, label, index, fixed = false }) => {
    const pending = capture?.id === id
    const main = pad ? `data-physical="${index}"` : ''
    return `<button class="binding${pending ? ' on' : ''}" id="bind-${id}" ${main} ${fixed || id==='pause'?'disabled':''}>
      <span>${label}</span><small>${pending?'Listening…':name}</small></button>`
  }
  const rows = padLayout(settings.prompts, device, layout.pad ?? settings.pad)
  const column = keys => `<div class="legend">${keys.map(i => row(rows[i])).join('')}</div>`
  const board = pad
    ? `<div class="pad-map">${column(left)}${diagram(rows)}${column(right)}</div>`
    : `<div class="key-map">${commands.map(([id, label]) => row({ id, label:id==='inspect'?'Inspect / details':label, name:keyLabel(layout.keys[id]) })).join('')}
       ${row({id:'look',label:'Look',name:'Mouse',fixed:true})}
       ${row({id:'pause',label:'Pause',name:'Esc'})}</div>`
  return `<div class="guide-head">
    <button id="controller" aria-pressed="${pad}">${padIcon} Controller</button>
    <button id="keyboard" aria-pressed="${!pad}">${symbol(keyShape)} Keyboard &amp; mouse</button>
    ${pad ? `<button id="prompts">Symbols <b>${styles[settings.prompts]}</b></button>` : ''}
  </div>
  ${board}
  <div class="guide-actions">
    <button id="back">Back</button>
    ${pad ? `<button id="test-pad" aria-pressed="${testing}">${testing?'End test':'Test buttons'}</button>` : ''}
    <button id="reset">${pad ? 'Use profile bindings' : 'Reset keys'}</button>
  </div>`
}

// Cache the SVG and its legend together. No DOM queries or writes while
// the pad is idle. This sampler only exists on the controller page.
export function livePad(root) {
  const parts = [...root.querySelectorAll('.part')].map(el => {
    const i = +el.dataset.physical
    const key = root.querySelector(`button[data-physical="${i}"]`)
    if (!key.disabled) el.addEventListener('click', () => key.click())
    for (const node of [el,key]) {
      node.addEventListener('pointerenter', () => set('lit',true))
      node.addEventListener('pointerleave', () => set('lit',false))
    }
    key.addEventListener('focus', () => set('selected',true))
    key.addEventListener('blur', () => set('selected',false))
    const set = (cls, on) => { key.classList.toggle(cls,on); el.classList.toggle(cls,on) }
    return { i, set, pressure:el.querySelector('[data-pressure]'), value:0 }
  })
  const sticks = [...root.querySelectorAll('[data-stick]')].map(el => ({ el, start:2*el.dataset.stick, x:0, y:0 }))
  return raw => {
    for (const p of parts) {
      const v = raw?.buttons[p.i] || 0
      if (v === p.value) continue
      if ((v > .3) !== (p.value > .3)) p.set('down',v > .3)
      if (p.pressure) p.pressure.setAttribute('transform',`scale(${v},1)`)
      p.value = v
    }
    for (const s of sticks) {
      const x = Math.round((raw?.axes[s.start] || 0)*11), y = Math.round((raw?.axes[s.start+1] || 0)*11)
      if (x !== s.x || y !== s.y) s.el.setAttribute('transform',`translate(${x} ${y})`)
      s.x = x; s.y = y
    }
  }
}
