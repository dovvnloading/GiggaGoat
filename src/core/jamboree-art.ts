import type { Critter, JamboreeGameId, SweetKind } from '../gameplay/jamboree';

/** Hand-drawn journal art for the Snowgoat's Jamboree, in the festival's own sticker style:
 * 96 × 96, plum ink outlines, flat fills. Every drawing is decorative; its label sits beside it. */

const INK = '#52294b';
const frame = (name: string, body: string): string =>
  `<svg viewBox="0 0 96 96" class="winter-icon jam-art jam-art-${name}" aria-hidden="true">${body}</svg>`;
const inked = (body: string, width = 3): string =>
  `<g stroke="${INK}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round">${body}</g>`;
/** Two bright eyes with a glint each. */
const eyes = (y: number, spread: number, size = 4.4, white = false): string => [-1, 1].map(side => {
  const x = 48 + side * spread;
  return (white ? `<ellipse cx="${x}" cy="${y}" rx="${size + 2.2}" ry="${size + 3}" fill="#fff"/>` : '') +
    `<ellipse cx="${x}" cy="${y}" rx="${size}" ry="${size * 1.25}" fill="#2c1838"/>` +
    `<circle cx="${x + 1.5}" cy="${y - 2}" r="${size * .36}" fill="#fff"/>`;
}).join('');
const cheeks = (y: number, spread: number, colour = '#ff8fb8'): string => [-1, 1].map(side =>
  `<ellipse cx="${48 + side * spread}" cy="${y}" rx="5" ry="3.6" fill="${colour}" opacity=".8"/>`).join('');
const scarf = (colour: string, trim: string): string => inked(
  `<path fill="${colour}" d="M23 77q25 10 50 0l3 9q-28 11-56 0Z"/>`) +
  `<path d="M24 84q24 8 48 0" fill="none" stroke="${trim}" stroke-width="2.5" stroke-linecap="round"/>`;
const star = (x: number, y: number, size: number, fill = '#ffd45a'): string => {
  const points = Array.from({ length: 10 }, (_, i) => {
    const angle = -Math.PI / 2 + i * Math.PI / 5, radius = i % 2 ? size * .45 : size;
    return `${(x + Math.cos(angle) * radius).toFixed(1)} ${(y + Math.sin(angle) * radius).toFixed(1)}`;
  }).join(' ');
  return `<polygon points="${points}" fill="${fill}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`;
};

const PORTRAITS: Readonly<Record<Critter, () => string>> = {
  plum: () => inked(
    `<path fill="#b98cff" d="M23 36 19 9l25 16ZM73 36l4-27-25 16Z"/><path fill="#ffb3dc" stroke-width="2" d="M26 29 24 17l11 8ZM70 29l2-12-11 8Z"/>
    <ellipse fill="#b98cff" cx="48" cy="52" rx="32" ry="27"/>`) +
    `<ellipse fill="#fff4e2" cx="48" cy="61" rx="13" ry="9"/>${eyes(50, 13)}${cheeks(60, 23)}
    <path fill="#ff7fb0" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round" d="M45 56h6l-3 4Z"/>
    <path fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round" d="M48 60q-3 5-7 2M48 60q3 5 7 2M17 55h9M18 62l8-2M79 55h-9M78 62l-8-2"/>
    ${star(48, 33, 7.5)}${scarf('#7a3fc4', '#ffd45a')}`,
  gumdrop: () => inked(
    `<circle fill="#74e36b" cx="31" cy="30" r="13"/><circle fill="#74e36b" cx="65" cy="30" r="13"/>
    <ellipse fill="#74e36b" cx="48" cy="55" rx="35" ry="25"/>
    <path fill="#ff5a64" d="M39 27q0-16 9-16t9 16Z"/>`) +
    `<ellipse fill="#dcffcf" cx="48" cy="64" rx="22" ry="11"/>
    <circle fill="#fff" cx="31" cy="30" r="8"/><circle fill="#fff" cx="65" cy="30" r="8"/>
    <circle fill="#2c1838" cx="32" cy="31" r="4.6"/><circle fill="#2c1838" cx="64" cy="31" r="4.6"/>
    <circle fill="#fff" cx="33.5" cy="29" r="1.7"/><circle fill="#fff" cx="65.5" cy="29" r="1.7"/>
    <path fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-dasharray=".1 4.2" d="M43 23q5-9 10 0M44 18h8"/>
    ${cheeks(58, 25, '#ffb04d')}<path fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round" d="M31 58q17 14 34 0"/>
    ${scarf('#ffe14d', '#4fc94a')}`,
  flurry: () => inked(
    `<path fill="#9fdcff" d="M23 38 9 19l21 7ZM73 38l14-19-21 7Z"/>
    <path fill="#f3fbff" d="M48 23q5-12 9-1 9-9 10 3 12-3 8 9 11 3 4 13 7 8-2 14 3 10-9 11-3 9-13 5-7 8-14 0-10 4-13-5-12-1-9-11-9-6-2-14-7-10 4-13-4-12 8-9 1-12 10-3 4-11 9 1Z"/>`) +
    `<ellipse fill="#9fdcff" cx="48" cy="57" rx="21" ry="17"/>${eyes(53, 10)}${cheeks(61, 16, '#ff9fc0')}
    <path fill="none" stroke="#3f9bdc" stroke-width="2.6" stroke-linecap="round" d="M48 29v13M42.4 32.2l11.2 6.6M53.6 32.2l-11.2 6.6"/>
    <path fill="#fff" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round" d="M42 64l2 4 2-4ZM50 64l2 4 2-4Z"/>
    <path fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round" d="M40 63q8 5 16 0"/>
    ${scarf('#4aa8e8', '#ffffff')}`,
  toffee: () => inked(
    `<path fill="#8a4a22" d="M13 62 8 47l10-1-5-15 11 2-1-15 11 7 5-15 9 11 9-11 5 15 11-7-1 15 11-2-5 15 10 1-5 15Z"/>
    <circle fill="#f0a043" cx="24" cy="43" r="7"/><circle fill="#f0a043" cx="72" cy="43" r="7"/>
    <ellipse fill="#ffe9c4" cx="48" cy="57" rx="27" ry="23"/>`) +
    `${eyes(53, 11)}${cheeks(62, 19, '#ff9d6e')}
    <ellipse fill="#3a1d12" cx="48" cy="60" rx="4.2" ry="3.2"/>
    <path fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round" d="M48 63v2q-4 4-8 1M48 65q4 4 8 1"/>
    <path fill="none" stroke="#5a2f1a" stroke-width="2.2" stroke-linecap="round" d="M30 26l2 7M48 18v8M66 26l-2 7M22 37l5 4M74 37l-5 4"/>
    ${scarf('#c9772a', '#ffe9c4')}`,
  bubbles: () => inked(
    [[14, 36, -32], [10, 52, 0], [14, 68, 32]].map(([x, y, turn]) =>
      `<ellipse fill="#45d6cf" cx="${x}" cy="${y}" rx="10" ry="4.6" transform="rotate(${turn} ${x} ${y})"/>` +
      `<ellipse fill="#45d6cf" cx="${96 - x!}" cy="${y}" rx="10" ry="4.6" transform="rotate(${-turn!} ${96 - x!} ${y})"/>`).join('') +
    `<ellipse fill="#ff86c5" cx="48" cy="52" rx="31" ry="25"/>`) +
    `<ellipse fill="#ffd3ea" cx="48" cy="65" rx="15" ry="6"/>${eyes(49, 17, 4)}${cheeks(58, 23, '#ff5fa2')}
    <path fill="none" stroke="${INK}" stroke-width="2.5" stroke-linecap="round" d="M37 58q11 9 22 0"/>
    <g fill="#ffffff" fill-opacity=".55" stroke="#2fb8b1" stroke-width="2"><circle cx="72" cy="17" r="7"/><circle cx="84" cy="29" r="4"/><circle cx="60" cy="10" r="3.4"/></g>
    <path fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" d="M69 14q2-3 5-2"/>
    ${scarf('#45d6cf', '#fff3fa')}`,
  comet: () => `<path fill="none" stroke="#ffc93f" stroke-width="5" stroke-linecap="round" d="M62 19q13-12 27-9"/>
    <path fill="none" stroke="#fff6d0" stroke-width="2" stroke-linecap="round" d="M64 23q12-9 22-7"/>` + inked(
    `<ellipse fill="#23326e" cx="14" cy="56" rx="10" ry="5.5" transform="rotate(-28 14 56)"/><ellipse fill="#23326e" cx="82" cy="56" rx="10" ry="5.5" transform="rotate(28 82 56)"/>
    <g fill="#fff7df"><circle cx="24" cy="47" r="12"/><circle cx="72" cy="47" r="12"/><circle cx="31" cy="31" r="13"/><circle cx="65" cy="31" r="13"/><circle cx="48" cy="25" r="14"/>
    <circle cx="27" cy="64" r="11"/><circle cx="69" cy="64" r="11"/></g>
    <ellipse fill="#33479a" cx="48" cy="56" rx="23" ry="21"/>`) +
    `<circle fill="#fff7df" cx="38" cy="38" r="9"/><circle fill="#fff7df" cx="58" cy="38" r="9"/><circle fill="#fff7df" cx="48" cy="34" r="10"/>
    ${eyes(54, 10, 3.4, true)}${cheeks(63, 17, '#ff9fc0')}
    <path fill="#ffb3c7" d="M45 62h6l-3 3.6Z"/>
    <path fill="none" stroke="#fff7df" stroke-width="2" stroke-linecap="round" d="M48 66q-3 3-6 1M48 66q3 3 6 1"/>
    ${star(59, 21, 8, '#ffc93f')}${scarf('#ffc93f', '#23326e')}`,
};
export function critterPortrait(id: Critter): string { return frame('critter', PORTRAITS[id]()); }
/** A critter nobody has met yet: just its outline in the snow. */
export function critterShadow(): string {
  return frame('shadow', `<ellipse fill="#2a1a4d" opacity=".55" cx="48" cy="52" rx="31" ry="27"/>
    <path fill="none" stroke="#ffe08a" stroke-width="7" stroke-linecap="round" d="M38 43q0-10 10-10t10 9q0 7-10 10v5"/><circle fill="#ffe08a" cx="48" cy="70" r="4.4"/>`);
}

/** A little gingerbread person, standing at (x, y) and `size` tall. */
const cookie = (x: number, y: number, size: number, tilt = 0): string => {
  const u = size / 60;
  return `<g transform="translate(${x} ${y}) rotate(${tilt}) scale(${u})">
    <g fill="none" stroke-linecap="round" stroke-linejoin="round"><path stroke="${INK}" stroke-width="20" d="M0-34v2M-18-18h36M0-18V6M0 6l-11 18M0 6l11 18"/>
    <path stroke="#b5713a" stroke-width="14" d="M0-34v2M-18-18h36M0-18V6M0 6l-11 18M0 6l11 18"/></g>
    <circle fill="#b5713a" cx="0" cy="-37" r="11"/><circle fill="#2c1838" cx="-4" cy="-39" r="1.9"/><circle fill="#2c1838" cx="4" cy="-39" r="1.9"/>
    <path fill="none" stroke="#2c1838" stroke-width="1.8" stroke-linecap="round" d="M-4-34q4 4 8 0"/>
    <path fill="none" stroke="#fff7ee" stroke-width="2.6" stroke-linecap="round" d="M-21-18v.1M21-18v.1M-10 21l3 2M10 21l-3 2"/>
    <circle fill="#e8505b" cx="0" cy="-12" r="2.6"/><circle fill="#63c98a" cx="0" cy="-3" r="2.6"/></g>`;
};
const GAME_ICONS: Readonly<Record<JamboreeGameId, () => string>> = {
  'cookie-bowl': () => `${cookie(62, 52, 52, 14)}${cookie(80, 60, 40, -6)}` + inked(
    `<circle fill="#f3fbff" cx="28" cy="66" r="19"/>`) +
    `<path fill="none" stroke="#b9d9ee" stroke-width="3" stroke-linecap="round" d="M20 60q7-8 16-4M21 73q8 6 17 0"/>
    <path fill="none" stroke="#fff6d0" stroke-width="3.5" stroke-linecap="round" d="M5 48h10M3 60h7M6 74h9"/>`,
  'peekaboo-presents': () => inked(`<path fill="#f4c55c" d="M14 37l40-13 5 13-40 13Z"/>`) + cookie(52, 62, 50) + inked(
    `<path fill="#c8243a" d="M22 52h52v36H22Z"/><path fill="#f4c55c" d="M43 52h10v36H43Z"/><path fill="#a01a2e" d="M18 46h60v10H18Z"/><path fill="#f4c55c" d="M43 46h10v10H43Z"/>`) +
    `${star(80, 24, 8)}${star(14, 70, 5, '#fff6d0')}`,
  'jingle-jump': () => `<path fill="none" stroke="#ffd45a" stroke-width="4.5" stroke-linecap="round" stroke-dasharray="1 9" d="M22 56q26-58 52 0"/>` + inked(
    `<path fill="#ffd45a" d="M70 44l10 14-16 1Z"/>
    <rect fill="#fff7ee" x="8" y="66" width="74" height="13" rx="6.5"/>`) +
    `<path fill="none" stroke="#e2334a" stroke-width="6" d="M20 67.5l-6 10M34 67.5l-6 10M48 67.5l-6 10M62 67.5l-6 10M76 67.5l-6 10"/>` + inked(
    `<rect fill="none" x="8" y="66" width="74" height="13" rx="6.5"/><circle fill="#ffd45a" cx="84" cy="72.5" r="8"/>`) +
    `<path fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round" d="M80 73h8M84 73v4"/>${star(48, 22, 9)}`,
  'great-cracker': () => inked(
    `<path fill="#1f8a55" d="M34 40 8 26l6 22-6 22 26-12Z"/><path fill="#c8243a" d="M62 40l26-14-6 22 6 22-26-12Z"/>
    <path fill="#e2334a" d="M32 34h17l-4 8 5 7-5 7 4 8H32Z"/><path fill="#e2334a" d="M64 34H53l4 8-5 7 5 7-4 8h11Z"/>
    <path fill="#f4c55c" d="M30 34h6v30h-6ZM60 34h6v30h-6Z"/>`) +
    `${star(50, 16, 9)}${star(26, 82, 6, '#fff6d0')}${star(74, 82, 7)}
    <path fill="none" stroke="#fff6d0" stroke-width="3" stroke-linecap="round" d="M50 30v6M40 24l3 6M60 24l-3 6"/>`,
  'sky-doodle': () => {
    const points = Array.from({ length: 5 }, (_, i) => {
      const angle = -Math.PI / 2 + i * Math.PI * 4 / 5;
      return [48 + Math.cos(angle) * 36, 50 + Math.sin(angle) * 36] as const;
    });
    return `<polygon points="${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')}" fill="none" stroke="#ffe27a" stroke-width="4" stroke-linejoin="round" stroke-dasharray="7 5"/>` +
      points.map(([x, y], i) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${i ? 6 : 8}" fill="${i ? '#f3fbff' : '#ffd45a'}" stroke="${INK}" stroke-width="2.6"/>`).join('') +
      `<circle cx="48" cy="50" r="4" fill="#bfe8ff"/>`;
  },
};
export function gameIcon(id: JamboreeGameId): string { return frame('game', GAME_ICONS[id]()); }

const SWEET_ICONS: Readonly<Record<SweetKind, () => string>> = {
  candy: () => inked(
    `<path fill="#ffd3dc" d="M30 48 8 30q-2 18 0 36ZM66 48l22-18q2 18 0 36Z"/><ellipse fill="#e2334a" cx="48" cy="48" rx="22" ry="17"/>`) +
    `<path fill="none" stroke="#fff7ee" stroke-width="5" stroke-linecap="round" d="M38 35q8 13 0 26M52 33q8 15 0 30"/>
    <path fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round" d="M14 40l8 6M14 56l8-6M82 40l-8 6M82 56l-8-6"/>`,
  cane: () => `<path fill="none" stroke="${INK}" stroke-width="19" stroke-linecap="round" d="M38 84V36q0-20 17-20t17 20"/>
    <path fill="none" stroke="#fff7ee" stroke-width="13" stroke-linecap="round" d="M38 84V36q0-20 17-20t17 20"/>
    <path fill="none" stroke="#e2334a" stroke-width="13" stroke-dasharray="9 11" d="M38 80V36q0-20 17-20t17 16"/>` + inked(
    `<path fill="#2f9a5c" d="M38 58 22 50v16ZM38 58l16-8v16Z"/><circle fill="#63c98a" cx="38" cy="58" r="4.5"/>`, 2.5),
  stocking: () => inked(
    `<path fill="#c8243a" d="M34 26h28v30l18 12q8 8 0 16-9 6-20-2L36 66q-4-4-2-10Z"/><path fill="#fff7ee" d="M29 12h38q4 0 4 5v8q0 5-4 5H29q-4 0-4-5v-8q0-5 4-5Z"/>`) +
    `<path fill="none" stroke="#fff7ee" stroke-width="3" stroke-linecap="round" d="M40 40h16M40 50h16"/>
    <path fill="#2f9a5c" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round" d="M66 70q12 2 16 12-10 6-18-4Z"/>${star(20, 62, 7)}`,
};
export function sweetIcon(kind: SweetKind): string { return frame('sweet', SWEET_ICONS[kind]()); }

/** The Jamboree's own emblem: a party star over the Snowgoat's candy poles. */
export function jamboreeEmblem(): string {
  return frame('emblem', `<path fill="none" stroke="#ffd45a" stroke-width="3" stroke-linecap="round" stroke-dasharray="1 7" d="M48 30Q30 44 14 70M48 30q18 14 34 40"/>` +
    [14, 82].map(x => `<path fill="none" stroke="${INK}" stroke-width="11" stroke-linecap="round" d="M${x} 88V66"/>
      <path fill="none" stroke="#fff7ee" stroke-width="6" stroke-linecap="round" d="M${x} 88V66"/>
      <path fill="none" stroke="#e2334a" stroke-width="6" stroke-dasharray="5 6" d="M${x} 86V66"/>`).join('') +
    cookie(48, 70, 44) + star(48, 22, 17));
}
