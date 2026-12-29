import { Vector3 } from 'three'

const white='#fff', navy='#0b2038e6', yellow='#ffdc3c', ice='#65e8ff', mint='#57f5b7'
const weapons=['RANGER AR','SCATTERGUN','PLASMA']
const paints=['#43c4e1','#ff993a','#bc82ff']
const rewards=['AMMO','HEALTH','SHIELD','SCRAP']
const icons = [
  'M0 8h12V5h9V1h14v4h-8v2h19v3h8v3h-9v2H31l3 7h-6l-3-7h-6l-3 6h-5l2-7H7L0 18Z',
  'M0 12l12-4h11V6h27v2h5v4H41v4H28v-3h-7l-2 7h-4v-6l-14 6Z',
  'M2 9l8-5h8v3h5V2h15v3h8v3h7v9h-8v2H25v-3h-6l-3 6h-5l1-8H2Z'
].map(path=>new Path2D(path))
const tau=Math.PI*2
const point = new Vector3()

export function createHud(canvas,sim,cover) {
  const ctx=canvas.getContext('2d')
  const p=sim.player
  let W,H,scale,hit=0,kill=false,message='',ttl=0,damage=0,bearing=0
  const numbers=Array.from({length:16},()=>({life:0,pos:new Vector3()}))
  let next=0
  function resize() {
    const ratio=Math.min(devicePixelRatio,2)
    canvas.width=Math.round(innerWidth*ratio)
    canvas.height=Math.round(innerHeight*ratio)
    scale=Math.max(.58,Math.min(innerWidth/1250,innerHeight/700))
    W=innerWidth/scale
    H=innerHeight/scale
    ctx.setTransform(scale*ratio,0,0,scale*ratio,0,0)
  }
  resize()
  addEventListener('resize',resize)
  function label(text,x,y,size,color=white,align='left',slant=false) {
    ctx.font=(slant?'italic ':'')+'900 '+size+'px Arial, sans-serif'
    ctx.textAlign=align
    ctx.textBaseline='middle'
    ctx.fillStyle=color
    ctx.fillText(text,x,y)
  }
  function panel(x,y,w,h,color=navy) {
    ctx.fillStyle=color
    ctx.beginPath()
    ctx.moveTo(x+5,y);ctx.lineTo(x+w+5,y);ctx.lineTo(x+w,y+h);ctx.lineTo(x,y+h)
    ctx.fill()
  }
  function dot(x,y,r,color) {
    ctx.fillStyle=color
    ctx.beginPath()
    ctx.arc(x,y,r,0,tau)
    ctx.fill()
  }
  function announce(text,seconds=1.3) { message=text;ttl=seconds }
  function event(e) {
    if (e.type==='hit'||e.type==='crit') {
      hit=.16
      kill=false
      const n=numbers[next++%numbers.length]
      n.life=.55
      n.value=e.value
      n.crit=e.type==='crit'
      n.pos.set(e.x+(next%3-1)*.24,e.y+.19,e.z)
    } else if (e.type==='kill') {
      hit=.22
      kill=true
      announce('+'+e.value+'    •    '+['BRIAR','SKITTER','GRAFT'][e.kind]+' DOWN',.89)
    } else if (e.type==='hurt') {
      damage=.58
      bearing=Math.atan2(e.x-p.x,p.z-e.z)
    } else if (e.type==='wave') announce('WAVE  0'+e.value,1.7)
    else if (e.type==='pickup') announce('+'+e.value+'  '+rewards[e.kind])
    else if (e.type==='blocked') announce(e.value===1?'NEED MORE SCRAP':e.value===3?'MAX TIER':'AREA BLOCKED')
    else if (e.type==='upgrade') announce('UPGRADED   +'+(25*e.value)+'%')
    else if (e.type==='build') announce(e.kind?'SENTRY ONLINE':'WALL PLACED')
    else if (e.type==='break') announce(e.kind?'SENTRY LOST':'WALL LOST')
  }
  function radar(x,y,r,yaw) {
    ctx.save()
    ctx.translate(x,y)
    dot(0,0,r+2,'#fff9')
    dot(0,0,r,navy)
    ctx.clip()
    ctx.rotate(yaw)
    const zoom=r/27
    ctx.scale(zoom,zoom)
    ctx.translate(-p.x,-p.z)
    ctx.fillStyle='#256074'
    ctx.fillRect(-24,-24,48,48)
    ctx.fillStyle='#398492'
    for (let i=-24;i<=24;i+=6) {
      ctx.fillRect(i,-24,.16,48)
      ctx.fillRect(-24,i,48,.16)
    }
    ctx.fillStyle='#8db5ba'
    for (const [cx,cz,w,d] of cover) ctx.fillRect(cx-w/2,cz-d/2,w,d)
    ctx.fillStyle=yellow
    for (const w of sim.walls) if (w.active) ctx.fillRect(w.x-w.width/2,w.z-w.depth/2,w.width,w.depth)
    for (const d of sim.drops) if (d.active) dot(d.x,d.z,.75,mint)
    for (const e of sim.enemies) if (e.hp) {
      const dx=e.x-p.x,dz=e.z-p.z
      const k=Math.min(1,25/Math.hypot(dx,dz))
      dot(p.x+dx*k,p.z+dz*k,e.kind===2?2.2:1.52,'#ff534d')
    }
    ctx.restore()
    ctx.fillStyle=white
    ctx.beginPath()
    ctx.moveTo(x,y-10);ctx.lineTo(x+7,y+7);ctx.lineTo(x,y+4);ctx.lineTo(x-7,y+7)
    ctx.fill()
  }
  function reticle(input,dt) {
    ctx.save()
    ctx.translate(W/2,H/2)
    if (damage>0) {
      ctx.save()
      ctx.globalAlpha=Math.min(1,damage*2.5)
      ctx.rotate(bearing+input.yaw)
      ctx.strokeStyle='#ff392c'
      ctx.lineWidth=6
      ctx.beginPath()
      ctx.arc(0,0,88,-1.96,-1.18)
      ctx.stroke()
      ctx.restore()
      damage-=dt
    }
    const spread=(p.weapon===1?19:8)+p.recoil*9-(input.aim?4:0)
    dot(0,0,3,'#071327a0')
    dot(0,0,1.75,white)
    if (hit>0) ctx.rotate(Math.PI/4)
    for(let i=0;i<4;i++) {
      ctx.rotate(Math.PI*.5)
      ctx.fillStyle='#081929a6'
      ctx.fillRect(spread-1,-2,11,4)
      ctx.fillStyle=hit>0 ? (kill?'#ff4434':yellow) : white
      ctx.fillRect(spread,-1,9,2)
    }
    hit-=dt
    ctx.restore()
  }

  function draw(input,camera,dt,stats) {
    ctx.clearRect(0,0,W,H)
    const small=W<820
    const gap=small?16:34
    ctx.save()
    const vignette=ctx.createRadialGradient(W/2,H/2,Math.min(W,H)*.32,W/2,H/2,Math.hypot(W,H)*.53)
    vignette.addColorStop(0,'#10193000')
    vignette.addColorStop(1,damage>.25?'#ff172686':'#0817315c')
    ctx.fillStyle=vignette
    ctx.fillRect(0,0,W,H)
    reticle(input,dt)
    panel(gap,26,181,42)
    panel(gap,26,6,42,yellow)
    label('WAVE  0'+p.wave,gap+19,48,23,white,'left',true)
    label('/ 05',gap+135,50,16,yellow)
    panel(gap,72,180,27,'#0b2038b5')
    label(p.remaining+' HOSTILES',gap+12,86,13)
    label(p.score.toLocaleString('en-US'),gap+171,86,14,yellow,'right')
    radar(W-gap-68,93,small?54:68,input.yaw)

    const lifeWidth=small?165:239
    const bottom=H-32
    for(let i=0;i<2;i++){
      const y=bottom-24-i*24, val=i?p.shield:p.hp
      panel(gap,y,lifeWidth+54,21)
      const fraction=val/(i?50:100)
      if(fraction) panel(gap+3,y+3,lifeWidth*fraction,15,i?ice:(val>25?mint:'#ff573a'))
      label(val,gap+lifeWidth+44,y+11,17,white,'right',true)
    }
    panel(gap+6,bottom-84,lifeWidth+48,30)
    label((input.coarse?'':'Q   ')+(p.cooldown?'PULSE  '+Math.ceil(p.cooldown)+'s':'PULSE  READY'),gap+18,bottom-68,14,p.cooldown?white:ice)
    label(p.scrap+' SCRAP',gap+lifeWidth+44,bottom-68,14,yellow,'right')
    panel(gap+8,bottom-111,134,23)
    label((input.coarse?'':'X   ')+(p.dashCooldown?'DASH  '+p.dashCooldown.toFixed(1)+'s':'DASH  READY'),gap+18,bottom-99,13,p.dashCooldown?white:ice)
    if(!small && !input.coarse){
      panel(W/2-197,H-61,394,31,'#07172ec7')
      label('B   WALL  5     /     T   SENTRY  10     /     E   MELEE     /     V   SIDE',W/2,H-45,12,white,'center')
    }
    ctx.save()
    ctx.translate(W-gap-(input.coarse&&!small?100:0),bottom)
    for(let i=0;i<3;i++){
      const cur=i===p.weapon
      const x=(i-3)*71,y=cur?-59:-54
      panel(x,y,65,54,cur?white:navy)
      panel(x,y+49,65,5,paints[i])
      ctx.save()
      ctx.translate(x+8,y+17)
      ctx.rotate(-.18)
      ctx.fillStyle=cur?navy:white
      ctx.fill(icons[i])
      ctx.restore()
      label(i+1,x+9,y+40,11,cur?navy:white)
    }
    panel(-204,-131,199,24)
    label((p.level===3?'MAX':input.coarse?'BOOST 8':'U   BOOST  8'),-194,-118,12,p.scrap>=8?yellow:white)
    for(let i=0;i<3;i++) panel(-80+i*21,-125,14,11,i<p.level?yellow:'#5a738e')
    panel(-211,-104,206,38)
    label(p.ammo,-197,-83,29,p.ammo?white:yellow,'left',true)
    label('/ '+p.reserve,-152,-82,16)
    label(p.reload?'LOADING':weapons[p.weapon],-14,-83,13,paints[p.weapon],'right')
    if(p.reload) panel(-211,-70,206*p.reload,4,yellow)
    ctx.restore()
    for(const n of numbers) if(n.life>0) {
      point.copy(n.pos).project(camera)
      if(point.z<1 && point.z>0){
        ctx.save()
        ctx.globalAlpha=Math.min(1,n.life*5)
        ctx.shadowColor='#120827'
        ctx.shadowBlur=4
        label(n.value,W*(.5+.5*point.x),H*(.5-.5*point.y)-(.55-n.life)*96,
          n.crit?29:20,n.crit?yellow:white,'center',true)
        ctx.restore()
      }
      n.life-=dt
    }
    if(ttl>0||p.intermission) {
      const msg=p.intermission?'NEXT WAVE IN  '+Math.ceil(p.intermission):message
      ctx.globalAlpha=p.intermission?1:Math.min(1,ttl*5)
      panel(W/2-117,75,234,34)
      label(msg,W/2,93,16,yellow,'center',true)
      ctx.globalAlpha=1
      ttl-=dt
    }
    if(input.debug){
      panel(gap,110,270,26)
      label(stats,gap+10,124,13,mint)
    }
    ctx.restore()
  }
  function reset() {
    hit=damage=ttl=0
    for (const n of numbers) n.life=0
  }
  return { event, draw, reset }
}
