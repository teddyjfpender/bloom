import { openForge } from './cast.js'
let cast
self.onmessage = async ({ data }) => {
  if (data.code) { cast = await openForge(data.code); return postMessage({ ready: true }) }
  try { const mesh = cast(data.request); postMessage({ id: data.id, mesh }, mesh ? Object.values(mesh).map(x => x.buffer) : []) } catch (error) { postMessage({ id: data.id, error: error.message }) }
}
