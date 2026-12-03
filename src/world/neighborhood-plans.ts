import { native } from './district-kit';
import type { DistrictModel } from './district-sets';
import type { PoiId, PropDescriptor } from './types';

type KitItem = readonly [model: DistrictModel, x: number, z: number, length: number, degrees?: number,
  mount?: { model: DistrictModel; height: number }];
// Each shop, work yard or camp faces local +Z. Leave the middle of the front apron open.
export const COURTS = {
  greengrocer: [['produceStall', -2, -1, 4.4], native('farm-apple-press', 2.7, -.8, -12),
    native('farm-harvest-basket', 2.9, .65)],
  allotment: [native('farm-beehive', -3.8, -2, 12), native('farm-raised-bed', -.8, -2),
    native('farm-cold-frame', 2.8, -1.8), native('farm-hose-reel', 3.4, 1)],
  cafeTerrace: [native('town-espresso-cart', -2.6, -1.5), ['parasol', 2.5, -2.25, 3.5],
    native('town-cafe-table', 2.5, -.2), native('town-cafe-chair', 1.5, .15, 88),
    native('town-cafe-chair', 3.5, -.25, -85)],
  flowerMarket: [['market', -2.7, -1.5, 4.5], native('town-florist-trolley', 2.6, -1.3),
    native('farm-watering-can', 3.8, .65, 25)],
  boatHire: [['shoreOffice', -2.6, -1.2, 5.6], ['canoe', 2.5, -.8, 5.3, 10],
    native('fair-coin-telescope', 4.4, 1.8, 95)],
  beachClub: [['sandShelter', -2, -1.6, 4.8], native('fair-lifeguard-chair', 3.4, -1.9, -12),
    native('fair-deckchair', 2.7, 1.1, 22)],
  chipStand: [['snack', 0, -2, 6.3], native('fair-popcorn-trolley', -3.8, 1.3, 20),
    ['picnicBench', 3.7, 1.7, 2.7, 100]],
  pierGames: [native('fair-coconut-shy', -2.8, -2), native('fair-ring-toss', .3, -2),
    native('fair-strength-tester', 3.5, -1.7), native('fair-ticket-dispenser', -4.4, 1.5, 24)],
  boatRepair: [['skiff', -2.1, -1, 5.8, 14], native('harbor-keeper-workbench', 2.9, -1.8),
    native('harbor-capstan-winch', 3.5, 1.25)],
  fishMarket: [['market', -2.1, -1.6, 4.6], native('harbor-net-frame', 2.6, -1.6),
    native('harbor-lobster-pot', 2.9, 1.4, 16)],
  craneDepot: [['truck', -2.4, 0, 6.6, 5], native('works-road-compactor', 2.7, -2.3),
    native('works-wheel-chocks', 2.5, .9)],
  loadingBay: [['loader', -2.4, -.9, 5.8, 16], ['timber', 2.5, -1.5, 5, 5],
    native('works-lifting-spreader', 2.5, 1.7)],
  aggregate: [['oreBin', -2.4, -1, 4.1], ['conveyor', 2.2, -1.2, 5.9, 80],
    native('works-survey-tripod', 4.4, 1.8, -18)],
  pumpHouse: [['mill', -2.4, -1.4, 6.5], native('works-pump-skid', 2.7, -1.5, 90),
    native('works-dam-gauge', 3.4, 1.2)],
  pipeStores: [['pipeStock', -3.9, -.95, 4.1], native('works-stoplog-rack', .4, -1.1),
    native('works-pipe-valve', 4.15, -.9)],
  rangerCamp: [['openTent', -2.2, -1.7, 5.2, 170], native('wilds-camp-stove', 2.2, 1.3),
    native('wilds-folding-chair', 3.4, -.6, -30)],
  bunkhouse: [['expedition', -2.2, -1.7, 4.5], ['campCot', 2.4, -.8, 2.4, -15],
    native('wilds-trail-backpack', 3.1, .9)],
  sawyers: [native('wilds-ranger-cabinet', -2.4, -1.7), ['logs', 2.1, -1.7, 4.6],
    native('wilds-gnawed-stump', 2.1, 1.6)],
  picnic: [['picnicBench', -2.8, -.6, 3, 16], ['picnicBench', 2.8, -.6, 3, -16],
    native('wilds-boot-brush', 4.3, 1.8)],
  chartRoom: [native('harbor-chart-table', -2, -1.3), native('harbor-weather-station', 2.4, -2),
    native('harbor-wheel-pedestal', 3.3, .8)],
} as const satisfies Record<string, readonly KitItem[]>;

// Fixtures use the same curb-facing local coordinates as the lot they belong to.
// Address-specific layouts keep the front walk open and distinguish repeat shop types.
export const ADDRESS_FIXTURES: Readonly<Record<string, readonly KitItem[]>> = {
  'orchard-5': [native('farm-scarecrow', -2.8, -4.45), native('farm-garden-cloche', 1.5, -4.1)],
  'orchard-12': [native('farm-feed-trough', -3.4, 2.3, 12)],
  'mill-4': [native('farm-hand-pump', -4.5, 1.7), native('town-clothesline', 1, -4.4)],
  'clover-5': [native('farm-birdhouse', -4.4, 1.5)],
  'market-2': [native('town-bus-shelter', -2.8, 2.5),
    [...native('town-shop-clock', -4.675, 2.84), { model: 'town-bus-shelter', height: 1.38 }],
    native('town-parking-meter', 3.9, 3.25)],
  'arcade-2': [native('town-arcade-cabinet', 3.6, -4.15), native('fair-claw-cabinet', 1.4, -4.15)],
  'parade-1': [[...native('town-roof-turbine', -2.6, .06), { model: 'shoreOffice', height: 2.987 }]],
  'parade-2': [native('fair-sandcastle', -3.8, 2.6, 14)],
  'parade-3': [native('fair-duck-pond', 3.75, -1.45, -12)],
  'parade-8': [native('fair-skeeball', 3.65, 2.25), native('fair-ticket-turnstile', -2.2, 3.3)],
  'parade-10': [native('fair-prize-plinth', 3.5, -3.4)],
  'landing-1': [native('harbor-hinged-gangway', 2.8, -4.15, 90), ['pallet', 2.8, 3.4, 1.5],
    [...native('harbor-diving-helmet', 2.8, 3.4), { model: 'pallet', height: .225 }],
    native('harbor-storm-hatch', 4.65, -1.65)],
  'landing-4': [native('harbor-tide-gauge', -4.85, 2.4)],
  'landing-5': [native('harbor-foghorn-compressor', -3.6, 1.65), native('harbor-semaphore', 3.3, -4.3)],
  'foresters-1': [native('wilds-trail-camera', -4.4, 1.1), native('wilds-trail-gong', 4.15, -4.55)],
  'foresters-3': [native('wilds-rescue-stretcher', -4.15, 2.1, 10), native('wilds-belay-bollard', 3.9, -3.3)],
  'reservoir-1': [native('works-inspection-hatch', 3.5, -3.95)],
  'reservoir-2': [native('wilds-river-gauge', -4.4, 2.6)],
};

export type Lot = keyof typeof COURTS | 'home' | 'playYard' | 'freight' | NonNullable<PropDescriptor['shopStyle']>;
type Knot = readonly [x: number, z: number];
export interface StreetPlan {
  id: string; name: string; district: PoiId; width: number; sidewalk: number;
  /** The terminal knots project onto these existing routes at generation time. */
  joins: [string, string];
  knots: Knot[];
  banks: [Lot[], Lot[]];
}
const coast = 'hoofington--baa-ardwalk', west = 'whispering-pines--hoofington';
const east = 'downtown-bleatsville--the-dam', bay = 'baa-ardwalk--downtown-bleatsville';
export const STREET_PLANS: StreetPlan[] = [
  { id: 'orchard', name: 'Orchard Crescent', district: 'hoofington', width: 5.6, sidewalk: 1.3,
    joins: [coast, 'mt-gigga--hoofington'],
    knots: [[-95,193],[-97,176],[-85,162],[-76,145],[-76,115],[-83,96],[-101,80]],
    banks: [['home','home','allotment','home','home','home','home'], ['home','home','home','playYard','home','greengrocer','home']] },
  { id: 'mill', name: 'Mill Lane', district: 'hoofington', width: 4.8, sidewalk: 1.05,
    joins: [west, 'mt-gigga--hoofington'],
    knots: [[-186,81],[-175,65],[-155,55],[-132,54],[-118,64],[-117,81]],
    banks: [['home','home','home','home','home'], ['home','allotment','home','home','home']] },
  { id: 'market', name: 'Market Street', district: 'downtown-bleatsville', width: 6.4, sidewalk: 2.15,
    joins: [bay, 'downtown-bleatsville--mt-gigga'],
    knots: [[123,195],[103,177],[80,163],[68,144],[66,118],[73,92],[98,71],[113,52]],
    banks: [['kayShop','bakery','cafeTerrace','townhouse','cornerShop','market','cafe','kayHouse','cinema'],
      ['flowerMarket','cafe','kayHouse','boutique','arcade','bakery','cafeTerrace','cornerShop']] },
  { id: 'parade', name: 'Saltwater Parade', district: 'baa-ardwalk', width: 4.2, sidewalk: 1.1,
    joins: [coast,bay], knots: [[5,225],[12,209],[30,194],[53,188],[75,189],[91,197],[105,207]],
    banks: [['boatHire','chipStand','beachClub','cafeTerrace','fishMarket'], ['beachClub','playYard','boatRepair','pierGames','picnic']] },
  { id: 'freight', name: 'Freight Loop', district: 'crane-yard', width: 6.8, sidewalk: 1,
    joins: [east,east], knots: [[126,-84],[146,-94],[169,-99],[181,-106],[177,-118],[159,-126],[126,-116]],
    banks: [['aggregate','freight','craneDepot','freight','loadingBay'], ['loadingBay','aggregate','freight','craneDepot']] },
  { id: 'foresters', name: 'Foresters’ Walk', district: 'whispering-pines', width: 3.1, sidewalk: .45,
    joins: [west,west], knots: [[-190,-78],[-170,-68],[-152,-65],[-144,-53],[-153,-42],[-176,-36],[-194,-38]],
    banks: [['sawyers','bunkhouse','rangerCamp','picnic'], ['rangerCamp','picnic','bunkhouse']] },
  { id: 'reservoir', name: 'Reservoir Lane', district: 'the-dam', width: 4.6, sidewalk: .8,
    joins: [east,east], knots: [[44,-211],[46,-194],[58,-180],[76,-173],[93,-178],[98,-184]],
    banks: [['pumpHouse','pipeStores','freight'], ['picnic','loadingBay','pumpHouse']] },
  { id: 'landing', name: 'Netmakers’ Lane', district: 'old-lighthouse', width: 3.8, sidewalk: .65,
    joins: [west,west], knots: [[-198,-23],[-182,-24],[-165,-15],[-163,2],[-181,12],[-207,16]],
    banks: [['boatRepair','boatHire','chartRoom'], ['beachClub','fishMarket','picnic']] },
  { id: 'clover', name: 'Clover Close', district: 'hoofington', width: 4.8, sidewalk: 1.25,
    joins: ['orchard',coast], knots: [[-76,132],[-58,132],[-41,138],[-33,157],[-33,184],[-42,200],[-47,219]],
    banks: [['home','home','allotment','home','home','playYard'], ['home','home','home','home','home','home']] },
  { id: 'arcade', name: 'Arcade Row', district: 'downtown-bleatsville', width: 5.4, sidewalk: 1.85,
    joins: ['market','parade'], knots: [[68,140],[50,137],[32,144],[20,158],[18,176],[29,194]],
    banks: [['cafe','townhouse','cafeTerrace','bakery','cornerShop'], ['flowerMarket','kayHouse','kayShop','cinema','market']] },
  { id: 'green', name: 'Village Green', district: 'hoofington', width: 3.8, sidewalk: 1,
    joins: [west,'mill'], knots: [[-148,87],[-148,78],[-151,68],[-152,54]],
    banks: [['greengrocer'], ['playYard']] },
  { id: 'mews', name: 'Chestnut Mews', district: 'hoofington', width: 4.4, sidewalk: 1.1,
    joins: ['clover','arcade'], knots: [[-34,169],[-21,161],[-9,151],[3,146],[15,148],[23,153]],
    banks: [['home','home','allotment','home'], ['home','home','home','home']] },
];
