// Writing: the tide board, chalked fresh when the tide turns, and small enamel
// plates over the doors and by what can be used. Drawn on one canvas.
import * as T from 'three'
import { notices } from './notices.js'
import { layout } from './kit.js'
const tides = ['Ebb', 'Half', 'Flood', 'Surge']
export function createSigns(ctx) {
  const signs = notices(ctx)
  const root = new T.Group(), card = document.createElement('canvas'); card.width = 512; card.height = 1024; const c = card.getContext('2d'), map = new T.CanvasTexture(card); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4
  const face = new T.MeshStandardMaterial({ map, transparent: true, roughness: .8, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }); face.userData.lift = 1.4
  root.add(signs.root)
  // Enamel room labels and chalk share one draw and one texture.
  const vertices = [], texels = [], triangles = []
  function plate(x, y, z, yaw, w, h, u0, v0, u1, v1) {
    const m = vertices.length / 3
    for (const [a, b] of [[0, 0], [0, 1], [1, 1], [1, 0]]) {
      vertices.push(x + (a - .5) * w * Math.cos(yaw), y + (.5 - b) * h, z - (a - .5) * w * Math.sin(yaw))
      texels.push(a ? u1 : u0, 1 - (b ? v1 : v0))
    }
    triangles.push(m, m + 1, m + 2, m, m + 2, m + 3)
  }
  const board = layout.find(o => o.name === 'tideboard'); if (board) plate(board.at[0] + .034 * Math.sin(board.turn[1]), board.at[1] + 1.5, board.at[2] + .034 * Math.cos(board.turn[1]), board.turn[1], 1.16, 1.24, 0, 0, 1, .535)
  const plates = [['MESS', -22.3, 2.62, -7.94, 0], ['NO LIGHT TO BE SHOWN', 22.62, 2.95, 3, -Math.PI / 2], ['WIRELESS', 20.75, 5.62, -13.30, 0], ['BOATS', -9.94, 2.7, 9.6, Math.PI / 2], ['ICE', 9.94, 2.7, 12.95, -Math.PI / 2], ['ENGINES', 0, 3.25, .06, 0], ['MOLE', 0, 3.25, 16.94, Math.PI]]
  plates.forEach(([, x, y, z, yaw], i) => plate(x, y, z, yaw, 1.05, .20, 0, .56 + i * .0625, .65, .56 + (i + 1) * .0625 - .006))
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(texels, 2))
  geometry.setIndex(triangles)
  geometry.computeVertexNormals()
  const labels = new T.Mesh(geometry, face)
  labels.receiveShadow = true
  root.add(labels)
  function chalk(w) {
    c.clearRect(0, 0, 512, 1024); c.textBaseline = 'middle'; const hand = 'Chalkboard, "Bradley Hand", "Segoe Print", cursive'; c.fillStyle = '#dcd8c8'; c.globalAlpha = .86; c.font = `44px ${hand}`; c.fillText('Tide', 30, 46); c.fillRect(28, 78, 300, 2)
    c.font = `66px ${hand}`; c.fillText('Now', 30, 138); c.fillText(tides[w.tide], 220, 138); c.globalAlpha = .7; c.font = `50px ${hand}`; [0, 1, 2].forEach(i => { c.fillText(['Next', 'Then', 'After'][i], 34, 236 + i * 76); c.fillText(tides[w.next[i]] ?? '', 222, 236 + i * 76) })
    c.globalAlpha = .55; c.font = `38px ${hand}`; c.fillText('Lamp stays OUT.  E.V.', 34, 486)
    // A rubbed-out line under it, never quite gone.
    c.globalAlpha = .13; c.fillText('Merrow due 04:10', 150, 446); c.globalAlpha = .06; c.fillRect(0, 100, 512, 330)
    plates.forEach(([word], i) => { const y = 574 + i * 64; c.globalAlpha = 1; c.fillStyle = '#c9c3ad'; c.fillRect(2, y, 328, 56); c.strokeStyle = '#23302f'; c.lineWidth = 4; c.strokeRect(8, y + 6, 316, 44); c.fillStyle = '#1d2827'; let size = 32; do c.font = `600 ${size}px "Avenir Next Condensed", "Arial Narrow", sans-serif`; while (c.measureText(word).width > 292 && --size > 12); c.textAlign = 'center'; c.fillText(word, 166, y + 29); c.textAlign = 'left'; c.globalAlpha = .55; c.fillStyle = '#5a2f18'; for (let k = 0; k < 9; k++) { const a = Math.sin(k * 91.7 + i * 7) * .5 + .5, b = Math.sin(k * 37.1 + i * 3) * .5 + .5; c.beginPath(); c.arc(4 + a * 324, y + (k % 2 ? 2 : 54) + b * 3, 2 + b * 7, 0, 7); c.fill() } }); map.needsUpdate = true
  }
  let was = ''; return { root, boards: signs.boards, racks: signs.racks, load: signs.load, step(frame) { signs.step(frame); const s = frame.state; const now = [s.world.tide, ...s.world.next].join(); if (now !== was) { was = now; chalk(s.world) } } }
}
