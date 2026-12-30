import { maps } from './maps.js'

// Order matches the Blood studio's four art directions. ID strings are
// stable in local profiles. Each world plays on its own map from maps.js.
export const themes = [
  {
    id:'afterglow', era:0, map:maps.station, name:'Afterglow', label:'Coastal', place:'Station 07', region:'Pacific Rim',
    description:'Defend a seaside research station. Hold off five waves of infected and build defenses with scrap.',
    accent:'#ffdb42', ink:'#10233b', sky:0xffffff, sun:0xffdbab, fog:0x8fc4f9,
    weapons:['RANGER AR','SCATTERGUN','PLASMA'], mob:['Briar','Skitter','Graft'],
    emblem:'M1 21L12 2l11 19h-5L12 10 6 21zm8 0 3-6 3 6z'
  },
  {
    id:'medieval', era:1, map:maps.bailey, name:'Crownfall', label:'Medieval', place:'Highkeep', region:'The Salt March',
    description:'Hold the gates of Highkeep through five waves of the blight. Collect scrap and fortify the bailey.',
    accent:'#ffcc72', ink:'#321b2a', sky:0xffe6c8, sun:0xffbd75, fog:0xf1b790,
    weapons:['REPEATER','ARBALEST','SUN LANCE'], mob:['Thrall','Wisp','Ogre'],
    emblem:'M2 5l5 4 5-7 5 7 5-4-2 11H4zm2 13h16v3H4z'
  },
  {
    id:'wwii', era:2, map:maps.outpost, name:'Breakwater', label:'WWII', place:'Outpost 44', region:'South Pacific', href:'/breakwater',
    description:'A storm, a dead lighthouse, 1944. Hold the rock against the drowned, read the tide and last until the boat.',
    accent:'#f6e3aa', ink:'#222b21', sky:0xc4d1cc, sun:0xffe3ad, fog:0xaebda7,
    weapons:['CARBINE','TRENCH GUN','MARKSMAN'], mob:['Scout','Runner','Heavy'],
    emblem:'M12 1l3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1z'
  },
  {
    id:'future', era:3, map:maps.forge, name:'Vesper', label:'Far future', place:'Vesper IX', region:'The Outer Choir',
    description:'Guard the last star forge on Vesper IX. Survive five waves of the Hollow and rebuild the perimeter.',
    accent:'#70ffe0', ink:'#1b1536', sky:0xdbb7ff, sun:0xff947d, fog:0xa38ae5,
    weapons:['SPLINTER','BREACHER','ION PIKE'], mob:['Husk','Rend','Colossus'],
    emblem:'M12 0l3 8-3 5-3-5zM1 4l7 6 4 8 4-8 7-6-5 12-6 8-6-8z'
  }
]

// A world with its own rules and page. Not a skin, so it stays out of the list.
export const vigil = {
  id:'vigil', name:'Ashen Vigil', place:'The Necropolis', label:'Dark future', map:maps.necropolis, href:'/vigil',
  emblem:'M12 1l2 4h-4zM5 9q0-5 7-5t7 5v6l-4 7H9l-4-7zm2 2l1 3h3v5h2v-5h3l1-3-5 1z'
}

export function themeFor(id) {
  return themes.find(t=>t.id===id) ?? themes[0]
}
