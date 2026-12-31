import test from 'node:test'
import assert from 'node:assert/strict'
import { blocks, edges, floors, floorAt, heightAt } from '../data/map.js'
import { clearAt } from '../view/eye.js'

// A direct sweep of every wall is inexpensive enough as a test oracle.
// In a frame, shoulder placement, camera travel and aiming can each
// consult the same walls many times.
function brute(x,y,z,open) {
  const i=floorAt(x,z)
  if (i>=0) {
    const f=floors[i], h=heightAt(x,z)
    if (f.door && !(open & 1 << f.door-1) || y<h+.3 || f.roof && y>h+f.roof-.25) return false
  } else if(y<=-1) return false
  for (const e of edges) {
    if(i<0 ? y>=e.top+.3 : (e.door && open & 1 << e.door-1 || y>e.top+.3 || y<e.base-.3)) continue
    const [l,t,r,b]=e.box
    if(Math.hypot(Math.max(l-x,0,x-r),Math.max(t-z,0,z-b))<(i<0 ? 3.5 : .3)) return false
  }
  if(i<0) return true
  for(const p of blocks){
    if(y>p.top+.3 || y<p.base-.3) continue
    const [l,t,r,b]=p.box
    if(p.round ? Math.hypot(x-(l+r)/2,z-(t+b)/2)<(r-l)/2+.3 : x>l-.3 && x<r+.3 && z>t-.3 && z<b+.3) return false
  }
  return true
}

test('third-person clearance agrees with every wall at doors, grid seams and offshore',()=>{
  const check=(x,y,z,open)=>assert.equal(clearAt(x,y,z,open),brute(x,y,z,open),[x,y,z,open].join(' '))
  for(const e of edges){
    const [x,z,r,b]=e.box
    for(const open of [0,511]) for(const along of [0,.5,1]) {
      const xx=x+(r-x)*along, zz=z+(b-z)*along
      for(const pad of [-3.5,-.3,0,.3,3.5]) {
        check(xx+pad,e.base+.9,zz,open)
        check(xx,e.top+.3,zz+pad,open)
      }
    }
  }
  for(let x=-40;x<=40;x+=2) for(let z=-28;z<=40;z+=2) for(const open of [0,85,511]){
    const h=heightAt(x,z)
    check(x,Number.isFinite(h)?h+1.6:.3,z,open)
  }
})
