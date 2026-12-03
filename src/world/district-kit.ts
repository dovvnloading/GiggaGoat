import original from './district-kit-collision.json';
import reserve from './reserve-contact.json';

export const collision = { ...original, ...reserve };
export type DistrictModel = keyof typeof collision;
export type ReserveModel = keyof typeof reserve;

export function isReserveModel(model: DistrictModel): model is ReserveModel {
  return Object.hasOwn(reserve, model);
}

/** Layout coordinates and measured longest axis in metres before island scaling. */
export function native(model: ReserveModel, x: number, z: number, degrees = 0):
    [ReserveModel, number, number, number, number] {
  return [model, x, z, reserve[model].length, degrees];
}

const timber = new Set<ReserveModel>([
  'farm-apple-press', 'farm-harvest-basket', 'farm-hen-house', 'farm-potting-bench',
  'farm-tool-rack', 'farm-raised-bed', 'farm-beehive', 'harbor-bait-table', 'harbor-fish-drying-rack',
  'harbor-buoy-rack', 'harbor-net-frame', 'harbor-keeper-workbench', 'harbor-chart-table',
  'fair-ring-toss', 'fair-coconut-shy', 'wilds-gnawed-stump', 'wilds-map-table', 'wilds-rope-rack',
  'wilds-bird-feeder', 'wilds-summit-register', 'farm-birdhouse', 'farm-feed-trough', 'farm-scarecrow',
  'fair-skeeball', 'town-arcade-cabinet', 'harbor-semaphore',
]);
export function reserveSurface(model: ReserveModel) {
  if (model === 'wilds-trail-backpack' || model === 'fair-deckchair') return 'soft';
  if (model === 'fair-sandcastle') return 'soft';
  if (model === 'works-inspection-hatch' || model === 'wilds-belay-bollard') return 'stone';
  return timber.has(model) ? 'wood' : 'metal';
}
