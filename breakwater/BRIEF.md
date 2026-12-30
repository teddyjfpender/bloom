# Breakwater: the brief for the team

Written 30 December 2026. Read this first, then [README.md](README.md) (how to
work here) and [DESIGN.md](DESIGN.md) (rules, map, numbers, file owners). Where
they disagree about quality or priority, this file wins.

The player's own words are in quotation marks. **Numbers marked † are targets we
chose to make those words testable.** Change one only by saying so here, with a
reason. "Must" means the work is not finished without it.

## 1. What is being asked for

A round-based WWII undead siege, in first or third person, that is the

> "equivalent in quality, action, and game play as COD Zombies style FPS/third
> person where the user has to run around and fight waves of attack. maximise
> blood and bloodshot there too, should be really fun and the weaponry so
> different to really give us something special and interesting"

and more widely, "hyper realistic PS5 quality visuals", "great stories and
maps", "great animations" and something to "keep coming back to".

That game is the bar for quality and pace, not a source. Principles may be
learned from it; names, maps, characters, machines, sounds and layouts may not.

### What the player said after playing, and what it means

| They said | So we must | Section |
|---|---|---|
| "player still gets stuck in places with no visual blocker" | Make collision match the picture exactly | 3 |
| "no visual interaction design heuristics that indicate something can open or be unlocked or bought" | Give the world one visual language for everything usable | 4 |
| "gun animation is so poor" | Rebuild every gun action, the revolver first | 5 |
| "when the zombie is killed they just freeze and stay still instead of collapse properly" | Every death falls with weight | 6 |
| "a pace and speed to the zombies experience that i'm missing ... maybe motion blur but also how the zombies animate and run and are beaten" | Faster, fiercer dead; a camera that sells speed | 6, 7 |
| "we need more guns and gun types too" | At least eight more weapons†, each with its own job | 8 |

### Order of work

1. Nobody gets stuck. 2. Every door and purchase is obvious. 3. The revolver
feels superb. 4. The dead run, stagger and fall properly. 5. Speed and motion
blur. 6. More guns. 7. New content: only when 1 to 5 pass.

Do not hide a failure in 1 to 5 behind new features.

## 2. Visual fidelity

**The test:** a still taken at a random moment of play, from the player's own
camera, should pass for a current console game. Posed pictures, close-ups and
the design studio do not count.

### Must

- **Form.** No visible facets, boxes or straight-edged outlines on hands, guns,
  faces or anything within 3 m†. Detail is modelled where it changes the
  outline and in the surface where it does not.
- **Materials.** Metal, wet stone, timber, cloth, skin, rope and glass are each
  recognisable without colour. Edges are worn where hands and feet go. Nothing is one
  flat colour or one even roughness.
- **Wetness.** It is a storm: surfaces hold water, reflect lamps, run and
  splash. Everything below the high-water mark carries weed and salt.
- **Light.** Every light has a visible source. Bounced light, contact shadows
  and shafts in the rain are present. Bodies and gun are lit by the same light as the
  room. Muzzle flash lights hands, walls and faces.
- **Readable darkness.** A standing enemy must stand out from what is behind it
  at 15 m† at night, by rim light, lamps, wet highlights or eyes. Do not fix this
  by raising the whole picture to grey.
- **Colour.** Amber is people and safety, cold green is the sea, red is blood
  and danger. Red is never scenery.
- **The dead.** Known by outline at 25 m. No two alike side by side. Faces,
  wounds, wet cloth and hair hold up at 1 m, because that is where they are seen.
- **Hands.** Skin, nails, tendons, sleeves and tattoos stand up to being on
  screen all the time. Fingers close on what they hold.
- **Contact.** Feet plant, bodies press on floors and walls, blood lands and
  stays, water moves round legs. Nothing floats, sinks in or passes through.
- **Clean picture.** No shimmer, crawling edges, ghost trails, texture swimming,
  popping detail, or bodies and corpses cutting through the camera.

### Reject on sight

Grey-box or stand-in shapes; repeated textures you can count; glowing fog used
to hide detail; bloom that washes out form; plastic skin; identical enemies in
a row; floating arcade icons; an object that blocks but is not drawn.

### Performance is part of fidelity

| Measure, at 1512 × 982, scale 2 | Limit |
|---|---|
| Frame rate with 24 dead | 60 a second |
| Worst frame after the first 5 s | 34 ms |
| Opening the page to a playable yard | 4 s |
| Castings and baked light | 20 MB† |
| Dead, all together | 420,000 triangles |
| Place | 350,000 triangles, 90 draws |

If detail costs too much, spend it on hands, gun and the nearest three enemies.
Never buy detail with stutter.

## 3. Movement: never held by something unseen

- **One rule: if it stops you, you can see it; if you can see it and it looks
  solid, it stops you.** This holds at every tide and every state of doors,
  windows, traps and storm damage.
- Collision and models come from the same data, or a test compares them. A
  model that is missing or not loaded must not leave its blocker behind.
- Bodies slide along walls and round corners without catching. Lips under
  0.35 m† are stepped over without a press.
- What looks climbable is climbable. What is not has a shape that says so.
- Doorways are generous. No pocket, seam or prop traps a player.
- The crowd may surround and kill the player, never wedge them invisibly.

**Accept when** a bot sprinting along every wall and round every object, in both
views, for ten minutes† of play is never held more than 0.25 s† by anything not on
screen; and the collision-against-picture check runs in `npm run test:breakwater`.

## 4. Interaction: the world explains itself

A newcomer must know, without a tutorial, what can be opened, bought, mended,
switched on or picked up. Three distances, three questions:

| From | They must know | Shown by |
|---|---|---|
| 15 m | "Something there can be used" | Outline, light, a painted sign. No words |
| 6 m | "It is a door / gun / machine, and I can or cannot have it" | Shape, lamp state, real model on show |
| 2 m | "This button, this name, this price" | One prompt fixed to the object |

### The states

Every usable thing is always in exactly one of these. Each has its own **shape and
light as well as colour**, so it reads without colour vision, and means the same
everywhere.

| State | Must say |
|---|---|
| Can use now | Come here |
| Costs more than you have | Come back; shows how much is missing |
| Needs power | What is missing, and it must look dead, not locked |
| Needs a part or a step | Which one |
| In use or cooling down | How long |
| Open, owned or used up | Nothing more to do; stops asking for attention |

### Heuristics

1. **World first, screen second.** If the prompt were switched off, the object should
   still look usable.
2. **Doors look like doors.** Handles, hinges, wear on the floor, light through the
   gaps, a glimpse of what is beyond. Walls and shut-for-good doors have none of these.
3. **Guns for sale are on show**: the real model, on a lit board with its outline.
4. **One prompt at a time**, for what the player faces: button, verb, name,
   price. "R1 Open Boathouse 750". Use the names of the player's own controller.
5. **Every press answers within 100 ms**†: a click, a rattle, a refusal.
   Refusal says why ("250 short"). Never nothing.
6. **Holds show their progress** and can be let go of without cost.
7. **Paying is an event.** Heavy movement, sound, light and a view into the new place.
8. **Lead the first five minutes**: light and sound draw the eye to the first
   door and the first wall gun. No text walls, and hints leave once obeyed.
9. **The map agrees**: ways that can be afforded now are marked.
10. **Nothing hides an enemy.** No marker covers a body or the middle of the picture.

**Accept when** every interaction in the rules has a sign, a state and a prompt,
checked by a test; pictures from 15, 6 and 2 m, by day and by night, each answer their
question; and someone who has not seen the game finds and buys the first door
and first gun unaided.

## 5. Gun animation

The gun is on screen for the whole game. It is the most important animation we have.

**Every weapon must have:** idle and breathing, walk, sprint, slide, jump and
landing, raise to sight, fire from the hip and aimed, recoil and recovery, dry
click, reload, empty reload, draw, put away, melee and inspect.

1. **Immediate.** The kick is on the next drawn frame after the press.
2. **Weighted.** The gun lags the view, overshoots and settles. A heavy gun turns,
   rises and stops differently from a light one.
3. **The kick travels**: gun, wrist, elbow, shoulder, camera. It builds over
   repeated shots and has a pattern the player can learn.
4. **Parts really move**: hammer, trigger, cylinder, bolt, slide, lever, shells.
   Cases leave from the port, bounce and stay a while.
5. **Hands really hold.** No gap or overlap over 3 mm† at a contact. No hand hangs
   open in view with nothing to do.
6. **Reloads tell a story**: anticipation, contact, effort, finish. They run in stages;
   an interrupted reload keeps the stages already done.
7. **Sound and pad rumble land on the contacts**, not near them.
8. **The sight is honest.** The round lands where the crosshair points, in both
   views, within 2 cm at 10 m. Animation never moves it off.
9. **The target answers.** A hit is visible on the body within 50 ms†.
10. **No linear moves, no shared motion.** Two guns must be tellable apart by
    movement alone.

**Accept when** a 60-a-second frame strip of each action has been looked at
frame by frame. The Keeper's Revolver is finished first, and sets the standard
for the rest.

## 6. The dead: how they run, and how they are beaten

**Running.** True sprints: lean, driving arms, long strides, planted feet
(slide under 2 cm† a step). Shufflers, joggers, sprinters and scramblers mixed, never in
step. They stumble, shoulder past each other, vault low things and come through
windows without the pressure dropping.

**Pressure.** Somebody runs in round one. Rounds three to six rise quickly. The player can always
outrun them and never rest for long. Being chased round the yard with the whole
crowd behind must be a thrill in itself. Every blow is warned and can be avoided; off-screen, a sound
and an edge mark come 0.6 s ahead.

**Being beaten.**

1. Every hit moves the part it hit, away from the shot, by the weapon's weight.
2. A leg shot at a run sends the body down forwards, sliding. Shoulders spin, heads snap,
   limbs and heads come off.
3. Heavy guns throw bodies into those behind, who fall too.
4. **A death always collapses, keeping the speed the body had.** Never frozen,
   upright, floating, stiff, twitching or vanishing in view.
5. Bodies stay about 20 s and never block the player or the camera.
6. The last kill of a round lands hardest.

**Accept when** frame strips of a hit and a death, for each kind and each class of weapon,
show no frozen or floating frame, including deaths on stairs, in doorways, in water, in windows
and mid-leap.

## 7. Speed and camera

- Motion blur from the true movement of each body and of the camera, a third to
  half a frame of shutter†. Gun, crosshair and HUD stay sharp. It has a strength
  setting, is off in comfort mode, and costs at most 1 ms†.
- Sprint opens the field of view, quickens footfalls and brings wind and rain past
  the player. Slide bursts, then flows into a sprint or a shot.
- Movement starts on the next frame after the stick moves. Weight is shown in the body and camera,
  never as delay.
- The horizon stays steady. Shake, bob, blur and field of view can each be turned down.
- Sound carries the chase: breath and steps behind the player, music that follows
  how many are near and how close, a surge at the start of a round and a drop at its end.

**Accept when** ten seconds of being chased, watched as a frame sequence and played
with a pad, feels fast without blurring the aim.

## 8. Weapons

Today: four ordinary guns, one heavy pick-up, six machines and the boathook. Too
much of that is reached late.

- Something new in the hand by round two or three.
- At least eight more† across real types: heavy pistols, fast lever or pump,
  belt-fed, scoped, sawn double-barrel, flare or fire, launcher, something that
  pins, thrown charges, a second melee choice.
- Each answers a need no other does. If two feel alike, cut one.
- Each arrives **complete**: rules, sculpted model, all of section 5, its own effect on
  bodies, sound, a refit that changes how it plays, a place to find it, its sign and prompt.
- No weapon makes more than 35% of late kills, and none is never chosen.
- The strange machines stay the signature. They are what makes this game itself.

## 9. Fixed rules

- **Blood and Bloodshot first.** Rules, motion, sculpting, water, particles and traced
  light belong in Blood. JavaScript carries and draws.
- **Original.** No names, maps, characters, machines or sounds from other games. No
  copied code without a licence that allows it.
- **Respect.** The dead belong to no country or army. No hate symbols, insignia, real people or
  caricature.
- **Photosensitive safety.** Never more than three whole-picture changes in any second,
  never a saturated red one, none from effects in comfort mode. All go through `flash.js`.
- **PS5 pad first**, keyboard and mouse equal. Up looks up unless inverted in settings.
- **Fair.** The game tries to win and never cheats.

## 10. How work is judged

**Every change is shown with** a frame sequence or picture from the player's
camera, before and after; the numbers it affects, with the machine load at the
time; and a plain statement of what was not checked.

```sh
npm run test:breakwater
npm test
npm run build
node breakwater/tools/drive.cjs shell      # menus, map, camera, death, by pad
node breakwater/tools/drive.cjs load 10    # speed with 24 dead
node breakwater/tools/drive.cjs play 60    # a run by the bot
node breakwater/tools/flash.cjs            # flashes
```

The browser tools need Playwright; set `PLAYWRIGHT` to its folder if it is not installed here.

**Not done if** tests pass but nobody watched it move; it works in one view only;
it works by day only; it was seen only in the studio; or a stand-in is still there.

Passing tests is the floor. The last question is the player's: *is it fun, and
do I want another go?*

## 11. Where it stands

On `codex/bloom-afterglow` at `09aeed1`. Measured with a simulated pad and a
headless browser, on a Mac busy with other work.

| Area | State |
|---|---|
| Tests | 91 Breakwater and 164 shared tests pass; 13 of 13 control checks pass |
| Speed | 58 to 60 a second with 24 dead. Worst frame 50 ms in one run, 217 ms in a busier one: **over the limit** |
| Loading | 2.0 to 5.8 s, depending on how busy the machine was: **the slow end is over the limit** |
| Size | 19 MB: just inside |
| Triangles | About 3.3 million submitted in the 24-dead scene: **far over the design budget** |
| Deaths | Two ordinary deaths were triggered and one filmed on flat ground: it collapses. Other kinds and places unchecked |
| Getting stuck | The missing models that caused much of it are now drawn. **No full check yet** |
| Signs | Plain prompts with price and shortfall only. **Section 4 not met** |
| Gun animation | Real hands and moving parts, first pass. **Section 5 not met**; the left hand hangs open in view |
| Night | **Too dark** at a distance |
| Close bodies | Can fill or cut through the camera |
| Motion blur | None yet |
| Flashes | `flash.cjs` was not run on this build: **run it before sharing the game** |
| Never checked by us | Sound by ear, a real PS5 pad throughout, a recognised photosensitivity test, a search on the invented names |

### Work under way

Snapshots, saved regularly and **not tested as a whole**. Do not build on one without
reading its log; build on `codex/bloom-afterglow`. A branch appears once that
piece has something to save.

| Branch | Section |
|---|---|
| `wip/solid` | 3 |
| `wip/signs` | 4 |
| `wip/grip` | 5 |
| `wip/feel` | those three joined |
| `wip/rush` | 6 |
| `wip/speed` | 7 |
| `wip/armoury` | 8 |
| `wip/loop`, `wip/siege` | the earlier parts joined, with later fixes |
| `wip/onslaught` | everything joined: the next version to deliver |

### Traps for newcomers

- The table of stand-ins in `README.md` describes the first core. Most have since been replaced.
- Playing needs only `npm ci` and `npm start`. Changing Blood needs Blood 0.0.23,
  a wasm-capable Clang and `wasm-ld`, which are not in git: see
  [the setup notes](../afterglow/README.md). Put `BLOOD`, `BLOOD_CC`, `BLOOD_WASM_LD`
  and `BLOODSHOT_ROOT` in `.toolchain/env.sh` and load that file before building.
- After any change in `blood/forge`, build it **and** recast every pack with
  `node breakwater/tools/cast.mjs`. A stale casting makes models invisible without
  an error, which is one way unseen blockers come about.
- Make every light at the start. Adding one in play rebuilds shaders and stutters.
