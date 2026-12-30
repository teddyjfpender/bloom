// Each entrance has one destination, on its own overhead rail in notices.js.
// Only the little slate changes its writing when the tide turns.
import * as T from 'three'
import { notices } from './notices.js'
import { layout } from './kit.js'
const tides = ['Ebb', 'Half', 'Flood', 'Surge']
export function createSigns(ctx) {
  const signs = notices(ctx), board = layout.find(o => o.name === 'tideboard')
  if (!board) return signs
  const card = document.createElement('canvas')
  card.width = card.height = 512
  const c = card.getContext('2d'), map = new T.CanvasTexture(card)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const face = new T.MeshStandardMaterial({ map, transparent: true, roughness: .86, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
  face.userData.lift = 1.4
  const slate = new T.Mesh(new T.PlaneGeometry(1.16, 1.24), face)
  slate.receiveShadow = true
  slate.rotation.y = board.turn[1]
  slate.position.set(...board.at)
  slate.translateZ(.034)
  slate.position.y += 1.5
  signs.root.add(slate)

  function chalk(w) {
    c.clearRect(0, 0, 512, 512)
    const font = '"Avenir Next Condensed", "Arial Narrow", sans-serif'
    c.textBaseline = 'middle'
    c.fillStyle = c.strokeStyle = '#eee9ce'
    c.font = '700 50px ' + font
    c.fillText('TIDE TABLE', 34, 60)
    c.lineWidth = 6
    c.lineCap = 'round'
    for (let i = 0; i < 3; i++) {
      const y = 45 + 14 * i
      c.stroke(new Path2D(`M356 ${y} q14 -11 30 0 t30 0 t30 0 t30 0`))
    }
    c.fillRect(34, 100, 444, 4)
    const rows = [w.tide, ...w.next]
    for (let i = 0; i < rows.length; i++) {
      const n = rows[i], y = 157 + 91 * i
      if (!tides[n]) continue
      c.fillStyle = i ? '#d4dfd4' : '#ffe2a1'
      c.font = '600 35px ' + font
      c.fillText(['NOW', 'NEXT', '+ 2', '+ 3'][i], 35, y)
      c.font = '700 58px ' + font
      c.fillText(tides[n].toUpperCase(), 152, y)
      for (let j = 0; j < 4; j++) {
        c.globalAlpha = j <= n ? .9 : .25
        c.fillRect(382 + 25 * j, y + 7 - j * 11, 17, 14 + j * 11)
      }
      c.globalAlpha = .28
      c.fillRect(34, y + 43, 444, 2)
      c.globalAlpha = 1
    }
    map.needsUpdate = true
  }
  let was = -1
  return { ...signs, step(frame) {
    signs.step(frame)
    const { world: w } = frame.state
    const now = w.tide + 4 * w.next[0] + 16 * w.next[1] + 64 * w.next[2]
    if (now !== was) { was = now; chalk(w) }
  } }
}
