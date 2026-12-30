import { themes, themeFor, vigil } from './themes.js'
import { worldCard } from './cards.js'
import { arrowKeys, directions, neighbour } from './navigate.js'
import { bindings, buttonNames, defaultKeys, defaultPad, keyName, physicalKey, preferences,
  profiles, ranges, remap, validKey } from './preferences.js'

const el=id=>document.getElementById(id)
const currentDialog=()=>el('confirm').open?el('confirm'):document.querySelector('dialog[open]')
const statusText={
  waiting:'Waiting for a controller. Press a button while this window is active.',
  unsupported:'Controller detected without a standard layout. Try its standard mode or a USB connection.',
  blocked:'Gamepad access is blocked. Open the game directly and check the browser permissions.',
  unavailable:'Gamepad input is unavailable here. Try a current browser on HTTPS or localhost.'
}
const checks=['sound','steady','debug','rumble','invert']
const selects=['quality','weather','cap','target','prompts']
const tasks=[...checks,...selects,...Object.keys(ranges)]
const field=id=>id==='sound'?'audio':id

export function createMenu(onChange) {
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  let storage
  try { storage=window.localStorage } catch {}
  const book=profiles(storage,reduced)
  const settings=()=>book.active.settings
  // A saved choice of a world that has its own page leaves the first one behind the menu.
  if(location.protocol!=='file:' && themeFor(settings().theme).href) settings().theme=themes[0].id
  let tab='keyboard', listening=null, controller, locked=false, accept
  let lastStatus='', lastDevice='', lastIndex=-1, lastPress=-1, lastPad='', lastListCheck=0, testing=false
  let buttons=buttonNames(settings().prompts)
  const rows=new Map()
  const cards=[]
  // Every world has its own map, so a run cannot move between them.
  const leaveRun=go=>document.body.dataset.view==='pause'
    ?confirm('Leave run?','Progress in this run will be lost.','Leave',go):go()
  for (const t of themes) {
    const card=worldCard(t,()=>{
      if(locked) return
      // Breakwater is a game of its own. The offline file keeps the old skin.
      if(t.href && location.protocol!=='file:') return leaveRun(()=>location.assign(t.href))
      if(settings().theme===t.id) return
      leaveRun(()=>{
        settings().theme=t.id
        update('theme')
      })
    })
    el('themes').append(card)
    cards.push(card)
  }
  // The offline file carries only the four built-in worlds. This one is
  // left out of cards, since it stays available while another world loads.
  if(location.protocol!=='file:')
    el('themes').append(worldCard(vigil,()=>leaveRun(()=>location.assign(vigil.href))))
  for(const id of ['cap','target']) {
    for(const rate of [30,60,90,120,144,165,240]) {
      if(id==='target' && rate===30) continue
      el(id).add(new Option(rate+' FPS',rate))
    }
  }

  function record(score) {
    const p=book.active
    if(score>p.best) {
      p.best=score
      book.save()
    }
    el('recordName').textContent=p===book.players[0]?'Solo':p.name
    el('recordScore').textContent=p.best?'Best '+p.best.toLocaleString('en-US'):'Horde survival'
  }

  function displayWorld() {
    const t=themeFor(settings().theme)
    document.body.dataset.theme=t.id
    document.title='Bloom • '+t.name
    document.querySelector('meta[name="theme-color"]').content=t.ink
    document.body.style.setProperty('--acid',t.accent)
    document.body.style.setProperty('--ink',t.ink)
    el('world').setAttribute('aria-label',t.name+' · '+t.place)
    el('worldName').textContent=t.name
    el('location').textContent=t.place
    el('region').textContent=t.region
    el('crest').setAttribute('d',t.emblem)
    for(const card of cards) card.setAttribute('aria-pressed',String(card.dataset.theme===t.id))
  }

  function showValue(node) {
    const value=node.value+(node.id==='fov'?'°':'%')
    node.nextElementSibling.value=value
    node.setAttribute('aria-valuetext',value)
  }

  function showPrompts() {
    buttons=buttonNames(settings().prompts,controller?.pad.id)
    lastPress=-1
    const [select,back]=buttons, menu=buttons[9]
    el('padHint').textContent='D-pad Navigate  ·  '+select+' Select  ·  '+back+' Back'
    el('padHelp').textContent='Use the left stick to move and the right to look. In menus, use the D-pad to navigate, '+
      select+' to select, '+back+' to go back and '+menu+' to play or pause.'
    el('testNote').textContent='Testing input. Press '+menu+' or choose Done to navigate again.'
    const cancel=tab==='controller'?menu:'Escape'
    el('bindHelp').textContent='Choose an action, then press its new control. Occupied bindings swap. '+cancel+' cancels.'
    if(tab==='controller') refreshBindings()
  }

  function sync() {
    const cfg=settings()
    el('profileName').textContent=book.active===book.players[0]?'Sign in':book.active.name
    el('profile').title=book.active===book.players[0]?'Sign in':'Local profile · '+book.active.name
    el('audio').setAttribute('aria-pressed',String(cfg.audio))
    el('audio').title=cfg.audio?'Mute game sound':'Enable game sound'
    for(const id of tasks) {
      const node=el(id), value=cfg[field(id)]
      if(checks.includes(id)) node.checked=value
      else node.value=value
      if(ranges[id]) showValue(node)
    }
    el('qualityNote').textContent={
      auto:'Adapts resolution and effects to maintain your target frame rate.',
      high:'Full resolution, soft shadows, reflections and two-frame antialiasing.',
      fast:'Lower resolution with simpler shadows and a lightweight edge filter.'
    }[cfg.quality]
    el('target').disabled=cfg.quality!=='auto'
    el('blur').disabled=el('rumble').disabled=cfg.steady
    el('buzz').disabled=cfg.steady || !cfg.rumble || controller?.pad.status!=='connected'
    el('volume').disabled=!cfg.audio
    el('rumbleNote').textContent=cfg.steady?'Reduce motion is on. Rumble is disabled.':''
    showPrompts()
    displayWorld()
    record(0)
  }

  function update(id) {
    book.save()
    sync()
    onChange(settings(),id)
  }

  for(const id of tasks) {
    const node=el(id)
    if(ranges[id]) {
      node.min=ranges[id][0]
      node.max=ranges[id][1]
      node.oninput=()=>{
        settings()[id]=node.valueAsNumber
        showValue(node)
        onChange(settings(),id)
      }
    }
    node.onchange=()=>{
      const value=checks.includes(id)?node.checked:typeof settings()[field(id)]==='number'?Number(node.value):node.value
      settings()[field(id)]=value
      update(field(id))
    }
  }
  el('audio').onclick=()=>{
    settings().audio=!settings().audio
    update('audio')
  }
  el('full').hidden=!document.fullscreenEnabled
  document.addEventListener('fullscreenchange',()=>{
    el('full').setAttribute('aria-pressed',String(!!document.fullscreenElement))
    el('full').title=document.fullscreenElement?'Exit full screen':'Full screen'
  })
  el('full').onclick=async()=>{
    try {
      if(document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch { el('full').title='Full screen unavailable. Try again.' }
  }
  function confirm(title,message,button,action) {
    el('confirmTitle').textContent=title
    el('consequence').textContent=message
    el('accept').textContent=button
    accept=action
    el('confirm').showModal()
  }
  el('accept').onclick=()=>{
    el('confirm').close()
    accept()
  }
  el('resetOptions').onclick=()=>{
    const {theme,keys,pad}=settings()
    Object.assign(settings(),preferences({theme,keys,pad},reduced))
    update('reset')
  }
  el('settings').onclick=()=>{
    el('options').showModal()
    el('options').querySelector('.scroll').scrollTop=0
  }
  for(const node of document.querySelectorAll('[data-close]')) node.onclick=()=>node.closest('dialog').close()

  function chooseProfile(index) {
    if(index!==undefined) book.signIn(index)
    el('account').close()
    update('profile')
  }
  el('profile').onclick=()=>{
    const guest=book.active===book.players[0]
    el('signout').hidden=el('deleteProfile').hidden=guest
    el('guest').hidden=!guest
    el('temporary').hidden=book.saved
    el('nameError').textContent=''
    el('callsign').removeAttribute('aria-invalid')
    el('accountTitle').textContent=guest?'Sign in':'Profile'
    el('players').replaceChildren()
    book.players.forEach((player,i)=>{
      if(!i) return
      const button=document.createElement('button')
      button.textContent=player.name
      const more=document.createElement('span')
      more.textContent=player===book.active?'Signed in':'Best · '+player.best.toLocaleString('en-US')
      button.setAttribute('aria-current',String(player===book.active))
      button.append(more)
      button.onclick=()=>chooseProfile(i)
      el('players').append(button)
    })
    el('callsign').value=''
    el('account').showModal()
    el('account').querySelector('.scroll').scrollTop=0
    if(book.players.length===1) el('callsign').focus()
  }
  el('callsign').oninput=()=>{
    el('nameError').textContent=''
    el('callsign').removeAttribute('aria-invalid')
  }
  el('suggest').onclick=()=>{
    const input=el('callsign')
    input.value=book.suggest(input.value)
    input.oninput()
    el('createProfile').querySelector('button').focus()
  }
  el('createProfile').onsubmit=e=>{
    e.preventDefault()
    const error=book.create(el('callsign').value)
    if(!error) return chooseProfile()
    el('callsign').setAttribute('aria-invalid','true')
    el('nameError').textContent=error
  }
  el('signout').onclick=()=>chooseProfile(0)
  el('guest').onclick=()=>el('account').close()
  el('deleteProfile').onclick=()=>confirm('Delete profile?',
    'This removes '+book.active.name+' and their best score and settings from this browser.','Delete',()=>{
      book.remove()
      chooseProfile()
    })

  function stopListening(message='') {
    if(listening) {
      listening.button.classList.remove('listening')
      listening.button.removeAttribute('aria-describedby')
    }
    listening=null
    el('bindStatus').hidden=!message
    el('bindStatus').textContent=message
    refreshBindings()
  }
  // Keep rows and focus in place when a binding changes. A swap can
  // change two labels, including one outside the current scroll window.
  function refreshBindings() {
    const cfg=settings(),pad=tab==='controller'
    for(const [key,{button,title}] of rows) {
      const label=pad?buttons[cfg.pad[key]]:keyName(cfg.keys[key])
      const original=pad?buttons[key]:keyName(defaultKeys[key])
      button.textContent=button===listening?.button?'…':label
      button.setAttribute('aria-label',title+' · '+label)
      button.classList.toggle('changed',label!==original)
      button.title=button.disabled?'Reserved for menus':label===original?'Change binding':'Default · '+original
    }
  }
  function layout() {
    const pad=tab==='controller'
    rows.clear()
    el('bindings').replaceChildren()
    for(const [id,label,index] of bindings) {
      if(pad && (index===undefined || id==='KeyH')) continue
      const row=document.createElement('div')
      row.className='binding'
      const title=pad && id==='Space'?'Jump / vault / kick':label
      row.textContent=title
      const button=document.createElement('button')
      button.disabled=pad && index===9
      const key=pad?index:id
      rows.set(key,{button,title})
      button.onclick=()=>{
        if(testing) testInput(false)
        const cancel=listening?.button===button
        stopListening()
        if(cancel) return
        listening={button,key,title}
        button.classList.add('listening')
        button.setAttribute('aria-describedby','bindStatus')
        button.textContent='…'
        el('bindStatus').hidden=false
        el('bindStatus').textContent=title+' · '+(pad?'Press a controller button. '+buttons[9]+' cancels.':'Press a key. Escape cancels.')
        button.scrollIntoView({block:'nearest'})
      }
      row.append(button)
      el('bindings').append(row)
    }
    refreshBindings()
  }
  function assign(value) {
    const {key,title}=listening
    const pad=tab==='controller'
    const owner=remap(pad?settings().pad:settings().keys,key,value)
    const other=rows.get(pad?Number(owner):owner)
    const control=pad?buttons[value]:keyName(value)
    stopListening(title+' · '+control+(other && String(key)!==owner?' · Swapped with '+other.title:''))
    rows.get(key).button.scrollIntoView({block:'nearest'})
    update('bindings')
  }
  addEventListener('keydown',event=>{
    if(!listening || event.repeat || event.isComposing) return
    if(event.code==='Tab') return stopListening()
    event.preventDefault()
    event.stopImmediatePropagation()
    if(event.code==='Escape') return stopListening()
    if(tab!=='keyboard') return
    const code=physicalKey(event.code)
    if(!validKey(code) || event.metaKey || event.altKey || event.ctrlKey) {
      el('bindStatus').textContent='Use a letter, number, arrow, punctuation, Enter, Space, Shift or F3.'
      return
    }
    assign(code)
  },true)
  el('defaults').onclick=()=>{
    const cfg=settings()
    if(tab==='controller') cfg.pad=defaultPad.slice()
    else cfg.keys={...defaultKeys}
    stopListening('Default '+tab+' layout restored.')
    update('bindings')
  }
  function openTab(name) {
    testInput(false)
    stopListening()
    tab=name
    for(const item of document.querySelectorAll('[data-tab]')) {
      item.setAttribute('aria-pressed',String(item.dataset.tab===tab))
      el(item.dataset.tab).hidden=item.dataset.tab!==tab
    }
    el('mapping').hidden=tab==='field'
    if(tab!=='field') {
      layout()
      showPrompts()
    } else rows.clear()
    if(tab==='controller') refreshDevices()
    el('manual').querySelector('.scroll').scrollTop=0
  }
  for(const node of document.querySelectorAll('[data-tab]')) node.onclick=()=>openTab(node.dataset.tab)
  function showManual(name) {
    openTab(name)
    el('manual').showModal()
  }
  el('guide').onclick=()=>showManual('keyboard')
  el('connect').onclick=()=>showManual('controller')
  el('manual').onclose=()=>{
    testInput(false)
    stopListening()
  }

  function testInput(value) {
    testing=value
    if(value) stopListening()
    el('testInput').textContent=value?'Done':'Test input'
    el('testInput').setAttribute('aria-pressed',String(value))
    el('testNote').hidden=!value
    if(value) el('padTest').scrollIntoView({block:'nearest'})
  }
  el('testInput').onclick=()=>testInput(!testing)

  function refreshDevices() {
    if(!controller) return
    const devices=controller.list()
    const select=el('device')
    el('deviceRow').hidden=devices.length<2
    const fingerprint=devices.map(d=>d.index+':'+d.id).join('|')
    if(lastPad!==fingerprint) {
      lastPad=fingerprint
      select.replaceChildren(...devices.map(d=>new Option((d.index+1)+' · '+d.id,d.index)))
    }
    select.value=String(controller.pad.index)
  }
  el('device').onchange=()=>controller.choose(Number(el('device').value))
  el('scan').disabled=true
  el('scan').onclick=()=>{
    if(!controller) return
    controller.choose(controller.pad.index)
    showPad(controller.pad)
    refreshDevices()
    if(controller.pad.status==='waiting') el('padState').textContent='No controller found yet. Check Bluetooth pairing and press a face button.'
  }
  el('buzz').onclick=async()=>{
    const ok=await controller.testRumble()
    el('rumbleNote').textContent=ok?'Rumble test sent.':'Rumble is unavailable on this device or browser.'
  }
  function indicator(node) {
    let lastX,lastY
    return (x,y)=>{
      const dx=Math.round(14*x),dy=Math.round(14*y)
      if(dx===lastX && dy===lastY) return
      lastX=dx
      lastY=dy
      node.style.transform='translate('+dx+'px,'+dy+'px)'
    }
  }
  const [left,right]=Array.from(document.querySelectorAll('.axis i'),indicator)
  function showPad(pad) {
    const connected=pad.status==='connected'
    if(lastStatus!==pad.status || lastDevice!==pad.id || lastIndex!==pad.index) {
      const detached=lastStatus==='connected' && !connected
      lastStatus=pad.status
      lastDevice=pad.id
      lastIndex=pad.index
      showPrompts()
      el('padName').textContent=connected?'Connected':'Controller'
      el('connect').classList.toggle('connected',connected)
      el('connect').title=connected?pad.id:'Bluetooth & USB controllers'
      el('connect').setAttribute('aria-label',connected?'Controller connected · '+pad.id:'Connect controller')
      el('padHint').hidden=!connected
      el('pairHint').hidden=connected
      el('padState').textContent=connected?'Connected · '+pad.id:statusText[pad.status]
      if(detached && pad.status==='waiting') el('padState').textContent='Controller disconnected. Reconnect it and press a button.'
      el('padTest').hidden=!connected
      el('testInput').disabled=!connected
      if(!connected) testInput(false)
      el('scan').disabled=false
      el('scan').textContent=connected?'Refresh':'Check connection'
      el('buzz').disabled=!connected || settings().steady || !settings().rumble
      el('rumbleNote').textContent=settings().steady?'Reduce motion is on. Rumble is disabled.':''
      if(!connected && tab==='controller') stopListening()
      if(detached && tab==='controller' && el('manual').open) {
        el('manual').querySelector('.scroll').scrollTop=0
        el('scan').focus({preventScroll:true})
      }
    }
    if(!el('manual').open || tab!=='controller') return
    if(pad.changed || performance.now()-lastListCheck>800) {
      refreshDevices()
      lastListCheck=performance.now()
    }
    if(!connected) return
    if(pad.raw!==lastPress) {
      lastPress=pad.raw
      el('pressed').textContent=buttons.filter((_,i)=>pad.raw & 1<<i).join(' + ') || 'Input monitor'
    }
    left(pad.x,-pad.y)
    right(pad.dx,pad.dy)
  }

  // Gameplay bindings never remap the system menu. Retain standard A/B
  // and D-pad navigation even while a new layout is being edited.
  let focused,held=0,nextRepeat=0,restoreFocus
  function unfocus() {
    focused?.classList.remove('padFocus')
    focused=null
  }
  addEventListener('pointerdown',unfocus)
  addEventListener('keydown',unfocus)
  function navigate(pad,device) {
    controller=device
    showPad(pad)
    if(!pad.edge && !(pad.raw&0xf000) && !pad.x && !pad.y) {
      held=0
      return false
    }
    const modal=currentDialog()
    const enter=pad.edge&1,back=pad.edge&2,menu=pad.edge&512
    if(testing) {
      if(menu) testInput(false)
      return true
    }
    if(listening) {
      if(menu) stopListening()
      else if(tab==='controller' && pad.edge) assign(31-Math.clz32(pad.edge & -pad.edge))
      else if(tab==='keyboard' && back) stopListening()
      return true
    }
    const axis=Math.abs(pad.x)>Math.abs(pad.y)?(pad.x>.55?15:pad.x<-.55?14:0)
      :(pad.y>.55?12:pad.y<-.55?13:0)
    const now=performance.now(),arrows=pad.raw&0xf000
    const direction=arrows || (axis?1<<axis:0)
    let command=direction
    if(direction!==held) nextRepeat=now+390
    else if(now<nextRepeat) command=0
    else nextRepeat=now+110
    held=direction
    if(!direction && !pad.edge) return !!modal
    if(back) {
      if(modal) modal.close()
      else if(document.body.dataset.view==='pause' && !locked) el('start').click()
      return true
    }
    if(menu) {
      if(modal) modal.close()
      return !!modal
    }
    if(!command && !enter) return !!modal
    const scope=modal || el('menu')
    const items=[...scope.querySelectorAll('button,select,input,a,summary')].filter(
      node=>!node.disabled && node.getClientRects().length)
    if(!items.length) return true
    const active=items.includes(document.activeElement)?document.activeElement:
      (!modal && !locked?el('start'):items[0])
    const horizontal=command&0xc000
    const delta=command&0x5000?-1:1
    // Long, text-only views have no controls to move focus through.
    // Keep the D-pad useful all the way to the end of the field guide.
    if(command && !horizontal && (active.dataset.tab==='field' && tab==='field' || modal?.id==='credits')) {
      const pane=modal.querySelector('.scroll,pre')
      const start=pane.scrollTop
      pane.scrollTop+=delta*Math.max(60,pane.clientHeight*.6)
      if(start!==pane.scrollTop) return true
    }
    let chosen=active
    if(enter && active.tagName!=='SELECT') {
      active.click()
      if(currentDialog()!==modal || el('menu').hidden || !active.isConnected || active.disabled) return true
      if(active===el('suggest')) chosen=el('createProfile').querySelector('button')
    } else if((horizontal || enter) && active.tagName==='SELECT') {
      active.selectedIndex=(active.selectedIndex+delta+active.length)%active.length
      active.dispatchEvent(new Event('change'))
    } else if(horizontal && active.type==='range') {
      if(delta<0) active.stepDown(5)
      else active.stepUp(5)
      active.dispatchEvent(new Event('change'))
    } else if(command) {
      // Finish a scrolling pane before leaving it for the buttons around it.
      const way=directions[31-Math.clz32(command)], pane=active.closest('.scroll')
      if(pane) chosen=neighbour(items.filter(item=>pane.contains(item)),active,way)
      if(chosen===active) chosen=neighbour(items,active,way)
    }
    unfocus()
    focused=chosen
    chosen.classList.add('padFocus')
    chosen.focus({preventScroll:true})
    chosen.scrollIntoView({block:'nearest'})
    return true
  }

  arrowKeys(()=>currentDialog() || el('menu').hidden || locked ? [] :
    [...el('menu').querySelectorAll('button,a')].filter(node=>!node.disabled && node.getClientRects().length))

  function busy(value) {
    locked=value
    // Disabling a theme button drops focus in some browsers. Give it
    // back unless the player moved on while the world was loading.
    if(value && cards.includes(document.activeElement)) restoreFocus=document.activeElement
    for(const node of [...cards,el('start'),el('restart'),el('lobby')]) node.disabled=value
    el('profile').disabled=value || document.body.dataset.view==='pause'
    el('themes').setAttribute('aria-busy',String(value))
    if(!value && restoreFocus) {
      if(document.activeElement===document.body && !currentDialog()) restoreFocus.focus({preventScroll:true})
      restoreFocus=null
    }
  }
  function mode(name) {
    unfocus()
    el('profile').disabled=locked || name==='pause'
    el('lobby').hidden=name!=='pause'
    if(name==='play') document.activeElement?.blur()
    else if(!currentDialog()) el('start').focus({preventScroll:true})
  }
  function debug(enabled) {
    el('debug').checked=enabled
    book.save()
  }
  busy(true)
  sync()
  function revert(theme) {
    settings().theme=theme.id
    book.save()
    displayWorld()
  }
  return {settings,record,busy,mode,confirm,navigate,debug,currentDialog,revert}
}
