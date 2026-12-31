// One map for each world. Edit a map here and everything follows: the scenery,
// the floor plan, collisions, enemy routes, sparks, the camera and the minimap.
//
// cover: [centre x, centre z, width, depth, height] in metres, on a 48 m deck.
//   Taller than 3 m is a building, which blocks sight. Lower pieces can be
//   climbed. Runs start at (0, 12), so keep that spot and the middle open.
// hall and stones: the necropolis is a walled hall instead. hall is half its
//   width, then its near and far ends. A stone is [x, z, yaw].
export const maps = {
  // The research station's own fixtures are fitted to these ten footprints.
  station: { name: 'Station 07', cover: [
    [-16,-3,9,12,5.5], [17,4,8,10,5.5],
    [-7,5,3,3,1.35], [7,-5,3,3,1.35], [-8,-14,4,3,1.35], [7,13,4,3,1.35],
    [-15,13,4,3,2.7], [16,-14,4,3,2.7], [-4,19,3,2,1.35], [4,-18,3,2,1.35]
  ] },
  // A walled bailey: four corner towers, market stalls round an open yard.
  bailey: { name: 'Highkeep', cover: [
    [-16,-15.5,8,8,5.5], [16,-15.5,8,8,5.5], [-16.5,15.5,7,7,5.5], [16.5,15.5,7,7,5.5],
    [-10,-4,3,4,1.35], [-10,4.5,3,3,2.7], [10,-4,3,4,1.35], [10,4.5,3,3,2.7],
    [-17,0,3,4,1.35], [17,0,3,4,1.35], [0,-16,5,4,2.7], [-6,18,3,3,1.35], [6,18,3,3,1.35]
  ] },
  // Two bunkers on a diagonal, with staggered breastworks between them.
  outpost: { name: 'Outpost 44', cover: [
    [-13,-16,10,8,5.5], [15,11,8,10,5.5],
    [5,-11,4,2,1.35], [13,-7,4,2,1.35], [-12,-5,4,2,1.35], [-8,3,4,2,1.35], [-17,5,3,4,2.7],
    [7,6,4,2,1.35], [-8,12,4,3,2.7], [-15,18,4,2,1.35], [5,19,4,2,1.35], [17,-17,4,4,2.7], [3,-19,4,2,1.35]
  ] },
  // A star forge: three great pylons, and shards standing in a broken ring.
  forge: { name: 'Vesper IX', cover: [
    [0,-17,8,7,5.5], [-17,4,7,8,5.5], [17,4,7,8,5.5],
    [-8,-7,3,3,2.7], [8,-7,3,3,2.7], [-8,6,3,3,1.35], [8,6,3,3,1.35],
    [-15,-13,3,3,1.35], [15,-13,3,3,1.35], [-12,17,3,3,2.7], [12,17,3,3,2.7], [0,19,4,2,1.35]
  ] },
  // A ruined minster on one level floor: a cross inside a ring. Four stone
  // blocks part five places, so there is always a way round and never one way
  // out. The plan, the reasons and the clearances are in design/MAP.md, and
  // design/tests/arena.test.js checks every number here.
  //
  // hall holds the middle of a body; the masonry itself stands 1 m further out.
  // stones: tombs, solid discs of 1.1 m. The last one is the altar.
  // walls: [x, z, half width, half depth, yaw], solid boxes that stop bolts.
  // props, gates and zones are run by design/arena.js and the rules.
  necropolis: { name: 'The Necropolis', hall: [15,-27,22], stones: [
    [-10.5,16.5,.1], [-4.5,17,-.15], [4.2,15.5,.2], [10.5,17,-.05],
    [-11.5,-5.8,1.5], [-11.8,.8,1.65], [11.74,1.2,.1],
    [-3.2,-7.8,.3], [3.6,2.6,-.25], [0,-26.6,1.571]
  ], walls: [
    [-9.2,-13,2.2,3,0], [9.4,-13,2.4,2.6,0], [-9.4,8,2.4,3,0], [9.2,8,2.2,2.6,0],
    [-2.95,-13,1,.45,0], [2.95,-13,1,.45,0]
  ], wallNames: ['bellhouse','kiln','ossuary','saint','screenWest','screenEast'],
  places: [
    { id: 'crossing', name: 'The Crossing', x: 0, z: -2.5 }, { id: 'garden', name: 'The Bone Garden', x: -11.4, z: -2.5 },
    { id: 'court', name: 'The Fire Court', x: 11.4, z: -2.5 }, { id: 'yard', name: 'The Gate Yard', x: 0, z: 16 }, { id: 'choir', name: 'The Choir', x: 0, z: -21 }
  ],
  // Seven dead braziers on the stone, lit one by one as stages are won, each by
  // the place just won or on the way to the next, and the
  // sealed door the Prior comes from, in plain sight of the start.
  braziers: [[-7,-10.5],[-7,5.5],[7,10.1],[7,-15.1],[-7,10.5],[7,-10.9],[0,-26.6]], sealed: [0,-28],
  // pillar: a solid disc that drops along fall [dx, dz] and lies length metres
  // past its base. censer: held up at its pin, it swings along path. channel:
  // a fire groove, not solid. stage is when a prop starts to matter.
  props: [
    { id: 'pillarWest', kind: 'pillar', x: -7.05, z: -2.5, fall: [0,1], length: 6.4 },
    { id: 'pillarEast', kind: 'pillar', x: 7.2, z: -2.5, fall: [0,-1], length: 6.8 },
    { id: 'pillarSouth', kind: 'pillar', x: -2.4, z: 8.4, fall: [1,0], length: 5 },
    { id: 'pillarChoirWest', kind: 'pillar', x: -5.4, z: -21, fall: [-1,0], length: 5 },
    { id: 'pillarChoirEast', kind: 'pillar', x: 5.4, z: -21, fall: [1,0], length: 5 },
    { id: 'censerNorth', kind: 'censer', x: -7, z: -11.2, path: [-6,-11.2,3,-11.2] },
    { id: 'censerSouth', kind: 'censer', x: 7, z: 5.7, path: [6,5.6,-2.5,5.6] },
    { id: 'censerWest', kind: 'censer', x: -11.8, z: 8, path: [-13.6,4.5,-13.6,12] },
    { id: 'censerChoir', kind: 'censer', x: 9.4, z: -15.6, path: [6.5,-18,14,-18] },
    { id: 'channelCourt', kind: 'channel', x: 11.4, z: -7, box: [4.4,.6,0], beat: 0, stage: 1 },
    { id: 'channelSaint', kind: 'channel', x: 14.9, z: 8, box: [.6,3.6,0], beat: .5, stage: 4 },
    { id: 'channelDoor', kind: 'channel', x: 0, z: -13, box: [1.9,.6,0], beat: .25, stage: 5 },
    { id: 'bell', kind: 'bell', x: -9.2, z: -10, reach: 11 },
    { id: 'keystone', kind: 'keystone', x: 1.6, z: -5, stage: 5 },
    { id: 'screens', kind: 'screens', x: 0, z: -13, walls: [4,5], stage: 7 }
  ],
  // Where the dead arrive. climb comes up through the floor, break comes
  // through the outer wall. yaw faces into the hall, with +Z at 0. A gate with
  // until is shut for good after that stage.
  gates: [
    { id: 'southDoor', kind: 'break', x: 0, z: 21.4, yaw: 3.142, stage: 1, until: 3 },
    { id: 'yardWest', kind: 'climb', x: -7.6, z: 13.6, yaw: 2.4, stage: 1 }, { id: 'yardEast', kind: 'climb', x: 7.6, z: 13.4, yaw: -2.4, stage: 1 },
    { id: 'gardenPit', kind: 'climb', x: -13.4, z: -2.5, yaw: 1.571, stage: 1 }, { id: 'courtPit', kind: 'climb', x: 10.2, z: -3.8, yaw: -1.571, stage: 1 },
    { id: 'doorGrave', kind: 'climb', x: 0, z: -9.6, yaw: 0, stage: 1 }, { id: 'choirGrave', kind: 'climb', x: 0, z: -23.4, yaw: 0, stage: 1 },
    { id: 'choirWest', kind: 'climb', x: -12.6, z: -19.4, yaw: .9, stage: 1 }, { id: 'choirEast', kind: 'climb', x: 12.6, z: -23, yaw: -.9, stage: 1 },
    { id: 'laneWest', kind: 'climb', x: -13.7, z: -11.5, yaw: 0, stage: 1 }, { id: 'laneEast', kind: 'climb', x: 13.9, z: -12.5, yaw: 0, stage: 1 },
    { id: 'ossuaryLane', kind: 'climb', x: -13.8, z: 6, yaw: 3.142, stage: 1 }, { id: 'saintLane', kind: 'climb', x: 12.9, z: 4.4, yaw: 3.142, stage: 1 },
    { id: 'gardenBreach', kind: 'break', x: -14.5, z: 3.2, yaw: 1.571, stage: 2 }, { id: 'courtBreach', kind: 'break', x: 14.5, z: -4.4, yaw: -1.571, stage: 3 },
    { id: 'yardBreach', kind: 'break', x: 14.5, z: 14, yaw: -1.571, stage: 4 }, { id: 'choirBreach', kind: 'break', x: -14.5, z: -23, yaw: 1.571, stage: 5 },
    { id: 'windowBreach', kind: 'break', x: 7.5, z: -26.4, yaw: 0, stage: 6 }
  ],
  // One entry a stage. Every stage has all three kinds of spot, so the rules
  // may deal any goal. turn lists the gates that open behind the player once,
  // halfway through, always after a sound. back is a line to fall back to.
  // light multiplies the theme's own values.
  zones: [
    { stage: 1, place: 'crossing', suits: 'slay', hold: [0,-1.5,4.5], ringers: [[-13.4,-8.4],[13.2,-1.4],[0,18.6]], boss: [0,-10.8], gates: ['doorGrave','gardenPit','courtPit','southDoor'], turn: ['laneWest'], light: { sun: 1, fog: 1, ember: .7, vein: .8 } },
    { stage: 2, place: 'garden', suits: 'slay', hold: [-11.4,-2.5,4.5], ringers: [[-13.6,-8.2],[-9.4,2.8],[-13.8,13.6]], boss: [-11.4,-2.5], gates: ['gardenPit','gardenBreach','yardWest','choirWest'], turn: ['ossuaryLane','laneWest'], light: { sun: .92, fog: 1.1, ember: .8, vein: 1.2 } },
    { stage: 3, place: 'yard', suits: 'hold', hold: [0,13.4,5], ringers: [[-13.6,19.6],[13.6,19.6],[0,20]], boss: [0,13], gates: ['southDoor','yardWest','yardEast','courtBreach'], back: [0,-1.5,4.5], turn: ['gardenPit','courtPit'], light: { sun: .8, fog: 1.2, ember: 1, vein: 1 } },
    { stage: 4, place: 'choir', suits: 'slay', hold: [0,-20.8,4.8], ringers: [[-13,-25],[13,-25],[0,-13]], boss: [0,-21.6], gates: ['choirGrave','choirWest','choirEast','doorGrave'], turn: ['gardenPit','courtPit'], light: { sun: .7, fog: 1.15, ember: 1.2, vein: 1.1 } },
    { stage: 5, place: 'crossing', suits: 'ringers', hold: [-2.6,-2,4.5], ringers: [[-13,-24],[13.4,-9.4],[7.4,19.6]], boss: [-2.6,-2], gates: ['gardenBreach','courtBreach','yardBreach','choirBreach'], turn: ['yardEast','choirGrave'], light: { sun: .5, fog: 1.3, ember: 1.5, vein: 1.6 } },
    { stage: 6, place: 'court', suits: 'slay', hold: [10.8,-3.4,4.5], ringers: [[13.6,-9.6],[13.6,3.6],[8.6,1.6]], boss: [10.4,-3.6], gates: ['courtPit','courtBreach','yardBreach','doorGrave','windowBreach'], turn: ['choirEast','saintLane'], light: { sun: .4, fog: 1.2, ember: 2, vein: 1.2 } },
    { stage: 7, place: 'choir', suits: 'boss', hold: [0,-20.8,4.8], ringers: [[-13,-25],[13,-25],[0,18.6]], boss: [0,-21.6], gates: ['choirBreach','windowBreach','choirWest','gardenBreach','courtBreach'], turn: ['laneWest','laneEast'], light: { sun: 1.6, fog: .8, ember: 2, vein: 2 } }
  ] }
}
