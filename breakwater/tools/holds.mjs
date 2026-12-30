// First guesses for tools/grip.mjs: what is held, by which hand, and roughly how.
// `on` lists [form, { at, scale }] in the space of the part that carries the hold.
// Left hands are guessed as right ones seen in a mirror, so x runs the other way:
// palm down, fingers along -z, thumb to -x, wrist at the origin.
import { from, inv, pose } from './hand.mjs'
const r = -Math.PI / 2, up = -Math.PI, within = p => pose(inv(from(p)))
// Two fingers and a thumb round something small, the others folded out of its way.
const pinch = (form, at, more) => ({ left: true, on: [[form]], at: within(at), fingers: ['close', 'close', [.95, 1.15, .6], [1.05, 1.2, .6], 'close'], want: [2, 1, 0, 0, 2.5], palm: 0, open: [.35, .45, .2], thumb: .95, free: [.03, .5], ...more })
const cradle = (form, x, y, z, tilt = .25, more) => ({ left: true, on: [[form]], at: [x, y, z, .16, .98, up + tilt], free: [.024, .35], thumb: .5, ...more })
const fist = (form, at, more) => ({ on: [[form]], at, thumb: 1, free: [.024, .3], ...more })
export const holds = {
  // The revolver: right hand high on the grip, first finger on the trigger.
  rev_grip: () => ({ on: [[300]], at: [.0290, -.0260, .1200, -.42, .04, r], thumb: .9, trigger: [.002, -.0335, -.0098] }),
  // The same hand with its thumb on the hammer: down, and drawn back.
  rev_cock: b => ({ ...holds.rev_grip(), at: b.rev_grip.at, free: [.0008, .01], tries: 160, thumb_at: [-.0035, .0585, .0490] }),
  rev_drawn: b => ({ ...holds.rev_grip(), at: b.rev_grip.at, free: [.0008, .01], tries: 160, thumb_at: [-.0035, .0430, .0720] }),
  rev_both: () => ({ left: true, on: [[300]], over: 'rev_grip', at: [.0420, -.0480, .1000, -.30, .34, r], thumb: .5, free: [.03, .35] }),
  rev_barrel: () => ({ left: true, on: [[301]], at: [.0720, .0700, -.0500, -.35, 1.25, 0], thumb: .7, free: [.03, .35] }),
  rev_round: () => pinch(347, [-.045, -.052, -.135, -.55, 0, 0]),
  rifle_grip: () => ({ on: [[305]], at: [.0290, -.0050, .1300, -.36, .06, r + .3], thumb: 1.1, trigger: [.002, -.0335, .0142] }),
  rifle_fore: () => cradle(305, .057, -.060, -.230),
  rifle_bolt: () => ({ on: [[306]], at: [.0900, .0050, .1050, -.30, .50, -1.0], fingers: ['close', 'close', [.7, .9, .5], [.8, 1, .5], 'close'], want: [2, 1, 0, 0, 1.5], palm: 0, thumb: .8, free: [.03, .4] }),
  rifle_clip: () => ({ on: [0, 1, 2, 3, 4].map(i => [348, { at: [(i % 2 - .5) * .001, i * .0125, 0] }]), at: [.0300, .1050, .0900, -.85, .10, -.45], fingers: ['close', 'close', [.7, .9, .5], [.85, 1, .5], 'close'], want: [2, 1, 0, 0, 2], palm: 0, thumb: .9, free: [.03, .45] }),
  slam_grip: () => ({ on: [[310]], at: [.0290, -.0080, .1400, -.36, .06, r + .25], thumb: 1.1, trigger: [.002, -.0395, .0242] }),
  slam_fore: () => cradle(311, .056, -.064, .070),
  slam_shell: () => pinch(349, [-.042, -.050, -.130, -.30, 0, 0]),
  stitch_grip: () => ({ on: [[314]], at: [.0285, -.0340, .1300, -.20, .05, r], thumb: .9, trigger: [.002, -.0335, .0042] }),
  stitch_fore: () => cradle(314, .054, -.040, -.215),
  stitch_box: () => ({ left: true, on: [[315]], at: [.1150, .0330, .0780, -.12, 0, 0], thumb: .8, free: [.03, .35] }),
  stitch_knob: () => ({ left: true, on: [[316]], at: [-.0140, .0560, .1000, -.60, .35, .35], fingers: ['close', 'close', [.8, 1, .5], [.9, 1.1, .5], [.3, .1, .3, .2]], want: [2, 2, 0, 0, 0], palm: 0, free: [.03, .45] }),
  cap_grip: () => ({ on: [[318]], at: [.0300, -.0560, .1040, -.16, .05, r], thumb: .9, trigger: [.002, -.0595, -.0278] }),
  cap_fore: () => cradle(318, .055, -.070, -.160),
  cap_crank: () => ({ left: true, on: [[321, { at: [.036, -.078, 0] }]], at: [.0050, .0340, .0780, -.15, 0, 0], thumb: .9, free: [.03, .4] }),
  lode_grip: () => ({ on: [[322]], at: [.0300, -.0620, .1360, -.20, .05, r], thumb: .9, trigger: [.002, -.0655, .0142] }),
  lode_side: () => fist(322, [.1280, -.0240, .0400, 0, .02, r], { left: true }),
  lamp_grip: () => ({ on: [[326]], at: [.0300, -.0620, .1300, -.20, .05, r], thumb: .9, trigger: [.002, -.0635, .0082] }),
  lamp_low: () => fist(326, [.0300, -.0900, -.0150, 0, .10, r], { left: true }),
  jar_bail: () => ({ left: true, on: [[330]], at: [.0850, .1560, 0, -.10, 1.5708, 0], thumb: 1, free: [.024, .3] }),
  jar_stake: () => fist(331, [.0300, 0, .0850, 0, .02, r]),
  horn_grip: () => ({ on: [[334]], at: [.0300, -.0620, .1300, -.20, .05, r], thumb: .9, trigger: [.002, -.0655, .0082] }),
  horn_low: () => cradle(334, .045, -.090, -.070, .1),
  fath_grip: () => ({ on: [[338]], at: [.0290, -.0420, .1240, -.30, .05, r], thumb: .9, trigger: [.002, -.0515, .0082] }),
  fath_fore: () => cradle(339, .055, -.034, -.030, .2),
  fath_lead: () => ({ left: true, on: [[340]], at: within([-.012, -.055, -.088, -.25, 0, 0]), thumb: .9, free: [.03, .5] }),
  wreck_right: () => fist(342, [.0760, -.0120, .2350, 0, .02, r]),
  wreck_left: () => fist(342, [.0760, -.0120, .2350, 0, .02, r], { left: true }),
  gaff_near: () => ({ on: [[344]], at: [.0720, .0350, .1400, -.10, 1.30, 0], thumb: 1, free: [.024, .3] }),
  gaff_far: () => ({ left: true, on: [[344]], at: [.0720, .0350, -.2000, -.10, 1.30, 0], thumb: 1, free: [.024, .3] }),
  tin_hold: () => fist(346, [.0520, 0, .0750, 0, .05, r], { left: true })
}
export const order = Object.keys(holds)
