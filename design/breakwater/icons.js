const icons = {
  weapon:'M3 6h16v2h3v3H10l-2 8H3l2-9H2V7z M14 11v3H9',
  zombie:'M5 14C1 10 4 3 12 3s11 7 7 11v3h-3v4H8v-4H5z M8 10a1.6 1.6 0 1 0 .01 0 M16 10a1.6 1.6 0 1 0 .01 0 M12 18v3',
  map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2z M9 3v16 M15 5v16',
  play:'M6 4l13 8-13 8z',pause:'M8 5v14 M16 5v14',
  playtest:'M8 6h8q3 0 4 4l1.5 7q-1 4-4 1l-2-2h-7l-2 2q-3 3-4-1L4 10q1-4 4-4z M8 9v4 M6 11h4 M15 12h.3 M17.5 10h.3',
  adjust:'M3 7h3 M10 7h11 M3 17h11 M18 17h3 M6 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M14 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  frame:'M9 4H4v5 M15 4h5v5 M4 15v5h5 M20 15v5h-5 M9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
  screen:'M3 9V4h5 M16 4h5v5 M21 15v5h-5 M8 20H3v-5',
  camera:'M4 7h4l2-3h4l2 3h4q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 2-2z M8 13a4 4 0 1 0 8 0a4 4 0 1 0-8 0',
  sheet:'M3 5h18v14H3z M3 12h18 M9 5v14 M15 5v14',
  plus:'M5 12h14 M12 5v14', minus:'M5 12h14', close:'M6 6l12 12 M6 18L18 6',
  restart:'M4 5v6h6 M4 11a8 8 0 1 1 1 5',
  undo:'M9 5l-6 6 6 6 M3 11h11q6 0 6 6v2',
  back:'M5 5v14 M18 5L8 12l10 7z',next:'M19 5v14 M6 5l10 7-10 7z',
  right:'M9 5l7 7-7 7',left:'M15 5l-7 7 7 7',
  message:'M6 4h12q3 0 3 3v8q0 3-3 3h-8l-6 3v-4q-1-1-1-3V7q0-3 3-3z M7 9h10 M7 13h6',
  link:'M10 13a4 4 0 0 1 0-6l3-3a5 5 0 0 1 7 7l-2 2 M14 11a4 4 0 0 1 0 6l-3 3a5 5 0 0 1-7-7l2-2',
  save:'M12 3v12 M7 10l5 5 5-5 M4 15v5h16v-5', copy:'M9 9h12v12H9z M5 16H3V3h13v2',
  pin:'M19 10c0 5-7 11-7 11s-7-6-7-11a7 7 0 1 1 14 0 M10 10a2 2 0 1 0 4 0a2 2 0 1 0-4 0'
}
export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('class', 'icon ' + name)
  const p = document.createElementNS(svg.namespaceURI, 'path')
  p.setAttribute('d', icons[name])
  svg.append(p)
  return svg
}
