// One tab on the existing local studio bridge. Only send a frame or the
// text of feedback when it has been requested through the active tab.
export function liveBridge({ state, command, toast, commit }) {
  let tab
  const link = document.getElementById('link')
  const events = new EventSource('/api/events')
  const post = (path, data) => fetch('/api/' + path, {
    method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(data)
  }).catch(() => {})
  const share = () => { if (tab) post('tab', { id:tab, state:state() }) }
  const error = e => { if (tab) post('tab', { id:tab, error:e?.stack ?? String(e) }) }
  events.addEventListener('hello', e => {
    tab = JSON.parse(e.data).id
    link.textContent = 'Live'
    link.classList.add('live')
    share()
  })
  events.onerror = () => {
    tab = undefined
    link.textContent = 'Reconnecting'
    link.classList.remove('live')
  }
  events.addEventListener('command', async e => {
    const { id, command:name, args } = JSON.parse(e.data)
    try { await post('reply', { id, result:await command(name, args) }) }
    catch (err) { await post('reply', { id, error:err.message }) }
    share()
  })
  events.addEventListener('source', e => {
    const relevant = JSON.parse(e.data).files.filter(f => /^(breakwater\/(?!tools|tests)|design\/breakwater\/|design\/casts.js|afterglow\/shutter.js)/.test(f))
    if (!relevant.length) return
    if (relevant.every(f => f.endsWith('.blood'))) return toast('Rebuild Blood to see these changes')
    commit()
    setTimeout(() => location.reload(), 70)
  })
  addEventListener('focus', () => { if (tab) post('tab', { id:tab, focus:true }) })
  addEventListener('error', e => error(e.error || e.message))
  addEventListener('unhandledrejection', e => error(e.reason))
  setInterval(() => { if (!document.hidden && state().playing) share() }, 2000)
  return { share, error }
}
