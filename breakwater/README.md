# Breakwater

Play the WWII siege at `/breakwater` or use the WWII card in the lobby. Start in
the Signal Yard. The first Hand can sprint, so keep moving. Look for the
illuminated racks on the wall by Generator Hall. The Signal .45 costs 350
salvage. The Boathouse and Boat Rifle are on the west wall.

```sh
npm ci
npm start
```

Open the printed address and append `/breakwater`. The compiled Blood modules
and compressed models ship with the game. [BRIEF.md](BRIEF.md) defines the
quality bar. Its status table records an earlier build. [DESIGN.md](DESIGN.md)
has the weapon list, map, rules and shared memory layout.

## Controls

Pair a controller in the operating system’s Bluetooth settings or plug it in,
then press a button in the game. Settings → Controller shows the device and
lets you change buttons. A dropped active controller pauses the game. The
browser must expose the controller through the Gamepad API. Rumble also needs
browser and device support. Use localhost or HTTPS.

| Action | PlayStation layout | Keyboard and mouse |
|---|---|---|
| Move, look | Left stick, right stick | WASD, mouse |
| Sprint, slide or crouch, jump | L3, ○, × | Hold Shift, C, Space |
| Aim, fire | L2, R2 | Right click, left click |
| Reload, inspect, boathook | □, Share or Create, R3 | R, I, V |
| Switch weapons | △ | Y or wheel, 1 and 2 for specific slots |
| Buy, open or mend | Hold R1 | Hold F |
| Belt tool, change tool | L1, D-pad right | Q, G |
| Call the tide during slack water | Hold △ | Hold X |
| Change camera, torch | D-pad up, D-pad left | T, L |
| Log and map, pause | D-pad down, Options | Tab, Esc |

Settings → Keyboard & mouse and Settings → Controller swap conflicting
bindings. The pad inherits the lobby profile until you edit it here. The
island logbook saves local layouts. Comfort mode disables motion blur, shake,
weapon bob, sprint zoom and flash effects while preserving the individual
settings. The default shutter spans 0.42 of a frame at full strength and
shortens during aim. Cuts and long stalls reset the history.

## Fit out a Picket

![The Picket rack by Generator Hall and the two gunsmith benches with both fittings installed.](frames/bench.jpg)

Hold **F** or **R1** at the Picket rack beside the Generator Hall gate in
Signal Yard. The rifle costs 750 salvage. Tap fire for a three-round burst.
The third round leaves 133 ms after the first. Press **I** or **Create**
to inspect the rear magazine, selector, sights and action.

Face the two gunsmith signs on the east wall of the starting yard. Keep
the Picket in hand and aim at the fitting you want. Each takes a quarter
second to install. Neither bench needs power or a paid door.

| Fitting | Salvage | Effect on the Picket |
|---|---:|---|
| Extended Mags | 500 | Loads 45 rounds instead of 30. Roll Call holds 57 instead of 42. |
| Rapid Fire | 750 | Cycles 25% faster and chains bursts while the trigger is held. |

With both fitted, a held trigger fires 12 rounds in the first second.
Each fitting stays with that weapon through swaps and refits. Replacing
the weapon or starting a new run clears its fittings. Nine guns accept
Extended Mags and twelve accept Rapid Fire. The prompt explains any
incompatibility before you spend salvage.

At eight metres a single unmodified burst landed three 76-damage body
hits against a 212 HP round-five Hand in all 12 test seeds. On a 428 HP
round-thirteen Hand at nine metres the median time from first shot to
kill was 0.45 s stock and 0.37 s with both fittings. These are controlled
body shots with the sights already up.

![Earlier and current first-person inspections of the Picket and Keeper’s Revolver.](frames/picket.jpg)

The left column shows `ca5ca75`. On the right, the magazine sits behind
the Picket's trigger and its extension moves with it during reload. The
selector changes position with Rapid Fire. On the revolver, look for the
front blade, barrel rib and the fingers curling around the grip. Contact
tests measure firing-hand points against the Bloodshot surfaces of the
Picket, revolver and Signal .45 to a 3 mm tolerance. The supporting hand
has visual checks only.

## What changed in play

![Earlier build on the left and current work on the right. Draw, reload and first runner.](frames/yard.jpg)

The first two pairs show the revolver at rest and on the 25th reload frame.
The bottom pair follows the first Hand. At 3.88 seconds from a direct round
start on seed 11 it was 15.65 m away at 1.33 m/s in the earlier build and
4.31 m away at 6.67 m/s in the new one. With eight seeds and a stationary
keeper, the first warning averaged 4.03 seconds, down from 14.13. The normal
opening also has a four-second preparation period. A Hand gives 0.60 s of
warning before a strike.

![Impact beside the signal mast before and after correcting the contact with the ledge.](frames/mast.jpg)

The top row shows a bug found during this pass. The mast base could lift a
joint through solid stone and launch the body. The bottom row replays the
same Stitcher burst after the fix. Peak hip height in the captured trace
fell from 7.79 m to 0.66 m at 60 Hz. Hands or feet reached the ground within
one second at 30, 60 and 90 Hz. The regression covers both rapid headshots
and a rifle hit.

![The same fatal hit after 17, 200 and 500 milliseconds. Earlier fall above, quicker collapse below.](frames/fall.jpg)

The Hand above is walking at 2 m/s in Signal Yard. Half a second after the
chest hit its shoulders were 1.05 m above the ground in `ca5ca75` and
0.15 m in the new replay. The solver now applies full gravity, folds
unsupported limbs on impact and lets the body settle on the surface.
Across 832 scripted grounded deaths covering eight kinds, 13 seeds and
eight impact patterns, the median torso collapse took 0.30 s, down from
0.70 s. The 95th percentile fell from 1.33 s to 0.52 s.

The [first-person dusk](frames/first.jpg) and [over-the-shoulder night](frames/shoulder.jpg)
sheets approach the same four objects with the power off and 500 salvage.
The Boathouse and Boat Rifle show the shortfall, the Capstan names its
missing drum, and the Signal .45 is affordable. Columns show the approach
from 15 m, 6 m and within purchase range. The camera draws in automatically
where a wall leaves too little space for the shoulder view.

### Response

Same input trace in the starting yard, compared with commit `eb216f4` on
an Apple M5 Max. Both runs reported a one-minute system load of 2.66.
Times are 60 Hz simulation steps rounded to milliseconds. The camera checks
use both first person and the shoulder view. Device and display delays are
outside these measurements.

| Measure | Earlier | Current |
|---|---:|---:|
| Sprint speed | 6.4 m/s | 8.4 m/s |
| Reach 95% sprint | 150 ms | 67 ms |
| Redirect velocity through 90° | 217 ms | 67 ms |
| Extra travel into a corner | 0.61 m | 0.15 m |
| Stop from a sprint | 250 ms | 67 ms |
| Revolver aim in / out | 150 / 150 ms | 117 / 83 ms |
| Camera reaches 95% of aim zoom / return | 300 / 300 ms | 117 / 83 ms |
| Sprint to aimed | 183 ms | 117 ms |
| First shot with sprint still held | No shot within 500 ms | 17 ms |

At default sensitivity a full right-stick turn covers 90° in 15 steps
(250 ms). The 67 ms corner result measures movement after a heading
change. The trigger can interrupt a sprint, slide, inspection or reload.
Partially loaded rounds stay loaded. Weapon weight changes sight and
recovery time. The Lookout has a 2.15× sight. Each weapon keeps its own cooldown when the player changes slots.

### Rendering and verification

Headless Chromium on the same Mac, Metal, 1512 × 982 CSS pixels at device
scale 2. Both first-person crowd runs used seed 11 and a fixed 62% internal
render scale on each axis. The one-minute system load was 4 at the end of
both samples. Each test waits for at least 24 enemies, allows five seconds
to settle and samples another 15 seconds. The simulated player moves and
the fights diverge, so the two scenes differ.

| Browser measure | Earlier | Current |
|---|---:|---:|
| Live enemies across six observations | 23–29 | 26–29 |
| Frames per second | 60 | 60 |
| Frame gap at the 95th percentile | 17.9 ms | 18.2 ms |
| Worst frame gap | 19 ms | 19 ms |
| Frame gaps over 34 ms | 0 | 0 |
| JavaScript time, median | 2.3 ms | 2.8 ms |
| Separate blocking pixel readback, median | 19.0 ms | 12.7 ms |
| Triangles at final observation, whole frame | 4,062,909 | 467,822 |

In the third-person check with automatic resolution, the six enemy counts
were 19, 23, 27, 28, 27 and 4. At load 4 the game averaged 60 FPS with a
17.8 ms 95th percentile and a 19 ms worst gap. The final render scale
was 57%. Warm openings took about a second. Some cold runs during
development took over four seconds on a busy machine.

In a separate minute of play at load 4, the 3,300 frames after the first
five seconds averaged 59.9 FPS. Two gaps exceeded 34 ms, with a worst gap
of 50 ms. The brief’s worst-frame target remains open. An earlier run
during the graphics changes dropped to 48.2 FPS at fixed scale. The final
shader uses separable weights and exact depth reads. Automatic detail can
also reduce the cost of reconstructing high-density frames without resizing
the canvas or HUD. Results will vary by encounter, GPU and refresh rate.

- The island alone peaked at 338,813 submitted triangles in 30 draws by day
  and 318,214 in 29 by night across 11 views, including weather, water and
  shadow passes. Before culling, the same map exercise reached 3,284,344.
  A separate synthetic 24-Hand crowd reached 392,163 triangles including
  shadows. These are samples. Close groups and different mixes can cost more.
- All eight cast packs and the baked light total 19,754,792 bytes. The light
  test checks the map and lamp signature, forge stamps and size limit.
- The patrol runs 36,000 steps in each camera mode. Each route covered
  3,759 m and 139 surfaces with zero unaccounted stops. It compares pushes
  against rasterised model triangles within 0.33 m. A player still needs to
  check visibility and readability on screen.
- At 3024 × 1964 the paired shutter check changed 65,036 moving body pixels
  and zero tagged first-person gun or protected centre pixels. Median
  additional time in the final film pass was 0.25 ms. The shared work to
  generate motion vectors and accumulate history is outside that comparison.
- The flash probe downsamples the WebGL canvas to 24 × 16 cells. It counts
  both directions of change in rolling seconds and checks saturated red
  separately. It excludes HTML overlays and is a regression tool, with no
  medical certification. In separate 60-second runs, the standard Stitcher
  and fully fitted Picket each peaked at two transitions per rolling second.
  Comfort mode recorded zero for both over 60 seconds and for the Wreck
  Gun over 45 seconds. All five recorded zero saturated-red transitions.

## Reproduce the checks

Run from the repository root. Browser tools need Playwright and a compatible
Chromium. Set `PLAYWRIGHT` to the package folder and `CHROMIUM` to the browser
executable if they are installed elsewhere. `OUT` keeps screenshots.

```sh
npm run test:breakwater
npm test
npm run test:design
npm run build
node breakwater/tools/response.mjs           # optional argument is another checkout
node breakwater/tools/falls.mjs              # optional argument is an earlier dead.wasm
node breakwater/tools/drive.cjs shell
node breakwater/tools/drive.cjs feel
node breakwater/tools/drive.cjs upgrades
QUERY='seed=11&share=.62' node breakwater/tools/drive.cjs load 10
VIEW=1 QUERY=seed=11 node breakwater/tools/drive.cjs load 10
QUERY=seed=11 node breakwater/tools/drive.cjs play 60 .8
node breakwater/tools/flash.cjs 60
CALM=1 SEED=77 node breakwater/tools/flash.cjs 60
CALM=1 GUN=11 SEED=44 node breakwater/tools/flash.cjs 45
GUN=20 MODS=3 SEED=22 node breakwater/tools/flash.cjs 60
CALM=1 GUN=20 MODS=3 SEED=22 node breakwater/tools/flash.cjs 60
node breakwater/tools/late.mjs 13 --wave
node breakwater/tools/late.mjs 13 --wave --fitted
ROUND=1 POWER=0 node breakwater/tools/place.mjs /tmp/yard
ROUND=15 POWER=0 node breakwater/tools/place.mjs /tmp/night
node breakwater/tools/see.mjs /tmp/doors dusk 'door79,gun rifle,bench capstan,gun signal'
```

The wave comparison uses controlled weapons and restored health. It cannot
establish the share of late kills in human play. Still needed are a
first-time visitor buying the first door and gun, a physical controller
session including rumble, listening tests, a complete frame review of every
action and death on every surface, and an independent flash assessment.

## Building the game

`main.js` samples input, advances Blood's `watch.tick` at 60 Hz and draws
interpolated enemies plus a collision-checked estimate of the local position.
Only `blood/watch` owns the gameplay rules. The presentation modules pose the
hands and bodies, simulate spray and water, synthesise sounds and draw.
Bloodshot provides the sculpting and light-tracing tools. See the
[toolchain notes](../afterglow/README.md) for Blood 0.0.23, a wasm-capable
Clang, wasm-ld and the Bloodshot checkout.

```sh
. .toolchain/env.sh
node breakwater/tools/abi.mjs              # after abi.js changes
sh breakwater/build.sh                     # rebuild all modules
node breakwater/tools/cast.mjs             # all packs after a forge change
sh breakwater/blood/bake/build.sh          # when updating the light tracer
node breakwater/tools/light.mjs 512 6      # after changing the map or lamps
python3 breakwater/tools/compact.py        # offline gzip pass with zopfli 0.4.3
```

For iteration, `sh breakwater/build.sh watch` builds one module. Changes to
`blood/dead/frame.blood` need both `watch` and `dead`. Regenerate all castings
after changing the forge. The optional compression tool checks exact
decompression before replacing a file. A fresh cast may need this step to
meet the download budget.

Declare lights during startup, route short lights through `view/flares.js`,
request whole-picture changes from `view/flash.js` and tag held materials with
`inHand`. On localhost, use `?go&seed=11&debug` to play immediately with timing
information. `bw.ask(3, 10)` starts round 10 and `bw.ask(4, 5000)` gives salvage.
