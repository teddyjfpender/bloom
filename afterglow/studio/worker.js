import { generate, gather, names } from './generate.js'

const source = fetch(new URL('./studio.wasm', import.meta.url))
self.onmessage = async ({data}) => {
  try {
    const response = await source
    if (!response.ok) throw Error('Could not load studio.wasm')
    const bytes = await response.arrayBuffer()
    if (data) {
      const transfer = await gather(bytes, data)
      postMessage(transfer, [transfer.buffer])
    } else {
      const result = await generate(bytes)
      postMessage(result, [result.weather.buffer, result.grade.buffer, result.sky.buffer,
        ...names.flatMap(k => [result[k].vertices.buffer, result[k].indices.buffer])])
    }
  } catch (error) {
    postMessage({ error: error.message })
  }
}
