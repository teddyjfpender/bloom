# Ashen Vigil: how the night should play

What the game is trying to be, and why. The rules R1 to R15 are in `research.md`. The night is built in `campaign.js`; numbers there without a source are guesses for playtests.

## The promise

You are one huge, burning suit of armour against a clever horde, and the only way to stay alive is to go through them. Hold one ruined minster for one night of about ten minutes, light seven lamps, kill the Prior, and find out who has been knocking under the floor.


## The shape of a run

Target: 510 s of fighting and six walks of about 9 s, so about 9:25. Card choices stop the clock. The research file guessed 20 to 30 minutes; we keep 8 to 12 because one player, one place and one story fill that well.

| Clock | What happens | Tension, 0 to 10 |
|---|---|---|
| 0:00 | Start facing the sealed door and seven dead lamps. Three pilgrims are already climbing out. | 2 |
| 0:10 to 0:45 | **1. First lamp.** Pilgrims, then a small push from behind. | 3 to 5 |
| 0:45 | Lamp 1. One knock underfoot. Card. Walk west. | 1 |
| 0:54 to 1:59 | **2. The singers.** Fire over the tombs. | 4 to 6 |
| 1:59 | Lamp 2. Two knocks. Card. Walk south. | 2 |
| 2:08 to 3:23 | **3. The great door.** Hold while it grinds shut. | 5 to 8 |
| 3:23 | The door slams. Three knocks. The longest quiet so far. | 1 |
| 3:32 to 5:02 | **4. The bearers.** Shields, brutes, falling pillars. | 5 to 8 |
| 5:02 | Lamp 4. Four knocks. The Prior speaks from behind his door. | 2 |
| 5:11 to 6:21 | **5. The ringers.** The roof falls in. A lap in any order. | 6 to 8 |
| 6:21 | The bells stop. Music drops out. Five knocks, clear at last. | 0 |
| 6:30 to 7:45 | **6. The diggers.** The pack, fast and from every side. | 6 to 9 |
| 7:45 | Lamp 6. Six knocks. The sealed door opens by itself. | 3 |
| 7:54 to 9:24 | **7. The Prior.** Three phases, each ended by an execution. | 7, 8, 10 |
| 9:24 | Quiet. The player lights the last lamp by hand. | 0 |

**The walk** is the most important missing piece. After a card, enemies stay away until the player reaches the next place, or 14 s pass, or 20 s if they are standing at a lamp. It gives the story room, moves the fight, and makes the next stage feel chosen. A player in a hurry can sprint straight in.

**Inside a stage:** two rises. Halfway there is a 4 s breath, then a sound, then gates open behind the player and the biggest group arrives.


## The seven stages

Heavies in play at once: one in stage 4's first half, two after. Every spawn is on screen or announced by sound and an edge marker (R6).

### 1. The first lamp (45 s, the Crossing)
- **Goal:** clear the pilgrims under the first lamp.
- **Twist:** halfway, a howl, then a group from the west lane behind you.
- **Enemies:** pilgrims in groups of 3 up to 7. Near the end one wick runs in alone, then one warder, as previews.
- **Teaches:** strike, heavy strike, parry gold, execute.
- **World:** the lamp catches and the fire runs along the wall.
- **How it goes wrong:** you back into a corner and three attack in turn. Way out: dash through them into a tomb.

### 2. The singers (65 s, the Bone Garden)
- **Goal:** silence six marked cantors. Only they count; pilgrims keep coming until they are quiet.
- **Twist:** they move behind new tombs after each death. The last two sing together.
- **Enemies:** cantors 1, 2, 1, 2; pilgrims in fours; wicks in the second half.
- **Teaches:** choose your target, bat bolts back, use stone as cover, shoot wicks among their own.
- **World:** the west wall breaks open and the growth brightens.
- **How it goes wrong:** you chase singers and get hit from the side. Way out: the bell on the garden's north side staggers everyone within 11 m.

### 3. The great door (75 s, the Gate Yard)
- **Goal:** stay at the winch while the broken south door grinds shut. It keeps closing slowly if you leave.
- **Twist:** the line can break. With four enemies in the ring and you out of it for 5 s, the goal moves back to the Crossing. Progress is kept and two more groups come. Harder, never over.
- **Enemies:** a stream of pilgrims and wicks, with one cantor beyond the line so standing still is never safe.
- **Teaches:** hold ground, use the furnace on a full ring, save the dash.
- **World:** the door shuts for the rest of the night. Nothing enters by it again, and the player did that.
- **How it goes wrong:** wicks reach the ring in a clump. Way out: one shot sets them all off.

### The bearers (90 s, the Choir)
- **Goal:** break the burial party: three pairs, each a shield and a brute.
- **Twist:** the choir's two pillars. A brute's rush brings one down at once, and it hurts them as well as you.
- **Enemies:** warders with pilgrims, one bearer; then one bearer and two warders with a cantor; then two bearers. No more than 90 s in all.
- **Teaches:** heavy strikes break shields, dash from red, bait a rush into stone.
- **World:** the pillars you dropped stay down as low walls, and will be there for the Prior.
- **How it goes wrong:** a shield pins you while a brute winds up. Way out: dash through the shield, not away from it.

### 5. The ringers (70 s, one lap of the minster)
- **Goal:** execute three ringers, in any order.
- **Twist:** each ringer calls its own kind, and killing it stops them. The singer sends fire, the shield sends shields, the brute sends wicks. Your order is your plan.
- **Enemies:** pilgrims throughout, plus whichever kinds still ring.
- **Teaches:** plan a route, fight on the move, finish by hand.
- **World:** the keystone falls and splits the Crossing. One layer of music dies with each ringer. After the third, silence.
- **How it goes wrong:** a ringer recovers if you are slow to finish it. It loses some of its health for good, so a second try is shorter.

### 6. The diggers (75 s, the Fire Court)
- **Goal:** break the pack.
- **Twist:** they are not here for you. Between attacks they claw at the floor. Killing the pack mother (one larger vastling, marked) scatters the rest, who regroup and charge as one.
- **Enemies:** vastlings in fours to sevens, a few wicks as bait, one bearer late. Never cantors and seven vastlings together.
- **Teaches:** keep turning, parry the leap, lure enemies on to the fire.
- **World:** the north window breaks, the kiln roars, claw marks stay in the floor.
- **How it goes wrong:** you chase one and three jump your back. Way out: put a wall behind you, or stand by the kiln.

### 7. The Prior (90 s, Choir and Crossing joined)
- **Goal:** three phases, each closed by an execution.
- **Twist:** at the start of phases 2 and 3 he puts out a lamp, and the place dims. Your execution relights it.
- **An exam, not a new game (R15):** his sweep is the brute's swat (gold). His ground slam is the brute's slam, with a ring to dash through (red). His volley is the singers' bolts: bat them back. His call is the ringers' bell.
- **Phase 3:** he quickens, and seven knocks sound under the music.
- **World:** the screens fall and the eclipse begins to break.
- **How it goes wrong:** you fight his helpers and ignore him. They stay few and light, so each one is armour waiting to be taken.


## The story

**The question:** something under the floor is knocking. What is it?

**The truth.** When the sun burned, the city ran to the minster. The Warden let in all the undercroft could hold, shut the great door and stood in front of it. Those left outside became the pilgrims. The Prior's duty was to light seven lamps when it was safe to come up. Fire from each lamp shows through a grate in the crypt below. He looked at the burning sky, decided no one should wake to it, and put the lamps out. Then he rang the bells so nobody would hear the knocking.

So the player suspects a monster under the floor and is, in fact, lighting the way out for the people the Warden saved. The lamps give no power and keep no world alive. They are a message.

**Clues found by playing**
- The knocks always match the number of lamps lit. Someone below is counting. Nothing on screen says so.
- Pilgrims reach the door scratching at it, not at you.
- Warders carry door slabs. They were wardens too.
- Bells cover the knocking until stage 5 ends.
- The pack smells the living. That is why it digs.
- Chalk tally marks on the defeat screen, one for each night you fell.

**Lines** are in `script` in `campaign.js`: eight words at most, about 3 s each, only in a lull or a clear moment, never during a gold or red warning.

**The ending.** No menu until it is done. The player walks to the altar and strikes the last lamp alight. The altar slab grinds aside. Small lamps climb out of the dark, one by one. The eclipse breaks. The Warden kneels, and the music that has only ever been threat plays once as rest. For a cheap first version, show lights and sound only, with no people modelled. Then a choice: **Rest** (credits and rank) or **One more night** (the Second Watch).

**Defeats move the story on.** One line each, in order, then at random (`defeats`). The last two give the secret away gently to anyone who is stuck.


## Secrets and risks

1. **Answer the knocks (secret).** At a newly lit lamp, strike the air the same number of times as you heard. Someone answers with one soft knock. Answer all six and, in phase 3, those below pound the floor and stagger the Prior once. The end screen gains a line: `You were never alone up there.` Cost: up to 6 s of a lull.
2. **Ring the bell early (risk, clearly offered).** A heavy strike on the bell during a walk starts the next stage at once, with one marked elite added. Kill it for a fourth card at the next choice. Once a night. The bell glows and says `Ring for trouble. Better reward.`
3. **The hollow tomb (secret).** One tomb, different each night, sounds hollow when struck. Throw a body into it. It cracks, mends 30 armour and fills the furnace. It teaches the dash throw without a word.


## What the director does

One number, pressure from 0 to 1, from damage in the last 6 s, kills within 3 m, enemies within 5 m and armour left.

| State | Starts when | What it does |
|---|---|---|
| **Build** | a fight begins | Next group when a third of the last remain, or after 17 s |
| **Peak** | pressure passes 0.8 | Hold for 4 s with full turns |
| **Ebb** | peak ends | No new group for 6 to 9 s. Enemies on the floor stay dangerous but circle |
| **Walk** | a stage is won | Nobody attacks until arrival, or 14 s |

- **It changes when, who and from where.** Never damage or health within a run. Remove the extra damage for slow play. After 150 s in a stage, send the next group sooner and mark whoever is left.
- **It adapts out loud.** Keep the present four lessons. Swap at most one enemy in four, announce it, and drop it within a stage once the player changes. A counter must still be beatable by the favourite tool: shields fall to a gun aimed at a pillar or a pinned flank.
- **It gives way at the edge.** Below 30% armour, the next light enemy hit is always left open to execute, and no new heavy enters for 8 s. The way back is to attack (R2).
- **Fewer, better executions.** The random chance that a hurt light enemy staggers is 6%, and 30% below 30% armour. Parries and wall throws are sure ways to earn one, but for nine seconds after an execution anything short of a brute is thrown clear and dazed instead, unless the suit is nearly finished or nobody else is standing. A broken shield leaves its bearer helpless, not open.
- **It never cheats.** No blow from off-screen without a sound first. No gate twice in a row. Nobody hides: the last two run at you.
- **It uses the squad's plans as beats:** circle in the build, pincer or charge at the peak, rout and regroup in the ebb.


## Reasons to come back

Nothing needs repeated runs to unlock, and nothing sells power. The Second Watch, the modifiers and tonight's vigil open after one win. Class goals say "try it this way" and unlock a trim colour and another way to begin: wear it and the night starts with its upgrade, but the first lamp deals none, so it is a choice and not a gain. "Steady" and longer warnings are always there and never block the ending. All of it is data in `campaign.js`. An endless mode would only ever be a side door after a win (R1), and is not built. A goal once met is a button in the menu that puts its trim on the armour, and a win says the shortest way to the next rank.

**Nights that differ** (`nights.js`). The first night runs as written above, because it teaches. From the second on:

- **The road.** Stages 2, 4 and 6 trade places among the Garden, the Choir and the Fire Court. Neighbouring missions change turns. The great door keeps its yard, the ringers keep the whole minster and the Prior is always last. The stage number sets how hard they press; the mission sets what they are. Holding the door never presses harder than stage 4.
- **Forks.** While more than two missions are left, the player walks to one of two. Each names the kind of upgrade its lamp mostly deals.
- **One rare thing a night at most.** *Someone outside*: step off the ring and let them in, and the door loses progress; their lamp then mends 15% at each lamp and stands as an eighth in the morning. Always on the second night, later about one night in six. *A thief*: chase it across the floor for a second upgrade, or let it go and mind the fight. *The bargain*: put your last lamp out by hand; half his dead next stage and 35% armour, but the Prior is stronger.
- **Four with a trick.** *The Doorward* shields those beside it until its slab breaks. *The Answerer* bats your returned bolts back twice, faster each time. *The Full Coffin* bursts after it dies, on friend and foe. *The Sisters* must fall within six seconds of each other. Beating one gives a fourth card.
- **Help for those who keep falling.** Each fall since the last win is worth 7% armour at every lamp and one push against the Prior, five at most. It is told on the defeat screen, needs no setting and ends with a win.

| Bot, nights won | |
|---|---|
| Skilled, first night / later nights | 43 of 80 / 42 of 96 |
| Casual (misses 32% of warnings, misreads 15%), first night | 4 of 80 |
| Casual after 1, 2, 3, 4, 5 falls | 7, 21, 23, 39, 57 of 96 |
| Mash, still, hold, gunner, after 5 falls | 0 of 96 |

## Teaching

No tutorial room. Each lesson waits for its moment, uses at most eight words besides the button's name, and leaves once done. After a defeat, one sentence names what landed the last blow and its answer.

## Where the build departs from the plan

- The voice below says "Seven. I counted seven." after the last lamp is lit, not before. Until then only six are burning, and the count must always be true.
- The skilled balance bot wins 36 to 44 nights in 80 with each class, in 8.7 to 9.6 minutes. Executions run from 45 to 56 a win against an aim of 40 to 55, but the Sexton makes 66 to 69. Its losses fall in stages 2 to 7. The Prior takes the most, and stages 3 and 4 most of the rest. An S rank came 15 times in 159 wins.
- The Second Watch also brings each blow 4% sooner and 12% harder. The same bot, which does not adapt to it, wins 3 to 8 in 40.
- The night has its own dice for upgrades, gates and the hollow tomb, so tonight's vigil deals everyone the same hand. The fighting itself still differs with how you play.

## How we know it worked

- Bots: 9 to 11 minutes for a win, no stage averaging over 100 s, no class winning twice as often as another over at least 40 runs each.
- A graph of pressure shows two rises in each stage and a clear drop at each walk.
- Five new players: all can say what ends the night. Four of five can say what killed them. At least one asks about the knocking before stage 5.
- Someone who loses in stage 4 presses start again without being asked.

## Keeping it ours

Principles only are borrowed. Relit fires and a weary guardian are common in dark fantasy, so hold to what is ours: the lamps are a signal, someone below is counting, and the ending is being relieved of duty. Do not add a choice about letting the fire fade.
