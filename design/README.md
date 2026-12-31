# Bloom design studio

Use the local studio to review **Ashen Vigil** or **Breakwater** in a browser with an agent connected over MCP. The game switcher is in the header. Vigil opens by default.

```sh
npm ci
npm run design     # http://127.0.0.1:47936/design/
npm run test:design
```

## Breakwater

Open [Breakwater in the studio](http://127.0.0.1:47936/design/?game=breakwater) or select **Breakwater** in the header. The studio uses the game's Blood modules, baked models and materials. The URL keeps the current setup. Changes here stay in the preview.

- **Weapons** has 25 weapons, including six machines and six modern guns. Inspect [the Meridian reloading with Extended Mags and Rapid Fire](http://127.0.0.1:47936/design/?game=breakwater&subject=weapon&gun=23&mods=3&clip=reload&grip=held&time=0.68&playing=false). Switch between Model, Held and First person to check the grip and sight picture. Try [the Picket reloading](http://127.0.0.1:47936/design/?game=breakwater&subject=weapon&gun=20&grip=held&clip=reload&time=0.6&playing=false), then change its fittings or refit. Reload is disabled for weapons without reserve ammunition.
- **Zombies** has eight enemies with variant seeds, skeletons and wireframes. Choose [Accelerate](http://127.0.0.1:47936/design/?game=breakwater&subject=zombie&enemy=1&clip=accelerate&azimuth=85) to see the Slip start and brake, with speed and acceleration in the inspector. Try [the Hand falling](http://127.0.0.1:47936/design/?game=breakwater&subject=zombie&enemy=0&clip=fall&time=0.57&playing=false). The studio keeps the rise animation available for inspection. In play, a Crier sends a weakened runner through a marked entrance.
- **Island** visits ten locations and an overhead view of Outpost 44. Check the signs and architecture at dusk or night with the power and doors set independently.
- **Playtest** starts a silent, isolated game with the selected round, seed and equipment. Try [round seven with a fitted Meridian](http://127.0.0.1:47936/design/?game=breakwater&subject=play&gun=23&round=7&mods=3). Selecting a modern weapon switches the six matching racks. Setup changes restart the round. Press Play for keyboard or controller input, click the scene for mouse look and press Esc to return to the editor. Aim at a station and press I or Share to read its details. Press Esc once to close the panel and again to return to the editor. Saved player profiles and progress are kept separate.

The Playtest **Run** selector also opens the three short stories. Start at
wave one to choose a branch during play, or choose a later wave and route.
Try [the landing with a medical case](http://127.0.0.1:47936/design/?game=breakwater&subject=play&run=1&route=2&round=4&gun=22),
[the flooded relay](http://127.0.0.1:47936/design/?game=breakwater&subject=play&run=2&route=2&round=2&gun=23)
or [the Diver with Sightline](http://127.0.0.1:47936/design/?game=breakwater&subject=play&run=3&route=1&round=3&gun=24).
Playtest links store the run, route and starting wave.

Drag to orbit, scroll to zoom, press **F** to reset the camera and use **Space** to pause. Scrub a model's timeline or step by 1/60 s with **,** and **.**. Island and Playtest step forward only. Use the camera button for a PNG or the grid for a sheet of animation frames.

### Give feedback

1. Click a detail to freeze the view and identify its part and source where available. Choose **Add feedback**, or press **N** for a whole-frame note.
2. Choose **Save note** to keep the image, pin, time, camera, setup and measurements in this browser's IndexedDB. Notes are local to the studio address and browser profile. **Copy note** copies text and a view link. **Export** downloads JSON including the images.
3. Use **Reopen** to inspect the same setup on the latest build. Choose **Compare** to put the original capture and a new render side by side. Click the thumbnail to see the saved image. Playtest links restore the starting setup only. The playtest image captures the 3D scene without the HUD. Its note includes the tick, player and enemy positions and which enemy rows were submitted for drawing. Walls may still hide a submitted body.

Leave the studio tab open and focused for the agent. Ask it to read the feedback and inspect the marked frame. The agent can edit the indicated sources and rebuild Blood. For geometry or lighting changes, follow the [Breakwater rebuild instructions](../breakwater/README.md) to refresh the baked assets.

Run `node tools/breakwater-design.mjs` for a full browser check with a disposable Vigil document. It needs Playwright and Chromium. Set `PLAYWRIGHT` to the module path and `CHROMIUM` to the executable if necessary.

## Ashen Vigil

Vigil is a gothic necropolis under an eclipsed sun. The studio also opens the main game's 16 characters and four maps.

| Class | Role | Strike | Gun |
|---|---|---|---|
| **Warden** | Balanced; furnace bell and tower shield | Sweeping cleaver cut | Rotary slug cannon |
| **Sexton** | Slow and tough; gravestone back and shoulders | Glaive thrust | Burial mortar with a blast radius |
| **Vesper** | Fast and fragile, with a broken halo. Timed dodges that slow time repair 6 armour on a pilgrimage. | Long glaive thrust | Twin-barrel long gun |
| **Stoker** | Heavy brawler; boiler back and anvil shoulders | Powered fist | Rotary slug cannon |

Pick a class, a subject and a clip. **Roster** stands the classes side by side; **cast** and **map** show the shipped game. **Foes** lines up the enemies, or shows one of them in any attack or death. Drag to orbit, scroll to zoom and click a part to see its source and settings.

### Play

Open [The Last Coast](http://127.0.0.1:47936/vigil/war) to direct the fleet. Pick a front, then either fight through seven rooms of the minster or take an open field assignment. Both affect the same campaign in this browser. See the [field guide and host integration](COAST.md).

[Begin a pilgrimage](http://127.0.0.1:47936/vigil) or [compare three builds](http://127.0.0.1:47936/vigil/trials) on the studio server. With `npm start` use port 47935. Use the same browser and port to keep the register, scores and trial notes together.

**Pilgrimage** starts with a choice of three powers. Clear the room, then choose a door by its objective and promised boon. You get that boon when you finish the next room. The left door repairs 20 armour. The right door adds two enemies and fills the furnace on a clear. You can reroll the boons once per night. The rooms and the prices stay put.

| Power | Try it with | Look for |
|---|---|---|
| [Bellfall](http://127.0.0.1:47936/vigil?trial=dash) | Dash through both seals in the Fire Court. Each one gives you another dash. | Add Requiem to unlock Procession. Your dash blast sends ghost swords into the back line. |
| [Requiem](http://127.0.0.1:47936/vigil?trial=blade) | Strike the front rank in the Gate Yard to start a chain of ghost swords. | Add Stormglass to unlock Last Word. Gun and lightning kills launch swords too. |
| [Stormglass](http://127.0.0.1:47936/vigil?trial=gun) | Shoot through the guards at the Crossing to silence the two singers. | Add Bellfall to unlock Thunderclap. The first enemy you ram sends lightning through the others. |

**The lost register** holds a name for each of five districts. Once you find someone, their keepsake can give you one extra boon on future nights. You keep the names even if you fall. When someone is still missing, a fresh pilgrimage starts in one of the districts you need. Recover all five before lighting the last lamp to choose what happens next. Shared daily nights start at the gate without a keepsake. Trials have separate scores and leave the register unchanged.

**Field trials** start with two powers equipped. After the first room, choose a door to keep going, try another build or open **Field notes**. The five playtest questions and optional comment save in this browser. **Copy my answers** lets you share them yourself.

| | Mouse and keyboard | PlayStation pad |
|---|---|---|
| Move, look | WASD, mouse | Left stick, right stick |
| Strike, hold for a cleave or execute a glowing foe | E or V | □ |
| Parry | R | L1 |
| Fire, aim | Left click, right click | R2, L2 |
| Dash and ram | Space, C or X | × |
| Dash cut | Space + E | × + □ |
| Throw Sunblade | Z | △ |
| Cast Gravebind | G | ○ |
| Furnace blast when full | Q | R1 |
| Sprint | Hold Shift | Click L3 |
| Pause and see the room map and boons | Esc or M | Options |
| Choose a door or boon | 1–3, arrow keys then Enter, or click | D-pad or left stick, then × |
| Reroll offered boons | R when choosing | △ |
| Next trial after first clear | T | □ |

All four suits have these moves from the start in Pilgrimage, Trials and Siege.

- **Dash cut.** Press both buttons together or strike during the first 0.3 seconds of the dash. The sweep can hit enemies beside you. A killing cut can launch Requiem’s swords and earn Blood Rush’s dash refund together.
- **Sunblade.** Throw a blade through a line of foes. Steer with the left stick, or stand still to throw towards the camera’s aim. Hold aim for a precise throw. Sidestep to change its return path. The blade recharges in 1.35 seconds.
- **Gravebind.** Leave a circle at your feet. Foes inside slow down, take double damage from a returning Sunblade and get pulled inward when the circle bursts after 1.6 seconds. The spell recharges in four seconds.

Look speed and vertical inversion follow the main game's settings.

- **The rooms react to the fight.** Strike beneath the Choir bell to stagger the guard. Kill an enemy near the green tomb in the Bone Garden to mend armour and fill the furnace. Lure attackers into a singer’s red mark and dash away. At the High Altar the Prior summons enemies from paths you skipped. Cross a circle when someone calls to stun him.
- **[Siege](http://127.0.0.1:47936/vigil?mode=siege)** keeps the original seven missions in the open minster and the walk between stages. The studio’s Play subject still uses this mode.
- **Something is knocking under the floor.** [design.md](design.md) says what, along with the secrets, so leave it closed if you would rather find out by playing.
- **After a campaign or siege win** the menu offers a harder second night, optional modifiers and a shared daily night. One Prayer is exclusive to Siege. Steady and Longer warnings are always available. Press a completed class goal to wear its trim.
- **The hall fights too.** Pillars crack and fall, censers swing, grooves in the floor burn on a beat and the bell staggers everyone near it, you excepted. Whatever is about to land is marked in red on the floor. [MAP.md](MAP.md) has the plan.
- **Bodies take each blow where it lands.** They buckle, fall, get up, lose an arm or crawl on without a leg.
- **Executions keep you alive.** Parries, dashes into stone and heavy blows leave an enemy glowing gold. Strike it to execute it: nothing can interrupt you, and it mends your armour. Which of the four you see depends on the enemy and where it stands, and the camera swings round so you can see both of you. Blades part a body along the line of the stroke. The camera takes one seat, side on, and keeps it until the blow is over.
- **Read the glint.** Gold can be parried. Red cannot, so dash clear. A bolt met with a parry flies back.
- **Strikes** run cut, backhand, whirl. Hold the button for a cleave, which breaks shields. A cleave straight after another, with no light strikes between them, is weak: the three marks by the crosshair light up when it is ready.
- **The gun** heats up and locks. Every cut that lands cools it.
- **Each class saves something up.** The Warden's cuts build momentum, four marks under the strike counter; hold strike to spend it. The Vesper's shot grows while fire is held, shown as a ring round the sight. Tap instead, and tap again as the closing ring meets the sight, for a shot that hits harder. A thrust that lands loads a big shot. The Stoker's gun runs hot past the mark on its heat bar, and a strike then lets the heat go as fire. The Sexton's shells stick, and the glaive sets them off.
- **Dash and parry answer at once.** They cut short a blow that has landed and drop any strike still waiting.
- **The furnace** fills with kills. When full, it throws back everything within six metres.
- **The dash** passes through blows and throws light enemies into each other and into stone. Dash at the last instant and time slows for a moment and the dash comes straight back. Dashing over and over at nothing wears it out.
- **The enemy takes turns and learns.** Lean on one habit and it says so, then sends whatever beats it. They circle, flank, hide behind stone and break off when a fight goes badly; the last two come to you.
- **Marks at the edge of the screen** point at what you cannot see: gold and red for blows on their way, red for fire about to rise, white for somebody closing in, blue for the side the gates are about to open on, small amber for a body that has gone down.
- **Bodies are solid.** Light enemies give way when you walk into them; a bearer stops you.
- **Speed and weight** are tuned with `gait.run` (metres per second) and `combat.tempo` (how fast strikes play).
- **Impact frames.** The greatest are drawn as fire, or as an X-ray: whoever is struck burns down to a skeleton in the pose it was caught in (`relic.js`), while the suit is inked in three flat tones with power pouring off it. Only major moments get one: a great foe executed, two cut in half or three felled at once, the furnace catching three, a great blow turned aside at the last instant, a dash that kills, and the Prior's own. After each the next waits 14 to 34 seconds, drawn by chance; only the Prior's are not kept waiting. A great blow is staged: the fight all but stops as it lands, the picture turns to ink and stands still at its strongest pose, then everything flies. Executions, a body cut in half, three at once, the furnace, a guard raised at the last moment and breaking the Prior stand for .60 to .90 seconds, lesser ones for .20 to .26, and the blow that ends him for 1.4. Nothing can hurt you meanwhile, and whatever you press is answered as it lets go. Great ones come at least six seconds apart, except for the furnace and the Prior. Everything else gets the strokes alone. Comfort mode in the main menu's settings keeps the pause with faint strokes and a ring, turns sudden lights down to a third and leaves the camera still during executions.
- **A lost room or stage can be tried again** with every upgrade kept, for a lower rank.

Run `node tools/pilgrimage.mjs casual warden 6 risk dash` to play six seeded nights using the combat simulation. The last two arguments take `safe`, `risk` or `mix` for the route and `dash`, `blade`, `gun` or `mix` for the build. An asterisk marks rooms with extra enemies. `node tools/shell.cjs` runs the Playwright controller and menu checks for both modes.

The rules have no rendering and are covered by tests: `play.js` is the player, `foes.js` the enemies and who may attack, `squad.js` where each of them stands, `react.js` what a blow does to a body that survives it, `campaign.js` the night and its story, `run.js` the upgrades and rank, `arena.js` the hall's own moving parts. `node tools/duel.mjs [bot] [runs] [class] [stage]` plays whole runs with bots and prints how often and how fast they win. Run it after changing damage, timings or clips. `node tools/siege.mjs [seeds] [style] [stage]` stands a player in awkward places and counts what would feel unfair: blows from out of view without warning, enemies stuck or queueing, and dull stretches. `node tools/squad.mjs` times the squad and draws its paths.

Three checks need a browser. `node tools/flash.cjs` plays real fights and measures how much the picture flashes, with comfort mode off and on. `node tools/shell.cjs` checks that switching class builds no shader in the fight, that a lost stage can be tried again and that pulling the controller out pauses. `node tools/view.cjs` plays many minutes of fights in one or two and measures how much of the picture stone and the suit take up, and how smoothly the camera keeps its distance.

## Connect an agent

The repository's `.mcp.json` registers the server for Claude Code. Elsewhere, run `claude mcp add bloom-design -- node design/mcp.mjs` from the repository root. Keep `npm run design` running and the page open; set `STUDIO_PORT` for both if the port is taken.

| Tool | Use |
|---|---|
| `status` | What the user is viewing, browser errors and recent changes |
| `inspect` | Part, joint, position, settings and source at a point, or at the user's last click |
| `select_class` | Put a class on screen; settings can also be read or changed for a class that is not |
| `breakwater_view` | Set subject, equipment, lighting, pose, playback or camera on the active Breakwater tab |
| `breakwater_feedback` | List notes with their view links or supply an ID for a marked image and note details |
| `list_settings`, `change_settings`, `undo` | Edit the Breakwater preview or change Vigil settings in `vigil.json` |
| `view`, `screenshot`, `contact_sheet` | Set the view, capture it, or capture a whole clip as labelled frames |
| `measure_clip`, `measure_model` | Sample Breakwater clip metrics and view details, or check Vigil movement, armour overlap and geometry |
| `drive` | Play the current class for a set time and report the outcome |
| `rebuild_blood` | Compile the focused game's Blood sources and report compiler errors |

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
- **Impact frames, in Blood** (`impact.blood`): how long each kind of blow gathers, stands and lets go, how fast the world turns meanwhile, the ink strokes and the flash limits; also the webs of cracks that heavy blows leave in the paving. `impact.js` runs it. The rules ask it for the beat (`createBeat`) and `lens.js` draws the ink, nine drawings in all. To stage a new move, call `impact(kind, size, [x, y, z], dir)` in `play.js`; the kinds and sizes are listed at the top of `impact.js`. The view hears `impact` as it lands and `release` as it lets go. `node --test design/tests/hold.test.js` covers what a held one does to the fight.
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
