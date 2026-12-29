# Afterglow engineering notes

## What runs where

[Bloodshot](https://github.com/anomalyco/bloodshot/tree/f48e988d3d264913a81dfffc5658b53668fb81ab) and Blood generate geometry, atmosphere, lighting and UI art in WebAssembly workers. Another Blood module runs the 60 Hz combat simulation. Three.js and WebGL 2 draw the game. Bloom does not run Bloodshot’s native film host, a hardware path tracer, or a motion capture database.

### Sun, sky and surfaces

[props.blood](studio/props.blood) builds nine indexed meshes, periodic four-channel terrain and weather noise and a 32³ AgX color transform. Bloodshot’s [atmosphere](https://github.com/anomalyco/bloodshot/blob/f48e988d3d264913a81dfffc5658b53668fb81ab/src/shading/texture/sky_hdr.blood) and [cloud scattering](https://github.com/anomalyco/bloodshot/blob/f48e988d3d264913a81dfffc5658b53668fb81ab/src/shading/texture/sky_hdr_clouds.blood) generate a 768×384 HDR sky. RGB encodes the square root of radiance divided by eight. A one-line adaptation retains cloud transmittance so the game can store cloud coverage in alpha. The shader uses that value to separate cloud edges from open sky. The solar disk, both shadow projections and the light bake share one direction exported by Blood.

[assets.js](studio/assets.js) collects transformed triangles and linear vertex colors before the moving characters are attached. The second worker uses that geometry three ways.

1. [light.blood](studio/light.blood) adapts the horizon integral in [Bloodshot’s Metal terrain shader](https://github.com/anomalyco/bloodshot/blob/f48e988d3d264913a81dfffc5658b53668fb81ab/src/sim/terrain_light.blood). A 256² height chart supplies short-range occlusion and bounced color at ground level. The same rasterizer produces the overhead map and shaded thumbnails of the twelve playable weapon variants.
2. [probes.blood](studio/probes.blood) builds [Bloodshot’s skip-link bounding volume hierarchy](https://github.com/anomalyco/bloodshot/blob/f48e988d3d264913a81dfffc5658b53668fb81ab/src/sim/contact/bvh.blood) in single precision for this scene. It intersects two-sided triangles with 32 directions per probe on a 40×40×8 grid. Each first hit facing the sun gets a secondary visibility query. The output stores colored bounce, sky coverage and directional moments in two trilinearly filtered RGBA8 volumes. They occupy 100 KiB total. This catches overhangs and side walls that the ground chart misses.
3. The same tree traces fifteen 128×64 panoramic reflection probes, another 122,880 primary rays. Each hit stores shaded radiance and coverage. Sky rays are transparent. A mipmapped texture array supplies changing reflections as the player moves between probes. The base level costs 480 KiB. High blends four neighboring captures, varies sharpness with roughness, and fills misses from the live sky. The probes can show off-screen scenery.

The 532,480 primary rays plus sun queries run **once during loading**. The worker accepts up to 131,072 triangles. Only solid static shadow casters participate. The ground is a diffuse plane, fine cutout leaves are excluded, and the dynamic actors and player structures only enter real-time shadows and screen-space reflections. There is one diffuse bounce. Sparse probes can leak light through thin objects, and the panorama blend lacks precise close-range parallax. Weather modulates the baked daylight without retracing it.

### Live rendering

- [daylight.js](daylight.js) caches a 2048² sun map, including alpha-tested foliage in its resting pose. A smaller map tracks rigs and defenses. The surface shader uses the irradiance field, a GGX highlight with normal variance filtering, thin leaf transmission and a softer edge light for the cast. The optional Squall setting cools the sky, wets the pavement and adds rain, local lab lights and a moving pool of light. The accent lights have no individual shadow maps.
- [optics.js](optics.js) integrates fourteen visibility samples per quarter-width, quarter-height air ray. Scene depth terminates the ray. Wet tiles get up to nine reflection steps and three refinements. Depth and frame-edge checks suppress false hits on the back of the ranger. Screen-space traces can still miss thin objects.
- High alternates two subpixel offsets and reprojects the previous **raw** color and depth. Samples outside the image, at incompatible depths or outside the current neighborhood are rejected or clipped. The extra full-size color and depth pair costs about 15.8 MiB at 1080p. Moving objects have no motion vectors. One previous frame bounds history trails. Projection jitter never enters the HUD, shoulder obstruction or aim queries.
- Fast uses 72% scale per axis, a smaller hero mesh, a cheaper specular model and a five-tap edge filter. It skips volume direction, glossy panoramas, history, shafts, screen-space contact and reflections. Both paths use an sRGB scene target so a preset change can reuse compiled scene materials. Auto varies scale between 55% and 100% and switches paths at 73%. The HUD is separate.
- [arena.js](arena.js) sorts non-shadowing scenery into 32 sectors by bearing, duplicates the index sequence and skips the largest invisible arc with one draw range. Expanded sector bounds account for wind. Flowering trees, eroded cliffs, grasses, glasshouse interiors and relay supports use original geometry and painted materials. The laboratory glass combines a painted interior with view-dependent reflections.

### Movement, combat and construction

- [sim.blood](sim/sim.blood) owns collision, head and limb hit volumes, navigation, attacks, loot, placement and repair. [sim.js](sim/sim.js) exposes typed views with stable objects. Consume events before the next step. Catch-up is limited to 100 ms per frame, so prolonged stalls slow the game clock.
- [render.js](render.js) sweeps the shoulder against the same boxes as combat and eases the pivot on landing. Blood traces from the camera and verifies line of fire from the weapon position. The animated muzzle supplies the tracer origin. Plasma stops at cover and excludes prior hits.
- Hold forward and jump to catch a tall ledge. Press H near the lip to climb a flat stack or clear a narrow barricade. A climb samples the path to the grip and checks the exit. Destroying a supporting wall interrupts the pull. The 5.5 m roofs remain inaccessible. Infected can launch ballistic spores at a perched player. The simulation sweeps each step against cover and the player.
- [actors.js](actors.js) uses one bone transform per vertex, two-link inverse kinematics, hand targets at the actual world-space ledge, scarf motion, attack poses and separate near and distant meshes. The ranger body uses 20,256 triangles on High, 9,580 on Fast and 1,170 for shadows. Gun and pack geometry are separate. The three infected use 3,552–3,820 body triangles up close and 1,144–1,244 at distance.
- [fx.js](fx.js) uses bounded pools for tracers, spores, sparks and item batches. Subsequent updates stream only the active matrix and color ranges. [hud.js](hud.js) combines the baked station plan with live enemies, defenses, loot and airborne spores. A bearing marker warns of the nearest off-screen lob. The placement quote and reticle come directly from Blood.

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

On Node 24.24.0 with an AMD EPYC 9V74, the first command ran two warmups followed by ten measured victories with the upgrade, dash and melee inputs. Each run eliminated 82 enemies, reached 15 simultaneous enemies and scored 12,600. The 41,917-byte gameplay module and JS bridge took **4.31 µs median, 20.96 µs p95 and 29.47 µs p99** across 74,450 ticks. This excludes input generation, animation, effects, rendering and presentation. The second command disables those abilities. Its 7,261 ticks produced 1,406 events, 82 eliminations and 12,450 points, including the new jump and landing events.

### Browser benchmark

Install Playwright separately and either set `CHROMIUM` to your executable or install its matching Chromium. Use `SOFTWARE=1` only for a software test.

```sh
npm install --no-save playwright@1.62.1
npx playwright install chromium
WIDTH=640 HEIGHT=360 FRAMES=30 QUALITY=high SOFTWARE=1 npm run test:browser
WIDTH=640 HEIGHT=360 FRAMES=30 QUALITY=fast SOFTWARE=1 npm run test:browser
WIDTH=844 HEIGHT=390 FRAMES=6 QUALITY=fast TOUCH=1 SOFTWARE=1 npm run test:browser
```

[The runner](../tools/browser.cjs) starts a loopback server, warms five fixed-clock frames, holds fire and aims during the middle third. It counts WebGL draws including shadow and post-processing passes. The in-page timer includes a synchronous one-pixel readback. It excludes display presentation, gaps between scripted steps and browser automation overhead. Camera motion, enemy animation and effects are live. The separate smoke check covers building previews, cancellation, placement, shoulder and weapon swaps, repair, dash, melee, pulse, pause, a round trip across both graphics presets, a weather change and restart.

| Chromium 158, SwiftShader | Earlier High | Updated High | Earlier Fast | Updated Fast |
|---|---:|---:|---:|---:|
| Internal resolution | 640×360 | 640×360 | 461×259 | 461×259 |
| Median WebGL draws | 56 | 45 | 47 | 37 |
| Median submitted triangles | 116,239 | 85,150 | 107,539 | 67,811 |
| Median JS submission | 8.6 ms | 5.2 ms | 5.7 ms | 8.5 ms |
| Median through readback | 635.0 ms | 315.5 ms | 297.7 ms | 247.5 ms |
| p95 through readback | 1,164.1 ms | 574.0 ms | 1,393.8 ms | 513.3 ms |
| Slowest of 30 | 1,223.0 ms | 663.3 ms | 1,700.7 ms | 589.1 ms |

The earlier measurements reran [the previous PR head](https://github.com/teddyjfpender/bloom/tree/1b68615f450c9942f9ba31d2f492ea20a4d95505). The new samples use [the updated renderer](https://github.com/teddyjfpender/bloom/tree/aa6d0704857cfea50989bc0d1af5c13fa2914f94) in Clear weather. These opening views contain no player-built structures. Draw and geometry counts are the most portable evidence. High submitted 27% fewer triangles and Fast 37% fewer.

An earlier run of [the High reflection pass](https://github.com/teddyjfpender/bloom/tree/9ebdc3bc31c50661929c9e0344e16c11b8db37c8) had a 395.6 ms median and a 1,339.4 ms worst frame, slower at the tail than the baseline. An earlier Fast run in Clear had a 177.0 ms median and a 736.5 ms worst frame. Fast’s median CPU submission rose from 5.7 ms in the baseline to 8.5 ms in the final run.

The samples are short and host load varied. Several development runs stalled or timed out under concurrent software rendering. A cold Fast test took about 11 seconds through the first readback, outside the warmed sample. Neither quality setting was real time on this machine. These numbers do not establish hardware FPS, a general speedup, sustained frame pacing or late-wave performance.

For a hardware-backed Chromium, verify the reported driver before running these commands.

```sh
LIVE=1 WIDTH=1920 HEIGHT=1080 QUALITY=high FRAMES=600 npm run test:browser
LIVE=1 WIDTH=1920 HEIGHT=1080 QUALITY=fast FRAMES=600 npm run test:browser
```

Live mode records real animation-frame intervals and internal sizes without draw instrumentation or readback. It reports the reciprocal of the mean of the slowest one percent of intervals and ends early if gameplay stops.

### Captures

```sh
FRAME_OUT=art/afterglow.webp npm run test:browser
WEATHER=squall BUILD_SHOT=1 FRAME_OUT=art/sentry.webp npm run test:browser
VAULT=1 SEQUENCE_DIR=/tmp/afterglow-frames SEQUENCE_FRAMES=100 WIDTH=960 HEIGHT=540 QUALITY=high npm run test:browser
ffmpeg -framerate 20 -i /tmp/afterglow-frames/%03d.webp -frames:v 100 -an -c:v libx264 -crf 16 -pix_fmt yuv420p -movflags +faststart afterglow.mp4
```

Capture mode sends scripted keyboard events to the regular game with audio off. It samples the WebGL canvas and HUD at 20 game-clock samples per second. The resulting playback speed says nothing about live FPS. Omit `VAULT=1` to run the sentry sequence.
