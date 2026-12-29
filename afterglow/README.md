# Afterglow engineering notes

## What runs where

[Bloodshot](https://github.com/anomalyco/bloodshot/tree/f48e988d3d264913a81dfffc5658b53668fb81ab) and Blood generate the assets, atmosphere and indirect light in module workers. Blood also runs the deterministic combat simulation. Three.js and WebGL 2 draw the game. The browser does not run Bloodshot's native film host, a hardware path tracer or a motion capture database.

### Sun, sky and surfaces

1. [props.blood](studio/props.blood) authors nine indexed meshes, periodic four-channel terrain and weather noise, and a 32³ AgX color lookup table. The same 102,837-byte Wasm module runs Bloodshot's [physical sky baker](https://github.com/anomalyco/bloodshot/blob/f48e988d3d264913a81dfffc5658b53668fb81ab/src/shading/texture/sky_hdr.blood) and [self-shadowing cloud code](https://github.com/anomalyco/bloodshot/blob/f48e988d3d264913a81dfffc5658b53668fb81ab/src/shading/texture/sky_hdr_clouds.blood). A 768×384 panorama stores the square root of radiance divided by eight in eight bits per channel. The disk is analytic. Surface shaders sample mip levels of the same panorama according to roughness.
2. [light.blood](studio/light.blood) adapts the horizon integration in [Bloodshot's Metal terrain shaders](https://github.com/anomalyco/bloodshot/blob/f48e988d3d264913a81dfffc5658b53668fb81ab/src/sim/terrain_light.blood) to portable Blood. The browser streams transformed static triangles in batches of 6,553. The worker rasterizes the top height and reflector color over 64 metres, samples twelve azimuths at nine radii, then returns one 256² RGBA texture. RGB stores an approximation of local diffuse bounce and alpha stores sky visibility. This approximation misses overhang interiors and changes to player structures. It fades out above three metres. Cutout leaves are omitted from the solid-height chart.
3. [daylight.js](daylight.js) caches a 2048² sun depth map of the station, including alpha-tested foliage. A smaller shadow map tracks the cast and defenses. Station shadows stay fixed as leaves move. A single direction drives the sky, both projections and highlight response. Dusk changes the palette without rotating that direction.
4. [optics.js](optics.js) integrates 14 visibility samples along each quarter-width, quarter-height camera ray. The scene depth terminates the ray. The composite adds local contact shading, highlight scatter and edge smoothing. Wet courtyard tiles get a screen-space reflection with up to nine steps and three refinement steps. Reflections can miss off-screen and thin geometry. The material's sky reflection remains underneath.
5. Fast draws directly to the canvas at 72% scale per axis. It skips the intermediate color and depth buffers, shafts, screen-space reflections and post-process antialiasing. A simpler light model keeps the same sky, ground transfer, muzzle light and dynamic shadows. Auto ranges from 55% to 100% and uses this cheaper path below 74%. The HUD always renders separately.

### Movement, combat and building

- [sim.blood](sim/sim.blood) owns 60 Hz collision, hit volumes, target selection, wave spawning, grid navigation, melee, loot and construction. [sim.js](sim/sim.js) reads the fixed layout with typed views. Consume events before the next step. Catch-up is limited to 100 ms per frame, so prolonged stalls slow the game clock.
- [render.js](render.js) sweeps the camera against the same cover as combat. Blood traces from the camera, then from the firing position to the chosen target. The animated muzzle provides the visible tracer origin. Plasma excludes prior hits and stops at solid cover. The current aim, obstruction, precision chain, placement quotes and repair costs drive [hud.js](hud.js). The simulation checks the placement again on release.
- [actors.js](actors.js) uses joint-local surfaces with material channels for roughness, metalness and emission. Movement, landing, recoil, two-link inverse kinematics and trail motion drive the pose. The distant rig shares the close rig's joints. Each costume also has a shadow skin with the same bone palette. Quickhull receives support vertices in 42 directions per joint. Ember's body uses 27,504 visible triangles and 1,614 shadow triangles. The weapon and backpack have separate geometry.
- [arena.js](arena.js) batches architecture and plants by region and material. The weather fields drive paint wear, cliffs, windborne seeds and ground wetness. [fx.js](fx.js) uses pooled tracers, sparks, impact normals and translucent building previews.

### Art and engineering references

- [Peter Ellis on stylized art direction](https://www.gamedeveloper.com/art/video-developing-the-stylized-art-of-i-fortnite-i-) informed the color separation between the ranger, supplies and infected.
- [Epic's geometry discussion](https://www.unrealengine.com/tech-blog/bringing-nanite-to-fortnite-battle-royale-in-chapter-4?lang=en-US) informed selective detail on silhouettes. Its [lighting study](https://www.unrealengine.com/tech-blog/lumen-brings-real-time-global-illumination-to-fortnite-battle-royale-chapter-4) and [shadow analysis](https://www.unrealengine.com/tech-blog/virtual-shadow-maps-in-fortnite-battle-royale-chapter-4) informed sky occlusion, reflected color and separating static from moving shadow work.
- [Epic's animation sample overview](https://www.unrealengine.com/blog/game-animation-sample) describes motion-conditioned pose selection. The browser synthesizes its own poses from travel, stance, weapon, aim and attack progress. All characters, weapons, animations and scenery were made for this game.

## Rebuilding the Blood modules

Install Blood 0.0.23, a wasm32-capable Clang and wasm-ld. Set `BLOOD_CC` and `BLOOD_WASM_LD` to the absolute executable paths if needed. The classic engine has its own older toolchain.

```sh
npm run build:sim
npm run build:studio
npm test
git diff --stat -- '*.wasm'
```

[build.sh](studio/build.sh) fetches the pinned Bloodshot revision into the ignored toolchain directory, or reads an existing checkout with `BLOODSHOT_ROOT=/path/to/bloodshot`. It selects complete declarations by line ranges at that exact commit. This avoids the native film host's UI, video and platform libraries. The selected code uses a locally supplied scalar clamp in place of the UI helper. The extracted color functions share the generated module's namespace. When updating the pin, review the extraction ranges and [MIT notice](studio/BLOODSHOT-LICENSE.txt) together. Keep the two Wasm modules alongside their sources. Both rebuilt byte-for-byte here using Blood 0.0.23 and LLVM 19.

## Reproducing measurements

```sh
npm run bench
node afterglow/sim/bench.js
```

On Node 24.24.0, AMD EPYC 9V74, the first command ran two warmups followed by ten measured victories using the upgrade, dash and melee inputs. Each victory eliminated 82 enemies, reached 15 simultaneous enemies and scored 12,600. Across 74,210 ticks the 31,115-byte gameplay module and JS bridge took **3.71 µs median, 19.67 µs p95 and 28.21 µs p99**. The timer excludes input creation, effects, animation, rendering and display. The second command disables these three abilities. Its score, event and tick counts remained at 12,450 points, 1,282 events and 7,261 ticks per victory.

### Browser benchmark

Install Playwright separately. Use `CHROMIUM` to select an existing executable or install its matching Chromium. Set `SOFTWARE=1` only for the SwiftShader test.

```sh
npm install --no-save playwright@1.62.1
npx playwright install chromium
WIDTH=640 HEIGHT=360 FRAMES=18 QUALITY=high SOFTWARE=1 npm run test:browser
WIDTH=640 HEIGHT=360 FRAMES=18 QUALITY=fast SOFTWARE=1 npm run test:browser
WIDTH=844 HEIGHT=390 FRAMES=6 QUALITY=fast TOUCH=1 SOFTWARE=1 npm run test:browser
```

[The runner](../tools/browser.cjs) starts a loopback server, advances a fixed 60 Hz clock, warms five frames, holds fire and aims during the middle third. It counts actual WebGL calls, including shadow and post-processing draws. Completion includes a synchronous one-pixel readback and excludes display presentation. The input smoke check exercises previews, cancellation, placement, shoulder and weapon swaps, repair input, dash, axe, pulse, pause and restart.

| Chromium 158, SwiftShader, 640×360 viewport | Earlier High | New High | Earlier Fast | New Fast |
|---|---:|---:|---:|---:|
| Internal render size | 640×360 | 640×360 | 461×259 | 461×259 |
| Median draws | 84 | 56 | 58 | 47 |
| Median submitted triangles | 182,795 | 116,181 | 123,601 | 107,431 |
| Median JS submission | 3.9 ms | 5.1 ms | 5.3 ms | 4.4 ms |
| Median through readback | 520.4 ms | 396.3 ms | 204.1 ms | 210.3 ms |
| Slowest of 18 frames | 1,003.2 ms | 1,869.6 ms | 1,562.1 ms | 1,036.1 ms |

Both earlier presets were rerun from [the previous PR head](https://github.com/teddyjfpender/bloom/tree/1f259ccd736f216a82af2d5337204c4fbb7c2518). The newer measurements use [the shadow hull revision](https://github.com/teddyjfpender/bloom/tree/812ae37b4eca06bcd2acc5a36a8512c74bae03ec). These opening shots have no deployed defenses. The subsequent prop pass changes the sentry, wall and supply meshes. The sentry increased from 1,136 to 3,040 triangles. Those meshes are batched per type, and a fully built arena needs a separate measurement.

These short software-rendered samples have substantial wall-time variation. High reduced draw submissions by 33% and triangles by 36%. Its first firing frame was the slowest. Fast reduced both workload counts but took about 3% longer at the median. Neither preset achieved real-time rendering here. The measurements do not establish hardware performance or a speedup over the classic renderer.

For a hardware-backed Chromium, check the reported driver and run the following at the desired viewport. Live mode measures animation-frame intervals with real browser scheduling. It records the internal sizes, median and tail times, plus the reciprocal of the mean of the slowest one percent of intervals. It skips draw-call instrumentation and synchronous readback. The run ends early if gameplay stops.

```sh
LIVE=1 WIDTH=1920 HEIGHT=1080 QUALITY=high FRAMES=600 npm run test:browser
LIVE=1 WIDTH=1920 HEIGHT=1080 QUALITY=fast FRAMES=600 npm run test:browser
```

A 15-interval live smoke run in Fast at 640×360 using SwiftShader averaged 1.72 FPS during concurrent software capture. This confirmed that the runner works and made the local rendering limitation clear. A hardware GPU remains untested.

### Captures

```sh
FRAME_OUT=art/afterglow.webp npm run test:browser
BUILD_SHOT=1 FRAME_OUT=art/sentry.webp npm run test:browser
SEQUENCE_DIR=/tmp/afterglow-frames SEQUENCE_FRAMES=90 WIDTH=960 HEIGHT=540 QUALITY=high npm run test:browser
ffmpeg -framerate 20 -i /tmp/afterglow-frames/%03d.webp -frames:v 90 -an -c:v libx264 -crf 16 -pix_fmt yuv420p -movflags +faststart afterglow.mp4
```

The 960×540 capture stopped advancing after frame 89. The command above reproduces the first 90 frames. The runner supports up to 112 frames and times out after a minute without a new capture. The sequence uses the regular app, simulation, controls, WebGL canvas and HUD. It steps the game clock at 20 samples per second with scripted keyboard inputs and encodes the frames offline. The clip demonstrates movement and lighting. Its playback rate gives no information about live FPS.
