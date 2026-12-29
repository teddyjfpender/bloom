import { Vector3 } from 'three'

// Fit in light space, including all possible occluders behind the camera.
// Choosing the projection from caster bounds preserves long shadows from
// enemies just outside the screen. Quantized spans and whole-texel origins
// keep the depth map from crawling during small movements.
const spans=[10,14,18,24,32,42,56,72,92]
function span(need,current) {
  if(need<=current && need>.56*current) return current
  for(const size of spans) if(size>=need*1.04) return size
  return Math.ceil(need+2)
}
const snap=(center,size,n)=>Math.round(center*n/size)*size/n

export function movingShadows(sun,uniforms) {
  const right=new Vector3(sun.position.z,0,-sun.position.x).normalize()
  const up=new Vector3().crossVectors(sun.position,right).normalize()
  const camera=sun.shadow.camera
  let x0,x1,y0,y1,width=0,height=0
  function include(x,y,z,r) {
    const a=x*right.x+z*right.z
    const b=x*up.x+y*up.y+z*up.z
    x0=Math.min(x0,a-r)
    x1=Math.max(x1,a+r)
    y0=Math.min(y0,b-r)
    y1=Math.max(y1,b+r)
  }
  function fit({player,enemies,walls}) {
    x0=y0=Infinity
    x1=y1=-Infinity
    include(player.x,player.y+1.12,player.z,2.5)
    for(const e of enemies) if(e.active) include(e.x,1.1,e.z,e.kind===2?2.65:2.15)
    for(const w of walls) if(w.active) include(w.x,w.height*.5,w.z,2.7)
    width=span(x1-x0,width)
    height=span(y1-y0,height)
    const size=sun.shadow.mapSize.x
    const x=snap((x0+x1)*.5,width,size)
    const y=snap((y0+y1)*.5,height,size)
    const left=x-width*.5, top=y+height*.5
    if(camera.left!==left || camera.top!==top || camera.right!==left+width || camera.bottom!==top-height) {
      camera.left=left
      camera.top=top
      camera.right=left+width
      camera.bottom=top-height
      camera.updateProjectionMatrix()
    }
    // At most 1.25 texels on this tier. Limit world-space footprint when
    // a late wave forces the frustum out to the far corners of the map.
    uniforms.shadowStep.value.set(Math.min(1.25/size,.023/width),Math.min(1.25/size,.023/height))
    sun.shadow.normalBias=Math.min(.054, .011+.48*Math.max(width,height)/size)
  }
  return fit
}
