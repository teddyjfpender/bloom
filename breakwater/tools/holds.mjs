// First guesses for tools/grip.mjs: what is held, by which hand, and roughly how.
// `on` lists [form, { at, scale }] in the space of the part that carries the hold.
// Left hands are guessed as right ones in a mirror, so x runs the other way.
const r = -Math.PI / 2
export const holds = {
  // The revolver: right hand high on the grip, first finger on the trigger.
  rev_grip: () => ({ on: [[300]], at: [.0300, -.0300, .1150, -.55, .06, r], thumb: .9, trigger: [.001, -.0335, -.0098] }),
  // The same, the finger laid along the frame.
  rev_ready: b => ({ on: [[300]], at: b.rev_grip.at, free: [.0004, .004], thumb: .9, trigger: [.0095, -.0190, -.040], tries: 200 })
}
export const order = ['rev_grip', 'rev_ready']
