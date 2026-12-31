import { modern } from './guns.js'

// Alternate watches are complete stories on the same island. Post numbers
// and wave order travel with the deck so the log and the rules agree.
export const LONG_CALL = 0, LAST_BOAT = 1, DEAD_AIR = 2, BELL_HUNT = 3, SIX_NAMES = 4, DEAD_LETTERS = 5

export const runs = [
  {
    name: 'The Long Call', style: 'Survival', length: 'Open ended', icon: 'lamp',
    pitch: 'Find the keeper, light the tower or survive another tide.',
    brief: 'Seven clues connect the wreck, the bell and the silent lighthouse. Joss can take you off the island from round ten.',
    plan: ['Power the hall', 'Follow the log', 'Choose an ending']
  },
  {
    name: 'Last Boat', win: 2, style: 'Extraction', length: '3 waves + rescue', icon: 'boat',
    pitch: 'Joss has room for one more load. Pick it up and hold the pier.',
    brief: 'A lifeboat is taking water. Fight through the yard, choose a cargo, then keep the west landing clear until Joss pulls alongside. Reload at the horn. Joss sends a magazine if you’re low.',
    plan: ['Clear the yard', 'Recover cargo', 'Board at the Mole'],
    question: 'One trip left',
    voice: 'Joss', message: 'Two men hurt. Engine running on fumes. What can you bring?',
    routes: [
      { name: 'Fuel', icon: 'fuel', place: 'Boathouse', effect: 'A shorter hold', line: 'Carry fuel through the flood. Hold the landing for 30 seconds.',
        ending: 'The engine catches', coda: 'Joss turns back for the second lifeboat. Two short whistles answer her.' },
      { name: 'Field dressings', icon: 'medical', place: 'Ice Cellar', effect: 'An extra life', line: 'Bring the medical case. Gain a lifeline and hold for 45 seconds.',
        ending: 'Two pulses', coda: 'Both men are breathing when the engine gives out. Joss rigs a sail from a coat.' }
    ]
  },
  {
    name: 'Dead Air', win: 5, style: 'Zone defence', length: '3 transmissions', icon: 'radio',
    pitch: 'Stay near each transmitter long enough to relay a distress call.',
    brief: 'Leaving the circle pauses the call. Headshot kills inside save a second. Two pulses stagger light enemies and charge your boathook. Hit one in the circle to knock nearby Hands down. Sending refills both weapons.',
    plan: ['Tune the yard', 'Choose a relay', 'Send the message'],
    question: 'Whose call goes first?',
    voice: 'Tam', message: 'Two stations on the same frequency. I can only save one.',
    routes: [
      { name: 'The engineer', icon: 'power', place: 'Generator Hall', effect: 'Wide signal · 30 s', line: 'Use the main aerial. More room to move, with an armoured escort on the way.',
        ending: 'The missing word', coda: 'The engineer saved the order to dim the light. Tam reads the last word twice. “Temporarily.”' },
      { name: 'The deckhand', icon: 'radio', place: 'Boathouse', effect: 'Tight signal · 20 s', line: 'Use the launch radio. A short burst in the flood, with Slips closing in.',
        ending: 'The passenger list', coda: 'The deckhand reads six names into the storm. The man on the radio asks him to repeat his own.' }
    ]
  },
  {
    name: 'Bell Hunt', win: 6, style: 'Boss hunt', length: '2 waves + the Diver', icon: 'bell',
    pitch: 'Start with a refitted weapon. Cut the hose and face the Diver.',
    brief: 'The armoury has plated your starting weapon and filled its reserves. Pick a second fitting package after the first wave. Break the air hose, then aim for the helmet.',
    plan: ['Break the escort', 'Choose fittings', 'Sever the hose'],
    question: 'A voice under the bell',
    voice: 'Edda', message: 'I can lead them to the rocks or into the shallows.',
    routes: [
      { name: 'The rocks', icon: 'mag', place: 'Low tide', effect: 'Extended Mags · Fast Reload', line: 'Face Platers on dry ground. Your starting gun gets a larger magazine and faster reloads.',
        ending: 'Marks in the stone', coda: 'Inside the helmet, six names are scratched into the copper. A seventh line is still blank.' },
      { name: 'The shallows', icon: 'rapid', place: 'High tide', effect: 'Rapid Fire · Muzzle Brake', line: 'Take on swimmers and a Netter. Your starting gun fires faster with less kick.',
        ending: 'One clean breath', coda: 'The bubbles stop. On the wireless, Edda takes a breath and asks who brought you here.' }
    ]
  },
  {
    name: 'Six Names', win: 7, style: 'Gun relay', length: '3 pairs · 6 refits', icon: 'tags',
    pitch: 'Fight with two guns at a time. Fill both tallies for the next pair.',
    brief: 'Six names in the helmet. Six guns from a wreck that hasn’t happened yet. Each wave issues two refits. Score with both, then clear the survivors. Your modern pick goes first.',
    plan: ['Mark the first pair', 'Choose how to remember them', 'Finish the roll'],
    question: 'The last entry',
    voice: 'Tam', message: 'Six men lost tomorrow. I can send their names now or cut them out of the book.',
    routes: [
      { name: 'Send the names', icon: 'radio', place: 'The wireless', effect: 'Headshot kills count twice', line: 'Aim high. Armoured crew and Lanterns come looking for the signal.',
        ending: 'Present', coda: 'Tam calls the roll. Six voices answer. The ship turns away from the reef a day before it sails.' },
      { name: 'Tear out the page', icon: 'tags', place: 'The ledger', effect: 'Kills within 4 m count twice', line: 'Let them close. Slips and runners pour in with the flood.',
        ending: 'Blank paper', coda: 'The paper burns blue. Joss counts six empty bunks on the relief boat. Nobody remembers who slept there.' }
    ]
  },
  {
    name: 'Dead Letters', win: 8, style: 'Score attack', length: '2 minutes', icon: 'letter',
    pitch: 'Hold the island for two minutes. Chain kills with a modern refit.',
    brief: 'One gun. Three bells, no breaks. Keep kills within 3.2 seconds to build a 4× streak. Play to your weapon’s strength for double points.',
    plan: ['Guard the mailboat', 'Protect the sacks', 'Hold until departure'],
    voice:'Joss', message:'They put six letters in my net. All postmarked tomorrow.'
  }
]
// Route numbers in Watch start at one. Route zero means the choice is still ahead.
export const recordId = (mode,route,wind) => (mode-1)*6+(route-1)*3+wind
export const duration = seconds => `${Math.floor(seconds/60)}:${String(Math.floor(seconds%60)).padStart(2,'0')}`
export const validRun = mode => Number.isInteger(mode) && mode >= 0 && mode < runs.length ? mode : LONG_CALL

// Opposite positions on the six-gun rack form a pair. The weapon
// selected in the armoury rotates the starting position for this run.
export function openingPair(weapon,wave=1) {
  const first=(Math.max(0,modern.indexOf(weapon))+wave-1)%6
  return [modern[first],modern[(first+3)%6]]
}

// The gun numbers survive a change of starting pair. The dates on the
// six tags are the same, one day later than the keeper's last entry.
export const crew = [
  { name:'Ivo Reyes', trade:'Radio operator', line:'Waits three beats before he signs off. His daughter taps the fourth from shore.' },
  { name:'Will Pike', trade:'Cook', line:'Puts out a seventh plate. Says you never know who the tide will send.' },
  { name:'Tom Ariki', trade:'Bosun', line:'Tied the blue rope on the bell. He could splice it blindfolded.' },
  { name:'Eli Ward', trade:'Lookout', line:'Drew the island on a matchbox. The lighthouse is missing from the drawing.' },
  { name:'Finn Chen', trade:'Engineer', line:'Left a note on the engine cover. Enough for one more crossing.' },
  { name:'Owen Moss', trade:'Deckhand', line:'Wrote his brother’s name on the inside of the helmet. His brother never sailed.' }
]
export const crewOf = id => crew[modern.indexOf(id)]
// A score attack always has one modern refit. A guest loan never
// overwrites the player's saved choice of a classic starter.
export const letterGun = id => modern.includes(id) ? id : 23

// Coordinates are on clear ground. Transmission times count 60 Hz ticks.
// A route picks one of the two cargo sites or one of the two middle relays.
export const posts = [
  null,
  { x:-16.9, z:9.2, radius:1.9, name:'Fuel', place:'Boathouse', icon:'fuel' },
  { x:16.2, z:19, radius:1.9, name:'Field dressings', place:'Ice Cellar', icon:'medical' },
  { x:-33, z:28.5, radius:10, name:'West landing', place:'The Mole', icon:'boat' },
  { x:-3.1, z:5.55, radius:5.1, ticks:18*60, name:'Mast', place:'Signal Yard', icon:'radio' },
  { x:0, z:-14, radius:5, ticks:30*60, name:'Main aerial', place:'Generator Hall', icon:'radio' },
  { x:-17.6, z:8, radius:3.6, ticks:20*60, name:'Launch radio', place:'Boathouse', icon:'radio' },
  { x:24.7, z:-12.6, radius:4.9, ticks:36*60, name:'Wireless hut', place:'Radio Terrace', icon:'radio' }
]

// Counts include ordinary Hands only. Specials have their own warning,
// budget and schedule. Difficulty scaling is applied after this table.
const patrol = (count,alive,hp,gap,run,tide,specials = {}) => ({
  count,alive,hp,gap,run,tide,turns:count < 20 ? 2 : 3,lurch:1-run,
  cutters:count < 14 ? 0 : .2,special:0,slip:0,crier:0,plater:0,netter:0,buoy:0,lantern:0,...specials
})
const waves = {
  [DEAD_LETTERS]: [
    patrol(90,9,190,1.16,.65,1),
    patrol(90,13,240,1.08,.76,1,{crier:1}),
    patrol(90,18,285,.94,.86,2,{netter:1,plater:1})
  ],
  [LAST_BOAT]: [
    patrol(9,7,108,1.45,.48,1),
    patrol(15,10,158,1.18,.62,2),
    patrol(20,13,215,1,.72,1,{ crier:1,netter:1 }),
    patrol(1,10,215,1.12,.75,1) // the approach of the launch
  ],
  [DEAD_AIR]: [
    patrol(10,8,128,1.28,.48,1),
    patrol(14,11,175,1.16,.60,2),
    patrol(23,14,222,.94,.72,1,{ special:3,crier:1,plater:1 })
  ],
  [BELL_HUNT]: [
    patrol(15,10,220,1.15,.68,1,{ crier:1 }),
    patrol(22,14,265,.95,.74,1),
    patrol(23,15,310,.94,.78,0,{ special:4 })
  ],
  [SIX_NAMES]: [
    patrol(8,7,175,.97,.70,1),
    patrol(11,10,240,.88,.74,1),
    patrol(15,13,304,.78,.8,1)
  ]
}

// Each refit in the last chapter gets two fittings from Bell Hunt. Bring up
// a Crier and a faster second group for the last two tags. A stand-alone
// relay keeps the smaller patrol, as does a campaign on Calm.
const lastRoll = patrol(21,14,304,.68,.84,1,{crier:1})

// Only completed chapters travel with the deck. Check each index before
// writing to the integer view so a missing, fractional or string route
// cannot become a valid choice by conversion.
function packVoyage(deck, voyage) {
  deck.voyage.fill(0)
  if (deck.mode <= LAST_BOAT || deck.mode > SIX_NAMES || !Array.isArray(voyage) || voyage.length !== deck.mode - 1) return
  for (let i = 0; i < voyage.length; i++) {
    if (voyage[i] !== 1 && voyage[i] !== 2) return
  }
  deck.voyage.set(voyage)
}

export function packRun(deck,night) {
  const mode = deck.mode = night?.day ? LONG_CALL : validRun(night?.mode)
  packVoyage(deck, night?.voyage)
  if (!mode) return
  posts.forEach((p,i) => {
    if (!p) return
    Object.assign(deck.posts[i],{x:p.x,z:p.z,radius:p.radius,ticks:p.ticks ?? 0})
  })
  waves[mode].forEach((row,i) => Object.assign(deck.tally[i],row))
  if (mode===SIX_NAMES && deck.voyage[2] && night.wind!==0) Object.assign(deck.tally[2],lastRoll)
}
