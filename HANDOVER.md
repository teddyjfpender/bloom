# Where the work is

Updated 30 December 2026. Everything is on this fork, `teddyjfpender/bloom`.

**Working on the WWII game? Start with [breakwater/BRIEF.md](breakwater/BRIEF.md)**:
what is asked for, the visual standard, the rules for interaction, animation
and feel, and how work is accepted.

## Ready to play: `codex/bloom-afterglow`

```sh
npm ci
npm start
```

Open the address it prints. Ashen Vigil is at `/vigil`, a preview of the
WWII siege game is at `/breakwater` ([its notes](breakwater/README.md),
`npm run test:breakwater`), the design studio is
described in [design/README.md](design/README.md), and the four other worlds
are in the lobby at `/`. Tests: `npm test` and `npm run test:design`.

| To change | Look in |
|---|---|
| Rules of a fight, enemies, their tactics | `design/play.js`, `foes.js`, `squad.js`, `react.js` |
| Weapons, and where a round goes | `design/arsenal.js`, `aim.js` |
| Upgrades, stages, story | `design/run.js`, `campaign.js`, `story.js` |
| Buttons, HUD and menus | `design/controls.js`, `hud.js`, `game.js`, `game.html` |
| Camera and rendering | `design/lookout.js`, `stage.js`, `lens.js`, `surface.js` |
| Bodies, armour and scenery, in Blood | `design/forge/*.blood` |
| Animation and impact frames, in Blood | `afterglow/studio/*.blood` |
| Which map each world uses | `afterglow/maps.js`, `themes.js` |

After a change to Blood code run `sh design/forge/build.sh` or
`sh afterglow/studio/build.sh`, and `node tools/cast.mjs` if a body or the
scenery changed. They use the ignored `.toolchain` folder; a new clone has to
fetch the compiler and Bloodshot first. The compiled files are committed, so
playing needs none of this.

## Paused: `wip/` branches

All agent work was stopped on 30 December 2026 at about 11:40, some of it half
way through. Everything they had written is saved here. **None of these branches
has been tested as a whole.** Where Blood code changed, the compiled files may be
older than the source: rebuild, and recast the models, before judging anything.

### Breakwater, the WWII game

Build and test from `codex/bloom-afterglow`. [Breakwater's notes](breakwater/README.md)
cover the six run types, including the two-minute Dead Letters score
attack, the linked campaign and its sixteen paths,
six modern weapons, their refits and ten gunsmith options. They also
cover the Diver’s hose, the charged hook, the keeper’s radio log,
controller setup, marked entrances and the eight-second Last moments
replay. For movement, visibility and flashing-light checks, see the
measurements and reproduction commands there. Use the following snapshots only for historical
reference. The table records where each stopped.

| Branch | Piece | Where it stopped |
|---|---|---|
| `wip/loop` | Everything joined, with later fixes | Joined; last balance numbers changed but not checked |
| `wip/place`, `wip/dead`, `wip/arms` | Map and light, enemies, weapons and hands | Finished, and already inside `wip/loop` |
| `wip/solid` | Nobody stuck on something unseen | Half done: collision data, shapes and checking tools written |
| `wip/signs` | Clear doors, prices and prompts | Half done: marks, prompts and a test written |
| `wip/grip` | Better gun animation | Early: hand-hold data and tools; the animation is not rebuilt |
| `wip/speed` | Motion blur, camera and movement | Early: camera and movement started |
| `wip/armoury` | More guns | Early: rules and data started; not yet a finished gun |
| `wip/rush` | Faster enemies that break and fall properly | Not started: only measuring had been done |
| `wip/siege` | The first design and core | Kept for its notes; superseded by `wip/loop` |

The next checks need a player on a physical pad, a first-time visitor at the
Boathouse, and footage of deaths on slopes and in doorways. See the acceptance
criteria in [the brief](breakwater/BRIEF.md).

### Ashen Vigil

| Branch | Piece | Where it stopped |
|---|---|---|
| `wip/gold` | Steadier camera, nights that vary, close-up detail | Joined; the final judging was not finished |
| `wip/eye`, `wip/return`, `wip/close` | Those three separately | Finished, and already inside `wip/gold` |
| `wip/frames` | Impact frames that hold for longer | Finished |
| `wip/moves` | A tap move and a hold move on every button | Nearly finished; last balance changes not checked |
| `wip/boons` | Upgrades that visibly change a move | Not started, apart from a measuring tool |
| (none) | Heavier contact between suit and enemies | Not started |

Next: finish `moves`, build the upgrades and the heavier contact on it, add `frames`,
then join with `gold`. Keep `design/aim.js`: it is what makes rounds land on the crosshair.
