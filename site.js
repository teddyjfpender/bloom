// Explicit public allowlist shared by the development server and Caddy build.
// No source directories or arbitrary node_modules paths are served.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('.', import.meta.url))
const classic = ['index.html', 'card.png', 'bloom.png', 'doom.wasm', 'doom.blood', 'doom1.wad']
const game = [
  'index.html', 'game.css', 'game.js', 'themes.js', 'menu.js', 'preferences.js', 'input.js', 'shutter.js', 'optics.js', 'daylight.js', 'render.js', 'hud.js', 'fx.js', 'trails.js', 'wear.js',
  'arena.js', 'actors.js', 'crowd.js', 'shadows.js', 'sim/sim.js', 'sim/sim.wasm', 'studio/generate.js',
  'studio/assets.js', 'studio/mount.js', 'studio/motion.js', 'studio/particles.js', 'studio/worker.js', 'studio/studio.wasm', 'studio/BLOODSHOT-LICENSE.txt',
]
export const files = new Map([
  ...classic.map(path => ['/' + path, path]),
  ...game.map(path => ['/afterglow/' + path, 'afterglow/' + path]),
  ['/three/three.module.js', 'node_modules/three/build/three.module.js'],
  ['/three/three.core.js', 'node_modules/three/build/three.core.js'],
  ['/three/math/ConvexHull.js', 'node_modules/three/examples/jsm/math/ConvexHull.js'],
  ['/three/LICENSE', 'node_modules/three/LICENSE'],
])
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [url, source] of files) {
    // Keep the classic source dev-only. A second copy in dist/site would
    // also be picked up by the root Blood package.
    if (source === 'doom.blood') continue
    if (source === 'doom1.wad' && !existsSync(join(root, source))) continue
    const dest = join(root, 'dist/site', url)
    mkdirSync(dirname(dest), { recursive: true })
    copyFileSync(join(root, source), dest)
  }
}
