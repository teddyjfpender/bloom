// Every spoken and written line. Twelve words a line at most, because it is read
// in a fight. on: what calls for it (see loop/voice.js). w: how much it matters,
// 3 cuts in, 2 waits its turn, 1 is said only in quiet. Several lines for one
// moment take turns from night to night, so a tenth run still has new ones.
const all = `
round:1 3 tam Relief? Thank God. I'm in the hut. Don't mind the door.
round:1 3 tam You came! Boat's gone? Never mind. It's nearly morning.
round:1 3 tam Somebody's on the rocks. It isn't one of ours. Not any more.
early:gaff 2 tam Boathook for the close ones. Pays better, too.
early:head 2 tam Go for the head. They were never much for thinking.
cleared:1 2 tam Quiet. That's slack water. Spend what you've got.
cleared:1 2 tam That was the tide asking. The next one insists.
round:2 1 tam There's a board by the hall door. It tells the tides.
cleared:2 2 tam The hall has turbines. I'd dearly love some light.
round:3 3 tam Tide's making. They come up with it. Watch the wet.
round:3 3 tam Water's coming. Something long is coming with it.
round:4 2 tam One of them calls to the others. Stop its breath.
round:5 3 tam Lamps are out? I can't tell. It's always dim in here.
round:5 3 tam If you see a lamp out there, it isn't me.
cleared:5 2 tam Sea's drawn right back. Wreck's showing. I'd rather not look.
round:6 2 tam That one's wearing half a ship. Try his knees.
round:7 2 tam Mind the nets. I knitted some of those.
round:8 3 tam Big water. Get your feet off the mole!
round:9 3 tam Something big on the harbour floor. It walks like Edda walks.
cleared:9 2 tam She's under us. Shut some doors. Load everything.
round:10 3 tam Go for the hose. She has to breathe. She has to.
cleared:10 2 joss Outpost, this is Joss. Show me a flare, west end.
cleared:10 2 joss I'll come in close once. Flare gun's on the mole.
round:11 2 tam They're running now. Edda always said walk on deck.
round:12 2 tam I keep sending the same message. Nobody reads it back.
round:13 3 tam Hush. They can't see tonight. Don't let them hear.
round:14 2 tam I had tea before you came. The cup's still warm.
round:15 3 tam Dark again. Second time tonight. Or is it the same time?
cleared:15 2 joss Still there? Stubborn. I like stubborn. Flare if you want me.
round:16 2 tam You're good at this. I'm sorry you're good at this.
round:17 2 tam I can hear every one of them. I know some names.
round:18 3 tam That's the whole sea stood up. Hold on to something!
round:19 2 tam If I stop talking, keep going. I shan't stop talking.
round:20 3 tam She's spliced wire into the hose. Keep cutting.
cleared:20 2 joss Twenty. My crew don't believe me. Flare, any time.
round:21 2 tam Nobody's ever sat this late with me.
round:25 2 tam I've stopped counting. You haven't. That's nice.
round:30 2 tam Edda left it written. "Whoever stays this long is crew."
turn 2 tam Other side! They're coming round the other side!
turn 2 tam That was half of them. Here's the rest.
turn 2 tam Behind you, I think. It's hard to tell, from in here.
learned 2 tam They're going round the other way. They've learnt your walk.
learned 2 tam Same road twice? They noticed.
last 1 tam One left, by the sound of it.
low 2 tam You're bleeding on my island. Move!
low 2 tam Get behind something. Breathe. It's nearly morning.
down 3 tam No no no. Shoot one. Get up. Please.
up 3 tam Ha! Don't ever do that again.
poor 1 tam Not enough. Edda kept strict accounts.
nopower 1 tam It wants current. Turbines. North side.
power 3 tam Oh, that's lovely. I can hear the hum. Can you see me?
power 3 tam Lights! Oh, well done. Is it morning?
turbines 3 tam That's done it. They heard that across the bay. Hold on!
door:1 1 tam Boathouse. Mind the third step. Everyone falls on it.
door:2 1 tam The hall. She used to sing over those engines.
door:3 1 tam That goes to the bunks. I haven't slept in weeks.
door:4 1 tam Pipe run. It's quicker than it smells.
door:5 1 tam That's the lighthouse. Dark since the order came.
door:6 1 tam Ice cellar. Fish mostly. Fish and one other thing.
door:7 1 tam You're coming up here? I should tidy.
door:8 1 tam Out to the mole. The Merrow ties up there. Tied.
door:9 1 tam Sea gate. Whose idea was it to open that?
hut 2 tam Is that you outside? The door sticks. It's always stuck.
hut 2 tam Why would anyone chain it? ... Is it chained?
hut 2 tam I'd come out, but I'm on watch.
built 2 tam Edda drew that. She never got to try it.
built 2 tam That's not in the manual. I wrote the manual.
refitted 1 tam You put lightning in it. Of course you did.
haul 1 tam Pull slowly. The sea doesn't like giving things back.
many 2 tam What was that? The set jumped off the desk!
many 2 tam I felt that through the floor. Do it again.
boss 3 tam That's her suit. That's Edda's suit. Edda?
hose 3 tam She's lost her air! Now, while she's down!
bossdead 3 tam She dropped something. I don't want to know what.
page:1 2 tam Her handwriting. She pressed hard when she was cross.
page:2 2 tam I don't remember that night. I remember the crossing.
page:3 3 tam You're under the Merrow? Read me the name on her.
page:4 2 tam She built that horn for us. For all five of us.
page:5 3 tam "Tam still answers." Well, of course I still answer.
key 3 tam That's the tower key. The hut's on the same ring.
crane 2 tam I hear the crane. Nobody's worked it since the Merrow.
shackle 2 tam That's one of the chains. Leave the ship. Take the bell.
winch 3 tam It's coming up! Stay by it. Don't let them foul the wire.
half 3 tam Tide's turning on you. You've time. Not much.
bellup 3 tam That's our bell. I'd know it anywhere. Why's it wet?
prism 2 tam Careful. That's four hundred candles of glass.
prisms 3 tam She'll light now. Come and see me first. Would you?
hutopen 3 tam Come in, come in. ... I can't see you.
hutopen2 3 tam The chair's empty? ... I'm sitting in it.
tapwrong 1 tam Long, short, then three long. That's me. Slowly.
signed 3 tam Six weeks. I went down with her. Didn't I.
signed2 3 tam Well. Somebody has to keep the line open. I'll stay on.
long1 3 tam There she burns. Oh, there she burns. Hold them off her!
long2 3 tam They're coming to the light. All of them. Give them some.
long3 3 tam Last minute. It really is nearly morning.
edda 3 edda Put it out. Put it out. They'll strike the rocks.
edda2 3 tam She's still following the order. Ring the bell. She'll know it.
bell 3 edda That's the Merrow. ... She's in. They're all in.
home 3 tam Lamb. Moss. Pike. Vane. Orrell. All ashore. Signing off.
keep 3 tam You put it out. Right. Good. I'll put the kettle on.
boat 2 joss I see you. Hold the landing. I'm not stopping twice.
landed 3 joss Jump! Now! Leave the kettle!
away 3 joss Don't look back at it. They wave. Don't wave.
crewname 2 tam They say your name now. It's quite friendly, really.
watch:1 3 joss Outpost, answer me. The lifeboat's taking water. Clear the yard.
watch:1 3 joss Joss here. Two injured. Get those things away from the gate.
watch:1:route:1 3 joss Boathouse. Yellow can, by the cradle. Mind the water.
watch:1:route:2 3 joss Green case, Ice Cellar. One of those bandages is yours.
watch:1:cargo:1 3 joss Smell that? We can make a second trip on that.
watch:1:cargo:2 3 joss Keep it dry. One of them's only seventeen.
watch:1:third 3 joss Sea gate's clear. Turn right through it. West end.
watch:1:hold:1 3 joss Thirty seconds. Keep them off the landing.
watch:1:hold:2 3 joss Running on fumes here. Hold the landing for forty-five seconds.
watch:1:end:1 3 joss Hear those whistles? More survivors. We're going back.
watch:1:end:2 3 joss Keep that pressure on. I'll get us home.
watch:2 3 tam Come inside the signal. Someone's trying to get through.
watch:2 3 tam Headshots clear the interference. Hold that circle for me.
watch:2:route:1 3 tam Hall's open. Main aerial. It's the engineer, I'm certain.
watch:2:route:2 3 tam Boathouse. The launch has a little set like mine.
watch:2:post:5 3 tam He's reading out the order. The last word's missing.
watch:2:post:6 3 tam He's counting the crew. He says there's one missing.
watch:2:third 3 tam Past the generators, up the stairs. Send from the terrace.
watch:2:sent:1 3 tam The order's through. Was that my hand that signed it?
watch:2:sent:2 3 tam I've got the list. Six aboard, six drowned. One on watch.
watch:2:end:1 3 tam Temporarily. She was supposed to turn it back on.
watch:2:end:2 3 tam Say the last one again. Slowly. That's my name.
watch:3 3 edda They've plated your gun. You'll need it when I surface.
watch:3 3 edda Put your ear to the barrel. Can you hear the bell?
watch:3:route:1 3 edda Low tide. Break their plates. I've packed you extra rounds.
watch:3:route:2 3 edda Stay out of the water. They'll follow me in.
watch:3:third 3 edda When the bell rings, cut the hose. Whatever I say.
watch:3:diver 3 tam See that line behind her? Shoot it or hook it.
watch:3:down 3 edda The helmet's empty. It always was.
watch:3:end:1 3 tam Six names inside the helmet. There's room for one more.
watch:3:end:2 3 edda Wait. Who brought you here?
watch:4 3 tam I found six tags inside the helmet. Each one matches a gun.
watch:4:route:1 3 tam Sending their names. Aim for the head. It counts twice.
watch:4:route:2 3 tam I'll strike them out. Let them close. Four metres.
watch:4:third 3 joss Two more tags. I can hear them knocking on the hull.
watch:4:end:1 3 tam Six present. And the reef is clear.
watch:4:end:2 3 joss Who made up these bunks? There's nobody down here.
cross:1:0 3 joss Six aboard. Seven voices answering. Keeper, clear that yard.
cross:2:1 3 tam Joss brought spare fuel. Headshots save two seconds inside the circle.
cross:2:2 3 joss Kept the dressings. Every pulse, I'll see to your wounds.
cross:2:hook 2 tam Your hook's live. Hit one and the others fall.
cross:3:1 3 tam Engineer's on the valve. Nine seconds once you cut the hose.
cross:3:2 3 joss Cut that hose. My deckhand will load your gun.
cross:4:1 3 edda Bigger magazines. Faster reloads. Find out who carried those guns.
cross:4:2 3 edda Brakes fitted. They'll fire faster. Bring me all six tags.
cross:4:third 3 tam Two tags left. Someone's knocking from inside my radio.
cross:4:end:11 3 edda Keep your coat. They won't come for you until tomorrow.
cross:4:end:12 3 edda Read the book, keeper. Just one name left.
cross:4:end:21 3 joss Stay on the line. Hear yourself bringing them home?
cross:4:end:22 3 tam Edda's on watch. Who did you say you were?
tag:21 2 tam Reyes signs off with three taps. His daughter sends the fourth.
tag:22 2 joss Will Pike. Always laid an extra plate. Yours, I suppose.
tag:23 2 tam Tom Ariki could tie that splice with his eyes shut.
tag:24 2 joss Eli drew this island on a matchbox. Left the lighthouse out.
tag:25 2 joss Found Finn's note under the engine cover. One crossing left.
tag:26 2 edda Owen scratched two names in here. His brother never sailed.
cleared:30 2 joss There's mail in my net. All addressed to the Relief.
round:33 2 joss Saved a child's drawing. Yellow boat on a black sea.
cleared:35 2 joss On the back, four dots. Know what they mean?
round:38 2 tam Ivo Reyes used three to sign off. His little girl answered.
cleared:40 2 joss The lining's coming loose. There's a slip of paper inside.
round:43 2 joss 'Please give the keeper the last tap.' That's all.
cleared:44 3 tam Joss, send three short. Leave the key open after.
round:47 2 joss Sent them. The whole island answered. Did you hear?
cleared:50 2 joss Another boat came alongside. She's painted yellow.
round:54 2 tam Did the lad with the wireless make it? Ivo Reyes?
cleared:57 2 joss He's aboard. Won't let go of the paper.
cleared:60 3 joss There's your fourth, Relief. He made it home.
watch:5 3 joss Mailboat alongside. Two minutes, keeper. Don't let them aboard.
watch:5:second 3 joss More rounds in your bag. First sack's aboard!
watch:5:third 3 tam Forty seconds. One more load of ammunition. Keep them back.
watch:5:end:0 3 joss We're clear! That bag was moving. I swear it was.
`
const people = { tam: 0, edda: 1, joss: 2 }
export const names = ['Tam', 'Edda', 'Joss']
export const lines = all.trim().split('\n').map(row => { const [, on, w, who, say] = /^(\S+) (\d) (\w+) (.+)$/.exec(row); return { on, w: +w, who: people[who], say } })

// Append new calls at the end of the table. The keeper’s existing log
// remembers how often each row was heard by its original row number.
const opening = lines.findIndex(l=>l.on==='cleared:30')
const ending = lines.findIndex(l=>l.on==='cleared:60')
export const fourthTap = lines.slice(opening, ending+1).map((l,n) =>
  ({ i:opening+n, round:Number(l.on.split(':')[1]) }))

// The six pages, in the keeper's hand, and where each is to be found.
export const pages = [
  { title: 'Page 1. The order', where: 'Mess', text: 'Order by wireless, 14 November. No light to be shown until told. I asked them twice. Three hulls due home this week and one is ours. Tam says it will be a day or two. I have put a coat on the hook for each of them so they will find them dry.' },
  { title: 'Page 2. The night', where: 'Ice Cellar', text: 'The Merrow came home at ten past two with no light to come home to. I heard her take the mole. I had matches in my pocket the whole time. I went down with a lamp then, when it was no use to anyone.' },
  { title: 'Page 3. The bell', where: 'The Reef, when the sea is out', text: 'She lies upright, as if she meant to stay. Her bell still rings with the swell. When I sound the horn, the bell answers. When the bell answers, they get up. I have only just understood what I made.' },
  { title: 'Page 4. The Caller', where: 'Boathouse', text: 'I have turned the fog signal round so it calls in and not out. A low note, a fourth, and one under it that is flat. Five men know that call. I did not think how many others had drowned within the sound of it.' },
  { title: "Page 5. The slate", where: 'The Diver carries it', text: 'Tam still answers. I put the chain on because he walks when the horn goes, and he does not know. Taking the suit down to cut the bell loose. If the lamp were lit they would have no need of a horn. But I was told no light.' },
  { title: 'Page 6. The watch list', where: "Tam's hut", text: 'In a different hand, wet through. "Lamb, Moss, Pike, Vane, Orrell. All aboard. Asked the island for a light at 02.08. Asked again at 02.09. Still asking. T.O."' }
]
// The steps of the Long Call. hint is in the log from the start; plain is added
// once three nights have ended without the next step being taken.
export const steps = [
  { title: 'Wake the hall', hint: 'The turbines have not turned since the order.', plain: 'Generator Hall, north side. Throw both turbines, then stay near them for twelve seconds.' },
  { title: 'Read the watch', hint: 'She kept a log. The sea has some of it.', plain: 'Find pages 1, 2 and 3: the Mess, the Ice Cellar, and the Reef behind the wreck when the tide is at ebb (rounds 5, 10, 15).' },
  { title: 'Meet the Diver', hint: 'Whatever walks the harbour floor comes ashore at the tenth tide.', plain: 'Put the Diver down in round 10. Cut her hose, strike while she gasps. She drops the tower key.' },
  { title: 'Raise the bell', hint: 'The horn is only half of it. Something answers from the wreck.', plain: 'At ebb: crane lever on the Mole, then the three shackles on the wreck. Hold the Reef for a minute while the winch runs.' },
  { title: 'Mend the lamp', hint: 'Three prisms were hidden so nobody could break them.', plain: 'Ice Cellar, Lighthouse Court, Boathouse. Carry each to the lift at the foot of the tower. Hands full: no running.' },
  { title: 'Sign him off', hint: 'Somebody ought to tell him.', plain: "In slack water open the wireless hut and tap his sign on the key: long, short, long, long, long. The hut lamp blinks it." },
  { title: 'The Long Tide', hint: 'Light it. See who comes.', plain: 'Round 12 or later. Light the lamp at the lift. Stay in the court three minutes and aim the beam. When Edda comes, ring the bell on the east side of the tower.' }
]
// Things done, not things ground out. gift: what the log gives for some of them.
export const deeds = [
  ['Old iron', '25 kills with the boathook in one night'], ['A steady hand', 'Twelve heads in a row'], ['Not yet', 'A kill with under 20 health'], ['Fifteen fathoms', '15 kills without a pause'],
  ['A good haul', 'Five at one blow'], ['The whole net', 'Ten at one blow'], ['Give them back', 'Ten sent over the edge into the sea'], ['Heavy goods', 'A Plater sent into the sea'],
  ['Caught in the air', 'A Slip killed as it leaps'], ['Station property', '15 kills with traps in one night'], ['Sea legs', '30 kills standing in water'], ['From the floor', 'Kill one while you are down, and get up'],
  ['Manners', 'Stop a Crier in the middle of the call'], ['No room left', 'Every place on your skin inked'], ['The tenth tide', 'Put the Diver down'], ['Dry', 'A whole round unhurt, from the third on'],
  ['Quiet night', 'A round without firing a shot, from the fourth on'], ['Yard dog', 'Reach round 5 with no door opened'], ['Clean skin', 'Reach round 10 with no tattoo'], ['Open house', 'Every door open'],
  ['The Hush', 'Come through the thirteenth tide'], ['Half the night', 'Reach round 15'], ['Workshop', 'Build three machines in one night'], ['Relieved', 'Leave on the boat']
].map(([name, how]) => ({ name, how }))
// Ranks by how far the night went.
export const ranks = [[0, 'Washed out'], [3, 'Landsman'], [6, 'Hand'], [9, 'Able'], [12, 'Watchman'], [16, 'Bosun'], [20, 'Keeper'], [25, 'Old Keeper']]
export const rankOf = round => ranks.filter(r => round >= r[0]).at(-1)[1]
