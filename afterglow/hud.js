import { Vector3 } from 'three'

const white='#fff', navy='#0b2038e6', yellow='#ffdc3c', ice='#65e8ff', mint='#57f5b7'
const weapons=['RANGER AR','SCATTERGUN','PLASMA']
const paints=['#43c4e1','#ff993a','#bc82ff']
const rewards=['AMMO','HEALTH','SHIELD','SCRAP']
// The worker rasterizes each actual weapon tier and the static map once.
// Keep the full-size floor art out of the frame loop on mobile.
function image(bytes) {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=256
  const rgba=new Uint8ClampedArray(bytes.buffer,bytes.byteOffset,bytes.length)
  canvas.getContext('2d').putImageData(new ImageData(rgba,256,256),0,0)
  return canvas
}

function survey(ground,map) {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=256
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#15556d'
  ctx.fillRect(0,0,256,256)
  ctx.drawImage(ground,28,28,200,200)
  ctx.drawImage(image(map),0,0)
  ctx.fillStyle='#0939525c'
  ctx.fillRect(0,0,256,256)
  ctx.strokeStyle='#f5feffab'
  ctx.lineWidth=1.5
  ctx.strokeRect(32,32,192,192)
  return canvas
}

const tau=Math.PI*2
const point = new Vector3()
const shield = new Path2D('M0 -9L8 -6L7 3L0 10L-7 3L-8 -6Z')
const heart = new Path2D('M-3 -8H3V-3H8V3H3V8H-3V3H-8V-3H-3Z')
const hazard = new Path2D('M0 -16L17 13H-17Z M-2 -6L-1 4H1L2 -6Z M-2 6V10H2V6Z')
const incoming = new Path2D('M0 -10L13 4L0 0L-13 4Z')
const shard = new Path2D('M-8 -4L1 -9L9 -5L7 4L-2 9L-9 5Z M-5 -2V3L0 5L5 2V-3L0 -5Z')
const padIcons={B:'◀',T:'▶',E:'R3',V:'⇆',X:'LB',Q:'RB'}
const builds = [['B','Wall','5',77],['T','Sentry','10',95],['E','Axe','',57],['V','Shoulder','',96]]

export function createHud(canvas,sim,ground,map,cards) {
  const plan=survey(ground,map), icons=cards.map(image)
  const tier=[0,0,0]
  const ctx=canvas.getContext('2d')
  const p=sim.player
  let W,H,scale,shade,wound,hit=0,kill=false,message='',ttl=0,damage=0,bearing=0
  const numbers=Array.from({length:16},()=>({life:0,pos:new Vector3()}))
  let next=0
  function vignette(edge) {
    const field=ctx.createRadialGradient(W/2,H/2,Math.min(W,H)*.32,W/2,H/2,Math.hypot(W,H)*.53)
    field.addColorStop(0,'#10193000')
    field.addColorStop(1,edge)
    return field
  }
  function resize() {
    const ratio=Math.min(devicePixelRatio,2)
    canvas.width=Math.round(innerWidth*ratio)
    canvas.height=Math.round(innerHeight*ratio)
    scale=Math.max(.58,Math.min(innerWidth/1250,innerHeight/700))
    W=innerWidth/scale
    H=innerHeight/scale
    ctx.setTransform(scale*ratio,0,0,scale*ratio,0,0)
    shade=vignette('#0817315c')
    wound=vignette('#ff172686')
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
  function glyph(path,x,y,color,size=1) {
    ctx.save()
    ctx.translate(x,y)
    ctx.scale(size,size)
    ctx.fillStyle=color
    ctx.fill(path,'evenodd')
    ctx.restore()
  }
  function fade(x,y,w,h,from,to) {
    const grad=ctx.createLinearGradient(x,y,x+w,y+h)
    grad.addColorStop(0,from)
    grad.addColorStop(1,to)
    panel(x,y,w,h,grad)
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
      const title=e.headshot?'PRECISION  ×'+e.chain:['BRIAR','SKITTER','GRAFT'][e.kind]+' DOWN'
      announce(title+'    +'+e.value,.89)
    } else if (e.type==='hurt') {
      damage=.58
      bearing=Math.atan2(e.x-p.x,p.z-e.z)
    } else if (e.type==='wave') announce('WAVE  0'+e.value,1.7)
    else if (e.type==='pickup') announce('+'+e.value+'  '+rewards[e.kind])
    else if (e.type==='blocked') announce(e.value===1?'NEED MORE SCRAP':e.value===3?'MAX TIER':e.value===4?'AIM AT DAMAGED BUILD':'AREA BLOCKED')
    else if (e.type==='upgrade') announce('UPGRADED   +'+(25*e.value)+'%')
    else if (e.type==='build') announce(e.kind?'SENTRY ONLINE':'WALL PLACED')
    else if (e.type==='repair') announce('REPAIRED   +'+e.value+' HP')
    else if (e.type==='break') announce(e.kind?'SENTRY LOST':'WALL LOST')
  }
  function radar(x,y,r,yaw) {
    ctx.save()
    ctx.translate(x,y)
    dot(0,0,r+4,'#03132eae')
    dot(0,0,r+2,'#e1fbfff2')
    dot(0,0,r,navy)
    ctx.clip()
    ctx.rotate(yaw)
    const zoom=r/27
    ctx.scale(zoom,zoom)
    ctx.translate(-p.x,-p.z)
    ctx.drawImage(plan,-32,-32,64,64)
    ctx.fillStyle='#85d6ed40'
    for (let i=-24;i<=24;i+=6) {
      ctx.fillRect(i,-24,.14,48)
      ctx.fillRect(-24,i,48,.14)
    }
    ctx.beginPath()
    ctx.moveTo(p.x,p.z)
    ctx.arc(p.x,p.z,18,-2.34-yaw,-.80-yaw)
    ctx.fillStyle='#a2f4ff42'
    ctx.fill()
    ctx.fillStyle=yellow
    for (const w of sim.walls) if (w.active) ctx.fillRect(w.x-w.width/2,w.z-w.depth/2,w.width,w.depth)
    for (const d of sim.drops) if (d.active) dot(d.x,d.z,.75,mint)
    for (const s of sim.spores) if (s.active) dot(s.x,s.z,.88,yellow)
    for (const e of sim.enemies) if (e.hp) {
      const dx=e.x-p.x,dz=e.z-p.z
      const k=Math.min(1,25/Math.hypot(dx,dz))
      dot(p.x+dx*k,p.z+dz*k,e.kind===2?2.55:1.85,'#8c1646')
      dot(p.x+dx*k,p.z+dz*k,e.kind===2?2.1:1.4,'#ff6854')
    }
    ctx.restore()
    for(let i=0;i<24;i++){
      const a=i*tau/24+yaw
      const x0=Math.sin(a),y0=-Math.cos(a)
      ctx.beginPath()
      ctx.moveTo(x+r*x0,y+r*y0)
      const reach=r-(i%6?2.2:6)
      ctx.lineTo(x+reach*x0,y+reach*y0)
      ctx.strokeStyle=i%6?'#e1fbffad':white
      ctx.lineWidth=i%6?1:2
      ctx.stroke()
    }
    const nx=x+r*Math.sin(yaw),ny=y-r*Math.cos(yaw)
    dot(nx,ny,9,navy)
    label('N',nx,ny+1,10,white,'center')
    dot(x,y,10,'#041633aa')
    ctx.fillStyle=white
    ctx.beginPath()
    ctx.moveTo(x,y-10);ctx.lineTo(x+7,y+7);ctx.lineTo(x,y+4);ctx.lineTo(x-7,y+7)
    ctx.fill()
  }
  // Warn about the nearest off-screen lob. Its bearing stays relative
  // to the player even when the camera is pressed against a wall.
  function warn(input,camera) {
    let closest=Infinity, angle=0
    for(const s of sim.spores) if(s.active){
      const x=s.x-p.x, z=s.z-p.z, y=s.y-p.y-1
      const d=x*x+y*y+z*z
      if(d>=closest) continue
      point.set(s.x,s.y,s.z).project(camera)
      if(point.z>=-1 && point.z<=1 && Math.abs(point.x)<.98 && Math.abs(point.y)<.96) continue
      closest=d
      angle=Math.atan2(x,-z)+input.yaw
    }
    if(closest===Infinity) return
    ctx.save()
    ctx.translate(W/2,H/2)
    ctx.rotate(angle)
    ctx.translate(0,-112)
    ctx.lineWidth=4
    ctx.strokeStyle=navy
    ctx.stroke(incoming)
    glyph(incoming,0,0,closest<16?'#ff6046':yellow)
    ctx.restore()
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
    const cue=p.blocked?'#ff6843':p.target===3?yellow:p.target===2?'#ff7756':white
    dot(0,0,1.75,cue)
    if(p.blocked || input.aim && p.target) {
      ctx.save()
      ctx.shadowColor='#000'
      ctx.shadowBlur=4
      label(p.blocked?'BLOCKED':Math.round(p.targetDistance)+' m',0,33,12,cue,'center')
      ctx.restore()
    }
    if (hit>0) ctx.rotate(Math.PI/4)
    for(let i=0;i<4;i++) {
      ctx.rotate(Math.PI*.5)
      ctx.fillStyle='#081929a6'
      ctx.fillRect(spread-1,-2,11,4)
      ctx.fillStyle=hit>0 ? (kill?'#ff4434':yellow) : cue
      ctx.fillRect(spread,-1,9,2)
    }
    hit-=dt
    ctx.restore()
  }

  function draw(input,camera,dt,stats) {
    ctx.clearRect(0,0,W,H)
    const small=W<820, pad=input.gamepad
    const gap=small?16:34
    ctx.save()
    ctx.fillStyle=damage>.25?wound:shade
    ctx.fillRect(0,0,W,H)
    warn(input,camera)
    reticle(input,dt)
    fade(gap,26,190,42,'#08172bf5','#0f2544c2')
    panel(gap,26,42,42,yellow)
    glyph(hazard,gap+23,48,navy,.79)
    label('WAVE',gap+55,48,18,white,'left',true)
    label('0'+p.wave,gap+148,48,28,white,'right',true)
    label('/ 05',gap+181,50,14,yellow,'right')
    for(let i=0;i<5;i++) panel(gap+i*39,70,34,4,i<p.wave?yellow:'#0f24399e')
    fade(gap-2,78,191,24,'#071729d9','#08172985')
    label(p.remaining+' HOSTILES',gap+11,91,12)
    label(p.score.toLocaleString('en-US')+'  PT',gap+176,91,12,yellow,'right')
    radar(W-gap-65,96,small?50:63,input.yaw)
    if(p.chainTime>0) {
      panel(gap,108,147,24)
      label('PRECISION   ×'+p.chain,gap+12,121,13,yellow)
      panel(gap,132,147*Math.min(1,p.chainTime/4),3,yellow)
    }

    const lifeWidth=small?136:211
    const bottom=H-32
    for(let i=0;i<2;i++){
      const y=bottom-24-i*25, val=i?p.shield:p.hp
      panel(gap,y,lifeWidth+76,22,'#071a30ca')
      const fraction=val/(i?50:100)
      const col=i?ice:(val>25?mint:'#ff573a')
      if(fraction) fade(gap+26,y+4,lifeWidth*fraction,14,i?'#248aff':'#14b99d',col)
      for(let t=1;t<5;t++) panel(gap+26+t*lifeWidth/5,y+4,1.8,14,'#05163260')
      glyph(i?shield:heart,gap+14,y+11,col,.82)
      label(val,gap+lifeWidth+67,y+12,17,white,'right',true)
    }
    const extent=lifeWidth+76
    const ready=(action,cooldown,key,x,w)=>{
      panel(x,bottom-81,w,25,navy)
      const text=(pad?padIcons[key]+' ':input.coarse?'':key+'  ')+action+(cooldown?' '+cooldown.toFixed(1):'')
      label(text,x+w*.5+2,bottom-68,small?10:12,cooldown?white:ice,'center',true)
      panel(x,bottom-58,w*(1-cooldown/(key==='X'?2.5:12)),2,ice)
    }
    ready('DASH',p.dashCooldown,'X',gap,extent*.32)
    ready('PULSE',p.cooldown,'Q',gap+extent*.32+4,extent*.36-4)
    panel(gap+extent*.68+4,bottom-81,extent*.32-4,25,navy)
    glyph(shard,gap+extent*.68+21,bottom-69,yellow,.9)
    label(p.scrap,gap+extent-10,bottom-68,15,yellow,'right',true)
    if(W>=1020 && !input.coarse){
      let left=W*.5-168
      for(const [key,action,cost,width] of builds) {
        panel(left,bottom-29,width,26,'#081b32c7')
        panel(left+5,bottom-25,18,18,'#f1fbffed')
        label(pad?padIcons[key]:key,left+15,bottom-15,pad?10:12,navy,'center')
        label(key==='E'&&p.canDive?'Dive':action,left+29,bottom-15,12)
        if(cost) label(cost,left+width-6,bottom-15,11,yellow,'right')
        left+=width+4
      }
    }
    const q=sim.previews[input.preview], fix=sim.repair
    if((p.canKick || p.canDive) && !q && !fix.active){
      const kick=(pad?'A  ':input.coarse?'':'SPACE  ')+'KICK'
      const dive=(pad?'R3  ':input.coarse?'':'E  ')+'DIVE'
      const text=p.canKick?(p.canDive?kick+'     /     '+dive:kick):dive
      const half=p.canKick&&p.canDive&&!input.coarse?94:62
      panel(W*.5-half,H*.5+56,2*half,26,navy)
      label(text,W*.5,H*.5+70,13,yellow,'center',true)
    } else if(p.canMantle && !q && !fix.active){
      const key=pad?'A   ':input.coarse?'': 'H   '
      panel(W*.5-65,H*.5+56,130,26,navy)
      label(key+(p.mantleHeight>1.55?'CLIMB':'VAULT'),W*.5,H*.5+70,13,ice,'center')
    }
    if(q || fix.active) {
      const enabled=q?q.valid:fix.valid
      const action=q?['RELEASE TO BUILD','NEED SCRAP','AREA BLOCKED','LIMIT REACHED'][q.code]
        :(pad?'▲   REPAIR':input.coarse?'FIX':'G   REPAIR')+'   +'+fix.amount+' HP'
      const text=action+'    /    '+(q||fix).cost+' SCRAP'
      panel(W*.5-119,H*.5+72,238,28,navy)
      label(text,W*.5,H*.5+87,13,enabled?mint:'#ff835e','center')
    }
    ctx.save()
    ctx.translate(W-gap-(input.coarse&&!small?100:0),bottom)
    tier[p.weapon]=p.level
    for(let i=0;i<3;i++){
      const cur=i===p.weapon
      const x=(i-3)*71,y=cur?-59:-54
      if(cur) panel(x-3,y-3,71,60,white)
      fade(x,y,65,54,cur?paints[i]:'#487593ee',cur?'#173b62':navy)
      panel(x,y+49,65,5,paints[i])
      ctx.save()
      ctx.translate(x+34,y+24)
      ctx.rotate(-.23)
      ctx.drawImage(icons[3*tier[i]+i],-33,-33,66,66)
      ctx.restore()
      label(i+1,x+9,y+41,11,white)
      for(let j=0;j<tier[i];j++) panel(x+51-j*9,y+40,5,4,yellow)
    }
    panel(-204,-131,199,24)
    label((p.level===3?'MAX':pad?'▼   BOOST 8':input.coarse?'BOOST 8':'U   BOOST  8'),-194,-118,12,p.scrap>=8?yellow:white)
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
        label(n.value,W*(.5+.5*point.x)+18,H*(.5-.5*point.y)-23-(.55-n.life)*96,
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
      panel(gap,142,270,26)
      label(stats,gap+10,156,13,mint)
    }
    ctx.restore()
  }
  function reset() {
    hit=damage=ttl=0
    tier.fill(0)
    for (const n of numbers) n.life=0
  }
  return { event, draw, reset }
}
