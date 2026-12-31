// Event 50 carries a world direction. Foes carry world positions.
// Only positions need the keeper's position subtracted. In CSS a
// positive rotation points right. In Watch a positive yaw looks left.
export const direction=(dx,dz,yaw)=>Math.atan2(dx,-dz)+yaw

// A Hand inflicts damage at the end of state 2. State 3 usually
// means it is recovering. A Slip can still land during its pounce,
// and a charging Plater can still hit. Act 14 is an open helmet.
export function attacking(f) {
  if (f.state===2) return f.act>0 && f.act<14 && f.act!==9
  if (f.state!==3) return false
  return f.act===4 ? f.k<1.5 : f.act===6 && f.k<2
}

// Create only as many elements as have been visible together.
// Leave them attached. In a crowd this avoids rebuilding a string
// of markup and replacing the whole ring every display frame.
function markers(parent) {
  const nodes=[]
  let used=0,previous=0
  return {
    take(cls) {
      let node=nodes[used++]
      if (!node) {
        node=parent.ownerDocument.createElement('i')
        nodes.push(node)
        parent.append(node)
      } else if (node.hidden) node.hidden=false
      if (node.className!==cls) node.className=cls
      return node.style
    },
    end() {
      for(let i=used;i<previous;i++) nodes[i].hidden=true
      previous=used
      used=0
    }
  }
}

const sections=16, unit=2*Math.PI/sections
function arrow(style,angle,opacity) {
  const turn='rotate('+angle.toFixed(2)+'rad)', level=opacity.toFixed(2)
  if(style.transform!==turn) style.transform=turn
  if(style.opacity!==level) style.opacity=level
}

export function createDanger(ring,sense,v) {
  const arcs=markers(ring),stars=markers(sense),hits=[]
  const strength=new Float32Array(sections),angles=new Float32Array(sections)
  return {
    reset() {
      hits.length=0
      arcs.end()
      stars.end()
    },
    hit(e) {
      if (e.nx*e.nx+e.nz*e.nz<.01) return
      hits.push({x:e.nx,z:e.nz,t:1.4})
    },
    step(dt,now,foes,camera,yaw) {
      let left=0
      for(const b of hits) {
        b.t-=dt
        if(b.t<=0) continue
        hits[left++]=b
        arrow(arcs.take('hurt'),direction(b.x,b.z,yaw),Math.min(1,b.t*2))
      }
      hits.length=left
      const star=now.ink.includes(6)
      // Respect sight zoom and a narrow window. The ring only calls
      // out the sides and rear, leaving the reticle clear.
      const edge=Math.min(.82,Math.atan(1/camera.projectionMatrix.elements[0]))
      const cutoff=Math.cos(edge),sn=Math.sin(yaw),cs=Math.cos(yaw)
      strength.fill(0)
      for(const f of foes) {
        if (f.state===0 || f.state===8) continue
        const dx=f.x-now.x,dz=f.z-now.z,d2=dx*dx+dz*dz
        if(d2>196) continue
        const windup=attacking(f)
        if(windup && star) {
          v.set(f.x,f.y+(f.kind===1 ? .94 : f.kind===7 ? 3.1 : 1.95)*(f.size||1),f.z).project(camera)
          if(v.z>=-1 && v.z<=1 && Math.abs(v.x)<1 && Math.abs(v.y)<1) {
            const style=stars.take('')
            style.left=((v.x+1)*50).toFixed(1)+'%'
            style.top=((1-v.y)*50).toFixed(1)+'%'
          }
        }
        if (d2>(windup?81:11.56) || d2<.0001) continue
        const far=Math.sqrt(d2)
        if (-sn*dx-cs*dz>=cutoff*far) continue
        const angle=direction(dx,dz,yaw)
        const i=Math.round(angle/unit)&(sections-1)
        // A live attack wins over every close body in the same arc.
        const weight=(windup?24:12)-far
        if(weight<=strength[i]) continue
        strength[i]=weight
        angles[i]=angle
      }
      for(let i=0;i<sections;i++) {
        const w=strength[i]
        if(!w) continue
        const strike=w>12
        arrow(arcs.take(strike?'back strike':'back'),angles[i],strike?1:Math.min(1,1.2-(12-w)/3.4))
      }
      arcs.end()
      stars.end()
    }
  }
}
