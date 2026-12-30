// How finely to draw, so that frames arrive on time. When they keep running late
// the picture gets a little coarser, more so the later they are. It gets finer
// again only in a quiet moment, one step at a time, because a screen that shows
// 60 frames a second cannot tell us how much time was to spare. If a finer
// picture turns out too much, the next try waits twice as long.
export function createPace() {
  let share = 1, mean = 1 / 60, wait = 1, good = 0, last = 0, patience = 12, since = Infinity
  return {
    get share() { return share }, reset() { share = 1; mean = 1 / 60; wait = 1; good = 0 },
    // Says whether the size has changed. `quiet`: nothing is moving that anyone
    // is looking at. `least`: the coarsest share still worth looking at.
    step(dt, quiet = false, least = .5) {
      // One long frame is a hiccup, from this page or another program. Two in a row are not.
      const lone = dt > .05 && last <= .05; last = dt; if (lone) return false
      mean += (dt - mean) * .05; wait -= dt; since += dt; good = mean < 1 / 57 ? good + dt : 0; if (wait > 0) return false
      if (mean > 1 / 52 && share > least) { if (since < 20) patience = Math.min(200, patience * 2); share = Math.max(least, share * Math.min(.93, Math.max(.7, Math.sqrt(1 / 62 / mean)))); wait = 1.5; mean = 1 / 60; good = 0; return true }
      if (quiet && share < 1 && good > patience) { share = Math.min(1, share * 1.12); good = since = 0; wait = 1; return true }
      return false
    }
  }
}
