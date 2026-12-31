// What each weapon is built from: the forge's pieces, which bone carries each
// (the numbers are in blood/hands/hands.blood) and what it is made of.
import * as T from 'three'
import { kinds as K } from './skin.js'
import { EXTENDED, RAPID, BRAKE, STOCK, RELOAD } from '../data/guns.js'
const layers = ['plate', 'trim', 'under', 'steel', 'bone', 'ember', 'edge', 'glass']
const stuff = (hue, rough, metal, kind) => ({ hue, rough, metal, kind })
const S = {
  parker: stuff([.119, .155, .163], .39, .86, K.steel),
  cherry: stuff([.205, .072, .029], .41, 0, K.wood),
  signal: stuff([.68, .063, .009], .41, .1, K.enamel),
  enamel: stuff([.98, .77, .36], .36, .12, K.enamel),
  blued: stuff([.108, .133, .166], .29, .90, K.steel), grey: stuff([.21, .215, .22], .44, 1, K.steel), bright: stuff([.34, .33, .30], .36, .97, K.bright), brass: stuff([.62, .41, .15], .32, 1, K.brass), copper: stuff([.62, .27, .13], .30, 1, K.copper),
  walnut: stuff([.170, .075, .032], .44, 0, K.wood), ash: stuff([.34, .215, .105], .52, 0, K.wood), beech: stuff([.23, .125, .055], .50, 0, K.wood), leather: stuff([.075, .038, .020], .58, 0, K.leather), cord: stuff([.19, .145, .085], .86, 0, K.cord), rubber: stuff([.028, .028, .030], .62, 0, K.rubber),
  navy: stuff([.030, .055, .070], .46, 0, K.paint), sea: stuff([.055, .110, .100], .46, 0, K.paint), red: stuff([.32, .030, .018], .42, 0, K.paint), cream: stuff([.52, .47, .36], .5, 0, K.paint), olive: stuff([.075, .082, .060], .52, 0, K.paint), duck: stuff([.30, .36, .35], .50, .1, K.paint), shell: stuff([.36, .045, .026], .62, 0, K.paper), lead: stuff([.085, .088, .095], .55, .8, K.steel), ember: stuff([1, .5, .2], .5, 0, K.ember), glass: stuff([.10, .16, .15], .06, 0, K.glass)
}
const usual = { plate: S.navy, trim: S.brass, under: S.leather, steel: S.blued, bone: S.walnut, ember: S.ember, edge: S.bright, glass: S.glass }
// A piece: [form, bone, { at, scale, stretch, turn, only, as: { layer: stuff } }].
const cases = Array.from({ length: 6 }, (_, i) => [347, 60 + i])
const trigger = (y, z) => [304, 68, { at: [0, y, z] }]
const clip = bone => [0, 1, 2, 3, 4].map(i => [348, bone, { at: [(i % 2 - .5) * .001, i * .0125, 0] }])
// A knurled windage wheel on the left, with a recessed centre pin. The
// same small lock ring is used on the revolver latch and sight bridges.
const dial = (bone, x, y, z, radius) => [381, bone, {
  at: [x, y, z], turn: [0, Math.PI / 2, 0], stretch: [radius, radius, .17],
  as: { trim: S.grey, plate: S.bright }
}]
const sights = (y, rear, front, bone = 56, hood = true, peep = false) => [
  [peep ? 317 : 312, bone, { at: [0, y, rear], as: { plate: S.enamel } }],
  [307, bone, { at: [0, y, front], only: hood ? null : ['plate', 'steel'], as: { plate: S.enamel, edge: S.blued } }]
]
export const kits = {
  usual,
  gaff: { tint: { bone: S.ash, under: S.cord, steel: S.grey }, parts: [[344, 76]] },
  1: { more: [[361, 57]], glow: [1, .32, .06], tint: { bone: S.walnut, plate: S.enamel }, parts: [trigger(-.028, -.006), [300, 56, { tag: 12 }], [301, 57, { tag: 12 }], [302, 58, { tag: 12 }], [303, 59, { as: { edge: S.bright } }], dial(57, -.0115, .055, .074, .34), ...cases, [347, 66]] },
  2: { more: [[362, 56]], glow: [.35, .85, 1], tint: { bone: S.walnut, under: S.cord }, parts: [[305, 56], [306, 57, { as: { edge: S.grey } }], ...clip(58), trigger(-.028, .018), ...sights(.053, -.122, -.716)] },
  3: { more: [[363, 56, { as: { steel: S.copper } }]], glow: [.20, .75, .95], tint: { bone: S.beech, under: S.cord, steel: S.grey }, parts: [[310, 56], trigger(-.034, .028), ...sights(.048, .019, -.628, 56, false), [378, 56, { at: [0, .003, .053], scale: .76 }], [311, 57], [349, 58, { as: { under: S.shell } }]] },
  4: { more: [[364, 56]], glow: [1, .62, .18], tint: { plate: S.olive, bone: S.rubber, under: S.cord }, parts: [[314, 56], trigger(-.028, .008), ...sights(.047, .060, -.425, 56, true, true), [378, 56, { at: [0, .0185, .120] }], [315, 57], [316, 58]] },
  5: { more: [[365, 58, { scale: .92 }]], glow: [1, .30, .08], tint: { plate: S.sea, bone: S.beech, steel: S.grey }, parts: [[318, 56], [319, 57], [320, 58, { scale: .92 }], [321, 59]] },
  6: { more: [[366, 56]], glow: [.45, .80, 1], tint: { plate: S.navy, trim: S.copper, bone: S.rubber, under: S.rubber, steel: S.grey }, parts: [[322, 56], [323, 57], [324, 58, { as: { plate: S.cream, trim: S.brass } }], [325, 59]] },
  7: { more: [[367, 56]], glow: [1, .82, .48], tint: { steel: S.grey, bone: S.walnut }, parts: [[326, 56], [328, 57], ...Array.from({ length: 8 }, (_, i) => [327, 58 + i]), [324, 66, { scale: 1.15, as: { plate: S.cream } }], [325, 67, { scale: 1.15 }]] },
  8: { more: [[368, 56, { as: { trim: S.copper } }]], glow: [.50, .75, 1], tint: { bone: S.beech, steel: S.grey, under: S.cord }, parts: [[330, 56], [331, 57, { scale: .74 }], [331, 58, { scale: .6 }]] },
  9: { more: [[369, 56]], glow: [.40, 1, .75], tint: { plate: S.red, bone: S.walnut, under: S.cord, steel: S.grey }, parts: [[334, 56], [335, 57], [324, 58, { scale: .8, as: { plate: S.cream } }], [325, 59, { scale: .8 }]] },
  10: { more: [[370, 57]], glow: [.20, .95, .90], tint: { steel: S.grey, bone: S.walnut }, parts: [[338, 56], [339, 57], [340, 58], [340, 59]] },
  11: { glow: [1, .4, .1], tint: { plate: S.duck, steel: S.grey, bone: S.rubber, under: S.grey }, parts: [[342, 56]] },
  // Every moving part on these kits is assembled in battery. That same rest
  // pose can hang on the armoury board without simulating a pair of hands.
  13: { glow: [1, .5, .11], tint: { steel: S.blued, bone: S.ash }, parts: [
    [371, 56, { tag: 11, as: { bone: S.cherry } }], [372, 57, { tag: 11, as: { steel: S.parker } }],
    [382, 56, { at: [-.014, -.005, .020], scale: .61, as: { steel: S.grey, plate: S.signal } }],
    [303, 59, { at: [0, -.001, .038], turn: [.15, 0, 0], scale: .53, as: { edge: S.grey } }],
    ...sights(.0415, .030, -.139, 57, false),
    [315, 58, { at: [0, -.014, .023], turn: [-.36, 0, Math.PI / 2], scale: .60 }], trigger(-.028, -.006)
  ] },
  14: { glow: [1, .70, .29], tint: { bone: S.beech, under: S.cord, steel: S.grey }, parts: [
    [305, 56], [373, 57, { only: ['trim'] }], [373, 56, { only: ['steel'] }], [306, 58, { at: [0, .0185, .010], stretch: [.34, 1, 1] }],
    ...sights(.053, -.122, -.716, 56, false), trigger(-.028, .018), [347, 66]
  ] },
  15: { glow: [.8, .95, 1], tint: { bone: S.walnut, steel: S.blued, under: S.shell }, parts: [
    [374, 56], trigger(-.034, .028), [312, 56, { at: [0, .047, -.004], as: { plate: S.enamel } }],
    ...[-1, 1].flatMap((s, i) => [
      [375, 57, { at: [s * .015, .018, -.020], stretch: [.88, .88, 1] }],
      [349, 60 + i, { at: [s * .015, .018, -.051], scale: .94 }],
      [349, 66 + i, { at: [s * .015, 0, 0], scale: .94 }]
    ]),
    [307, 57, { at: [0, .047, -.400], only: ['plate', 'steel'], as: { plate: S.enamel } }],
    [311, 57, { at: [0, -.004, -.218], stretch: [1.10, .79, 1], only: ['bone'] }]
  ] },
  16: { glow: [.55, .85, 1], tint: { bone: S.ash, under: S.leather }, parts: [
    [305, 56], [306, 57, { at: [0, .0185, .010], as: { edge: S.grey } }], trigger(-.028, .018),
    // Tag 8 is the optical tube, 9 is the glass and etched reticle.
    [376, 56, { at: [0, .081, .044], tag: 8 }],
    [324, 56, { at: [0, .081, .044], tag: 9, only: ['plate'], as: { plate: S.glass } }], ...clip(66)
  ] },
  17: { glow: [1, .42, .13], tint: { plate: S.navy, steel: S.grey, under: S.cord, bone: S.walnut }, parts: [
    [314, 56], trigger(-.028, .008), [377, 56, { only: ['plate'] }], [377, 57, { only: ['steel', 'trim'] }],
    [316, 58, { at: [.016, .026, -.040] }], [378, 56, { at: [0, .0185, .120] }],
    [315, 59, { at: [-.022, .013, -.147], stretch: [.93, .68, 1.82], only: ['steel'] }],
    ...Array.from({ length: 9 }, (_, i) => [348, 59, { at: [-.04 - .016 * i, .024, -.142], scale: .95 }]),
    ...sights(.053, .054, -.540, 56, true, true)
  ] },
  18: { glow: [1, .34, .10], tint: { steel: S.grey, under: S.shell }, parts: [
    [371, 56], [375, 57, { at: [0, .024, .010], stretch: [1.35, 1.35, .53], as: { steel: S.brass } }],
    [378, 56, { at: [0, .024, .012], scale: 1.23 }], trigger(-.028, -.006),
    [307, 57, { at: [0, .056, -.186], only: ['plate', 'steel'], as: { plate: S.enamel } }],
    [349, 60, { at: [0, .024, -.035], scale: 1.42 }], [349, 66, { scale: 1.42 }]
  ] },
  19: { glow: [.45, 1, .86], tint: { steel: S.grey, bone: S.beech }, parts: [
    [374, 56], trigger(-.034, .028), [312, 56, { at: [0, .052, -.004], as: { plate: S.enamel } }],
    ...[0, 1, 2, 3].flatMap(i => {
      const x = i % 2 ? .012 : -.012, y = i < 2 ? .027 : .003
      return [[375, 57, { at: [x, y, -.02], stretch: [.72, .72, .91] }], [331, 60 + i, { at: [x, y, -.249], turn: [Math.PI / 2, 0, 0], stretch: [.18, .55, .18] }]]
    }),
    [307, 57, { at: [0, .052, -.36], as: { plate: S.enamel } }],
    [311, 57, { at: [0, -.011, -.22], only: ['bone'], as: { bone: S.cord } }],
    [331, 66, { turn: [Math.PI / 2, 0, 0], stretch: [.18, .55, .18] }]
  ] },
  20: { glow: [.55, .82, 1], tint: { plate: S.sea, bone: S.beech, under: S.leather }, parts: [
    [379, 56, { tag: 10 }], trigger(-.028, .008),
    [380, 57, { at: [0, 0, .156], as: { steel: S.blued } }],
    [316, 58, { at: [-.016, .019, -.114], turn: [0, 0, Math.PI], scale: .88 }],
    [348, 58, { at: [.016, .017, .148], scale: .90 }],
    [382, 59, { at: [-.023, .001, .059], only: ['steel'], as: { steel: S.blued } }],
    [382, 59, { at: [-.026, .001, .059], only: ['plate'], as: { plate: S.signal } }],
    dial(56, -.015, .062, .094, .55),
    ...sights(.083, .094, -.303, 56, true, true)
  ] },
  tin: { tint: { plate: S.cream, under: S.red }, parts: [[346, 77]] }, hook: { tint: { edge: S.bright }, parts: [[320, 78, { scale: .42 }]] }
}
// Optional hardware is part of the held mesh. Racks use only stock assemblies.
const collar = (at, scale) => [381, 70, { at, scale, as: { plate: S.red } }]
const box = (at, stretch, turn) => [315, 69, { at, stretch, turn, only: ['steel'], as: { steel: S.parker } }]
const tube = (at, stretch) => [375, 69, { at, stretch }]
for (const [id, parts] of Object.entries({
  1: [collar([0, .0285, -.115], 1)],
  2: [collar([0, .0185, -.666], .88), box([0, -.018, -.048], [.22, 1.30, 1.72], [0, 0, Math.PI / 2])],
  3: [collar([0, .0215, -.586], 1.08), tube([0, -.0085, -.540], [.80, .80, .225])],
  4: [collar([0, .0185, -.399], 1.46), box([-.176, 0, 0], [.43, 1.02, 1.02])],
  13: [collar([0, .022, -.098], 1.22), box([0, -.110, .059], [.235, .62, .64], [-.36, 0, Math.PI / 2])],
  14: [collar([0, .0185, -.674], .92), tube([0, -.006, -.673], [.65, .65, .18])],
  15: [collar([-.015, .018, -.365], 1.05), collar([.015, .018, -.365], 1.05)],
  16: [collar([0, .0185, -.672], .91), box([0, -.018, -.048], [.25, 1.3, 1.74], [0, 0, Math.PI / 2])],
  17: [collar([0, .0185, -.509], 1.82), box([-.153, .014, -.145], [.66, 3.2, 2.09], [0, 0, Math.PI / 2])],
  18: [collar([0, .024, -.154], 1.62)],
  19: [collar([0, .015, -.309], 2.02), tube([0, -.026, -.088], [1.45, .81, .60])],
  20: [collar([0, .0185, -.342], 1.06), [380, 69, { at: [0, -.165, .133], turn: [.215, 0, 0], stretch: [1.02, .425, 1], as: { steel: S.blued } }]]
})) kits[id].hardware = parts

// Socket centres in the coordinates of the carrier in hands.blood. The
// slotted brake ends 18 mm beyond the original crown. The twins and line
// gun have a brake on each bore, so the flash still leaves the right port.
const brake = (y, z, radius, x = 0) => [381, 71, {
  at: [x, y, z], stretch: [radius, radius, 1.34], turn: [0, 0, Math.PI / 12],
  as: { trim: S.grey, plate: S.blued }, tag: 13
}]
// The stock's light alloy ferrule has through slots, also used around
// the lanyard pin on short grips. The quick release moves with the box.
const ferrule = (x, y, z, r) => [381, 72, {
  at: [x, y, z], stretch: [r, r, .23], turn: [0, Math.PI / 2, 0],
  only: ['trim'], as: { trim: S.bright }
}]
const latch = (x, y, z, angle = 0, scale = .82) => [382, 73, {
  at: [x, y, z], turn: [angle, 0, 0], scale, as: { steel: S.bright, plate: S.brass }
}]
const rifle = [brake(.0185, -.750, .95), ferrule(-.024, -.072, .275, 1.12), latch(-.015, .016, -.092)]
const butt = ferrule(-.025, -.072, .284, 1.10), wire = ferrule(-.013, -.013, .297, .74)
const grip = ferrule(-.017, -.085, .051, .47)
for (const [id, parts] of Object.entries({
  1: [brake(.0285, -.149, 1.09), grip, [347, 73, { at: [-.010, .026, .018], turn: [0, -Math.PI / 2, 0], stretch: [.87, .87, .24], only: ['trim'], tag: 13 }]],
  2: rifle,
  3: [brake(.0215, -.645, 1.14), butt, latch(-.018, -.006, -.088)],
  4: [brake(.0185, -.462, .74), wire, latch(-.156, .010, .017, .32)],
  13: [brake(.022, -.155, 1.13), grip, latch(-.008, -.111, .059, -.45, .64)],
  14: rifle,
  15: [brake(.018, -.414, .98, -.015), brake(.018, -.414, .98, .015), butt, latch(-.026, .002, .005, -.48)],
  16: rifle,
  17: [brake(.0185, -.556, 1.27), wire, latch(-.18, .012, -.121, .4)],
  18: [brake(.024, -.199, 1.68), grip, latch(-.013, .001, -.016, -.3)],
  19: [...[-.012, .012].flatMap(x => [.003, .027].map(y => brake(y, -.379, .79, x))), butt, latch(-.023, .012, -.060)],
  20: [brake(.0185, -.391, 1.36), ferrule(-.022, -.010, .220, 1.04), latch(-.014, -.066, .154, -.75)]
})) kits[id].hardware.push(...parts)

// Six late-production arms. Parts use the same baked Blood surfaces and
// seats as the earlier actions. Accessory dimensions below are millimetres,
// measured about the centre of each mounting face (forward is -Z).
const carbon = stuff([.035,.044,.048], .44, .32, K.paint)
const titanium = stuff([.165,.183,.190], .32, .84, K.steel)
const ceramic = stuff([.425,.440,.414], .37, .07, K.paint)
const dune = stuff([.336,.247,.144], .48, .14, K.paint)
const patrol = stuff([.062,.118,.132], .35, .57, K.paint)
const field = stuff([.137,.162,.086], .53, .11, K.paint)
const oxide = stuff([.246,.043,.018], .39, .30, K.paint)
const mm = (...p) => p.map(t => t / 1000)
const marked = (material, id, y, z, span) => ({ ...material, stamp:[id-21,...mm(y,z,span)] })
function fixture(form, layer, bone, finish, x, y, z, stretch, turn, origin) {
  const p = new T.Vector3(x, y, z)
  if (origin) {
    const anchor = new T.Vector3(...origin).multiply(new T.Vector3(...stretch))
    if (turn) anchor.applyEuler(new T.Euler(...turn))
    p.sub(anchor)
  }
  const small = form === 377 && (stretch[2] < .38 || stretch[1] < .62) && !finish.controls && !finish.stamp
  return [form, bone, { at: p.multiplyScalar(.001).toArray(), stretch, turn, small, only: [layer], as: { [layer]: finish } }]
}
// The cover has a radiused leading edge, a hinge across its nose and a
// small fillet on the back. Stack two shoulder to shoulder for a dovetail.
const panel = (bone, finish, x,y,z, width,height,length, pitch = 0, roll = 0) =>
  fixture(377,'steel',bone,finish,x,y,z,[width/58,height/24,length/212], [pitch,0,roll], [0,36,-100])
const pin = (bone, finish, x,y,z, radius, half = 1.5, turn) =>
  fixture(382,'plate',bone,finish,x,y,z,[half/3.2,radius/2.6,radius/2.6],turn)
const ring = (bone, finish, x,y,z, rx,ry,depth, squared = false) => {
  const part = fixture(307,'edge',bone,finish,x,y,z,[rx/11,ry/11,depth/9])
  part[2].squared = squared
  return part
}
const rail = (bone, y,z,n, pitch = 12, width = 24) => [
  panel(bone,carbon,0,y,z,width-5,7,n*pitch+2),
  ...Array.from({ length: n }, (_, i) =>
    panel(bone,titanium,0,y+4,z + (i-(n-1)*.5)*pitch,width,4,pitch*.61))
]
const hub = (bone, x,y,z, r, side = false) => fixture(378,'steel',bone,titanium,x,y,z,
  [r/18,r/18,r/14],side ? [0,-Math.PI/2,0] : null)
const lever = (bone, x,y,z, angle) => [382, bone, {
  at:mm(x,y,z), turn:[angle,0,0], as:{ steel:titanium, plate:S.signal }
}]
const rib = (finish, y,z,r,depth, bone = 56) =>
  fixture(381,'trim',bone,finish,0,y,z,[r/15,r/15,depth/22])
const cone = (finish, y, start,end, r) =>
  fixture(375,'steel',56,finish,0,y,start,[r/18,r/18,(start-end)/394])
// A reflex window, locking foot, light sensor and windage dial. The
// lens stays on the same bone as its hood, even on the pistol slide.
function reflex(bone, y,z, rx,ry, depth, floor, tint, style, squared = true) {
  const lens = fixture(324,'plate',bone,{ ...S.glass, reticle: style },0,y,z,[rx/21.6,ry/21.6,.51])
  Object.assign(lens[2], { squared, tag: 15 })
  const base = y - ry, span = rx * 2, deck = Math.max(depth+8,span*1.28)
  const centre = (base+floor)*.5
  const housing = { ...carbon, controls: mm(span*.83,-centre) }
  return [
    panel(bone,housing,0,centre,z,span*.92,base-floor+5,deck+6),
    panel(bone,tint,0,base,z,span+3,8,deck),
    ring(bone,carbon,0,y,z,rx,ry,depth+2,squared),
    ring(bone,tint,0,y,z-1,rx+1.6,ry+1.5,depth-2,squared),
    ...[-1,1].flatMap(s => [
      panel(bone,tint,s*(rx-1),y-ry*.58,z,6,ry*.99,deck*.84,0,s*.12),
      pin(bone,carbon,s*(rx+1),base,z+deck*.24,2.5)
    ]),
    hub(bone,-rx-2,base+3,z-2,Math.min(7,rx*.35),true),
    pin(bone,S.ember,0,centre,z+deck/2+3,1.18,1.4,[0,Math.PI/2,0]),
    lens
  ]
}
// Telescoping rails and a padded shoe clamped around the wire stock.
// Keep the butt surface at the original shoulder contact point.
const stock = (finish, lean) => [
  panel(56,finish,0,-1,210,34,24,209,.095),
  panel(56,carbon,0,9,228,38,11,122,.095),
  panel(56,finish,0,-46,295,31,95,24,-.145),
  panel(56,S.rubber,0,-52,308,35,98,9,-.145),
  panel(56,lean ? titanium : finish,0,-46,245,lean ? 13 : 26,lean ? 13 : 26,145,.60),
  hub(56,-16,-14,290,9,true),
  ...[-1,1].map(s => pin(56,carbon,s*17,-3,202,4))
]
// A receiver spine leaves the ejection port and knob slot exposed on
// the right and the box well free on the left.
const spine = (id, finish, front, back, top, bone = 56) => [
  panel(bone,finish,0,(top+29)/2,(front+back)/2,40,top-29,back-front),
  panel(bone,finish,-17,18,12,9,34,171),
  panel(bone,marked(carbon,id,17,4,33),-21,17,21,3,19,92),
  lever(bone,-22,8,60,.05),
  ...[-50,83].map(z => pin(bone,titanium,-21,20,z,4))
]
const finishKit = (plate, steel = titanium) =>
  ({ plate, steel, bone:S.rubber, under:carbon, edge:titanium, trim:S.brass })
// The grip's checkered face continues into a flared rubber heel. The
// bevel stays below the little finger in both fire and inspect poses.
const heel = finish => [
  panel(56,carbon,0,-111,60,31,16,34,-.22),
  panel(56,finish,0,-120,63,33,9,35,-.22),
  panel(56,S.rubber,0,-125,64,34,5,37,-.22)
]
// The lateral box remains the detachable feed. Its inboard receiver carries
// a vertical reserve against the fixed well, clear of the exchange hand.
function reserve(finish, length, depth) {
  const z = -96
  return [
    fixture(315,'steel',56,carbon,0,-10,z,[length/180,1.18,depth/36],[0,0,Math.PI/2]),
    panel(56,finish,0,-10,z,31,28,depth+3),
    panel(56,finish,0,-length-9,z,31,13,depth+4),
    ...[-1,1].map(s => panel(56,titanium,s*13,-length*.51-10,z,3,length*.57,depth*.24))
  ]
}
const feed = [[314,56], trigger(-.028,.008), [315,57], [316,58]]

kits[21] = { glow:[1,.14,.035], tint:finishKit(carbon), parts: [
  // Kestrel. A low sight moves with the slide. The barrel extension,
  // short accessory rail and recessed lamp stay on the frame.
  [371,56,{as:{steel:carbon, trim:titanium}}],
  [372,57,{as:{steel:marked(dune,21,16,-46,33), edge:titanium, trim:S.signal}}],
  ...kits[13].parts.filter(([form]) => [382,303,315,304].includes(form)),
  ...reflex(57,55,20,16,12.5,12,32,carbon,1),
  cone(titanium,22,-116,-171,8), rib(carbon,22,-163,10,15),
  panel(56,carbon,0,-8,-100,26,15,105),
  panel(56,dune,0,-21,-102,25,16,68),
  hub(56,0,-20,-68,11),
  ring(56,titanium,0,-20,-135,12,12,12),
  pin(56,ceramic,0,-20,-137,8,2,[0,Math.PI/2,0]),
  pin(56,S.signal,-12,-20,-117,2),
  ...[-1,1].flatMap(s => [
    panel(57,dune,s*8,26,-111,9,9,66,0,-s*.45),
    panel(56,titanium,s*11,-12,-99,5,4,62)
  ]),
  panel(58,carbon,0,-105,57,28,14,37,-.36),
  panel(58,dune,0,-113,60,29,5,38,-.36)
] }
kits[22] = { glow:[.10,1,.64], tint:finishKit(patrol,carbon), parts: [
  // Vectorline. Full-length integral can with thermal wrap, low-profile
  // open window, telescoping triangle and an accessible magazine latch.
  ...feed, ...heel(patrol), ...reserve(patrol,101,32),
  ...stock(patrol,true), ...spine(22,patrol,-198,114,41),
  ...rail(56,43,-52,18,12,26),
  ...reflex(56,72,43,22,16,17,48,patrol,2),
  cone(carbon,18.5,-273,-462,27),
  ring(56,titanium,0,18.5,-454,21,21,16),
  fixture(311,'bone',56,S.rubber,0,18.5,-353,[1.08,1.08,.83],null,[0,-8.5,0]),
  ...[-283,-424].map(z => ring(56,patrol,0,18.5,z,27,27,13)),
  panel(56,patrol,0,2,-111,35,19,111),
  panel(56,carbon,0,-9,-90,34,16,75,-.18),
  ...[-1,1].map(s=>panel(56,carbon,s*16,-2,160,5,16,75,.095)),
  panel(57,patrol,-176,0,0,19,24,38),
  hub(56,0,19,118,18)
] }
kits[23] = { glow:[1,.20,.045], tint:finishKit(dune,carbon), parts: [
  // Meridian. Keep the raised bridge over the charging channel and
  // carry the sight on a clamped rail above the open breech.
  [379,56,{as:{plate:marked(dune,23,2,0,39), trim:titanium}}], ...heel(dune),
  ...kits[20].parts.filter(([form]) => form !== 379 && form !== 381 && form !== 317 && form !== 307),
  ...rail(56,71,-54,16,13,26),
  ...reflex(56,96,32,20,18,54,75,carbon,3,false),
  ring(56,titanium,0,96,59,21,19,8),
  ...[-1,1].map(s => pin(56,titanium,s*14,62,94,5)),
  panel(56,dune,0,45,-41,27,21,210),
  panel(56,carbon,-14,50,-54,4,12,153),
  ...Array.from({length:5},(_,i) => panel(56,dune,-16,50,-109+i*23,4,15,10,.38)),
  cone(titanium,18.5,-315,-453,13),
  ring(56,carbon,0,18.5,-427,18,18,49),
  rib(titanium,18.5,-444,19,16),
  panel(56,carbon,0,38,-344,23,12,83),
  panel(56,dune,0,20,-331,40,31,40),
  ...rail(56,44,-344,5,13),
  panel(56,carbon,0,41,183,45,12,110),
  panel(57,dune,0,-157,137,30,20,56,.20)
] }
kits[24] = { glow:[.44,.86,1], tint:finishKit(carbon), parts: [
  // Osprey. A light composite chassis, adjustable comb, side focus,
  // range drum, extended sun shade and a folded support below the fore-end.
  [305,56,{only:['steel','bone','trim','edge'],as:{bone:marked(ceramic,24,-11,-134,43),trim:carbon}}],
  ...kits[16].parts.slice(1),
  panel(56,carbon,0,-18,236,44,32,167,.064),
  panel(56,S.rubber,0,-4,243,47,12,139,.064),
  ...[198,261].map(z => pin(56,titanium,-21,-20,z,5)),
  panel(56,carbon,0,-80,330,37,109,13),
  // The box is fixed and topped up through the open action.
  panel(56,carbon,0,-42,-62,34,37,75),
  fixture(315,'steel',56,titanium,0,-47,-62,[.46,1.34,1.84],[0,0,Math.PI/2]),
  panel(56,carbon,0,-125,-62,34,13,73),
  ...[-1,1].flatMap(s => [-80,-56].map(z => panel(56,carbon,s*14,-91,z,4,47,7))),
  // A swept pistol grip and a brace under the adjustable comb.
  fixture(314,'bone',56,S.rubber,0,-63,136,[.93,.93,.88],[-.087,0,0],[0,-28,36]),
  panel(56,carbon,0,-141,161,33,16,45,-.30),
  panel(56,ceramic,0,-150,164,34,8,46,-.30),
  panel(56,carbon,0,23,-497,38,23,149),
  ...rail(56,37,-503,10),
  ...[-1,1].map(s => panel(56,titanium,s*18,-24,-478,10,14,175,.066)),
  panel(56,carbon,0,-26,-551,48,23,40),
  ...[-1,1].map(s => pin(56,titanium,s*25,-26,-551,7)),
  cone(carbon,18.5,-575,-750,15),
  rib(titanium,18.5,-733,16,23),
  ...[12,-108].flatMap(z => [
    panel(56,carbon,0,37,z,29,16,35),
    pin(56,titanium,-14,37,z,5)
  ]),
  pin(56,carbon,-28,81,-48,14,7),
  hub(56,-35,81,-48,13,true),
  pin(56,carbon,0,111,-48,14,8,[0,0,Math.PI/2]),
  pin(56,titanium,0,119,-48,11,1,[0,0,Math.PI/2]),
  ...[ring(56,carbon,0,81,-190,30,30,73),
    ring(56,titanium,0,81,-218,31,31,7)].map(([f,b,o]) => [f,b,{...o,tag:8}])
] }
kits[25] = { glow:[1,.45,.03], tint:finishKit(field,carbon), parts: [
  // Bastion. The feed lid and its accessory strip lift clear of the
  // belt. The protected sight is behind the hinge arc on a fixed saddle.
  ...kits[17].parts.filter(([form]) => form !== 317 && form !== 307)
    .map(([f,b,o]) => [f,b,{...o, small:f===348}]),
  ...stock(field,false), ...heel(field),
  panel(56,marked(field,25,23,50,48),0,23,61,50,44,108),
  panel(56,field,0,3,-66,43,34,67),
  panel(56,carbon,0,-4,-90,42,38,54,.23),
  panel(56,field,0,-23,-95,41,11,48,.23),
  lever(56,-22,3,-46,-.35),
  panel(56,carbon,0,42,61,44,10,99),
  ...rail(56,48,43,6),
  ...reflex(56,82,50,24,20,53,52,field,4,false),
  ring(56,carbon,0,82,77,25,21,9),
  pin(56,carbon,0,104,49,10,5,[0,0,Math.PI/2]),
  ...rail(57,49,-101,12),
  ...[-1,1].map(s => panel(57,field,s*27,38,-97,8,17,153)),
  ...[-1,1].map(s => pin(56,titanium,s*25,24,95,6)),
  panel(56,field,0,42,-375,36,14,195),
  ...rail(56,49,-397,8),
  ...[-1,1].map(s => panel(56,field,s*23,8,-400,8,28,159)),
  panel(56,carbon,0,-6,-399,43,15,171),
  ...[-1,1].map(s => panel(56,titanium,s*15,-15,-399,10,12,173)),
  rib(titanium,18.5,-545,26,21),
  // Soft box hangs from the receiver, clear of the moving belt.
  panel(59,field,-164,14,-144,34,20,55),
  panel(56,carbon,8,-22,-88,47,14,40),
  panel(56,field,20,-77,-88,69,102,38),
  panel(56,carbon,20,-127,-88,71,15,40),
  ...[-98,-78].map(z=>panel(56,carbon,20,-73,z,71,91,6)),
  panel(56,titanium,-14,-71,-88,3,17,14)
] }
kits[26] = { glow:[1,.13,.03], tint:finishKit(oxide,carbon), parts: [
  // Barrage. A short armoured receiver and a separate lower return
  // tube form the stepped profile of the automatic shotgun.
  ...feed, ...heel(oxide), ...reserve(oxide,119,37),
  ...stock(carbon,false), ...spine(26,carbon,-182,110,43),
  ...rail(56,45,-29,12),
  ...reflex(56,73,37,24,18,22,49,oxide,5),
  panel(56,carbon,0,6,-104,32,26,99),
  panel(56,carbon,0,-23,241,34,54,105,.20),
  panel(56,oxide,0,-6,223,38,16,135,.095),
  ...[-1,1].map(s=>pin(56,titanium,s*17,-24,265,5)),
  panel(56,oxide,0,21,-357,50,46,167),
  panel(56,carbon,0,40,-349,45,14,198),
  ...rail(56,47,-363,10,13),
  cone(titanium,18.5,-255,-515,18),
  cone(carbon,-9,-267,-467,14),
  pin(56,titanium,0,-9,-465,11,3,[0,Math.PI/2,0]),
  ...[-1,1].flatMap(s => [
    panel(56,carbon,s*24,18,-363,7,21,111),
    ...Array.from({length:5},(_,i) => panel(56,oxide,s*26,18,-407+i*22,6,26,11,.35))
  ]),
  hub(56,0,19,118,18),
  ring(56,carbon,0,18.5,-472,20,20,70),
  rib(titanium,18.5,-504,22,20),
  panel(57,oxide,-175,0,0,23,24,38)
] }

// Keep the magazine release on its original moving bone and sleeve the
// new barrel lengths. The accessory index tail stays in the same draw.
for (const [id,platform,z,r,lock,diameter] of [
  [21,13,-171,.88,-163,.80], [22,4,-462,1.49,-454,1.66],
  [23,20,-453,1.35,-416,1.46], [24,16,-750,1.05,-677,1.10],
  [25,17,-556,1.69,-509,1.82], [26,4,-515,1.46,-448,1.54]
]) {
  const y = id === 21 ? .022 : .0185
  const hardware = kits[platform].hardware.filter(([,b]) => b !== 70 && b !== 71)
  kits[id].hardware = [...hardware, collar([0,y,lock/1000],diameter), brake(y,z/1000,r)]
}

// The Lookout extension would be hidden inside the Osprey's deeper
// housing. Seat it through the lower plate of the fixed box.
kits[24].hardware = kits[24].hardware.map(part => part[1] === 69
  ? box([0, -.125, -.062], [.25, 1.3, 1.74], [0, 0, Math.PI / 2]) : part)

// One draw in every configuration. Keep the common index prefix immutable
// and copy just the fitted pieces into its tail when the loadout changes.
const mount = [EXTENDED, RAPID, BRAKE, STOCK, RELOAD]
export function fittings(g, solid, prefix) {
  const spans = []
  let offset = 0, full = g.index.count, available = 0
  for (const { mesh, bone } of solid) {
    const bit = mount[bone - 69], end = offset + mesh.index.length
    if (bit) {
      available |= bit
      full = Math.min(full, offset)
      spans.push({ bit, indices: g.index.array.slice(offset, end) })
    }
    offset = end
  }
  // In a shared kit the refit sits between the stock prefix and the
  // fittings. With no fittings it never moves, only the draw count changes.
  const base = prefix ?? full
  const extra = spans.length && base < full ? g.index.array.slice(base, full) : null
  let last, upgraded, covered = false
  return (mods, refit = false) => {
    mods &= available
    refit = base < full && refit
    if (last === mods && upgraded === refit) return
    last = mods
    upgraded = refit
    let n = refit ? full : base
    // Stock hardware can overwrite the following refit indices.
    const restore = refit && covered
    if (restore) g.index.array.set(extra, base)
    for (const { bit, indices } of spans) if (mods & bit) {
      g.index.array.set(indices, n)
      n += indices.length
    }
    if (mods || restore) {
      covered = !refit && !!extra
      // Include any restoration pending across skipped presentations.
      const from = !refit || restore || g.index.updateRanges.length ? base : full
      g.index.clearUpdateRanges()
      g.index.addUpdateRange(from, n - from)
      g.index.needsUpdate = true
    }
    g.setDrawRange(0, n)
  }
}
const skin = stuff([.305, .182, .141], .60, 0, K.skin), nail = stuff([.361, .193, .169], .48, 0, K.nail), wool = stuff([.050, .066, .085], .92, 0, K.wool), oil = stuff([.225, .150, .028], .50, 0, K.oilskin), trouser = stuff([.060, .066, .070], .90, 0, K.cord), boot = stuff([.022, .022, .022], .40, 0, K.rubber)
// ---- putting them together ----
const v = new T.Vector3(), e = new T.Euler()
// Press the circular glass and its bezel into a rounded rectangular
// profile together. Transform the normals by the inverse transpose of
// the radial change. The shared round casting and its bake stay intact.
const windows = new WeakMap()
function squaredWindow(mesh) {
  if (windows.has(mesh)) return windows.get(mesh)
  const position = mesh.position.slice(), normal = mesh.normal.slice()
  for (let i = 0, n = 0; i < position.length; i += 3, n += 4) {
    const x = position[i], y = position[i + 1], r = x*x + y*y
    if (r < 1e-12) continue
    const fourth = x**4 + y**4, scale = (r*r/fourth)**.25
    const radial = x*normal[n] + y*normal[n + 1]
    position[i] *= scale
    position[i + 1] *= scale
    v.set(normal[n] - radial*(x/r - x**3/fourth),
      normal[n + 1] - radial*(y/r - y**3/fourth), normal[n + 2]*scale)
    v.setLength(127).toArray(normal,n)
  }
  const result = { ...mesh, position, normal }
  windows.set(mesh, result)
  return result
}
// The rig and the static rack must agree on the shape of the sight.
export const partGeometry = o => o.squared ? squaredWindow(o.mesh) : o.mesh
// list: { mesh, bone | rig(x, y, z) -> [a, b, weight], tag, at, scale, turn, mirror, stuff }
export function build(list) {
  let n = 0, m = 0; for (const o of list) { n += o.mesh.position.length / 3; m += o.mesh.index.length }
  const pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), wear = new Uint8Array(n * 3), rig = new Uint8Array(n * 4), index = n > 65535 ? new Uint32Array(m) : new Uint16Array(m); let p = 0, q = 0
  for (const o of list) {
    const { position: P, normal: N, wear: W, index: I } = partGeometry(o), k = o.scale ?? 1, f = o.mirror ? -1 : 1, [sx, sy, sz] = o.stretch ?? [1, 1, 1], count = P.length / 3; e.set(...o.turn ?? [0, 0, 0])
    for (let i = 0; i < count; i++) {
      const j = p + i; v.set(P[i * 3] * f * sx, P[i * 3 + 1] * sy, P[i * 3 + 2] * sz).multiplyScalar(k); if (o.turn) v.applyEuler(e); if (o.at) v.add({ x: o.at[0], y: o.at[1], z: o.at[2] }); pos[j * 3] = v.x; pos[j * 3 + 1] = v.y; pos[j * 3 + 2] = v.z
      v.set(N[i * 4] * f / sx, N[i * 4 + 1] / sy, N[i * 4 + 2] / sz); if (o.stretch) v.setLength(127); if (o.turn) v.applyEuler(e); nor[j * 4] = v.x; nor[j * 4 + 1] = v.y; nor[j * 4 + 2] = v.z
      // The two wear bytes hold visibility and signed curvature. Optical
      // transmission is carried in the fourth normal byte of skin castings.
      wear[j * 3] = W[i * 2]; wear[j * 3 + 1] = W[i * 2 + 1]; wear[j * 3 + 2] = Math.max(0, N[i * 4 + 3]) * 2
      const [a, b, w] = o.rig ? o.rig(pos[j * 3], pos[j * 3 + 1], pos[j * 3 + 2]) : [o.bone, o.bone, 0]; rig[j * 4] = a; rig[j * 4 + 1] = b; rig[j * 4 + 2] = Math.round(Math.min(1, Math.max(0, w)) * 255); rig[j * 4 + 3] = o.stuff + 16 * (o.tag ?? 0)
    }
    for (let i = 0; i < I.length; i += 3) { index[q + i] = I[i] + p; index[q + i + 1] = I[i + (o.mirror ? 2 : 1)] + p; index[q + i + 2] = I[i + (o.mirror ? 1 : 2)] + p }
    p += count; q += I.length
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 4, true)); g.setAttribute('wear', new T.BufferAttribute(wear, 3, true)); g.setAttribute('rig', new T.BufferAttribute(rig, 4)); g.setIndex(new T.BufferAttribute(index, 1)); return g
}
// Belt cartridges and small rail teeth occupy a fraction of a full
// casting. Weld them once in local space, keeping the original finish.
// The three axes have independent tolerances for long, narrow pieces.
const smallParts = new WeakMap()
function compact(mesh, step) {
  if (smallParts.has(mesh)) return smallParts.get(mesh)
  const { position:p, normal, wear, index } = mesh
  const cells = new Map(), remap = new Uint16Array(p.length / 3)
  const pos = [], nor = [], bake = [], tris = []
  const scale = 1000 / step
  for (let j = 0; j < remap.length; j++) {
    const i = 3*j
    const key = Math.round(p[i]*scale) + 256*Math.round(p[i+1]*scale) + 65536*Math.round(p[i+2]*scale*.45)
    if (!cells.has(key)) {
      cells.set(key, cells.size)
      pos.push(p[i],p[i+1],p[i+2])
      nor.push(...normal.subarray(4*j,4*j+4))
      bake.push(wear[2*j],wear[2*j+1])
    }
    remap[j] = cells.get(key)
  }
  for (let i = 0; i < index.length; i += 3) {
    const a = remap[index[i]], b = remap[index[i+1]], c = remap[index[i+2]]
    if (a !== b && a !== c && b !== c) tris.push(a,b,c)
  }
  const result = { source:mesh, position:Float32Array.from(pos), normal:Int8Array.from(nor),
    wear:Uint8Array.from(bake), index:Uint16Array.from(tris) }
  smallParts.set(mesh,result)
  return result
}
// A weapon's pieces as a list for build(), its glass apart, and the table of its stuffs.
export function assemble(kit, get, refit, held = false) {
  const table = [], solid = [], glass = [], slot = s => { let i = table.indexOf(s); if (i < 0) i = table.push(s) - 1; return i }
  for (const [form, bone, o = {}] of [...kit.parts, ...refit && kit.more || [], ...held && kit.hardware || []]) layers.forEach((name, l) => { if (o.only && !o.only.includes(name)) return; const cast = get(form, l); if (!cast) return; const mesh = o.small ? compact(cast, form === 348 ? 1.50 : 7) : cast; const s = o.as?.[name] ?? kit.tint?.[name] ?? usual[name]; (s.kind === K.glass ? glass : solid).push({ mesh, bone, tag: o.tag ?? (form >= 347 && form <= 349 ? 14 : 0), at: o.at, scale: o.scale, stretch: o.stretch, turn: o.turn, squared: o.squared, stuff: slot(s) }) })
  return { table, solid, glass }
}
// Static displays share the same castings and finish as the live rig.
// Seat the cylinder, side magazine and charging handle in battery and
// leave the spare shells and clips in the keeper's hands.
export function staticKit(id, get, refit = false) {
  const { table, solid, glass } = assemble(kits[id], get, refit)
  const sideFeed = id === 4 || id === 22 || id === 26
  const rest = part => {
    const b = part.bone
    if (id === 24 && b === 57) part.turn = [0,0,.56]
    if (b === 66 || b === 67 || b === 58 && (id === 2 || id === 3)) return false
    let offset
    if (id === 1) {
      if (b === 57) offset = [0, -.010, -.054]
      if (b === 58) offset = [0, .0053, -.0175]
      if (b === 59) offset = [0, .008, .030]
      if (b >= 60 && b < 66) {
        const t = (b - 60) * Math.PI / 3
        offset = [.0132 * Math.sin(t), .0053 + .0132 * Math.cos(t), -.0095]
      }
    }
    if (id === 2 && b === 57) offset = [0, .0185, .010]
    if (id === 3 && b === 57) offset = [0, 0, -.300]
    if (sideFeed && b === 57) offset = [-.022, .0185, -.150]
    if (sideFeed && b === 58) offset = [.016, .026, -.040]
    if (offset) part.at = offset.map((n, i) => n + (part.at?.[i] ?? 0))
    return true
  }
  return { table, solid: solid.filter(rest), glass: glass.filter(rest) }
}
// ---- the keeper ----
const fingers = [[[-.0285, -.0925], .0450, .0265, -.05], [[-.0065, -.0960], .0500, .0300, -.01], [[.0150, -.0910], .0465, .0285, .035], [[.0335, -.0810], .0365, .0215, .085]]
// Bind-space palm, curled fingers, thumb, grip and receiver. These follow
// the very same bones that drive the mesh. No readback from the renderer.
const contacts = []
for (const b of [0, 18]) {
  const side = b ? -1 : 1
  contacts.push([b + 2, -.014 * side, -.003, -.046, .024], [b + 2, .016 * side, -.002, -.066, .021])
  fingers.forEach(([[x, z], a, h, angle], i) => {
    const d = a + h * .65
    contacts.push([b + 4 + 3 * i, side * (x + Math.sin(angle) * d), 0, z - Math.cos(angle) * d, .0105])
  })
  contacts.push([b + 17, -.065 * side, -.011, -.088, .013])
}
contacts.push([56, 0, -.056, .037, .017], [56, 0, .004, -.010, .021])
export function handContacts(bones, out) {
  for (let i = 0; i < contacts.length; i++) {
    const [bone, x, y, z, radius] = contacts[i]
    let n = bone * 12
    for (let j = 0; j < 3; j++, n += 4) out[i * 4 + j] = bones[n] * x + bones[n + 1] * y + bones[n + 2] * z + bones[n + 3]
    out[i * 4 + 3] = radius
  }
}
const step = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }, thumb = [[-.0200, -.0080, -.0180], [-.0450, -.0125, -.0480], [-.0610, -.0120, -.0760], [-.0690, -.0110, -.1000]]
function handRig(base, left) {
  return (x0, y, z) => {
    const x = left ? -x0 : x0; let best = null, near = 1e9
    fingers.forEach(([[kx, kz], a, b, out], i) => { const c = Math.cos(out), s = Math.sin(out), dx = x - kx, dz = z - kz, along = -dz * c + dx * s, across = Math.abs(dx * c + dz * s); if (along > -.014 && across < near && across < .0135) { near = across; best = [i, along, a, b] } })
    // How far down the thumb, if it is the thumb at all.
    let t = null, far = .045; for (let i = 0; i < 3; i++) { const [a, b] = [thumb[i], thumb[i + 1]], d = b.map((q, j) => q - a[j]), l = Math.hypot(...d), s = Math.min(l, Math.max(0, ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / l)), r = Math.hypot(x - a[0] - d[0] * s / l, y - a[1] - d[1] * s / l, z - a[2] - d[2] * s / l); if (r < far) { far = r; t = [i, s, l] } }
    // Blend the whole thumb saddle into the thenar pad. Picking a nearest
    // bone here stretched 2 mm triangles across the width of the palm.
    const distal = Math.min(.06, Math.max(0, -z - .047))
    // Bring the web in around the outer thumb knuckle. A trace of palm
    // weight there would take one of the two slots needed for the bend.
    const pad = .005 * step(Math.abs(z - thumb[2][2]), .012, 0)
    const web = step(-x, .014 + .75 * distal, .046 + .30 * distal - pad) * step(-z, .011, .044)
    if (t && web > 0 && !best) {
      const [i, s, l] = t, b = base + 15 + i
      if (web < .97) {
        // Ease thumb pull over the back of the hand as it crosses the
        // palm. Keep the first 3% of skin movement and the full grip pad.
        const back = step(y, 0, .005) * step(far, .012, .036)
        return [base + 2, b, web - back * Math.max(0, web - .03)]
      }
      if (i && s < .008) return [b - 1, b, .5 + .5 * step(s, 0, .008)]
      if (i < 2 && s > l - .008) return [b, b + 1, .5 * step(s, l - .008, l)]
      return [b, b, 0]
    }
    // Both castings use the same weights across their overlapping wrist.
    // Otherwise a hard lip opens where the forearm meets a bent palm.
    if (!best) return [base + 2, base + 1, step(z, -.015, .024)]
    const [i, s, a, b] = best, f = base + 3 + i * 3; if (s < .022) {
      // Ease the webbing between the knuckles before a finger can curl.
      const pad = step(near, .005, .011) * (1 - step(s, .006, .022))
      return [base + 2, f, step(s, -.014, .012) * (1 - pad * .55)]
    }
    const soft = .0065
    if (s < a - soft) return [f, f, 0]; if (s < a + soft) return [f, f + 1, step(s, a - soft, a + soft)]; if (s < a + b - soft) return [f + 1, f + 1, 0]; if (s < a + b + soft) return [f + 1, f + 2, step(s, a + b - soft, a + b + soft)]; return [f + 2, f + 2, 0]
  }
}
const legs = (x, y) => { const b = x > 0 ? 41 : 44; return y > .82 ? [36, b, step(y, .98, .82)] : y > .60 ? [b, b, 0] : y > .44 ? [b, b + 1, step(y, .60, .44)] : [b + 1, b + 1, 0] }
const trunk = (x, y, z) => y > 1.50 ? [39, 39, 0] : y > 1.40 ? [38, 39, step(y, 1.44, 1.52)] : y > 1.10 ? [37, 38, step(y, 1.12, 1.30)] : y > .985 ? [36, 37, step(y, .99, 1.10)] : [36, (x > 0 ? 47 : 49) + (z > 0 ? 1 : 0), step(y, 1.0, .90)]
// A snug strap compresses the two raised wrist tendons. Fit the skin
// under its rigid band in bind space, releasing pressure behind the lip.
// The shared casting is untouched, and both hands reuse the fitted mesh.
const wrists = new WeakMap()
function strapped(mesh) {
  if (wrists.has(mesh)) return wrists.get(mesh)
  const position = mesh.position.slice(), normal = mesh.normal.slice(), wear = mesh.wear.slice()
  for (let i = 0, n = 0; i < position.length; i += 3, n += 4) {
    const x = position[i], y = position[i + 1], z = position[i + 2]
    if (z <= .005 || z >= .062) continue
    const t = Math.min(1, (z - .005) / .015, (.062 - z) / .019)
    const c = .78 * t*t*(3 - 2*t), slope = .78 * 6*t*(1-t) / (z < .03 ? .015 : -.019)
    // Same ellipse as ar_strap. Leave a little relief under the leather.
    const k = 1.18, r = Math.hypot(x/k, y), pull = .023/r - 1, s = 1 + c*pull
    position[i] *= s
    position[i + 1] *= s
    // Inverse transpose of the radial squeeze, including its axial taper.
    const h = (x*normal[n] + y*normal[n + 1]) / (1 - c)
    const a = h*c*.023/(r*r*r)
    v.set((normal[n] + x*a/(k*k))/s, (normal[n + 1] + y*a)/s, normal[n + 2] - h*slope*pull)
    v.setLength(127).toArray(normal, n)
    wear[n/2] *= 1 - .38*c
  }
  const result = { ...mesh, source: mesh, position, normal, wear }
  wrists.set(mesh, result)
  return result
}
export function keeper(get) {
  const table = [skin, nail, wool, S.leather, S.brass, S.bright, oil, trouser, boot, S.walnut], arms = [], body = [], glass = []
  for (const left of [false, true]) { const b = left ? 18 : 0, mirror = left, side = left ? 1 : 0, elbow = (x, y, z) => z > .20 ? [b + 1, b, step(z, .20, .27) * .5] : z < .024 ? [b + 2, b + 1, step(z, -.015, .024)] : [b + 1, b + 1, 0]
    arms.push({ mesh: get(350, 2), rig: handRig(b, left), mirror, stuff: 0, tag: 1 + side }, { mesh: get(350, 6), rig: handRig(b, left), mirror, stuff: 1, tag: 1 + side }, { mesh: strapped(get(351, 2)), rig: elbow, mirror, stuff: 0, tag: 3 + side }, { mesh: get(352, 2), at: [0, 0, .25], rig: (x, y, z) => z < .30 ? [b, b + 1, step(z, .30, .19)] : [b, b, 0], mirror, stuff: 2, tag: 3 + side }) }
  // The wider cuff follows the bend. Allow another 0.6 mm at the
  // compass wrist as the support palm folds beneath a longer barrel.
  for (const b of [0, 18]) arms.push({
    mesh: get(353, 2), at: [0, 0, .009], stretch: [b ? 1.06 : 1.04, 1.06, 1.34], tag: 5, stuff: 3,
    rig: (x, y, z) => [b + 2, b + 1, step(z, -.015, .024)]
  })
  arms.push({ mesh: get(353, 2), bone: 1, at: [0, 0, .026], stuff: 3 }, { mesh: get(353, 2), bone: 79, stuff: 3 }, { mesh: get(353, 1), bone: 79, stuff: 4 }, { mesh: get(353, 6), bone: 79, tag: 5, stuff: 5 }, { mesh: get(353, 7), bone: 79, tag: 6, stuff: 5 })
  body.push({ mesh: get(354, 0), rig: trunk, stuff: 6, tag: 7 }, { mesh: get(354, 1), rig: trunk, stuff: 4, tag: 7 }, { mesh: get(354, 2), rig: (x, y, z) => y > 1.3 ? [38, 39, step(y, 1.46, 1.54)] : y > .985 && Math.hypot(x, z) > .1 ? [36, 37, .3] : legs(x, y), stuff: 7, tag: 7 }, { mesh: get(354, 4), rig: (x, y) => [39, 40, step(y, 1.48, 1.56)], stuff: 0, tag: 7 }, { mesh: get(354, 3), bone: 40, stuff: 6, tag: 7 }, { mesh: get(354, 6), rig: (x, y) => { const b = x > 0 ? 42 : 45; return y > .16 ? [b, b, 0] : [b, b + 1, step(y, .16, .08)] }, stuff: 8, tag: 7 })
  return { table, arms, body }
}
export const round = {}
