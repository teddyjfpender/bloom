import { generate, generateEra, eraMeshes, gather, traceProbes, names } from './generate.js'

self.onmessage = async ({data:{code,input}}) => {
  try {
    if (input?.era) {
      const result = await generateEra(code,input.era)
      postMessage(result,[result.grade.buffer,...eraMeshes.flatMap(k => [result[k].vertices.buffer,result[k].indices.buffer])])
    } else if (input) {
      const result=await traceProbes(code,input.triangles,input.part,input.parts)
      const buffers=[result.light.buffer,result.direction.buffer,result.mirror.buffer]
      if(input.weapons) {
        const maps=await gather(code,input.triangles,input.weapons)
        Object.assign(result,maps)
        buffers.push(maps.transfer.buffer,maps.map.buffer,...maps.cards.map(c=>c.buffer))
      }
      postMessage(result,buffers)
    } else {
      const result = await generate(code)
      postMessage(result, [result.weather.buffer, result.grade.buffer, result.sky.buffer, result.tide.buffer,
        ...names.flatMap(k => [result[k].vertices.buffer, result[k].indices.buffer])])
    }
  } catch (error) {
    postMessage({ error: error.message })
  }
}
