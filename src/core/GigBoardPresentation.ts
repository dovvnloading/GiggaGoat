import type { GigConfig } from '../gigs';
import { HUD_SPRITES, hudSpriteImage, type HudSpriteName } from './HudSprites';

const OFFER_ICONS: Record<Exclude<GigConfig['kind'], 'mow-down'>, HudSpriteName> = {
  'hay-haul': HUD_SPRITES.hayFloor,
  'rooftop-express': HUD_SPRITES.markerHousePink,
  'demolition-contract': HUD_SPRITES.suppliesCrate,
  'escort-the-gnome': HUD_SPRITES.markerTreePine,
  'stack-up': HUD_SPRITES.suppliesCrate,
  'summit-sprint': HUD_SPRITES.mapPin,
  'splash-dive': HUD_SPRITES.launchPad,
};

// A painted grass tuft in the icon sheet's style: dark outline, two greens and a sunlit tip.
const MOW_DOWN_ICON = '<svg class="gg-board-icon gg-board-grass" viewBox="0 0 34 34" aria-hidden="true">' +
  '<path d="M5 30c2-7 3-13 1-21 4 5 6 11 7 17 0-8 1-15 5-22 1 8 1 15 0 22 2-6 5-11 10-14-3 6-4 12-4 18z" ' +
  'fill="#6fbf3e" stroke="#2f4a1c" stroke-width="2" stroke-linejoin="round"/>' +
  '<path d="M9 28c0-5-1-9-2-14M18 28c0-7 0-13 1-19M24 28c1-4 2-8 4-11" fill="none" stroke="#b7ec6c" ' +
  'stroke-width="1.6" stroke-linecap="round"/><path d="M3 31h28" stroke="#2f4a1c" stroke-width="2.4" stroke-linecap="round"/></svg>';

export function gigBoardIcon(kind: GigConfig['kind']): string {
  return kind === 'mow-down'
    ? MOW_DOWN_ICON
    : hudSpriteImage(OFFER_ICONS[kind], 'gg-board-icon');
}

export function gigBoardGoal(config: GigConfig): string {
  switch (config.kind) {
    case 'hay-haul': return 'Deliver ' + config.required + ' bales';
    case 'rooftop-express': return 'Cross ' + config.checkpoints.length + ' rooftop checkpoints';
    case 'demolition-contract': return 'Move ' + Math.round(config.requiredFraction * 100) + '% of the tower mass';
    case 'mow-down': return 'Graze ' + config.patches.length + ' grass patches';
    case 'escort-the-gnome': return 'Escort through ' + config.route.length + ' flags';
    case 'stack-up': return 'Stack ' + config.requiredLayers + ' crates';
    case 'summit-sprint': {
      const climb = config.minimumClimb > 0 ? 'Climb ' + config.minimumClimb + ' m through ' : 'Reach ';
      return climb + config.checkpoints.length + ' checkpoints' + (config.requiresBleat ? ' and bleat' : '');
    }
    case 'splash-dive': return (config.requiresFlop ? 'Flop' : 'Splash') + ' from a ' + config.minDrop + ' m drop';
  }
}
