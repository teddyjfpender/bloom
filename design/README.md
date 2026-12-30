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

Pick a class, a subject and a clip. **Roster** stands the classes side by side; **cast** and **map** show the shipped game. Drag to orbit, scroll to zoom and click a part to see its source and settings. 

## Play

Click the view to take the mouse; Esc lets go. WASD moves, left click or E cuts, right click or F fires, Shift or Space charges and Q opens the furnace.

- **Gun and blade feed each other.** Firing heats the gun until it locks. Every cut that lands cools it, and melee kills mend armour.
- **The furnace** fills with kills. When full, it throws back everything within six metres.
- **The charge** passes through blows and breaks out of a crowd.
- **Vespers** are waves, each larger than the last. Pilgrims crowd you. Bearers fill a ring on the ground, then slam it. Wicks run in and explode: shoot them among their own.

The rules are in `play.js`, which has no rendering and is covered by tests.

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

## What runs where

- **Blood and Bloodshot** (`afterglow/studio/vigil.blood`): every class pose, including the four strikes, the charge and the furnace burst, using Bloodshot's easing code. Hands are posed on the chest and carried by it: hips lead a strike, the chest follows, the hand comes last and the gun arm swings back to pay for it. No weapon can dip below the floor.
- **The forge, in Blood** (`forge/`): every armour part, weapon, enemy and piece of the world is sculpted as a distance field and meshed by Bloodshot's brick mesher. Vertices are moved onto the true surface, and contact shading and edge wear are baked in. The same solids answer how deep any point lies inside a part (`clash.js`), so tests fail if a limb or weapon sinks more than 5.5 cm into the armour. Workers cast a class in the browser in well under a second; colour changes cast nothing.
- **JavaScript**: the rig (`warden.js`), materials (`surface.js`), map layout and sky (`world.js`), camera and post effects (`lens.js`), effects (`vfx.js`, `cinders.js`), sound (`sound.js`), enemies (`cinderkin.js`), the game's rigs and maps (`library.js`), rules (`play.js`), rendering and the page. Bloodshot's own film renderer is native, so the browser draws with Three.js.

Poses and combat effects depend only on clip time, so a scrubbed frame matches the played one. The server listens on loopback only and refuses other hosts and origins.

`vigil.json` holds each class's settings plus the light, effects and world they share. Kits are interchangeable: any class can take any helm, back piece, shoulders, weapon or gun.

## Limits

- Slow frames lower the drawing resolution, so a high-density display may look softer in play than in a still.
- Ashen Vigil is playable in the studio's play view. It is not a selectable world in the main game.
- Game characters and maps are for review: inspect names their source file, but they have no live sliders except lighting. They appear without the game's baked light, colour grade and post effects.
