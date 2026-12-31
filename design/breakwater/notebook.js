import { button, element, pressed } from './panel.js'
import { defaults } from './review.js'

const el = id => document.getElementById(id)
const summary = ({ image, ...rest }) => rest
const caption = note => [note.label, note.part?.part, note.part?.source, note.text, note.url].filter(Boolean).join('\n')

// Stills live in IndexedDB on this origin, separate from both games' saves.
// One transaction per note means a second tab never overwrites the whole list.
function database() {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('bloom.breakwater.feedback', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('notes', { keyPath:'id' })
    open.onsuccess = () => resolve(open.result)
    open.onerror = () => reject(open.error)
  })
}
export function createNotebook({ state, pause, copy, toast, snapshot, capture, saveFile, share, show, clear, restore }) {
  const db = database(), input = el('comment')
  const changes = typeof BroadcastChannel === 'function' && new BroadcastChannel('bloom.breakwater.feedback')
  let notes = []
  const visible = () => !el('feedback').hidden
  const count = () => notes.filter(n => !n.resolved).length
  const label = s => s.title + (['weapon','zombie'].includes(s.subject) ? ' · ' + s.clip : '') + ' · ' + s.time.toFixed(3) + ' s'
  function target() {
    if (!visible()) return
    const s = state()
    el('target').textContent = label(s)
    el('unpin').hidden = !s.pin
    el('anchor').textContent = s.pin ? [s.selected?.part || 'Frame pin', s.selected?.source].filter(Boolean).join(' · ')
      : 'Click a detail to pin it, or comment on the whole frame.'
  }
  function toggle(open) {
    if (open) pause()
    pressed(el('comments'), open)
    el('feedback').hidden = !open
    el('inspector').hidden = open
    el('feedback').parentNode.scrollTop = 0
    show()
    if (open) input.focus({ preventScroll:true })
  }
  async function refresh() {
    const tx = (await db).transaction('notes'), request = tx.objectStore('notes').getAll()
    await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onabort = () => reject(tx.error) })
    notes = request.result.sort((a,b) => b.at - a.at)
    list()
    share()
  }
  async function write(note, remove = false) {
    const tx = (await db).transaction('notes','readwrite'), store = tx.objectStore('notes')
    if (remove) store.delete(note.id)
    else store.put(note)
    await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onabort = () => reject(tx.error) })
    await refresh()
    if (changes) changes.postMessage('changed')
  }
  function preview(note, current) {
    el('capture-title').textContent = current ? 'Compare frames' : 'Saved frame'
    el('current').parentNode.hidden = !current
    if (current) el('current').src = current.toDataURL('image/png')
    else el('current').removeAttribute('src')
    el('original').src = note.image
    el('caption').textContent = [note.label, note.text].join('\n')
    el('capture').showModal()
  }
  function list() {
    const container = el('notes')
    container.replaceChildren()
    el('count').textContent = count()
    el('export').disabled = !notes.length
    if (!notes.length) container.append(element('p', 'Notes include a captured image, camera settings and any selected part.', 'empty'))
    for (const note of notes) {
      const card = element('article', undefined, 'note' + (note.resolved ? ' resolved' : ''))
      const image = element('img'), thumb = button('', () => preview(note))
      thumb.className = 'thumb'
      thumb.ariaLabel = 'See captured frame'
      image.alt = note.label
      image.loading = 'lazy'
      image.src = note.image
      thumb.append(image)
      const bar = element('div', undefined, 'between')
      const remove = button('Delete', async () => {
        if (remove.textContent === 'Delete') {
          remove.textContent = 'Confirm'
          remove.classList.add('danger')
          setTimeout(() => { remove.textContent = 'Delete'; remove.classList.remove('danger') }, 3500)
        } else await write(note, true).catch(() => toast('Could not delete note'))
      })
      const play = note.view.subject === 'play'
      bar.append(button(play ? 'See frame' : 'Reopen', () => play ? preview(note) : restore(note)))
      if (!play) bar.append(button('Compare', async () => {
        // Restore the original setup and freeze the new render side by side.
        if (await restore(note)) preview(note, capture())
      }))
      bar.append(button('Copy note', () => copy(caption(note)), 'copy'),
        button(note.resolved ? 'Unresolve' : 'Resolve', () => write({ ...note, resolved: !note.resolved }).catch(() => toast('Could not update note'))), remove)
      card.append(thumb, element('strong', note.label))
      if (note.part?.part) card.append(element('small', note.part.part))
      card.append(element('p', note.text), bar)
      container.append(card)
    }
  }
  el('comments').onclick = () => toggle(!visible())
  el('close').onclick = () => toggle(false)
  el('annotate').onclick = () => toggle(true)
  el('unpin').onclick = clear
  el('dismiss').onclick = () => el('capture').close()
  el('export').onclick = () => {
    const blob = new Blob([JSON.stringify(notes, null, 2)], { type:'application/json' })
    const url = URL.createObjectURL(blob)
    saveFile('breakwater-feedback.json', url)
    setTimeout(() => URL.revokeObjectURL(url), 5000)
  }
  input.oninput = () => { try { sessionStorage.breakwaterDraft = input.value } catch {} }
  try { input.value = sessionStorage.breakwaterDraft || '' } catch {}
  el('write').onsubmit = async event => {
    event.preventDefault()
    if (!input.value.trim()) return toast('Write a note first')
    el('save').disabled = true
    try {
      pause()
      const s = state(), view = Object.fromEntries(Object.keys(defaults).map(k => [k, s[k]]))
      await write({ id:crypto.randomUUID(), at:Date.now(), label:label(s), view, url:s.url, pin:s.pin, part:s.selected,
        metrics:s.metrics, playtest:snapshot(), text:input.value.trim(), resolved:false, image:capture().toDataURL('image/jpeg',.92) })
      input.value = ''
      input.oninput()
      toast('Frame and note saved on this device')
    } catch { toast('Could not save this note. Check browser storage.') }
    finally { el('save').disabled = false }
  }
  if (changes) changes.onmessage = refresh
  const ready = refresh().catch(() => { el('notes').textContent = 'Notes require local browser storage.' })
  return {
    visible, count, target, close() { if (visible()) toggle(false) },
    async get(id) {
      await ready
      if (!id) return notes.map(summary)
      const note = notes.find(n => n.id === id)
      if (!note) throw Error('Unknown feedback note')
      return { ...summary(note), image:note.image.split(',')[1], mimeType:'image/jpeg' }
    }
  }
}
