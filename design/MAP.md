# The Necropolis: map plan

A ruined minster on one level floor, 30 m by 49 m of walkable ground. It replaces a corridor 12 m wide. The numbers are in `maps.necropolis` (`afterglow/maps.js`), the moving parts in `design/arena.js`, and `design/tests/arena.test.js` checks the clearances below.

**Status.** Built, drawn and walked: real bodies of all four classes went to every place, gate and ringer at 30, 60 and 120 frames a second and none stuck.

## What the research asked for

RESEARCH.md arrived after the layout was drawn. It backed the shape, and it added the braziers, the sealed door, the turn and the fall-back line.

| It says | Here |
|---|---|
| Two linked loops, a landmark, a choice of side | Four small loops in a big one, and three doors to the Choir |
| Name the places to stand, each with one weakness | The table under Five places |
| Show the goal early | The Prior's sealed door is in a straight line of sight from the start |
| Count down the night in the world | Seven dead braziers, one lit for each stage won, the last on the altar |
| One reversal a goal, with a sound first | `turn` in each zone: gates that open behind you halfway through |
| Hold, then fall back | Stage 3 may retreat from the Yard to `back`, the Crossing |
| Move the fight between stages | Each stage has its own place |
| Walks under 20 s | Corner to corner is 57 m in a straight line, about 11 s at a run |

## The idea

A cross inside a ring. Four stone blocks part five places. Every block can be circled, so there are four small loops, one big one, and always a second way out. North is always the kneeling knight and the burning sun.

```
 -28 #################################################################
 -27 #                             ttttt                             #
 -26 #                              ttt             6                #
 -25 #                                                               #
 -24 #                                                               #
 -23 #  5                            g                        g      #
 -22 #                    PP                   PP                    #
 -21 #                  PPPPP                 PPPPP                  #
 -20 #                    PP                   PP                    #
 -19 #      g                                                        #
 -18 #                                                               #
 -17 #                                                               #
 -16 #         BBBBBBBBB                                c            #
 -15 #         BBBBBBBBB                            KKKKKKKKK        #
 -14 #         BBBBBBBBB                            KKKKKKKKK        #
 -13 #         BBBBBBBBB      ====~~~~~~~====       KKKKKKKKK        #
 -12 #         BBBBBBBBB                            KKKKKKKKK    g   #
 -11 #    g    BBBBBBBBc                            KKKKKKKKK        #
 -10 #         BBBBbBBBB             g                               #
  -9 #                                                               #
  -8 #                       tttt                                    #
  -7 #                        ttt                  ~~~~~~~~~~~~~~~~~~#
  -6 #      ttttt                                                    #
  -5 #       ttt                        k                            #
  -4 #                                                   g        3  #
  -3 #               PPPP                         PPPP               #
  -2 #    g          PPPP                         PPPP               #
  -1 #                                                               #
   0 #      ttt                      @                               #
   1 #      tttt                                           tttt      #
   2 #                                     tttt             ttt      #
   3 #  2                                  tttt                      #
   4 #                                                         g     #
   5 #        OOOOOOOOO                                           ~~~#
   6 #   g    OOOOOOOOO                            cSSSSSSSS      ~~~#
   7 #        OOOOOOOOO                            SSSSSSSSS      ~~~#
   8 #       cOOOOOOOOO        PPPP                SSSSSSSSS      ~~~#
   9 #        OOOOOOOOO        PPPP                SSSSSSSSS      ~~~#
  10 #        OOOOOOOOO                            SSSSSSSSS      ~~~#
  11 #        OOOOOOOOO                                           ~~~#
  12 #                                                               #
  13 #                                              g                #
  14 #                g                                           4  #
  15 #                                      tttt                     #
  16 #         ttt          t               tttt          t          #
  17 #         ttt        ttttt                         ttttt        #
  18 #                      t                             t          #
  19 #                                                               #
  20 #                                                               #
  21 #                               g                               #
  22 #                                                               #
  23 #################################################################
```

One column is 0.5 m, one row 1 m, up is north (-Z), left is west (-X). `#` outer masonry, `B` bell house, `K` kiln, `O` ossuary, `S` fallen saint, `=` choir screens, `t` tomb (the northern one is the altar), `P` brittle pillar, `~` fire channel, `c` censer pin, `b` bell, `k` where the keystone lands, `g` gate open from the start, a digit is a gate that opens at that stage, `@` start.

## Five places

| Place | Feel | How it fights |
|---|---|---|
| **The Crossing** (0, -2.5) | Open floor under broken arches | Room to swing and dash. Two tombs only. The keystone splits it in stage 5. |
| **The Bone Garden** (-11.4, -2.5) | Close, green, overgrown, graves underfoot | Tight. Tombs stop bolts and are always near enough to throw something into. The bell hangs on its north side. |
| **The Fire Court** (11.4, -2.5) | Hot, bright, black stone | A burning groove cuts it from the north lane on a beat. Bait enemies onto it. |
| **The Gate Yard** (0, 16) | Cold and wide, with a great broken door | Four spread tombs. Attackers come from the door and both lanes. |
| **The Choir** (0, -21) | Tall and solemn, altar under the knight | The boss floor. Two pillars to bring down on it. |

**Weaknesses.** Crossing: open to bolts from every side. Garden: no room to swing wide or dash far. Court: the floor burns. Yard: far from the bell and with three ways in for them. Choir: the longest way from anywhere else, and its door burns from stage 5.

**Landmarks**, to be built tall enough to show above the blocks: knight and sun (north), split bell tower (north-west), kiln chimney with a fire glow (north-east), great broken door (south), carcass ribs (west), toppled saint (south-east). Each block has its own light: green bell house, orange kiln, bone-white ossuary, blue-grey saint.

**Chokes.** The choir screens make three doors: 3.05, 3.9 and 3.05 m. The four outer lanes are 4.2 to 4.6 m. The arches beside the west and east pillars are 6.4 m or more, and the south pillar's left door is 3.5 m.

**Flanking.** From any place there are at least two other ways in, and the outer lanes hide the walk round behind a block. Cantors want the far side of a tomb line; vastlings want the lanes.

## Clearances

- The suit's radius is up to 1.0 m and the solver keeps its centre 1.75 m from a stone's centre. Stones are discs of 1.1 m.
- `hall` limits a body's centre. The outer wall's face stands about 0.85 m beyond.
- What is drawn and what blocks agree to within 15 cm, but for the south door (0.3 m) and the ends of fallen pillars (up to 0.45 m at one corner).
- Tombs are eight-sided to fit their disc.
- Every gap between solids is under 0.5 m (shut) or about 3 m or more (2.9 m at the outer wall). This holds for all 96 combinations of five pillars standing or fallen, the keystone, and the screens.
- In all of those the widest body can reach all open floor, and blocking a 5 m circle across any one approach to a place still leaves over 80% of the floor in reach.
- 73% of the hall is open to the widest body, 67% with every pillar down.
- In every stage, from every open spot at least two open gates lie 7 to 22 m away, in clearly different directions.

## Camera

- **Low or thin.** Only the four blocks and the standing pillars are taller than 2.1 m. Tombs, screens, fallen pillars and the outer wall stay below the camera, which rides at about 2.8 m.
- Outside the hall keep 6 m clear of anything taller than 2.1 m, so the camera can hang over the wall when your back is to it.
- `design/lookout.js` flies the camera from the plan, not the meshes. It tries places round the fighter for the next half second and glides to the one with the least stone and the best view of whoever is about to strike, never faster than 22 m/s on top of the player's own turn. Nothing makes it leap: a pillar or great block in the way thins to a haze above its foot, and so does a banner close to the lens. Low stone does not thin, so the camera stays out of it.
- Over about 390,000 poses against the drawn scenery, pillars up and down, it never lost the fighter and ended inside something 9 times: the bell from right underneath, and one fallen drum. It comes in tight in 2.6 to 3.9% of them.
- Braziers hang at 5.2 m and held censers at 2.45 m or higher to stay out of its way. The low rule above still holds for anything new.

## Things both sides can use

Damage is a starting point for the balance bots; it lives in `tune` in arena.js.

| Thing | What sets it off | What it does |
|---|---|---|
| **Brittle pillars**, 5 | 6 points of damage; a brute's rush does it in one | 0.9 s of red warning on the floor, then it falls the same way every time: 30 to the player, 18 to enemies. It stays as a low wall that stops bolts and can be broken. |
| **Hanging censers**, 4 | Any hit at the pin | 0.9 s of red warning, then three swings along a fixed path: 9 to enemies and a hard throw, 16 to the player. Winds back in 14 s. |
| **Fire channels**, 3 | A 9 s beat: 5.2 quiet, 1.3 warning, 2.5 burning | Bites twice a second: 7 to the player, 2 to enemies. They burn at different times. |
| **The bell**, 1 | A heavy strike or a thrown body | Staggers every enemy within 11 m for 1.8 s, once every 45 s. If a brute strikes it, the next group arrives early instead. |

Pillars narrow a passage and never close a place: west and east shut one half of their arch, the south one leaves doors of 3.3 m or more each side, and the choir pair fall outward.

## The run

| Stage | Kind of goal | Place | What changes | Light |
|---|---|---|---|---|
| 1 The dead wake | slay | Crossing | Court channel lit | Red dusk |
| 2 Fire from the back | slay | Bone Garden | West wall breached; growth brightens | Greener |
| 3 Hold the circle | hold (0, 13.4) r 5 | Gate Yard | East wall breached | Sun lower, fog up |
| 4 Shields and brutes | slay | Choir | Yard breached; south-east lane burns | Embers rise |
| 5 Silence the ringers | ringers | All round the ring | The keystone falls; the middle door burns; north-west breach | Darkest, veins bright |
| 6 Something else hunts here | slay | Fire Court | North window breaks; the kiln roars | Firelight |
| 7 The Prior | boss (0, -21.6) | Choir | Screens fall, joining choir and crossing | Eclipse breaks, hard gold |

From the second night on the hunts trade zones, so a zone can come up at another stage. `arena.stage(zone, before)` takes the zone and the zones already fought over; its gates, fires, falling stone and light follow the zone.

`zones` gives every stage a hold circle, three ringers, a boss spot and favoured gates, so the rules may deal goals differently. Ringer order in stage 5 is cantor (-13, -24), warder (13.4, -9.4), bearer (7.4, 19.6): one long lap, with a choice of direction.

## Gates

18 in all: 13 open at the start, then one at each of stages 2 to 6. A gate with `until` shuts again after that stage: the south door after stage 3. `climb` comes up through the floor and `break` through the outer wall. Suggested use: pick from the zone's favoured gates first, at 7 to 22 m, never two in a row from the same gate, and open one behind the player only with a sound and an edge marker first.

## Who reads it

- **Bodies**: `solids.js` hands the stones and boxes to the body solver again whenever `arena.state.turn` changes. The thrown dead (`kin.blood`), the squad (`squad.js`) and bolts are told at the same moment.
- **Goals and gates**: `campaign.js` takes each stage's place, hold circle and ringers from `zones`; `play.js` asks `arena.gate` where the next enemy comes up, and applies each event's `harm` once.
- **The story's props**: `story.js` draws the lamps, the great door, the sealed door, the bell's glow and the altar slab from `s.tale`.
- **Ground** in world.js must stay flat to 6 m beyond the masonry.
