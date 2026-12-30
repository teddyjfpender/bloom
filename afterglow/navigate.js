// Move between menu buttons by where they are on screen. Left and right stay in
// the row. Up and down go to the next row and keep to the same column, even
// after passing through a wide button. At an edge nothing moves.
let column, last
export const directions={12:[0,-1],13:[0,1],14:[-1,0],15:[1,0]}
export function neighbour(items,active,[dx,dy]) {
  const from=active.getBoundingClientRect(), middle=r=>(r.left+r.right)/2
  if(dx || last!==active) column=undefined
  const boxes=items.filter(o=>o!==active).map(node=>({node,box:node.getBoundingClientRect()}))
  const shared=(a,b)=>Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>.4*Math.min(a.bottom-a.top,b.bottom-b.top)
  let best
  if(dx) {
    best=boxes.filter(o=>shared(o.box,from) && (middle(o.box)-middle(from))*dx>1)
      .sort((a,b)=>Math.abs(middle(a.box)-middle(from))-Math.abs(middle(b.box)-middle(from)))[0]
  } else {
    column??=middle(from)
    const gap=r=>dy>0?r.top-from.bottom:from.top-r.bottom
    const beyond=boxes.filter(o=>!shared(o.box,from) && (o.box.top+o.box.bottom-from.top-from.bottom)*dy>0)
      .sort((a,b)=>gap(a.box)-gap(b.box))
    const off=r=>Math.max(0,r.left-column,column-r.right)
    best=beyond.filter(o=>shared(o.box,beyond[0].box))
      .sort((a,b)=>off(a.box)-off(b.box) || Math.abs(middle(a.box)-column)-Math.abs(middle(b.box)-column))[0]
  }
  last=best?.node ?? active
  return last
}
// The arrow keys do the same in a menu.
export function arrowKeys(items) {
  addEventListener('keydown',e=>{
    const way={ArrowUp:12,ArrowDown:13,ArrowLeft:14,ArrowRight:15}[e.code], list=way && items()
    if(!list?.length || e.metaKey || e.ctrlKey || e.altKey) return
    e.preventDefault()
    const active=document.activeElement
    ;(list.includes(active)?neighbour(list,active,directions[way]):list.find(o=>o.id==='start')??list[0]).focus({preventScroll:true})
  })
}
