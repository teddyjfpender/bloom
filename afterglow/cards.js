// The world picker's buttons. Every world's front screen shows the same row.
export function worldCard(t,choose) {
  const card=document.createElement('button')
  card.type='button'
  card.dataset.theme=t.id
  card.title=t.name+' · '+t.label
  card.setAttribute('aria-label',t.label+' · '+t.name)
  card.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="'+(t.id==='vigil'?'evenodd':'nonzero')+'" d="'+t.emblem+'"/></svg>'+t.label
  card.onclick=choose
  return card
}
