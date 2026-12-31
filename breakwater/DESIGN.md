# Breakwater: the design

A first-person siege on a storm-lashed signal station, 1944. This file is the contract for the team that builds it. Numbers marked *checked* were worked out by a script on 30 Dec 2026 (section 10); every other number is a starting guess to tune by play. Names in `code` are exact.

Use [the current build notes](README.md) for controls, timings, test conditions and remaining checks. The tables below include the original tuning estimates. `data/tally.js`, `data/kin.js`, `data/guns.js` and `data/map.js` supply the live numbers.

**In one breath.** You are the relief keeper of Outpost 44. The sea gives back the drowned in rounds. The tide decides which rooms, routes and monsters you get, and the next three tides are chalked on a board, so every round is a plan. You earn salvage by killing up close, spend it on doors, guns, tattoos you can see on your own hands, and machines built from the station. You can leave by boat from round 10, or find out who is calling them.

## 0. Rules for everyone

1. Principles from other games, never their names, maps, characters, machines, jingles or layouts. No drinks machines, no mystery crate, no teleporter, no gramophone bait, no portraits of four strangers.
2. The dead are what the sea took: from no country, no army, no flag, no insignia, no real people. Clothes are work clothes: slickers, wool, aprons, diving dress. Tattoos are plain old sailors' signs (knots, birds, anchors), never borrowed from island peoples. The island is empty rock; nobody is shown as native to it.
3. The computer tries to win, and always fairly: every blow has a warning, an answer and an opening.
4. Everything is made in code. Blood decides; JavaScript carries and draws.
5. Plain words on screen, at most eight at once in play.

## 1. Fantasy, place, story

**Fantasy.** One tired person with cracked hands, good tools and a plan, against a crowd that never stops, in weather that is on nobody's side.

**Place.** Outpost 44: a black volcanic rock in the South Pacific. A signal yard, a boathouse, a mess, a generator hall, a wireless terrace, an ice cellar, a lighthouse, and a long mole that takes the waves. Everything is wet, mended and used. One thing is wrong from the first second: **the lighthouse is dark.** It stands in every view. Nobody says why until you ask.

**Who.** *The Relief*: you, never named, seen as hands, sleeves and boots. *Tam Orrell*: the wireless operator, a warm, funny voice on the set, always promising that it is nearly morning. *Edda Vane*: the keeper, gone. *Joss*: runs the relief boat, blunt, will come back for you.

**The secret.** Six weeks ago an order came to keep the light out. That night the station's own tender, the *Merrow*, came home with the crew aboard and struck the mole in the dark. Edda had obeyed. She rebuilt the fog signal into the Caller, a horn that calls the drowned home, to get her crew back. It works, but it calls everyone. The first to come back was Tam. He went down on the *Merrow*. He is sitting in the locked wireless hut, dead for six weeks, still on watch, and does not know. Edda put on the diving dress and went down to stop the bell that answers the horn. She is the Diver.

**How it is told.** In the place first (six hooks and six wet coats; a table laid for five; a chain on the *outside* of the hut door), then radio lines of 12 words or fewer, then six log pages. No cutscene takes control for more than 4 s, except the ending.

Tam's lines change by round and by what you have found. Samples, to keep the tone:
- Round 1: "Relief? Thank God. I'm in the hut. Don't mind the door."
- Round 3: "Tide's making. They come up with it. Board's by the hall."
- Round 5: "Lamps are out? I can't tell. It's always dim in here."
- Round 9: "Something big on the harbour floor. It walks like Edda walks."
- After you touch the chain: "Why would anyone chain it? ... Is it chained?"
- Round 12, set unpowered, still talking: "You cut the power an hour ago. How am I on?"

**The hidden quest: The Long Call.** Seven steps. No random part, no timing you can only hear, and each step is hinted in three places (the world, a line, a log page). After three failed runs the log states the next step plainly.

| # | Step | Where, when | What it asks |
|---|---|---|---|
| 1 | **Wake the hall.** Start both turbines and hold them | Generator Hall, any round | Also turns the power on; everybody does this one |
| 2 | **Read the watch.** Find pages 1 to 3 | Mess, Cellar, Reef (ebb only, so round 5 or 10) | Going out on the sea bed with the tide due back |
| 3 | **Meet the Diver.** Kill her once | Round 10 | She drops the tower key and a slate in Edda's hand |
| 4 | **Raise the bell.** Swing the crane over the wreck, break three shackles, winch 60 s | Mole and Reef, at ebb (10, 15, 20) | Holding the reef while the water visibly returns; the bell opens your fifth tattoo |
| 5 | **Mend the lamp.** Carry three prisms up the tower | Cellar, Court, Boathouse to the Gallery | One hand full: only the revolver, the gaff and your feet |
| 6 | **Sign him off.** The key opens the hut. The chair is empty and soaking. Tap Tam's call sign on the key | Terrace, any slack water | Three letters, shown by the hut lamp and heard in the horn; no time limit. He understands. He says he will keep the line open |
| 7 | **The Long Tide.** Light the lamp and hold it | Gallery, round 12 or later | Three pulses, 60 s each. The dead climb, the beam is yours to aim, Edda comes last. Ring the bell when she reaches the glass and she stops |

**The ending.** The great light turns for the first time. All over the rock the dead stop, face it, and lie down. You choose with one button:
- **Bring them home.** Dawn, flat sea, Tam reads the crew list and signs off. A real end: rank, time, the log closed.
- **Keep the watch.** You put the light out. The horn sounds. Rounds go on without limit, the crew now know your name, and the log opens a second book.

## 2. The loop

**A round is a tide.** The horn sounds, the dead come, the last one falls, slack water. Three things give a run an end you can see: the boat from round 10, the quest, or your death.

| Rounds | What it feels like | What the player should be deciding |
|---|---|---|
| 1 to 2 | One early runner, then a mix of gaits in the yard | Gaff for salvage, or save the bullets? Which first door? |
| 3 to 4 | First flood. Something moves in the water. A voice makes them run | Power early, or a gun first? |
| 5 | **Blackout**, sea bed bare | Is that a lamp or a lure? Risk the reef for page 3? |
| 6 to 7 | Platers and nets. Your route stops being safe | First machine; first tattoo; which loop is home? |
| 8 | **Big Water.** Waves over the mole, boathouse waist deep | High ground is dry and crowded |
| 9 | Breath and dread | Refit now, or keep a lifeline? |
| 10 | **The Diver** | Use the ground: cut her hose |
| 11 to 14 | Runners. The crowd learns your loop. 13 is **The Hush** | Change direction, change ground |
| 15 | Blackout again, two lures, one of them kind to you | Raise the bell |
| 16 to 19 | Everything at once, 18 is Big Water | Leave, finish, or push |
| 20 | The Diver, reinforced hose | |
| 21 on | Tides 11 to 20 repeat. Every fifth round choose an oath from three. At four active oaths, renew or replace the oldest. The daily oath stays in force. | How far |

**The table** (`data/tally.js`; at once and health *checked* against section 10). Turns is how many may strike together. Cutters is the share of the crowd sent ahead of you instead of after you.

| Round | Tide | Dead | At once | Health | Lurch / run share | Turns | Cutters | New or special |
|---|---|---|---|---|---|---|---|---|
| 1 | half | 6 | 8 | 100 | 0 / 0 | 2 | 0 | |
| 2 | half | 9 | 10 | 128 | .3 / 0 | 2 | 0 | |
| 3 | flood | 11 | 12 | 156 | .5 / 0 | 2 | .1 | Slips |
| 4 | half | 14 | 14 | 184 | .6 / .1 | 2 | .1 | Crier |
| 5 | ebb | 18 | 16 | 212 | .6 / .2 | 3 | .15 | **Blackout**, Lantern |
| 6 | half | 21 | 18 | 240 | .5 / .35 | 3 | .2 | Plater |
| 7 | flood | 25 | 20 | 268 | .5 / .4 | 3 | .2 | Netter |
| 8 | surge | 29 | 22 | 296 | .4 / .5 | 3 | .2 | **Big Water**, Buoys |
| 9 | half | 33 | 24 | 324 | .4 / .5 | 3 | .25 | |
| 10 | ebb | 37 | 24 | 352 | .3 / .6 | 3 | .2 | **The Diver** |
| 11 | half | 42 | 24 | 380 | .2 / .75 | 3 | .3 | The crowd learns loops |
| 12 | flood | 47 | 24 | 408 | .2 / .8 | 3 | .3 | |
| 13 | half | 52 | 24 | 428 | 0 / 1 | 3 | .3 | **The Hush** |
| 14 | flood | 57 | 24 | 450 | .1 / .9 | 4 | .35 | |
| 15 | ebb | 63 | 24 | 472 | .1 / .9 | 4 | .3 | **Blackout**, two Lanterns |
| 16 | half | 69 | 24 | 496 | 0 / 1 | 4 | .35 | Two Platers |
| 17 | flood | 75 | 24 | 521 | 0 / 1 | 4 | .35 | |
| 18 | surge | 81 | 24 | 547 | 0 / 1 | 4 | .35 | **Big Water**, Criers |
| 19 | half | 88 | 24 | 574 | 0 / 1 | 4 | .4 | |
| 20 | ebb | 95 | 24 | 603 | 0 / 1 | 4 | .35 | **The Diver**, reinforced hose |

At once counts ordinary dead. Up to four specials and the boss come on top, so 28 bodies fight at the worst; there are 32 slots. Health stops growing fast at round 12 (5% a round), because pressure should come from numbers, mixes and ground, not from sponges. The gap between arrivals falls from 2.4 s to 0.7 s.

**Special rounds change the rules, not just the enemy.**
- **Blackout.** Power drops. Only lamps, muzzle flash and lightning. The sea bed is bare. Lanterns hang lights that look like yours.
- **Big Water.** A wave crosses the mole every 14 s from a side the spray shows 2.5 s ahead. It takes the dead and you. Being in cover or above 1 m is safe. Boathouse 0.8 m deep.
- **The Hush.** The horn is silent. The dead cannot see; they come to sound. Gunfire, sprinting and the Foghorn pull them for 12 m to 30 m. Walking and the gaff do not. You can empty a round almost unseen, or build one great crowd and end it in one stroke.

**Breathing space.** Slack water lasts 24 s (14 s before round 2). Nothing spawns. Mending, buying, carrying and story happen here. Hold △ for 0.6 s to call the tide early; every 5 s you give up pays 40 salvage. The last few Hands close faster over distance. Only a distant, stuck enemy out of sight can try another entrance. A tethered or nearby attacker stays where you can see it.

**Pressure within a round.** First half comes from one side, a 4 s hole, then the *turn*: a horn note from another side, then the larger half from there. Specials arrive just after the turn, never two new kinds in the same 6 s.

**Death.** 100 health. A Hand takes 34 from you, so three quick blows end it. After 4 s unhurt you heal 45 a second. At 0 you are down: with a **Lifeline** you have 12 s to crawl and kill one dead with the revolver to stand up again, which costs the lifeline and the tattoo you bought last. Without one the run ends. The run-ending mistake always available: a corner with one exit, reloading with your back to water, crossing the reef late.

**Salvage** (start with 500).

| Deed | Pays |
|---|---|
| Kill, body / head | 50 / 80 |
| Kill with the gaff | 100 |
| Kill with a machine, or by the sea | 60 |
| Kill with a trap | 30 |
| Added when within 2.5 m | +20 |
| Added when you stand in water | +20 |
| One blow that kills five or more | +100 |
| Mend a shutter board | 10, up to 60 a round |
| Round survived | 100 + 20 a round |

Hits pay nothing, so feeding bullets into a crowd is never a job. *Checked*: at about 82 a kill a player has earned about 6,000 by the end of round 5, 19,000 by round 10 and 42,000 by round 15; everything useful costs about 38,000. So by round 10 you have half of what you want, and which half is the argument.

**What it buys.**

| | Cost |
|---|---|
| Nine doors | 750 to 1,500 each, 9,250 in all |
| Shutting an open door for 12 s (**bulkhead**; one at a time, needs power, one use a slack) | 150 |
| Wall guns | Prices on each rack. Ammunition half price, 4,500 once refitted |
| Gunsmith | Five choices each at Handling and Firepower. Pay 400 to 900 per fitting for the held weapon. |
| The Haul (winch a net from the sea, 6 s, noisy; it brings **two** things, keep one) | 800 |
| Building a machine, with its core part in hand | 1,500 |
| Refit in the plating tank | 4,000 and one lightning charge |
| Tattoos | 2,000 to 3,000 |
| Lifeline (the Pig and Rooster) | 500, then 1,500, then 3,000 |
| Rescue line / carbide tins, three | 750 / 200 |
| A trap | 750 to 1,250 a go |

**Tattoos: the powers for the run, needled on in 2.4 s, one in each place on the map and visible on your hands and forearms.** You have **four** places on your skin; the raised bell gives a fifth. There are seven. That is the build.

| Ink | Where | Cost | What you feel |
|---|---|---|---|
| **Pig and Rooster** | Yard | 500 up | The Lifeline. Fills a place until it saves you |
| **Hold Fast** (knuckles) | Cellar | 2,500 | Reloads a third faster; a grab breaks at once; no recoil while still |
| **Swallow** | Boathouse | 2,000 | Sprint without tiring, slide a third longer, mantle at a run |
| **Shark** | Mess | 2,000 | The gaff hits twice as hard and every gaff kill heals 25 |
| **Anchor** | Court | 3,000 | 160 health; waves, Platers and water do not move you |
| **Star** | Terrace | 2,500 | Winding-up dead glow through walls within 14 m; a head shot carries on into the next body |
| **Rope** | Generator | 2,000 | Machines refill twice as fast, traps cost half and run half as long again |

**What players will argue about.** Doors: west (boathouse, the line, the Capstan, wet from round 7) or east (court, Stitcher, health, dry but open to the sea). Power by round 3, or a machine first. One refit early or two tattoos. Standing in water for 40% more pay. Whether Star or Shark is worth a place. Which way round to run. Whether to leave at 10.

**The boat.** From round 10, then 15, 20 and so on, a flare gun hangs at the west end of the mole. Fire it in slack water and hold the landing 75 s. Leaving counts: rank, and "relieved at round N" in the log.

**Why come back tomorrow, without grind.** Nothing you unlock makes you stronger. Every day has its own tide table, core-part places, haul list and oath, the same for everyone who plays that date, one marked attempt. The log fills with things you *did* (24 deeds such as "six in one loop", "sent a Plater off the mole"), each unlocking a line, a page or another opening kit of equal worth (four in all). The second book, after an ending, moves the pages and the parts and gives the Diver a new trick. Records are kept in this browser only, by round and by weapon.

**Time**: *checked* as a floor from arrival times alone, 11 minutes to the end of round 10 and 25 to round 20. Expect 15 and 35 in play. A quest win should take 35 to 45.

### Short watches

`data/runs.js` packs the short schedules and station coordinates before
difficulty scaling. `blood/watch/mission.blood` owns the choice and
objective state. Only the first three waves and the approach of the launch
use the shorter calendar. The normal quest and daily keep the Long Call
calendar. All five short runs keep regular entrance, damage and movement rules.

| Mode | After the opening wave | Finish |
|---|---|---|
| 0 · The Long Call | Regular slack water | Existing boat or lighthouse endings |
| 1 · Last Boat | Open D1 for fuel or D6 for dressings. The second wave waits for the cargo. | Open D9, clear the third wave, hold the landing, then board. |
| 2 · Dead Air | Choose D2 for the main aerial or D1 for the launch radio. | D2 and D7 lead to the final signal on the terrace. Clear its escort. |
| 3 · Bell Hunt | Fit the first compatible firearm and set the tide for both remaining waves. | Defeat the Diver and clear the last escort. |
| 4 · Six Names | Send the names to double headshot kills or destroy the page to double kills within four metres. | Bank 4, 6 and 8 marks per gun and finish the last pursuit. |
| 5 · Dead Letters | Continue fighting with the same refit. Bells at 40 and 80 seconds refill the reserve. | Stay alive at 120 seconds. |

In modes 1–4, `Mission.route` is zero until the decision. The two replies set it to 1
or 2. `World.spare[1] == 3` suspends the page for this decision. The
simulation advances timers in 60 Hz ticks and emits event 102 for cargo,
a completed signal, saved time, the boat horn or a signal pulse. Each
horn adds up to one magazine if the held gun has fewer than two spare.
Field `a` reports the number of rounds actually added. The guide
walks backwards along the current pursuit field ten times a second and
aims at the furthest visible turn. The radio and landing clocks stop when
the player leaves or goes down. Run records separate both paths at each
difficulty. Only a completed ending sets a time.

Dead Letters opens the powered island with one modern gun and both
magazine and rate fittings. It leaves the keeper’s normal loadout intact.
The first bell starts 7,200 ticks of active play. `Mission.progress`
counts up, `scores` holds points and peak multiplier, and `secured` counts
direct kills that qualify for the letter. Here `inside` marks a qualifying
target under the sights. Watch tests the same rule at the actual hit,
so spread and movement still matter. Event 104 gives the gun for a
qualifying kill or zero, the points earned, the multiplier in `a` and the
qualifying bit in `b`. At 4× each qualifying kill earns one spare round
unless the reserve is already full. The last tick counts. A downed keeper at expiry
can get up or die while the score stays frozen. High scores and marks in
completed runs are stored separately for each gun and wind.

Six Names uses two scores in `Mission.scores` and stores the per-gun goal
in `Mission.target`. The director admits up to five extra pursuers at once
until both tallies are complete. A kill with the borrowed gun can earn one
or two marks. Event 103 gives the responsible gun, the new total, marks for
this kill in `a` and whether it completed a tag in `b`. The six-bit tag
collection stays in the local profile. New weapons arrive during slack
water. Modifications follow their original slot and skip incompatible guns.
Guns on the racks supply rounds for the pair. New gun purchases, machine
builds and winch draws stay closed for this run.

### Late rounds and ammunition

On rounds 21 through 24 ordinary health rises by 5% per round. Each
later round closes 5.5% of the remaining gap to 210% of round 20. On
Squall the Diver returns with 12,000 health in round 20. Each subsequent
appearance closes 40% of the gap to 18,000.

In survival, `ask(6)` reads `Input.choice`. Zero previews ammunition
sources on the chart and one toggles tracking. A pin follows the weapon
through swaps. The shop and chart share a single price calculation.
A free box can divert a route when the player could reach it at 4 m/s
with a second in hand. Directions use the existing distance field every
six ticks. The pin never fires, reloads, climbs or spends for the player.

## 3. Weapons

You carry **two** weapons, the gaff, and one tool on the belt. Six machines, six places, each run on something other than bullets, so each makes you stand somewhere different. Base numbers go in `data/guns.js`; health is in the table above.

The Armoury chooses the first weapon independently of the pocket kit. The revolver and the daily challenge use classic racks. Selecting any of 21–26 also replaces the corresponding six wall guns for that run. Kestrel starts with full reserves, the other five with one spare magazine. The table gives full reserves at the rack. All six accept Extended Mags and Rapid Fire.

| id | Name | What it is | Numbers | Refit |
|---|---|---|---|---|
| 1 `revolver` | **Keeper's Revolver** | Start. Break-top six-shot; loads round by round and can be stopped | 55, head ×2.5, 4 a second, 6 / 48 | *Fair Warning*: every sixth shot is a flare that burns 8 m |
| 2 `rifle` | **Boat Rifle**, 600 | Bolt gun. Fire again on the click to work the bolt faster | 230, head ×3, goes through 3 bodies, 8 / 48 | *Long Sounding*: through everything, and leaves a bright line others are drawn away from |
| 3 `slam` | **Slam Gun**, 1,000 | Pump gun; hold fire and it fires as you pump | 9 × 32, 1.5 a second, 6 / 36 | *Double Tide*: each blast shoves, and the shove throws you back too: a jump |
| 4 `stitcher` | **Stitcher**, 1,250 | Stamped-tin rapid gun, 11 a second, climbs left | 36, head ×2, 32 / 192 | *Bootlace*: every fifth round pins a foot to the floor for 2 s |
| 5 `capstan` | **The Capstan** | A winch on your forearm that runs a steel cable round the crowd | see below | *Keelhaul* |
| 6 `lodestone` | **The Lodestone** | A ship's demagnetising coil, turned round. Picks up metal, throws metal | | *North* |
| 7 `lamplighter` | **The Lamplighter** | A hand-held lighthouse prism | | *High Noon* |
| 8 `stormjar` | **The Storm Jar** | Two stakes and a jar of lightning | | *Black Squall* |
| 9 `foghorn` | **The Foghorn** | Compressed air and a note too low to hear | | *Undertone* |
| 10 `fathom` | **The Fathom** | Lobs a lead that opens a ball of deep water | | *Moonpull* |
| 11 | **Wreck Gun** | Temporary heavy automatic | 60, 200 / 0 | Spent when empty |
| 13 | **Signal .45**, 350 | Fast pistol in the Signal Yard | 82, 8 / 64 | *Last Word* staggers on the last two rounds |
| 14 | **Switchback**, 750 | Lever action in the Boathouse | 138, 10 / 70 | *Return Ticket* feeds one reserve round on a head hit |
| 15 | **Twins**, 900 | Short double in the Mess | 12 × 41, 2 / 44 | *Broadside* narrows the spread when aimed and throws bodies back |
| 16 | **Lookout**, 1,350 | Scoped rifle on the Radio Terrace | 290, 5 / 35 | *Dead Reckoning* carries through heads |
| 17 | **Riveter**, 1,800 | Belt gun in Lighthouse Court | 43, 60 / 180 | *Hot Iron* sets targets alight once the barrel heats up |
| 18 | **Red Kite**, 650 | Flare gun in the Signal Yard | 95, 1 / 15 | *Mayday* ignites a group and holds the lane for 5.5 s |
| 19 | **Line Gun**, 1,200 | Stake thrower in the Ice Cellar | 158, 4 / 28 | *Harbour Chain* pins neighbours too |
| 20 | **Picket**, 750 | Three-round bursts, 15 rounds/s within each burst, beside the Generator Hall gate in Signal Yard | 76, head ×2.35, 30 / 180 | *Roll Call* chains bursts and staggers on the third shot |
| 21 | **Kestrel**, 400 | Reflex pistol at the Signal .45 rack | 77, head ×2.8, 15 / 90 | *Double Take* feeds a round from reserve on a head hit |
| 22 | **Vectorline**, 1,100 | Suppressed PDW at the Stitcher rack, accurate on the move | 44, 16 a second, 32 / 224 | *Hush* staggers on every sixth round |
| 23 | **Meridian**, 950 | Automatic bullpup at the Picket rack, precise first shot when settled | 73, head ×2.35, 30 / 180 | *Zenith* interrupts on every third round |
| 24 | **Osprey**, 1,450 | Semi-automatic marksman rifle at the Lookout rack, 2.6× scope | 210, head ×3.6, 10 / 70 | *Sightline* pierces an entire line at full aim |
| 25 | **Bastion**, 1,950 | Belt gun at the Riveter rack, brace by crouching | 64, 12 a second, 72 / 216 | *Cinder Belt* ignites dry targets after sustained fire |
| 26 | **Barrage**, 1,450 | Automatic shotgun at the Slam Gun rack, tighter spread when aimed | 8 × 34, 8 / 56 | *Break Point* throws close targets into walls |
| - | **The gaff** | Melee, always there: a boathook. Swing 0.62 s, 130; crouched it hooks legs and drops them | | |
| - | **Rescue line** (belt) | Movement: hook any white ring within 16 m and fly to it in 0.5 to 0.9 s, or hook a body and yank it to you, open to the gaff. Ready again in 6 s | | |
| - | **Carbide tins** (belt) | Dry: a hard bang, 260 within 2.5 m. In water: a gas cloud that drifts 4 m and lights from any flame or spark, 380 | | |

*Checked*, body shots / head shots to kill: Revolver 2/1 at round 1, 7/3 at 10, 11/5 at 20. Rifle 1/1, 2/1, 3/1. Stitcher 3/2, 10/5, 17/9. Refits (damage ×2.6) bring round 20 back to about round 5. Guns stay honest; machines carry the late game.

**The Capstan (signature).** Shoot the anchor into a wall, post or floor (18 m). Now you trail up to 26 m of cable that wraps round anything solid. Run round the crowd. Fire again: the cable snaps tight in 0.35 s and cuts everything inside the loop along its own line, 700 each, doubled if the loop closes. Runners that cross the trailing line fall. A Plater can stand on it and jerk you to a stop: let go with aim. Six shear pins, one a pull; ammunition boxes refill them. *Changes*: running a crowd in a circle stops being escape and becomes the attack. *Keelhaul*: barbed; whatever the loop holds is dragged to the anchor first, over the edge if the anchor is in the sea wall.

**The Lodestone.** Aim to pull loose metal within 12 m: your own spent cases, tins, scrap, fallen plates, net weights. Up to 40 pieces hang in front of you and stop blows while they hang. Fire throws them in a cone, 45 a piece. *Changes*: you fight where you have already fought. It strips a Plater to the bone and throws his plate as one 900 blow. *North*: the pieces orbit you and grind.

**The Lamplighter.** Hold to pour light: 120 a second on one body, up to three freeze and shield their eyes. Aim closes it to a thin beam with double range. It has no ammunition: it fills near any working lamp, and to the brim each time the harbour light sweeps over you (every 12 s, outdoors, power on). Brimming, the next press is one white line through everything, 800. *Changes*: you fight to a clock and out of doors. In a Blackout the only light to steal is a Lantern's. *High Noon*: the beam breaks on the first body into five.

**The Storm Jar.** Throw two stakes; lightning stands between them while they are 3 to 10 m apart: 90 a quarter second to anything crossing. If either touches water, all the water within 8 m is live, **you included**. Aim calls them back. Refill at powered sockets, or hold it up when your hair lifts (3 s before a strike) and catch the bolt for a full jar. *Changes*: you build doors out of lightning. *Black Squall*: four stakes.

**The Foghorn.** Tap: a shove that sends bodies off walls, ledges and the mole. The sea takes them. Hold 1.2 s: a note that breaks bone, 260 and a limb. Aim and fire: throw the sound at a surface; the crowd goes to the echo for 5 s. It cancels a Crier's call. Five breaths, one back every 4 s, every 1.5 s in the wind on the mole. *Changes*: edges become weapons and you move the crowd like cattle. *Undertone*: the held note stays standing in a doorway for 6 s.

**The Fathom.** Lob a lead. Where it stops, a ball of deep water 3 m wide hangs for 2.6 s, draws in up to twelve, then shuts: 420 each. Walk into your own ball and it lifts you over a wall. Five leads, one back for every six kills, free if you fire standing in water. *Changes*: you spend time gathering, then one shot. *Moonpull*: the ball rolls downhill, or along the way you were running.

**They play off each other on purpose.** Foghorn into a Capstan loop. Fathom gathers what the Lodestone throws at. Tins in water plus the Storm Jar. The Line pulls you across a cable you laid. No two of these may ever be blocked by a "machines cannot be combined" rule.

**The Haul** can bring: guns 2 to 4 with half ammunition, any machine you have not built (one in six), a full refill, three tins, or a *Wreck gun* (id 11, a twin wing gun from a sunken floatplane, 200 rounds, 60 damage, 18 a second, you walk while firing; gone when empty).

**Answers.** ● best, ○ works, blank poor, ✕ backfires.

| | Hand | Slip | Crier | Plater | Netter | Buoy | Lantern | Diver |
|---|---|---|---|---|---|---|---|---|
| Revolver, Rifle | ○ | | ● throat | | ○ | ● far off | ○ | hose |
| Slam Gun | ● | ● | | | ● | ✕ | ○ | |
| Stitcher | ● | ○ | ○ | | ○ | ○ | ○ | hose |
| Capstan | ● | | | ✕ stands on it | ● | | ○ | ● wraps her hose |
| Lodestone | ○ | | | ● strips him | ● takes his weights | | | ● holds her boots |
| Lamplighter | ● | ○ | ○ | | | ✕ lights the gas | ● | ○ blinds her |
| Storm Jar | ● | ● in water | | ○ | ○ | | | |
| Foghorn | ○ | ○ | ● | staggers | ○ | ● sends them back | | ○ |
| Fathom | ● | ✕ he swims in it | ○ | ● drags him out of place | ○ | ○ | ○ | |
| Gaff, Line | ○ | ● as he leaps | ● pull him in | | ● cuts the net | ✕ | ○ | ● unhooks the hose |

## 4. The dead

All in work clothes gone to rags, swollen, barnacled, kelp-haired, eyes like wet stone. Each kind must be known by silhouette at 25 m, by walk with no sound, and by sound with no picture. Tells last at least the time given; off-screen, a sound 0.6 s ahead and an edge mark.

| Kind (id) | Body and walk | Tactic | Tell | Answer |
|---|---|---|---|---|
| **Hand** (0) | 1.75 m. Three gaits: walk 1.65 m/s, lurch 3.55, run 7 (7.25 from round 14). Twelve looks: heads, coats, hair, missing parts | Fills space, takes a turn, or goes round to cut you off | Shoulder drops, breath rattles, 0.60 s | Head; leave the gap you see |
| **Slip** (1) | 2.2 m long, limbs like eels. Crawls 3.1, swims 7.5 with its ridge breaking the surface | Only from water. Leaps at your back, runs back to the wet | V of ripples, gurgle, coils 0.7 s | Get out of the water, or hit him in the air |
| **Crier** (2) | Tall, thin, ribs open like a gull's | Keeps 14 m or more, behind others. His call rallies Hands within 18 m. A recent death can bring a new runner with 60% health through a marked entrance | Ribs spread, indrawn breath 1.2 s | Throat, or a counter note, before the breath ends |
| **Plater** (3) | 2.1 m, ship's plate grown into him. 1.9, charge 6.5 | Others walk in his lee. Stands on lines, shuts doorways | Scrapes one foot, 0.9 s | Back and knees; make him charge into stone; strip him |
| **Netter** (4) | Wide, dragging a weighted net | Throws it to hold you 1.6 s, then hauls you towards the water | Two turns overhead, 1.0 s | Slide under, or put a Hand between you; a caught Hand is his problem |
| **Buoy** (5) | Swollen with gas, bobs on the flood or drifts at 3 m on a rope of gut | Drifts to where you are going. Bursts in brine: 40 and two seconds half blind | Creaks, swells for 0.8 s when within 2.5 m | Burst him over *them*: 300 to the dead |
| **Lantern** (6) | A long stooped thing with one light on a stalk, dressed like a man with a lamp | In a Blackout hangs a light like a pick-up or a friend. Three Hands wait round it in the dark | The light swings against the wind and lights nothing behind it | Any light on it freezes it; shoot the bulb and it is yours |
| **The Diver** (7) | 3.0 m in a copper helmet and lead boots, a hose trailing to the sea | Boss, below | | |

**The Diver (Edda).** 5,200 health at round 10, 12,000 at 20, on a bar. Her suit admits 6% damage while she breathes. The **hose** has 900 health through round 15 and 1,500 after that. Find its striped couplings on the ground among the crowd.
1. *Walking the floor.* She comes from the sea side, slow (1.7). Hammer fist 0.9 s, boot stamp ring 1.1 s, hose sweep at shin height 1.0 s (jump).
2. *Short of breath.* Hose cut: she gasps 7 s, helmet open, everything hurts her. Then she sinks into the nearest water and comes up at another shore with a fresh hose.
3. *The bell.* Below 35% she drags the crowd in with her knocking and uses the ground: throws a mooring block, breaks one block of cover. Every blow of hers has a smaller cousin in rounds 1 to 9.
Each time she climbs back onto the island she brings one fresh hose. At round 20 it is reinforced. In the quest's last pulse she climbs the tower and is not killed, but stopped.

**The crowd, so that leading it is a skill.**
- **Three jobs.** *Chasers* follow the shortest way. *Cutters* are sent where you will be in 3 to 5 s, by the flow field from your predicted place. *Keepers*, at most four, stand in the door you use most.
- **Turns.** Only the number in the table may strike together. The rest press, circle, or fill the way out. A better-placed body takes the turn from one that cannot reach.
- **Bodies are solid** to each other, to you and to walls. A crowd therefore has a length: at a run, 24 dead string out over 14 to 18 m. You can push past one Hand, never two abreast.
- **It learns.** Go round the same loop the same way twice without a kill and Tam says "They're going round the other way"; for that round cutters wait at the next door of *that* loop and *that* direction. Turning, crossing the yard or making kills clears it. So a good runner changes loops; a lazy one is boxed in.
- **A runner gains on your run and loses to your sprint.** Backpedal at 4.25 m/s, run at 5.15, aim at 3.55 and sprint at 8.4 for 5 s with a full refill in 3 s. A slide starts at 10.3 m/s and lasts up to 0.47 s. Wade at half speed in 0.8 m of water. The Hand has a base run of 7 m/s and the Slip 7.5.
- **No perches.** Anywhere you can stand they can reach, within 3 s: they climb blocks under 1.3 m, and pull at your ankles on anything higher.
- **Entrances.** The 22 marked entrances include 12 climbs, six boarded windows and four tidal inlets. The director looks for a reachable entrance at least 9 m away (14 m for Lanterns and the Diver), relaxing to 8 m if necessary. An occupied entrance stays closed and each has a 1.5 s cooldown. Slips need 0.28–0.85 m of water at an inlet. A scrape or rattle leads movement by 0.25 s, a splash by 0.4 s. The log map and directional captions use the same positions as the simulation.
- **Last enemy.** Once the queue is empty, a single non-boss enemy at least 10 m away calls after 5 s and every 7 s thereafter. Approaching resets the timer. The caption gives the nearest area when it called.
- **Melee.** Lunges, swipes and pounces lock direction before impact. A sidestep in the final part of the windup clears the attack. Damage checks reach and solid cover at contact.
- **They hurt.** Arms and legs come off; the legless crawl at 1.1 and still grab. The dead that fell whole stay as bodies for 20 s, then the water takes them, so the floor tells the story of the fight.

**Blood.** The dead bleed black-red brine. Spray sticks to walls and to your sleeves, runs down in the rain, pools and joins, and turns the water red where it drains; a wave washes it off. Cuts are true cuts with wet insides. A setting chooses *Full*, *Less* (no severing, half the blood) or *Brine* (dark water only).

## 5. The map

`+x` east, `+z` south, metres; the lighthouse is east, the mole is south. Heights are the floor; nothing walkable lies over anything else except the Lamp Gallery, which is its own floor inside the tower's footprint. The team's single source is this block; `data/map.js` copies it.

```
        W                                N                                E
              +--------- 9 m ---------+
   MESS 0.0   |   D4                  |  D7 (28 deg stairs up)   RADIO TERRACE +3.2
  [#### table]=====[ GENERATOR HALL 0.0 ]=====================>[ wireless hut, masts ]
      |D3          [ turbine | turbine  ]                              | steps, ledge
      |                     |D2                                        v
  BOATHOUSE -1.2  D1  +-- SIGNAL YARD 0.0 --+  D5  LIGHTHOUSE COURT +1.2 (tower, lift to +18)
  [lifeboat cradle]===|  mast, harbour lamp |=====>[ oil tank        (O) ]
      |slip           +----|D9------|D6-----+            | ice stairs
      v (ebb, half)        | sea gate \                  v
  THE REEF -2.0            |           `======>[ ICE CELLAR -0.9 ]
  [wreck of the Merrow]    |                          |D8
      `--- wreck ramp ---> THE MOLE +0.6 [hut W]---[crane]---[fog hut E]   the sea
```

| Tide | Water | Reef -2.0 | Boathouse -1.2 | Cellar -0.9 | All else |
|---|---|---|---|---|---|
| ebb | -2.4 | bare | dry | dry | dry |
| half | -1.6 | 0.4 m, wade | dry | dry | dry |
| flood | -0.8 | shut | 0.4 m | 0.1 m | dry |
| surge | -0.4 | shut | 0.8 m | 0.5 m | waves cross the mole |

The water moves during slack, over 12 s, with a horn first. Water deeper than 0.85 m cannot be entered; a body standing where it comes in is lifted out to the nearest ramp, hurt for 20. You cannot fall off an edge yourself: rails, kerbs and a hand that catches hold stop you, and a wave can only drag you along it. The dead can be thrown over.

**Loops** *(checked: distance through the middle of the rooms, time at a sprint)*

| Loop | Length | Character |
|---|---|---|
| Yard, Boathouse, Mess, Hall | 98 m, 15 s | Indoors, tight, wet from round 3; the best Capstan posts |
| Yard, Hall, Terrace, Court | 85 m, 13 s | High and open; drops off the terrace ledge save 3 s one way only |
| Yard, Court, Cellar | 67 m, 10 s | Short: strong early, boxed first when the crowd learns |
| Yard, Cellar, Mole, sea gate | 90 m, 14 s | Exposed: edges, waves, wind for the Foghorn |
| Yard, Boathouse, Reef, Mole | 122 m, 18 s | Ebb and half tide only |
| The great ring, not using the yard | 215 m, 33 s | Ebb and half tide |

Each room also has an inner loop round its own centre block. 1,632 m² is open to a body. All thirteen passages are 3.5 to 5 m wide, so a crowd of three abreast fills one.

**Places to stand, each with a flaw.** *Yard*: every way out, no wall at your back. *Hall*: power, two lanes and two boarded windows to watch. *Terrace*: height and a drop to escape by; the stairs are one long queue, and Criers love it. *Court*: circle the tower; the sea climbs three sides. *Mole*: long views; no cover from waves.

**False harbours: places that look safe.** The wireless hut porch (one door, and they come over the cliff behind). Either end of the mole (long clear view, no way out). The cellar's ice aisle (narrow, quiet, and the chute opens above). The boathouse cradle (off the floor; it launches). The Lamp Gallery (one lift, and they climb). Each kills a new player once and is a tool for an old one.

**Traps** (power, 30 s run, 45 s rest; they hurt you too): *Burning Glass*, yard, the harbour lamp narrows and walks. *Stator*, hall, arcs between the turbines. *Cradle*, boathouse, the lifeboat runs down the slip through everything. *Deep Freeze*, cellar, doors drop and everything inside slows, then shatters at a blow. *The Hook*, mole, the crane swings four tonnes at chest height. *Sea Valve*, mole, calls one wave now, or at ebb holds the water back 30 s.

**Seen from everywhere**: the dark lighthouse (28 m, east); the harbour lamp on the 11 m mast sweeping every 12 s (yard, middle); red-tipped wireless masts (north-east); the crane's jib (south); two hall chimneys with sparks (north); the *Merrow*'s bow, only when the tide is out (south-west).

**It changes.** Round 1 dusk with a band of copper light under the cloud. By 5 full night. By 8 rain goes sideways and slates lift. By 10 the boathouse doors are gone. By 15 the mole's parapet is broken in two places, which opens two more edges. By 18 a mast leans across the terrace (cover, new line hook). In the finale, stars.

```json map
{
 "cell": 0.5, "x": [-36, 36], "z": [-24, 34], "start": [-8, 5.4, -1.571],
 "tide": { "ebb": -2.4, "half": -1.6, "flood": -0.8, "surge": -0.4 },
 "floors": [
  { "id": "yard", "name": "Signal Yard", "box": [-10, 0, 10, 17], "h": 0 },
  { "id": "boathouse", "name": "Boathouse", "box": [-30, 1, -14, 15], "h": -1.2, "roof": true },
  { "id": "mess", "name": "Mess", "box": [-30, -20, -14, -8], "h": 0, "roof": true },
  { "id": "generator", "name": "Generator Hall", "box": [-8, -21, 8, -7], "h": 0, "roof": true },
  { "id": "terrace", "name": "Radio Terrace", "box": [14, -22, 28, -9], "h": 3.2 },
  { "id": "court", "name": "Lighthouse Court", "box": [15, -4, 35, 10], "h": 1.2 },
  { "id": "cellar", "name": "Ice Cellar", "box": [14, 13.5, 30, 22.5], "h": -0.9, "roof": true },
  { "id": "mole", "name": "The Mole", "box": [-34, 27, 34, 33], "h": 0.6 },
  { "id": "reef", "name": "The Reef", "box": [-32, 18, -10, 23], "h": -2.0 },
  { "id": "gallery", "name": "Lamp Gallery", "ring": [27, 3, 1.6, 4], "h": 18 }
 ],
 "ramps": [
  { "id": "netSteps", "box": [-14, 5, -10, 8.5], "axis": "x", "from": -1.2, "to": 0, "door": "D1" },
  { "id": "hallPassage", "box": [-1.75, -7, 1.75, 0], "axis": "z", "from": 0, "to": 0, "door": "D2" },
  { "id": "bunkSteps", "box": [-26, -8, -22.5, 1], "axis": "z", "from": 0, "to": -1.2, "door": "D3" },
  { "id": "pipeRun", "box": [-14, -16, -8, -12.5], "axis": "x", "from": 0, "to": 0, "door": "D4" },
  { "id": "courtSteps", "box": [10, 2, 15, 5.5], "axis": "x", "from": 0, "to": 1.2, "door": "D5" },
  { "id": "cellarRamp", "box": [10, 13.5, 14, 17], "axis": "x", "from": 0, "to": -0.9, "door": "D6" },
  { "id": "aerialStairs", "box": [8, -17, 14, -13.5], "axis": "x", "from": 0, "to": 3.2, "door": "D7" },
  { "id": "terraceSteps", "box": [20, -9, 23.5, -4], "axis": "z", "from": 3.2, "to": 1.2 },
  { "id": "iceStairs", "box": [21, 10, 24.5, 13.5], "axis": "z", "from": 1.2, "to": -0.9 },
  { "id": "moleStairs", "box": [23, 22.5, 26.5, 27], "axis": "z", "from": -0.9, "to": 0.6, "door": "D8" },
  { "id": "seaGate", "box": [-2, 17, 2, 27], "axis": "z", "from": 0, "to": 0.6, "door": "D9" },
  { "id": "slip", "box": [-25, 15, -20, 18], "axis": "z", "from": -1.2, "to": -2.0 },
  { "id": "wreckRamp", "box": [-20, 23, -16, 27], "axis": "z", "from": -2.0, "to": 0.6 }
 ],
 "blocks": [
  { "id": "mast", "box": [-2, 6.5, 2, 10.5], "h": 1.1, "note": "signal mast plinth" },
  { "id": "boatWinch", "box": [-7.5, 11.5, -4.5, 13.5], "h": 1.2 },
  { "id": "stores", "box": [4.5, 10.5, 6.5, 13.5], "h": 2.4 },
  { "id": "seaplaneWing", "box": [-7, 2.8, -4, 4.3], "h": 1.0 },
  { "id": "cradleBoat", "box": [-25, 5, -19, 11], "h": 2.6, "note": "lifeboat on its cradle" },
  { "id": "longTable", "box": [-26, -15.5, -18, -12.5], "h": 0.9 },
  { "id": "stove", "box": [-30, -20, -27.5, -17.5], "h": 2.2 },
  { "id": "turbineWest", "box": [-5, -17.5, -2, -10.5], "h": 2.6 },
  { "id": "turbineEast", "box": [2, -17.5, 5, -10.5], "h": 2.6 },
  { "id": "wirelessHut", "box": [18, -18.5, 23.5, -13.5], "h": 3.4, "note": "its one door opens for the quest" },
  { "id": "tower", "disc": [27, 3, 4], "h": 17 },
  { "id": "oilTank", "box": [16.5, 6.5, 19, 9], "h": 2.0 },
  { "id": "iceStacks", "box": [18, 17, 26, 19.5], "h": 2.4 },
  { "id": "crane", "box": [-3, 29, 0, 31], "h": 9 },
  { "id": "moleHutWest", "box": [-25, 29, -21, 31], "h": 2.4 },
  { "id": "moleHutEast", "box": [12, 29, 16, 31], "h": 2.4 },
  { "id": "wreckBow", "box": [-27, 19.9, -21, 20.9], "h": 5, "note": "the Merrow: ribs over a keel" }
 ],
 "doors": { "D1": 750, "D2": 750, "D3": 1000, "D4": 1000, "D5": 750, "D6": 1000, "D7": 1250, "D8": 1250, "D9": 1500 },
 "links": [
  { "id": "lift", "kind": "lift", "from": [22, 0.5], "to": [27, 0.2], "power": true },
  { "id": "ledgeTerrace", "kind": "drop", "from": [16, -9.3], "to": [16, -3.5] },
  { "id": "ledgeYard", "kind": "drop", "from": [15.4, 8], "to": [9.5, 8] }
 ],
 "spawns": [
  { "id": "yardWall", "kind": "climb", "at": [-6, 16.4] },
  { "id": "yardWall2", "kind": "climb", "at": [6, 16.4] },
  { "id": "yardStore", "kind": "shutter", "at": [-9.3, 14.8] },
  { "id": "yardRocks", "kind": "climb", "at": [9.2, 6.7] },
  { "id": "slipGate", "kind": "water", "at": [-28.5, 14.2] },
  { "id": "boatWindow", "kind": "shutter", "at": [-29.2, 8] },
  { "id": "messWindow", "kind": "shutter", "at": [-29.2, -12] },
  { "id": "messWindow2", "kind": "shutter", "at": [-19, -19.2] },
  { "id": "hallWindow", "kind": "shutter", "at": [-7.2, -19.5] },
  { "id": "hallWindow2", "kind": "shutter", "at": [7.2, -8.5] },
  { "id": "terraceCliff", "kind": "climb", "at": [27.2, -12] },
  { "id": "terraceCliff2", "kind": "climb", "at": [16, -21.2] },
  { "id": "courtSea", "kind": "climb", "at": [34.2, 1] },
  { "id": "courtSea2", "kind": "climb", "at": [31, -3.2] },
  { "id": "courtRocks", "kind": "climb", "at": [16, 0.5] },
  { "id": "cellarSluice", "kind": "water", "at": [29.2, 18] },
  { "id": "moleSouth", "kind": "climb", "at": [-12, 32.2] },
  { "id": "moleSouth2", "kind": "climb", "at": [8, 32.2] },
  { "id": "moleEast", "kind": "climb", "at": [33.2, 29] },
  { "id": "moleWest", "kind": "climb", "at": [-33.2, 31] },
  { "id": "reefWest", "kind": "water", "at": [-31, 20.5] },
  { "id": "reefEast", "kind": "water", "at": [-11, 21] }
 ],
 "places": [
  { "id": "power", "at": [0, -20.2] }, { "id": "tideBoard", "at": [4, 0.8] }, { "id": "tank", "at": [28.5, 21.6] }, { "id": "hutDoor", "at": [20.75, -13] }, { "id": "boat", "at": [-33, 28.5] },
  { "id": "gun rifle", "at": [-9.2, 12] }, { "id": "gun slam", "at": [-23, -19.2] }, { "id": "gun stitcher", "at": [17, -3.2] },
  { "id": "bench capstan", "at": [-15, 13.5] }, { "id": "bench stormjar", "at": [7.2, -19.5] }, { "id": "bench lamplighter", "at": [27, -20.5] }, { "id": "bench lodestone", "at": [34, -3.2] }, { "id": "bench fathom", "at": [29, 14.4] }, { "id": "bench foghorn", "at": [14, 28.2] },
  { "id": "ink pig", "at": [9.2, 15.5] }, { "id": "ink swallow", "at": [-29, 2] }, { "id": "ink shark", "at": [-15, -19] }, { "id": "ink rope", "at": [-7, -8] }, { "id": "ink star", "at": [15, -10] }, { "id": "ink anchor", "at": [34, 9] }, { "id": "ink holdfast", "at": [15, 18.5] },
  { "id": "shop line", "at": [-29, 13] }, { "id": "shop tins", "at": [3, 15.8] },
  { "id": "haul west", "at": [-28, 32] }, { "id": "haul boat", "at": [-16, 14.2] }, { "id": "haul east", "at": [30, 32] },
  { "id": "trap glass", "at": [3.2, 8.5] }, { "id": "trap stator", "at": [0, -9.5] }, { "id": "trap cradle", "at": [-18.2, 4.4] }, { "id": "trap ice", "at": [17, 21.4] }, { "id": "trap crane", "at": [1, 30] }, { "id": "trap wave", "at": [6, 28] }
 ],
 "rings": [[-9, 4, 5], [9, 1, 5], [0, 26, 5], [-30, 12, 4], [-16, 7, 4], [-22, -14, 4], [0, -14, 5], [17, -9.5, 7], [27, -10, 7], [19, 9, 5], [34, 5, 6], [22, 21, 3], [-1.5, 28.5, 7], [-22, 30, 5], [14, 30, 5], [-22, 18.5, 4], [-10.5, 22, 3]]
}
```

Spots marked `shutter` are windows with five boards. `rings` are white rescue-line hooks: x, z, height above that floor.

## 6. View and controls

**First person by default**, with the whole body: both arms with sleeves and tattoos, legs and boots when you look down, a shadow. Eye 1.68 m, field of view 80° across (60 to 110, setting). Hands do everything: turn cranks, load each round, take the needle, wipe spray off the lens of the lamp. Movement is felt in the hands first and the camera least: at most 1.2 cm of bob, none in comfort mode.

**Third person on a button**: over the right shoulder, 2.6 m back, 0.45 m aside, drawn in by walls (0.35 m sphere), never closer than 0.9 m without fading to first person. The crosshair rule is the one already proved in `design/aim.js`: the round goes to what is in the middle of the picture; if the muzzle cannot reach it the cross turns into a small ✕ at the spot it will hit. Same speeds, damage and spread in both views.

| Job | PS5 pad | Keyboard, mouse |
|---|---|---|
| Move / look | Left / right stick | WASD / mouse |
| Fire | R2 | Left button |
| Aim, or the machine's second action | L2 | Right button |
| Use: buy, open, mend, take (hold 0.25 s) | R1 | F |
| Belt tool: line or tins | L1 | Q |
| Jump, mantle | ✕ | Space |
| Slide, crouch | ○ | C or Ctrl |
| Reload | □ | R |
| Switch weapon | △ | Y or wheel, 1 and 2 for slots |
| Call tide in slack water | Hold △ | Hold X |
| Inspect | Share / Create | I |
| Sprint | L3 | Shift |
| Gaff | R3 | V or E |
| Change belt tool | D-pad right | G |
| First or third person | D-pad up | T |
| Log and map (time stops) | Touch pad or D-pad down | Tab |
| Torch | D-pad left | L |
| Pause | Options | Esc |

One job a button. The shared action is △ held, which only does anything in slack water and only after the weapon has visibly not swapped. Up is up on every device; inversion is an option and starts off. Presses are remembered 0.12 s. The gaff, firing and swapping cut a reload short and keep the rounds already in; sprint, slide and jump do not. At the default pad assistance of 50, a direct hit slows the stick by up to 34% and can follow a moving body at up to 12° per second. Strength scales with the setting from zero to twice this amount. Turning hard releases the assist. Aiming at the Diver’s hose slows the stick without following the suit. The pad inherits the profile layout until the first local edit. Breakwater saves keyboard, mouse and pad bindings in its own logbook. Dead zone and sensitivity remain profile settings. Menus are grids moved by D-pad, stick or arrows, with the focus always visible.

**First minute.** You start at the west of the yard looking east: the mast, the dark lighthouse beyond it, and one Hand climbing the rocks 17 m ahead between you and it. Four prompts, each shown until done once: move, gaff, aim and fire, use. Nothing else is ever explained by a panel.

## 7. The look

**Mood.** A harbour photographed at 1/15 of a second in a gale: black rock, sodium-amber lamps, green sea light, white water. Not grey. Three hues do the work: **amber** is people, **cold green** is the sea, **red** is blood and warnings, so red is never used for scenery.

**Light.** Sky and storm light (soft, blue-green), the harbour lamp (a real moving spot with a shadow and a visible shaft in the rain), working lamps (amber, off until the power is on, off again in a Blackout), lightning, muzzle and machine light. Bounce light is traced ahead of time in Blood on a grid of 74 × 60 × 7 points for sky, dusk band, lightning and 9 lamp groups, and summed each frame by how bright each burns, as `design/glow.js` does. The tower lamp in the ending is a tenth source traced the same way.

**Weather.** Rain in three depths, streaking in light and invisible out of it; splashes only within 14 m; runnels on walls; gusts that lean ropes, coats and rain together (`world.wind`). Water is one surface from the sea into the flooded rooms: swell from Bloodshot's ocean code far out, ripples from bodies and shots near by, foam at walls, blood that spreads and clears, a see-through depth of 0.8 m.

**Materials.** Wet basalt, limed plaster, cast iron with rust under paint, tarred timber, rope, canvas, brass, glass prisms, ice, sea-soaked cloth, dead skin, copper. Built from the eight grain sheets in `design/casts/grain.bin`, plus a wet layer driven by rain, tide line and blood. Everything below the high-water mark carries weed and salt.

**Whole-picture flashes.** One purse, `flash.js`: nothing may brighten or darken the whole picture except through it. At most one a second in practice, never three in any second, never saturated red. Lightning asks the purse too. Comfort mode refuses every request: lightning becomes a slow glow in the cloud over 0.8 s, impact frames become a ring, the camera does not shake.

**Heavy blows** can leave a short burst of ink at the point of contact.
The Capstan loop, a cut hose and a charge into stone can trigger it.
The image outside a circle covering at most 18% of the frame stays
unchanged by the ink pass. A full-strength hit lasts 220 ms and slows
the simulation to 65% for 50 ms. Comfort keeps the pressure ring alone.

**Picture budget at 1512 × 982, scale 2, 24 dead and a boss in view** (16.6 ms; drawn at 0.62 of each side and rebuilt over frames, `pace.js` may go to 0.5).

| Drawing (GPU) | ms | Thinking (CPU, main thread) | ms |
|---|---|---|---|
| Lamp and near shadows (one 1536 map, one 1024) | 1.3 | Rules, one 60 Hz tick (`watch`) | 1.4 |
| Place, 350,000 triangles, at most 90 draws | 2.6 | Bodies (`dead`), 28 living, 24 fallen | 1.3 |
| Dead, at most 420,000 triangles, 8 draws and 3 detail levels | 2.0 | Hands and body (`hands`) | 0.2 |
| Hands and weapon | 0.7 | Spray, casings, stains (`spray`) | 0.6 |
| Water and wet reflections | 1.7 | Sea (`sea`), every second frame | 0.5 |
| Rain, spray, smoke, light shafts | 1.5 | Reading, matrices, draw calls | 2.0 |
| Contact shade, rebuild, bloom, grade, film | 2.6 | Sound, interface | 0.6 |
| **Sum** | **12.4** | **Sum** | **6.6** |

**Loading, 4 s to a playable yard.** Menu over a still picture at once. Castings come in packs by place: `yard`, `hands`, `hand` (the dead) first; the rest stream during rounds 1 and 2 behind shut doors, unpacked by at most three workers, uploaded at no more than 4 ms a frame. Shaders are built in the menu with `compileAsync`, every kind and weapon included, so none is built in a fight. **Added files at most 20 MB**: place 7, dead 3.5, weapons and hands 2.5, light 2.5, Wasm 2, code, fonts none, stills 0.8. `grain.bin` is shared with the Vigil and not counted again.

## 8. How it is built

### Frame

`main.js` collects input, runs `watch.tick` 0 to 3 times at a fixed 1/60 s, blends the last two states, then hands them to the drawing modules. Only `watch` decides anything. Two runs with the same deck, seed and inputs give the same bytes; a test proves it over 20,000 ticks. Time slowing changes how often ticks run, never their length. The camera position goes in as input, so third-person aim is part of the recording.

### Folders

```
breakwater/
  DESIGN.md  index.html  main.js  abi.js  build.sh   (scripts live in the root package.json)
  data/     map.js  guns.js  kin.js  tally.js  shop.js  ink.js  lines.js  deck.js   (deck packs them)
  blood/    watch/   core.blood abi.blood hit.blood nav.blood dead.blood arms.blood cable.blood things.blood
                     tide.blood traps.blood round.blood shop.blood quest.blood package.blood
            dead/    pose.blood fall.blood gore.blood      hands/  hands.blood body.blood clips.blood
            spray/   spray.blood stains.blood cases.blood  sea/    sea.blood
            forge/   shape.blood place.blood dead.blood arms.blood  (one switch each; form numbers below)
            bake/    rays.blood
  wasm/     watch dead hands spray sea forge (.wasm)      casts/  *.bin   light.bin   stills/
  place/    world.js water.js weather.js light.js surface.js
  dead/     horde.js looks.js
  arms/     hands.js weapons.js sparks.js gore.js impact.js
  view/     eye.js lens.js flash.js pace.js foundry.js forge-worker.js
  loop/     input.js hud.js menu.js log.js sound.js voice.js tale.js style.css
  tests/    one file per module      tools/  bot.mjs drive.cjs cast.mjs light.mjs flash.cjs
```

**Reuse.** *Import as they are, never edit*: `design/casts.js`, `design/casts/grain.bin`, `design/pace.js`, `afterglow/preferences.js`, `afterglow/navigate.js`. *Copy and adapt* (other teams are changing them): `lens.js`, `glow.js` to `place/light.js`, `surface.js`, `flares.js`, `smoke.js`, `forge.js`, `cast.js`, `impact.js`, `sound.js` voices; Blood: `forge.blood`, `shape.blood`, `thin.blood`, `grain.blood`, `kin.blood` and `hurt.blood` as the start of `pose` and `fall`, `flow.blood`, `brass.blood`, `impact.blood`, `rays.blood`, `hunt.blood` as the start of `nav`. Bloodshot, sliced at the pinned revision as `afterglow/studio/build.sh` does: two-bone solver and bones, easing, seeded noise, brick mesher, ray tree, and new for this game `sim/fluid/wetmap` (blood and rain on surfaces), `sim/waves/iwave` and `ocean_fft` (water), `sim/pyro/dbm_arc` (lightning and the Storm Jar), `sim/fracture/ejecta` (shattering), `core/field` and `sim/particles/emitter`. Each needs checking for 64-bit sums and allocation before use in play; write a small fixed-size version where a slice does not fit.

### Modules

Six Wasm files, each its own package `breakwater`, own exports and own memory, so four people can build at once. `sh breakwater/build.sh [name...]` builds those named, or all. Wasm files are build products: after a merge, rebuild, never hand-merge.

| File | Exports | When |
|---|---|---|
| `watch.wasm` | `boot(mut State, Deck)`, `tick(mut State)`, `ask(mut State, what: u32)` (1 haul choice, 2 quest step for tests, 3 set round for tests) | 60 Hz |
| `dead.wasm` | `dead(mut DeadPack)` | each frame |
| `hands.wasm` | `hands(mut HandsPack)` | each frame |
| `spray.wasm` | `spray(mut SprayPack)`; task 0 step, 1 clear, 2 lay floor | each frame |
| `sea.wasm` | `sea(mut SeaSurface)`, `sea_words()`, `pilot` | every second frame |
| `forge.wasm`, `bake.wasm` | `sculpt`, `feel`, `grain`; `bake` | ahead of time, and in a worker if a pack is missing |

Allocate `rooms(e, ['SeaPack', e.sea_words()])` for the sea. The public
`SeaPack` comes first. It is followed by the 144 × 116 RGBA texture in
row order and then cached column coefficients. A call to `pilot` alone
only needs the public pack.

`State` below is the public front of `watch`'s memory. Private data follows it in `struct Watch { s: State, nav: NavMind, dead: DeadMind, arms: ArmsMind, tide: TideMind, round: RoundMind, shop: ShopMind, quest: QuestMind, seed: u32 }`; `boot` and `tick` take `mut Watch`, whose size `watch_words()` returns. Each `Mind` is declared in its owner's file. JavaScript never reads past `State`.

**Between the rule files** (all inside `watch`, plain function calls):

| Function | Owner | |
|---|---|---|
| `emit(mut w, Event)`, `roll(mut w) -> f32`, `floor_at(w,x,z) -> f32`, `solid(w,p,r) -> bool`, `ray_place(w,from,dir,far) -> Hit` | core | `core.blood`, `hit.blood` |
| `body_move(mut w)` player walking, sliding, mantling, being pushed; `hurt_me(mut w, amount, from: V3, kind)` | core | |
| `pay(mut w, foe, how)` | loop | every kill goes through it |
| `water_at(w,x,z) -> f32`, `tide_step`, `traps_step` | place | |
| `nav_lay`, `nav_step`, `dead_step`, `dead_enter(mut w, kind, spot) -> u32` | dead | |
| `dead_ray(w,from,dir,far,skip) -> DeadHit { foe, part, t, at, n }`, `dead_near(w,x,z,r,mut out) -> u32` | dead | |
| `dead_hurt(mut w, foe, Blow) -> bool` true if it killed. `Blow { how: u32, part: u32, damage: f32, at: V3, dir: V3, push: f32, plane: V3, height: f32, cut: u32 }` | dead | the only way to hurt the dead |
| `arms_step`, `cable_step`, `things_step`, `arms_give(mut w, id)`, `arms_fill(mut w)` | arms | |
| `round_step`, `shop_step`, `quest_step` | loop | |

`tick` runs: read input, `body_move`, `arms_step`, `things_step`, `cable_step`, `nav_step`, `dead_step`, `tide_step`, `traps_step`, `shop_step`, `quest_step`, `round_step`. Core ships stubs of every function on day one, so each agent's module compiles and runs alone.

### Memory

All words are 32 bits; `u` whole numbers, `f` 32-bit fractions. `name:u5` is five words. Metres, seconds, radians. `Me` and `Input`: yaw 0 faces `-z`, positive turns left (three.js, order YXZ), pitch up is positive. `Foe`: yaw 0 faces `+z`, so yaw is `atan2(dx, dz)` towards its target, as the horde code being copied expects. Offsets below are in words and were *checked* by compiling these structs with the pinned Blood compiler and writing every field.

```text
Input (16 words)
  seq:u@0 held:u@1 pressed:u@2 view:u@3 move_x:f@4 move_y:f@5 yaw:f@6 pitch:f@7 cam_x:f@8 cam_y:f@9 cam_z:f@10 assist:f@11
  choice:u@12 flags:u@13 spare:u2@14
Arm (13 words)
  id:u@0 refit:u@1 mag:u@2 reserve:u@3 charge:f@4 heat:f@5 state:u@6 t:f@7 a:f@8 b:f@9 c:f@10 d:f@11 mods:u@12
Me (63 words)
  x:f@0 y:f@1 z:f@2 vx:f@3 vy:f@4 vz:f@5 yaw:f@6 pitch:f@7 eye:f@8 ground:f@9 wade:f@10 stance:u@11 air:u@12 hp:f@13 hp_max:f@14
  hurt:f@15 hurt_yaw:f@16 slide:f@17 sprint:f@18 mantle:f@19 down:f@20 act:u@21 act_t:f@22 act_len:f@23 slot:u@24 aim:f@25
  kick_x:f@26 kick_y:f@27 spread:f@28 held_by:u@29 target:u@30 target_far:f@31 muzzle_blocked:u@32 salvage:u@33 earned:u@34
  kills:u@35 heads:u@36 gaffs:u@37 ink:u5@38 lifelines:u@43 parts:u@44 belt:u@45 belts:u@46 tins:u@47 line_cool:f@48
  gaff_cool:f@49 use_kind:u@50 use_id:u@51 use_cost:u@52 use_k:f@53 use_why:u@54 streak:u@55 streak_t:f@56 carry:u@57 stride:f@58
  dip:f@59 target_foe:u@60 spare:u2@61
Foe (40 words)
  on:u@0 kind:u@1 state:u@2 act:u@3 u:f@4 x:f@5 y:f@6 z:f@7 yaw:f@8 vx:f@9 vy:f@10 vz:f@11 fwd:f@12 side:f@13 hp:f@14 hp_max:f@15
  role:u@16 lost:u@17 plate:f@18 wet:f@19 shock:f@20 burn:f@21 slow:f@22 tether:u@23 seed:u@24 size:f@25 fresh:u@26 fate:u@27
  blow_x:f@28 blow_y:f@29 blow_z:f@30 nx:f@31 ny:f@32 nz:f@33 nh:f@34 hit_high:f@35 hit_side:f@36 reel:f@37 look:f@38 way:u@39
Thing (16 words)
  on:u@0 kind:u@1 state:u@2 owner:u@3 ttl:f@4 x:f@5 y:f@6 z:f@7 vx:f@8 vy:f@9 vz:f@10 a:f@11 b:f@12 c:f@13 d:f@14 link:u@15
Cable (104 words)
  on:u@0 kind:u@1 count:u@2 state:u@3 tension:f@4 length:f@5 spin:f@6 spare:f@7 node:f96@8
World (65 words)
  round:u@0 phase:u@1 phase_t:f@2 clock:f@3 left:u@4 alive:u@5 tide:u@6 next:u3@7 special:u@10 water:f@11 water_to:f@12 storm:f@13
  wind_x:f@14 wind_z:f@15 sweep:f@16 power:u@17 open:u@18 shut:u@19 shut_t:f@20 trap:u6@21 trap_t:f6@27 haul_at:u@33 haul_t:f@34
  haul_a:u@35 haul_b:u@36 tank:f@37 crane:f@38 crane_to:f@39 quest:u@40 quest_bits:u@41 quest_t:f@42 boss:u@43 boss_phase:u@44
  bolt_t:f@45 bolt_x:f@46 bolt_z:f@47 boat:u@48 boat_t:f@49 over:u@50 night:u@51 boards:u@52 turn_x:f@53 turn_z:f@54 spare:u9@55
  remaining:u@64
Station (4 words)
  x:f@0 z:f@1 radius:f@2 ticks:u@3
Supply (11 words)
  tracking:u@0 gun:u@1 source:u@2 cost:u@3 x:f@4 z:f@5 guide_x:f@6 guide_z:f@7 distance:f@8 expires:f@9 climb:u@10
Mission (17 words)
  mode:u@0 route:u@1 post:u@2 progress:u@3 target:u@4 inside:u@5 stage:u@6 secured:u@7 scores:u2@8 finish:f@10 guide_x:f@11
  guide_z:f@12 distance:f@13 climb:u@14 legacy:u@15 charge:u@16
Event (12 words)
  tag:u@0 who:u@1 kind:u@2 value:f@3 x:f@4 y:f@5 z:f@6 nx:f@7 ny:f@8 nz:f@9 a:f@10 b:f@11
Floor (12 words)
  x0:f@0 z0:f@1 x1:f@2 z1:f@3 h0:f@4 h1:f@5 axis:u@6 door:u@7 zone:u@8 roof:f@9 hole:f@10 reach:f@11
Wall (10 words)
  x0:f@0 z0:f@1 x1:f@2 z1:f@3 base:f@4 top:f@5 door:u@6 floor:u@7 nx:f@8 nz:f@9
Block (7 words)
  x0:f@0 z0:f@1 x1:f@2 z1:f@3 base:f@4 top:f@5 round:u@6
Spot (6 words)
  kind:u@0 id:u@1 x:f@2 z:f@3 zone:u@4 price:u@5
Fitting (5 words)
  bit:u@0 station:u@1 next:u@2 price:u@3 fits:u@4
Link (6 words)
  kind:u@0 needs:u@1 ax:f@2 az:f@3 bx:f@4 bz:f@5
Gun (20 words)
  damage:f@0 head:f@1 rate:f@2 mag:u@3 reserve:u@4 reload:f@5 pellets:u@6 cone:f@7 kick:f@8 pierce:u@9 range:f@10 fall:f@11
  fuel:f@12 refit_damage:f@13 refit_mag:u@14 price:u@15 auto:u@16 single:u@17 extra:u@18 boost:f@19
Kin (12 words)
  hp:f@0 walk:f@1 run:f@2 girth:f@3 tall:f@4 mass:f@5 reach:f@6 harm:f@7 windup:f@8 recover:f@9 turn:f@10 pay:u@11
Tally (16 words)
  count:u@0 alive:u@1 gap:f@2 hp:f@3 lurch:f@4 run:f@5 tide:u@6 special:u@7 slip:u@8 crier:u@9 plater:u@10 netter:u@11 buoy:u@12
  lantern:u@13 turns:u@14 cutters:f@15
Gore (12 words)
  kind:u@0 foe:u@1 x:f@2 y:f@3 z:f@4 nx:f@5 ny:f@6 nz:f@7 amount:f@8 speed:f@9 wet:f@10 spare:u@11
Mark (10 words)
  head_x:f@0 head_y:f@1 head_z:f@2 core_x:f@3 core_y:f@4 core_z:f@5 grip_x:f@6 grip_y:f@7 grip_z:f@8 lamp:f@9
Mote (8 words)
  x:f@0 y:f@1 z:f@2 size:f@3 spin:f@4 life:f@5 kind:u@6 tone:f@7
Stain (12 words)
  x:f@0 y:f@1 z:f@2 nx:f@3 ny:f@4 nz:f@5 size:f@6 turn:f@7 kind:u@8 wet:f@9 age:f@10 stretch:f@11
```

```text
State (6295 words)
  @0 input: Input
  @16 me: Me
  @79 arms: [Arm; 2]
  @105 foes: [Foe; 32]
  @1385 things: [Thing; 96]
  @2921 cables: [Cable; 2]
  @3129 world: World
  @3194 mission: Mission
  @3211 event_count: u32
  @3212 events: [Event; 256]
  @6284 supply: Supply
Deck (4259 words)
  @0 seed: u32
  @1 floors_n: u32
  @2 walls_n: u32
  @3 blocks_n: u32
  @4 spots_n: u32
  @5 links_n: u32
  @6 tide: [f32; 4]
  @10 start: [f32; 3]
  @13 floors: [Floor; 32]
  @397 walls: [Wall; 160]
  @1997 blocks: [Block; 48]
  @2333 spots: [Spot; 96]
  @2909 links: [Link; 16]
  @3005 guns: [Gun; 27]
  @3545 kin: [Kin; 8]
  @3641 tally: [Tally; 32]
  @4153 doors: [u32; 12]
  @4165 inks: [u32; 8]
  @4173 mods: [Fitting; 10]
  @4223 mode: u32
  @4224 posts: [Station; 8]
  @4256 voyage: [u32; 3]
DeadPack (30380 words)
  @0 count: u32
  @1 dt: f32
  @2 water: f32
  @3 calm: u32
  @4 eye: [f32; 4]
  @8 foes: [Foe; 32]
  @1288 hits_n: u32
  @1289 hits: [Event; 64]
  @2057 floors_n: u32
  @2058 blocks_n: u32
  @2059 floors: [Floor; 32]
  @2443 blocks: [Block; 48]
  @2779 first: [u32; 8]
  @2787 many: [u32; 8]
  @2795 gore_n: u32
  @2796 gore: [Gore; 64]
  @3564 marks: [Mark; 32]
  @3884 rows: [f32; 26496]
HandsPack (1531 words)
  @0 dt: f32
  @1 third: u32
  @2 water: f32
  @3 ground: f32
  @4 me: Me
  @67 arms: [Arm; 2]
  @93 cables: [Cable; 2]
  @301 eye: [f32; 6]
  @307 bones: [f32; 960]
  @1267 parts: [f32; 256]
  @1523 muzzle: [f32; 8]
SprayPack (34250 words)
  @0 dt: f32
  @1 task: u32
  @2 water: f32
  @3 gore_n: u32
  @4 motes_n: u32
  @5 stains_n: u32
  @6 wind: [f32; 2]
  @8 floors_n: u32
  @9 walls_n: u32
  @10 floors: [Floor; 32]
  @394 walls: [Wall; 160]
  @1994 gore: [Gore; 128]
  @3530 motes: [Mote; 3072]
  @28106 stains: [Stain; 512]
SeaPack (67087 words)
  @0 dt: f32
  @1 clock: f32
  @2 water: f32
  @3 storm: f32
  @4 wind: [f32; 2]
  @6 pokes_n: u32
  @7 spare: u32
  @8 pokes: [f32; 256]
  @264 ground: [f32; 16704]
  @16968 height: [f32; 16704]
  @33672 foam: [f32; 16704]
  @50376 blood: [f32; 16704]
  @67080 launch: [f32; 7]
```

**Codes.**
- `held`, `pressed` bits: 0 fire, 1 aim, 2 jump, 3 slide, 4 sprint, 5 reload, 6 swap, 7 use, 8 gaff, 9 belt, 10 change belt, 11 call the tide, 12 torch. `view`: 0 first, 1 third. `flags`: 1 pad, 2 comfort.
- `Me.mantle` is normalized progress for a vault, a ledge descent or a rescue swing. The traversal duration lives in `LegsMind.mantle_len`. Starting a reload or drawing a weapon can change `Me.act_len` without moving the player along the cable.
- `Me.stance` 0 stand, 1 crouch, 2 slide, 3 mantle, 4 on the line, 5 down. `act` 0 none, 1 fire, 2 reload, 3 swap, 4 gaff, 5 belt, 6 use, 7 ink, 8 crank, 9 grabbed. `target` 0 none, 1 place, 2 body, 3 head or weak spot, 4 Diver’s hose. `belt` 0 none, 1 line, 2 tins. `parts` bits by machine id minus 5.
- `Foe.kind` 0 to 7 as in section 4. `state` 0 entering, 1 moving, 2 winding up, 3 recovering, 4 reeling, 5 held, 6 crawling, 7 down but whole, 8 dead. `act` 0 roam, 1 swipe, 2 lunge, 3 grab, 4 leap, 5 call, 6 charge, 7 net, 8 burst, 9 lure, 10 fist, 11 stamp, 12 sweep, 13 throw, 14 gasp, 15 climb, 16 batter. `u` runs 0 to 1 up to the blow, 1 to 2 after. `role` 0 chaser, 1 cutter, 2 keeper. `lost` bits 1 right arm, 2 left arm, 4 right leg, 8 left leg, 16 head, 32 plate. `fate` 0 alive, 1 fall, 2 part, 3 burst, 4 behead, 5 taken by the sea, 6 shattered.
- `Foe.look` carries the Buoy's height. For standing bipeds other than the Diver it controls the point-blank brace, from 0 at 1.38 m to 1 at 0.74 m. The movement pass measures the gap after resolving contact. Both head targets and the animated spine use this weight.
- `Arm.charge` 0 to 1 is what a machine runs on (light, lightning, breath, leads, pins, pieces); `state` 0 idle, 1 working, 2 held, 3 full. `a` to `d` by machine: Capstan cable out, loop closed 0 to 1, bodies in it, anchor thing; Lodestone pieces, pull; Lamplighter width, target foe; Storm Jar stakes out, span is good; Foghorn hold 0 to 1; Fathom fuse. Unused ones are 0.
- `Me.use_why` 0 allowed, 1 too poor, 2 no power, 3 needs a part, 4 no charge, 5 no place left on your skin, 6 busy. `carry` 0 none, 1 to 3 prism. `ink` holds up to five of 1 pig, 2 holdfast, 3 swallow, 4 shark, 5 anchor, 6 star, 7 rope.
- `Thing.kind` 1 cable anchor, 2 stake, 3 lead, 4 water ball, 5 tin, 6 gas, 7 flare, 8 net, 9 brine, 10 echo, 11 scrap, 12 mooring block, 13 drop, 14 prism, 15 standing note, 16 light line.
- `World.phase` 0 slack, 1 fighting, 2 turn, 3 ending, 4 boat. `special` 0 none, 1 Blackout, 2 Big Water, 3 The Hush, 4 the Diver. `tide` 0 ebb, 1 half, 2 flood, 3 surge. `over` 0 no, 1 dead, 2 relieved, 3 brought home, 4 kept the watch, 5 signal sent, 6 Diver defeated, 7 roll complete, 8 mailboat away. `open` bit n is door D(n+1). `trap` states 0 off, 1 running, 2 resting; order glass, stator, cradle, ice, hook, wave.
- `Spot.kind` uses 1 for a climb, 3 for a shutter and 5 for a tidal inlet. Types 2 and 4 are reserved. Other spots use 10 power, 11 board, 12 tank, 13 hut, 14 boat; 20 gun, 21 bench, 22 ink, 23 line, 24 tins, 25 haul, 26 trap, 27 ring.
- `DeadPack.rows`: 72 rows (32 living, 40 fallen) of 368 words: 22 bones of 16 (three rows of a matrix, then a cutting plane), then 16 of state (kind, look seed, fade, wet, burn, shock, light 0 to 1, detail level, and 8 spare). `HandsPack.bones`: 60 bones of 16: 0 to 23 the arms and fingers, 24 to 45 the body, 46 to 59 weapon parts.

### Last moments

At 60 Hz, Watch event 50 identifies the attacker by slot. The page
distinguishes occupants of a reused slot by the entrance event and the
appearance seed. Source types 0–7 correspond to `Foe.kind`. Types 32–42
are the mooring block, explosion, live water, wave, lightning, deep
water, burning glass, stator, cradle, freeze and hook. The chart never
assigns one of these to a nearby enemy. It stores at most 192 recent
poses, including one every third tick and one on each tick with damage.
The fatal hit freezes the chart. Rescue clears the pose history, and
starting another run clears the tracked entrances too.

**Events** (`tag`; `who` is a foe slot or 255). Drained by the page after each tick; nobody but the owner emits a tag.

| Tags | Owner | |
|---|---|---|
| 1 shot (kind gun, muzzle at x y z, end at n), 2 dry, 3 reload_part (kind step), 4 swap, 5 swing, 6 cable_out, 7 cable_cut (value bodies, a closed 0..1), 8 pulled, 9 thrown, 10 beam, 11 stake, 12 arc, 13 horn (kind tap, note, echo), 14 ball_open, 15 ball_shut (value bodies), 16 tin, 17 gas_lit, 18 line_out, 19 line_home, 20 jar_full | arms | |
| 30 hit (who, kind part, value damage, at, n), 31 felled (kind how, value fate), 32 severed (value limb), 33 windup (who, kind act), 34 call, 35 leap, 36 charge_wall, 37 net, 38 burst, 39 lured, 40 enter (kind way in), 41 batter, 42 board_off, 43 hose_cut, 44 boss_phase, 45 learned (kind loop), 46 distant last enemy (who, kind, at) | dead | |
| 50 hurt_me (value damage, n toward source, a source type, b range, who attacker slot or 255), 51 down, 52 up, 53 step (kind ground), 54 jump, 55 land, 56 slide, 57 splash, 58 hit_place (kind material, at, n) | core | |
| 60 tide (kind), 61 wave_warn, 62 wave, 63 lightning (at), 64 trap_on, 65 trap_off, 66 power, 67 break (kind which piece of the map) | place | |
| 80 round (value), 81 cleared, 82 turn, 83 special, 84 paid (value, kind how), 85 poor, 86 bought (kind spot kind, value id), 87 door, 88 bulkhead, 89 inked, 90 haul, 91 built, 92 refitted, 93 page, 94 quest (value step), 95 line (value index in `lines.js`), 96 boat, 97 over, 98 deed, 99 fitted (kind mod bit, value gun id), 100 selected (kind mod bit) | loop | |

### Gunsmith

The two benches have spot kind 28 and start at Extended mags and Rapid
fire. Each remembers its own selection in `Me.spare[0..2]` for that run.
The change-tool button cycles the focused bench. Releasing Use is required
after a change of fitting or weapon. The deck supplies each choice’s bit,
station, next choice, price and compatible weapon mask. The current offer
is in `Me.use_id`, with reason 23 for incompatible and 6 for fitted.
`Arm.mods` stores purchased bits. Refitting and swapping preserve them.
Replacing a weapon clears them. The [gunsmith table](README.md#fit-out-a-picket)
lists prices, effects and controls.


**Sculpture numbers** (`forge`): 100 to 159 place, 200 to 239 the dead, 300 to 399 weapons and hands, 1 switch file each, layers as in `design/cast.js`.

### Who owns which files

First, **core** (one agent, before the four): `index.html`, `main.js`, `abi.js`, `build.sh`, `blood/watch/{core,abi,hit}.blood` and `package.blood`, stubs of every other Blood file, `data/{map,deck}.js`, all of `view/`, `tests/{abi,core,replay}.test.js`, `tools/drive.cjs`, and the shared files named below. When core is done a grey-box yard is playable with the revolver, the gaff and walking Hands. After that these files are frozen; ask for a change in your report.

| | Files it alone may edit |
|---|---|
| **A. Place and light** | `blood/watch/{tide,traps}.blood`, `blood/sea/`, `blood/forge/place.blood`, `blood/bake/`, `place/`, `casts/{yard,west,north,east,south,tower}.bin`, `light.bin`, `tools/light.mjs`, `tests/{map,tide,traps,light}.test.js`; and `data/map.js` once core has handed it over |
| **B. The dead and their motion** | `blood/watch/{nav,dead}.blood`, `blood/dead/`, `blood/forge/dead.blood`, `dead/`, `data/kin.js`, `casts/dead.bin`, `tests/{nav,dead,crowd,pose}.test.js`, `tools/crowd.mjs` |
| **C. Weapons, hands and effects** | `blood/watch/{arms,cable,things}.blood`, `blood/hands/`, `blood/spray/`, `blood/forge/arms.blood`, `arms/`, `data/guns.js`, `casts/{hands,arms}.bin`, `tests/{arms,cable,hands,spray}.test.js` |
| **D. Systems, interface, sound and story** | `blood/watch/{round,shop,quest}.blood`, `loop/`, `data/{tally,shop,ink,lines}.js`, `stills/`, `tools/{bot.mjs,flash.cjs}`, `tests/{round,shop,quest,menu,input,sound}.test.js` |

Edges that need care: **blood** is made by B (`gore` in `DeadPack`: where, which way, how much) and drawn by C (`SprayPack`); C sends pools near water to A as `pokes` of kind blood. **Lights** from weapons go through `view/`'s flare list, never a new three.js light. **Water** drags: A answers `water_at`, core and B slow the bodies. **The Diver's hose** is B's; it reuses `cable_step`'s solver through the second `Cable`. The Rescue Line draws on the first, and cannot be out while the Capstan is; the Capstan's line wins. **Traps** hurt through `dead_hurt` and `hurt_me` only.

**Shared files outside this folder**, core only, a few lines each: the `wwii` entry in `afterglow/themes.js` gains `href: '/breakwater'` and `afterglow/menu.js` follows it when present and online (a saved `wwii` choice falls back to Station 07 as the lobby's backdrop; the offline file keeps the old skin); the route in `serve.js`, `Caddyfile` and `deploy.sh`; a `breakwater` list in `site.js`, also left out of `tools/offline.mjs`; scripts `build:breakwater`, `test:breakwater`; the import walk in `afterglow/tests/server.test.js`. Nothing in `design/`.

### Done means

| Check | How |
|---|---|
| Same inputs, same bytes over 20,000 ticks | `replay.test.js` |
| No two bodies closer than the sum of their radii less 3 cm, none in walls, over ten minutes of 28 | `crowd.test.js` |
| Three-minute loops by a bot on each of the six loops: nobody stuck over 3 s; the same-way runner is boxed in by round 11, the runner who turns is not | `tools/crowd.mjs` |
| No blow from out of view without 0.6 s of sound and mark, over 100 bot runs | `tools/bot.mjs` |
| Plain bot dies in rounds 5 to 9, good bot 12 to 18, quest bot finishes; no single weapon gives more than 35% of late kills | `tools/bot.mjs` |
| Every weapon kills, refits and is answered as the table says | `arms.test.js` |
| The round lands where the cross is, both views, within 2 cm at 10 m | `drive.cjs` |
| 60 a second in the budget scene, no frame over 34 ms after the first 5 s, ready in 4 s | `drive.cjs` on this Mac, quiet, stated with its load |
| At most 3 whole-picture flashes in a second; none from effects in comfort mode | `tools/flash.cjs` |
| Somebody looked at the pictures and played ten rounds with a pad | said in the report, by whom |

## 9. If time runs short

Cut in this order, whole, never half-made: wreck gun, oaths, second book, Deep Freeze and Sea Valve, Buoys, The Hush. Never cut: tide, Capstan, crowd rules, the Diver, one ending, hands with tattoos.

## 10. What was checked, and what was not

Checked on 30 Dec 2026 by scripts kept outside the project (`shared/siege/map.mjs`, `econ.mjs`, `abi.mjs`): the plan's rooms do not overlap; every passage is at least 3.5 m wide and at most 33°; the loop lengths; which rooms flood; all 26 ways in (core added a 27th, the yard window) and 32 places stand on open floor; from every open spot sampled (2,182) ways in lie 9 to 34 m off in clearly different directions, **with every door open and every tide's spots counted** (core must repeat this per round and per set of open doors); crowd, health, pay and blow counts in section 2 and 3; the memory layout, all fields at the ends of their arrays.

Not checked: that any of it is fun, the millisecond budget, the bot results, whether the Bloodshot files newly named here slice cleanly, sight lines (planned, not traced), and whether the invented names are already in use somewhere. A person should do a name search before release, as for the Vigil.
