import { trials } from '../pilgrimage.js'
import { rooms } from '../rooms.js'
import { relics } from '../powers.js'
import { boons } from '../run.js'
import { vigil } from '../../afterglow/themes.js'

const el = id => document.getElementById(id)
el('crest').setAttribute('d', vigil.emblem)
const kit = [...boons, ...relics]
const hints = {
  dash: 'Dash with Space',
  blade: 'Strike with E',
  gun: 'Fire with left click'
}
for (const [id, trial] of Object.entries(trials)) {
  const card = document.createElement('article')
  card.className = id
  const pair = kit.find(b => b.id === trial.kit[1])
  let last
  try { last = Number(localStorage.getItem('bloom.vigil.trial.' + id + '.clear')) } catch { }
  card.innerHTML = `
    <a href="/vigil?trial=${id}">
      <div class="picture">
        <video src="/design/trials/${id}.webm" poster="/design/trials/${id}.jpg" muted playsinline loop preload="metadata" aria-hidden="true"></video>
        <span>${rooms[trial.roomId].name}</span>
        ${Number.isFinite(last) && last > 0 ? `<em>Last clear &nbsp; ${last.toFixed(1)}s</em>` : ''}
      </div>
      <div class="text">
        <div class="eyebrow">${hints[id]}</div>
        <h2>${trial.name}</h2>
        <p>${trial.line}</p>
        <div class="extra">+ ${pair.name}</div>
        <b>Play ${trial.name} <span aria-hidden="true">→</span></b>
      </div>
    </a>`
  el('trials').append(card)
}
const previews = [...document.querySelectorAll('video')]
let running = !matchMedia('(prefers-reduced-motion: reduce)').matches
function motion(on) {
  running = on
  el('motion').textContent = on ? 'Pause previews' : 'Play previews'
  for (const v of previews) {
    if (on && !document.hidden) { v.muted = true; v.play().catch(() => {}) }
    else v.pause()
  }
}
el('motion').hidden = false
el('motion').onclick = () => motion(!running)
document.addEventListener('visibilitychange', () => motion(running))
motion(running)

// Local playtest notes only. A user may revisit after a room, change any
// answer and copy just their choices. No analytics, accounts or network.
const questions = [
  ['Which build would you play again?', ['Bellfall', 'Requiem', 'Stormglass', 'None yet']],
  ['Which kind of room kept you moving?', ['Break the seals', 'Hunt a marked enemy', 'Clear a crowd', 'Fight a champion']],
  ['Which boon choice was hardest to pass up?', ['Change my favourite move', 'Combine two powers', 'Take a big risk', 'Repair my armour']],
  ['How did the first rooms feel?', ['Too short', 'About right', 'Too long', 'Too similar']],
  ['What should a new night carry forward?', ['The fate of the people I found', 'One favourite power', 'A new part of the map', 'A clean slate']]
]
const key = 'bloom.vigil.fieldnotes'
let saved = {}, local = true
try { saved = JSON.parse(localStorage.getItem(key)) || {} } catch { local = false }
questions.forEach(([title, options], i) => {
  const field = document.createElement('fieldset')
  field.innerHTML = '<legend>' + title + '</legend><div>' +
    options.map((o, k) => `<label><input type="radio" name="q${i}" value="${o}" ${saved['q' + i] === o ? 'checked' : ''}><span>${o}</span></label>`).join('') + '</div>'
  el('questions').append(field)
})
el('note').value = typeof saved.note === 'string' ? saved.note : ''
function update() {
  const data = Object.fromEntries(new FormData(el('report')))
  const answered = questions.flatMap(([title], i) => data['q' + i] ? [title + '  ' + data['q' + i]] : [])
  const note = data.note.trim()
  el('progress').textContent = answered.length + ' of ' + questions.length + ' answered'
  el('copy').disabled = !answered.length && !note
  if (note) answered.push(note)
  el('result').value = 'Ashen Vigil\n' + answered.join('\n')
  el('result').hidden = true
  try { localStorage.setItem(key, JSON.stringify(data)) } catch { local = false }
  el('status').textContent = local ? 'Saved in this browser. Nothing is sent automatically.' : 'Copy before leaving. Browser storage is unavailable.'
}
el('report').oninput = update
el('report').onsubmit = e => e.preventDefault()
el('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(el('result').value)
    el('status').textContent = 'Copied. Paste your answers into the chat.'
  } catch {
    el('result').hidden = false
    el('result').select()
    el('status').textContent = 'Copy the selected answers and paste them into the chat.'
  }
}
update()
