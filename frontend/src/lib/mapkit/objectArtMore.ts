/**
 * Weitere eigene Draufsicht-Grafiken (Läden, Werkstätten, Tempel, Friedhof, Schiff, Magie …) im
 * Stil von `objectArt.ts`: 100 × 100 je Feld, Schlagschatten nach rechts unten, dunkle Konturen,
 * keine `id`-Verweise. Lichtquellen tragen einen schwachen Lichthof.
 */

const SH = 'fill="#000" opacity="0.28"'
const WOOD = '#8a5d34'
const WOOD_DARK = '#6e4524'
const LINE = '#2e1a0a'
const IRON = '#3d3f44'
const IRON_LIGHT = '#6a6d74'
const STONE = '#8f897f'
const STONE_LINE = '#3a3632'

const glow = (cx: number, cy: number, r: number, opacity = 0.16) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#ffd27a" opacity="${opacity}"/>`
const flame = (cx: number, cy: number, s = 1) =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${9 * s}" ry="${12 * s}" fill="#d8641e"/><ellipse cx="${cx}" cy="${cy + 1 * s}" rx="${6 * s}" ry="${8 * s}" fill="#f5a524"/><ellipse cx="${cx}" cy="${cy + 2 * s}" rx="${3 * s}" ry="${4 * s}" fill="#ffe08a"/>`
const planks = (x: number, y: number, w: number, h: number, n: number, vertical = false) =>
  Array.from({ length: n - 1 }, (_, i) =>
    vertical
      ? `<line x1="${x + ((i + 1) * w) / n}" y1="${y}" x2="${x + ((i + 1) * w) / n}" y2="${y + h}" stroke="#4a2f19" stroke-width="2" opacity="0.7"/>`
      : `<line x1="${x}" y1="${y + ((i + 1) * h) / n}" x2="${x + w}" y2="${y + ((i + 1) * h) / n}" stroke="#4a2f19" stroke-width="2" opacity="0.7"/>`,
  ).join('')
const book = (x: number, y: number, w: number, h: number, i: number) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.5" fill="${['#8a2b2b', '#2b5a8a', '#4a7a3a', '#c9a23a', '#6b3a7a', '#8a5d34', '#2f6b6b'][i % 7]}"/>`
const sword = (x: number, y: number, len: number) =>
  `<rect x="${x - 3}" y="${y}" width="6" height="${len}" rx="2" fill="#c8ccd2" stroke="#4a4d52" stroke-width="1.2"/><rect x="${x - 10}" y="${y + len - 4}" width="20" height="5" rx="2" fill="#a8892e"/><rect x="${x - 2.5}" y="${y + len + 1}" width="5" height="12" rx="2" fill="#5a3a1c"/>`

export const OBJECT_ART_MORE: Record<string, string> = {
  // ---------------------------------------------------------------- Licht
  torch_wall: `
  ${glow(50, 40, 46)}
  <rect x="38" y="2" width="24" height="14" rx="2" fill="${IRON}" stroke="#1f2024" stroke-width="2"/>
  <rect x="46" y="14" width="8" height="30" rx="2" fill="#5a3a1c" stroke="${LINE}" stroke-width="1.5"/>
  <circle cx="50" cy="46" r="10" fill="#4a3b2a"/>
  ${flame(50, 44, 1.1)}`,
  brazier: `
  ${glow(50, 50, 48)}
  <circle cx="54" cy="55" r="34" ${SH}/>
  ${[30, 150, 270].map((a) => `<line x1="50" y1="50" x2="${50 + 44 * Math.cos((a * Math.PI) / 180)}" y2="${50 + 44 * Math.sin((a * Math.PI) / 180)}" stroke="${IRON}" stroke-width="6" stroke-linecap="round"/>`).join('')}
  <circle cx="50" cy="50" r="32" fill="${IRON}" stroke="#1f2024" stroke-width="3"/>
  <circle cx="50" cy="50" r="25" fill="#2a1a12"/>
  ${[
    [40, 44, 7],
    [56, 42, 6],
    [48, 58, 8],
    [62, 56, 5],
    [36, 58, 5],
  ]
    .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#c4471c"/><circle cx="${x - 1}" cy="${y - 1}" r="${r * 0.5}" fill="#f5a524"/>`)
    .join('')}`,
  lamp_post: `
  ${glow(50, 50, 48, 0.2)}
  <rect x="34" y="36" width="34" height="34" rx="4" transform="translate(4 5)" ${SH}/>
  <rect x="32" y="32" width="36" height="36" rx="4" fill="${IRON}" stroke="#1f2024" stroke-width="3"/>
  <rect x="38" y="38" width="24" height="24" rx="2" fill="#ffe7a8"/>
  <path d="M38 38 L62 62 M62 38 L38 62" stroke="${IRON}" stroke-width="3"/>
  <circle cx="50" cy="50" r="6" fill="#ffb347"/>`,

  // ---------------------------------------------------------------- Werkstatt
  anvil: `
  <ellipse cx="54" cy="56" rx="38" ry="36" fill="#000" opacity="0.22"/>
  <circle cx="50" cy="50" r="36" fill="#6b4626" stroke="${LINE}" stroke-width="3"/>
  <circle cx="50" cy="50" r="28" fill="none" stroke="#4a2f19" stroke-width="2" opacity="0.6"/>
  <circle cx="50" cy="50" r="18" fill="none" stroke="#4a2f19" stroke-width="2" opacity="0.5"/>
  <path d="M14 38 H72 L88 44 L72 52 V62 H28 V52 Q14 50 14 38 Z" transform="translate(3 4)" ${SH}/>
  <path d="M14 38 H72 L88 44 L72 52 V62 H28 V52 Q14 50 14 38 Z" fill="${IRON_LIGHT}" stroke="#1f2024" stroke-width="2.5"/>
  <path d="M20 41 H70" stroke="#9aa0a8" stroke-width="3"/>`,
  forge: `
  ${glow(100, 110, 80, 0.14)}
  <rect x="10" y="10" width="180" height="180" rx="8" transform="translate(5 6)" ${SH}/>
  <rect x="10" y="10" width="180" height="180" rx="8" fill="#6f6a62" stroke="#2f2c28" stroke-width="3"/>
  <path d="M10 50 H190 M10 100 H190 M10 150 H190 M60 10 V50 M140 10 V50 M40 50 V100 M100 50 V100 M160 50 V100 M70 150 V190 M130 150 V190" stroke="#4a4640" stroke-width="2"/>
  <rect x="40" y="62" width="120" height="96" rx="10" fill="#1d1714" stroke="#2f2c28" stroke-width="3"/>
  ${[
    [70, 96, 14],
    [100, 88, 16],
    [128, 100, 13],
    [86, 124, 15],
    [118, 128, 12],
  ]
    .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#c4471c"/><circle cx="${x - 2}" cy="${y - 2}" r="${r * 0.55}" fill="#f5a524"/><circle cx="${x - 3}" cy="${y - 3}" r="${r * 0.25}" fill="#ffe08a"/>`)
    .join('')}
  <path d="M150 168 L186 188 L176 196 L144 178 Z" fill="#7a4a22" stroke="${LINE}" stroke-width="2"/>
  <rect x="68" y="16" width="64" height="30" rx="4" fill="#57534c" stroke="#2f2c28" stroke-width="2"/>`,
  workbench: `
  <rect x="8" y="20" width="184" height="62" rx="3" transform="translate(5 6)" ${SH}/>
  <rect x="8" y="20" width="184" height="62" rx="3" fill="${WOOD}" stroke="${LINE}" stroke-width="3"/>
  ${planks(8, 20, 184, 62, 3)}
  <rect x="24" y="34" width="44" height="8" rx="2" fill="#5a3a1c"/><rect x="60" y="30" width="16" height="16" rx="2" fill="${IRON_LIGHT}" stroke="#1f2024" stroke-width="1.5"/>
  <path d="M96 34 L150 34 L150 52 L104 52 Z" fill="#b9bec6" stroke="#4a4d52" stroke-width="1.5"/>
  <path d="M104 52 L150 52" stroke="#4a4d52" stroke-width="1" stroke-dasharray="3 2"/>
  <rect x="150" y="38" width="18" height="10" rx="3" fill="#5a3a1c"/>
  <circle cx="176" cy="64" r="6" fill="#c9a23a"/><circle cx="40" cy="66" r="5" fill="#d8d2c4"/>`,
  weapon_rack: `
  <rect x="8" y="30" width="184" height="40" rx="3" transform="translate(4 5)" ${SH}/>
  <rect x="8" y="40" width="184" height="20" rx="3" fill="${WOOD_DARK}" stroke="${LINE}" stroke-width="2.5"/>
  ${[30, 62, 94].map((x) => sword(x, 12, 54)).join('')}
  <rect x="122" y="8" width="5" height="84" rx="2" fill="#7a5530"/><polygon points="124.5,2 131,16 118,16" fill="#c8ccd2" stroke="#4a4d52" stroke-width="1.2"/>
  <rect x="146" y="8" width="5" height="84" rx="2" fill="#7a5530"/><polygon points="148.5,2 155,16 142,16" fill="#c8ccd2" stroke="#4a4d52" stroke-width="1.2"/>
  <path d="M170 20 Q186 40 170 60" fill="none" stroke="#6b4626" stroke-width="5"/><line x1="170" y1="20" x2="170" y2="60" stroke="#e8e2d2" stroke-width="1.2"/>`,
  armor_stand: `
  <ellipse cx="54" cy="56" rx="34" ry="34" fill="#000" opacity="0.22"/>
  <rect x="46" y="10" width="8" height="80" rx="2" fill="${WOOD_DARK}"/>
  <rect x="14" y="30" width="72" height="8" rx="2" fill="${WOOD_DARK}" stroke="${LINE}" stroke-width="1.5"/>
  <path d="M24 34 Q50 26 76 34 L72 70 Q50 80 28 70 Z" fill="#9aa0a8" stroke="#3d3f44" stroke-width="2.5"/>
  <path d="M50 32 V74 M32 50 Q50 56 68 50" stroke="#6a6d74" stroke-width="2" fill="none"/>
  <circle cx="50" cy="22" r="14" fill="#b4b9c0" stroke="#3d3f44" stroke-width="2.5"/><rect x="44" y="18" width="12" height="4" rx="1" fill="#3d3f44"/>`,
  display_case: `
  <rect x="8" y="22" width="184" height="56" rx="3" transform="translate(5 6)" ${SH}/>
  <rect x="8" y="22" width="184" height="56" rx="3" fill="${WOOD_DARK}" stroke="${LINE}" stroke-width="3"/>
  <rect x="16" y="30" width="168" height="40" rx="2" fill="#a9d4e0" opacity="0.55" stroke="#e8f4f8" stroke-width="2"/>
  <circle cx="42" cy="50" r="9" fill="#c9a23a" stroke="#6b5518" stroke-width="2"/>
  <rect x="68" y="40" width="20" height="20" rx="3" fill="#6b3a7a" stroke="#3a1a44" stroke-width="1.5"/>
  <path d="M110 60 L126 38 L142 60 Z" fill="#3a8a8a" stroke="#1f4a4a" stroke-width="1.5"/>
  <circle cx="166" cy="50" r="7" fill="#c0463a"/><path d="M16 34 L60 66" stroke="#fff" stroke-width="2" opacity="0.5"/>`,
  market_stall: `
  <rect x="8" y="8" width="184" height="184" rx="4" transform="translate(6 7)" ${SH}/>
  <rect x="14" y="120" width="172" height="62" rx="3" fill="${WOOD}" stroke="${LINE}" stroke-width="3"/>
  ${[40, 80, 120, 160].map((x, i) => `<circle cx="${x}" cy="152" r="13" fill="${['#c0463a', '#e0a83a', '#4a7a3a', '#8a2b2b'][i]}" stroke="#3a2412" stroke-width="1.5"/>`).join('')}
  <path d="M8 10 H192 V118 Q100 132 8 118 Z" fill="#e9dfc8" stroke="#5a4a32" stroke-width="3"/>
  ${[0, 1, 2, 3, 4, 5, 6, 7, 8]
    .filter((i) => i % 2 === 0)
    .map((i) => `<path d="M${8 + i * 20.4} 10 H${8 + (i + 1) * 20.4} V${118 + (i === 4 ? 14 : 8)} H${8 + i * 20.4} Z" fill="#b03a32" opacity="0.92"/>`)
    .join('')}
  <path d="M8 118 Q100 132 192 118" fill="none" stroke="#5a4a32" stroke-width="3"/>
  <line x1="100" y1="10" x2="100" y2="125" stroke="#5a4a32" stroke-width="2" opacity="0.5"/>`,
  cauldron: `
  <circle cx="54" cy="56" r="38" ${SH}/>
  <circle cx="50" cy="50" r="38" fill="#26272b" stroke="#0f1012" stroke-width="3"/>
  <circle cx="50" cy="50" r="29" fill="#3f8f3a"/>
  <circle cx="42" cy="44" r="6" fill="#8fd16a" opacity="0.8"/><circle cx="60" cy="56" r="4" fill="#8fd16a" opacity="0.8"/><circle cx="54" cy="40" r="3" fill="#c8f0a0"/>
  <path d="M12 50 Q6 38 16 30 M88 50 Q94 38 84 30" stroke="${IRON}" stroke-width="5" fill="none"/>`,
  alchemy_table: `
  <rect x="8" y="20" width="184" height="62" rx="3" transform="translate(5 6)" ${SH}/>
  <rect x="8" y="20" width="184" height="62" rx="3" fill="#5f3d20" stroke="${LINE}" stroke-width="3"/>
  ${planks(8, 20, 184, 62, 3)}
  <circle cx="34" cy="46" r="12" fill="#a9d4e0" opacity="0.8" stroke="#e8f4f8" stroke-width="2"/><circle cx="34" cy="46" r="7" fill="#c0463a"/>
  <circle cx="64" cy="58" r="9" fill="#a9d4e0" opacity="0.8" stroke="#e8f4f8" stroke-width="2"/><circle cx="64" cy="58" r="5" fill="#4a7a3a"/>
  <rect x="84" y="34" width="10" height="26" rx="4" fill="#a9d4e0" opacity="0.8" stroke="#e8f4f8" stroke-width="1.5"/><rect x="100" y="38" width="10" height="22" rx="4" fill="#6b3a7a" opacity="0.9"/>
  <circle cx="140" cy="50" r="16" fill="${IRON}" stroke="#1f2024" stroke-width="2"/><circle cx="140" cy="50" r="10" fill="#2f6b6b"/>
  <rect x="164" y="36" width="20" height="28" rx="2" fill="#d9cba6" stroke="#8a7a52" stroke-width="1.5"/><path d="M168 44 H180 M168 50 H180 M168 56 H178" stroke="#6b5a3a" stroke-width="1.2"/>`,

  // ---------------------------------------------------------------- Einrichtung
  bookshelf: `
  <rect x="6" y="18" width="188" height="64" transform="translate(4 5)" ${SH}/>
  <rect x="6" y="18" width="188" height="64" fill="#4e321a" stroke="${LINE}" stroke-width="3"/>
  <line x1="6" y1="50" x2="194" y2="50" stroke="${LINE}" stroke-width="3"/>
  ${Array.from({ length: 14 }, (_, i) => book(12 + i * 13, 22, 10, 25, i)).join('')}
  ${Array.from({ length: 14 }, (_, i) => book(12 + i * 13, 53, 10, 25, i + 3)).join('')}`,
  desk: `
  <rect x="10" y="20" width="180" height="60" rx="3" transform="translate(5 6)" ${SH}/>
  <rect x="10" y="20" width="180" height="60" rx="3" fill="#7a4e2a" stroke="${LINE}" stroke-width="3"/>
  <rect x="10" y="20" width="180" height="10" rx="3" fill="#9a6a3a"/>
  <rect x="40" y="36" width="34" height="40" rx="2" fill="#e9e1c8" stroke="#8a7a52" stroke-width="1.5" transform="rotate(-8 57 56)"/>
  <path d="M46 46 H68 M46 54 H70 M46 62 H64" stroke="#6b5a3a" stroke-width="1.2" transform="rotate(-8 57 56)"/>
  <circle cx="98" cy="52" r="7" fill="#1f2024"/><line x1="98" y1="52" x2="114" y2="38" stroke="#e8e2d2" stroke-width="2"/>
  <circle cx="160" cy="48" r="9" fill="#a8892e"/><circle cx="160" cy="48" r="4" fill="#f3e9c8"/>${glow(160, 48, 20, 0.2)}`,
  pew: `
  <rect x="8" y="30" width="284" height="44" rx="3" transform="translate(5 6)" ${SH}/>
  <rect x="8" y="44" width="284" height="30" rx="3" fill="${WOOD}" stroke="${LINE}" stroke-width="2.5"/>
  ${planks(8, 44, 284, 30, 2)}
  <rect x="8" y="28" width="284" height="14" rx="3" fill="${WOOD_DARK}" stroke="${LINE}" stroke-width="2.5"/>
  <rect x="8" y="28" width="10" height="46" rx="2" fill="#5a3a1c"/><rect x="282" y="28" width="10" height="46" rx="2" fill="#5a3a1c"/>`,
  sack: `
  <ellipse cx="54" cy="58" rx="30" ry="34" ${SH}/>
  <path d="M28 40 Q22 80 50 86 Q78 80 72 40 Q70 26 50 26 Q30 26 28 40 Z" fill="#c4a774" stroke="#6b5a3a" stroke-width="2.5"/>
  <path d="M38 28 Q50 16 62 28" fill="#b39463" stroke="#6b5a3a" stroke-width="2"/>
  <path d="M36 34 Q50 40 64 34" stroke="#6b5a3a" stroke-width="3" fill="none"/>
  <path d="M38 56 Q46 62 56 58" stroke="#a08354" stroke-width="2" fill="none"/>`,
  training_dummy: `
  <ellipse cx="54" cy="56" rx="30" ry="30" fill="#000" opacity="0.22"/>
  <rect x="46" y="44" width="8" height="48" rx="2" fill="${WOOD_DARK}"/>
  <rect x="12" y="40" width="76" height="10" rx="3" fill="${WOOD_DARK}" stroke="${LINE}" stroke-width="1.5"/>
  <ellipse cx="50" cy="52" rx="20" ry="24" fill="#c9b07a" stroke="#6b5a3a" stroke-width="2.5"/>
  <path d="M36 44 L64 60 M64 44 L36 60" stroke="#8a2b2b" stroke-width="3"/>
  <circle cx="50" cy="20" r="14" fill="#d8c08a" stroke="#6b5a3a" stroke-width="2.5"/>`,

  // ---------------------------------------------------------------- Draußen
  hay: `
  <circle cx="55" cy="56" r="40" ${SH}/>
  <circle cx="50" cy="50" r="40" fill="#d9b44a" stroke="#8a6a1c" stroke-width="3"/>
  <path d="M50 50 m-4 0 a4 4 0 1 1 8 0 a10 10 0 1 1 -18 0 a16 16 0 1 1 30 0 a22 22 0 1 1 -42 0 a28 28 0 1 1 54 0" fill="none" stroke="#a8862c" stroke-width="2.5"/>
  <path d="M18 34 l6 4 M80 30 l-5 5 M24 74 l6 -4" stroke="#f0d68a" stroke-width="2"/>`,
  trough: `
  <rect x="10" y="26" width="180" height="50" rx="6" transform="translate(5 6)" ${SH}/>
  <rect x="10" y="26" width="180" height="50" rx="6" fill="${WOOD}" stroke="${LINE}" stroke-width="3"/>
  <rect x="20" y="34" width="160" height="34" rx="3" fill="#3b6a7a"/>
  <path d="M30 46 Q50 40 70 46 T110 46 T150 46" stroke="#8fc3d0" stroke-width="2.5" fill="none" opacity="0.8"/>`,
  gravestone: `
  <path d="M30 86 V40 Q30 16 50 16 Q70 16 70 40 V86 Z" transform="translate(5 6)" ${SH}/>
  <path d="M30 86 V40 Q30 16 50 16 Q70 16 70 40 V86 Z" fill="${STONE}" stroke="${STONE_LINE}" stroke-width="3"/>
  <path d="M36 82 V42 Q36 22 50 22" stroke="#a8a196" stroke-width="3" fill="none"/>
  <path d="M50 34 V66 M40 44 H60" stroke="#5d5a54" stroke-width="4"/>
  <circle cx="62" cy="76" r="5" fill="#5a7a3a" opacity="0.8"/><circle cx="36" cy="80" r="4" fill="#5a7a3a" opacity="0.7"/>`,
  grave: `
  <rect x="16" y="14" width="68" height="172" rx="10" fill="#5a4330" stroke="#3a2a1a" stroke-width="3"/>
  <rect x="26" y="28" width="48" height="144" rx="6" fill="#1d1612"/>
  <rect x="26" y="28" width="48" height="16" rx="6" fill="#3a2a1a" opacity="0.8"/>
  ${[
    [14, 30],
    [86, 70],
    [12, 150],
    [88, 160],
  ]
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9" fill="#6b5038" stroke="#3a2a1a" stroke-width="2"/>`)
    .join('')}
  <rect x="80" y="100" width="6" height="40" rx="2" fill="#7a5530" transform="rotate(20 83 120)"/><path d="M76 136 L92 140 L88 152 L74 148 Z" fill="${IRON_LIGHT}" transform="rotate(20 83 120)"/>`,
  mine_cart: `
  <rect x="16" y="18" width="70" height="70" rx="6" transform="translate(5 6)" ${SH}/>
  <rect x="10" y="20" width="10" height="64" rx="3" fill="#1f2024"/><rect x="80" y="20" width="10" height="64" rx="3" fill="#1f2024"/>
  <rect x="16" y="14" width="68" height="72" rx="6" fill="#5d4a36" stroke="#2a2018" stroke-width="3"/>
  <rect x="16" y="14" width="68" height="72" rx="6" fill="none" stroke="${IRON}" stroke-width="5" stroke-dasharray="20 14"/>
  ${[
    [36, 36, 11],
    [58, 32, 9],
    [46, 54, 12],
    [64, 60, 9],
    [32, 66, 8],
  ]
    .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#5e5a56" stroke="#2f2c28" stroke-width="1.5"/><circle cx="${x - 2}" cy="${y - 2}" r="${r * 0.35}" fill="#c9a23a"/>`)
    .join('')}`,
  menhir: `
  <ellipse cx="56" cy="58" rx="30" ry="40" ${SH}/>
  <path d="M34 90 L28 42 Q32 8 52 6 Q72 10 74 40 L68 92 Z" fill="#7d7a73" stroke="#3d3b37" stroke-width="3"/>
  <path d="M40 84 L36 44 Q40 16 52 14" stroke="#a29e95" stroke-width="5" fill="none"/>
  <path d="M50 30 l8 10 l-8 10 l8 10" stroke="#5aa0c8" stroke-width="2.5" fill="none" opacity="0.8"/>
  <circle cx="62" cy="78" r="6" fill="#5a7a3a" opacity="0.8"/><circle cx="34" cy="70" r="4" fill="#5a7a3a" opacity="0.7"/>`,

  // ---------------------------------------------------------------- Natur
  tree_dead: `
  <ellipse cx="108" cy="110" rx="50" ry="48" fill="#000" opacity="0.18"/>
  <g stroke="#4a3626" stroke-linecap="round" fill="none">
  ${[
    [100, 100, 30, 40, 12],
    [100, 100, 170, 52, 11],
    [100, 100, 40, 160, 10],
    [100, 100, 164, 150, 11],
    [100, 100, 100, 14, 9],
    [62, 72, 30, 70, 6],
    [138, 74, 160, 30, 6],
    [66, 132, 22, 130, 5],
    [134, 128, 178, 118, 5],
    [100, 40, 120, 18, 4],
  ]
    .map(([x1, y1, x2, y2, w]) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke-width="${w}"/>`)
    .join('')}
  </g>
  <circle cx="100" cy="100" r="18" fill="#5c4532" stroke="#3a2a1c" stroke-width="3"/><circle cx="100" cy="100" r="9" fill="none" stroke="#3a2a1c" stroke-width="2"/>`,
  reeds: `
  <g stroke-linecap="round">
  ${[
    [20, 84, 28, 20],
    [32, 88, 30, 14],
    [44, 86, 52, 10],
    [56, 88, 62, 22],
    [68, 86, 80, 16],
    [80, 88, 84, 30],
    [26, 90, 14, 40],
    [62, 90, 72, 40],
  ]
    .map(([x1, y1, x2, y2], i) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${i % 2 ? '#6b8a3a' : '#8aa04a'}" stroke-width="4"/>`)
    .join('')}
  ${[
    [28, 24],
    [52, 14],
    [80, 20],
  ]
    .map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="4" ry="9" fill="#6b4626"/>`)
    .join('')}
  </g>`,

  // ---------------------------------------------------------------- Schiff und Besonderes
  mast: `
  <circle cx="55" cy="56" r="26" ${SH}/>
  <path d="M50 50 L4 6 M50 50 L96 6 M50 50 L4 94 M50 50 L96 94" stroke="#c4b08a" stroke-width="2"/>
  <circle cx="50" cy="50" r="24" fill="#7a4e2a" stroke="${LINE}" stroke-width="3"/>
  <circle cx="50" cy="50" r="16" fill="none" stroke="#5a3a1c" stroke-width="2"/><circle cx="50" cy="50" r="7" fill="#5a3a1c"/>`,
  ship_wheel: `
  <circle cx="54" cy="55" r="36" fill="#000" opacity="0.22"/>
  ${Array.from({ length: 8 }, (_, i) => {
    const a = (i * Math.PI) / 4
    return `<line x1="50" y1="50" x2="${50 + 44 * Math.cos(a)}" y2="${50 + 44 * Math.sin(a)}" stroke="#6e4524" stroke-width="5" stroke-linecap="round"/>`
  }).join('')}
  <circle cx="50" cy="50" r="30" fill="none" stroke="#8a5d34" stroke-width="7"/>
  <circle cx="50" cy="50" r="30" fill="none" stroke="${LINE}" stroke-width="1.5"/>
  <circle cx="50" cy="50" r="9" fill="#a8892e" stroke="#5a4510" stroke-width="2"/>`,
  cannon: `
  <rect x="20" y="40" width="60" height="140" rx="10" transform="translate(5 6)" ${SH}/>
  <rect x="18" y="96" width="64" height="84" rx="6" fill="${WOOD}" stroke="${LINE}" stroke-width="3"/>
  ${[110, 168].map((y) => `<rect x="10" y="${y - 8}" width="10" height="20" rx="3" fill="#1f2024"/><rect x="80" y="${y - 8}" width="10" height="20" rx="3" fill="#1f2024"/>`).join('')}
  <path d="M36 12 H64 L68 150 Q50 170 32 150 Z" fill="#26272b" stroke="#0f1012" stroke-width="3"/>
  <rect x="32" y="8" width="36" height="12" rx="4" fill="#3d3f44" stroke="#0f1012" stroke-width="2"/>
  <circle cx="50" cy="14" r="8" fill="#0a0a0c"/><path d="M42 40 V140" stroke="#4a4d52" stroke-width="3" opacity="0.7"/>`,
  hammock: `
  <path d="M30 20 Q18 100 30 180 L70 180 Q82 100 70 20 Z" transform="translate(5 6)" ${SH}/>
  <line x1="50" y1="2" x2="40" y2="20" stroke="#c4b08a" stroke-width="2"/><line x1="50" y1="2" x2="60" y2="20" stroke="#c4b08a" stroke-width="2"/>
  <line x1="50" y1="198" x2="40" y2="180" stroke="#c4b08a" stroke-width="2"/><line x1="50" y1="198" x2="60" y2="180" stroke="#c4b08a" stroke-width="2"/>
  <path d="M30 20 Q18 100 30 180 L70 180 Q82 100 70 20 Z" fill="#d9cba6" stroke="#8a7a52" stroke-width="2.5"/>
  <path d="M34 60 Q50 66 66 60 M32 100 Q50 106 68 100 M34 140 Q50 146 66 140" stroke="#b5a47a" stroke-width="2" fill="none"/>`,
  telescope: `
  <circle cx="54" cy="56" r="34" fill="#000" opacity="0.2"/>
  ${[90, 210, 330].map((a) => `<line x1="50" y1="54" x2="${50 + 38 * Math.cos((a * Math.PI) / 180)}" y2="${54 + 38 * Math.sin((a * Math.PI) / 180)}" stroke="${WOOD_DARK}" stroke-width="5" stroke-linecap="round"/>`).join('')}
  <g transform="rotate(-35 50 50)">
  <rect x="16" y="40" width="70" height="20" rx="6" fill="#b08d3a" stroke="#5a4510" stroke-width="2.5"/>
  <rect x="78" y="36" width="12" height="28" rx="3" fill="#8a6d26" stroke="#5a4510" stroke-width="2"/>
  <rect x="8" y="44" width="12" height="12" rx="3" fill="#5a4510"/>
  <path d="M30 44 V56 M50 44 V56" stroke="#5a4510" stroke-width="2"/>
  </g>`,
  magic_circle: `
  <circle cx="150" cy="150" r="140" fill="#7a4ad8" opacity="0.1"/>
  <circle cx="150" cy="150" r="128" fill="none" stroke="#b48cff" stroke-width="5" opacity="0.85"/>
  <circle cx="150" cy="150" r="112" fill="none" stroke="#b48cff" stroke-width="2.5" opacity="0.7"/>
  <polygon points="${Array.from({ length: 5 }, (_, i) => {
    const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5
    return `${150 + 108 * Math.cos(a)},${150 + 108 * Math.sin(a)}`
  }).join(' ')}" fill="none" stroke="#d8c4ff" stroke-width="3" opacity="0.8"/>
  ${Array.from({ length: 12 }, (_, i) => {
    const a = (i * Math.PI) / 6
    return `<circle cx="${150 + 120 * Math.cos(a)}" cy="${150 + 120 * Math.sin(a)}" r="5" fill="#e8dcff"/>`
  }).join('')}
  <circle cx="150" cy="150" r="20" fill="#d8c4ff" opacity="0.5"/>`,
}

/** Gegenstände dieser Datei (für Tests). */
export const MORE_ART_KEYS = Object.keys(OBJECT_ART_MORE)
