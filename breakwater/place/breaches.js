// Every approach uses the same spot index and inward normal as the Watch.
// Keep the red and ivory quay markings separate from the gold purchase signs.
import * as T from 'three'
import { heightAt, map } from '../data/map.js'
import { wallAt } from '../data/uses.js'

const stripe = [3,3,506,90], rag = [3,102,248,150], metal = [264,104,244,148]
const iron = 0x465151, zinc = 0x90978f, oxide = 0x984630, salt = 0xd9cdb2

// One small weathered sheet for all the braces, edge plates and torn cloth.
function paint() {
  const c = document.createElement('canvas'), g = c.getContext('2d')
  c.width = 512
  c.height = 256
  const fill = (color,x,y,w,h) => { g.fillStyle=color; g.fillRect(x,y,w,h) }
  fill('#d7d4c7',0,0,512,256)
  fill('#1e2220',0,0,512,96)
  fill('#ab3322',6,6,500,84)
  for (const side of [-1,1]) {
    g.save()
    g.translate(256,48)
    g.scale(side,1)
    g.fillStyle = '#ffedbb'
    for (const x of [51,112,173]) {
      g.beginPath()
      g.moveTo(x,0)
      g.lineTo(x+33,-41); g.lineTo(x+67,-41)
      g.lineTo(x+34,0)
      g.lineTo(x+67,41); g.lineTo(x+33,41)
      g.fill()
    }
    for (const y of [-27,27]) {
      g.fillStyle = '#271811'
      g.beginPath(); g.arc(235,y,7,0,2*Math.PI); g.fill()
      fill('#bcaa8b',232,y-4,6,5)
    }
    g.restore()
  }
  // Three long gouges through the painted centre.
  fill('#262624',219,6,74,84)
  g.fillStyle = '#f6d79b'
  for (let i = -1; i <= 1; i++) {
    const x = 257 + 18*i
    g.beginPath(); g.moveTo(x-17,83); g.lineTo(x-1,24); g.lineTo(x+13,12); g.lineTo(x+10,36); g.fill()
  }
  fill('#923024',0,98,256,158)
  fill('#e9cf9f',0,123,256,26)
  fill('#eee1bb',0,157,256,6)
  for (let x = 0; x < 256; x++) {
    const v = .17 + .1*Math.sin(x*.112) + .07*Math.cos(x*.173)
    fill('rgba(34,13,12,' + v + ')',x,98,1,158)
  }
  let seed = 27
  const dice = () => (seed = seed*16807 % 2147483647) / 2147483647
  for (let i = 0; i < 4400; i++) {
    const x = dice()*512, y = dice()*256
    fill(i%3 ? '#301a1375' : '#ffecb954',x,y,dice()**4*18+1,dice()*3)
  }
  const atlas = new T.CanvasTexture(c)
  atlas.colorSpace = T.SRGBColorSpace
  atlas.anisotropy = 4
  return atlas
}

export function createBreaches() {
  const pos = [], uv = [], color = [], index = [], tint = new T.Color()
  const entries = map.spawns.map((s,i) => {
    const { x,z,nx,nz,tall,floor } = wallAt(...s.at)
    const base = heightAt(...s.at), climb = s.kind === 'climb', wet = s.kind === 'water'
    const reef = floor.id === 'reef'
    const top = climb ? tall : wet ? 1.45 : 2.19
    const depth = climb ? .13 : wet ? reef ? .38 : .24 : .15
    const thick = climb || wet ? .29 : .12
    // Face coordinates are horizontal tangent, elevation and inward
    // offset. All triangles are opaque and depth tested in the world.
    const point = (u,h,v) => pos.push(x+nz*u+nx*v,base+h,z-nx*u+nz*v)
    function quad(points, rgb, region = metal, left = 0, right = 1) {
      const n = pos.length/3, [a,b,w,h] = region
      tint.set(rgb)
      for (let j = 0; j < 4; j++) {
        point(...points[j])
        color.push(tint.r,tint.g,tint.b)
        uv.push((a + (j < 2 ? left : right)*w)/512, 1 - (b + (j===1 || j===2 ? h : 0))/256)
      }
      index.push(n,n+1,n+2,n,n+2,n+3)
    }
    function bar(u,h,v,w,t,d, rgb, face, angle = 0) {
      const c = Math.cos(angle), s = Math.sin(angle)
      const p = (a,b,r) => [u+c*a*w-s*b*t,h+s*a*w+c*b*t,v+r*d]
      const a = p(-.5,.5,.5), b = p(-.5,-.5,.5), c1 = p(.5,-.5,.5), e = p(.5,.5,.5)
      const A = p(-.5,.5,-.5), B = p(-.5,-.5,-.5), C = p(.5,-.5,-.5), E = p(.5,.5,-.5)
      quad([a,b,c1,e],face ? 0xffffff : rgb,face)
      quad([E,C,B,A],rgb)
      quad([A,a,e,E],rgb)
      quad([B,C,c1,b],rgb)
      quad([A,B,b,a],rgb)
      quad([e,c1,C,E],rgb)
    }
    if (wet) {
      // A rusted sluice and a bent grille over the waterline. At ebb
      // the open, scoured bed is visible exactly under the entry point.
      bar(0,.63,depth-.14,1.46,1.36,.16,0x090e0f)
      for (const side of [-1,1]) {
        bar(side*.69,.57,depth-.12,.14,1.24,.22,zinc)
        bar(side*.49,.56,depth-.029,.062,1.18,.081,zinc)
        bar(side*.31,.78,depth-.045,.059,.79,.079,zinc,undefined,side*.29)
        bar(side*.16,1,depth-.045,.056,.42,.08,zinc,undefined,side*.19)
        bar(side*.66,.075,depth,.16,.145,.073,oxide)
      }
      bar(0,1.04,depth,1.4,.054,.063,zinc)
      bar(0,.12,depth,1.43,.08,.1,zinc)
      if (!reef) {
        bar(0,.009,.80,1.35,.024,1.29,0x12191b)
        for (const side of [-1,1]) bar(side*.68,.02,.80,.07,.05,1.28,iron)
        bar(0,.02,1.43,1.43,.05,.07,iron)
      }
    } else if (climb) {
      // Bent steel corner guards straddle the route over the capstone.
      bar(0,top+.008,-.20,1.56,.05,.66,oxide)
      for (const side of [-1,1]) {
        bar(side*.59,top-.18,.02,.095,.46,.185,iron)
        bar(side*.59,top+.065,-.19,.074,.107,.66,iron)
      }
      // Torn ends hang at different lengths and ripple across the face.
      const cloth = (k, bottom) => {
        const t = k/16, a = k*.62+i*4.3
        const u = (t-.5)*.68, tear = (k+i*3)%7 === 2 ? .175 : 0
        return [u+.017*bottom*Math.cos(a),top-.27-bottom*(.44+.061*Math.sin(a)+.044*Math.cos(a*3.77)-tear),
          .12 + bottom*(.054+.038*Math.cos(a))]
      }
      for (let k = 0; k < 16; k++) {
        quad([cloth(k,0),cloth(k,1),cloth(k+1,1),cloth(k+1,0)],0xffffff,rag,k/16,(k+1)/16)
      }
    } else {
      // Short corner plates on the lintel, clear of the five loose planks.
      for (const side of [-1,1]) bar(side*.70,1.985,.084,.10,.27,.086,oxide)
    }
    bar(0,top-thick*.5,depth-.055,climb || wet ? 1.56 : 1.06,thick,.13,iron,stripe)
    return { x:wet?s.at[0]:x, y:base+top, z:wet?s.at[1]:z, nx,nz,wet,depth,base }
  })
  const g = new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new T.Float32BufferAttribute(color,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(index)
  g.computeVertexNormals()
  const material = new T.MeshStandardMaterial({ map:paint(), vertexColors:true, roughness:.78, metalness:.1 })
  material.userData.lift = 1.55
  const root = new T.Mesh(g,material)
  root.name = 'breaches'
  root.receiveShadow = true
  const step = debris(root,entries)
  return { root, step }
}

// Damp flakes on the ledges, pale spray on a flooded gate. Simulated only
// during arrivals. One bounded instance buffer, no particles behind walls.
function debris(parent, entries) {
  const per = 13, bursts = Array.from({ length: 6 }, () => ({ age:1 }))
  const chips = new T.InstancedMesh(new T.OctahedronGeometry(),new T.MeshStandardMaterial({roughness:.72}),bursts.length*per)
  chips.frustumCulled = chips.visible = false
  chips.instanceMatrix.setUsage(T.DynamicDrawUsage)
  parent.add(chips)
  const chip = new T.Object3D(), color = new T.Color()
  let cursor = 0, last = 0
  return ({ state:{world}, events, dt, calm }) => {
    if (world.clock < last || calm) {
      for (const b of bursts) b.age = 1
      chips.visible = false
    }
    last = world.clock
    if (calm) return
    for (const event of events) if (event.tag === 40 && entries[event.value]) {
      const b = bursts[cursor++ % bursts.length]
      b.gate = entries[event.value]
      b.age = 0
    }
    let n = 0
    for (const b of bursts) {
      const t = b.age
      if (t >= .84) continue
      b.age += dt
      const { x,y,z,nx,nz,wet,depth,base } = b.gate
      for (let i = 0; i < per; i++) {
        const v = (i*53%17)/17, side = Math.sin(i*4.1)*(.38+.56*t)
        const up = (wet ? world.water : y+.04) + t*((wet?3.2:.65)+v*1.65-5*t)
        if (up < (wet ? world.water : base)) continue
        const inward = (wet ? 0 : depth) + (.41+v*.58)*t
        chip.position.set(x+nx*inward+nz*side,up,z+nz*inward-nx*side)
        const r = (.016+.023*v)*Math.min(1,(.84-t)*6)
        chip.scale.set(r,wet?r*2.5:r*.51,r*.76)
        chip.rotation.set(i+t*6,4*t-i,i+t*8)
        chip.updateMatrix()
        color.set(wet ? 0xbee6ed : i%3 ? salt : oxide)
        chips.setMatrixAt(n,chip.matrix)
        chips.setColorAt(n++,color)
      }
    }
    chips.visible = n > 0
    if (n) {
      chips.count = n
      chips.instanceMatrix.needsUpdate = chips.instanceColor.needsUpdate = true
    }
  }
}
