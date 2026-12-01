import type { DistrictModel } from './district-sets';
import type { PoiId, PropDescriptor } from './types';

type KitItem = readonly [model: DistrictModel, x: number, z: number, length: number, degrees?: number];
// Each shop, work yard or camp faces local +Z. Leave the middle of the front apron open.
export const COURTS = {
  greengrocer: [['produceStall', -2, -1, 4.4], ['harvestCart', 2.8, -.8, 3, 75], ['orchardCrate', 2.9, 1.5, 1.2]],
  allotment: [['chickenCoop', -2, -1.6, 4.5], ['pottingBench', 2.6, -.8, 2.4], ['seedSack', 2.9, 1.3, 1.1]],
  cafeTerrace: [['drinks', -2.6, -1.6, 4.8], ['parasol', 2.5, -2.25, 3.5], ['iceTable', 2.5, -.7, 1.3],
    ['cafeChair', 1.15, .1, 1.15, 60], ['cafeChair', 3.9, -.8, 1.15, -90]],
  flowerMarket: [['market', -2.7, -1.5, 4.5], ['produceStall', 2.7, -1.7, 4], ['planter', 4.6, 1.8, 1.5]],
  boatHire: [['shoreOffice', -2.6, -1.2, 5.6], ['canoe', 2.5, -.8, 5.3, 10], ['oar', 3.8, 1.3, 2.2, 18]],
  beachClub: [['sandShelter', -2, -1.6, 4.8], ['parasol', 2.6, -1.8, 3.8], ['picnicBench', 2.6, 1, 2.7, 80]],
  chipStand: [['snack', 0, -2, 6.3], ['picnicBench', -3.7, 1.7, 2.7, 80], ['picnicBench', 3.7, 1.7, 2.7, 100]],
  boatRepair: [['skiff', -2.1, -1, 5.8, 14], ['fieldRepair', 2.5, -1.8, 2.7], ['netFloat', 3.5, 1, 2.2]],
  fishMarket: [['market', -2.1, -1.6, 4.6], ['fishStand', 2.6, -.9, 3.1], ['fishBasket', 2.6, 1.5, 1.2]],
  craneDepot: [['truck', -2.4, 0, 6.6, 5], ['cableDrum', 2.5, -2.3, 3], ['cableDrum', 2.5, .65, 2.1]],
  loadingBay: [['loader', -2.4, -.9, 5.8, 16], ['timber', 2.5, -1.3, 5, 5], ['pallet', 2.5, 1.5, 2]],
  aggregate: [['oreBin', -2.4, -1, 4.1], ['conveyor', 2.2, -1.2, 5.9, 80], ['trafficStand', 4.4, 1.8, 1.5]],
  pumpHouse: [['mill', -2.4, -1.4, 6.5], ['pump', 2.7, -1.5, 3.7, 90], ['controls', 3.4, .8, 1.8]],
  pipeStores: [['pipeStock', -3.9, -.95, 4.1], ['pipeStock', .4, -1.1, 3.65], ['valve', 4.15, -.9, 2.75]],
  rangerCamp: [['openTent', -2.2, -1.7, 5.2, 170], ['fire', 1.4, 1.6, 1.7], ['logs', 3.4, -.5, 2.7, 10]],
  bunkhouse: [['expedition', -2.2, -1.7, 4.5], ['campCot', 2.4, -.8, 2.4, -15], ['pack', 3.1, .9, 1]],
  sawyers: [['pottingBench', -2.4, -1.7, 3.1], ['logs', 2.1, -1.7, 4.6], ['splitStump', 1.6, 1.6, 2.3]],
  picnic: [['picnicBench', -2.8, -.6, 3, 16], ['picnicBench', 2.8, -.6, 3, -16], ['summitPost', 4.3, 1.8, 2.1]],
} as const satisfies Record<string, readonly KitItem[]>;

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
    banks: [['boatHire','chipStand','beachClub','cafeTerrace','fishMarket'], ['beachClub','playYard','boatRepair','flowerMarket','picnic']] },
  { id: 'freight', name: 'Freight Loop', district: 'crane-yard', width: 6.8, sidewalk: 1,
    joins: [east,east], knots: [[126,-84],[146,-94],[169,-99],[181,-106],[177,-118],[159,-126],[126,-116]],
    banks: [['craneDepot','freight','aggregate','freight','loadingBay'], ['loadingBay','aggregate','freight','craneDepot']] },
  { id: 'foresters', name: 'Foresters’ Walk', district: 'whispering-pines', width: 3.1, sidewalk: .45,
    joins: [west,west], knots: [[-190,-78],[-170,-68],[-152,-65],[-144,-53],[-153,-42],[-176,-36],[-194,-38]],
    banks: [['sawyers','bunkhouse','rangerCamp','picnic'], ['rangerCamp','picnic','bunkhouse']] },
  { id: 'reservoir', name: 'Reservoir Lane', district: 'the-dam', width: 4.6, sidewalk: .8,
    joins: [east,east], knots: [[44,-211],[46,-194],[58,-180],[76,-173],[93,-178],[98,-184]],
    banks: [['pumpHouse','pipeStores','freight'], ['picnic','loadingBay','pumpHouse']] },
  { id: 'landing', name: 'Netmakers’ Lane', district: 'old-lighthouse', width: 3.8, sidewalk: .65,
    joins: [west,west], knots: [[-198,-23],[-182,-24],[-165,-15],[-163,2],[-181,12],[-207,16]],
    banks: [['boatRepair','fishMarket','boatHire'], ['beachClub','boatRepair','picnic']] },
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
