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

## In progress: `wip/` branches

Each is a snapshot of one piece, saved about every 40 minutes and not tested
as a whole. A branch appears once that piece has something to save. While a
piece is unfinished its branch may lack regenerated files in `design/casts`.

| Branch | Piece |
|---|---|
| `wip/moves` | A tap move and a hold move on every button |
| `wip/frames` | Impact frames that hold for longer |
| `wip/boons` | Upgrades that visibly change a move, built on `moves` |
| `wip/clash` | Heavier, richer contact between suit and enemies, built on `moves` |
| `wip/power` | Those four joined |
| `wip/eye` | A camera that does not jump or catch on walls |
| `wip/return` | More variety between nights |
| `wip/close` | Close-up detail, executions, a mood for each stage |
| `wip/gold` | Those three joined |
| `wip/siege` | The WWII world as its own siege game, in `breakwater/` |
| `wip/solid`, `wip/signs`, `wip/grip` | WWII: no unseen blockers, clear doors and prices, better gun animation; joined in `wip/feel` |
| `wip/rush`, `wip/speed`, `wip/armoury` | WWII: faster and heavier enemies, motion blur and movement, more guns; everything joined in `wip/onslaught` |
| `wip/place`, `wip/dead`, `wip/arms`, `wip/loop` | Its map, enemies, weapons and systems |

Next: join `power` and `gold`, test, and bring the result to
`codex/bloom-afterglow`. Then the same for `onslaught`.
