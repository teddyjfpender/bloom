import { themeFor } from './themes.js'

// Logical action codes are also the original touch button IDs. Only
// physical keyboard events pass through the user-editable mapping.
export const bindings = [
  ['KeyW','Move forward'],['KeyS','Move back'],['KeyA','Strafe left'],['KeyD','Strafe right'],
  ['ShiftLeft','Sprint',10],['Space','Jump / wall kick',0],['KeyH','Vault / climb',0],
  ['KeyC','Crouch / slide',1],['KeyX','Dash',4],
  ['ArrowLeft','Look left'],['ArrowRight','Look right'],['ArrowUp','Look up'],['ArrowDown','Look down'],
  ['KeyF','Fire',7],['KeyZ','Aim / cancel build',6],['KeyV','Switch shoulder',8],
  ['KeyR','Reload',2],['KeyQ','Pulse',5],['KeyE','Melee / dive / salvage',11],
  ['Digit1','Primary weapon'],['Digit2','Scatter weapon'],['Digit3','Piercing weapon'],
  ['next','Cycle weapon',3],['KeyU','Upgrade weapon',13],
  ['KeyB','Build wall',14],['KeyT','Deploy sentry',15],['KeyG','Repair',12],
  ['KeyP','Pause / resume',9],['F3','Performance display']
]
export const buttons=['A','B','X','Y','LB','RB','LT','RT','View','Menu','L3','R3','▲','▼','◀','▶']
const shapes=['×','○','□','△','L1','R1','L2','R2','Share','Options',...buttons.slice(10)]
const bayx=['B','A','Y','X','L','R','ZL','ZR','−','+',...buttons.slice(10)]

// Prompts describe physical positions. The game and menu always consume
// the same standard button indices, even when a driver hides its identity.
export function buttonNames(style,id='') {
  if(style==='auto') {
    if(/054c|dualshock|dualsense|playstation/i.test(id)) return shapes
    if(/057e|nintendo|joy-con/i.test(id)) return bayx
  }
  return style==='shapes'?shapes:style==='bayx'?bayx:buttons
}
export const defaultKeys=Object.fromEntries(bindings.map(([id])=>[id,id==='next'?'KeyY':id]))
export const defaultPad=buttons.map((_,i)=>i)
export const validKey=code=>typeof code==='string' &&
  /^(Key[A-Z]|Digit[0-9]|Numpad[0-9]|ShiftLeft|Space|Arrow(Up|Down|Left|Right)|F3|Comma|Period|Slash|Backslash|Minus|Equal|Bracket(Left|Right)|Semicolon|Quote|Enter|Backquote)$/.test(code)
export const physicalKey=code=>code==='ShiftRight'?'ShiftLeft':code
const short={ShiftLeft:'Shift',ArrowLeft:'←',ArrowRight:'→',ArrowUp:'↑',ArrowDown:'↓',
  Comma:',',Period:'.',Slash:'/',Backslash:'\\',Minus:'−',Equal:'=',BracketLeft:'[',BracketRight:']',
  Semicolon:';',Quote:"'",Backquote:'`'}
export function keyName(code) {
  return short[code] ?? code.replace(/^(Key|Digit)/,'').replace('Numpad','Num ')
}

// Keep a bijection. Binding an occupied key exchanges the two actions,
// including the two halves of a movement axis.
export function remap(map,id,value) {
  const owner=Object.keys(map).find(k=>map[k]===value)
  if(owner!==undefined) map[owner]=map[id]
  map[id]=value
  return owner
}

const choices={
  quality:['auto','high','fast'],weather:['clear','squall'],
  prompts:['auto','abxy','shapes','bayx'],
  target:[0,60,90,120,144,165,240],cap:[0,30,60,90,120,144,165,240]
}
export const ranges={
  volume:[0,100,70],blur:[0,150,100],fov:[50,82,57],
  mouse:[20,250,100],stickSpeed:[20,250,100],ads:[20,100,54],deadzone:[4,32,14]
}
export function preferences(source={},steady=false) {
  const cfg={theme:themeFor(source?.theme).id,steady,rumble:true,invert:false,audio:true,debug:false}
  for(const [k,v] of Object.entries(cfg)) if(typeof v==='boolean' && typeof source?.[k]==='boolean') cfg[k]=source[k]
  for(const [k,values] of Object.entries(choices)) cfg[k]=values.includes(source?.[k]) ? source[k] : values[0]
  for(const [k,[min,max,fallback]] of Object.entries(ranges)) {
    const x=source?.[k]
    cfg[k]=Number.isFinite(x)?Math.round(Math.max(min,Math.min(max,x))):fallback
  }
  const keys={...defaultKeys}
  for(const id of Object.keys(keys)) if(validKey(source?.keys?.[id])) remap(keys,id,source.keys[id])
  cfg.keys=keys
  const pad=source?.pad
  cfg.pad=Array.isArray(pad) && pad.length===16 && pad[9]===9 &&
    defaultPad.every(i=>pad.includes(i)) ? pad.slice() : defaultPad.slice()
  return cfg
}

// Local identities keep the entire game portable, including file://.
// No account credentials are collected. Index zero is always Guest.
const slot='bloom.afterglow.players.v1'
const callsign=name=>typeof name==='string'?name.normalize().trim().replace(/\s+/g,' ').slice(0,20):''
const score=n=>Number.isSafeInteger(n) && n>0?n:0
export function profiles(storage,steady=false) {
  let data,legacy=0,saved=!!storage
  try {
    legacy=score(Number(storage?.getItem('bloom.afterglow.best')))
    data=JSON.parse(storage?.getItem(slot) || 'null')
  } catch { saved=false }
  const players=[]
  const player=(name,p)=>({name,best:score(p?.best),settings:preferences(p?.settings,steady)})
  players.push(player('Guest',data?.players?.[0]))
  players[0].best=Math.max(players[0].best,legacy)
  const find=name=>players.findIndex(p=>p.name.toLowerCase()===name.toLowerCase())
  if(Array.isArray(data?.players)) for(const p of data.players.slice(1,9)) {
    const name=callsign(p?.name)
    if(name && find(name)<0) players.push(player(name,p))
  }
  let index=Number.isInteger(data?.index) && players[data.index]?data.index:0
  function save() {
    try {
      storage.setItem(slot,JSON.stringify({players,index}))
      saved=true
    } catch { saved=false }
  }
  function signIn(i) {
    if(!Number.isInteger(i) || !players[i]) return false
    index=i
    save()
    return true
  }
  function create(value) {
    const name=callsign(value)
    if(!name) return 'Enter a callsign.'
    if(find(name)>=0) return 'That callsign already exists. Choose it above.'
    if(players.length>=9) return 'All eight profile slots are in use.'
    players.push(player(name,{settings:players[0].settings}))
    signIn(players.length-1)
    return ''
  }
  // A controller can create a local player without a hardware keyboard.
  function suggest(current) {
    const hues=['Amber','Coral','Golden','Indigo','Silver','Jade','Ruby','Violet']
    const birds=['Kestrel','Wren','Swift','Heron','Owl','Finch','Falcon','Raven']
    const size=hues.length*birds.length, start=Math.floor(Math.random()*size)
    for(let i=0;i<size;i++) {
      const n=(start+i)%size
      const name=hues[Math.floor(n/birds.length)]+' '+birds[n%birds.length]
      if(name!==current && find(name)<0) return name
    }
  }
  function remove() {
    if(index===0) return
    players.splice(index,1)
    signIn(0)
  }
  return {players,create,suggest,signIn,save,remove,get saved(){return saved},get active(){return players[index]}}
}
