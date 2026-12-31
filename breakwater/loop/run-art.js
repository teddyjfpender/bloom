// Outpost prints, cut from the same paper. These are idle menu art.
// No extra world camera, canvas, live textures or screen effects in play.
const prints = [
  // The lamp, above a falling coast.
  `<path fill="#fff6d2" opacity=".84" d="M194 61 0 28v32l194 5 126-2V39z"/>
  <path d="m0 129 32-3 12-9 47-1 13-19 14 10 43-6 23-8 37 19 20 2 35 23 44-6v41H0Z" opacity=".65"/>
  <path d="M169 128l11-54-6-6v-4h6V51l12-9V30h2v12l14 9v13h6v4l-7 6 10 59M147 91l17 10v27h-33v-27z"/>
  <path d="M181 73l-9 51 16 6 1-57" fill="currentColor"/>
  <path d="M184 52h6v12h-6zm8 0h7v12h-7zm9 0h4v12h-4z" fill="#fff3c6"/>
  <path d="M186 86v7m-4 11v7m-31-4v5" stroke="#0d252b" stroke-width="4"/>
  <path d="M171 65h46m-44-7h42m-42-3v12m42-12v12" stroke="#0f2326" stroke-width="1.7"/>
  <path d="m0 152 65-17 13-12 25 4 20-18 37 10 21-4 26 13 17-5 56 28 40-4v35H0Z"/>`,
  // A relief boat rounding the headland.
  `<g transform="rotate(-7 155 119)">
  <path d="M125 55 320 23v42L125 59" fill="#fff5dc" opacity=".76"/>
  <path d="M50 97q56 13 161 11l66-7-17 31-22 12-149-4zM116 104V75h8v-6h53l6 7 11 31M138 70V29h4v41zm-15-12h10v9h-10z"/>
  <path d="M73 103V89l43 7m-22-3v11m35-51 92 51m-39-13h72v12m-29-11v14M108 76h83" fill="none" stroke="#10252a" stroke-width="2"/>
  <path fill="currentColor" d="M123 100V81h12v19zm17-14h14v10h-14zm19 0h14v10h-14zM65 107l51 10 103 1 40-6-6 5-39 5-105-2-38-8z"/>
  <path d="M72 116q-21-17-45-7 25 1 28 14-25-9-47-1 27 1 33 15h61z" fill="#e5e5ca"/>
  <path d="M144 34l26 5-26 6" fill="#f4e9d1"/>
  </g>`,
  // Radio mast, guy wires and the wireless hut.
  `<g fill="none" stroke="#fff2d8" stroke-width="2.4">
    <path d="M193 22a37 37 0 0 1 0 49m-54 0a37 37 0 0 1 0-49m43 10a21 21 0 0 1 0 29m-32 0a21 21 0 0 1 0-29M207 9a54 54 0 0 1 0 75m-82 0a54 54 0 0 1 0-75"/>
  </g>
  <path d="M45 150 166 53l113 90M98 146l68-84 49 70m-61-26h24" stroke="#123137" stroke-width="1.3" fill="none"/>
  <path d="m148 134 18-89 18 89m-30-30 25 17-22-32 15-10-9-12 7-11m8 49-26 16 22-32-15-10 10-12-7-11M166 60V20" fill="none" stroke="#10262a" stroke-width="4"/>
  <circle cx="166" cy="46" r="5" fill="#f7e6cb"/>
  <path d="m0 134 68 7 44-9 37-4 23 1 17-6 32 4 99-16v69H0ZM187 110l25-20 36 4 21 16h-6v25h-72v-25Z"/>
  <path d="M198 112h15v6h-15zm19 0h8v6h-8z" fill="currentColor"/>`,
  // Copper helmet seen through the swell. Grilles catch the last light.
  `<g transform="rotate(10 164 92)">
    <path d="M86 159q-16-28 20-37l7-7q-17-32 5-66l13-9q24-19 57-7l18 12 13 26-5 55 29 12 3 33H90Z"/>
    <path d="M154 39c-25 2-43 21-40 50l-12 13V68l13-20 28-14zm-34 90 20 8h53l11-7-12 13-52 1zm42-78-2-13 22 2 2 13Z" fill="currentColor" opacity=".72"/>
    <g stroke="currentColor" fill="none"><ellipse cx="177" cy="89" rx="37" ry="36" stroke-width="4"/><circle cx="177" cy="89" r="29" stroke-width="2"/>
    <path d="M149 88h56m-52-14h48m-48 29h48m-24-42v56m-14-53v51m28-51v51M117 67v42l11 3V66Z" stroke-width="1.5"/>
    <path d="M87 142q-43-29-22-68 12-21 36-16" stroke="#10262a" stroke-width="12"/>
    <path d="M85 138q-41-30-18-65 16-19 34-16" stroke-width="6" stroke-dasharray="1.6 4"/></g>
    <path d="M156 82l17 3-4 6-8-1zm41-3-15 6 5 5 6-2z" fill="#fff2b6"/>
  </g>
  <g stroke="#ffeed4" fill="none" opacity=".7"><circle cx="235" cy="55" r="4"/><circle cx="249" cy="39" r="7"/><circle cx="233" cy="21" r="2"/></g>`,
  // Two stamped tags washed ashore with the new guns.
  `<g fill="none" stroke="#10262a" stroke-width="3.1" stroke-linecap="round">
    <path d="M68 -4Q102 33 136 57M90 -4Q122 42 139 56M216 -4Q201 19 182 43M250 -4Q206 46 182 47" stroke-dasharray="1.1 5"/>
  </g>
  <g transform="rotate(21 132 95)">
    <rect x="95" y="40" width="66" height="106" rx="19"/>
    <rect x="100" y="45" width="56" height="96" rx="14" fill="none" stroke="currentColor" stroke-width="2"/>
    <circle cx="128" cy="55" r="5.5" fill="currentColor"/>
    <path stroke="currentColor" stroke-width="3" d="M108 77h28m3 0h9m-40 8h39m-39 8h17m3 0h11m-31 8h28m-28 8h33"/>
  </g>
  <g transform="rotate(-17 183 88)">
    <rect x="151" y="32" width="70" height="115" rx="20" stroke="currentColor" stroke-width="3"/>
    <rect x="157" y="38" width="58" height="103" rx="15" fill="none" stroke="currentColor" stroke-width="2"/>
    <circle cx="186" cy="47" r="6" fill="currentColor"/>
    <path stroke="#feefcb" stroke-width="4" d="M165 66h13m4 0h22m-39 9h42m-42 9h15m3 0h16m-34 9h12m3 0h23"/>
    <path d="M171 108v17m7-17v17m7-17v17m7-17v17m10-17v17m-36-5 31-10" fill="none" stroke="currentColor" stroke-width="3"/>
  </g>`,
  // A wax seal, a mailbag and a stack of letters above the waves.
  `<g transform="rotate(11 143 90)" stroke="#10262a" stroke-width="4" stroke-linejoin="round">
    <rect x="65" y="47" width="149" height="98" rx="3" fill="currentColor"/>
    <path d="m66 50 74 60 72-60M68 141l50-48m39 0 55 47" fill="none"/>
  </g>
  <g transform="rotate(-12 170 87)" stroke="#10262a" stroke-width="4" stroke-linejoin="round">
    <rect x="90" y="46" width="153" height="97" rx="4" fill="#fff1c9"/>
    <path d="m93 140 72-62 76 63" fill="none"/>
    <path d="m91 48 74 64 76-64Z" fill="currentColor"/>
    <circle cx="165" cy="105" r="17"/>
    <path d="M165 98v14m-9-7q8 16 18 0m-16-4h14" stroke="currentColor" stroke-width="2.5" fill="none"/>
    <circle cx="165" cy="96" r="2.5" stroke="currentColor" stroke-width="2"/>
  </g>
  <path d="m39 77 28-4m-35 23 44-5m-32 21 26-3m182-58 31-5m-19 19 31-4" fill="none" stroke="#10262a" stroke-width="3"/>`
]

const inks = ['#ffbf67','#79cfc7','#82b7d1','#f48964','#c3bcf0','#f6b193']
export function runPrint(i) {
  const sun = [[133,86],[131,92],[166,83],[160,90],[162,94],[160,83]][i]
  return `<svg class="run-print" viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true" style="color:${inks[i]}" fill="#10262a">
    <rect width="320" height="180" fill="currentColor"/>
    <circle cx="${sun[0]}" cy="${sun[1]}" r="66" fill="#fff7d6" opacity=".56"/>
    <path d="m0 53 72 6L0 67ZM320 66l-116 8 116 3zM0 94l88-4-88-5zM320 27l-61 7 61 1z" opacity=".16"/>
    <path d="m0 120 29-9 51 13 18-3 44 7 121-12 31-12 26 7v69H0z" opacity=".43"/>
    ${prints[i]}
    <path d="m0 142 36-3 29 8 50-15 52 9 41-9 43 6 56-13 13 1v54H0z" opacity=".8"/>
    <path d="m0 154 22-6 56 9 53-15 54 7 44-6 42 3 49-8v42H0Z"/>
    <path d="m0 156 22-5 47 8-47-5zm72 6 62-16 32 5-36-1zm120-6 39-10 19 4-18-1zm44 14 69-18 15 2v2l-13-1z" fill="currentColor" opacity=".65"/>
  </svg>`
}

const symbols = {
  letter:'M3 5h18v14H3zM3 6l9 8 9-8M3 18l6-6m12 6-6-6',
  tags:'M4 4l5-2 6 2v13l-5 2-6-2zM8 7h2m-2 4h4m-4 3h2M15 6l4 1 2 12-8 3-3-3',
  lamp:'M12 2 7 6v5h10V6zM9 11 7 21h10l-2-10m-4-4v2m-6 0H2m20 0h-3',
  boat:'M2 13h20l-4 6H6ZM7 13V9h8l3 4m-6-4V3m0 1h5M4 22h16',
  radio:'M4 3a12 12 0 0 0 0 14m16 0a12 12 0 0 0 0-14M7 6a6 6 0 0 0 0 8m10 0a6 6 0 0 0 0-8M8 22l4-12 4 12m-7-3h6M12 8v2',
  bell:'M5 17c3-6 0-12 7-12s4 6 7 12l2 1H3zM10 21h4M12 2v3',
  fuel:'M5 5v16h14V8l-5-4H9M5 3H3v4h2m4 8 6-5m-6 0 6 5M10 3h6l3 2',
  medical:'M3 7h18v14H3ZM9 7V4h6v3m-6 7h6m-3-3v6',
  power:'M14 2 5 14h6l-1 8 9-12h-6Z',
  mag:'M5 4h10q0 11 5 14l-8 4Q5 17 5 4ZM6 8h9m-5 3 3 6',
  rapid:'M3 8h10l7 4-7 4H3zM6 8v8m7-8v8M1 4h7m-7 16h7'
}
export const runIcon = name => `<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true"><path d="${symbols[name]}"/></svg>`
