// Reach the late rounds quickly with zero bodies on each fifth wave.
// Leave all offers, term expiry, menu handling and choices to the game.
const assert=require('node:assert/strict')
module.exports=async function oaths({page,tap,shot}) {
  await tap(0)
  await page.evaluate(async()=>{
    await Promise.all([bw.parts.hands.rest,bw.parts.world.rest])
    for (const row of [14,19]) Object.assign(bw.deck.tally[row],{
      count:0,slip:0,crier:0,plater:0,netter:0,buoy:0,lantern:0,special:0
    })
    bw.state.u.fill(0)
    bw.watch.boot(bw.state.ptr,bw.deck.ptr)
  })
  const queue=[]
  for(let i=0;i<7;i++){
    await page.evaluate(round=>bw.ask(3,round),20+i*5)
    await page.waitForFunction(()=>document.body.dataset.view==='oath')
    const {cards,values}=await page.evaluate(()=>({
      cards:[...document.querySelectorAll('button.card')].map(b=>b.textContent),
      values:[0,1,2].map(k=>bw.state.world.spare[2]>>>(8*k)&255)
    }))
    assert.equal(cards.length,3)
    const last=queue.length===4 ? queue.shift() : -1
    const keep=values.indexOf(last)
    assert.equal(cards.findIndex(s=>s.startsWith('Renew')),keep)
    if(i===4) await shot('renew')
    const pick=i===4 ? keep : values.findIndex(n=>n!==last)
    for(let j=0;j<pick;j++) await tap(15)
    assert.equal(await page.evaluate(()=>document.activeElement.id),'pick'+pick)
    if(i%2) await page.keyboard.press('Enter')
    else await tap(0)
    await page.waitForFunction(()=>document.body.dataset.view==='play')
    queue.push(values[pick])
    assert.equal(await page.evaluate(()=>bw.state.world.spare[3]),queue.reduce((s,n)=>s|1<<n,0))
  }
  console.log('Oaths through round 50, renew and replace by pad and keyboard passed')
}
