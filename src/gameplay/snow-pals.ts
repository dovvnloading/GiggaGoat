import type { PoiId } from '../world/types';

export const SNOW_PALS = {
  puff: { name: 'Puff', kind: 'Snowy owl', color: 0x68c8ee },
  nib: { name: 'Nib', kind: 'Cookie bear', color: 0xffa653 },
  holly: { name: 'Holly', kind: 'Christmas robin', color: 0xff5152 },
  pip: { name: 'Pip', kind: 'Skating penguin', color: 0x50e9dc },
  cocoa: { name: 'Cocoa', kind: 'Marshmallow bunny', color: 0xff9abd },
  fir: { name: 'Sprig', kind: 'Little pine elf', color: 0x65e78e },
  jingle: { name: 'Jingle', kind: 'Sleigh reindeer', color: 0xffc644 },
  peppermint: { name: 'Minty', kind: 'Candy cane fox', color: 0xf77487 },
  aurora: { name: 'Aurora', kind: 'Northern lights dragon', color: 0x62ffe2 },
  sol: { name: 'Sol', kind: 'Christmas star phoenix', color: 0xffd34d },
} as const;
export type SnowPal = keyof typeof SNOW_PALS;
export const isExtraordinary = (id: SnowPal) => id === 'aurora' || id === 'sol';
const ids = Object.keys(SNOW_PALS) as SnowPal[];

// Stable parcel addresses. Each route has one embroidered parcel with its own
// extraordinary roll, and four coin parcels. Layout changes never reset a find.
const routes: [string, PoiId, number, number, number][] = [
  ['orchard', 'hoofington', 0, .04, .22],
  ['hayride', 'hoofington', 3, .06, 3.28],
  ['pier', 'baa-ardwalk', 2, .09, .76],
  ['gantry', 'crane-yard', 1, .12, 1.43],
  ['square', 'downtown-bleatsville', 4, .05, .44],
  ['rooftops', 'downtown-bleatsville', 1, .08, 3.56],
  ['summit', 'mt-gigga', 3, .18, 5.34],
  ['pinecone', 'whispering-pines', 0, .11, 4.04],
  ['rapids', 'the-dam', 4, .14, 2.34],
  ['beacon', 'old-lighthouse', 2, .16, 1.72],
];
export const PARCELS = routes.flatMap(([route, district, special, odds, angle], routeIndex) =>
  [0, 1, 2, 3, 4].map(slot => ({
    id: route + '-' + slot, district, odds: slot === special ? odds : 0,
    angle: angle + slot * Math.PI * .4, distance: [.53, 1.18, .81, 1.47, .98][slot]!,
    wrap: (slot + routeIndex * 3) % 5,
  })));
export type Parcel = typeof PARCELS[number];
export interface ParcelSave { opened: string[]; pals: SnowPal[]; equipped?: SnowPal }
export interface ParcelPrize { id: string; coins: number; pal?: SnowPal }

export function readParcels(raw: unknown): ParcelSave | undefined {
  if (!raw || typeof raw !== 'object') return;
  const data = raw as Partial<ParcelSave>;
  if (!Array.isArray(data.opened)) return;
  const opened = PARCELS.filter(p => data.opened!.includes(p.id));
  if (!opened.length) return;
  const capacity = opened.filter(p => p.odds).length;
  const pals = Array.isArray(data.pals) ? [...new Set(data.pals)].filter(id => ids.includes(id)).slice(0, capacity) : [];
  return { opened: opened.map(p => p.id), pals, equipped: data.equipped && pals.includes(data.equipped) ? data.equipped : undefined };
}

/** Draw without replacement. An exhausted tier always falls back to the other
 * one so even the last embroidered parcel contains a new friend. */
export function unwrap(parcel: Parcel, owned: readonly SnowPal[], roll: () => number): ParcelPrize {
  const choose = <T>(pool: T[]): T => pool[Math.floor(roll() * pool.length)]!;
  if (!parcel.odds) return { id: parcel.id, coins: choose([3, 4, 5, 6, 8]) };
  const rare = roll() < parcel.odds, remaining = ids.filter(id => !owned.includes(id));
  const tier = remaining.filter(id => isExtraordinary(id) === rare);
  return { id: parcel.id, coins: 0, pal: choose(tier.length ? tier : remaining) };
}
