// Explicit public allowlist shared by the development server and Caddy build.
// No source directories or arbitrary node_modules paths are served.
import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('.', import.meta.url))
const classic = ['index.html', 'card.png', 'bloom.png', 'doom.wasm', 'doom.blood', 'doom1.wad']
const game = [
  'index.html', 'game.css', 'game.js', 'maps.js', 'cards.js', 'navigate.js', 'themes.js', 'menu.js', 'preferences.js', 'input.js', 'shutter.js', 'optics.js', 'daylight.js', 'render.js', 'hud.js', 'fx.js', 'trails.js', 'wear.js',
  'arena.js', 'actors.js', 'crowd.js', 'shadows.js', 'sim/sim.js', 'sim/sim.wasm', 'studio/generate.js',
  'studio/assets.js', 'studio/mount.js', 'studio/motion.js', 'studio/particles.js', 'studio/worker.js', 'studio/studio.wasm', 'studio/BLOODSHOT-LICENSE.txt',
]
// Breakwater: four people add modules and castings to it, so the folders are read.
const shelf = (folder, kind) => existsSync(join(root, 'breakwater', folder)) ? readdirSync(join(root, 'breakwater', folder)).filter(n => kind.test(n)).sort().map(n => `breakwater/${folder}/${n}`.replace('/./', '/')) : []
export const breakwater = new Map([
  ...shelf('.', /^(main|abi)\.js$|^index\.html$|^light\.bin$/), ...['data', 'view', 'place', 'dead', 'arms', 'loop'].flatMap(f => shelf(f, /\.(js|css)$/)), ...shelf('wasm', /^(watch|dead|hands|spray|sea|forge|sound)\.wasm$/), ...shelf('casts', /\.bin$/), ...shelf('stills', /\.(jpg|webp)$/)
].map(path => ['/' + path, path]))
// The Ashen Vigil: its own rules and renderer, so the offline export leaves it
// out, and Breakwater with it.
const pass = name => ['/three/' + name, 'node_modules/three/examples/jsm/' + name]
export const vigil = new Map([
  ...['index.html', 'board.css', 'board.js', 'coast.jpg', 'fronts.jpg'].map(path => ['/design/war/' + path, 'design/war/' + path]),
  ...['rewards.js', 'boon-drop.js', 'victory.js', 'war.js', 'fronts.js', 'expedition.js', 'wilds.js', 'wilderness.js', 'horizon.js', 'groves.js', 'weather.js', 'beacons.js', 'beacon-art.js', 'field-hud.js', 'field.css', 'survey.js', 'survey/survey.wasm'].map(path => ['/design/' + path, 'design/' + path]),
  ...['index.html', 'trials.css', 'trials.js', ...['dash', 'blade', 'gun'].flatMap(id => [id + '.webm', id + '.jpg'])].map(path => ['/design/trials/' + path, 'design/trials/' + path]),
  ...['pilgrimage.js', 'powers.js', 'techniques.js', 'rooms.js', 'vaults.js', 'pilgrim-hud.js', 'seals.js'].map(path => ['/design/' + path, 'design/' + path]),
  ...['game.html', 'game.css', 'hud.css', 'game.js', 'controls.js', 'hud.js', 'sound.js', 'stage.js', 'arsenal.js', 'armfx.js', 'warden.js', 'horde.js', 'relic.js', 'impact.js', 'world.js', 'surface.js', 'lens.js', 'glow.js', 'light.bin', 'vfx.js', 'cinders.js', 'flares.js', 'smoke.js',
    'motion.js', 'flow.js', 'schema.js', 'play.js', 'foes.js', 'run.js', 'campaign.js', 'solids.js', 'story.js', 'squad.js', 'react.js', 'arena.js', 'aim.js', 'lookout.js', 'casting.js', 'library.js', 'clash.js', 'cast.js', 'casts.js', 'pace.js', 'forge.js', 'forge-worker.js', ...['grain', 'world', 'foes', 'suit', 'warden', 'sexton', 'vesper', 'stoker'].map(n => `casts/${n}.bin`), 'forge/forge.wasm', 'vigil.json', ...['warden', 'sexton', 'vesper', 'stoker'].map(n => `posters/${n}.jpg`)].map(path => ['/design/' + path, 'design/' + path]),
  pass('postprocessing/Pass.js'), ...breakwater,
])
export const files = new Map([
  ...classic.map(path => ['/' + path, path]),
  ...game.map(path => ['/afterglow/' + path, 'afterglow/' + path]),
  ['/three/three.module.js', 'node_modules/three/build/three.module.js'],
  ['/three/three.core.js', 'node_modules/three/build/three.core.js'],
  ['/three/math/ConvexHull.js', 'node_modules/three/examples/jsm/math/ConvexHull.js'],
  ['/three/LICENSE', 'node_modules/three/LICENSE'],
  ...vigil,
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
