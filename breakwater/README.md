# Breakwater: how to work on it

**Preview, 30 December 2026.** The first art, bodies, rules and machines joined early so
that it can be played. The table of stand-ins below is older than that. Guns and hands
are still blocks, there is no baked light (`light.bin`; a plain fill in
`place/light.js` stands in), and little of the sound, story and shop shows yet.

The game at `/breakwater`, opened by the WWII card in the lobby. [DESIGN.md](DESIGN.md)
says what it should become and who owns which file; this says what is here now.
What is here is the core: true rules, a grey-box island, and a stand-in at every
seam, so that four people can each replace their own part without touching the others'.

```sh
npm start                              # then open /breakwater
. .toolchain/env.sh                    # first, or a Blood build tries to download its compiler
sh breakwater/build.sh [watch dead hands spray sea forge]
npm run test:breakwater                # rules, memory layout, replay, page list; about 20 s
node breakwater/tools/run.mjs 4 .6     # four whole runs by the bot, no browser
node breakwater/tools/drive.cjs play 60  # the page, a simulated pad and the bot; also load, look, shell
node breakwater/tools/cast.mjs [pack]  # sculpt the lists in */castings.js into casts/*.bin
node breakwater/tools/abi.mjs          # after changing abi.js: writes abi.blood and DESIGN.md, then rebuild all
```

`?go` starts at once, `?seed=3` fixes the night, `?debug` shows the frame times and
`?share=.62` holds the drawing size still. On localhost `bw` in the console has the
state and `bw.ask(3, 10)` begins round 10, `bw.ask(4, 5000)` gives salvage.

## Where things run

`main.js` samples the controls, runs `watch.tick` 0 to 3 times at 1/60 s, blends the
last two states and calls every module's `step(frame)` once. Only `blood/watch`
decides anything. **Nothing outside it may change `state`.**

Each module is made once by `createX(ctx)`, with `ctx = { T, scene, camera, renderer,
lens, flash, flares, foundry, calm(), state, deck, dead, hands, spray, sea }`. The last
four are `{ pack, run }`: fill the pack, run, read it. A module that loads something may
return a `ready` promise; the start button waits for it (world, horde and hands).

`frame` is `{ dt, real, clock, state, shown, me, foes, events, look, camera, view, water,
calm, height, words, slow(rate, seconds) }`. `dt` is 0 in a menu. `me` and `foes` are blended for
drawing; `state` is the last tick. `events` are this frame's, as plain objects, tags as in DESIGN.md.

| Seam | Must return | Stand-in now |
|---|---|---|
| `place/world.js` | `step`, `hear` | boxes from `data/map.js`, doors, boards, name plates |
| `place/light.js` | `key` (direction to the main light), `step` | one sun or moon, 5 room lamps, harbour lamp |
| `place/water.js`, `weather.js` | `step` | swell on a grid; a sky and no rain |
| `dead/horde.js` | `step({ foes, hits })`, `gore()`, `marks` | one box a bone, one draw |
| `arms/hands.js`, `weapons.js` | `step`, `muzzle` | boxes on the bones |
| `arms/sparks.js`, `gore.js`, `impact.js` | `step`, `clear` (gore), `active` and `render` (impact) | flash, tracers, blood; impact draws nothing |
| `loop/hud.js`, `menu.js`, `log.js`, `sound.js` | as called in `main.js` | plain, working |
| `loop/voice.js`, `tale.js`, `data/{shop,ink,lines}.js` | `step`, `stop`, `over(how)` | empty |
| `blood/watch/{cable,things,traps,quest}.blood` | the functions `core.blood` calls | empty |
| `blood/forge/{place,dead,arms}.blood` | `x_form`, `x_extent` | one small casting each |

Rules worth knowing. Make every real light at the start: adding one later rebuilds
every shader in a fight; short lights go through `flares.add`. Whole-picture flashes
go through `flash.ask`. What is held in the hand uses `inHand(material)` from
`view/lens.js`, or it sinks into walls. The rules aim at `blood/dead/frame.blood` and the bones hang on
it, so change it once and rebuild `watch` and `dead`. The site list reads these
folders, so a new `.js`, `.bin` or still is served without editing `site.js`.

## Different from the design

- `yardStore`, a sixth window, so the first yard has something to defend.
- Sprinting, jumping and sliding do not cut a reload; firing, the gaff and swapping do.
- Eighteen revolver rounds wash up each slack water. Rounds pay 100 + 20 a round.
- The dead do not use the drop from the terrace ledge. One that is stuck for 6 s comes in again elsewhere.
- Bindings from the main menu are followed for the pad, dead zone, speeds and inversion; the keyboard uses the table in DESIGN.md section 6.
- Not there yet: benches, refits, tattoos, tins, line, hauls, traps, the lift, the bulkhead,
  the generator's effect on anything but lamps, specials, every kind of dead but Hands, all six machines, the story, the endings.
