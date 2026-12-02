import type { FleetModel } from './IslandTraffic';

export type SpecialtyVehicleId = 'starfall' | 'lawnmageddon' | 'sundae' | 'royal' | 'bass';
export type SpecialtyOrigin = 'village' | 'pier' | 'city' | 'pines' | 'dam' | 'bakery' | 'records';

export interface SpecialtyVehicleDefinition {
  readonly id: SpecialtyVehicleId;
  readonly name: string;
  readonly model: FleetModel;
  readonly origin: SpecialtyOrigin;
  readonly lane: 0 | 1;
  readonly offset: number;
  readonly cruise: number;
  /** Full silhouette, before the shared fleet scale: width, height, length. */
  readonly dimensions: readonly [number, number, number];
  /** Main rideable chassis. Tall ornamental hardware is not an invisible roof. */
  readonly bodyHeight: number;
}

/** One-off local customs. Their donors still share the ordinary fleet's asset cache. */
export const SPECIALTY_VEHICLES: readonly SpecialtyVehicleDefinition[] = [
  { id: 'starfall', name: 'Starfall GT', model: 'sedan-sports', origin: 'dam', lane: 0,
    offset: 54, cruise: 10.6, dimensions: [1.80, 1.65, 3.65], bodyHeight: 1.08 },
  { id: 'lawnmageddon', name: 'Lawnmageddon', model: 'tractor', origin: 'village', lane: 1,
    offset: -64, cruise: 7.2, dimensions: [1.80, 2.15, 3.60], bodyHeight: 1.85 },
  { id: 'sundae', name: 'Sundae Afterburner', model: 'van', origin: 'pier', lane: 0,
    offset: -47, cruise: 8.3, dimensions: [1.80, 2.97, 3.55], bodyHeight: 1.35 },
  { id: 'royal', name: 'The Royal Baa', model: 'taxi', origin: 'city', lane: 1,
    offset: 68, cruise: 9.3, dimensions: [1.80, 2.00, 3.65], bodyHeight: 1.52 },
  { id: 'bass', name: 'Bass Cathedral', model: 'delivery', origin: 'records', lane: 0,
    offset: -82, cruise: 8.0, dimensions: [1.80, 2.85, 3.65], bodyHeight: 1.65 },
];

export const MAX_ACTIVE_SPECIALTIES = 2;
/** Beyond the highest traffic draw distance, with room for the chase camera. */
export const SPECIALTY_HIDDEN_DISTANCE = 190;
