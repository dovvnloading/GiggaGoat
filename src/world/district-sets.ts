import models from './district-kit-models.json';
import { Euler, Vector3 } from 'three';
import { collision, isReserveModel, native, reserveSurface, type DistrictModel } from './district-kit';
import { DAM_UPSTREAM_RIVER_END, DAM_FOREST_RIVER_START, isDamHeadwater, getDamOutflow } from './dam-landscape';
import { CRANE_YARD_PLAN } from './crane-yard';
import { downtownPublicSpaceAt, downtownPublicSpaces } from './downtown-public-space';
import { HOOFINGTON_FIELD_ENTRANCES, HOOFINGTON_YARD_ENTRANCES } from './hoofington-entrances';
import { LIGHTHOUSE_FOOTPATH } from './lighthouse-access';
import { makeLocalStreets } from './roads';
import { gridSample, riverAt, segmentProjection, terrainFaceHeight, zoneAt } from './terrain';
import { axleFooting } from './vehicle-footing';
import { downtownFrontageData } from './downtown-verge';
import { pavementAt } from './road-ribbons';
import { isInsideDowntownInfillFootprint } from './visual-downtown';
import type { IslandData, PoiId, PropColliderDescriptor, Vec2, Vec3 } from './types';

export type { DistrictModel } from './district-kit';
export { models as districtModels };
export interface SetPiece { model: DistrictModel; bottom: Vec3; yaw: number; length: number; pitch?: number; roll?: number;
  mount?: { model: DistrictModel; height: number } }
// Contact widths and axle/keel stations in the normalized district meshes.
const parkedSupports: Partial<Record<DistrictModel, readonly [number, number, number]>> = {
  tractor: [.22, -.26, .29], loader: [.22, -.22, .16], truck: [.18, -.25, .28],
  delivery: [.14, -.18, .31], harvestCart: [.29, -.3, .13], farmWagon: [.28, -.3, .09],
  canoe: [.05, -.28, .28], skiff: [.14, -.25, .16],
};
export interface DistrictApproach { from: Vec2; to: Vec2; landmark: string }
export interface DistrictSet { name: string; district: PoiId; pieces: SetPiece[]; approach: DistrictApproach }
type Item = [model: DistrictModel, x: number, z: number, length: number, degrees?: number];
interface Layout { name: string; district: PoiId; x: number; z: number; degrees: number; items: Item[] }

// Each arrangement has its own working or public side. Move the ensemble
// together if terrain or existing kit geometry occupies its preferred site.
const layouts: Layout[] = [
  {
    district: 'hoofington', name: 'Roadside pumpkin cart', x: 11.02, z: -14.527, degrees: 74, items: [
      ['harvestCart', 0, 0, 2.6], ['pumpkin', 1.3, .5, .76], ['pumpkin', 1.45, -.3, .58],
      ['pumpkin', 1.9, .21, .53]]
  },
  {
    district: 'hoofington', name: 'Harvest stand', x: 20.617, z: -6.523, degrees: 90, items: [
      ['produceStall', 0, 0, 4.2], native('farm-wheelbarrow', 3.3, .4, 20), ['pumpkin', 2.7, 2.1, .72],
      ['pumpkin', 3.46, 2.24, .56], ['pumpkin', 3.15, 2.87, .48], native('farm-milk-churn', -2.4, .2)]
  },
  {
    district: 'hoofington', name: 'Tractor yard', x: 40.161, z: -11.694, degrees: 12, items: [
      ['tractor', 0, 0, 4.4, -25], native('farm-hen-house', 4.8, -1, 110), native('farm-chicken-feeder', 4.1, 2.8, 78)]
  },
  {
    district: 'baa-ardwalk', name: 'Lemonade terrace', x: -15.471, z: 7.76, degrees: 35, items: [
      native('fair-lemonade-station', 0, 0), native('town-cafe-table', 3.6, 1.5), native('town-cafe-chair', 2.65, 2.5, 140),
      native('town-cafe-chair', 5.16, 1.5, -80), native('fair-icebox-trike', -3.2, 1.2, -35)]
  },
  {
    district: 'baa-ardwalk', name: 'Beach snack counter', x: 18.719, z: 2.851, degrees: -45, items: [
      ['snack', 0, 0, 4.8], ['picnicBench', 3.6, 1.3, 2.4, 85], native('fair-popcorn-trolley', 3.6, -1.5, 95)]
  },
  {
    district: 'crane-yard', name: 'Loader apron', x: 16.581, z: 17.121, degrees: 15, items: [
      ['loader', 0, 0, 5.6, -20], ['timber', 4, 1.1, 3.9, 8], native('works-lifting-spreader', 4.25, -1.7, -5)]
  },
  {
    district: 'crane-yard', name: 'Haulage staging', x: 3.107, z: -20.63, degrees: -45, items: [
      ['truck', 0, 0, 6.4], native('works-service-jack', 3, -1.4, 10), native('works-wheel-chocks', 3, 1.2, -10)]
  },
  {
    district: 'downtown-bleatsville', name: 'Street market', x: -12.782, z: 48.372, degrees: 85, items: [
      ['market', 0, 0, 4.2], native('town-bakery-display', 4.4, -.25, 10), native('town-newspaper-stand', -2.35, .7),
      native('town-florist-trolley', 6.9, 1.3, 25), ['pumpkin', 2.1, 1.8, .68]]
  },
  {
    district: 'downtown-bleatsville', name: 'Cafe delivery', x: 16.657, z: -50.114, degrees: -85, items: [
      ['delivery', 0, 0, 5.25], native('town-cafe-table', 3.7, -.7), native('town-cafe-chair', 4.8, -.55, -95),
      native('town-cafe-chair', 2.32, -1.72, 55), native('town-espresso-cart', .9, 3.3, 7)]
  },
  {
    district: 'mt-gigga', name: 'Expedition bivouac', x: -10.974, z: 0.72, degrees: 35, items: [
      ['expedition', 0, 0, 3.3], ['bedroll', 1.9, .32, 1.1, -80], native('wilds-trail-backpack', 1.95, -.82, 18),
      native('wilds-storm-lantern', -1.98, .53, 22)]
  },
  {
    district: 'mt-gigga', name: 'Survey cache', x: -56, z: 43, degrees: 47, items: [
      native('works-survey-tripod', 0, 0, 10), native('wilds-ridge-weather-mast', 1.55, .25, -15), native('wilds-hiking-poles', -.95, .85, 28)]
  },
  {
    district: 'whispering-pines', name: 'Creekside rest stop', x: 0.5, z: -18, degrees: 55, items: [
      ['picnicBench', 0, 0, 3.3], native('wilds-folding-chair', 2.48, .62, 12), ['logs', -2.6, .5, 2.1, 32],
      native('wilds-boot-brush', -2.35, -1.3)]
  },
  {
    district: 'whispering-pines', name: 'Trail camp', x: -23.419, z: 5.121, degrees: -25, items: [
      ['expedition', 0, 0, 3.2], ['fire', 2.2, 1.8, 1.55], ['bedroll', .5, 2.4, 1.55, -30], native('wilds-camp-stove', -2, .4)]
  },
  {
    district: 'the-dam', name: 'Pump station', x: 21, z: -15.88, degrees: 4, items: [
      ['mill', 0, 0, 5.7], native('works-pump-skid', 4, .1), native('works-hose-cart', 3.6, 2.6), native('works-water-sampler', 5.1, 2.7)]
  },
  {
    district: 'the-dam', name: 'Turbine service bay', x: 7.17, z: -10.99, degrees: 80, items: [
      ['grinder', 0, 0, 2.2], native('works-air-compressor', 2.9, .25, 90), native('works-welding-trolley', .3, 1.9, 80)]
  },
  {
    district: 'old-lighthouse', name: 'Keeper’s boatyard', x: -12.255, z: 0.618, degrees: 47, items: [
      ['skiff', 0, 0, 4.4, 12], native('harbor-dock-pump', 2.9, .2), native('harbor-lobster-pot', 3.75, 1.9), native('harbor-lens-service-stand', -3.25, 1.1)]
  },
  {
    district: 'old-lighthouse', name: 'Fish landing', x: 7.42, z: 11.093, degrees: -38, items: [
      native('harbor-bait-table', 0, 0), native('harbor-fish-scale', 2.25, .7), ['bucket', 1.7, -.8, .7], native('harbor-fish-drying-rack', -2.6, -.2)]
  },
  {
    district: 'hoofington', name: 'Seed packing bench', x: -23.2817, z: 3.0987, degrees: -30, items: [
      native('farm-potting-bench', 0, 0), native('farm-seed-spreader', 1.7, .42), native('farm-watering-can', 1.85, -1.3)]
  },
  {
    district: 'baa-ardwalk', name: 'Promenade parasols', x: 9, z: -17, degrees: 25, items: [
      ['parasol', 0, 0, 3.25], native('fair-deckchair', -2.05, .22, -65), native('fair-deckchair', 2.1, -.12, 75)]
  },
  {
    district: 'crane-yard', name: 'Aggregate loading line', x: 12.3292, z: -3.9085, degrees: 90, items: [
      ['conveyor', 0, 0, 4.8], ['oreBin', 3.9, .35, 2.65], native('works-concrete-test-bench', -2.95, 2.45, 10)]
  },
  {
    district: 'downtown-bleatsville', name: 'Delivery alley', x: -23, z: -49, degrees: -90, items: [
      native('town-recycling-station', 0, 0), native('town-hand-truck', 1.9, .1, -8), native('town-parcel-locker', 1.92, 2.2, 14)]
  },
  {
    district: 'mt-gigga', name: 'Climbers rest', x: -62.70745, z: 23.54581, degrees: 53, items: [
      ['campCot', 0, 0, 1.85], native('wilds-rope-rack', 1.65, .1)]
  },
  {
    district: 'whispering-pines', name: 'Woodcutters bench', x: 17.0439, z: 16.5579, degrees: 15, items: [
      ['pottingBench', 0, 0, 2.55], ['logs', 2.85, -.45, 2.45, 10], native('wilds-ranger-cabinet', -2.08, -.05)]
  },
  {
    district: 'the-dam', name: 'Valve inspection bay', x: 11.3418, z: -15.1857, degrees: 89, items: [
      native('works-pipe-valve', 0, 0), native('works-dam-gauge', 2.94, .16, -12), native('works-hoist-control', 2.7, 2.14, 5)]
  },

  {
    district: 'hoofington', name: 'Orchard picking row', x: 41.9867, z: 19.5158, degrees: 45, items: [
      ['harvestCart', 0, 0, 2.8, 12], native('farm-apple-press', 3.4, -.4, 14), ['orchardCrate', 5.15, -.1, 1.15, -8],
      native('farm-harvest-basket', -.8, 1.8)]
  },
  {
    district: 'baa-ardwalk', name: 'Beach hire hut', x: -20, z: -15, degrees: 18, items: [
      ['shoreOffice', 0, 0, 4.8, 180], ['canoe', 4.3, .6, 4.5, 12], native('fair-surfboard-rack', -3.9, 1.4, 80)]
  },
  {
    district: 'crane-yard', name: 'Cable laydown bay', x: 8.2966, z: -1.5332, degrees: 74, items: [
      ['cableDrum', 0, 0, 2.05], native('works-cable-capstan', 2.25, .2)]
  },
  {
    district: 'downtown-bleatsville', name: 'Pocket garden', x: -11.4709, z: 57.7605, degrees: 88, items: [
      ['planter', 0, 0, 1.85], ['picnicBench', 2.25, -.1, 1.9, 85], native('town-bike-rack', 4.3, -.1)]
  },
  {
    district: 'mt-gigga', name: 'Switchback trailhead', x: 8.3447, z: 6.7588, degrees: -30, items: [
      ['summitPost', 0, 0, 1.95, 75], native('wilds-summit-register', 1.3, .38)]
  },
  {
    district: 'whispering-pines', name: 'Timber landing', x: -5.892, z: 33.4977, degrees: 53, items: [
      native('wilds-gnawed-stump', 0, 0), ['logs', 3.7, .4, 3.8, -8], ['logs', 4.1, 4.45, 2.7, 7]]
  },
  {
    district: 'the-dam', name: 'Penstock stores', x: 14.2712, z: -22.6047, degrees: 180, items: [
      ['pipeStock', 0, 0, 3.4], ['pipeStock', 3.67, 0, 3.4], native('works-stoplog-rack', 8.2, .4, 30)]
  },
  {
    district: 'old-lighthouse', name: 'Buoy servicing rack', x: -4, z: 8, degrees: 71, items: [
      native('harbor-buoy-rack', 0, 0), native('harbor-mooring-bollards', 1.4, .29, 75)]
  },
  {
    district: 'hoofington', name: 'Orchard packing yard', x: 34, z: 8, degrees: 72, items: [
      ['farmWagon', 0, 0, 3.1, -10], native('farm-tool-rack', 2.9, .4),
      ['orchardCrate', 4, 2.2, .96], ['orchardCrate', 2.65, 2.3, 1.12],
      ['pumpkin', -1.4, 1.8, .66], native('farm-rain-barrel', -2.1, 1.1)]
  },
  {
    district: 'baa-ardwalk', name: 'Paddle club', x: 25, z: 2, degrees: 28, items: [
      ['sandShelter', 0, 0, 3.8], ['canoe', 3.9, -.25, 4.25, 80],
      ['oar', 2.65, 2.2, 1.7, -65], native('fair-beach-shower', -2.9, 1.15),
      native('fair-rescue-trolley', -3.1, -2.1)]
  },
  {
    district: 'baa-ardwalk', name: 'Seaside picnic', x: -9, z: -24, degrees: -32, items: [
      ['parasol', 0, 0, 3.15], ['picnicBench', 2.6, .4, 2.4, 110],
      ['picnicBench', -2.5, .78, 2.3, 75], native('fair-candyfloss-cart', .95, 2.28)]
  },
  {
    district: 'crane-yard', name: 'Depot inspection lane', x: -24, z: -16, degrees: -5, items: [
      ['siteFence', 0, 0, 3.25], ['trafficStand', 2.15, .5, 1.5, -18],
      native('works-generator-trailer', -2.7, .55, 5), native('works-site-radio', -2.15, 2.9),
      ['cableDrum', 2.3, 2.55, 1.2]]
  },
  {
    district: 'downtown-bleatsville', name: 'Town square seating', x: -19, z: 50, degrees: 83, items: [
      ['parkBench', 0, 0, 2.1], native('town-post-box', -1.85, -.35), native('town-fire-hydrant', 1.85, -.35)]
  },
  {
    district: 'downtown-bleatsville', name: 'Market service court', x: 26, z: -31, degrees: 12, items: [
      ['delivery', 0, 0, 4.8, 85], native('town-ticket-machine', 1.65, 2.75),
      ['orchardCrate', 3.05, 1.7, 1.06], native('town-vending-machine', 3.34, .65)]
  },
  {
    district: 'mt-gigga', name: 'Trail crew shelter', x: 10, z: -7, degrees: 155, items: [
      ['openTent', 0, 0, 2.45], native('wilds-food-locker', 2.12, .35), ['bedroll', -1.92, -.3, .85]]
  },
  {
    district: 'whispering-pines', name: 'Ranger bivouac', x: 24, z: -10, degrees: -42, items: [
      ['openTent', 0, 0, 3.9, 165], ['logs', 2.9, -.2, 1.85],
      ['fire', 2.05, 2.12, 1.3], ['campCot', -2.38, .95, 1.67], native('wilds-rain-collector', -2.32, -.78)]
  },
  {
    district: 'whispering-pines', name: 'Trail tool station', x: -21, z: 31, degrees: 47, items: [
      native('wilds-map-table', 0, 0), ['splitStump', 1.9, -.76, 1.15],
      native('wilds-bird-feeder', 1.4, 1.2), ['logs', -2.35, .45, 2.2, 88]]
  },
  {
    district: 'the-dam', name: 'Gate maintenance post', x: 22, z: -22, degrees: 92, items: [
      native('works-spillway-actuator', 0, 0), ['trafficStand', -1.65, .3, 1.1], ['fieldBox', 1.8, .37, 1.05]]
  },
];

type Footprint = { x: number; z: number; halfX: number; halfZ: number; yaw: number };
function footprint(piece: SetPiece): Footprint {
  const [sx, , sz] = collision[piece.model].span;
  return { ...piece.bottom, halfX: sx! * piece.length / 2, halfZ: sz! * piece.length / 2, yaw: piece.yaw };
}
function withinClearance(block: Footprint, x: number, z: number, gap: number): boolean {
  const dx = x - block.x, dz = z - block.z;
  const reach = block.halfX + block.halfZ + gap;
  if (Math.abs(dx) >= reach || Math.abs(dz) >= reach) return false;
  const c = Math.cos(block.yaw), s = Math.sin(block.yaw);
  const ex = Math.max(0, Math.abs(dx * c - dz * s) - block.halfX);
  const ez = Math.max(0, Math.abs(dx * s + dz * c) - block.halfZ);
  return ex * ex + ez * ez < gap * gap;
}

function withinCorridor(point: Vec2, start: Vec2, end: Vec2, gap: number): boolean {
  if (point.x < Math.min(start.x, end.x) - gap || point.x > Math.max(start.x, end.x) + gap ||
    point.z < Math.min(start.z, end.z) - gap || point.z > Math.max(start.z, end.z) + gap) return false;
  return segmentProjection(point, start, end).distance < gap;
}

export function districtSets(island: IslandData): DistrictSet[] {
  const scale = island.size / 600;
  const roads = [...island.roads, ...makeLocalStreets(island)];
  const cityStreet = roads.find(r => r.id === 'downtown-bleatsville-main-street');
  const shopSlabs = cityStreet && downtownFrontageData(island, cityStreet);
  const corridors = roads.flatMap(road => road.points.slice(1).map((end, i) =>
    ({ road: road.id, start: road.points[i]!, end, buffer: road.width * .5 + (road.type === 'road' ? 2.65 : 1.0) * scale })));
  const damLanes = (island.damCarriageways ?? []).flatMap(road => road.points.slice(1).flatMap((end, i) => {
    const start = road.points[i]!;
    return start.stairApron || end.stairApron ? [{ start, end, clearance: road.width / 2 + .2 * scale }] : [];
  }));
  const fixed = island.colliders.flatMap(c => c.shape === 'heightfield' ? [] : [{
    ...c.transform.position, halfX: c.size.x / 2, halfZ: c.size.z / 2, yaw: c.transform.rotationY,
    bottom: c.transform.position.y - c.size.y / 2, top: c.transform.position.y + c.size.y / 2,
  }]);
  const safe = [...island.spawns.map(s => s.position), ...island.relics.map(r => r.position),
  ...island.pois.map(p => p.center)];
  const paving = downtownPublicSpaces(island), outflow = getDamOutflow(island);
  // The dam replaced the original river reaches with a clipped reservoir and an outflow.
  const reaches = [island.river.slice(0, DAM_UPSTREAM_RIVER_END), island.river.slice(DAM_FOREST_RIVER_START)];
  const wet = (x: number, z: number, y: number, radius: number) =>
    isDamHeadwater(island, x, z) || (outflow.containsXZ(x, z) && y < outflow.surfaceY(z) + .5 * scale) ||
    reaches.some(reach => {
      const bank = riverAt({ x, z }, reach);
      return bank.distance < bank.width * .52 + radius && y < bank.level + .6 * scale;
    });
  const result: DistrictSet[] = [];
  for (const site of layouts) {
    const centre = island.pois.find(p => p.id === site.district)!.center;
    const ax = centre.x + site.x * scale, az = centre.z + site.z * scale;
    const localRoads = corridors.filter(r => segmentProjection(centre, r.start, r.end).distance < 110 * scale + r.buffer);
    if (site.district === 'crane-yard') {
      // Reserve full-depth access at both open vehicle gates, including the
      // turning space just inside the perimeter. Both lanes run north/south.
      for (const [x, near, far] of [[-4, -44, -22], [20, 23, 44]] as const) {
        const start = { x: centre.x + x * scale, y: centre.y, z: centre.z + near * scale, bridge: false };
        const end = { ...start, z: centre.z + far * scale };
        localRoads.push({ road: 'Crane Yard gate', start, end, buffer: 3.3 * scale });
      }
    }
    const localBlocks = fixed.filter(b => withinClearance(b, centre.x, centre.z, 110 * scale));
    const landmarks: { x: number; z: number; name: string }[] = [];
    if (site.district === 'hoofington') {
      for (const gate of [...HOOFINGTON_FIELD_ENTRANCES, ...HOOFINGTON_YARD_ENTRANCES])
        landmarks.push({ x: centre.x + gate.x * scale, z: centre.z + gate.z * scale, name: 'Hoofington pasture gate' });
    }
    if (site.district === 'old-lighthouse') {
      for (const [dx, dz] of LIGHTHOUSE_FOOTPATH)
        landmarks.push({ x: centre.x + dx * scale, z: centre.z + dz * scale, name: 'Lighthouse winding footpath' });
    }
    const angle = site.degrees * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle);
    // Start at an actual ground-level road, trail or respawn landmark. Sample
    // the full width of the walk and its viewing apron against rock, trees,
    // grade and water. Ground directly under a bridge is not its approach.
    function approachTo(pieces: SetPiece[]): DistrictApproach | undefined {
      const anchor = pieces[0]!.bottom, candidates: { start: Vec2; distance: number; landmark: string }[] = [];
      for (const road of localRoads) {
        if (road.start.bridge || road.end.bridge) continue;
        const { t, distance } = segmentProjection(anchor, road.start, road.end);
        if (distance > 25 * scale) continue;
        const start = { x: road.start.x + (road.end.x - road.start.x) * t, z: road.start.z + (road.end.z - road.start.z) * t };
        const roadY = road.start.y + (road.end.y - road.start.y) * t;
        if (road.road === 'downtown-bleatsville-main-street' && distance > 6 * scale) {
          const sidewalk = 5.1 * scale;
          candidates.push({ start: { x: start.x + (anchor.x - start.x) * sidewalk / distance,
            z: start.z + (anchor.z - start.z) * sidewalk / distance }, distance: distance - sidewalk,
            landmark: road.road });
        }
        if (Math.abs(roadY - gridSample(island, start.x, start.z)) > .8 * scale) continue;
        candidates.push({ start, distance, landmark: road.road });
      }
      for (const landmark of landmarks) {
        const distance = Math.hypot(anchor.x - landmark.x, anchor.z - landmark.z);
        if (distance < 25 * scale) candidates.push({ start: landmark, distance, landmark: landmark.name });
      }
      for (const spawn of island.spawns) {
        if (spawn.poiId !== site.district) continue;
        const distance = Math.hypot(anchor.x - spawn.position.x, anchor.z - spawn.position.z);
        if (distance < 25 * scale) candidates.push({ start: spawn.position, distance, landmark: spawn.id });
      }
      const blocks = [...localBlocks, ...pieces.map(p => ({
        ...footprint(p), y: p.bottom.y, bottom: p.bottom.y, top: p.bottom.y + p.length }))];
      for (const { start, distance, landmark } of candidates.sort((a, b) => a.distance - b.distance)) {
        const stop = pieces[0]!.length * .5 + 2.2 * scale;
        if (distance < stop + 1.5 * scale || zoneAt(island, start.x, start.z) !== site.district) continue;
        const dx = (anchor.x - start.x) / distance, dz = (anchor.z - start.z) / distance;
        const length = distance - stop, steps = Math.ceil(length / scale);
        let clear = true;
        for (let i = 0; clear && i <= steps; i++) {
          const x = start.x + dx * length * i / steps, z = start.z + dz * length * i / steps;
          const y = gridSample(island, x, z);
          if (site.district === 'downtown-bleatsville' && isInsideDowntownInfillFootprint(island, x, z)) {
            clear = false; break;
          }
          if (y < island.seaLevel + .5 * scale || wet(x, z, y, 0) ||
            zoneAt(island, x, z) !== site.district ||
            blocks.some(b => b.top > y + .2 * scale && b.bottom < y + 2 * scale && withinClearance(b, x, z, .95 * scale))) {
            clear = false; break;
          }
          // Check both sides of the corridor as well as forward grade. A level
          // centre sample beside a sheer drop is unsuitable for a third-person view.
          for (const [vx, vz] of [[1.4, 0], [-1.4, 0], [0, 1.4], [0, -1.4]] as const) {
            if (Math.abs(gridSample(island, x + vx * scale, z + vz * scale) - y) > .7 * scale) { clear = false; break; }
          }
        }
        if (clear) return { from: { x: start.x, z: start.z },
          to: { x: start.x + dx * length, z: start.z + dz * length }, landmark };
      }
    }
    function trySite(x: number, z: number): SetPiece[] | undefined {
      const mountainSpacing = site.name === 'Trail crew shelter' ? 8 : 18;
      if (site.district === 'mt-gigga' && result.some(set => set.district === site.district &&
        Math.hypot(set.pieces[0]!.bottom.x - x, set.pieces[0]!.bottom.z - z) < mountainSpacing * scale)) return;
      // Cable reels occupy an open laydown bay outside the multistorey frame.
      const tower = CRANE_YARD_PLAN.tower;
      if (site.name === 'Cable laydown bay' &&
        Math.abs((x - centre.x) / scale - tower.x) < tower.width / 2 + 3 &&
        Math.abs((z - centre.z) / scale - tower.z) < tower.depth / 2 + 3) return;
      const pieces: SetPiece[] = [];
      for (const [model, dx, dz, span, yaw = 0] of site.items) {
        const px = x + (dx * c + dz * s) * scale, pz = z + (dz * c - dx * s) * scale;
        const y = gridSample(island, px, pz), bottom = { x: px, y, z: pz };
        const p: SetPiece = { model, bottom, length: span * scale, yaw: angle + yaw * Math.PI / 180 };
        const f = footprint(p), radius = Math.hypot(f.halfX, f.halfZ);
        // Reserve the south mowing lawn, western hay-towing lane, stack pad
        // and demolition tower, including room to turn with a crate attached.
        const localX = (px - centre.x) / scale, localZ = (pz - centre.z) / scale, margin = radius / scale;
        // Leave the gnome start, flag variants and the goat's towing turn clear.
        if (site.district === 'whispering-pines' && localX + margin > -10 && localX - margin < 42 &&
          localZ + margin > -2 && localZ - margin < 30) return;
        if ((site.name === 'Orchard picking row' || site.name === 'Orchard packing yard') && (localZ + margin > 31 ||
          (localX + margin > -34 && localX - margin < 5))) return;
        const addedCraneDressing = site.name === 'Cable laydown bay' || site.name === 'Depot inspection lane';
        if (addedCraneDressing && Math.hypot(localX - 11, localZ - 12) < 8 + margin) return;
        if (addedCraneDressing && localX + margin > 6 && localX - margin < 25 &&
          localZ + margin > -33 && localZ - margin < -16) return;
        if (zoneAt(island, px, pz) !== site.district || y < island.seaLevel + .38 * scale ||
          localBlocks.some(b => y < b.top + .35 * scale && y + span * scale > b.bottom - .35 * scale && withinClearance(b, px, pz, radius + .35 * scale)) ||
          safe.some(q => Math.hypot(q.x - px, q.z - pz) < radius + 2.5 * scale) ||
          localRoads.some(r => withinCorridor(bottom, r.start, r.end, r.buffer + radius)) ||
          (site.district === 'the-dam' && damLanes.some(r =>
            withinCorridor(bottom, r.start, r.end, r.clearance + radius))) ||
          result.some(set => withinCorridor(bottom, set.approach.from, set.approach.to, radius + 1.3 * scale))) return;
        if (wet(px, pz, y, radius) || landmarks.some(l => withinClearance(f, l.x, l.z, 1.8 * scale))) return;
        const cos = Math.cos(p.yaw), sin = Math.sin(p.yaw);
        let min = y, max = y;
        for (const vx of [-f.halfX, f.halfX]) for (const vz of [-f.halfZ, f.halfZ]) {
          const cx = px + vx * cos + vz * sin, cz = pz + vz * cos - vx * sin;
          if (site.district === 'downtown-bleatsville' && (isInsideDowntownInfillFootprint(island, cx, cz) ||
            downtownPublicSpaceAt(paving, cx, cz, .35 * scale))) return;
          const h = gridSample(island, cx, cz);
          if (zoneAt(island, cx, cz) !== site.district || wet(cx, cz, h, 0)) return;
          min = Math.min(min, h); max = Math.max(max, h);
        }
        if (max - min > Math.min(.46 * scale, .13 * radius + .12 * scale)) return;
        bottom.y = (min + max) / 2 - Math.min(.045 * scale, (max - min) / 3);
        const supports = parkedSupports[model];
        if (supports) {
          const [track, rear, front] = supports;
          const support = (x: number, z: number) => {
            const terrain = terrainFaceHeight(island,x,z);
            if (site.district === 'crane-yard' && Math.abs(x - centre.x) <= 40 * scale && Math.abs(z - centre.z) <= 36 * scale)
              return terrain + .075 * scale;
            const tiled = ['downtown-bleatsville','baa-ardwalk','the-dam'].includes(site.district);
            const tile = terrain + (tiled ? .037 * scale : 0);
            return site.district === 'downtown-bleatsville' && shopSlabs
              ? Math.max(tile, pavementAt(shopSlabs.positions, shopSlabs.indices, x,z)) : tile;
          };
          const fit = axleFooting(support, px,pz,p.yaw,
            track * p.length, rear * p.length, front * p.length);
          bottom.y = fit.y;
          p.pitch = fit.pitch;
          p.roll = fit.roll;
        }
        // Keep the working side of the scenery well back from scarps. Check
        // beyond the footprint too, where the goat and chase camera can stand.
        for (const [vx, vz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const pad = radius + 2 * scale;
          if (Math.abs(gridSample(island, px + vx * pad, pz + vz * pad) - y) > .65 * pad) return;
        }
        if (pieces.length === 0 && (site.district === 'mt-gigga' || site.district === 'old-lighthouse')) {
          for (let i = 0; i < 12; i++) {
            const angle = i * Math.PI / 6;
            const rise = gridSample(island, px + Math.cos(angle) * 6 * scale, pz + Math.sin(angle) * 6 * scale) - y;
            if (rise < -2.6 * scale || (site.district === 'old-lighthouse' && rise > 4 * scale)) return;
          }
        }
        pieces.push(p);
      }
      return pieces;
    }
    // Scan in half-aisle increments around the designed anchor. Only accept
    // a site that can accommodate the entire collection and its work aisle.
    const maxRing = 29;
    for (let ring = 0; ring <= maxRing; ring++) {
      let placed = false;
      const count = Math.max(1, ring * 7);
      for (let j = 0; j < count; j++) {
        const a = (j / count) * Math.PI * 2 + ring * .63;
        const pieces = trySite(ax + Math.cos(a) * ring * 2.5 * scale, az + Math.sin(a) * ring * 2.5 * scale);
        if (!pieces) continue;
        const approach = approachTo(pieces);
        if (!approach) continue;
        result.push({ district: site.district, name: site.name, pieces, approach });
        for (const piece of pieces) fixed.push({ ...footprint(piece), y: piece.bottom.y, bottom: piece.bottom.y, top: piece.bottom.y + piece.length });
        placed = true; break;
      }
      if (placed) break;
    }
  }
  return result;
}

const surfaces = {
  orchardCrate: 'wood', shoreOffice: 'wood', cableDrum: 'wood', planter: 'stone',
  summitPost: 'wood', splitStump: 'wood', pipeStock: 'metal', netFloat: 'metal',
  tractor: 'metal', harvestCart: 'wood', produceStall: 'wood', pumpkin: 'soft', chickenCoop: 'wood',
  drinks: 'wood', iceTable: 'wood', cafeChair: 'wood', picnicBench: 'wood', snack: 'wood',
  loader: 'metal', truck: 'metal', timber: 'wood', pallet: 'wood', delivery: 'metal', market: 'wood',
  bottles: 'wood', expedition: 'soft', bedroll: 'soft', radio: 'metal', fieldBox: 'wood', canoe: 'wood',
  logs: 'wood', fire: 'stone', pack: 'soft', mill: 'metal', pump: 'metal', grinder: 'stone',
  skiff: 'wood', fishStand: 'wood', barrel: 'wood', bucket: 'metal', seedSack: 'soft',
  pottingBench: 'wood', parasol: 'soft', conveyor: 'metal', oreBin: 'metal', serviceBin: 'metal',
  campCot: 'soft', openChest: 'wood', valve: 'metal', controls: 'metal',
  fishBasket: 'wood', farmWagon: 'wood', sandShelter: 'soft', oar: 'wood', siteFence: 'metal',
  trafficStand: 'metal', parkBench: 'wood', openTent: 'soft',
  fieldRepair: 'wood', headGate: 'metal',
} as const satisfies Record<keyof typeof models, NonNullable<PropColliderDescriptor['surface']>>;

export function districtPieceId(set: DistrictSet, index: number): string {
  return 'kit-' + set.district + '-' + set.name + '-' + index;
}

/** Fit rigid bases to the final terrain triangles and the district's rendered floor. */
export function seatReservePieces(island: IslandData): void {
  const scale = island.size / 600;
  const shapes = new Map(island.colliders.flatMap(c => c.shape === 'heightfield' ? [] : [[c.id, c] as const]));
  const yard = island.pois.find(p => p.id === 'crane-yard')!.center;
  for (const set of [...(island.districtSets ?? []), ...(island.streets ?? []).flatMap(street => street.courts)]) {
    const tiled = ['downtown-bleatsville', 'baa-ardwalk', 'the-dam'].includes(set.district);
    for (const [i, p] of set.pieces.entries()) {
      if (!isReserveModel(p.model)) continue;
      const shape = shapes.get(districtPieceId(set, i))!;
      if (p.mount) {
        const host = set.pieces.find(piece => piece.model === p.mount!.model)!;
        const offset = new Vector3(p.bottom.x - host.bottom.x, p.mount.height * scale, p.bottom.z - host.bottom.z);
        offset.applyEuler(new Euler(0, -host.yaw, 0));
        offset.applyEuler(new Euler(host.pitch ?? 0, host.yaw, host.roll ?? 0, 'YXZ')).add(host.bottom);
        Object.assign(p.bottom, offset);
        shape.transform.rotationX = p.pitch = host.pitch ?? 0;
        shape.transform.rotationZ = p.roll = host.roll ?? 0;
        continue;
      }
      const { x, z } = p.bottom, span = collision[p.model].span;
      const apron = set.district === 'crane-yard' && Math.abs(x - yard.x) < 40 * scale && Math.abs(z - yard.z) < 36 * scale;
      const finish = (apron ? .075 : tiled ? .037 : 0) * scale;
      const depth = span[2]! * p.length * .4;
      const footing = axleFooting((u, v) => terrainFaceHeight(island, u, v) + finish, x, z,
        p.yaw, span[0]! * p.length * .4, -depth, depth);
      p.bottom.y = footing.y;
      shape.transform.rotationX = p.pitch = footing.pitch;
      shape.transform.rotationZ = p.roll = footing.roll;
    }
  }
}

export function districtSetColliders(sets: DistrictSet[]): PropColliderDescriptor[] {
  return sets.flatMap(set => set.pieces.map((p, i) => {
    const model = collision[p.model], length = p.length;
    return {
      id: districtPieceId(set, i), shape: 'trimesh' as const, surface: isReserveModel(p.model) ? reserveSurface(p.model) : surfaces[p.model],
      transform: { position: p.bottom, rotationY: p.yaw, rotationX: p.pitch, rotationZ: p.roll }, body: { type: 'static' as const },
      size: { x: model.span[0]! * length, y: model.span[1]! * length, z: model.span[2]! * length },
      vertices: Float32Array.from(model.vertices, n => n * length / 4096), indices: Uint32Array.from(model.indices)
    };
  }));
}
