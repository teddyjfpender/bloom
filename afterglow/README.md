# Afterglow engineering notes

## What runs where

[Bloodshot](https://github.com/anomalyco/bloodshot/tree/f48e988d3d264913a81dfffc5658b53668fb81ab) and Blood generate geometry, atmosphere, lighting and UI art in WebAssembly workers. The page compiles the studio module once, then shares the compiled code with the workers. Separate runtime instances keep actor, camera, spark and vegetation state in isolated memories. Another Blood module runs the 60 Hz combat simulation. Three.js and WebGL 2 draw the game. Bloom does not run Bloodshot’s native film host, a hardware path tracer, or a motion capture database.

### Sun, sky and surfaces

[props.blood](studio/props.blood) and [environment.blood](studio/environment.blood) build ten indexed meshes, periodic four-channel terrain and weather noise and a 32³ AgX color transform. Bloodshot’s [atmosphere](https://github.com/anomalyco/bloodshot/blob/f48e988d3d264913a81dfffc5658b53668fb81ab/src/shading/texture/sky_hdr.blood) and [cloud scattering](https://github.com/anomalyco/bloodshot/blob/f48e988d3d264913a81dfffc5658b53668fb81ab/src/shading/texture/sky_hdr_clouds.blood) generate a 768×384 HDR sky. RGB encodes the square root of radiance divided by eight. A one-line adaptation retains cloud transmittance so the game can store cloud coverage in alpha. The shader uses that value to separate cloud edges from open sky. The solar disk, both shadow projections and the light bake share one direction exported by Blood.

[assets.js](studio/assets.js) collects transformed triangles and linear vertex colors before the moving characters are attached. The second worker uses that geometry three ways.

1. [light.blood](studio/light.blood) adapts the horizon integral in [Bloodshot’s Metal terrain shader](https://github.com/anomalyco/bloodshot/blob/f48e988d3d264913a81dfffc5658b53668fb81ab/src/sim/terrain_light.blood). A 256² height chart supplies short-range occlusion and bounced color at ground level. The same rasterizer produces the overhead map and shaded thumbnails of the twelve playable weapon variants.
2. [probes.blood](studio/probes.blood) builds [Bloodshot’s skip-link bounding volume hierarchy](https://github.com/anomalyco/bloodshot/blob/f48e988d3d264913a81dfffc5658b53668fb81ab/src/sim/contact/bvh.blood) in single precision for this scene. It intersects two-sided triangles with 32 directions per probe on a 40×40×8 grid. Each first hit facing the sun gets a secondary visibility query. The output stores colored bounce, sky coverage and directional moments in two trilinearly filtered RGBA8 volumes. They occupy 100 KiB total. This catches overhangs and side walls that the ground chart misses.
3. The same tree traces fifteen 128×64 panoramic reflection probes, another 122,880 primary rays. Each hit stores shaded radiance and coverage. Sky rays are transparent. A mipmapped texture array supplies changing reflections as the player moves between probes. The base level costs 480 KiB. High blends four neighboring captures, varies sharpness with roughness, and fills misses from the live sky. The probes can show off-screen scenery.

The 532,480 primary rays plus sun queries run **once during loading**. The worker accepts up to 131,072 triangles. Only solid static shadow casters participate. The ground is a diffuse plane, fine cutout leaves are excluded, and the dynamic actors and player structures only enter real-time shadows and screen-space reflections. There is one diffuse bounce. Sparse probes can leak light through thin objects, and the panorama blend lacks precise close-range parallax. Weather modulates the baked daylight without retracing it.

### Live rendering

- [daylight.js](daylight.js) caches a 2048² sun map, including alpha-tested foliage in its resting pose. A 1024² moving map (512² on Fast) fits the active characters and defenses, including casters behind the camera. Its origin snaps to texels. High widens the static filter with blocker distance and averages four hardware-filtered comparisons per shadow map. The surface shader uses the irradiance field, a GGX highlight with normal variance filtering, thin leaf transmission and a softer edge light for the cast. The optional Squall setting cools the sky, wets the pavement and adds rain, local lab lights and a moving pool of light. The accent lights have no individual shadow maps.
- [optics.js](optics.js) integrates fourteen visibility samples per quarter-width, quarter-height air ray. Scene depth terminates the ray. Wet tiles get up to nine reflection steps and three refinements. Depth and frame-edge checks suppress false hits on the back of the ranger. Screen-space traces can still miss thin objects.
- High alternates two subpixel offsets and reprojects the previous **raw** color and depth. Samples outside the image, at incompatible depths or outside the current neighborhood are rejected or clipped. The extra full-size color and depth pair costs about 15.8 MiB at 1080p. [shutter.js](shutter.js) packs the previous and current bone matrices in one texture. A fragment on a rig computes its displacement from the previous projected bone position. It writes a square-root encoded 15×15 velocity grid into the existing color target’s alpha. World pixels use 255 and reproject by depth. Transparent draws retain the tag underneath. This avoids a separate velocity buffer or draw. Foliage and loose equipment still use world reprojection. The shutter integrates at most 9 ms and rejects taps from a different depth or surface class. Its weight drops near the reticle and goes to zero for full aim, steady mode, cuts, pauses and frame gaps over 55 ms. The HUD is composited after exposure. Projection jitter never enters the HUD, shoulder obstruction or aim queries.
- Fast uses 72% scale per axis, a smaller hero mesh, a cheaper specular model and a five-tap edge filter. It skips volume direction, glossy panoramas, history, shafts, screen-space contact and reflections. Both paths use an sRGB scene target so a preset change can reuse compiled scene materials. Auto varies scale between 55% and 100% and switches paths at 73%. Auto ignores the worst sample in each window when averaging frame time, checks for recurring misses and backs off after a failed attempt to restore High. This avoids repeatedly recreating the frame targets at the boundary. The HUD is separate.
- [arena.js](arena.js) sorts non-shadowing scenery into 32 sectors by bearing, duplicates the index sequence and skips the largest invisible arc with one draw range. Expanded sector bounds account for wind. Flowering trees, eroded cliffs, grasses, glasshouse interiors and relay supports use original geometry and painted materials. The laboratory glass combines painted interior depth layers with view-dependent reflections. Fans, signal flags, windsocks and the whale survey vessel respond to the scene clock. During loading, Bloodshot evaluates a 64² Tessendorf spectrum at 16 phases. A looping 256 KiB texture supplies water normals, displacement and foam. The live garden kernel bins footfalls from the ranger and up to 32 infected, bending stems and recovering pressure trails after passage.

### Movement, combat and construction

- [sim.blood](sim/sim.blood) owns collision, head and limb hit volumes, navigation, attacks, loot, placement and repair. [sim.js](sim/sim.js) exposes typed views with stable objects. Consume events before the next step. Catch-up is limited to 100 ms per frame, so prolonged stalls slow the game clock.
- [render.js](render.js) sweeps the shoulder against the same boxes as combat and eases the pivot on landing. Blood traces from the camera and verifies line of fire from the weapon position. The animated muzzle supplies the tracer origin. Plasma stops at cover and excludes prior hits.
- Hold forward and jump to catch a tall ledge. Press H near the lip to climb a flat stack or clear a narrow barricade. A climb samples the path to the grip and checks the exit. Destroying a supporting wall interrupts the pull. The 5.5 m roofs remain inaccessible. Infected can launch ballistic spores at a perched player. The simulation sweeps each step against cover and the player.
- The movement solver sweeps the attempted path, slides at contact, and checks the traveled segment for rams. A dash into a solid briefly braces the ranger. Jump can push off once per airtime. An airborne axe strike hits exposed targets out to four metres, with height and falloff affecting damage. Stagger can drive an infected into a second obstacle. A grid bitset and finite sight segments keep navigation and attack checks bounded.
- [mount.blood](studio/mount.blood) uses Bloodshot’s crane travel, handheld offsets and camera impulses. The simulation advances them at 60 Hz and the renderer interpolates the result. Horizontal shoulder clearance is resolved before shortening the arm. A scattergun shell sends nine rays and one recoil impulse. The weapon and camera share the shoulder travel curve.
- [motion.blood](studio/motion.blood) drives stepping, planted foot anchors, weapon changes, scarf links, climbing and attack phases. [actors.js](actors.js) projects the Bloodshot two-bone solution into each limb’s bend plane. The hero reaches for the actual vault lip and raises the barrel near a wall. Distant infected use a 24 Hz pose clock with staggered starts and full-rate attack, hit and death transitions. Hit tests track animated skull and chest positions with simplified volumes.
- The costume builder passes each joint’s panels to Blood for crevice shading and Bloodshot normal reconstruction. Position and HDR color use half floats when supported, with a Float32 fallback. The separate depth caster uses support points from each joint’s geometry. [tools/rigs.mjs](../tools/rigs.mjs) measures both detail levels and twelve weapon variants.
- [particles.blood](studio/particles.blood) uses Bloodshot’s emitter, drag integration and contact response. At most 384 live sparks sweep the ground, cover, roofs and active defenses. Their packed records cost 32 bytes and two triangles each, down from 76 bytes and eight triangles. [trails.js](trails.js) records the solved boot and axe positions. The ground wave checks radial clearance at impact. [wear.js](wear.js) records the last four impacts per barricade slot and clears them on repair, destruction or reuse. One fading accent light follows the strongest impact. Its surface-plane test approximates blocking without another shadow map.
- The [HUD](hud.js) combines the baked station plan with live enemies, defenses, loot and incoming spores. The placement quote, repair state, traversal prompts and reticle come from Blood. Standard controller support uses radial stick dead zones, trigger hysteresis and optional dual rumble. The automated tests supply controller snapshots and exercise disconnects. A physical pad still needs checking.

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

[build.sh](studio/build.sh) fetches the pinned Bloodshot revision into the ignored toolchain directory, or reads an existing checkout with `BLOODSHOT_ROOT=/path/to/bloodshot`. It selects complete declarations by line ranges at that exact commit. This avoids the native film host's UI, video and platform libraries. The selected code uses a locally supplied scalar clamp in place of the UI helper. The extracted color functions share the generated module's namespace. When updating the pin, review the extraction ranges and [MIT notice](studio/BLOODSHOT-LICENSE.txt) together. The build passes an explicit temporary database to Blood. The temporary source directory and its compiler cache leave together, even after a failed compilation. Keep the two Wasm modules alongside their sources. Both rebuilt byte-for-byte here using Blood 0.0.23 and LLVM 19.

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

These are Node 24.24.0 results on an AMD EPYC 9V74 host, comparing [the previous PR build](https://github.com/teddyjfpender/bloom/tree/38b68c76f50364f31f134465c7126ad56fabc629) with the new movement and rendering code. Timing cells are medians of three process-level percentiles. Software rendering ran concurrently, so the host was busy and the tails varied. These figures exclude WebGL, driver work and presentation.

| Measurement | Previous | This pass |
|---|---:|---:|
| Simulation tick, median | 4.10 µs | 3.12 µs |
| Simulation tick, p95 | 20.51 µs | 15.50 µs |
| Indexed costume and weapon attributes plus indices | 2,002,447 bytes | 1,453,925 bytes |
| Triangles in those streams | 75,882 | 72,582 |
| Pose and matrix updates, hero and 15 close infected, median | 108 µs | 182 µs |
| Same count, 12 distant, median | 82 µs | 168 µs |

The simulator replays the same input schedule for two warmups and ten measured victories. Physics and damage changed the game trajectories. The old replay took 74,450 total ticks and the new one took 72,530. Each new victory scored 12,500 with 82 kills, 15 peak infected, three wall kicks, two rams and ten ground strikes. The run without the ability inputs lasted 6,975 ticks and scored 12,450.

The mesh totals include both detail levels of four characters and twelve gun variants with Float16Array support. They exclude the axe, depth casters, actor attachments, textures and runtime state. The 16-rig benchmark runs 600 warm-up frames then 120 groups of 20 frames. The more detailed animation costs additional CPU time. The three all-close medians ranged from 109 to 196 µs with the new rigs.

The standalone studio benchmark exercises the live Blood bridges with synthetic 60 Hz input, 600 warmups and 3,600 frames. It overlaps the rig benchmark and should be interpreted separately. The seven-character case with 16 limb solves and 28.3 live sparks on average took 60 µs median and 179 µs p95. The saturation case (33 poses, 68 limb solves, 384 live sparks and 12 defenses) took 166 µs median and 328 µs p95. The main thread still assembles the scene, binds materials and submits graphics separately.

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

SwiftShader executes on the CPU. Its frame time is especially sensitive to host load, so it cannot establish hardware frame rate. The optional `CHECK_MOTION=1` probe inspects the opaque pass for animated rig velocities and runs separately from timing.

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
TAKE=rebound SEQUENCE_DIR=/tmp/afterglow-frames SEQUENCE_FRAMES=98 WIDTH=832 HEIGHT=468 QUALITY=high npm run test:browser
ffmpeg -framerate 30 -i /tmp/afterglow-frames/%03d.webp -frames:v 98 -an -c:v libx264 -crf 16 -pix_fmt yuv420p -movflags +faststart afterglow.mp4
```

The named takes in [tools/takes.cjs](../tools/takes.cjs) run at 30 game-clock samples per second. Use `TAKE=plunge` for a sprint into a ground strike, `TAKE=rebound` for construction, kick, dive and vault, or `TAKE=squall WEATHER=squall` for sentry combat in rain. The unnamed and legacy vault scripts retain 20 Hz. The runner sends regular input events and reads the two canvases with sound off. `SEQUENCE_FROM` replays prior inputs, skips rasterization for discarded frames and renders three frames of history before saving resumes. Capture wall time and playback speed are independent.
