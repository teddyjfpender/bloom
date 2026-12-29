import { generate, names } from './generate.js'

try {
  const response = await fetch(new URL('./studio.wasm', import.meta.url))
  if (!response.ok) throw Error('Could not load studio.wasm')
  const result = await generate(await response.arrayBuffer())
  postMessage(result, [result.weather.buffer, result.grade.buffer, ...names.flatMap(k =>
    [result[k].vertices.buffer, result[k].indices.buffer])])
} catch (error) {
  postMessage({ error: error.message })
}
