# Afterglow engineering notes

## Frame and asset ownership

1. [Bloodshot](https://github.com/anomalyco/bloodshot/tree/f48e988d3d264913a81dfffc5658b53668fb81ab) runs in a separate WebAssembly instance in a module worker at startup. [props.blood](studio/props.blood) authors nine indexed meshes with lathes, fluting, toruses, filleted slabs and normal transforms. The worker also computes a four-channel 256² texture and a 32³ AgX lookup table. Transferring the arrays and terminating the worker frees the generation heap.
2. [sim.blood](sim/sim.blood) owns the 60 Hz state, collision, weapon traces, wave spawning, grid navigation, melee, loot and build economy. [sim.js](sim/sim.js) reads the fixed layout with typed views. Consume events before the next step. The browser caps catch-up at 100 ms per frame, so prolonged stalls slow the game clock.
3. [render.js](render.js) sweeps the camera arm against the same cover boxes used by Blood. The reticle selects a point in 3D. Blood traces a second segment from the player's firing position to prevent shooting through intervening cover. The animated muzzle provides the visible tracer origin.
4. [actors.js](actors.js) builds original rigs and weapon variants. The ranger uses two-link inverse kinematics, stride driven by travel, a separately aimed upper body, a reload reach, landing compression and a swinging scarf. One joint per vertex permits one bone matrix fetch. Distant enemies switch to lower-detail geometry and can defer idle pose work. The frame in the project README is a canvas export of the game.
5. [arena.js](arena.js) batches geometry by region and material, animates foliage tips and draws the turbine rotors together. The tileable Bloodshot fields drive paint wear, cliff strata, windborne seeds and cloud cover. A trilinear AgX lookup, with a quadratic input domain, grades the lit surfaces. The browser uses Three.js WebGL 2 for rasterization. No native film host, GPU ray tracer or motion-capture dataset runs in the game.

### Art and motion references

- [Peter Ellis on stylized art direction](https://www.gamedeveloper.com/art/video-developing-the-stylized-art-of-i-fortnite-i-) informed the strong color separation. Ember wears safety orange, supplies carry color-coded symbols, and the infected have bright eyes and chest cores.
- [Epic's foliage and geometry discussion](https://www.unrealengine.com/tech-blog/bringing-nanite-to-fortnite-battle-royale-in-chapter-4?lang=en-US) informed the opaque leaf geometry and selective detail on silhouettes. [Its lighting study](https://www.unrealengine.com/tech-blog/lumen-brings-real-time-global-illumination-to-fortnite-battle-royale-chapter-4) informed the cool fill used to keep the shadow side readable.
- [Epic's animation overview](https://www.unrealengine.com/blog/unreal-engine-5-4-is-now-available?lang=en-au) describes choosing poses from motion context. Here the pose is synthesized directly from velocity, weapon, attack progress, aim, shoulder and landing state. All characters, weapons, animations and scenery were built for this mode.

## Rebuilding the Blood modules

Install Blood 0.0.23, a wasm32-capable Clang and wasm-ld. Set `BLOOD_CC` and `BLOOD_WASM_LD` to the absolute executable paths if needed. The classic engine has its own older toolchain.

```sh
npm run build:sim
npm run build:studio
npm test
git diff --stat -- '*.wasm'
```

[build.sh](studio/build.sh) fetches the pinned Bloodshot revision into the ignored toolchain directory, or reads an existing checkout with `BLOODSHOT_ROOT=/path/to/bloodshot`. It selects complete declarations by line ranges at that exact commit. This avoids the native film host's UI, video and platform libraries. The only UI dependency of the selected code is a scalar clamp, supplied locally. The extracted color functions share the generated module's namespace. When updating the pin, review the extraction ranges and [MIT notice](studio/BLOODSHOT-LICENSE.txt) together. Keep the two Wasm modules alongside their sources. Both rebuilt byte-for-byte here using Blood 0.0.23 and LLVM 19.

## Reproducing measurements

```sh
npm run bench
node afterglow/sim/bench.js
```

On Node 24.24.0, AMD EPYC 9V74, the first command ran two warmups followed by ten measured victories using the upgrade, dash and melee inputs. Across 73,370 ticks, median time was **2.97 µs**, p95 **17.67 µs**, p99 **55.99 µs**. Each replay eliminated 82 enemies and peaked at 15 concurrent enemies. The timer covers the 23,640-byte simulation and JS bridge. It excludes input creation, effects, animation, rendering and display. The second command omits those three abilities and preserves the original baseline replay.

### Browser benchmark

Install Playwright separately for browser tests. Use `CHROMIUM` to select an existing executable, or install its matching Chromium. Set `SOFTWARE=1` only to reproduce the SwiftShader test.

```sh
npm install --no-save playwright@1.62.1
npx playwright install chromium
WIDTH=640 HEIGHT=360 FRAMES=18 QUALITY=high SOFTWARE=1 npm run test:browser
WIDTH=640 HEIGHT=360 FRAMES=18 QUALITY=fast SOFTWARE=1 npm run test:browser
WIDTH=844 HEIGHT=390 FRAMES=6 QUALITY=fast TOUCH=1 SOFTWARE=1 npm run test:browser
FRAME_OUT=art/afterglow.webp npm run test:browser
```

The last command exports a 1280×720 WebP instead of timing the scene. For a longer run on a hardware-backed Chromium, remove `SOFTWARE`, check the reported driver and use `WIDTH=1920 HEIGHT=1080 FRAMES=600`.

[The runner](../tools/browser.cjs) starts a loopback server, advances a fixed 60 Hz clock, warms five frames, holds fire and aims during the middle third. It counts actual WebGL calls, including shadow draws. Completion time includes a one-pixel synchronous readback and excludes display presentation. The subsequent input smoke check switches sides and weapons, places a turret, dashes, swings, pulses, pauses and restarts.

| Chromium 158 via SwiftShader, 640×360 viewport | High | Fast |
|---|---:|---:|
| Internal render size | 640×360 | 461×259 |
| Median draw calls | 84 | 58 |
| Median submitted triangles | 182,795 | 123,601 |
| Median JS submission | 6.1 ms | 5.1 ms |
| Median through readback | 865.0 ms | 371.1 ms |
| Slowest of 18 frames | 2,228.5 ms | 971.9 ms |

These are short software-rendered runs. Both fell well short of real-time rendering here. Fast renders fewer pixels, uses a cached 1024² sun shadow map, maintains moving contact shadows, and reduces enemy detail sooner. High uses a 2048² dynamic shadow map. Auto adjusts internal scale using measured frame intervals while keeping the HUD at display resolution. Fast and High are different quality settings. This comparison cannot establish hardware FPS, 1% lows, feature parity with a commercial game or a speedup over the classic software renderer.
