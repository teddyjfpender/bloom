import { generate, gather, traceProbes, names } from './generate.js'

const source = fetch(new URL('./studio.wasm', import.meta.url))
self.onmessage = async ({data}) => {
  try {
    const response = await source
    if (!response.ok) throw Error('Could not load studio.wasm')
    const bytes = await response.arrayBuffer()
    if (data) {
      const {transfer,map,cards} = await gather(bytes,data.triangles,data.weapons)
      const {light,direction,mirror} = await traceProbes(bytes,data.triangles)
      postMessage({transfer,map,cards,light,direction,mirror},
        [transfer.buffer,map.buffer,light.buffer,direction.buffer,mirror.buffer,...cards.map(c=>c.buffer)])
    } else {
      const result = await generate(bytes)
      postMessage(result, [result.weather.buffer, result.grade.buffer, result.sky.buffer,
        ...names.flatMap(k => [result[k].vertices.buffer, result[k].indices.buffer])])
    }
  } catch (error) {
    postMessage({ error: error.message })
  }
}
