/**
 * Eigene Draufsicht-Grafiken für Gegenstände im Kartenbau (frei von fremden Rechten).
 *
 * Jede Grafik ist SVG-Markup in einem Rahmen von 100 × 100 je Feld (ein 2×1-Objekt also
 * 200 × 100). Keine `id`-Verweise (Verläufe/Masken), damit Grafiken beliebig oft auf einer
 * Karte stehen können: Schatten und Licht sind halbtransparente Formen.
 */

import { OBJECT_ART_MORE } from './objectArtMore'

const SH = 'fill="#000" opacity="0.28"' // Schlagschatten nach rechts unten

const tree = (leaf: string, mid: string, light: string) => `
  <ellipse cx="108" cy="110" rx="86" ry="84" ${SH}/>
  <circle cx="100" cy="100" r="84" fill="${leaf}"/>
  <circle cx="62" cy="74" r="40" fill="${mid}"/><circle cx="132" cy="70" r="38" fill="${mid}"/>
  <circle cx="70" cy="132" r="38" fill="${mid}"/><circle cx="136" cy="130" r="36" fill="${mid}"/>
  <circle cx="100" cy="100" r="40" fill="${mid}"/>
  <circle cx="56" cy="64" r="20" fill="${light}" opacity="0.7"/><circle cx="122" cy="58" r="18" fill="${light}" opacity="0.6"/>
  <circle cx="90" cy="88" r="16" fill="${light}" opacity="0.6"/><circle cx="58" cy="122" r="14" fill="${light}" opacity="0.5"/>
  <circle cx="100" cy="100" r="84" fill="none" stroke="#1f2e16" stroke-width="3" opacity="0.6"/>`

const pine = `
  <ellipse cx="108" cy="110" rx="82" ry="82" ${SH}/>
  ${[0, 45, 90, 135, 180, 225, 270, 315]
    .map((a) => `<polygon points="100,100 ${100 + 84 * Math.cos(((a - 18) * Math.PI) / 180)},${100 + 84 * Math.sin(((a - 18) * Math.PI) / 180)} ${100 + 84 * Math.cos(((a + 18) * Math.PI) / 180)},${100 + 84 * Math.sin(((a + 18) * Math.PI) / 180)}" fill="#24452b"/>`)
    .join('')}
  <circle cx="100" cy="100" r="62" fill="#2d5634"/>
  ${[22, 67, 112, 157, 202, 247, 292, 337]
    .map((a) => `<polygon points="100,100 ${100 + 64 * Math.cos(((a - 16) * Math.PI) / 180)},${100 + 64 * Math.sin(((a - 16) * Math.PI) / 180)} ${100 + 64 * Math.cos(((a + 16) * Math.PI) / 180)},${100 + 64 * Math.sin(((a + 16) * Math.PI) / 180)}" fill="#3b6b40"/>`)
    .join('')}
  <circle cx="100" cy="100" r="30" fill="#477d48"/><circle cx="92" cy="92" r="12" fill="#6a9e5e" opacity="0.7"/>`

const rock = (scale: number) => {
  const s = (v: number) => Math.round(v * scale)
  return `
  <polygon points="${s(18)},${s(42)} ${s(40)},${s(16)} ${s(74)},${s(20)} ${s(90)},${s(48)} ${s(80)},${s(82)} ${s(46)},${s(92)} ${s(16)},${s(74)}" transform="translate(${s(5)} ${s(6)})" ${SH}/>
  <polygon points="${s(18)},${s(42)} ${s(40)},${s(16)} ${s(74)},${s(20)} ${s(90)},${s(48)} ${s(80)},${s(82)} ${s(46)},${s(92)} ${s(16)},${s(74)}" fill="#7d7a73" stroke="#3d3b37" stroke-width="${2.5 * scale}"/>
  <polygon points="${s(40)},${s(16)} ${s(74)},${s(20)} ${s(62)},${s(46)} ${s(36)},${s(42)}" fill="#a29e95"/>
  <polygon points="${s(18)},${s(42)} ${s(40)},${s(16)} ${s(36)},${s(42)} ${s(30)},${s(62)}" fill="#928e86"/>
  <polygon points="${s(62)},${s(46)} ${s(90)},${s(48)} ${s(80)},${s(82)} ${s(56)},${s(70)}" fill="#66635d"/>
  <polygon points="${s(30)},${s(62)} ${s(56)},${s(70)} ${s(46)},${s(92)} ${s(16)},${s(74)}" fill="#5d5a54"/>`
}

const plankLines = (x: number, y: number, w: number, h: number, n: number) =>
  Array.from({ length: n - 1 }, (_, i) => {
    const yy = y + ((i + 1) * h) / n
    return `<line x1="${x}" y1="${yy}" x2="${x + w}" y2="${yy}" stroke="#4a2f19" stroke-width="2" opacity="0.7"/>`
  }).join('')

export const OBJECT_ART: Record<string, string> = {
  tree_oak: tree('#355a26', '#46732f', '#7fa451'),
  tree_pine: pine,
  bush: `
  <ellipse cx="54" cy="56" rx="40" ry="38" ${SH}/>
  <circle cx="50" cy="50" r="40" fill="#3c6a2c"/>
  <circle cx="34" cy="38" r="18" fill="#4f8236"/><circle cx="64" cy="36" r="17" fill="#4f8236"/>
  <circle cx="36" cy="64" r="17" fill="#4f8236"/><circle cx="64" cy="62" r="18" fill="#4f8236"/>
  <circle cx="30" cy="32" r="8" fill="#86b05a" opacity="0.8"/><circle cx="58" cy="30" r="7" fill="#86b05a" opacity="0.7"/>
  <circle cx="70" cy="58" r="4" fill="#c0463a"/><circle cx="40" cy="66" r="4" fill="#c0463a"/><circle cx="52" cy="46" r="3.5" fill="#c0463a"/>`,
  rock_small: rock(1),
  rock_large: rock(2),
  stalagmite: `
  <ellipse cx="56" cy="58" rx="36" ry="34" ${SH}/>
  <circle cx="50" cy="50" r="36" fill="#5e5850" stroke="#2f2b27" stroke-width="2.5"/>
  <circle cx="50" cy="50" r="26" fill="#746c62"/><circle cx="50" cy="50" r="16" fill="#8d857a"/>
  <circle cx="50" cy="50" r="7" fill="#b3aa9c"/><circle cx="44" cy="44" r="3" fill="#ddd3c2"/>`,
  mushrooms: `
  <circle cx="34" cy="40" r="16" ${SH}/><circle cx="66" cy="64" r="12" ${SH}/><circle cx="62" cy="30" r="9" ${SH}/>
  <circle cx="30" cy="36" r="16" fill="#8a3fa0"/><circle cx="30" cy="36" r="16" fill="none" stroke="#3f1a4a" stroke-width="2"/>
  <circle cx="24" cy="30" r="3" fill="#e9d6f0"/><circle cx="36" cy="40" r="2.5" fill="#e9d6f0"/><circle cx="30" cy="26" r="2" fill="#e9d6f0"/>
  <circle cx="62" cy="60" r="12" fill="#3fa08a"/><circle cx="62" cy="60" r="12" fill="none" stroke="#1a4a3f" stroke-width="2"/>
  <circle cx="58" cy="56" r="2.5" fill="#d6f0e9"/><circle cx="58" cy="26" r="9" fill="#c87a2e"/><circle cx="56" cy="24" r="2" fill="#f5dfc0"/>`,
  log: `
  <rect x="12" y="34" width="180" height="38" rx="18" transform="translate(5 6)" ${SH}/>
  <rect x="12" y="32" width="176" height="36" rx="18" fill="#6b4626" stroke="#3a2412" stroke-width="2.5"/>
  <path d="M30 42 Q100 36 170 44 M26 56 Q100 62 174 54" stroke="#4a2f19" stroke-width="2" fill="none" opacity="0.7"/>
  <ellipse cx="176" cy="50" rx="12" ry="17" fill="#b88a55" stroke="#3a2412" stroke-width="2"/>
  <ellipse cx="176" cy="50" rx="6" ry="9" fill="none" stroke="#7a5530" stroke-width="1.5"/>
  <circle cx="80" cy="48" r="5" fill="#4a2f19"/>`,
  barrel: `
  <circle cx="55" cy="56" r="36" ${SH}/>
  <circle cx="50" cy="50" r="36" fill="#7a4e2a" stroke="#2b2b2e" stroke-width="5"/>
  <circle cx="50" cy="50" r="26" fill="#8c5d33" stroke="#2b2b2e" stroke-width="3"/>
  <line x1="24" y1="50" x2="76" y2="50" stroke="#5b3a1e" stroke-width="2"/><line x1="26" y1="40" x2="74" y2="40" stroke="#5b3a1e" stroke-width="1.5"/>
  <line x1="26" y1="60" x2="74" y2="60" stroke="#5b3a1e" stroke-width="1.5"/>
  <circle cx="50" cy="50" r="4" fill="#3a2412"/><path d="M28 30 A30 30 0 0 1 52 20" stroke="#c99a62" stroke-width="3" fill="none" opacity="0.6"/>`,
  crate: `
  <rect x="16" y="16" width="70" height="70" transform="translate(5 6)" ${SH}/>
  <rect x="14" y="14" width="72" height="72" fill="#9c7240" stroke="#3e2812" stroke-width="3"/>
  <rect x="20" y="20" width="60" height="60" fill="none" stroke="#6b4b26" stroke-width="3"/>
  <line x1="20" y1="20" x2="80" y2="80" stroke="#6b4b26" stroke-width="7"/>
  <line x1="20" y1="20" x2="80" y2="80" stroke="#b58852" stroke-width="3"/>
  ${plankLines(14, 14, 72, 72, 4)}`,
  chest: `
  <rect x="16" y="26" width="70" height="52" rx="5" transform="translate(5 6)" ${SH}/>
  <rect x="14" y="24" width="72" height="52" rx="5" fill="#7a4a22" stroke="#2e1a0a" stroke-width="3"/>
  <rect x="14" y="24" width="72" height="24" rx="5" fill="#8f5a2c"/>
  <rect x="24" y="24" width="7" height="52" fill="#c9a23a"/><rect x="69" y="24" width="7" height="52" fill="#c9a23a"/>
  <rect x="43" y="42" width="14" height="14" rx="2" fill="#e2c35a" stroke="#6b5518" stroke-width="2"/>
  <circle cx="50" cy="50" r="2.5" fill="#3a2a08"/>`,
  table_round: `
  <circle cx="55" cy="56" r="38" ${SH}/>
  <circle cx="50" cy="50" r="38" fill="#8a5d34" stroke="#3a2412" stroke-width="3"/>
  <circle cx="50" cy="50" r="30" fill="none" stroke="#6b4626" stroke-width="1.5" opacity="0.7"/>
  <path d="M24 34 Q50 26 76 36" stroke="#b07c48" stroke-width="3" fill="none" opacity="0.5"/>
  <circle cx="40" cy="44" r="6" fill="#d8d2c4" stroke="#6b665c" stroke-width="1.5"/><rect x="56" y="52" width="8" height="10" rx="2" fill="#c9a23a"/>`,
  table_long: `
  <rect x="10" y="22" width="180" height="56" rx="4" transform="translate(5 6)" ${SH}/>
  <rect x="10" y="22" width="180" height="56" rx="4" fill="#8a5d34" stroke="#3a2412" stroke-width="3"/>
  ${plankLines(10, 22, 180, 56, 3)}
  <circle cx="50" cy="44" r="7" fill="#d8d2c4" stroke="#6b665c" stroke-width="1.5"/><circle cx="110" cy="56" r="7" fill="#d8d2c4" stroke="#6b665c" stroke-width="1.5"/>
  <rect x="146" y="38" width="10" height="13" rx="2" fill="#c9a23a"/><rect x="80" y="34" width="22" height="8" rx="3" fill="#a3542f"/>`,
  chair: `
  <rect x="26" y="28" width="48" height="46" rx="4" transform="translate(4 5)" ${SH}/>
  <rect x="26" y="30" width="48" height="44" rx="4" fill="#8f6238" stroke="#3a2412" stroke-width="2.5"/>
  <rect x="24" y="22" width="52" height="12" rx="3" fill="#6e4726" stroke="#3a2412" stroke-width="2.5"/>`,
  bench: `
  <rect x="12" y="34" width="176" height="30" rx="3" transform="translate(4 5)" ${SH}/>
  <rect x="12" y="34" width="176" height="30" rx="3" fill="#8f6238" stroke="#3a2412" stroke-width="2.5"/>
  ${plankLines(12, 34, 176, 30, 2)}`,
  bed: `
  <rect x="12" y="10" width="76" height="182" rx="5" transform="translate(5 6)" ${SH}/>
  <rect x="12" y="10" width="76" height="182" rx="5" fill="#6b4626" stroke="#2e1a0a" stroke-width="3"/>
  <rect x="18" y="16" width="64" height="170" rx="3" fill="#d9d1bd"/>
  <rect x="24" y="22" width="52" height="30" rx="8" fill="#f1ece0" stroke="#b9b09a" stroke-width="2"/>
  <rect x="18" y="70" width="64" height="116" rx="3" fill="#3d5a8a"/>
  <path d="M18 92 H82 M18 120 H82 M18 148 H82" stroke="#2c4268" stroke-width="2"/>
  <path d="M18 70 H82" stroke="#e8e2d2" stroke-width="5"/>`,
  shelf: `
  <rect x="8" y="26" width="184" height="48" transform="translate(4 5)" ${SH}/>
  <rect x="8" y="26" width="184" height="48" fill="#5f3d20" stroke="#2e1a0a" stroke-width="3"/>
  ${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
    .map((i) => `<rect x="${16 + i * 16}" y="32" width="12" height="36" rx="1.5" fill="${['#8a2b2b', '#2b5a8a', '#4a7a3a', '#c9a23a', '#6b3a7a', '#8a5d34'][i % 6]}" opacity="0.95"/>`)
    .join('')}`,
  counter: `
  <rect x="8" y="24" width="284" height="52" rx="4" transform="translate(5 6)" ${SH}/>
  <rect x="8" y="24" width="284" height="52" rx="4" fill="#6e4524" stroke="#2e1a0a" stroke-width="3"/>
  <rect x="8" y="24" width="284" height="14" rx="4" fill="#9a6a3a"/>
  <circle cx="60" cy="54" r="8" fill="#c9a23a" stroke="#6b5518" stroke-width="2"/><circle cx="84" cy="56" r="8" fill="#c9a23a" stroke="#6b5518" stroke-width="2"/>
  <rect x="150" y="44" width="30" height="20" rx="3" fill="#d8d2c4" stroke="#6b665c" stroke-width="1.5"/>
  <circle cx="240" cy="52" r="10" fill="#7a4e2a" stroke="#2b2b2e" stroke-width="3"/>`,
  fireplace: `
  <rect x="10" y="8" width="180" height="70" transform="translate(4 5)" ${SH}/>
  <rect x="10" y="8" width="180" height="70" fill="#6f6a62" stroke="#2f2c28" stroke-width="3"/>
  <path d="M10 30 H190 M10 54 H190 M50 8 V30 M110 8 V30 M170 8 V30 M30 30 V54 M90 30 V54 M150 30 V54 M60 54 V78 M130 54 V78" stroke="#4a4640" stroke-width="2"/>
  <rect x="50" y="36" width="100" height="56" rx="4" fill="#1d1714"/>
  <ellipse cx="100" cy="70" rx="38" ry="16" fill="#d8641e"/><ellipse cx="100" cy="68" rx="24" ry="10" fill="#f5a524"/><ellipse cx="100" cy="66" rx="10" ry="5" fill="#ffe08a"/>`,
  campfire: `
  <circle cx="50" cy="50" r="40" fill="#5a524a" opacity="0.4"/>
  ${[0, 45, 90, 135, 180, 225, 270, 315]
    .map((a) => `<circle cx="${50 + 34 * Math.cos((a * Math.PI) / 180)}" cy="${50 + 34 * Math.sin((a * Math.PI) / 180)}" r="8" fill="#7f7a72" stroke="#3a3632" stroke-width="2"/>`)
    .join('')}
  <rect x="26" y="45" width="48" height="10" rx="4" fill="#5b3a1e" transform="rotate(35 50 50)"/>
  <rect x="26" y="45" width="48" height="10" rx="4" fill="#6b4626" transform="rotate(-35 50 50)"/>
  <circle cx="50" cy="50" r="18" fill="#e0601c" opacity="0.9"/><circle cx="50" cy="50" r="11" fill="#f7a21b"/><circle cx="50" cy="50" r="5" fill="#ffe38a"/>`,
  altar: `
  <rect x="20" y="16" width="160" height="68" rx="3" transform="translate(5 6)" ${SH}/>
  <rect x="20" y="16" width="160" height="68" rx="3" fill="#a8a196" stroke="#4a4640" stroke-width="3"/>
  <rect x="30" y="24" width="140" height="52" fill="none" stroke="#7f786e" stroke-width="2"/>
  <rect x="60" y="20" width="80" height="60" fill="#6b1f24" opacity="0.85"/>
  <circle cx="100" cy="50" r="12" fill="none" stroke="#d6b34a" stroke-width="3"/>
  <circle cx="40" cy="34" r="5" fill="#f3e9c8"/><circle cx="160" cy="34" r="5" fill="#f3e9c8"/>
  <circle cx="40" cy="34" r="2" fill="#ffb347"/><circle cx="160" cy="34" r="2" fill="#ffb347"/>`,
  throne: `
  <rect x="18" y="14" width="64" height="74" rx="5" transform="translate(5 6)" ${SH}/>
  <rect x="18" y="14" width="64" height="74" rx="5" fill="#7a5a1e" stroke="#3a2a08" stroke-width="3"/>
  <rect x="16" y="10" width="68" height="22" rx="5" fill="#c9a23a" stroke="#6b5518" stroke-width="2.5"/>
  <rect x="28" y="36" width="44" height="44" rx="4" fill="#8a1f2a"/>
  <rect x="18" y="34" width="10" height="50" rx="3" fill="#a5842c"/><rect x="72" y="34" width="10" height="50" rx="3" fill="#a5842c"/>
  <circle cx="50" cy="21" r="5" fill="#3aa0c9"/>`,
  statue: `
  <rect x="14" y="14" width="72" height="72" transform="translate(5 6)" ${SH}/>
  <rect x="14" y="14" width="72" height="72" fill="#8e8880" stroke="#3d3a35" stroke-width="3"/>
  <rect x="22" y="22" width="56" height="56" fill="#a49e95"/>
  <ellipse cx="50" cy="56" rx="20" ry="16" fill="#c2bcb2"/><circle cx="50" cy="38" r="11" fill="#d3cdc3" stroke="#7d776e" stroke-width="1.5"/>
  <rect x="26" y="50" width="10" height="20" rx="4" fill="#b8b2a8"/><rect x="64" y="50" width="10" height="20" rx="4" fill="#b8b2a8"/>`,
  pillar: `
  <circle cx="55" cy="56" r="36" ${SH}/>
  <rect x="12" y="12" width="76" height="76" fill="#87817a" stroke="#3a3632" stroke-width="2.5"/>
  <circle cx="50" cy="50" r="30" fill="#b1aba1" stroke="#5d5852" stroke-width="2.5"/>
  ${Array.from({ length: 12 }, (_, i) => `<line x1="50" y1="50" x2="${50 + 30 * Math.cos((i * Math.PI) / 6)}" y2="${50 + 30 * Math.sin((i * Math.PI) / 6)}" stroke="#958f86" stroke-width="1.5"/>`).join('')}
  <circle cx="50" cy="50" r="14" fill="#c7c1b7"/><path d="M28 36 A26 26 0 0 1 48 24" stroke="#e4dfd6" stroke-width="3" fill="none"/>`,
  well: `
  <circle cx="106" cy="108" r="80" ${SH}/>
  <circle cx="100" cy="100" r="78" fill="#7a746b" stroke="#35322e" stroke-width="3"/>
  ${Array.from({ length: 16 }, (_, i) => `<line x1="${100 + 52 * Math.cos((i * Math.PI) / 8)}" y1="${100 + 52 * Math.sin((i * Math.PI) / 8)}" x2="${100 + 78 * Math.cos((i * Math.PI) / 8)}" y2="${100 + 78 * Math.sin((i * Math.PI) / 8)}" stroke="#4d4944" stroke-width="2.5"/>`).join('')}
  <circle cx="100" cy="100" r="52" fill="#13202b" stroke="#35322e" stroke-width="3"/>
  <circle cx="100" cy="100" r="40" fill="#1d3a4e"/><path d="M76 90 Q100 80 124 92" stroke="#4d7a96" stroke-width="3" fill="none" opacity="0.6"/>
  <rect x="18" y="94" width="164" height="12" rx="3" fill="#6b4626" stroke="#2e1a0a" stroke-width="2"/>
  <rect x="92" y="88" width="16" height="24" rx="3" fill="#8a5d34" stroke="#2e1a0a" stroke-width="2"/>`,
  stairs_down: `
  <rect x="6" y="6" width="88" height="188" fill="#3a3632" stroke="#1d1b18" stroke-width="3"/>
  ${Array.from({ length: 8 }, (_, i) => `<rect x="10" y="${10 + i * 22.5}" width="80" height="20" fill="rgb(${150 - i * 14},${144 - i * 14},${134 - i * 13})"/>`).join('')}
  <path d="M50 120 L36 100 M50 120 L64 100 M50 120 V60" stroke="#f2e6c8" stroke-width="5" fill="none" stroke-linecap="round" opacity="0.8"/>`,
  stairs_up: `
  <rect x="6" y="6" width="88" height="188" fill="#3a3632" stroke="#1d1b18" stroke-width="3"/>
  ${Array.from({ length: 8 }, (_, i) => `<rect x="10" y="${10 + i * 22.5}" width="80" height="20" fill="rgb(${52 + i * 14},${50 + i * 14},${46 + i * 13})"/>`).join('')}
  <path d="M50 60 L36 80 M50 60 L64 80 M50 60 V120" stroke="#f2e6c8" stroke-width="5" fill="none" stroke-linecap="round" opacity="0.8"/>`,
  ladder: `
  <rect x="26" y="6" width="8" height="88" fill="#7a5530" stroke="#3a2412" stroke-width="1.5"/>
  <rect x="66" y="6" width="8" height="88" fill="#7a5530" stroke="#3a2412" stroke-width="1.5"/>
  ${[16, 34, 52, 70, 88].map((y) => `<rect x="30" y="${y - 3}" width="40" height="6" fill="#9a6e40" stroke="#3a2412" stroke-width="1"/>`).join('')}`,
  trapdoor: `
  <rect x="14" y="14" width="72" height="72" fill="#5f3d20" stroke="#24160a" stroke-width="3"/>
  ${plankLines(14, 14, 72, 72, 4)}
  <rect x="14" y="30" width="72" height="6" fill="#3d3d40"/><rect x="14" y="64" width="72" height="6" fill="#3d3d40"/>
  <circle cx="72" cy="50" r="6" fill="none" stroke="#8a8a90" stroke-width="3"/>`,
  tent: `
  <rect x="22" y="14" width="168" height="176" rx="6" transform="translate(6 7)" ${SH}/>
  <polygon points="20,18 100,10 100,190 20,182" fill="#c2ae80" stroke="#4a3e22" stroke-width="3"/>
  <polygon points="100,10 180,18 180,182 100,190" fill="#9c8a5e" stroke="#4a3e22" stroke-width="3"/>
  ${[50, 90, 130, 160].map((y) => `<line x1="22" y1="${y}" x2="178" y2="${y}" stroke="#7d6c44" stroke-width="2" opacity="0.6"/>`).join('')}
  <line x1="100" y1="10" x2="100" y2="190" stroke="#4a3e22" stroke-width="4"/>
  <polygon points="78,190 100,150 122,190" fill="#2e2618"/>
  <circle cx="100" cy="10" r="5" fill="#5b4a2a"/><circle cx="100" cy="190" r="5" fill="#5b4a2a"/>
  <path d="M20 18 L4 4 M180 18 L196 4 M20 182 L4 196 M180 182 L196 196" stroke="#5b4a2a" stroke-width="2"/>`,
  wagon: `
  <rect x="20" y="30" width="160" height="236" rx="6" transform="translate(6 7)" ${SH}/>
  <rect x="6" y="60" width="18" height="50" rx="5" fill="#2e2a26"/><rect x="176" y="60" width="18" height="50" rx="5" fill="#2e2a26"/>
  <rect x="6" y="200" width="18" height="50" rx="5" fill="#2e2a26"/><rect x="176" y="200" width="18" height="50" rx="5" fill="#2e2a26"/>
  <rect x="24" y="30" width="152" height="236" rx="6" fill="#d9cfb4" stroke="#5b4a2a" stroke-width="3"/>
  ${[70, 120, 170, 220].map((y) => `<line x1="24" y1="${y}" x2="176" y2="${y}" stroke="#a89c7c" stroke-width="5"/>`).join('')}
  <rect x="90" y="266" width="20" height="30" fill="#6b4626"/><rect x="60" y="286" width="80" height="8" fill="#6b4626"/>`,
  bones: `
  <rect x="22" y="44" width="56" height="8" rx="4" fill="#e6dcc4" transform="rotate(25 50 48)"/>
  <circle cx="26" cy="36" r="5" fill="#e6dcc4"/><circle cx="72" cy="58" r="5" fill="#e6dcc4"/>
  <rect x="30" y="58" width="40" height="7" rx="3.5" fill="#d6ccb4" transform="rotate(-30 50 62)"/>
  <ellipse cx="66" cy="30" rx="13" ry="11" fill="#ece3cc" stroke="#8a7f66" stroke-width="1.5"/>
  <circle cx="61" cy="28" r="3" fill="#3a3326"/><circle cx="71" cy="28" r="3" fill="#3a3326"/>
  <path d="M28 74 Q40 70 52 76" stroke="#d6ccb4" stroke-width="5" fill="none" stroke-linecap="round"/>`,
  web: `
  <g stroke="#e8e8ee" stroke-width="1.6" fill="none" opacity="0.85">
  ${Array.from({ length: 8 }, (_, i) => `<line x1="50" y1="50" x2="${50 + 50 * Math.cos((i * Math.PI) / 4)}" y2="${50 + 50 * Math.sin((i * Math.PI) / 4)}"/>`).join('')}
  ${[12, 22, 32, 42]
    .map((r) => `<polygon points="${Array.from({ length: 8 }, (_, i) => `${50 + r * Math.cos((i * Math.PI) / 4)},${50 + r * Math.sin((i * Math.PI) / 4)}`).join(' ')}"/>`)
    .join('')}
  </g>`,
  trap: `
  <rect x="14" y="14" width="72" height="72" fill="#6f2a2a" opacity="0.35" stroke="#c94a4a" stroke-width="3" stroke-dasharray="8 6"/>
  <polygon points="50,24 76,70 24,70" fill="none" stroke="#ffcf5a" stroke-width="5" stroke-linejoin="round"/>
  <rect x="47" y="38" width="6" height="18" rx="2" fill="#ffcf5a"/><circle cx="50" cy="62" r="3.5" fill="#ffcf5a"/>`,
  candelabra: `
  <circle cx="52" cy="54" r="22" ${SH}/>
  <circle cx="50" cy="50" r="22" fill="#a8892e" stroke="#5a4510" stroke-width="2"/>
  ${[0, 120, 240].map((a) => `<circle cx="${50 + 14 * Math.cos((a * Math.PI) / 180)}" cy="${50 + 14 * Math.sin((a * Math.PI) / 180)}" r="6" fill="#f3e9c8"/><circle cx="${50 + 14 * Math.cos((a * Math.PI) / 180)}" cy="${50 + 14 * Math.sin((a * Math.PI) / 180)}" r="2.5" fill="#ffb347"/>`).join('')}
  <circle cx="50" cy="50" r="40" fill="#ffd27a" opacity="0.12"/>`,
  sarcophagus: `
  <rect x="16" y="10" width="70" height="182" rx="10" transform="translate(5 6)" ${SH}/>
  <rect x="14" y="8" width="72" height="184" rx="10" fill="#8f897f" stroke="#3a3632" stroke-width="3"/>
  <rect x="24" y="18" width="52" height="164" rx="8" fill="#a8a196"/>
  <ellipse cx="50" cy="48" rx="15" ry="18" fill="#bdb6aa" stroke="#7d776e" stroke-width="1.5"/>
  <rect x="34" y="70" width="32" height="96" rx="12" fill="#b4ada1" stroke="#7d776e" stroke-width="1.5"/>
  <line x1="50" y1="80" x2="50" y2="150" stroke="#8a8378" stroke-width="2"/><line x1="40" y1="100" x2="60" y2="100" stroke="#8a8378" stroke-width="2"/>`,
  rubble_pile: `
  ${[
    [30, 34, 16],
    [62, 28, 13],
    [48, 58, 18],
    [24, 68, 11],
    [74, 62, 12],
    [56, 82, 9],
  ]
    .map(([x, y, r]) => `<circle cx="${x + 3}" cy="${y + 4}" r="${r}" ${SH}/><circle cx="${x}" cy="${y}" r="${r}" fill="#8a847b" stroke="#3d3a35" stroke-width="2"/><circle cx="${x - r * 0.3}" cy="${y - r * 0.3}" r="${r * 0.4}" fill="#aaa49a"/>`)
    .join('')}`,
  fence: `
  <rect x="2" y="44" width="96" height="6" fill="#6b4626" stroke="#2e1a0a" stroke-width="1.5"/>
  <rect x="2" y="54" width="96" height="6" fill="#6b4626" stroke="#2e1a0a" stroke-width="1.5"/>
  <rect x="8" y="38" width="12" height="26" rx="2" fill="#8a5d34" stroke="#2e1a0a" stroke-width="2"/>
  <rect x="80" y="38" width="12" height="26" rx="2" fill="#8a5d34" stroke="#2e1a0a" stroke-width="2"/>`,
  boat: `
  <path d="M100 8 C160 60 166 220 140 292 L60 292 C34 220 40 60 100 8 Z" transform="translate(6 7)" ${SH}/>
  <path d="M100 8 C160 60 166 220 140 292 L60 292 C34 220 40 60 100 8 Z" fill="#7a4e2a" stroke="#2e1a0a" stroke-width="3"/>
  <path d="M100 26 C146 74 150 214 130 280 L70 280 C50 214 54 74 100 26 Z" fill="#9a6a3a"/>
  ${[90, 150, 210].map((y) => `<rect x="56" y="${y}" width="88" height="12" fill="#6b4626"/>`).join('')}`,
  bridge: `
  <rect x="8" y="0" width="184" height="100" fill="#7a5530" stroke="#2e1a0a" stroke-width="3"/>
  ${Array.from({ length: 9 }, (_, i) => `<line x1="${8 + (i + 1) * 18.4}" y1="0" x2="${8 + (i + 1) * 18.4}" y2="100" stroke="#4a2f19" stroke-width="2.5"/>`).join('')}
  <rect x="2" y="0" width="12" height="100" fill="#5a3a1c" stroke="#2e1a0a" stroke-width="2"/><rect x="186" y="0" width="12" height="100" fill="#5a3a1c" stroke="#2e1a0a" stroke-width="2"/>`,
  ...OBJECT_ART_MORE,
}
