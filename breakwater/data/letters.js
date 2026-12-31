import { modern } from './guns.js'
import { letterGun } from './runs.js'

// Match the signatures in Watch. Only direct firearm kills count towards
// the letter. Every kill, including a gaff or a trap, builds the streak.
export const letters = {
  21: { label:'Headshots', task:'Finish with a headshot', goal:8,
    title:'To Leni', text:'My bright girl, three taps when the lamp goes out. You know the answer. You’re old enough now to know I stayed at the key an extra minute every night, waiting for it.' },
  22: { label:'On the move', task:'Move at 2 m/s or faster as you fire', goal:45,
    title:'For the next cook', text:'Two spoons of salt in the big pot. Save the heel for Tom. Put a place out for the keeper even if the launch is late. Nobody should have to ask for a plate.' },
  23: { label:'Aimed kills', task:'Let the sights settle before the kill', goal:30,
    title:'Dear Pip', text:'That blue line was your skipping rope first. I spliced in a length of my own so it would reach the bell. When you hear her from the hill, it’s your end ringing.' },
  24: { label:'10 m or more', task:'Shoot from at least 10 metres away', goal:10,
    title:'The missing light', text:'You asked why I left the tower off the little map. Shut the matchbox and hold it to the sun. That pinhole is where the light goes. Now you can bring us home.' },
  25: { label:'Crouched kills', task:'Stay crouched as you fire', goal:20,
    title:'For my apprentice', text:'I wrote one more crossing on the engine cover. I meant mine. Take the brass key out of my locker. Your hands are steadier than they were in May. She’s yours.' },
  26: { label:'4 m or less', task:'Shoot from four metres or closer', goal:18,
    title:'Dear Alf', text:'You said you wanted to go where I go. I put your name in the helmet beside mine. When the glass steams up I can still read it backwards. Tell Mam I never went down alone.' }
}
export const letterIndex = (weapon,wind) => modern.indexOf(letterGun(weapon))*3 + wind

// Marks are the best count in a crossing that actually finished.
// One delivery in any wind opens the letter for this keeper.
export const delivered = (mail,id) => [0,1,2].some(wind=>{
  const r=mail[letterIndex(id,wind)]
  return r.wins>0 && r.marks>=letters[id].goal
})
export const deliveryCount = mail => modern.filter(id=>delivered(mail,id)).length
export const reply = {
  title:'To the keeper',
  text:'Dad said to send you the fourth tap. I couldn’t reach the key, so I took the little mirror off Mam’s bicycle. When you saw the hill wink back at you, that was me.',
  from:'Leni Reyes'
}
