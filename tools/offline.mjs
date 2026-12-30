// Produce a single local, offline copy from the exact public allowlist.
// The two Wasm binaries and worker source travel with the page. No classic
// files, credentials, save data or remotely served scripts are included.
import { readFileSync,writeFileSync,mkdirSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { posix } from 'node:path'
import { fileURLToPath } from 'node:url'
import { files as all, vigil, breakwater } from '../site.js'

const files=new Map([...all].filter(([path])=>!vigil.has(path) && !breakwater.has(path)))
const root=new URL('../',import.meta.url)
const source=key=>readFileSync(new URL(files.get(key),root),'utf8')
const modules={}
for(const path of files.keys()){
  if(!path.endsWith('.js')) continue
  // Give relative ESM imports stable keys. The browser maps those keys
  // to its own local Blob URLs after inflating the source archive.
  let script=source(path)
    .replace(/\bfrom\s*(['"])(\.\.?\/[^'"]+\.js)\1/g,(_,q,request)=>{
      const target=posix.join(posix.dirname(path),request)
      if(!files.has(target)) throw Error('Unlisted module '+target)
      return 'from '+JSON.stringify('bloom'+target)
    })
    .replace(/new URL\('(.+?\.wasm)',\s*import\.meta\.url\)/g,(_,request)=>{
      const key=posix.join(posix.dirname(path),request)
      const data=readFileSync(new URL(files.get(key),root)).toString('base64')
      return JSON.stringify('data:application/wasm;base64,'+data)
    })
  if(path==='/afterglow/studio/assets.js'){
    script=script.replace("new URL('./worker.js', import.meta.url), { type: 'module' }",'__BLOOM_WORKER__')
  }
  modules['bloom'+path]=script
}
const packed=gzipSync(JSON.stringify(modules),{level:9}).toString('base64')

// This function is included verbatim. A file URL can have an opaque
// origin. Give the worker its generator in the same script to avoid a
// cross-origin import from a second opaque URL.
async function launch(payload) {
  const raw=Uint8Array.from(atob(payload),c=>c.charCodeAt(0))
  const input=new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))
  const code=await new Response(input).json()
  const make=text=>URL.createObjectURL(new Blob([text],{type:'text/javascript'}))
  const worker='bloom/afterglow/studio/worker.js'
  const assets='bloom/afterglow/studio/assets.js'
  const generator='bloom/afterglow/studio/generate.js'
  const imports={}
  for(const [path,text] of Object.entries(code)){
    if(path!==worker && path!==assets) imports[path]=make(text)
  }
  const job=code[worker].replace(/^import .*$/m,'')
  imports[worker]=make(code[generator].replace(/^export /gm,'')+'\n'+job)
  imports[assets]=make(code[assets].replace('__BLOOM_WORKER__',JSON.stringify(imports[worker])))
  imports.three=imports['bloom/three/three.module.js']
  imports['three/addons/math/ConvexHull.js']=imports['bloom/three/math/ConvexHull.js']
  const map=document.createElement('script')
  map.type='importmap'
  map.textContent=JSON.stringify({imports})
  document.head.appendChild(map)
  await import(imports['bloom/afterglow/game.js'])
}

const licenses=[
  'Bloom • Afterglow\nSource https://github.com/teddyjfpender/bloom/pull/1',
  readFileSync(new URL('LICENSE',root),'utf8'),
  source('/three/LICENSE'),
  source('/afterglow/studio/BLOODSHOT-LICENSE.txt')
].join('\n\n').replaceAll('&','&amp;').replaceAll('<','&lt;')
export const html=source('/afterglow/index.html')
  .replace(/<script type="importmap">.*?<\/script>/,'')
  .replace('<link rel="stylesheet" href="/afterglow/game.css">',()=>'<style>'+source('/afterglow/game.css')+'</style>')
  .replace('<a href="/classic">Classic Bloom</a>','<button id="licenses">Licenses</button>')
  .replace('<script type="module" src="/afterglow/game.js"></script>',()=>`
<dialog id="credits"><form method="dialog"><button>Close</button></form>
<pre style="font-size:12px;white-space:pre-wrap;overflow-wrap:anywhere">${licenses}</pre></dialog>
<script>
document.getElementById('licenses').onclick=()=>document.getElementById('credits').showModal()
;(${launch.toString()})('${packed}').catch(error=>{
  document.getElementById('description').textContent='Could not load the offline game. '+error.message
  console.error(error)
})
</script>`)
if(process.argv[1]===fileURLToPath(import.meta.url)){
  mkdirSync(new URL('dist/',root),{recursive:true})
  writeFileSync(new URL('dist/Bloom-Momentum.html',root),html)
}
