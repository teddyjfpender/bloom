# Afterglow engineering notes

## What runs where

[Bloodshot](https://github.com/anomalyco/bloodshot/tree/c5612c0df46951f28f5bdbe543177db1345400e1) and Blood generate geometry, atmosphere, lighting and UI art in WebAssembly workers. The page compiles the studio module once, then shares the compiled code with the workers. Separate runtime instances keep actor, camera, spark and vegetation state in isolated memories. Another Blood module runs the 60 Hz combat simulation. Three.js and WebGL 2 draw the game. Bloom does not run Bloodshot’s native film host, a hardware path tracer, or a motion capture database.

### Four settings, one combat layout

[themes.js](themes.js) maps the stable IDs `afterglow`, `medieval`, `wwii` and `future` to world art, equipment, enemies and UI colors. [eras.blood](studio/eras.blood) uses Bloodshot’s mesh lathes, profiles, swept forms and transforms to build nine indexed models per additional world. The animated mechanisms have their own transforms. A windmill turns on its axle in Crownfall, a patrol plane banks around Breakwater and an armillary turns above the star forge in Vesper.

The lobby and pause menu serialize swaps. [game.js](game.js) keeps the simulation alive while a worker generates the next kit. The arena scales the cover to the existing collision boxes. Actor meshes and accessories change on the existing rigs, preserving pose, gear tier and current wave. Once the light bake finishes, the HUD takes its overhead map and weapon cards from that world. Each subsequent visit reuses the geometry and lighting data, redraws the shared static shadow target and uploads the selected floor. Previous floor mipmaps are released on a swap. If a new world fails to load, the menu restores the previous world.

### Sun, sky and surfaces

[props.blood](studio/props.blood) and [environment.blood](studio/environment.blood) build ten indexed meshes, periodic four-channel terrain and weather noise and a 32³ AgX color transform. Bloodshot’s [atmosphere](https://github.com/anomalyco/bloodshot/blob/c5612c0df46951f28f5bdbe543177db1345400e1/src/shading/texture/sky_hdr.blood) and [cloud scattering](https://github.com/anomalyco/bloodshot/blob/c5612c0df46951f28f5bdbe543177db1345400e1/src/shading/texture/sky_hdr_clouds.blood) generate a 768×384 HDR sky. RGB encodes the square root of radiance divided by eight. A one-line adaptation retains cloud transmittance so the game can store cloud coverage in alpha. The shader uses that value to separate cloud edges from open sky. The solar disk, both shadow projections and the light bake share one direction exported by Blood.

[assets.js](studio/assets.js) collects transformed triangles and linear vertex colors from a group dedicated to the arena. The lighting workers use that geometry three ways.

1. [light.blood](studio/light.blood) adapts the horizon integral in [Bloodshot’s Metal terrain shader](https://github.com/anomalyco/bloodshot/blob/c5612c0df46951f28f5bdbe543177db1345400e1/src/sim/terrain_light.blood). A 256² height chart supplies short-range occlusion and bounced color at ground level. The same rasterizer produces the overhead map and shaded thumbnails of the twelve playable weapon variants.
2. [probes.blood](studio/probes.blood) builds [Bloodshot’s skip-link bounding volume hierarchy](https://github.com/anomalyco/bloodshot/blob/c5612c0df46951f28f5bdbe543177db1345400e1/src/sim/contact/bvh.blood) in single precision for this scene. It intersects two-sided triangles with 32 directions per probe on a 40×40×8 grid. Each first hit facing the sun gets a secondary visibility query. The output stores colored bounce, sky coverage and directional moments in two trilinearly filtered RGBA8 volumes. They occupy 100 KiB total. This catches overhangs and side walls that the ground chart misses.
3. The same tree traces fifteen 128×64 panoramic reflection probes, another 122,880 primary rays. Each hit stores shaded radiance and coverage. Sky rays are transparent. A mipmapped texture array supplies changing reflections as the player moves between probes. The base level costs 480 KiB. High blends four neighboring captures, varies sharpness with roughness, and fills misses from the live sky. The probes can show off-screen scenery.

The 532,480 primary rays plus sun queries run **once per visited world**. The workers partition the probe grid and the fifteen mirrors into independent ranges. Each worker owns its heap and builds a local tree. Use one worker with fewer than four reported logical CPUs or at most 4 GB of reported device memory, two on 4–7 cores and three on larger machines. The final range also handles the map and cards. Tests compare every output byte with a serial bake. Each worker accepts up to 131,072 triangles. Only solid static shadow casters participate. The ground is a diffuse plane, fine cutout leaves are excluded, and the dynamic actors and player structures only enter real-time shadows and screen-space reflections. There is one diffuse bounce. Sparse probes can leak light through thin objects, and the panorama blend lacks precise close-range parallax. Weather modulates the baked daylight without retracing it.

### Live rendering

- [daylight.js](daylight.js) caches a 2048² sun map, including alpha-tested foliage in its resting pose. A 1024² moving map (512² on Fast) fits the active characters and defenses, including casters behind the camera. Its origin snaps to texels. High widens the static filter with blocker distance and averages four hardware-filtered comparisons per shadow map. The surface shader uses the irradiance field, a GGX highlight with normal variance filtering, thin leaf transmission and a softer edge light for the cast. The optional Squall setting cools the sky, wets the pavement and adds rain, local lab lights and a moving pool of light. The accent lights have no individual shadow maps.
- [optics.js](optics.js) integrates fourteen visibility samples per quarter-width, quarter-height air ray. Scene depth terminates the ray. Wet tiles get up to nine reflection steps and three refinements. Depth and frame-edge checks suppress false hits on the back of the ranger. Screen-space traces can still miss thin objects.
- High alternates two subpixel offsets and reprojects the previous **raw** color and depth. Samples outside the image, at incompatible depths or outside the current neighborhood are rejected or clipped. The extra full-size color and depth pair costs about 15.8 MiB at 1080p. [shutter.js](shutter.js) packs the previous and current bone matrices in one texture. A fragment on a rig computes its displacement from the previous projected bone position. It writes a square-root encoded 15×15 velocity grid into the existing color target’s alpha. World pixels use 255 and reproject by depth. Transparent draws retain the tag underneath. This avoids a separate velocity buffer or draw. The carried weapon, pack and moving landmarks also retain their previous object transform. Foliage uses world reprojection. High uses two, four or six depth-rejected shutter taps according to screen displacement. Fast caps the shutter at two taps and reprojects from current depth without retaining the previous scene target. The shutter integrates at most 9 ms and rejects taps from a different depth or surface class. Its weight drops near the reticle and goes to zero for full aim, steady mode, cuts, pauses and frame gaps over 55 ms. The HUD is composited after exposure. Projection jitter never enters the HUD, shoulder obstruction or aim queries.
- Fast uses 72% scale per axis, a smaller hero mesh, a cheaper specular model and a five-tap edge filter. It skips volume direction, glossy panoramas, history, shafts, screen-space contact and reflections. Both paths use an sRGB scene target so a preset change can reuse compiled scene materials. Auto varies scale between 55% and 100% and switches paths at 73%. Auto ignores the worst sample in each window when averaging frame time, checks for recurring misses and backs off after a failed attempt to restore High. This avoids repeatedly recreating the frame targets at the boundary. The frame clock observes browser callbacks before applying any presentation cap. At a 90 FPS limit on a 120 Hz display, a scheduled two-refresh wait does not count as a missed deadline. A limited frame rate still polls inputs between rendered frames.
- [crowd.js](crowd.js) packs current and previous joint matrices into one floating-point texture. Each of 32 simulation slots owns one row of 21 matrix pairs, or 84 KiB total. Instanced geometry groups visible bodies by strain and detail level, with one shadow hull batch per strain. World transforms and instance tints preserve independent animation and hit flashes. A newly visible or recycled slot starts with zero local velocity. The depth material is separate so its normal-free geometry cannot select flat shading for the visible costume.
- The HUD caches the wave panel, build shortcuts and weapon images at display density. Rendering between fixed ticks reuses the previous canvas when no indicators are moving. The final scene pass supplies the vignette, leaving text and reticles outside the shutter.
- [arena.js](arena.js) sorts non-shadowing scenery into 32 sectors by bearing, duplicates the index sequence and skips the largest invisible arc with one draw range. Expanded sector bounds account for wind. Flowering trees, eroded cliffs, grasses, glasshouse interiors and relay supports use original geometry and painted materials. The laboratory glass combines painted interior depth layers with view-dependent reflections. Fans, signal flags, windsocks and the whale survey vessel respond to the scene clock. During loading, Bloodshot evaluates a 64² Tessendorf spectrum at 16 phases. A looping 256 KiB texture supplies water normals, displacement and foam. The live garden kernel bins footfalls from the ranger and up to 32 infected, bending stems and recovering pressure trails after passage. It tracks active pressure texels in a compact list, retires faded footprints and skips unchanged texture uploads. The static arena keeps full-precision positions, signed normalized byte normals and half-precision HDR colors where available. Deck visibility uses tile bounds followed by individual face groups, uploading only the changed suffix of the index buffer.

### Movement, combat and construction

- [sim.blood](sim/sim.blood) owns collision, head and limb hit volumes, navigation, attacks, loot, placement and repair. [sim.js](sim/sim.js) exposes typed views with stable objects. Consume events before the next step. Catch-up is limited to 100 ms per frame, so prolonged stalls slow the game clock.
- [render.js](render.js) sweeps the shoulder against the same boxes as combat and eases the pivot on landing. Blood traces from the camera and verifies line of fire from the weapon position. The animated muzzle supplies the tracer origin. Plasma stops at cover and excludes prior hits.
- Hold forward and jump to catch a tall ledge. Press H near the lip to climb a flat stack or clear a narrow barricade. A climb samples the path to the grip and checks the exit. Destroying a supporting wall interrupts the pull. The 5.5 m roofs remain inaccessible. Infected can launch ballistic spores at a perched player. The simulation sweeps each step against cover and the player.
- The movement solver sweeps the attempted path, slides at contact, and checks the traveled segment for rams. A dash into a solid briefly braces the ranger. Jump can push off once per airtime. An airborne axe strike hits exposed targets out to four metres, with height and falloff affecting damage. Stagger can drive an infected into a second obstacle. Four direction masks per sector narrow sight and steering queries. Mantle and build checks share the nearby sector masks. Enemy separation visits occupied slots in ascending order, preserving deterministic responses. The distance field expands both ends of each navigation row together.
- [mount.blood](studio/mount.blood) uses Bloodshot’s crane travel, handheld offsets and camera impulses. The simulation advances them at 60 Hz and the renderer interpolates the result. Horizontal shoulder clearance is resolved before shortening the arm. A scattergun shell sends nine rays and one recoil impulse. The weapon and camera share the shoulder travel curve.
- [motion.blood](studio/motion.blood) drives stepping, planted foot anchors, weapon changes, scarf links, climbing and attack phases. [actors.js](actors.js) projects the Bloodshot two-bone solution into each limb’s bend plane. The hero reaches for the actual vault lip and raises the barrel near a wall. Distant infected use a 24 Hz pose clock with staggered starts and full-rate attack, hit and death transitions. Hit tests track animated skull and chest positions with simplified volumes.
- The costume builder passes each joint’s panels to Blood for crevice shading and Bloodshot normal reconstruction. Position and HDR color use half floats when supported, with a Float32 fallback. The separate depth caster uses support points from each joint’s geometry. [tools/rigs.mjs](../tools/rigs.mjs) measures both detail levels and twelve weapon variants.
- [particles.blood](studio/particles.blood) uses Bloodshot’s emitter, drag integration and contact response. At most 384 live sparks sweep the ground, cover, roofs and active defenses. Their packed records cost 32 bytes and two triangles each, down from 76 bytes and eight triangles. [trails.js](trails.js) records the solved boot and axe positions. The ground wave checks radial clearance at impact. [wear.js](wear.js) records the last four impacts per barricade slot and clears them on repair, destruction or reuse. One fading accent light follows the strongest impact. Its surface-plane test approximates blocking without another shadow map.
- The [HUD](hud.js) combines the baked station plan with live enemies, defenses, loot and incoming spores. The placement quote, repair state, traversal prompts and reticle come from Blood. Standard controller support uses radial stick dead zones, trigger hysteresis and optional dual rumble. The automated tests supply controller snapshots and exercise disconnects. A physical pad still needs checking.

### Profiles and controls

[preferences.js](preferences.js) validates the versioned `bloom.afterglow.players.v1` snapshot. Guest inherits the previous local high score. Profiles contain callsigns, scores and preferences. They provide no authentication, cloud sync or saved combat state. Blocked storage falls back to a session in memory.

[input.js](input.js) maps physical keys and standard pad indices to actions before sampling the simulation. Edges survive a frame without a simulation tick. Stick and arrow motion integrate elapsed time. Held buttons are suppressed until released after a reconnect or resume. OS Bluetooth pairing stays outside the page. [menu.js](menu.js) keeps the menu controls separate from gameplay bindings and offers a live connection check, device picker, input test and optional vibration test.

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

[build.sh](studio/build.sh) fetches the pinned Bloodshot revision into the ignored toolchain directory, or reads an existing checkout with `BLOODSHOT_ROOT=/path/to/bloodshot`. It selects complete declarations by line ranges at that exact commit. This avoids the native film host's UI, video and platform libraries. The selected code uses a locally supplied scalar clamp in place of the UI helper. The extracted color functions share the generated module's namespace. When updating the pin, review the extraction ranges and [MIT notice](studio/BLOODSHOT-LICENSE.txt) together. The build passes an explicit temporary database to Blood. The temporary source directory and its compiler cache leave together, even after a failed compilation. Keep the two Wasm modules alongside their sources. The local build uses Blood 0.0.23, Clang 19 and wasm-ld 20.

### Single-file export

```sh
npm run build:offline
OFFLINE=1 WIDTH=512 HEIGHT=288 QUALITY=high FRAME_OUT=/tmp/offline.webp npm run test:browser
```

The offline packer reads the same public allowlist as the site, embeds the two Wasm binaries and packages the source modules as one gzip archive. The file reconstructs an in-memory import map. A local file can have an opaque origin, so the worker and its generator are combined in a single Blob. The offline browser test opens the file directly with network access disabled and rejects HTTP requests. See the next section for the optional Playwright setup.

## Reproducing measurements

```sh
npm run bench
node afterglow/sim/bench.js
npm run bench:studio
npm run bench:rigs
# Run the same mesh and character harness against an installed older checkout
node tools/rigs.mjs /path/to/older/bloom
```

### CPU and geometry

These timings compare the [original PR head](https://github.com/teddyjfpender/bloom/tree/fdf7296d3758ea864f0f756b4be76510ab071d45) with this branch on an Apple M5 Max under macOS, Node 22.24.0. Each cell is a median of process-level percentiles. The CPU tests exclude browser presentation and WebGL.

| Work, in microseconds | Previous median | Current median | Previous p95 | Current p95 |
|---|---:|---:|---:|---:|
| Blood simulation tick with abilities | 2.50 | 2.21 | 14.87 | 13.58 |
| Hero and 15 close infected, poses and matrices | 122.70 | 104.48 | 164.15 | 134.95 |
| Same count with 12 distant | 101.78 | 84.91 | 124.85 | 101.03 |
| Vegetation with six infected | 13.96 | 2.38 | 15.33 | 3.79 |
| Vegetation with all 32 infected | 17.75 | 6.79 | 20.08 | 10.50 |

Each of five paired simulation runs warmed two victories and timed ten more, totaling 72,530 ticks per run. Each victory still took 7,253 ticks and generated 1,506 events, 82 kills and 12,500 points. Comparing the original state bytes after each tick also covered 120,000 randomized ticks across 30 layouts. The navigation tables occupy an extra 2 KiB inside the existing fixed state page. The simulation binary grew by 3,185 bytes.

The rig test warms 600 frames per case and times 120 groups of 20 frames. The original costumes and weapon streams still contain 72,582 triangles across both detail levels and the twelve weapon variants. The garden test measures the vegetation update inside the standalone studio benchmark at 60 Hz, with 600 warmup frames and 3,600 timed frames in each of three paired runs. It excludes scene submission and texture upload.

### Browser benchmark

Install Playwright separately and either set `CHROMIUM` to your executable or install its matching Chromium. Use `SOFTWARE=1` only for a software test.

```sh
npm install --no-save --package-lock=false playwright@1.62.1
npx playwright install chromium
MENU=1 npm run test:browser
npm run build:offline
OFFLINE=1 MENU=1 npm run test:browser
CHECK_PACING=1 WIDTH=640 HEIGHT=360 QUALITY=high npm run test:browser
OFFLINE=1 CHECK_PACING=1 WIDTH=640 HEIGHT=360 QUALITY=fast npm run test:browser
THEME=future CHECK_MOTION=1 QUALITY=high npm run test:browser
THEME=medieval CHECK_MOTION=1 QUALITY=fast npm run test:browser
WIDTH=640 HEIGHT=360 FRAMES=30 QUALITY=high SOFTWARE=1 npm run test:browser
WIDTH=640 HEIGHT=360 FRAMES=30 QUALITY=fast SOFTWARE=1 npm run test:browser
WIDTH=844 HEIGHT=390 FRAMES=6 QUALITY=fast TOUCH=1 SOFTWARE=1 npm run test:browser
```

[The runner](../tools/browser.cjs) starts a loopback server, warms five fixed-clock frames, holds fire and aims during the middle third. It counts WebGL draws including shadow and post-processing passes. The in-page timer includes a synchronous one-pixel readback. It excludes display presentation, gaps between scripted steps and browser automation overhead. Camera motion, enemy animation and effects are live. The separate smoke check covers building previews, cancellation, placement, shoulder and weapon swaps, repair, dash, melee, pulse, pause, a round trip across both graphics presets, a weather change and restart.

`MENU=1` runs [the interaction checks](../tools/menu.cjs) against the full game. They exercise persistent profiles, keyboard and pad remaps, active device selection, input testing, synthetic disconnect and reconnect, swapping worlds while paused and the phone layout. The controller and vibration actuator are simulated.

`CHECK_PACING=1` counts frames with WebGL draws at a scripted 120 Hz. It expects 60, 90, 30 and 120 frames in successive one-second windows with corresponding limits of 60, 90, 30 and uncapped. The first window begins before refresh detection finishes.

SwiftShader executes on the CPU. Its frame time is especially sensitive to host load, so it cannot establish hardware frame rate. The optional `CHECK_MOTION=1` probe checks animated rig velocities, then draws the same frame with and without the shutter. It checks for visible pixel changes outside the reticle and a sharp center. This probe runs separately from timing.

For a hardware-backed Chromium, verify the reported driver before running these commands.

```sh
LIVE=1 WIDTH=1920 HEIGHT=1080 QUALITY=high WARM_MS=800 DURATION_MS=6000 npm run test:browser
LIVE=1 WIDTH=1920 HEIGHT=1080 QUALITY=fast WARM_MS=800 DURATION_MS=6000 npm run test:browser
LIVE=1 UNCAPPED=1 WARM_MS=800 DURATION_MS=4800 WIDTH=1920 HEIGHT=1080 QUALITY=high npm run test:browser
BATCH=1 BENCH_ONLY=1 WIDTH=1920 HEIGHT=1080 FRAMES=180 QUALITY=high npm run test:browser
```

Live mode records real animation-frame intervals and internal sizes without draw instrumentation or readback. It reports the reciprocal of the mean of the slowest one percent of intervals and ends early if gameplay stops.

`UNCAPPED=1` disables Chromium’s frame limit and GPU vsync in the test browser only. It measures browser throughput. Display refresh limits visible frames. `BLOOM_ROOT=/absolute/path/to/checkout` runs this same harness against another installed checkout. Set `QUALITY=fast` to test the lower internal resolution.

### 1080p browser results

Headless Chrome for Testing used ANGLE Metal on the same Apple M5 Max. High rendered at 1920×1080 and Fast at 1382×778. The coastal scene and held-fire inputs were the same for both builds. The harness ran the old and new builds in alternating order.

| Test | High before | High now | Fast before | Fast now |
|---|---:|---:|---:|---:|
| Standard 60 Hz browser, FPS | 59.80 | 59.55 | 59.55 | 59.74 |
| Standard browser, slowest 1% FPS | 33.59 | 36.10 | 31.10 | 34.36 |
| Uncapped FPS, median of five trials | 217.28 | 236.58 | 350.20 | 350.48 |
| Uncapped frame time, p95 | 11.5 ms | 10.0 ms | 6.3 ms | 6.7 ms |
| Uncapped frame time, p99 | 14.2 ms | 14.2 ms | 8.2 ms | 9.0 ms |
| Scripted draws per frame, median | 46 | 36 | 39 | 32 |
| Scripted draws per frame, p95 | 48 | 38 | 44 | 36 |
| Scripted submit time, median | 0.8 ms | 0.8 ms | 0.8 ms | 0.7 ms |
| Scripted time including readback, median | 2.4 ms | 3.1 ms | 1.7 ms | 1.9 ms |

The 60 Hz check ran once per build and preset for six seconds after 800 ms of warmup. The uncapped trials used the same warmup and 4.8 seconds of sampling. Absolute rates varied considerably. High ranged from 206–470 FPS before and 221–258 after. Fast ranged from 310–677 before and 322–650 after. High’s median improved about 9% while Fast was flat and its slow tail worsened slightly. Treat those changes as observations on this host.

The scripted results use medians of three 180-frame runs. The reduction in draw calls repeated across runs. The synchronous readback was slower at the median on both presets and varied with machine load. Its time includes a forced GPU wait. Use live mode to measure interactive frame pacing.

### Captures

```sh
WIDTH=1600 HEIGHT=900 LOBBY_OUT=art/lobby.webp npm run test:browser
FRAME_OUT=art/afterglow.webp npm run test:browser
THEME=medieval FRAME_OUT=art/crownfall.webp npm run test:browser
THEME=wwii FRAME_OUT=art/breakwater.webp npm run test:browser
THEME=future FRAME_OUT=art/vesper.webp npm run test:browser
WEATHER=squall BUILD_SHOT=1 FRAME_OUT=art/sentry.webp npm run test:browser
TAKE=rebound SEQUENCE_DIR=/tmp/afterglow-frames SEQUENCE_FRAMES=98 WIDTH=832 HEIGHT=468 QUALITY=high npm run test:browser
ffmpeg -framerate 30 -i /tmp/afterglow-frames/%03d.webp -frames:v 98 -an -c:v libx264 -crf 16 -pix_fmt yuv420p -movflags +faststart afterglow.mp4
```

The named takes in [tools/takes.cjs](../tools/takes.cjs) run at 30 game-clock samples per second. Use `TAKE=plunge` for a sprint into a ground strike, `TAKE=rebound` for construction, kick, dive and vault, or `TAKE=squall WEATHER=squall` for sentry combat in rain. The unnamed and legacy vault scripts retain 20 Hz. The runner sends regular input events and reads the two canvases with sound off. `SEQUENCE_FROM` replays prior inputs, skips rasterization for discarded frames and renders three frames of history before saving resumes. Capture wall time and playback speed are independent.
