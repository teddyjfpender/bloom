// Impact frames. STUB. The effects' owner returns a pass here for lens.after:
// { active(), render(from, to, camera) }, and asks flash.ask() before it brightens anything.
export const createImpact = () => ({ hear() {}, step() {}, active: () => false, render() {} })
