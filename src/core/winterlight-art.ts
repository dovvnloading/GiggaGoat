import type { WinterlightQuestId } from '../gameplay/winterlight';
import { giftBox, rewardIcon } from './wonder-icons';

/** The journal, pouch and gift choice each mount a single panoramic illustration.
 * IDs are scoped so both menus can stay mounted while the player switches screens. */
export function winterSky(id: 'journal' | 'gift' | 'pouch' | 'pals', lit = true): string {
  const name = 'winter-' + id;
  const use = (part: string, x: number, y: number, scale: number) =>
    `<use href="#${name}-${part}" transform="translate(${x} ${y}) scale(${scale})"/>`;
  const stars = Array.from({ length: 84 }, (_, i) =>
    `<circle cx="${i * 137 % 710}" cy="${i * i * 43 % 105}" r="${i % 5 ? .85 : 1.65}" fill="#fff6dd" opacity="${.38 + i % 4 * .17}"/>`).join('');
  const firs = (start: number, count: number, y: number, scale: number) =>
    Array.from({ length: count }, (_, i) => use('pine', start + i * 21, y + Math.sin(i) * 8, scale * (.49 + (i * 7 % 11) / 16))).join('');
  return `<svg class="winter-sky" viewBox="0 0 710 164" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="${name}-sky" x2="0" y2="1"><stop stop-color="#211b55"/><stop offset=".52" stop-color="#5952a2"/><stop offset="1" stop-color="#e5859a"/></linearGradient>
      <radialGradient id="${name}-aura"><stop stop-color="#fff2be"/><stop offset="1" stop-color="#fcd3c4" stop-opacity="0"/></radialGradient>
      <linearGradient id="${name}-fade"><stop stop-color="#302058"/><stop offset=".42" stop-color="#302058" stop-opacity=".75"/><stop offset=".71" stop-color="#302058" stop-opacity=".04"/><stop offset="1" stop-color="#302058" stop-opacity="0"/></linearGradient>
      <g id="${name}-pine">
        <path fill="#18284f" d="M0-100Q-8-73-19-61l8-1-14 23 9-2-17 30 11-1-14 13Q0-5 32 3l-12-17 10 3-16-30 9 4-13-26 7 4Z"/>
        <path fill="#48739c" d="M0-96l-9 36 11-6-9 22 12-5-12 28 9-4-10 21-24 3 18-16-15 4 18-32-12 6 15-25-9 3Z"/>
        <path fill="#d6f2ff" d="M0-100l-14 35 9-5 4 2 2-11 9 9ZM-7-61l-15 22 13-6 5 2 2-9 13 5-12-15ZM-12-36l-16 22 15-9 8 4 6-11 12 4-11-11Z"/>
      </g>
      <g id="${name}-house">
        <path fill="#4b3469" d="M-36 0v-39L0-72l36 33V0Z"/><path fill="#863952" d="M-32 0v-35L0-64l32 29V0Z"/>
        <path fill="#40254c" d="M15-51v-22h11v37M-9 0v-22a9 9 0 0 1 18 0V0"/>
        <path d="M-42-34-3-73q3-3 6 0l39 39M15-73h12" fill="none" stroke="#c5edff" stroke-width="9" stroke-linecap="round"/>
        <circle cy="-40" r="7" fill="#ffdf84"/><path fill="#ffbd64" d="M-27-25h12v16h-12zm42 0h12v16H15Z"/>
        <path stroke="#733858" stroke-width="2" d="M-21-25v16m42-16v16m-48-9h12m30 0h12"/>
        <path d="M-32-33Q0-13 32-33" fill="none" stroke="#ffd47a" stroke-width="4" stroke-linecap="round" stroke-dasharray="1 8"/>
      </g>
    </defs>
    <rect width="710" height="164" fill="url(#${name}-sky)"/>${stars}
    <circle cx="509" cy="52" r="81" fill="url(#${name}-aura)"/><circle cx="509" cy="52" r="33" fill="#fff1bd"/>
    <path d="M0 112 282 38l78 62 79-50 67 48 83-63 121 78v51H0Z" fill="#7871b5"/>
    <path fill="#b2c9ee" d="M391 80l48-30 37 26-35-13-23 16 4-9ZM527 82l62-47 47 31-46-15-8 14-8-5Z"/>
    ${firs(160, 26, 126, .45)}
    <path d="M0 119q271-51 474-2t236-8v55H0Z" fill="#adc8f2"/>
    ${use('house', 427, 123, .64)}${use('house', 482, 135, .84)}${use('house', 541, 131, .59)}
    ${use('pine', 454, 139, .57)}${use('pine', 379, 145, .92)}
    <path d="M0 130q336 40 542-2t168 5v31H0Z" fill="#e5f6ff"/>
    ${use('pine', 590, 144, 1.19)}${use('pine', 653, 156, .96)}${use('pine', 700, 160, 1.56)}
    ${lit ? `<path d="M562 107q22 13 56-3m-51-15q24 11 44-2m-33-20q11 7 25-1" stroke="#ffcd60" stroke-width="4" stroke-dasharray="2 7" stroke-linecap="round" fill="none"/>
    <path fill="#ffdc60" stroke="#fff8c2" stroke-width="2" d="m590 9 4 12 13 1-10 8 4 13-11-8-11 8 4-13-10-8 13-1Z"/>` : ''}
    <rect width="710" height="164" fill="url(#${name}-fade)"/>
  </svg>`;
}

export function chapterArt(id: WinterlightQuestId): string {
  if (id === 'decorations') return rewardIcon('lantern-arch', 'winter-icon');
  if (id === 'presents') return giftBox('winter-icon');
  if (id === 'finale') return rewardIcon('north-star-beacon', 'winter-icon');
  return `<svg viewBox="0 0 96 96" class="winter-icon" aria-hidden="true">
    <g stroke="#52294b" stroke-width="3" stroke-linejoin="round">
      <path fill="#e99a3a" d="M29 39Q-3 30 14 12q15-9 25 21l-9 2Q13 8 19 29ZM67 39Q99 30 82 12 67 3 57 33l9 2q17-27 11-6Z"/>
      <path fill="#fbfbef" d="M26 53Q12 33 4 46q6 17 22 7M70 53q14-20 22-7-6 17-22 7"/>
      <path fill="#c5e8fb" d="M20 50a28 27 0 1 1 56 0q0 25-28 25T20 50"/>
      <path fill="#ed3a4e" d="M23 34Q29-4 60 9l20 11-8 6-18-3 13 12M23 68q25 8 50 0l4 12-10 2 3 10-16 2-3-11q-19 2-30-4Z"/>
      <path fill="#fff7df" d="M21 29q26-9 53 0l-2 11q-25-7-49 0Z"/><circle fill="#fff7df" cx="80" cy="20" r="9"/>
    </g>
    <ellipse fill="white" cx="47" cy="50" rx="24" ry="15"/>
    <path stroke="#512543" stroke-width="7" stroke-linecap="round" d="M35 48v4m25-4v4"/>
    <path d="m44 53 22 5-20 2Z" stroke="#cf5323" stroke-width="2" fill="#ffa527"/>
    <path stroke="#542c4c" stroke-width="2.5" fill="none" d="M41 62q7 6 14 0"/>
    <path stroke="#ffd977" stroke-width="3" fill="none" d="M24 74q19 6 49 0M54 88l14-2"/>
  </svg>`;
}
