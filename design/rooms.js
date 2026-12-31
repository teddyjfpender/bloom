// Vaults in the Necropolis share its floor, monuments and destructible props.
// Bounds are the inside faces of the walls, west/east/north/south. Each
// formation opens towards the player, with the nearest fighters listed first.
import { maps } from '../afterglow/maps.js'

const [half, north, south] = maps.necropolis.hall
const west = -half-.85, east = half+.85, top = north-.85, bottom = south+.85

function chamber(id, room) {
  const [l,r,n,s] = room.bounds, x = (l+r)/2, z = (n+s)/2
  const walls = []
  // Only lock the openings between districts. The outer rampart already
  // stops bodies. Overlap the ends so a dash cannot slip through a corner.
  if (l>west) walls.push([l-1,z,1,(s-n)/2+2,0])
  if (r<east) walls.push([r+1,z,1,(s-n)/2+2,0])
  if (n>top) walls.push([x,n-1,(r-l)/2+2,1,0])
  if (s<bottom) walls.push([x,s+1,(r-l)/2+2,1,0])
  const distance = ([x,z]) => Math.hypot(x-room.start[0],z-room.start[1])
  room.spawns.sort((a,b) => distance(a)-distance(b))
  const gates = room.spawns.map(([x,z],i) => ({
    id:id+i, kind:'climb', x,z, yaw:Math.atan2(room.start[0]-x,room.start[1]-z)
  }))
  return { ...room, id, walls, gates }
}

export const rooms = {
  yard: chamber('yard', {
    name:'Gate Yard', bounds:[west,east,5.2,bottom], gate:[1.15,5.2],
    hint:'A dash can drive a fighter into a tomb or another fighter.',
    start:[0,19.7], sites:[[-3.55,11.35],[3.55,11.2]],
    spawns:[[0,14],[-2.3,13],[2.4,12.8],[-5.7,13],[6,12.5],
      [-8.9,13.5],[9.3,13.5],[-5,8.4],[5.1,8.4],[.5,6.6],[-13.4,11.8],[13.7,11.7]],
    light:{ sun:1.03, fog:.9, ember:.82, vein:.75 }
  }),
  garden: chamber('garden', {
    name:'Bone Garden', bounds:[west,.8,-10,5], gate:[-4.2,-10],
    hint:'Kill near the green tomb to repair armour and fill the furnace.',
    landmark:{ kind:'tomb', x:-11.5, z:-5.8, r:4.1 },
    start:[-5.1,3.7], sites:[[-9.45,-6.65],[-2.5,-4.6]],
    spawns:[[-9.5,-2],[-5,-1.1],[-9.1,-4.8],[-4.6,-4.5],[-1.3,-2.2],[-14.3,-2.4],
      [-.85,-8.8],[-6.9,-8.3],[-.5,-6.7],[-13.7,-8.3],[-2.3,-.5],[-12.7,-4.05]],
    light:{ sun:.65, fog:1.21, ember:.66, vein:1.62 }
  }),
  court: chamber('court', {
    name:'Fire Court', bounds:[-.75,east,-10.4,5.4], gate:[4.5,-10.4],
    hint:'The furnace channel burns both sides. Drive enemies into the fire.',
    start:[1.15,3.75], sites:[[2.35,-.35],[9.7,-.35]],
    spawns:[[9.4,-2.45],[5.2,-1.6],[12.7,-2.6],[2.1,-2.5],[4.4,-5.1],[9.55,-4.3],
      [13.1,-5],[3.6,-8.8],[10.8,-8.9],[.8,-7.1],[14.1,-8.7],[1.2,-9.2]],
    light:{ sun:.57, fog:1.05, ember:1.86, vein:.82 }, fire:'channelCourt'
  }),
  choir: chamber('choir', {
    name:'Choir', bounds:[west,east,top,-15.9], gate:[0,top],
    hint:'Strike beneath the bell to stun the guard once.',
    landmark:{ kind:'bell', x:0, z:-26.6, r:3.7 },
    start:[0,-17.6], sites:[[-3.4,-22.4],[3.4,-22.4]],
    spawns:[[-1.5,-22.4],[1.5,-22.4],[-3.4,-24.4],[3.4,-24.4],[0,-24.3],
      [-6.8,-18.6],[6.8,-18.6],[-8.4,-23.4],[8.4,-23.4],[-7.55,-26.55],[12.2,-24.9],[11,-19]],
    light:{ sun:.82, fog:1.08, ember:1.05, vein:1.08 }
  }),
  crossing: chamber('crossing', {
    name:'Crossing', bounds:[-7.05,7.2,-11.3,8.4], gate:[0,-11.3],
    hint:'A keystone falls just after you arrive. Lure enemies under it.',
    start:[0,5.8], sites:[[-3.45,.8],[3.45,.35]],
    spawns:[[-1.3,.3],[1.4,-.2],[-4.5,-.7],[4.3,-1.4],[-2.7,-3.8],[.2,-2.9],
      [-4.9,-5.9],[4.8,-5.7],[-.8,-8.2],[2.3,-9.6],[5.4,-9.7],[-5.6,-9.7]],
    light:{ sun:.8, fog:1.07, ember:1.23, vein:1.45 }
  }),
  altar: chamber('altar', {
    name:'High Altar', bounds:[west,east,top,-8.85], gate:[0,top],
    hint:'When someone calls from below, cross their circle to stun the Prior.',
    start:[0,-10.3], sites:[[-3.5,-19],[3.5,-19]],
    spawns:[[0,-16.5],[-3.1,-16.8],[3.2,-16.9],[-5.5,-18.1],[5.6,-18.2],
      [-8.8,-19.3],[9.3,-18.2],[-2.4,-23.4],[2.4,-23.4],[0,-24.4],[-10.4,-24.2],[10.4,-24.2]],
    light:{ sun:1.48, fog:.73, ember:1.6, vein:1.6 }
  })
}
