# Bloom design studio

Review characters, animation, lighting, effects and maps in the browser while an agent edits them live over MCP. It opens the shipped game's 16 characters and four maps, and hosts a new theme, **Ashen Vigil**: heavy armoured guardians of a gothic necropolis under an eclipsed sun. The theme's characters, heraldry and world are original to Bloom.

| Class | Role | Strike | Gun |
|---|---|---|---|
| **Warden** | Balanced; furnace bell and tower shield | Sweeping cleaver cut | Rotary slug cannon |
| **Sexton** | Slow and tough; gravestone back and shoulders | Glaive thrust | Burial mortar with a blast radius |
| **Vesper** | Fast and fragile; broken halo and buttresses | Long glaive thrust | Twin-barrel long gun |
| **Stoker** | Heavy brawler; boiler back and anvil shoulders | Powered fist | Rotary slug cannon |

```sh
npm ci
npm run design     # http://127.0.0.1:47936/design/
npm run test:design
```

Pick a class, a subject and a clip. **Roster** stands the classes side by side; **cast** and **map** show the shipped game. **Foes** lines up the enemies, or shows one of them in any attack or death. Drag to orbit, scroll to zoom and click a part to see its source and settings.

## Play

| | Tap | Hold | Mouse and keyboard | PlayStation pad |
|---|---|---|---|---|
| Move, look | | | WASD, mouse | Left stick, right stick |
| Strike | Combo | Heavy (1 coal) | E | □ |
| Ring | Holds whoever stands in it | Bursts it (2 coals) | F | ○ |
| Special | Different for each class | Its great form (1 coal) | Q | △ |
| Dash | Dash | Sprint | Space | × |
| Parry | Parry | | R | L1 |
| Fire, aim | | | Left click, right click | R2, L2 |
| Pause | | | Esc | Options |

Look speed and vertical inversion follow the main game's settings.

- **One night, seven lamps, then an end.** Clear the dead, silence the singers, hold the great door until it shuts, break the bearers, execute three ringers in any order, kill the pack mother and bring down the Prior. Each stage has its own place, and a walk between them that nobody attacks. Pick an upgrade after each stage. Win for a rank of S, A, B or C.
- **Something is knocking under the floor.** [design.md](design.md) says what, along with the secrets, so leave it closed if you would rather find out by playing.
- **After one win** the menu offers a harder second night, five modifiers and one night a day that is the same for everyone. Steady and Longer warnings make any night easier and are always there. Three goals for each class are listed before the run. A win offers the Second Watch as the next night, and a class goal you have met can be pressed in the menu to wear its trim. After two falls to the Prior, one press turns Steady on.
- **The hall fights too.** Pillars crack and fall, censers swing, grooves in the floor burn on a beat and the bell staggers everyone near it, you excepted. Whatever is about to land is marked in red on the floor. [MAP.md](MAP.md) has the plan.
- **Bodies take each blow where it lands.** They buckle, fall, get up, lose an arm or crawl on without a leg.
- **Executions keep you alive.** Parries, dashes into stone and heavy blows leave an enemy glowing gold. Strike it to execute it: nothing can interrupt you, and it mends your armour. Which of the four you see depends on the enemy and where it stands, and the camera swings round so you can see both of you. Blades part a body along the line of the stroke. The camera takes one seat, side on, and keeps it until the blow is over.
- **Read the glint.** Gold can be parried. Red cannot, so dash clear. A bolt met with a parry flies back.
- **Strikes** run cut, backhand, whirl. Keep the button down and the blow is drawn back; let go when the ring round the crosshair turns gold. With a coal it is a heavy cleave, without one a plain one that still breaks shields.
- **The gun** heats up and locks. Every cut that lands cools it.
- **Each class saves something up.** The Warden's cuts build momentum, four marks under the strike counter; hold strike to spend it. The Vesper's shot grows while fire is held, shown as a ring round the sight. Tap instead, and tap again as the closing ring meets the sight, for a shot that hits harder. A thrust that lands loads a big shot. The Stoker's gun runs hot past the mark on its heat bar, and a strike then lets the heat go as fire. The Sexton's shells stick, and the glaive sets them off.
- **Dash and parry answer at once.** They cut short a blow that has landed and drop any strike still waiting.
- **Coals** pay for every hold but the sprint. The furnace holds four. Kills, parries, executions and well timed dashes make them, and kills made with a hold pay half.
- **The ring** lies on the floor for four and a half seconds and chains the feet of whoever is in it, a brute for less. Held bodies take more from a heavy blow, and a warder held there cannot turn his shield. Hold the button and it bursts.
- **Specials.** Warden: throw the cleaver on its chain and drag them in, or swing it right round. Sexton: knock everyone near flat, or raise a line of headstones. Vesper: cut and leap back with the gun loaded, or come down on one from the air. Stoker: throw one enemy through the rest, or open the furnace door on them.
- **Taps act on the press** and grow into their hold. Dash or parry drops a charge at once and keeps the coal.
- **The dash** passes through blows and throws light enemies into each other and into stone. Dash at the last instant and time slows for a moment and the dash comes straight back. Dashing over and over at nothing wears it out.
- **The enemy takes turns and learns.** Lean on one habit and it says so, then sends whatever beats it. They circle, flank, hide behind stone and break off when a fight goes badly; the last two come to you.
- **Marks at the edge of the screen** point at what you cannot see: gold and red for blows on their way, red for fire about to rise, white for somebody closing in, blue for the side the gates are about to open on, small amber for a body that has gone down.
- **Bodies are solid.** Light enemies give way when you walk into them; a bearer stops you.
- **Speed and weight** are tuned with `gait.run` (metres per second) and `combat.tempo` (how fast strikes play).
- **Impact frames** ink the whole picture for a moment on the greatest blows, at least 1.05 seconds apart: brutes, ringers, the Prior, three at once and the last of a group. Smaller blows get the strokes alone. Comfort mode in the main menu's settings keeps only faint strokes and a ring, turns sudden lights down to a third and leaves the camera still during executions.
- **A lost stage can be tried again** with every upgrade kept, for a lower rank.

The rules have no rendering and are covered by tests: `play.js` is the player, `foes.js` the enemies and who may attack, `squad.js` where each of them stands, `react.js` what a blow does to a body that survives it, `campaign.js` the night and its story, `run.js` the upgrades and rank, `arena.js` the hall's own moving parts, `moves.js` the ring, the specials and the coals. An upgrade can change any slot: `play.moves.on('ring.hold', move => {})` runs as that move lands and `play.moves.tune('special.tap', { wait, power, size, cost })` changes it. Slots are `dash attack ring special gun parry`, each with `tap` and `hold`. In `duel.mjs`, `NOT=ring,burst` plays without those moves, and `only-ring`, `only-heavy`, `only-special` and `only-great` play with one. `node tools/duel.mjs [bot] [runs] [class] [stage]` plays whole runs with bots and prints how often and how fast they win. Run it after changing damage, timings or clips. `node tools/siege.mjs [seeds] [style] [stage]` stands a player in awkward places and counts what would feel unfair: blows from out of view without warning, enemies stuck or queueing, and dull stretches. `node tools/squad.mjs` times the squad and draws its paths.

Three checks need a browser. `node tools/flash.cjs` plays real fights and measures how much the picture flashes, with comfort mode off and on. `node tools/shell.cjs` checks that switching class builds no shader in the fight, that a lost stage can be tried again and that pulling the controller out pauses. `node tools/view.cjs` plays many minutes of fights in one or two and measures how much of the picture stone and the suit take up, and how smoothly the camera keeps its distance.

## Connect an agent

The repository's `.mcp.json` registers the server for Claude Code. Elsewhere, run `claude mcp add bloom-design -- node design/mcp.mjs` from the repository root. Keep `npm run design` running and the page open; set `STUDIO_PORT` for both if the port is taken.

| Tool | Use |
|---|---|
| `status` | What the user is viewing, browser errors and recent changes |
| `inspect` | Part, joint, position, settings and source at a point, or at the user's last click |
| `select_class` | Put a class on screen; settings can also be read or changed for a class that is not |
| `list_settings`, `change_settings`, `undo` | Validated live edits, saved to `vigil.json` |
| `view`, `screenshot`, `contact_sheet` | Set the view, capture it, or capture a whole clip as labelled frames |
| `measure_clip`, `measure_model` | Events, foot slide, blade speed and reach, joint steps, armour overlapping armour, sizes and triangles |
| `drive` | Play the current class for a set time and report the outcome |
| `rebuild_blood` | Compile edited `.blood` files, poses and forge; returns compiler errors |

`rebuild_blood` needs the Blood compiler on `PATH`. If yours lives elsewhere, export `BLOOD`, `BLOOD_CC`, `BLOOD_WASM_LD` or `BLOODSHOT_ROOT` in `.toolchain/env.sh`, which git ignores and the tool loads.

Settings apply at once. Saved JavaScript, CSS and rebuilt Wasm reload the page and keep the view.

## Maps

[afterglow/maps.js](../afterglow/maps.js) holds one map for each world: four decks for the main game and the necropolis. Edit a map and the open page reloads with new scenery, collisions, enemy routes, sparks, camera limits and minimap. `npm test` rejects a map that blocks the start or seals off part of the floor. Station 07's scenery is modelled around its own ten pieces, so move or resize those rather than adding more.

## What runs where

- **Blood and Bloodshot** (`afterglow/studio/vigil.blood`): every class pose, including the light strikes, cleave, whirl, parry, four executions, the dash, the furnace burst and the kneeling that ends the night, using Bloodshot's easing code. Hands are posed on the chest and carried by it: hips lead a strike, the chest follows, the hand comes last and the gun arm swings back to pay for it. No weapon can dip below the floor.
- **The forge, in Blood** (`forge/`): every armour part, weapon, enemy and piece of the world is sculpted as a distance field and meshed by Bloodshot's brick mesher. Vertices are moved onto the true surface, and contact shading and edge wear are baked in. The same solids answer how deep any point lies inside a part (`clash.js`), so tests fail if a limb or weapon sinks more than 5.5 cm into the armour. Workers cast a class in the browser in well under a second; colour changes cast nothing. The game does not cast at all: `node tools/cast.mjs` (a few seconds) writes every piece it needs to `casts/`, and workers only unpack them (`casts.js`). Run it after changing the forge, a class's parts or the scenery; a test fails until you do. If a pack is missing or older than the forge, the browser casts those pieces itself and keeps them in IndexedDB.
- **The squad, in Blood** (`hunt.blood`): fields of distance and danger over the hall, sight lines and each body's steering. `squad.js` gives out the roles.
- **Enemies, in Blood** (`kin.blood`, with `hurt.blood` for how they buckle, step and get up): gaits, attacks, hit reactions, falling bodies and cuts through any plane, with one draw call for each kind. `horde.js` sews the sculpted parts together.
- **Fine grain, in Blood** (`forge/grain.blood`): eight seamless sheets of tool marks, pores, cracks, scratches, weave and paving, made once at load by the forge's workers and shared by every surface through `surface.js`.
- **The light of the hall, in Blood** (`bake/rays.blood`): Bloodshot's ray tree follows light from the sky, the sun and every lamp through the real castings, ahead of time. `light.bin` keeps what each source sends to each point of a grid, and `glow.js` adds them up on every frame by how brightly each burns, for stone, suit, enemies and mist alike. After moving scenery or a lamp, run `sh design/bake/build.sh` and `node tools/light.mjs` (about a minute); a test fails until you do.
- **Impact frames, in Blood** (`impact.blood`): the beat, ink strokes and flash limits, and the webs of cracks that heavy blows leave in the paving. `impact.js` runs it, `lens.js` draws the ink and `cinders.js` the cracks.
- **Combat, in Blood**: `crowd` keeps the vigil's bodies apart and out of stone, and `embers` moves sparks and smoke with Bloodshot's drag and contact code. Blows reach the camera through the same Bloodshot carriage as the other worlds.
- **Light from blows**: `ignite()` in `flares.js` is a sudden light and `keepLit()` one for this frame. The eight brightest reach every surface, body, haze and puff of smoke. They share a budget, and comfort mode turns them far down. Blood also reports the six brightest beds of embers, which light the floor.
- **Sound**: `createSound(context)` can play into an `OfflineAudioContext`, so the mix can be measured without speakers.
- **JavaScript**: the rig (`warden.js`), materials (`surface.js`), scenery and sky (`world.js`), what the story moves in it (`story.js`), what the crosshair is on (`aim.js`), where the camera may hang and which pillars stand aside for it (`lookout.js`), post effects (`lens.js`), effects (`vfx.js`, `cinders.js`), the brief lights they throw (`flares.js`), smoke that fades against stone (`smoke.js`), sound (`sound.js`), the game's rigs and maps (`library.js`), the rules listed under Play, rendering and the page. Bloodshot's own film renderer is native, so the browser draws with Three.js.

Poses and combat effects depend only on clip time, so a scrubbed frame matches the played one. The server listens on loopback only and refuses other hosts and origins.

`vigil.json` holds each class's settings plus the light, effects and world they share. Kits are interchangeable: any class can take any helm, back piece, shoulders, weapon or gun.

## Limits

- When frames run late, `pace.js` lowers the drawing resolution in small steps, so a high-density display may look softer in play than in a still. It rises again between fights.
- The first visit in a browser builds about 65 shaders. The menu works meanwhile, over a picture of the class from `posters/`. Take those again with `node tools/poster.cjs` when the look changes.
- Game characters and maps are for review: inspect names their source file, but they have no live sliders except lighting. They appear without the game's baked light, colour grade and post effects.

## In the game

`game.html` and `game.js` are the player's version of the play view, served at `/vigil` by the game's own server and opened from its menu. It reads `vigil.json`, so a change saved in the studio shows up on the next load. `controls.js` and `hud.js` are shared with the studio. New browser modules must also be added to the `vigil` list in [site.js](../site.js); a server test follows the imports and fails if one is missing.
