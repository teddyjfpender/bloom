// Writes the memory layout from abi.js into Blood and into DESIGN.md.
//   node breakwater/tools/abi.mjs          writes both
//   node breakwater/tools/abi.mjs --probe  also prints a module that writes every last field, for abi.test.js
import { readFileSync, writeFileSync } from 'node:fs'
import { packs, sizeOf, structs, wide } from '../abi.js'
const kind = t => ({ u: 'u32', f: 'f32' })[t] ?? t, type = (t, n) => n > 1 ? `[${kind(t)}; ${n}]` : kind(t)
export function blood() {
  let b = '/// The memory the rules share with the page. Written by tools/abi.mjs from\n/// abi.js: change it there.\nnamespace breakwater\n'
  for (const [n, list] of Object.entries(structs)) b += `\n@repr(C)\n@derive(Copy)\npub struct ${n} {\n${list.map(([a, t, c]) => `    ${a}: ${type(t, c)}`).join('\n')}\n}\n`
  for (const [n, list] of Object.entries(packs)) b += `\n@repr(C)\npub struct ${n} {\n${list.map(([a, t, c]) => `    ${a}: ${type(t, c)}`).join('\n')}\n}\n`
  return b
}
export function words() {
  const rows = Object.entries(structs).map(([n, l]) => { let o = 0; const parts = l.map(([a, t, c]) => { const w = `${a}:${t}${c > 1 ? c : ''}@${o}`; o += c; return w }), lines = []; let line = '  '
    for (const p of parts) { if ((line + p).length > 130) { lines.push(line); line = '  ' } line += p + ' ' } lines.push(line); return `${n} (${o} words)\n${lines.map(x => x.trimEnd()).join('\n')}` }).join('\n')
  const all = Object.entries(packs).map(([n, l]) => { let o = 0; return `${n} (${sizeOf(n)} words)\n` + l.map(([a, t, c]) => { const w = `  @${o} ${a}: ${type(t, c)}`; o += wide(t) * c; return w }).join('\n') }).join('\n')
  return [rows, all]
}
const root = new URL('../', import.meta.url)
if (process.argv[1]?.endsWith('abi.mjs')) {
  writeFileSync(new URL('blood/abi.blood', root), blood())
  let doc = readFileSync(new URL('DESIGN.md', root), 'utf8'), i = 0; const both = words()
  doc = doc.replace(/```text\n[^]*?```/g, () => '```text\n' + both[i++] + '\n```'); if (i !== 2) throw Error('DESIGN.md should hold two memory blocks, found ' + i)
  writeFileSync(new URL('DESIGN.md', root), doc); console.log('State', sizeOf('State'), 'Deck', sizeOf('Deck'), 'words')
}
