// The little drawings: tattoos, what the tide leaves, tides. All strokes, made here.
const svg = (d, box = 24) => `<svg viewBox="0 0 ${box} ${box}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`
export const inkMarks = [
  // Pig and Rooster, Hold Fast, Swallow, Shark, Anchor, Star, Rope.
  '<path d="M4 15c0-4 3-6 7-6h3l3-3v4c2 1 3 3 3 5s-2 4-5 4H9c-3 0-5-1-5-4z"/><path d="M8 19v2M15 19v2M20 13h1.5"/><circle cx="16" cy="13" r=".6"/>',
  '<path d="M4 10h4v8H5zM8 8h4v10H8zM12 8h4v10h-4zM16 10h4l-1 8h-3zM5 14H3"/>', '<path d="M2 7c4 0 7 2 9 5 2-4 6-6 11-7-2 4-4 7-8 8l5 7-7-5-5 5 2-7C6 13 3 11 2 7z"/>',
  '<path d="M2 14c4-4 8-5 12-5l2-5 2 6c2 1 3 2 4 4-3 2-6 3-10 3l-2 3-1-3c-3 0-5-1-7-3zM19 13h.1"/>', '<circle cx="12" cy="4.5" r="2.2"/><path d="M12 7v14M8 10h8M4 14c0 4 4 7 8 7s8-3 8-7M4 14l-1 3M20 14l1 3"/>',
  '<path d="M12 2l2.6 6.9L22 12l-7.4 3L12 22l-2.6-7L2 12l7.4-3.1zM12 2v20M2 12h20"/>', '<path d="M5 6c4-4 10 0 6 5s2 9 7 5M8 4c-4 3-3 8 2 9M14 11c5 1 6 5 3 8"/>'
].map(d => svg(d))
export const leftMarks = { 2: svg('<path d="M10 2h4v5l3 4v10H7V11l3-4zM7 14h10"/>'), 4: svg('<path d="M8 8c-5 6-4 13 4 13s9-7 4-13zM8 8l-2-5h12l-2 5M8 8h8M12 11v7"/>') }
export const boat = svg('<path d="M2 15h20l-3 5H5zM12 15V3l7 9h-7"/>')
// A window on the sea wall with the water at its height.
export const tideMark = (tide, now) => { const h = [3, 9, 15, 21][tide] ?? 9; return `<i class="${now ? 'now' : ''}"><b style="height:${h}px"></b></i>` }
export const tideNames = ['Ebb', 'Half tide', 'Flood', 'Surge']
