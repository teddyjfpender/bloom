import { generate, gather, traceProbes, names } from './generate.js'

self.onmessage = async ({data:{code,input}}) => {
  try {
    if (input) {
      const {transfer,map,cards} = await gather(code,input.triangles,input.weapons)
      const {light,direction,mirror} = await traceProbes(code,input.triangles)
      postMessage({transfer,map,cards,light,direction,mirror},
        [transfer.buffer,map.buffer,light.buffer,direction.buffer,mirror.buffer,...cards.map(c=>c.buffer)])
    } else {
      const result = await generate(code)
      postMessage(result, [result.weather.buffer, result.grade.buffer, result.sky.buffer, result.tide.buffer,
        ...names.flatMap(k => [result[k].vertices.buffer, result[k].indices.buffer])])
    }
  } catch (error) {
    postMessage({ error: error.message })
  }
}
