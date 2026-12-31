# Breakwater

Play the WWII siege at `/breakwater` or use the WWII card in the lobby. Start in
the Signal Yard. The first Hand can sprint, so keep moving. Look for the
illuminated racks on the wall by Generator Hall. On the classic racks the Signal .45 costs 350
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

## Pick a run

![Six runs on Outpost 44.](frames/runs.jpg)

Open **Runs & campaign** on the title screen. Use the D-pad or arrows to compare
the six cards. Choose a weapon separately in **Armoury**. The four
branching stories fill the starting reserve, offer a decision after the
first wave and record a best time for each ending and wind. **Records** keeps the wireless
messages from endings you’ve found. The timer stops when the objective is
complete and pauses during menus.

| Run | What to do | What changes on the second wave |
|---|---|---|
| The Long Call | Keep going, find the keeper or take a boat from round ten | Full island story, tides and ongoing survival |
| Last Boat | Recover cargo, clear three waves and board at the west end of the Mole | Fuel shortens the defence to 30 seconds. Dressings give a lifeline and a 45-second defence |
| Dead Air | Stand in three radio circles and clear the waves | Take the 30-second wide signal in Generator Hall or 20 seconds in the flooded Boathouse |
| Bell Hunt | With a refitted gun, break the escort, cut the hose and shoot the Diver’s helmet | Choose dry ground with faster reloads and more ammunition, or the flood with Rapid Fire and a brake |
| Six Names | Fill both tallies in each of three pairs of modern guns | Send the names for double headshot marks, or tear out the page for double marks within four metres |
| Dead Letters | Survive two minutes, chain kills and deliver a letter | The next bell brings fresh ammunition and a faster wave |

In the branching stories, follow the amber arrow. It points along open passages. The **Map** marks
the target and **Orders** repeats the current job. In Last Boat, hold
**F** or **R1** to take cargo and again to board. Reload when Joss blows
the horn. If you have fewer than two spare magazines, she sends one
for your current gun, up to its reserve limit. The boat waits if you
leave the landing. In Dead Air, leaving
a circle pauses progress. Each headshot kill inside saves one second.
At one and two thirds, feedback staggers light enemies in the circle.

Each pulse charges your boathook. When **Charged hook** appears, hit
a body with **V** or **R3** while you're inside the circle. The shock
knocks down other standing Hands within 4.5 metres, even behind you.
Walls stop it. A miss, a lone target or swinging outside the circle
keeps the charge. You can keep one charge and use it after sending.
It expires when you move on to the next station.

![Joss leaves the west landing with the injured crew aboard.](frames/launch.jpg)

### The Seventh Voice

![Joss calls for help at the start of The Seventh Voice.](frames/voyage.jpg)

Someone answers the roll from a boat that hasn't sailed yet. Select
**The Seventh Voice** in **Runs & campaign** to follow the same crew
from Last Boat through Six Names. If you still have the revolver, the
campaign offers a Meridian for this trip. Either start leaves your
Armoury selection alone. Choose another modern gun in the Armoury first
to take it instead. Choose **Calm** on the title screen before starting
for longer warnings.

The two replies after wave one show what you gain now and in the next
chapter. Each of the 16 possible routes has a different account of what
happened, with four possible fates for the keeper. Open **Records** to
reread your unlocked accounts and see your best time on each wind.

| Chapter | First choice carried forward | Second choice carried forward |
|---|---|---|
| Last Boat | Fuel saves two seconds per headshot kill in a signal | Dressings heal 25 at each of the two pulses |
| Dead Air | The engineer keeps the helmet open for nine seconds | The deckhand refills your held firearm when you cut the hose, provided it takes spare rounds |
| Bell Hunt | Both slings gain Extended Mags and Fast Reload | Both slings gain Rapid Fire and a Muzzle Brake |
| Six Names | Broadcast the roll | Erase the names |

Every completed chapter saves a checkpoint in this browser. Falling or
reloading the page takes you back to the start of the current chapter
with the same seed, kit, starting gun and wind. Only winning attempts
add time. Choose **Start over** and confirm to replace the checkpoint
with your current loadout. Standalone and daily records stay separate.

Listen for the crew at the start of each chapter. They tell you how
your last decision affects the fight. On Squall and Gale the final
patrol in the campaign brings a Crier and six more runners. Calm and
standalone Six Names keep the smaller patrol.

### Dead Letters

![Taking aim with a refitted Barrage on the second bell.](frames/letters.jpg)

Choose a gun in **Armoury** and take a two-minute watch. The island
opens with power on. You have one modern refit with **Extended Mags**
and **Rapid Fire**. If you prefer classic weapons in other modes, the
keeper lends you a Meridian here. The loan leaves your usual choice alone.

The first bell starts the clock. Every 40 seconds a fresh wave comes
through the regular entrances and your reserve fills. Load your magazine
yourself. Spend the first few seconds of the last wave making space.
Keep an exit open.

Each kill earns 10 points. The multiplier climbs from 1× to 4× when
you keep kills within 3.2 seconds. The bar shows how long you have.
An envelope under the sights means the target meets your gun’s
condition. Finish it with a qualifying shot for double points. At 4×,
each such kill also returns one spare round, up to the normal reserve
limit. A trap or the hook can keep the chain alive.

| Gun | How to double the points | Kills needed for the letter |
|---|---|---:|
| Kestrel | Finish with a headshot | 8 |
| Vectorline | Move at 2 m/s or faster when you fire | 45 |
| Meridian | Settle the sights before the kill | 30 |
| Osprey | Shoot from 10 m or further | 10 |
| Bastion | Shoot while crouched | 20 |
| Barrage | Shoot within 4 m | 18 |

Survive to deliver the letter. **Records** saves high scores even if you
fall, separately for each gun and wind. A delivery on any wind opens
the letter. Deliver all six to hear back from shore.

### Six Names

Your starting gun determines the order. A classic selection starts this
run with the Kestrel. Each pair comes plated and fully loaded. Switch
with **Y** on the keyboard or **△ / Y** on a controller. Tap **1** or **2**
to draw a specific gun. A point goes to the gun that made the kill, even
if the Cinder Belt keeps burning after you switch.

| First sling | Second sling |
|---|---|
| Kestrel | Osprey |
| Vectorline | Bastion |
| Meridian | Barrage |

Get **4 marks per gun** in wave one, **6** in wave two and **8** in wave
three. Complete a tally to recover its owner's tag. Read it in **Records**
even if you fall. After the first wave, choose between armoured crew in
a blackout and runners at high tide. Finish both tallies and clear the
remaining enemies to move on.

The pair stays with you for the wave. A fitting follows its sling to
each compatible gun. The Gambler starts with Extended Mags in place of
the Boat Rifle. A gun with an unfinished tally gets a spare magazine if
you run completely dry. You still need to reload.

### Catch up on the radio

Open **Keeper’s log → Radio**. From the map, press left or the left
bumper once. The log pauses play. The latest 24 calls appear in reverse
order with the time in the current watch, even with subtitles off.
When you start again, the calls clear. Recovered tags and episodes of
**The fourth tap** stay in this browser. An interrupted call that
never reached you stays undiscovered.

In Six Names a completed tally prompts a memory of the person who
carried that gun. In The Long Call, clear round 30 to begin a second
story in twelve calls between the island and the boat. The archive
shows the first missing call and how to hear it.

### Survival and daily challenges

From round 20 of **The Long Call**, choose an oath every five waves.
Each one changes the rules for both sides. Once you have four, renew
the oldest or trade it for a different one. The log shows the active
rules. A daily oath stays with you all night.

**Tonight’s tide** has its own classic loadout and survival schedule. A
daily or short run leaves the player’s chosen run and weapon intact.

## Read the next attack

![The first runner climbs the marked wall in Signal Yard. Entrance captions are set to All nearby.](frames/entrance.jpg)

Learn the red and ivory chevrons. The island has **22 fixed entrances**
at 12 wall climbs, six boarded windows and four tidal inlets. Open the log
with **Tab** or **D-pad down** to see all of them as red triangles. When
starting in the yard, watch the high wall between the lighthouse and the mast.

Listen for a scrape, rattling boards or a splash. The warning comes from
the entrance before the body crosses it. **Settings → Entrance captions**
defaults to **Behind you**. Choose **All nearby** for directions even when
facing an entrance, or **Off**. The arrow stays with the sound as you turn.
It expires after 1.25 seconds.

- New arrivals need a reachable entrance at least eight metres away.
  Watch the tide. Slips only enter where water covers the inlet.
- A Crier can call in a weakened runner after a nearby death. It uses
  the same warning and climb as other Hands. The counter includes queued
  specialists as well as the enemies already on the island.
- When one ordinary enemy remains at least ten metres away for five seconds,
  listen for a groan. With subtitles on, the round counter briefly names the
  nearest room. The hint follows the sound every seven seconds if the enemy
  stays distant. A wounded crawler keeps its own speed.
- Look for the red warning at the side or rear when a Hand starts its
  swing. It appears during the wind-up and clears after the blow. If
  several enemies are in the same direction, the attack takes priority.
- Sidestep a Hand once its shoulder drops into the swing. Slips commit to
  their leap during the coil. Solid cover can stop both attacks.
- Let the Netter lead your run, then break left or right. Dodge a charging
  Plater at the wall to knock its plate loose. Break the Diver’s hose with
  a shot or the boathook, then switch to the helmet.
- If a Netter catches you, press **V** or **R3** to cut the net with
  the boathook. A rescue line to a ring or the Netter also breaks the
  hold. For a Hand, turn to face it before you strike.
- You can reload or switch weapons during a vault or on a rescue
  line. The movement and the weapon keep their own timing. A normal
  vault takes 28 ticks, a running vault 21 and a running vault with
  Swallow 14. A stock Bastion reload still takes 161 ticks.
- After knocking a Hand flat, sprint and jump over it with **Space**,
  **×** on PlayStation or **A** on Xbox. Take the gap before it starts
  sitting up. Standing enemies and heavier bodies still block the way.
- A pack can learn two complete circuits of the same loop. Cut across it,
  reverse course or take one of them down to break the pattern.

### Find out what hit you

When you fall, replaying the run is still the first option. Open
**Last moments** to see up to eight seconds on a map of the real
passages. Teal marks your heading and track. The ring and dashed
line follow the attacker for the selected hit. The diamond marks its entrance, which
may predate the clip. Other enemies entering the island appear as
hollow dots. The reported direction is relative to where you were
looking when you took the hit.

Choose **Play**, drag the time bar or step half a second with the
left and right arrows or D-pad. Use the shoulder buttons or the
previous and next hit buttons to jump to damage. Esc, B or ○ takes
you back to the results. The map stays in memory for that screen.
No video is recorded.

### Fight the Diver

Wait for the Diver to land. The light bands on her air hose turn
teal when you can hurt it. The reticle gains a matching dashed ring
over a clear shot. Fire at any visible section, or reach it with
the boathook at your feet. The suit absorbs 94% of incoming damage
until you sever the hose.

Before the last cut, line up a view of the helmet and reload or
have a full second gun ready. You have about seven seconds to do
damage, nine with the engineer. The deckhand can refill your gun
at the cut. Survival shows the hose and opening under her health
bar. Bell Hunt uses the objective card. She returns with one new
hose each time. From round 20 that hose is reinforced.

## Choose a weapon

![The Armoury with six modern starters and the classic revolver.](frames/modern.jpg)

Open **Armoury** on the title screen. Use the arrow keys or D-pad and
confirm a weapon, or click a card. The game remembers it separately from
your starting kit. Pick **Keeper’s Revolver** for the original racks.
The daily challenge **Tonight’s tide** always uses that classic set.

A modern starter changes six wall racks for the night. In The Long Call, Kestrel starts
with full reserves. The other five start with one spare magazine. Hold
**F** or **R1** at a matching rack to refill ammunition for half the
listed price before plating. After plating, a refill costs 4,500 salvage.
All six take Extended Mags and Rapid Fire.

| Weapon | What to try | Rack | Salvage |
|---|---|---|---:|
| Kestrel | Aim the reflex pistol in 83 ms | Generator Hall gate | 400 |
| Vectorline | Strafe with the suppressed PDW | Lighthouse Court | 1,100 |
| Meridian | Aim and pause a quarter second between bursts for a precise first shot | Generator Hall gate | 950 |
| Osprey | Line up three targets in the 2.6× scope | Radio Terrace | 1,450 |
| Bastion | Crouch to steady the 72-round belt gun | Lighthouse Court | 1,950 |
| Barrage | Aim the automatic shotgun to tighten its pattern | Mess | 1,450 |

For a round-13 Hand (428 HP) at nine metres, the median time from
first shot to kill with an aimed Meridian was 0.48 s stock and 0.38 s
with Extended Mags and Rapid Fire. Osprey killed with one head hit.
The Barrage took 0.25 s for body shots at four metres and 0.72 s at nine,
down from 0.95 s at nine. These controlled trials used seeds 11, 22 and 33.

Two Barrage pellets land near the sight. The other six spread around it
in a pattern that rotates with each shell. In 96 paired runs, a bot with
the stock shotgun finished 59 runs, up from 40 with the old spread. The
comparison used Squall and Gale, two routes per story, seeds 31–38, no
purchases and the regular pilot. Bell Hunt refits the gun automatically.
This measures one play style.

![Meridian in hand at its illuminated ammunition rack.](frames/meridian.jpg)

### Find ammunition in survival

Open **Map** with **Tab** or **D-pad down**. Select **Track ammo** for
the gun in hand. Press **R** (your reload binding), **□** on PlayStation
or **X** on Xbox, or click the card. While the log is open, **Q** and **F**
turn the pages. The arrow keys also turn and scroll the pages.

Switch weapons to cover the trip. The pin stays with the original gun.
It shows the price and the next turn through open passages, and suggests
a vault when you reach a low obstacle. If the rack is behind a closed door
the map still marks the room. A reachable loose box takes priority while
there's time to pick it up. Run over it to refill both weapons for free.
A rack still needs the normal purchase. A full reserve, replacing the gun
or choosing **Stop tracking** clears the pin.

### Try a refit

Bell Hunt, Six Names and Dead Letters issue plated guns immediately. In survival, spend
salvage at the plating tank. The label above your ammunition shows when
a technique works.

The magazine counts show stock and Dead Letters capacity. Aim times
start at full sprint and end when the sights settle. The second time
is how long they take to lower. Both loadouts gave the same times
in the yard. All fired on the first 60 Hz step when the trigger was
pressed during a sprint.

| Gun | Refit | Rounds | Aim in / out | Technique |
|---|---|---:|---:|---|
| Kestrel | Double Take | 15 / 29 | 83 / 83 ms | Head hits feed a reserve round into the magazine and ready the next shot sooner. |
| Vectorline | Hush | 32 / 64 | 100 / 83 ms | Move quickly when the sixth round staggers a target to catch two more nearby. |
| Meridian | Zenith | 30 / 57 | 117 / 83 ms | Pause a quarter second. Land an aimed headshot and keep aiming for two quick piercing shots. |
| Osprey | Sightline | 10 / 21 | 167 / 133 ms | Aim fully through a line of enemies. Hit two to steady the scope. |
| Bastion | Cinder Belt | 72 / 132 | 200 / 167 ms | Crouch to ignite dry enemies sooner during a burst. |
| Barrage | Break Point | 8 / 16 | 133 / 100 ms | Land four pellets from the hip inside five metres to launch a light enemy. A kill can send the next one flying. |

## Controls

Pair a controller in the operating system’s Bluetooth settings or plug it in,
then press a button in the game. Open **Controls** from the title screen or
pause menu. Select an action or a button on the diagram to rebind it.
**Symbols** overrides automatic button labels for controllers that report a
generic name. Choose **Test buttons** to check both sticks, trigger travel
and button presses. Press Options, Menu, + or Esc to finish the test.

![Live controller test with a simulated DualSense.](frames/controls.jpg)

A dropped active controller pauses the game. The browser must expose the
controller through the Gamepad API. Rumble also needs browser and device
support. Use localhost or HTTPS.

| Action | PlayStation layout | Keyboard and mouse |
|---|---|---|
| Move, look | Left stick, right stick | WASD, mouse |
| Sprint, slide or crouch, jump | L3, ○, × | Hold Shift, C, Space |
| Aim, fire | L2, R2 | Right click, left click |
| Reload, inspect or read details, boathook | □, Share or Create, R3 | R, I, V |
| Switch weapons | △ | Y or wheel, 1 and 2 for specific slots |
| Buy, open or mend | Hold R1 | Hold F |
| Belt tool, cycle tool or gunsmith choice | L1, D-pad right | Q, G |
| Call the tide during slack water | Hold △ | Hold X |
| Change camera, torch | D-pad up, D-pad left | T, L |
| Log and map, pause | D-pad down, Options | Tab, Esc |

### Doors and purchases

Look for an overhead destination and a wheel on a striped steel door.
The sign stays up when the way opens. Braced panels on the sheds and
at the lighthouse stay shut. Pickups cast a small pool of light and a
glint that disappears when you collect them.

Look at a rack, door or fitting bench and press **I** or **Share** to pause
and read the current offer. On a bench the list shows which fittings work
on the weapon in hand, what each does, and which are installed. Return to
play to cycle the selection and hold **F** or **R1** to buy. Reading costs
nothing. Away from an offer the same button inspects the weapon.

![The Picket rack with the price, balance and weapon details in view.](frames/offer.jpg)

### Preferences

Settings → Keyboard & mouse and Settings → Controller swap conflicting
bindings. The pad inherits the lobby profile until you edit it here. The
island logbook saves local layouts. Comfort mode disables motion blur, shake,
weapon bob, sprint zoom and flash effects while preserving the individual
settings. Comfort mode also softens highlights and removes film grain,
the red damage tint and colour separation. The health bar and directional
markers still show damage. The default shutter spans 0.42 of a frame at full strength and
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
the weapon or starting a new run clears its fittings. Fifteen guns accept
Extended Mags and eighteen accept Rapid Fire. The prompt explains any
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
tests compare firing-hand points with the Bloodshot surfaces of the
Picket, revolver and Signal .45 to a 3 mm tolerance. The supporting hand
has separate grips for the four removable feeds and the Riveter’s extended
box. Tests track the wrist, index finger and thumb on a moving box, and
check the hand against the lever, pump, fore-end and belt as they move.

## Hands, weapons and movement

The extended Osprey magazine projects below its housing. Its firing thumb
stays clear of the returning bolt. On a Meridian reload the receiver rolls
to the right, putting the magazine exchange in view below the sight line.
A six-weapon check of the refits with Extended Mags and Rapid Fire sampled
1,422 frames from the live rules. The worst measured hand and sleeve
penetration into an individual part fell from 7.77 to 2.74 mm. Discrete
mesh samples can miss intersections between frames or between vertices.

Closing the hand on a charging handle now starts the pull. An interrupted
reload follows the current grip back to the gun. This includes refilling
an empty weapon by purchase, pickup or mission reward. The Osprey
charger tilts outside the scope as it seats. In sampled reloads the
support wrist cleared all six modern guns. The leather on the firing
wrist still touched the Meridian by up to 2.7 mm and the Osprey by
2.5 mm.

On a reload the support hand releases the fore-end, moves clear of the
receiver and rotates into the next grip. When it has the magazine, the
hand and magazine travel together. The elbow bends to reach the wrist
and the collarbone follows the load. A corner at either side of the barrel
makes the player tuck the stock. The boathook comes up with both hands,
with a low sweep when sliding. The held view in the studio keeps
the camera fixed through the motion so you can judge the shoulder travel.

![Hand, Slip and Plater at eight-frame intervals in the Signal Yard.](frames/stride.jpg)

The first frame of a fall keeps the shoulder, torso and head pose of the
last stride. In a 60-second round-13 replay the median head turn at that
handoff fell from 13.9° to 2.2°. These are CPU measurements. Detached
limbs and bodies keep the previous pose for the motion pass.

Each row follows one runner at 60 Hz with the camera alongside it. The
pelvis shifts toward the planted foot. The knee and elbow each flex on a
single axis. The Slip transfers weight between four claws, and a wave of
motion runs from the pelvis to the tip of the tail. The joins share skin
weights in the main view, shadows and motion vectors.

Choose **Zombies → Accelerate** in the studio to see a start, a run and a
stop. The game and the clip share the Blood drive calculation. Muscle force
builds over several ticks and the available push depends on traction and
body size. In a collision a lighter enemy gives up more ground. A Lantern
that waits out of reach advances after three seconds.

![The Picket on inspection and reload, Signal .45, Stitcher and Riveter reloads, then the Picket held close at a wall.](frames/handling.jpg)

![Reloading the Picket with the extended magazine in the held view.](frames/reach.jpg)

Set [Picket, held with extended mags](http://127.0.0.1:47936/design/?game=breakwater&subject=weapon&gun=20&mods=1&clip=reload&grip=held&azimuth=142&elevation=4)
to quarter speed and follow the left hand below the stock. The contact
tests sample the actual cast surface of each receiver. Soft fingertip
contact, small accessories and loose rounds still need visual checks.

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
Over 67,546 samples the worst separation fell from 77 cm to 6 cm. The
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
4.31 m away at 6.67 m/s in the first movement revision. The current route
starts on the striped wall between the lighthouse and mast. The normal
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

The earlier [first-person dusk](frames/first.jpg) and [over-the-shoulder night](frames/shoulder.jpg)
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
recovery time. The Lookout has a 2.15× sight and the Osprey has a 2.6×
sight. Each weapon keeps its own cooldown when the player changes slots.

A controller sprint click can precede a forward stick movement by
up to 120 ms. With a 100 ms stick ramp, 24 of 24 presses started the
sprint at simulated sampling rates from 30 to 240 Hz, up from 8.
A slide pressed just before landing or recovery uses the same short
buffer. A fresh low-speed press still crouches.

A slide that runs squarely into a solid wall releases the player to turn.
Glancing contact and striking an enemy alone keep the slide going.
In a 90° wall test, returning to sprint took four ticks, down from
13–15. Releasing the slide ends its melee protection too. An immediate
turn escaped 23 of 25 rear swipes, down from 25 in that timing test.

When following a crossing target, turning the right stick horizontally
against aim assist now retains at least half the slowed turn. In 168
crossing trials, wrong-way turns fell from 114 to zero. Another 72
comparisons kept the same aim when tracking in the same direction,
strafing with the stick neutral or making a full turn. Input near the
vertical axis eases into this limit to ignore small lateral movements.

### Graphics

**Balanced** is the default. **High refresh** starts at a lower resolution
and adjusts to sustained display intervals up to 120 Hz. **Fine detail**
starts at a higher resolution. All three reduce the cost of drawing under
load. Simulation stays at 60 steps per second. Turn on **Frame rate** for
a small FPS counter. A settled menu holds the last picture until something
changes. It still checks the controller every display frame.

### Wave pacing

The `pressure` check plays rounds 1, 2, 3, 5, 8 and 12 for twelve seeds
each. The bot carries a fitted Picket, recovers health and reserve ammo
each tick, and has all doors open from round five. All 72 waves cleared
within the 150-second cutoff. The 1,648 entrance events used all 22
locations. The closest entrance was 8.01 m away at the time of the call.

A Slip previously stranded on the flooded reef can swim out via the wreck
ramp. The longest round 12 in this sample took 90.4 seconds. One run in
round 12 still had a 24.9-second gap between its last two kills. Following
the last call remains important at the end of a wave.

After round 20, the director holds up to four runners for the last
specialists. Clearing one specialist quickly can open the next entrance
of its kind after three seconds. Each arrival still gives its own warning.

Reversing behind the lighthouse used to send every flanker running back
the way it came. Nearby flankers now round the obstruction first when
their prediction doubles back or only the last reserves remain.

Round health follows the original values through round 24. From there it
approaches 2.1 times the round-20 value. The Diver keeps her first three
health totals. Later encounters approach 18,000 on Squall. The wind
still scales both limits.

To test ammo runs, `pairs.mjs` starts rounds 39, 49 and 60 with two
fully fitted modern guns, four inks, open doors and a precision shooter.
Across six starting weapons and two seeds per round, staying in the fight
cleared 28 of 36 waves. The other eight ran dry. Following the pin cleared
35 of the same 36 waves, with one death, 34 rack purchases and no runs
out of ammunition. A pin can briefly lose the route while you move.
These are favourable starts. With `--regular`, the keeper's ordinary
aim and trigger timing, it died in all 72 attempts. The pin cannot help
a player who gets boxed in before needing ammunition.

### Taking the helmet shot

`pairs.mjs --regular --escape` adds a movement pilot that looks for
space, sprints, slides and jumps. Adding `--hose` lets it recognise
a visible hose after 200 ms and try to line up the shot. These two
tests use the same starting kits, four inks and open doors. They
stop on death, empty ammunition, a clear or four minutes. The trials
alternate following or ignoring a single refill pin.

| Round | Seeds | Clears without targeting the hose | Clears targeting the hose |
|---|---|---:|---:|
| 10 | 1–3 | 36/36 | 36/36 |
| 20 | 1–3 | 7/36 | 35/36 |
| 60 | 1–6 | 1/72 | 31/72 |

In round 60, ammunition stops fell from 55 to 27. In the runs that
cleared, the median number of exposed helmet hits was 14. The runs
that went dry had a median of one. The pilot can start a cut with
an empty second gun and no clear shot at the helmet. Its results
depend on those decisions, gear and timing.

### Campaign playthroughs

`voyages.mjs` uses ordinary inputs and reloads the saved checkpoint
after each attempt. Seeds 1–32 cover the sixteen paths twice per gun.
In this comparison the regular pilot used Keeper on Squall, skipped
shopping and had one retry per chapter and five minutes per attempt.

| Starter | Starts | Finished without a fall | Finished including retries |
|---|---:|---:|---:|
| Kestrel | 32 | 11 | 28 |
| Vectorline | 32 | 9 | 26 |
| Meridian | 32 | 15 | 32 |
| Osprey | 32 | 12 | 26 |
| Bastion | 32 | 10 | 29 |
| Barrage | 32 | 17 | 26 |

Of 192 campaigns, 74 finished without a fall and 167 with retries.
All 863 chapter attempts ended in victory or death. The novice pilot
on Calm completed 88 of 96 campaigns on seeds 1–16. The skilled pilot
on Gale completed 85 of 96. These figures describe three different
players in a simulation. The browser test skips combat to check menus,
choices and saving.

The extra magazine on the horn cut the regular pilot’s total time
with an empty gun in Last Boat from 50.9 to 3.6 seconds. The skilled
pilot on Gale went from 102 to 25.5 seconds. Both comparisons use the
same starts and allow retries, so the number of attempts can differ.

### Deliveries in Dead Letters

We ran each gun on seeds 11–40, with the pilot trying its own scoring
condition and using ordinary ammunition. Each cell counts successful
deliveries in 30 attempts. A player can survive without delivering.

| Weapon | Calm, novice | Squall, regular | Gale, skilled |
|---|---:|---:|---:|
| Kestrel | 13 | 12 | 18 |
| Vectorline | 21 | 15 | 16 |
| Meridian | 26 | 16 | 22 |
| Osprey | 19 | 16 | 19 |
| Bastion | 28 | 13 | 10 |
| Barrage | 27 | 11 | 9 |
| Survived with a letter | 134 | 83 | 94 |
| Survived in total | 152 | 84 | 94 |

Before tuning, a separate trial on Gale left the skilled Barrage
pilot dry at least once on 14 of 60 runs. Returning one reserve
round for a qualifying kill at 4× cut that to one in the same
seeds. The number of crossings completed rose from 12 to 14.
The reward never reloads the gun.

### Movement near the oil tank and reef

The dry corner at the oil tank needs enough space for the **body**
to pass. The four submerged reef corners need an exit for enemies
already in deep water. Neither fix creates a new arrival. In 72
submerged cases across the four corners, three target positions,
three enemy types and two tides, all moved 75 cm within 44 ticks.
Before the change none moved that far in 30 seconds. Dry enemies
still avoid the deep shortcut.

In a separate set of 222 round-44 trials, the pilot kept a refitted
Vectorline, replenished health and used the same two sets of oaths.
Two long stalls at the oil tank disappeared. With the oil tank fix
alone, a Slip stayed pinned on the reef for the rest of the test.
After both changes that seed cleared at 402 seconds. In total, 214
finished within 460 seconds, seven stopped early under attack and
the remaining run cleared in 480 seconds on an extended test.
This checks the two locations. It gives no estimate of player win rates.

### Zombie visibility

All six window frames now have a clear opening from either distance,
including when a pack is still loading. The boards disappear individually.
The arrival warning starts before the body rises. It ducks through the opening
at the same height that shots test. Of 587 arrivals in 42 controlled
waves, 545 came through an open window. All 545 used to have visible
joints on the first tick. None do now. Every landing kept its timing.

The `shutter` browser test counted body pixels through the yard window
on seed 2. It found zero at the warning, 1,195 rising behind the sill,
958 at the sill, 1,415 climbing through and 1,273 after landing. These
are scene pixels before film effects. The collision test also checks
clearance at both levels of detail. At one edge, 50 of the 6,300
rays hit a post in the hall.

A Plater shot while climbing used to break its plate, switch to
ground movement and fall below the island. An incoming Hand could
leave the climb early after a pull on the rescue line and a shot
to the leg. Both now finish crossing at the usual speed. Shots still
deal damage immediately. A surviving Plater spends the rest of the
stagger on the ground. A kill still interrupts a climb.

In 60 timed plate breaks at Signal Yard, the number of live Platers
grounded outside the wall fell from 21 to zero. All 60 lost their
plates and landed on tick 119. The rescue-line check went from
107 early releases to zero. In twelve Bell Hunt runs with the Osprey
on Squall, aiming at the entering Plater, four runs reached the
240-second limit. With the fix all four finished in 102.3–125.5 seconds.

The browser endurance check now also tests the position of every live
slot after entry, even off camera. A missing floor or a fall more than
1.5 metres below it fails the check. Starting on round 39 with
the Osprey and seed 13, an 84-second browser sample checked 101,190
landed enemy positions and 40,565 visible submissions. None were off
the island or missing from the draw lists. A 384-second repeat on the
Dead Letters build, starting on round 53 with the same weapon and seed,
checked 250,381 landed positions and 113,669 in-view submissions.
It found no positions outside the island or missing submissions.
All eight close probes contained body pixels. The pilot had continuous
health and ammunition.

The `arrival` browser check follows the first Hand from its entrance
warning through a full sprint to the last frame before its first hit.
It reads rendered body pixels in the scene buffer, excluding shadows.
The warning must have none. The next eight frames each need a visible
body. Once the torso drops below the reticle, the probe follows the head
hitbox. The player must still have full health on frame 296.

The `visibility` check also exercises an old failure by forcing a rise
in a reused enemy slot between two visible Hands. All three bodies
remain visible across the rise. This is a synthetic animation test.
A live Crier calls a new runner through an entrance.

For a longer check, `soak.mjs` replenishes the bot’s health and
ammunition. In all 5,301,347 samples with at least one attached joint in
view, including arrivals, the renderer submitted a body for that enemy.
This check examines draw lists. The browser checks also read pixels.

| Seed | Simulated time | Rounds | Kills | In-view samples |
|---|---:|---:|---:|---:|
| 13 | 23 min 20 s | 13–22 | 749 | 417,869 |
| 29 | 30 min | 13–25 | 890 | 702,767 |
| 71 | 2 h | 13–48 | 2,794 | 2,890,366 |
| 71 | 1 h | 71–80 | 962 | 1,290,345 |

The first two-hour test stopped progressing at round 18. The bot waited
for its reticle to register a hit while the crowd pinned it in a corner.
A single hook input, a turn or aiming lower each broke the stalemate
in a separate replay. The test now tries the hook after four idle seconds
while tracking a nearby enemy. It needed this twice in the two-hour run.
Player controls are unchanged.

In an earlier live browser test, a simulated controller drove a
refitted Vectorline through rounds 13 to 44 for 125 minutes on seed
141. Chromium on Metal averaged 59.5 FPS at 1280 × 800 with adaptive
resolution. The renderer reported a body in 2,824,968 in-view checks,
with no shadow-only cases. The colour buffer contained tagged pixels
in 279 of 292 close probes. Scenery and other actors can obscure a
submitted body. This test replenishes health and ammunition and does
not establish that every enemy is visible to a player.

A separate two-hour run with the Meridian on seed 233 reached round
65 from round 39. This used a pre-Dead Letters build with refills, a
simulated controller and the same browser size. It recorded 2,369,734
in-view checks, no missing or shadow-only submissions, and body pixels
in 242 of 246 close probes. It averaged 59.4 FPS over 427,988 rendered
frames. Other tests shared the GPU. The slowest reporting interval
averaged 51.9 FPS, with a 95th percentile gap of 33.6 ms.

In a contact test, damage from 360 stationary attacks landed within
five centimetres of the striking part. In 32 of 696 moving attacks the
gap exceeded that distance on the exact frame. The worst was 25.3 cm
on a late sidestep. All came within five centimetres within two ticks.
The timing of warnings, damage and release stayed the same. See
`tests/contact.test.js` for the checks on the posed models.

### Ground contact and the support hand

Two other cases involved contact with the floor. One settled body
could sink as a second one landed on top. The round-nine pose test
went from 12.5 cm below the cellar floor to zero. The new pile test
also checks 30, 60, 90 and 120 Hz. On slopes the Slip now samples
under each curved section of its tail. In 15,516 paired ramp poses
the number with more than 2 cm of clipping fell from 2,569 to zero.

A sudden change of support height while mounting the table, wing or
plinth could flip a runner’s knee past the hip in one frame. Limiting
the ankle lift through the climb reduced knee speeds above 24 m/s
from 14 samples to zero and ankle speeds above 23 m/s from 27 to zero
in a set of 1,906 climbing poses. A separate set of 180 approaches
still reached 24.8 m/s at the knee. The same 91,708 ordinary contacts
were retained, including 2,663 cases of more than 2 cm of sliding.
Six approach frames lifted a foot more than 35 mm earlier than before.
A Slip can still clip the vertical face while climbing a prop.

The back of the support hand used to follow the thumb across the
palm during a reload. Reducing its pull changes 168 of 45,068
arm vertex weights at assembly. In the six refitted reloads the peak
stretch along the back of the hand fell from 3.83–10.69 mm to
2.17–4.37 mm. Across 8,394 sampled poses no changed vertex went
more than 3 mm into a tested solid. At 1280 × 800, a CPU depth check
of the six refits found 40% less coverage from triangles stretched by
at least 5 mm, including a 58% reduction on the Meridian.
A separate 9.27 mm fold in the thumb web briefly reaches the bottom
edge during the Meridian exchange.
Broadening the correction here impaired wrist contact in other poses.

### Weapon detail in motion

The game measures how far the gun and both wrists travel on screen.
It gives a moving first-person pose more weight in the current frame,
then lets detail build back up when the sights settle. This uses the
existing temporal blend. The motion blur for the island and moving
enemies stays separate.

The `focus` test compares two histories of the same frames with a
frozen reference averaged over all 16 subpixel positions. It reads
only protected foreground pixels before the final colour pass. The
table shows root mean square error in brightness on a 0–255 scale.
Lower means a closer match to the frozen pose. We used seed 11,
800 × 500 at 85% scene scale, all six refits and nine poses each.

| Action | Before | Tracking the grip |
|---|---:|---:|
| Idle | 3.60 | 3.60 |
| Raising the sights | 7.37 | 6.65 |
| Steady aim | 1.58 | 1.58 |
| Turning | 12.35 | 6.01 |
| Walking | 11.86 | 6.07 |
| Sprinting | 14.91 | 7.30 |
| Firing | 14.23 | 7.15 |
| Reloading, two samples per gun | 9.87 | 4.95 |
| All 2,762,787 foreground samples | 9.98 | 5.43 |

All six guns improved overall. The Barrage at tick 34 of a reload
was an exception. Error rose from 2.38 to 2.95 as the hand moved
across a nearly still gun. This test reads frames back from the GPU
and stalls rendering. Use `load` for frame pacing.

After letting the browser service the render queue between test frames,
a repeat of all 54 poses gave 9.87 before and 5.38 after. A separate
`RELOAD=1` pass sampled 94 poses across the six magazine changes and
36 around an interruption. The keeper fires the last round on tick
19, prompting a fresh reload. The test records the error on the
current hands and gun, then separately on pixels the previous pose
covered and the new pose left clear.

| Samples | Count | Before | Tracking the grip |
|---|---:|---:|---:|
| Weapon and hands | 8,494,553 | 11.33 | 5.53 |
| Newly exposed background | 643,894 | 6.09 | 6.04 |
| Background during uninterrupted reloads | 324,591 | 5.70 | 5.56 |
| Background around the interruption | 319,303 | 6.46 | 6.49 |

The foreground improved for every gun in aggregate. On the exposed
background, error rose for Kestrel (5.99 to 6.19), Vectorline (5.44 to
5.59) and Barrage (5.00 to 5.02). This measures the area behind the
whole first-person pose, including the wrists.

### Rendering and verification

On an Apple M5 Max, six 90-second runs in headless Chromium on Metal
used a 1512 × 982 viewport at device scale 2. The default Balanced setting
adjusted scene resolution under load. Scale below is the scene width at
the end of each run as a share of the 3024-pixel canvas width.

| Gun | View | Live enemies | FPS | 95th percentile | Gaps over 34 ms | Final scale |
|---|---|---:|---:|---:|---:|---:|
| Kestrel | First | 9–28 | 59.9 | 18.2 ms | 1 | 51% |
| Vectorline | First | 2–28 | 59.7 | 18.2 ms | 6 | 46% |
| Meridian | First | 25–28 | 59.8 | 18.2 ms | 4 | 51% |
| Osprey | First | 24–28 | 59.8 | 18.2 ms | 1 | 45% |
| Bastion | Shoulder | 19–28 | 59.7 | 18.3 ms | 4 | 46% |
| Barrage | Shoulder | 23–28 | 59.7 | 18.2 ms | 5 | 45% |

The median frame gap was 16.7 ms. Of 32,303 frames, 21 exceeded the
34 ms target. The largest gap rounded to 35 ms. Each run used seed 11
and extended round 13 with continuing reinforcements through normal
entrances. The simulated controller had health and reserve refills.
Measurement started five seconds after reaching 24 enemies, with no
screen captures. Counts sampled every 2.5 seconds include lulls after
kills. Other programs could use the GPU.

Two separate 45-second checks used **High refresh** with Chromium’s
frame limiter and GPU vsync disabled. These are throughput tests.
They cannot tell how fast the display presented frames. Both targeted
120 Hz and finished at 37% scene scale. Meridian in first person
averaged 128.3 FPS with 25–28 enemies and a 12.9 ms 95th percentile.
Bastion in shoulder view averaged 119.6 FPS with 1–28 enemies and a
13.2 ms 95th percentile. A 243 ms gap in the latter coincided with a
238 ms browser task. Neither result guarantees a steady 120 FPS.

The earlier table below uses the same browser, 1512 × 982 CSS pixels,
device scale 2, automatic resolution and seed 11. The browser runs at
60 Hz. Each crowd test starts round 13, waits for 24 live enemies,
gives the renderer five seconds to settle and measures frame gaps
with capture disabled. The keeper moves, so the route, draw counts and
visibility can differ. The enemy count is sampled every 2.5 seconds.

| Camera and test | Live enemies | FPS | 95th percentile | Worst gap | Gaps over 34 ms |
|---|---:|---:|---:|---:|---:|
| First person, revolver on `4e70ec0`, 15 s | 24–28 | 60.0 | 17.6 ms | 19 ms | 0 |
| First person, revolver, 15 s | 27–28 | 60.0 | 18.3 ms | 19 ms | 0 |
| First person, Bastion, 30 s | 20–28 | 60.0 | 17.9 ms | 19 ms | 0 |
| First person, Meridian, 45 s | 28 | 60.0 | 17.9 ms | 19 ms | 0 |
| Third person, Osprey, 15 s | 23–28 | 60.0 | 17.6 ms | 19 ms | 0 |

Each run ended at 62% render scale. The median frame gap was 16.7 ms.
These short tests exclude loading and weapon selection. The browser
reported tasks of 55–59 ms during warm-up on the three modern runs.
Earlier tests over longer intervals and with screenshots recorded gaps
up to 83 ms. A later 45-second run with no screenshots also had one
83 ms gap with the Meridian, averaging 59.9 FPS with a 95th percentile
of 18.2 ms (4–26 enemies). The Osprey held 60 FPS in the same test,
with 21–28 enemies, a 95th percentile of 18 ms and a 19 ms maximum.
The 34 ms worst-frame target remains open.

- The first ink impact used to take the number of linked programs
  from 50 to 51. The loading pass now prepares the shader. The count
  stays unchanged across six impact frames at three aspect ratios.
  This check does not attribute individual hitches to the shader.
- A separate CPU comparison replayed crowded round 39, 49 and 60
  inputs in Node. Filtering distant walls and cells that cannot shorten a
  route reduced simulation CPU time by 28–40% on the sampled intervals.
  A replay of 90,920 ticks including story runs matched every public
  and private word before and after those two changes.
- Sea reuses its wave coefficients and writes directly into the water
  texture. Measured water CPU time fell by 30–47% in paired Node runs
  at 60 and 120 updates per second. All public values and texture
  channels matched in 4,800 updates. These timings exclude GPU cost.
- In play, weapons 2–10 share geometry across their stock and refitted
  states. The starting revolver keeps its 16-bit indices. The Studio
  keeps separate meshes for inspection. CPU arrays across the full set
  went from 52,652,527 to 43,645,093 bytes. This includes index backups.
  A replay covering 1,770 loadouts matched, including fittings and
  material values. Loading all the base weapons without refitting any
  of them transfers 1.54 MB more. Cycling through all their upgrades
  and refits reduced total buffer transfers from 63.15 to 46.97 MB in
  an instrumented test.
- The horde reuses the instance list for each clothing and body mesh
  until its row or distance blend changes. In 3,900 paired frames the
  replay captured 25,721 writes to these lists, down from 110,808.
  All 352,463 submitted instances matched, including 31,833 blends.
  This counts buffer changes in Three with a test sink, excluding GPU
  timings. Each frame still updates the pose texture.
- The third-person camera checks nearby wall segments at each step along
  the shoulder and boom. Its decisions matched the full wall list in
  518,112 sampled queries, including door edges and shoreline clearances.
- Across 11 island views the peak was 333,289 triangles in the powered
  starting yard run and 314,143 in the unpowered round-eight run. Both
  peaked at 31 draws, including weather, water and shadow passes.
- A fixed group of 24 Hands used 317,731 triangles including shadows from
  the first frame in the previous build. The current models use 308,427.
  With four Netters, submissions fell from 410,746 to 388,838. The regression
  counts all 24 visible bodies and their submitted geometry for 45 frames.
  Other enemy mixes, close-ups and transitions can cost more.
- Mesh sections are omitted only when every bone they use is absent.
  In 15,671 paired frames, 456,937 such sections were skipped. The
  other 2,680,486 matched, including 242,117 distance blends.
- When zoom changes, the two closest living faces keep priority.
  Across ten 1,500-frame routes, abrupt detail changes of at least
  half a level dropped from 2,378 to 1,185. Of 29,916 comparisons
  of nearby faces, 2,011 gained detail and none lost it. The smoother
  transition adds 0.31% to overall crowd triangles compared with
  omitting absent sections alone. On Osprey seed 71 the peak fell
  from 996,284 to 750,013 but the average rose 2.6%.
- At the edge of the first-person view, whole arm sections outside a
  20 mm margin are skipped. The full draw range is restored afterwards.
  Over 16,500 frames and 11 weapon routes this saved an average of
  12,709 triangles per frame, about 14% of the arms. These are CPU
  checks of submitted geometry. The effect on frame time varies.
- All eight cast packs and the baked light total 19,992,072 bytes. The light
  test checks the map and lamp signature, forge stamps and size limit.
- The patrol runs 36,000 steps in each camera mode. Each route covered
  3,759 m and 139 surfaces with zero unaccounted stops. It compares pushes
  against rasterised model triangles within 0.33 m. A player still needs to
  check visibility and readability on screen.
- At 1280 × 800 the paired shutter check changed 11,302 moving
  body pixels. None of the 46,383 protected foreground pixels and
  none inside the central aiming zone were blurred. A simulated
  hitch and a sharp camera cut both closed the shutter for a frame.
- At 3024 × 1964 the paired shutter check changed 61,740 moving body pixels
  and zero tagged first-person gun or protected centre pixels. Median
  additional time in the final film pass was 0.15 ms. The shared work to
  generate motion vectors and accumulate history is outside that comparison.
- The flash probe downsamples the WebGL canvas to 24 × 16 cells. It counts
  both directions of change in rolling seconds and checks saturated red
  separately. It excludes HTML overlays and is a regression tool, with no
  medical certification. A crowded melee in an earlier Comfort run produced
  one transition affecting 28% of the picture. After softening highlights
  and removing damage tint, colour separation and film grain in Comfort,
  six 60-second runs with the modern guns recorded zero such transitions.
  The standard runs peaked at three for Kestrel and two for each other
  modern gun and Picket. All 13 runs recorded zero saturated-red changes.
  Tests used seed 22, round 9 and all compatible fittings. The game still
  carries a flashing-light warning.
- At the north wall the searchlight alone changed 34% of the image in
  one frame. Softening its edge and limiting the peak in Comfort cut this
  to 10%. Six new 62-second checks with the refitted modern weapons on seed
  52 recorded no whole-picture or saturated-red changes in 21,802 frames.
  Six matching standard runs peaked at two changes per second with zero
  saturated-red changes in 21,929 frames.
- Repeating the stress test on the Six Names build exposed a peak of
  four large changes in a second with the Kestrel. Heavy blows now leave
  a small ink mark at the contact. The lightning builds over 115 ms and
  the searchlight has a softer edge. Across six 62-second standard runs
  with the plated guns, seed 52 and all compatible fittings, the count
  fell from 82 changes in 21,971 frames to 16 in 21,975. The peak in the
  second batch was one change in a rolling second. Neither batch had a
  saturated-red change. Six Comfort runs had zero large changes and
  zero saturated-red changes over 22,118 frames. Frame timing and the
  number of shots can vary.
- In a later Meridian run, a body crossing the lens changed 38% of the
  picture in one frame. Comfort now fades bodies earlier at the camera.
  Repeating the same seed 52 checks for all six modern guns recorded no
  large changes in 21,827 Comfort frames. The largest affected area was
  17%. Standard peaked at two large changes per second in 21,805 frames.
  Neither set recorded a saturated-red change.
- The same checks on the first campaign build found 11 large changes in
  22,162 standard frames, peaking at one in a rolling second. Comfort
  had none in 22,148 frames and neither set had a saturated-red change.
  This samples the 3D canvas. Browser controls and the HTML overlay
  are outside the measurement.

- A later Comfort run found a change beside the north wall. Strafing
  beside it while swinging the hook reproduced five large changes in
  one rolling second. Comfort now softens nearby world surfaces and
  leaves the first-person weapon alone. Repeating that wall check for
  50 seconds and 69 swings gave zero large or saturated-red changes
  over 3,000 frames. The largest affected area was 16%.
- Across all six modern refits on seed 52, round 9, 62 seconds each,
  Comfort recorded zero large changes over 22,273 frames. Standard
  recorded 14 over 22,242 frames and peaked at one in a rolling second.
  Neither mode had a saturated-red change.
- Repeating the six runs after the next changes turned up one 28%
  change in 21,836 Comfort frames. A close kill now eases into the
  wider clearance for a fallen body over 120 ms. In paired 65-second
  sequences at 60, 40 and 30 fps the largest affected areas fell
  from 13%, 15% and 15% to 12%, 14% and 14%. Neither set of controlled
  sequences reproduced the earlier 28% change.
- After the 120 ms adjustment, a fresh run with all six refits on
  seed 52 recorded zero large changes in 22,240 Comfort frames
  (largest area 17%). Standard recorded 18 in 22,282 frames and
  peaked at one in a rolling second. Both had zero saturated-red
  changes.
- On the build with Dead Letters and updated weapon tracking, the
  same refit check recorded nine large changes in 22,240 standard
  frames. The peak was one in a rolling second. In 21,805 Comfort
  frames there were none and the largest affected area was 20%.
  Neither set recorded a saturated-red change.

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
node breakwater/tools/drive.cjs controls
node breakwater/tools/drive.cjs arrival    # includes a turn away at the first attack
node breakwater/tools/drive.cjs footing    # synthetic slope crossing in the rendered map
node breakwater/tools/drive.cjs signal     # first pulse and charged boathook with both inputs
node breakwater/tools/drive.cjs hurdle     # knock down a runner and jump clear with both inputs
node breakwater/tools/drive.cjs passages   # both sides of the nine passages
node breakwater/tools/drive.cjs shutter    # the first climb at an open yard window
node breakwater/tools/drive.cjs letters    # advance the clock and score to check delivery
LIVE=1 GUN=26 QUERY=seed=11 node breakwater/tools/drive.cjs letters
node breakwater/tools/letters.mjs --seed=11 --count=30 --wind=1 --skill=regular
node breakwater/tools/drive.cjs campaign   # menu, carry-over, reload and ending with combat skipped
node breakwater/tools/drive.cjs supply     # map pins, three sizes, shop and controls
node breakwater/tools/drive.cjs graphics   # preferences and paused-frame drawing
SCALE=1 SIZE=800x500 SET=23,24,26,25,22,21 QUERY='seed=11&share=.85' node breakwater/tools/drive.cjs focus
RELOAD=1 SCALE=1 SIZE=800x500 SET=23,22,21,24,26,25 QUERY='seed=11&share=.85' node breakwater/tools/drive.cjs focus
node breakwater/tools/drive.cjs impact     # compare ink coverage in three aspect ratios
node breakwater/tools/drive.cjs wakes      # dry deck and a walk through the Reef
node breakwater/tools/drive.cjs modern
node breakwater/tools/drive.cjs runs       # menu, branch, pickups, endings, replay
node breakwater/tools/drive.cjs oaths      # renewals and replacements to round 50
ROUTE=1 GUN=23 QUERY=seed=36 node breakwater/tools/drive.cjs relay
node breakwater/tools/patrols.mjs 1 31     # 144 input-driven missions on one seed
MODE=4 node breakwater/tools/patrols.mjs 6 33
MODE=1,2,3 WIND=1,2 GUN=26 node breakwater/tools/patrols.mjs 8 31
node breakwater/tools/voyages.mjs --count=32 --gun=21,22,23,24,25,26
node breakwater/tools/voyages.mjs --count=16 --gun=21,22,23,24,25,26 --wind=0 --profile=novice
node breakwater/tools/voyages.mjs --count=16 --gun=21,22,23,24,25,26 --wind=2 --profile=skilled
node breakwater/tools/mastery.mjs          # paired refit trials
node breakwater/tools/drive.cjs radio      # live calls, saved tags, controls and narrow screens
node breakwater/tools/drive.cjs moments
node breakwater/tools/drive.cjs diver
node breakwater/tools/pairs.mjs --regular --escape --hose --round=60 --seed=3 --json
node breakwater/tools/pairs.mjs            # 36 late waves with and without a supply run
GUN=23 QUERY=seed=71 node breakwater/tools/drive.cjs endurance 2700 .91
ROUND=39 GUN=23 QUERY=seed=233 node breakwater/tools/drive.cjs endurance 7200 .91
node breakwater/tools/armoury.mjs           # rebuild the seven starter previews
ROUND=0 POWER=1 node breakwater/tools/place.mjs
ROUND=8 POWER=0 node breakwater/tools/place.mjs
node breakwater/tools/drive.cjs feel
SIZE=1280x800 SCALE=1 QUERY='seed=11&share=.8' node breakwater/tools/drive.cjs visibility
node breakwater/tools/pressure.mjs          # optional number of seeds followed by round numbers
node breakwater/tools/soak.mjs              # seconds, seed and first round default to 1400 13 13
node breakwater/tools/soak.mjs 1800 29
node breakwater/tools/soak.mjs 7200 71
node breakwater/tools/soak.mjs 3600 71 71   # start on round 71
node breakwater/tools/drive.cjs upgrades
QUERY='seed=11&share=.62' node breakwater/tools/drive.cjs load 15
QUERY=seed=11 node breakwater/tools/drive.cjs load 15
VIEW=1 QUERY=seed=11 node breakwater/tools/drive.cjs load 15
GUN=25 QUERY=seed=11 node breakwater/tools/drive.cjs load 30
GUN=23 QUERY=seed=11 node breakwater/tools/drive.cjs load 45
# Keep extending the round with real entrance rules and refill reserves.
CROWD=1 GUN=23 QUERY=seed=11 node breakwater/tools/drive.cjs load 90
GUN=24 VIEW=1 QUERY=seed=11 node breakwater/tools/drive.cjs load 15
QUERY=seed=11 node breakwater/tools/drive.cjs load 90
QUERY=seed=11 node breakwater/tools/drive.cjs play 60 .8
SEED=77 node breakwater/tools/flash.cjs 60
CALM=1 SEED=77 node breakwater/tools/flash.cjs 60
WALL=1 CALM=1 REFIT=1 GUN=24 MODS=1023 SEED=52 node breakwater/tools/flash.cjs 50 9
CALM=1 GUN=11 SEED=44 node breakwater/tools/flash.cjs 60
CALM=1 GUN=11 SEED=17 node breakwater/tools/flash.cjs 55
GUN=20 MODS=1023 SEED=22 node breakwater/tools/flash.cjs 60
CALM=1 GUN=20 MODS=1023 SEED=22 node breakwater/tools/flash.cjs 60
GUN=22 MODS=1023 SEED=22 node breakwater/tools/flash.cjs 60 9
GUN=26 MODS=895 SEED=22 node breakwater/tools/flash.cjs 60 9
CALM=1 GUN=23 MODS=1023 SEED=22 node breakwater/tools/flash.cjs 60 9
CALM=1 BEAM=1 GUN=23 SEED=52 node breakwater/tools/flash.cjs 14 9
CALM=1 REFIT=1 GUN=23 MODS=1023 SEED=52 node breakwater/tools/flash.cjs 62 9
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
