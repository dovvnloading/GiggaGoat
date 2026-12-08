import type { WonderRewardId } from '../gameplay/winterlight-wonders';

/* Gift art for Winterlight Wonders: painted with GPT image using the game's own icon
 * sprites as the style reference (sheets in public/assets/ui/sheets/04-06_wonders_*.png),
 * then sliced into transparent 256 px PNGs under public/assets/ui/sprites/wonders/. */

export type WonderArtId = WonderRewardId | 'gift-box' | 'wonder-pouch';

/** Site-root relative like the HUD sprites, so both / and the GitHub Pages prefix work. */
export function wonderArtUrl(id: WonderArtId): string {
  const siteRoot = new URL(import.meta.env?.DEV ? '../../' : '../', import.meta.url);
  return new URL('assets/ui/sprites/wonders/' + id + '.png', siteRoot).href;
}

function art(id: WonderArtId, className: string): string {
  return `<img class="${className}" data-sprite="wonders/${id}" src="${wonderArtUrl(id)}" alt="" aria-hidden="true" draggable="false">`;
}

/** The painted gift for a reward. */
export function rewardIcon(id: WonderRewardId, className = ''): string { return art(id, className); }

/** A wrapped present with a gold bow, for unopened gifts. */
export function giftBox(className = ''): string { return art('gift-box', className); }

/** The festive drawstring pouch that holds the goat's gifts. */
export function pouchIcon(className = ''): string { return art('wonder-pouch', className); }

const FLAKE = 'M0-7v14M-6-3.5l12 7M-6 3.5l12-7M-2-5.5 0-3.5 2-5.5M-2 5.5 0 3.5 2 5.5';
/** The festival snowflake glyph, drawn in the current text colour. */
export function wonderFlake(className = ''): string {
  return `<svg class="${className}" viewBox="-9 -9 18 18" aria-hidden="true" focusable="false"><path d="${FLAKE}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`;
}
