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

To review a weapon, zombie or location, run `npm run design` and open
[Breakwater in the design studio](http://127.0.0.1:47936/design/?game=breakwater).
[Studio instructions](../design/README.md#breakwater) cover animation controls,
playtesting and feedback pinned to individual frames.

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
| Belt tool, cycle tool or gunsmith choice | L1, D-pad right | Q, G |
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

![Picket at its rack, the handling and firepower selections, and a fully fitted Picket.](frames/armoury.jpg)

Hold **F** or **R1** at the Picket rack beside the Generator Hall gate in
Signal Yard. The rifle costs 750 salvage. Tap fire for a three-round burst.
The third round leaves 133 ms after the first. Press **I** or **Create**
to inspect the rear magazine, selector, sights and action.

Face a gunsmith bench on the yard’s east wall. **G** or **D-pad right**
cycles its five choices. **Hold F or R1** for a quarter second to install
the selected fitting on the gun in your hands. Neither bench needs power
or a paid door. Release the buy button before changing your selection.
**Tab** or **D-pad down** opens the log, including your loadout.

| Bench | Fitting | Salvage | Effect on the Picket |
|---|---|---:|---|
| Handling | Extended mags | 500 | Loads 45 rounds instead of 30. Roll Call holds 57 instead of 42. |
| Handling | Fast reload | 500 | Cuts reload time by 30%. |
| Handling | Bandolier | 450 | Raises reserve from 180 to 270 and fills it. |
| Handling | Quickdraw | 400 | Reaches full aim two ticks sooner, from 133 to 100 ms. |
| Handling | Light stock | 550 | Moves 25% faster while aiming. |
| Firepower | Rapid fire | 750 | Cycles 25% faster and chains bursts while the trigger is held. |
| Firepower | Muzzle brake | 500 | Reduces recoil by 40%. |
| Firepower | Match barrel | 650 | Narrows spread by 40%. |
| Firepower | Penetrator | 900 | Allows each shot to pass through one more target. |
| Firepower | Hollow points | 900 | Adds 30% headshot damage. |

With Extended mags and Rapid fire fitted, a held trigger fires 12 rounds in the first second.
Each fitting stays with that weapon through swaps and refits. Replacing
the weapon or starting a new run clears its fittings. Nine guns accept
Extended Mags and twelve accept Rapid Fire. The prompt explains any
incompatibility before you spend salvage.

At eight metres a single unmodified burst landed three 76-damage body
hits against a 212 HP round-five Hand in all 12 test seeds. On a 428 HP
round-thirteen Hand at nine metres the median time from first shot to
kill was 0.45 s stock and 0.37 s with those two fittings. These are controlled
body shots with the sights already up.

![Two earlier first-person inspections of the Picket and Keeper’s Revolver.](frames/picket.jpg)

The left column shows `ca5ca75`. On the right, the magazine sits behind
the Picket's trigger and its extension moves with it during reload. The
selector changes position with Rapid Fire. On the revolver, look for the
front blade, barrel rib and the fingers curling around the grip. Contact
tests measure firing-hand points against the Bloodshot surfaces of the
Picket, revolver and Signal .45 to a 3 mm tolerance. The supporting hand
has separate grips for the four removable feeds and the Riveter’s extended box. A regression test
tracks the wrist, index finger and thumb relative to each moving box.

## Hands, weapons and movement

![The Picket on inspection and reload, Signal .45, Stitcher and Riveter reloads, then the Picket held close at a wall.](frames/handling.jpg)

The Picket and Stitcher charge on an empty reload. A partial reload skips
that stroke. If firing interrupts a reload, the barrel returns to the firing
line immediately. The support hand uncurls from its previous grip as it
travels back. Sprint, inspection and reloading move the trigger finger
outside the guard. At a wall the keeper turns the lowered gun across the
chest. The barrel and the support hand have separate clearance checks.
Aiming and firing take priority.

![A runner falls beside the winch. The keeper turns and sprints, then faces a close charge in a second run.](frames/contact.jpg)

The top two rows show the shoulder camera following a burst and a sprint
past the winch. The bottom row shows a separate round-seven charge from
the first-person camera, 14 frames apart at 60 Hz.

The keeper’s feet follow the same distance clock as the footstep sounds.
A planted boot holds a world position while the heel and toe roll. On a
turn the hips lead and the shoulders and gun follow with different delays.
The biped enemies sample the slope under each boot. They reach from the
shoulder and let the wrists trail the elbows. The simulation still decides
where a hit lands and when the body falls. Repeated hits used to fold a
runner so far that aiming at the visible head could miss. The torso now
absorbs the excess bend before the final skull alignment, which runs after
foot placement. The pose test compares the skull matrix sent to the GPU
with the aim point in the rules over 40 seconds each in rounds 2, 6 and 9.
Over 63,395 samples the worst separation fell from 77 cm to 6 cm. The
test excludes entry animations, knockdowns, newly created enemies and
the floating Buoy.

At point-blank range the attacker braces over its feet and finishes the
blow with its arms. This keeps the face out of the camera during a lunge.
In three stationary round-nine tests the closest biped head centre was
0.51 m from the player's eye. The Diver keeps her own hose-constrained
stance. The regression also checks that the attacks can still hurt the
player.

Bloodshot casts are baked offline with 48 occlusion rays per vertex and
signed curvature. The hand shader also uses thickness and live contact
shadows. A small local reflection map responds to lamps, shelter, doors and
boards. It approximates nearby geometry and omits moving silhouettes.
If a model pack is stale, incomplete or corrupt, the game recasts the
missing pieces in workers. Recovery takes longer and uses local shading
in place of the offline bake.

A small turn past the corner of a building used to make the renderer
switch dozens of objects between detail levels on alternating frames.
It now keeps the previous choice until enough space is available to
restore detail. Nearby walls recover immediately.

The X reticle opens with spread. The Lookout’s etched sight replaces the
X at full aim. Health, the maximum, recent damage and recovery are visible
beside the round counter. Blood settings affect wounds, airborne spray,
hands and ground marks. One full impact emits at most 14 small droplets
and one short mist puff. Multiple hits can overlap.

## What changed in play

![Earlier build on the left and the first movement revision on the right. Draw, reload and first runner.](frames/yard.jpg)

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

### Zombie visibility

A Crier can revive a Hand after the renderer has reused its old slot.
The first frame now starts from that Hand’s fallen pose if it is still
nearby, or from a grounded pose at the revival point. An interrupted
attack also gives the fall its own timer. The renderer checks each
skeleton before computing the crowd’s detail levels. It can use the
same living enemy’s last good pose for one frame.

The `visibility` browser check keeps two Hands in view and raises a
third between them. It counts pixels from each body in the scene
buffer, excluding shadows. On `4d164be`, all three counts dropped to
zero on the first frame of the rise and stayed there through frame 120.
The fixed build showed all three at every sample from the rise onward.

### Rendering and verification

These runs preceded the point-blank posture fix. They used headless
Chromium with Metal on the M5 Max at
1512 × 982 CSS pixels and device scale 2. Each crowd test starts round 13
with seed 11, waits for 24 live enemies, gives the renderer five seconds
to settle and samples 15 seconds. The simulated keeper moves. Enemy counts,
facing, shadow updates and the cost of each view vary between runs.

| Camera and scale | Live enemies | FPS | 95th percentile | Worst gap | Gaps over 34 ms |
|---|---:|---:|---:|---:|---:|
| First person, fixed 62% | 27–29 | 60.0 | 17.3 ms | 25 ms | 0 |
| First person, automatic | 26–28 | 59.9 | 18.6 ms | 53 ms | 1 |
| Third person, automatic | 4–28 | 57.5 | 17.4 ms | 83 ms | 6 |

The third-person sample had 27–28 enemies for five observations and four
at the last observation. The three crowd tests opened in 0.96–1.02 s.

A separate minute of first-person play averaged 59.4 FPS over the 3,271 frames after
warm-up. The 95th percentile was 17.5 ms. Five gaps exceeded 34 ms and
the longest was 83 ms. The worst-frame target remains open.

The fixed-scale run spent a median 2.7 ms per frame in JavaScript. In a
separate blocking pixel readback, the median was 15.2 ms. Before the last
round of crowd optimisations, two fixed-scale samples averaged 52.7 and
57.1 FPS. Automatic resolution can reduce the cost of the temporal buffers without
resizing the HUD or canvas. The 60 Hz browser limits the frame rates
these tests can demonstrate.

- The island alone peaked at 317,916 submitted triangles in 30 draws by day
  and 316,668 in 30 by night across 11 views, including weather, water and
  shadow passes. The earlier unculled map reached 3,284,344.
- A fixed group of 24 Hands used 312,503 triangles including shadows from
  the first frame. Replacing four with Netters used 417,174. The regression
  counts all 24 visible bodies and their submitted geometry for 45 frames.
  Other enemy mixes, close-ups and transitions can cost more.
- All eight cast packs and the baked light total 19,877,837 bytes. The light
  test checks the map and lamp signature, forge stamps and size limit.
- The patrol runs 36,000 steps in each camera mode. Each route covered
  3,759 m and 139 surfaces with zero unaccounted stops. It compares pushes
  against rasterised model triangles within 0.33 m. A player still needs to
  check visibility and readability on screen.
- At 3024 × 1964 the paired shutter check changed 65,578 moving body pixels
  and zero tagged first-person gun or protected centre pixels. Median
  additional time in the final film pass was 0.15 ms. The shared work to
  generate motion vectors and accumulate history is outside that comparison.
- The flash probe downsamples the WebGL canvas to 24 × 16 cells. It counts
  both directions of change in rolling seconds and checks saturated red
  separately. It excludes HTML overlays and is a regression tool, with no
  medical certification. Before the posture fix, a close attacker could
  fill the picture and trigger this check even with flash effects off.
  In the reruns, the standard Stitcher peaked at three transitions per
  rolling second and the fully fitted Picket at two. Comfort mode recorded
  zero for both over 60 seconds and for the Wreck Gun over 45 and 55 seconds
  on two seeds. All six recorded zero saturated-red transitions.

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
SIZE=1280x800 SCALE=1 QUERY='seed=11&share=.8' node breakwater/tools/drive.cjs visibility
node breakwater/tools/drive.cjs upgrades
QUERY='seed=11&share=.62' node breakwater/tools/drive.cjs load 10
QUERY=seed=11 node breakwater/tools/drive.cjs load 10
VIEW=1 QUERY=seed=11 node breakwater/tools/drive.cjs load 10
QUERY=seed=11 node breakwater/tools/drive.cjs play 60 .8
node breakwater/tools/flash.cjs 60
CALM=1 SEED=77 node breakwater/tools/flash.cjs 60
CALM=1 GUN=11 SEED=44 node breakwater/tools/flash.cjs 45
CALM=1 GUN=11 SEED=17 node breakwater/tools/flash.cjs 55
GUN=20 MODS=1023 SEED=22 node breakwater/tools/flash.cjs 60
CALM=1 GUN=20 MODS=1023 SEED=22 node breakwater/tools/flash.cjs 60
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
sh breakwater/blood/bake/build.sh          # build the lighting and surface baker
node breakwater/tools/cast.mjs             # recast and bake the packs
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
