// The illuminated cards share a small set of marks with the inventory and
// the two roads. Draw once per draft, including when two drafts touch.
import { nextTrial, trials } from './pilgrimage.js'

const familyName = { dash: 'Dash', blade: 'Blade', gun: 'Gun', aid: 'Aid', sun: 'Sunblade', bind: 'Gravebind' }
const marks = {
  dash: 'M2 16 10 5h3l-4 8 5-4 8-3-8 10-8 3 4-5-8 4m11-4 4-3',
  blade: 'M6 17 19 3l2 1-1 4-13 10m-3-5 7 7m-4-3-4 4',
  gun: 'M3 13V8h18v4H10l-1 2-2 6H3l3-7Zm8-1v4h3l1-4M6 5l3 3m9-2v4',
  aid: 'M12 2 5 5v8q0 4 7 9 7-5 7-9V5Zm0 5v9m-4-6h8',
  sun: 'M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2M7 12a5 5 0 1 0 10 0a5 5 0 0 0-10 0',
  bind: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 5l5 7-5 7-5-7Z',
  name: 'M2 5q5-2 10 1 5-3 10-1v13q-5-1-10 1-5-2-10-1ZM12 6v13'
}
const mark = name => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${marks[name] || marks.aid}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></svg>`
const family = o => familyName[o.family] ? o.family : 'aid'
const action = { gun: 'fire', dash: 'dash', blade: 'strike' }
export function movePrompt(p, keys) {
  const start = p.journey.loadout?.find(b => b.starter)
  const movement = `Move with ${keys.move}.`
  if (!start) return movement
  const use = keys[action[start.family]]
  if (p.stage === 1 && p.journey.trial) {
    const tips = {
      dash: `${keys.pad ? keys.move : 'W'} + ${use} to break a seal`,
      gun: `${keys.aim} to aim. ${use} to fire.`,
      blade: `${use} to strike. Kills send out ghost swords.`
    }
    return tips[start.family]
  }
  return `${movement} ${use} for ${start.name}.`
}
const repeat = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join('')
const mirror = (paths, x = 100) => paths + `<g transform="translate(${2 * x} 0)scale(-1 1)">${paths}</g>`

// A resonant bell, three swords through the veil, a wheellock spitting
// lightning, and the brazier carried by the warders.
const seals = {
  sun: `<g transform="rotate(32 100 95)">
    <circle cx="100" cy="92" r="40" stroke-width="2"/><circle cx="100" cy="92" r="31" stroke-dasharray="3 4"/>
    ${repeat(12, i => `<path transform="rotate(${i * 30} 100 92)" d="M96 50 100 27 104 50z" fill="currentColor"/>`)}
    <path d="M91 120V55L100 8 109 55V120L100 128Z" fill="var(--ink)"/><path d="M100 12v106l-7-5V55Z" fill="currentColor"/>
    <path d="M65 106 84 119H116L135 106 128 123 105 130V155L100 167 95 155V130L72 123Z" fill="currentColor"/>
    <path d="M62 155A65 65 0 0 1 56 40L49 51 45 43 66 30 62 54 57 45A59 59 0 0 0 62 155" fill="currentColor"/>
  </g>`,
  bind: `<path d="M100 24 151 102 100 169 49 102Z" fill="var(--ink)"/>
    ${repeat(6, i => `<g transform="rotate(${i*60} 100 96)"><path d="M100 13l-7 20 7 9 7-9Z" fill="currentColor"/><circle cx="100" cy="56" r="9"/><path d="M100 59 90 80 100 95 110 80Z" fill="currentColor"/></g>`)}
    <ellipse cx="100" cy="96" rx="78" ry="27" stroke-width="2"/><ellipse cx="100" cy="96" rx="69" ry="21" stroke-dasharray="5 4"/>
    <path d="M100 62 121 96 100 130 79 96Z" fill="var(--ink)"/><path d="M100 74 110 96 100 118 90 96Z" fill="currentColor"/>`,
  dash: `<g transform="rotate(-14 100 100)">
    <path d="M72 69 48 58 24 29Q25 54 61 83L27 69Q33 84 66 95L40 92Q48 102 64 109M127 72 153 62 179 31Q176 61 139 87L174 72Q164 91 133 98L161 95Q153 105 136 111" fill="currentColor" fill-opacity=".6"/>
    <path d="M85 48 100 23 115 48 100 65ZM100 27v32M92 40h16"/>
    <path d="M90 132a11 11 0 1 0 20 0l-2-10H92Z" fill="currentColor"/>
    <path d="M48 131C74 108 50 58 92 53h16c42 5 18 55 44 78l-1 5H49Z" fill="var(--ink)"/>
    <path d="M48 130q52-7 104 0l-1 4q-51-6-102 0Zm23-55q28-14 58 0l2 6q-31-13-62 0Zm-5 35q34-8 68 0l4 8q-38-8-76 0Z" fill="currentColor"/>
    <path d="M62 121q38-9 76 0M68 86q32-14 64 0M76 67q24-13 48 0M80 88l-5 15 13-18M123 88l4 15-12-18M89 52v-4h22v4"/>
    <path d="M100 74 92 91l8 18 8-18Z" fill="currentColor"/>
    <path d="M100 81v19" stroke="var(--ink)"/>
    <path d="M51 107q-24 17-18 29t42 15m65-30q30 10 29 18t-37 12M58 144q-18-3-19-12m104 13q15-4 13-10" fill="none"/>
  </g>`,
  blade: `${mirror(`<g transform="rotate(-35 100 109)" opacity=".72">
    <path d="M96 67v70l4 22 4-22V67Z" fill="var(--ink)"/><path d="M100 45v85M79 73l9-9h24l9 9-21-5ZM100 39l-3 4 3 5 3-5Z" fill="currentColor"/>
  </g>`)}
  <path d="M90 65v75l10 36 10-36V65Z" fill="var(--ink)"/>
  <path d="M91 64v74l9 34V64ZM100 17l-7 9 7 10 7-10Z" fill="currentColor"/>
  <path d="M96 35v21h8V35ZM53 73l12-15 25 1 10-11 10 11 25-1 12 15-16-8-18 1-13 13-13-13-18-1Z" fill="var(--ink)"/>
  <path d="M96 37l8 5-8 1 8 5m-13 14-26-2-7 8m78-6h-27m-4 17v59l-4 18M100 52l-6 11 6 9 6-9Z" fill="currentColor"/>
  <path d="M96 80v60" stroke="var(--ink)"/>
  <path d="M44 118q17 29 35 32m-43-37q6 17 14 24m107-21q-9 25-37 36m43-37-5 13" fill="none"/>`,
  gun: `<path d="M80 57 50 68 67 41 28 60l29-9-17 26ZM124 111 152 103 142 125 179 103 139 137 142 112ZM133 52l-2-27-8 20 5-7Z" fill="currentColor" stroke-width="1"/>
    <g transform="rotate(-29 100 100)">
    <path d="M82 107q-6 28 17 19t18-23M88 107q2 10 13 10m-7-33q8-8-2-14l9 4v10M72 92Q63 77 50 80l2-9q21-2 23 12l10 3" fill="none" stroke-width="4"/>
    <path d="M49 90h109v19H84c-21 0-35 17-35 37l-19-5q-2-21 21-36Z" fill="var(--ink)"/>
    <path d="M80 86h86v12H88Zm-35 57q0-22 20-32-25 2-31 28ZM115 102h37v4h-37Z" fill="currentColor"/>
    <path d="M153 89h16v5h-16M120 87v11m5-11v11m4-11v11m-23-11v11m55-10v10M95 92h60" stroke="var(--ink)"/>
    <path d="M40 147q-19 0-15-10l27 6q0 9-12 4ZM150 83l6-5v5M167 79v24M53 96l16 5-15 3" fill="currentColor"/>
    <circle cx="81" cy="98" r="13" fill="var(--ink)"/><path d="m81 88 4 6 5 4-6 4-3 6-4-6-5-4 6-4Z" fill="currentColor"/>
    <path d="M175 93h20m-20-5 7-5-5-6 8-2m-11 24 4 4" fill="none"/></g>`,
  aid: `<path d="M100 24C99 48 63 59 82 90 59 76 60 65 58 60 50 94 69 108 100 108S149 85 143 54Q141 70 125 80c8-31-22-36-25-56Z" fill="currentColor"/>
    <path d="M99 104C85 90 93 69 105 58q-1 18 10 23l-2-6q13 20-14 29Z" fill="var(--ink)"/>
    <path d="M58 99q15 23 34 26l2 20-24 11v5h60v-5l-24-11 2-20q21-5 34-26Z" fill="var(--ink)"/>
    <path d="M49 93h102l-8 9H57ZM89 127h22v6H89ZM84 151h32l14 8H70Z" fill="currentColor"/>
    <path d="M72 109q28 20 56 0M100 134v15"/><path d="M100 92l-8 13 8 15 8-15Z" fill="var(--ink)"/>`
}
function seal(name) {
  return `<svg class="illumination" aria-hidden="true" viewBox="0 0 200 190" fill="none">
    <g fill="none" stroke="currentColor" stroke-width=".85" opacity=".54">
      <circle cx="100" cy="96" r="69"/><circle cx="100" cy="96" r="74" stroke-dasharray="1 3"/>
      <path d="M100 5 167 96 100 185 33 96Z"/><path d="M100 12 34 132 166 132Z" opacity=".4"/>
      ${repeat(48, i => `<path transform="rotate(${7.5 * i} 100 96)" d="M100 ${i % 4 ? 17 : 10}V${i % 3 ? 32 : 46}"/>`)}
    </g>
    <path fill="currentColor" d="m18 79 2 8 5 2-5 2-2 8-2-8-5-2 5-2Zm147 52 2 10 6 2-6 2-2 10-2-10-6-2 6-2ZM153 23l1 5 4 1-4 1-1 5-1-5-4-1 4-1ZM60 150l1 7 5 1-5 1-1 7-1-7-5-1 5-1Z"/>
    <g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${seals[name]}</g>
  </svg>`
}
// A woodcut skyline under the moon. Each room has its own landmark, so the
// geography is still recognisable on a return trip with a different reward.
const spire = `<path d="M-17 0v-54l-4-3v-4h4l5-27 2 21L0-112l10 45 2-21 5 27h4v4l-4 3V0Z"/>
  <path fill="var(--dawn)" d="M-10-32v-15l2-4 2 4v15ZM-2-32v-15l2-4 2 4v15ZM6-32v-15l2-4 2 4v15Z"/>`
const landmarks = {
  yard: `${mirror(`<path d="M187 104V78q0-18 33-35v-9q-46 20-55 41v29ZM34 105V64h9v8h11v-8h9v8h11v-8h9v8h11v-8h9v8h11v-8h10v8h36v33Z"/><g transform="translate(157 99)scale(.76)">${spire}</g>`, 220)}
    <path d="M196 88V60m8 22V52m8 24V49m8 21V36m8 40V49m8 33V52m8 36V60" stroke="currentColor" stroke-width="2"/>`,
  garden: `<path d="M110 112l28-18 24-15 5-26-17-9-15-1-7-8 12 4 12-2-13-12-3-11 8 11 30 22 7 20 19-28 3-22 2 19 20-6 7-9-2 12-22 8-18 30 38-23-10 9-17 10 27-5-35 13-22 21 13 16Z"/>
    <path d="M104 103V76h-10v-6h10V59h7v11h10v6h-10v27Zm172 0V60h-11v-7h11V41h8v12h11v7h-11v43m-48 4V86a9 9 0 0 1 18 0v21M316 108 310 77h-11v-5l10-2-1-8 7-2 2 9 10-2 1 5-9 3 4 33Z"/>`,
  court: `${mirror(`<g transform="translate(137 98)scale(.7)">${spire}</g><path d="M104 95 137 50l61 40v10Z"/>`, 220)}
    <path d="M178 64q20 26 32 26v5h-16v5h-14v4h80v-4h-14v-5h-16v-5q12 0 32-26Z"/>
    <path fill="#ffe0ad" d="M193 63q-7-12 3-28-4 11 10 16Q196 34 223 11q-5 13 8 22t5 18q10-6 11-20 8 19 1 32Z"/>`,
  crossing: `${mirror(`<path d="M0 68h220v8q-20 1-39 29h-17q-25-43-50 0H89q-21-46-43 0H0Z"/>
    <path d="M167 71V44l-4-10-4-1 11-12 11 12-4 1-4 10v27Z"/><path d="M166 34h8l-2 7h-4Z" fill="#ffda89"/>`, 220)}
    <path stroke="currentColor" stroke-width="2" fill="none" d="M64 51q59 24 106-10 50 40 100 0 47 34 106 10"/>`,
  choir: `${mirror(`<g transform="translate(153 105)scale(.87)">${spire}</g><path d="M153 101V63l67-37v66q-23-8-23 8Zm18-30h25v3h-25Z"/>`, 220)}
    <g transform="translate(220 59)" fill="var(--dawn)"><circle r="15"/><circle r="12" stroke="currentColor" fill="none"/>
    ${repeat(8, i => `<path transform="rotate(${i * 45})" d="M0-14V0" stroke="currentColor" stroke-width="1.5"/>`)}
    <path d="M-6 38V24l6-6 6 6v14Z"/></g>`,
  altar: `<g transform="translate(220 109)scale(.9)">${spire}</g><path d="M162 109V98h20v-6h20v-6h36v6h20v6h20v11Z"/>`
}
const sky = { yard: '#ffbf76', garden: '#bad7a0', court: '#ff8155', crossing: '#a2c8ef', choir: '#caacf7', altar: '#f4ac75' }
function vista(id, i) {
  const moon = ({ garden: 237, yard: 211, court: 220, crossing: 196, choir: 274 })[id] || 220
  return `<svg class="vista" aria-hidden="true" viewBox="0 0 440 120" style="--dawn:${sky[id] || sky.yard}" preserveAspectRatio="xMidYMid slice">
    <defs><radialGradient id="sky${i}" cx="${moon / 440}" cy=".8" r=".57" gradientTransform="translate(0 -0.8)scale(1 2)">
      <stop stop-color="var(--dawn)"/><stop offset=".5" stop-color="var(--dawn)" stop-opacity=".4"/><stop offset="1" stop-color="#21171f" stop-opacity=".15"/>
    </radialGradient></defs>
    <path d="M0 0H440V120H0Z" fill="url(#sky${i})"/>
    <g fill="var(--dawn)"><circle cx="${moon}" cy="55" r="37" opacity=".9"/><circle cx="${moon}" cy="55" r="41" stroke="var(--dawn)" stroke-width=".6" fill="none"/>
    ${repeat(25, j => `<circle cx="${(j * 77 + moon) % 420}" cy="${(j * 53 + 7) % 85}" r="${j % 3 ? .55 : 1}"/>`)}</g>
    <g fill="currentColor" color="#1d141c">
      <g opacity=".38">${repeat(19, j => `<g transform="translate(${j * 24 + 10} 110)scale(${.33 + (j * 5 + moon) % 9 / 26})">${spire}</g>`)}</g>
      ${landmarks[id] || landmarks.yard}
      <path d="M0 110V43L34 28 86 97 249 96 380 99 440 47V120H0Z"/>
    </g>
    <g fill="#100e13">${mirror(`<g transform="translate(54 114)scale(1.25)">${spire}</g>
      <path d="M0 120V3l43 58 44 32 103 10 30 13v5ZM69 113l19-52-16-1 22-16 12 18-14-1-9 52Z"/>
      <path d="M48 59h4v21h-4Zm40 6-3 10h3l3-10Z" fill="#ffbc68"/>`, 220)}</g>
    <path fill="currentColor" opacity=".7" d="M96 35q5-4 12 0 4-6 11-4-7 0-11 8-4-5-12-4m25-9q4-3 8 0 5-5 9-4-5 1-9 7-4-4-8-3"/>
  </svg>`
}
const road = `<svg class="fork" aria-hidden="true" viewBox="0 0 600 34" preserveAspectRatio="none">
  ${mirror(`<path d="M300 3Q266 19 224 15T148 32" fill="none" stroke="currentColor" vector-effect="non-scaling-stroke"/><path d="M300 0 294 5 300 10Z" fill="currentColor"/>`, 300)}
</svg>`
const lights = (to, total) => `<div class="waylights" aria-hidden="true">${repeat(total, i => `<i class="${i + 1 < to ? 'lit' : i + 1 === to ? 'here' : ''}"></i>`)}</div>`
const corner = '<svg class="filigree" aria-hidden="true" viewBox="0 0 44 44"><path fill="none" stroke="currentColor" d="M0 38 6 32V7L7 6H32L38 0M1 22 22 1M8 25C10 12 12 10 25 8"/><path fill="currentColor" d="M6 1 11 6 6 11 1 6ZM6 29l2 4-2 4-2-4ZM29 6l4-2 4 2-4 2Z"/></svg>'

export function createPilgrimHud(root, cards, esc, redraw, changeTrial) {
  const offer = root.querySelector('#offer'), title = offer.querySelector('h2'), controls = offer.querySelector('p')
  const plain = cards.map(button => button.innerHTML)
  const add = (host, name, where) => {
    const node = document.createElement('div')
    node.className = name
    host.insertAdjacentElement(where, node)
    return node
  }
  const path = add(title, 'itinerary', 'beforebegin'), echo = add(title, 'witness', 'afterend')
  const warning = add(echo, 'warning', 'afterend')
  const stash = add(controls, 'loadout', 'beforebegin'), progress = add(root.querySelector('#goal'), 'pilgrim-progress', 'afterbegin')
  const deck = offer.querySelector('.cards')
  const again = document.createElement('button')
  again.type = 'button'
  again.className = 'redraw'
  again.title = 'Replace the offered boons once this night. Keep the same rooms.'
  again.setAttribute('aria-keyshortcuts', 'R')
  again.onclick = redraw
  const compare = document.createElement('button'), notes = document.createElement('a')
  compare.type = 'button'
  compare.className = 'redraw'
  compare.setAttribute('aria-keyshortcuts', 'T')
  compare.onclick = changeTrial
  notes.href = '/vigil/trials#report'
  notes.textContent = 'Field notes ↗'
  let current, roomIndex, keyset, prompt, pad, padKey
  return {
    get active() { return !!prompt },
    room(p, keys) {
      const journey = p.journey
      if (journey === current && roomIndex === p.stage && keys === keyset) return
      current = journey
      keyset = keys
      roomIndex = p.stage
      root.classList.toggle('pilgrim', !!journey)
      if (!journey) return
      const trial = journey.trial && p.stage === 1 && journey.loadout?.find(b => b.starter)
      progress.classList.toggle('trial', !!trial)
      progress.innerHTML = trial ? `<kbd>${esc(keys[action[trial.family]])}</kbd> ${esc(trial.name)}` : lights(p.stage, p.stages)
    },
    close() {
      if (!prompt) return
      prompt = null
      root.classList.remove('drafting')
      offer.className = ''
      title.textContent = 'Choose an upgrade'
      offer.setAttribute('aria-label', title.textContent)
      offer.removeAttribute('aria-modal')
      cards.forEach((button, i) => {
        button.innerHTML = plain[i]
        button.removeAttribute('data-family')
        button.removeAttribute('aria-keyshortcuts')
        button.classList.remove('risk')
      })
      controls.textContent = ''
      deck.querySelector('.fork')?.remove()
      deck.style.removeProperty('--count')
    },
    open({ journey: j, field, offer: options, stage, stages }, calm) {
      prompt = j.prompt
      const fate = prompt === 'fate', route = prompt === 'route' || fate, start = prompt === 'starter'
      root.classList.add('drafting')
      offer.className = (fate ? 'route fate' : prompt) + (calm ? ' calm' : '')
      const room = prompt === 'route' ? stage + 1 : stage
      again.title = field ? 'Replace the offered boons. Rescue the convoy to earn another redraw.' : 'Replace the offered boons once this night. Keep the same rooms.'
      path.innerHTML = field
        ? `<span>${esc(field.name)}</span>${lights(j.cleared, stages)}<span>${j.cleared} of ${stages} sites</span>`
        : `<span>${j.trial ? 'Trial' : 'Pilgrimage'}</span>${lights(room, stages)}<span>Room ${room} of ${stages}</span>`
      path.title = (j.path ?? []).map(place => place.name).join('  →  ')
      const sample = j.trial && stage === 1 && prompt === 'route'
      title.textContent = sample ? 'Trial cleared' : fate ? 'Where will you lead them?' : route ? 'Choose your path' : start ? 'Choose your first boon' : 'Choose another boon'
      offer.setAttribute('aria-label', title.textContent)
      offer.setAttribute('aria-modal', 'true')
      echo.textContent = j.echo || ''
      warning.textContent = sample ? 'Pick a room to keep this build, or try the next trial.' : prompt === 'reward' ? j.warning || '' : ''
      deck.style.setProperty('--count', options.length)
      deck.querySelector('.fork')?.remove()
      if (route) deck.insertAdjacentHTML('beforeend', road)
      options.forEach((o, i) => {
        const button = cards[i], name = family(o)
        button.classList.toggle('risk', !!o.risk)
        button.dataset.family = name
        button.setAttribute('aria-keyshortcuts', String(i + 1))
        const key = `<small aria-hidden="true">${i + 1}</small>`
        const body = `<b>${esc(o.name)}</b><span class="effect">${esc(o.line)}</span>`
        const combo = o.combo || (!start && o.starter ? 'New power' : '')
        button.innerHTML = `${corner.repeat(4)}${key}` + (route
          ? `${vista(o.roomId, i)}
            <span class="task">${esc(o.kind)}${o.risk ? '<em>Extra foes</em>' : ''}${o.unfound ? `<span>${mark('name')} Lost name</span>` : ''}</span>
            ${body}
            <span class="prize"><em>${fate ? 'Next pilgrimage' : o.fusion ? 'Fusion' : 'On clear'}</em>${mark(name)}<strong>${esc(o.prize)}</strong></span>
            <span class="benefit">${esc(o.effect)}</span>
            ${o.bonus ? `<span class="bonus">${esc(o.bonus)}${o.unlock ? ' · Unlocks ' + esc(o.unlock) : ''}</span>` : ''}`
          : `${seal(name)}<span class="category">${familyName[name]}</span>${body}
            ${combo ? `<span class="pair">${esc(combo)}</span>` : ''}`)
      })
      stash.innerHTML = j.loadout?.length ? `<strong>Boons</strong>` + j.loadout.map(o =>
        `<span data-family="${family(o)}">${mark(family(o))}${o.name === j.earned ? '<em>New</em>' : ''}${esc(o.name)}</span>`).join('') : ''
      for (const [i, node] of [...stash.querySelectorAll('span')].entries()) node.title = j.loadout[i].line
      if (j.redraws && (prompt === 'reward' || prompt === 'route')) stash.append(again)
      if (sample) stash.append(compare, notes)
      pad = null
      offer.scrollTop = 0
    },
    input(controller, key = padKey) {
      if (!prompt || (pad === controller && key === padKey)) return
      pad = controller
      padKey = key
      offer.classList.toggle('pad', pad)
      again.textContent = (pad ? keyset.special : 'R') + '  ·  Reroll boons ×' + (current?.redraws ?? 1)
      if (compare.isConnected) compare.textContent = (pad ? keyset.strike : 'T') + '  ·  Try ' + trials[nextTrial(current.trial)].name
      controls.innerHTML = pad
        ? `<span>Left stick</span> Move <span>${esc(key)}</span> Choose`
        : '<span>←</span><span>→</span> Move <span>Enter</span> Choose <i>or click a card</i>'
    },
    point(i) {
      if (!prompt) return
      offer.classList.toggle('right', i === 1)
      if (offer.scrollHeight > offer.clientHeight) cards[i].scrollIntoView({ block: 'nearest' })
    }
  }
}

// Draw on pause only. Use the same metre coordinates as the physical room,
// including rubble, displaced enemies and the direction of the player's view.
export function atlas(p, room) {
  const j = p.journey, [l,r,n,s] = room.bounds
  const width = r - l, height = s - n, degrees = a => -a * 180 / Math.PI
  const frame = `x="${l}" y="${n}" width="${width}" height="${height}"`
  const stamp = (o, art, a = 0) => `<g transform="translate(${o.x} ${o.z})rotate(${degrees(a)})">${art}</g>`
  const cover = p.arena.walls.map(([x,z,w,d,a]) => stamp({x,z},
    `<rect x="${-w}" y="${-d}" width="${w*2}" height="${d*2}"/>`, a)).join('')
    + p.arena.stones.map(([x,z]) => `<circle cx="${x}" cy="${z}" r="1.04"/>`).join('')
  const goal = '<path d="M0-.69.6 0 0 .69-.6 0Z" fill="#ffcf6f" stroke="#ffdba0" stroke-width=".08"/>'
  const pins = p.foes.filter(f => !f.out).map(f => stamp(f, f.mark || f === p.boss ? goal
    : f.bound ? '<circle r=".52" fill="#938684" stroke="white" stroke-width=".08"/>'
      : '<circle r=".34" fill="#ff745b" stroke="#4a1010" stroke-width=".09"/>')).join('')
  const seals = j.seals.filter(o => o.progress < 1).map(o => stamp(o,
    `<circle r="${o.r}" stroke="#ffe3a0" stroke-width=".1" fill="#ffc04624"/>${goal}`)).join('')
  const landmark = j.landmark ? stamp(j.landmark,
    `<circle r="${j.landmark.r}" stroke="#74ffca" stroke-width=".09" stroke-dasharray=".3 .25" fill="#71ffc81a"/><path d="M-.6 0H.6M0-.6V.6" stroke="#9effd0" stroke-width=".24"/>`) : ''
  const threats = p.rings.filter(o => o.r).map(o => stamp(o,
    `<circle r="${o.r}" fill="#fc442c26" stroke="#ff593e" stroke-width=".1" stroke-dasharray=".4 .18"/>`)).join('')
  const loadout = j.loadout.map(o =>
    `<div data-family="${family(o)}">${mark(family(o))}<b>${o.name}</b><span>${o.line}</span></div>`).join('')
  return `<div class="etch">Room ${p.stage} &ensp;·&ensp; ${room.name}</div>
    <div class="chart">
      <svg role="img" aria-label="Overhead view of ${room.name}" viewBox="${l-.45} ${n-.45} ${width+.9} ${height+.9}">
        <defs>
          <clipPath id="vault-floor"><rect ${frame}/></clipPath>
          <pattern id="grids" width="2" height="2" patternUnits="userSpaceOnUse"><path d="M0 2V0H2" stroke="#ffce9845" fill="none" stroke-width=".045"/></pattern>
          <pattern id="hatch" width=".32" height=".32" patternTransform="rotate(40)" patternUnits="userSpaceOnUse"><rect width="1" height="1" fill="#352825"/><path d="M0 0V1" stroke="#e9c39080" stroke-width=".14"/></pattern>
        </defs>
        <rect ${frame} fill="url(#grids)" stroke="#e9c390" stroke-width=".12"/>
        <g clip-path="url(#vault-floor)">
          <g fill="url(#hatch)" stroke="#e8c494" stroke-width=".085">${cover}</g>
          ${threats}${landmark}${seals}${pins}${p.goal.type === 'lamp' ? stamp(p.goal, goal) : ''}
          ${stamp(p, '<path fill="#68ffdf24" d="M0 0 -3 -4Q0-6 3-4Z"/><path fill="#83ffdf" stroke="#031812" stroke-width=".12" d="M0-1.05.65.7 0 .35-.65.7Z"/>', p.aim)}
        </g>
      </svg>
      <div class="legend"><span>▲ You</span><span>◆ Target</span><span>● Enemy</span></div>
    </div>
    <div class="etch">Boons &ensp;·&ensp; ${j.loadout.length}</div>
    <div class="gifts">${loadout || '<span>Choose your first boon to begin.</span>'}</div>`
}
