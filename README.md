# Bloom Afterglow

Choose a world and hold out for five waves. Scavenge scrap to upgrade your weapons or build defenses. A wall can stop a charge, give you a ledge to climb or launch you into a diving strike.

![Bloom’s world selection, character preview and player menu](art/lobby.webp)

| Afterglow · Coastal | Crownfall · Medieval |
|---|---|
| ![Rescue ranger at Station 07](art/afterglow.webp) | ![Armored defender at Highkeep beside a working windmill](art/crownfall.webp) |
| **Breakwater · WWII** | **Vesper · Far future** |
| ![Patrol floatplane over Outpost 44](art/breakwater.webp) | ![The star forge and crystal islands below a ringed planet](art/vesper.webp) |

Each world changes the buildings, skyline, lighting, character gear, enemies, weapons, defenses and map. Each has its own map, set in [afterglow/maps.js](afterglow/maps.js). Switch worlds in the lobby; switching while paused ends the run after a warning. The first visit builds the lighting and equipment. Later visits reuse them. Hit volumes and combat rules stay the same.

## Play

Use Node.js 22 or later and a browser with WebGL 2 and module workers. The two compiled Blood modules are included. No WAD, compiler, native renderer or online asset service is needed for Afterglow.

```sh
npm ci
npm start
```

Open [localhost](http://127.0.0.1:47935/), choose a world and select **Play solo**. Drag to turn or use the arrow keys if pointer capture is blocked. Touch controls work best in landscape. Pause with **P**, **Escape** or the controller’s Menu button.

**Sign in** creates or selects a local callsign. Guest and up to eight profiles each keep their best score, world, settings and bindings in this browser. Anyone with access to the browser can select them. No credentials or account server are involved. If browser storage is disabled you can still play for the current session. Switch profiles in the lobby or after a run.

**Settings** controls graphics quality, target frame rate, frame limit, weather, field of view, motion blur, sound and comfort. Auto aims for the display refresh rate by default. High favors detail and Fast uses 72% resolution on each axis. **F3** shows delivered FPS, mean and 95th-percentile frame time, resolution, draw calls and triangles. Reduce motion turns off camera impulses, action trails, shutter blur and rumble.

For a **single-file offline build**, run `npm run build:offline` after installing dependencies. Open `dist/Bloom-Momentum.html` directly in a current desktop Chromium browser. It contains the station, equipment, Three.js, the workers and both Blood modules. The offline build includes only Afterglow. It needs WebGL 2, import maps, Blob workers and gzip decompression streams.

### Keyboard and mouse

Open **Controls** and select an action to rebind it. Press the new key or Escape to cancel. Assigning an occupied key exchanges the two actions. HUD prompts follow your bindings.

| Action | Default controls |
|---|---|
| Move, sprint, jump | WASD, Shift, Space |
| Vault a barricade or climb a ledge | H near the lip, or hold forward and jump to catch a tall stack |
| Crouch or slide while running | C |
| Dash in the movement direction | X |
| Kick away from a wall | Space while airborne against it or just after dashing into it |
| Dive with the rescue axe | E while airborne with clearance |
| Fire, aim, swap shoulder | Left click or F, right click or Z, V |
| Primary, scatter, piercing | 1, 2, 3 or cycle with Y or the wheel |
| Reload, upgrade equipped weapon | R, U |
| Swing rescue axe or salvage a nearby build | E |
| Pulse within seven metres | Q |
| Preview wall or sentry | Hold B or T, release to place or aim to cancel |
| Repair a damaged defense | Aim within 4.5 m and press G |
| Pause, performance counter | P or Esc, F3 |

**Try a wall kick.** Tap B to put a barricade in front of you. Dash into it with X. When the kick prompt appears, tap Space while holding A or D to spring away at an angle. Press E near the top of the jump. The strike hits exposed enemies within four metres. Height adds power, distance reduces it and cover stops it. You can also ram an infected into cover by dashing or sliding.

![A diving strike beside an impact-marked barricade](art/momentum.webp)

### Bluetooth and USB controllers

1. Pair the pad in your device’s Bluetooth settings or connect it by USB. The game reads standard-layout pads through the [browser Gamepad API](https://developer.mozilla.org/en-US/docs/Web/API/Gamepad_API/Using_the_Gamepad_API).
2. Return to Bloom, open **Controller** and press a face button. Use **Check connection** to rescan. If several pads are available, choose the active device. If gamepad access is blocked, try opening the game directly on localhost or HTTPS.
3. Select **Test input** to check both sticks and buttons. Press Menu or select **Done** to leave the test. Adjust button labels, aiming speed, stick speed and dead zone. **Test rumble** depends on the controller and browser.
4. In **Button layout**, select an action and press a new button. Menu cancels capture. The D-pad or left stick navigates the menus. A selects and B returns using the default ABXY labels. Gameplay remaps leave these menu controls available.

| Default button | Action |
|---|---|
| Menu | Play, pause, resume |
| Left stick, click | Move, sprint |
| Right stick, click | Look, melee or dive |
| LT, RT, View | Aim or cancel, fire, switch shoulder |
| LB, RB | Dash, pulse |
| A, B, X, Y | Jump or traverse, slide, reload, cycle weapon |
| D-pad left, right | Hold to preview a wall or sentry, release to build |
| D-pad up, down | Repair, upgrade |

Losing the active pad pauses play. Reconnect it or continue with another input. Release held controls before resuming.

### Field guide

Aim at an infected head to interrupt a lunge. Precision eliminations within four seconds build a bonus up to ×5. The third weapon can pierce three enemies. The reticle shows distance while aiming and warns when the muzzle is obstructed.

Eliminations give two scrap each. Walk over supplies to collect them. A wall costs five scrap, a sentry ten, and a weapon upgrade eight. Each weapon has three upgrades worth 25% of base damage each. Damaged walls and sentries cost up to three and six scrap respectively to repair. Dismantling returns scrap according to remaining durability. Use the six-second break between waves to reload and reposition.

Climb a supply stack to get a clear line of fire. Infected can lob spores at you on high ground. A yellow arrow points to the closest off-screen spore and turns red inside four metres. Move after it launches to dodge it.

Bloodshot traces each world during loading to capture bounced light and reflections. Its camera springs, two-bone solves, particle dynamics and mesh processing run inside the browser through Blood’s WebAssembly output. High adds directional sky lighting, contact shading, reflected scenery on wet tiles, light shafts and two-frame antialiasing. Both presets have a depth-tested shutter driven by camera and joint motion. Fast keeps the physically generated sky, bounced light and moving shadows at a lower render resolution. Auto adapts to frame times.

Afterglow is an original solo survival game with four settings, each on its own map. It uses no classic game data. The [classic player](http://127.0.0.1:47935/classic) and the original embed route `/play` still require your own shareware WAD.

[View the sentry in Squall](art/sentry.webp) · [Compare the previous lighting](https://github.com/teddyjfpender/bloom/blob/38b68c76f50364f31f134465c7126ad56fabc629/art/afterglow.webp)

## Development

```sh
npm test
npm run bench
npm run bench:rigs
npm run bench:studio
npm run build
```

The build stages the public files in `dist/site`. Use the included Caddyfile for the root, classic and embed routes. The local development server serves the same game modules directly from source. The existing deployment script targets the upstream author's domain and requires the classic WAD. It is unnecessary for local play.

The **WWII** card opens [Breakwater](breakwater/README.md) at `/breakwater`.
Try **Runs & campaign → The Seventh Voice** for four connected chapters,
or pick **Dead Letters** for a two-minute run with a modern refit. Open
**Armoury** to choose the weapon and **Controls** to see the bindings.
After a defeat, **Last moments** shows the attacks and where each enemy
entered. [Playtest it in the local studio](http://127.0.0.1:47936/design/?game=breakwater&subject=play&run=5&gun=26)
to save a frame with your feedback.

The **Dark future** card in the menu opens [Ashen Vigil](design/README.md) at `/vigil`: four armoured classes, its own melee and gun rules, and seven stages that end with a boss. It needs a mouse and keyboard or a controller, and is not part of the offline file.

Run `npm run design` to review Ashen Vigil and [Breakwater](design/README.md#breakwater) in the [design studio](design/README.md). Click a detail in Breakwater to save a frame and feedback for an agent.

Read the [renderer and performance notes](afterglow/README.md) for the Bloodshot source pin, rebuild instructions, design references, browser tests and benchmark limits.

---

# Classic Bloom

<div align="center">

<img src="art/logo.png" alt="BLOOM" width="424">

**DOOM's shareware episode, rewritten in [Blood](https://github.com/anomalyco/blood). The whole engine is 34 KB of WebAssembly.**

[**Classic upstream site**](https://bloom.vogel.dev)

<img src="art/play.gif" alt="A bot playing the first level: a shootout with two zombie soldiers, then an imp up close" width="640">

</div>

BLOOM is a DOOM engine written from scratch in one Blood file. It reads the original `doom1.wad` and plays all nine maps of the first episode, with the monsters, weapons, doors, lifts, secrets, automap, screen melt, sound effects and music.

| | Size |
|---|---|
| Engine, `doom.wasm` | 34,692 bytes (16,736 with Brotli) |
| Source, [`doom.blood`](doom.blood) | 2,359 lines |
| Page, [`index.html`](index.html) | 7.6 KB, no libraries |
| Levels, art and sounds, `doom1.wad` | 4.2 MB (1.4 MB with Brotli), unmodified |

## Controls

| | Keyboard and mouse | Touch |
|---|---|---|
| Move | WASD | Left thumb |
| Turn | Mouse or arrow keys | Right thumb |
| Fire | Click, F or Enter | Fire, or a quick tap |
| Open doors, press switches | Space or E | Use |
| Change weapon | 1 to 5 | Gun |
| Walk slowly | Shift | |
| Map | Tab or M | |

## Run it yourself

You need the shareware `doom1.wad`, version 1.9 (MD5 `f0cefca49926d00903cf57551d901abe`). It isn't in this repository. Put it beside `index.html`, then:

```sh
bun serve.js
```

Open http://127.0.0.1:47935/classic. The built `doom.wasm` is included, so you don't need Blood to play.

## Build it

`build.sh` needs [Blood](https://github.com/anomalyco/blood) 0.0.19, `wasm-ld`, Binaryen, Node and Brotli. On a Mac:

```sh
brew install lld@22 binaryen node brotli
./build.sh
```

Elsewhere, set `BLOOD_WASM_LD` to the path of your `wasm-ld`. `deploy.sh` is for my own server.

## How it works

The module has one export, `tick(state, keys, turn)`, and no imports. The page calls it 35 times a second. Each call moves the game on by one step, then leaves a 320×200 picture and 1/35 of a second of stereo sound in memory for the page to copy out.

- **Picture:** walls, floors and sprites are drawn in software from the WAD's own BSP tree, palette and light tables.
- **Music:** the score plays through a small FM synth modelled on the OPL2 chip, using the instruments in the WAD.
- **Page:** it only passes input in and copies pixels and samples out.

### Staying small

- **One struct holds the whole game.** The page gives it 12 MB of zeroed memory, so the engine needs no allocator. The most-used fields come first, where their offsets take fewer bytes.
- **Monsters, weapons and doors are tables.** Shared code reads them instead of each one having its own.
- **Bounds checks stay on.** Removing them saved only 56 bytes. A failed check stops the game but doesn't report which one failed, because that reporting code is stripped.
- **Binaryen has the last pass** over the compiler's output.

## Playing inside a post on X

Posting the link shows a card that plays the game in place. It uses X's player card tags, which point X at `/play`. X's frame blocks mouse capture, so there you turn by moving the pointer across the picture. The title screen and menu are skipped.

## What's different from the original

- Movement, combat and monsters are close to the original but not identical, so recorded demos won't play.
- There are no saves, pickup messages, cheats or Nightmare respawns.
- Only the shareware episode works.

A bot has finished the first map from start to exit. On all nine maps, the doors, lifts, switches and teleporters have been triggered without a crash, but maps two to nine haven't been played through from start to finish.

## License

[GPL-2.0](LICENSE), the same as the released DOOM source. DOOM and the contents of `doom1.wad` belong to id Software. This project isn't affiliated with or endorsed by them.
