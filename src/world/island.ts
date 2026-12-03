import { copperClawColliders } from './copper-claw';
import type {
  Biome, IslandData, IslandOptions, PlotDescriptor, PoiDescriptor, PoiId, PropDescriptor, RiverPoint, Vec2,
} from './types';
export { biomeAt, zoneAt } from './terrain';
import { hashString, SeededRandom } from './random';
import {
  assignBiomes, carveWater, clearTerrainUnderBridge, finishBeaches, finishRiverMouth, gridCoordinate, gridIndex, gridSample, makeTerrain, type BeachGrade,
  preserveLighthouseChannel, sculptLighthouseSeaCave, sculptMountainCaveLanding, sculptWreckReef, stampPlot, stampRoad,
} from './terrain';
import { districtSets, districtSetColliders, seatReservePieces } from './district-sets';
import { clearDamTrafficApproach, fitPinesBridgeApproach, makeRoads, makeBridgeDecks, MOUNTAIN_BRIDGE_PREFIXES, separateLighthouseFork } from './roads';
import { makeRoadsideProps } from './roadside-stops';
import { planVergeLamps, vergeLampColliders } from './verge-lamps';
import { expandNeighborhoods, placeTownSites } from './neighborhoods';
import { townColliders } from './town-details';
import { spaceLooseScenery } from './scenery-spacing';
import { fitSceneryFootings } from './scenery-footing';
import { clearLighthouseDockRocks, gradeLighthouseDockLanding, LIGHTHOUSE_FISH_LANDING, lighthouseBridgePiers } from './lighthouse-access';
import { clearPavedRoadScenery } from './road-scenery';
import { PINES_ROAD_BRIDGE_GUARD, pinesRoadBridge, uncoverPavedLanes } from './road-ribbons';
import { fitDowntownServiceRamps, populateProps, seatDowntownStock } from './layouts';
import { dressIsland, makeMountainCascades } from './dressing';
import { clearTerraceWaterPlants } from './visual-water';
import { makeRelics, makeSpawns } from './collectibles';
import { clearMountainLedges } from './mountain-ledges';
import { finishPavedBeds } from './route-terrain';
import { mountainShelfRoots } from './mountain-bedrock';
import { clearMountainRocks, groundMountainRocks } from './mountain-rocks';
import { fieldStackColliders, makeHeightfieldCollider, makePropColliderDescriptors, sceneryCollider } from './colliders';
import { cutDamTailrace, damBankBridge, DAM_TAILRACE_BRIDGE_ID, isDamHeadwater, sculptDamHeadwater, sculptDamOutflow } from './dam-landscape';
import { accessSlabs } from './access-path';

interface SiteDefinition {
  id: PoiId; name: string; x: number; z: number; radius: number;
  plot: number; biome: Biome; flat: boolean; description: string;
}
/** Map-space: north = negative Z, east = positive X. Anchors remain seed-stable. */
const SITES: SiteDefinition[] = [
  { id: 'hoofington', name: 'Hoofington', x: -147, z: 133, radius: 37, plot: 31,
    biome: 'farmland', flat: true, description: 'Past the barn and windmill, Village Green leads to the houses on Mill Lane' },
  { id: 'baa-ardwalk', name: 'Baa-ardwalk', x: 58, z: 228, radius: 33, plot: 24,
    biome: 'beach', flat: true, description: 'Pier rides and sandy launch pads, with boat hire and beach stalls along Saltwater Parade' },
  { id: 'crane-yard', name: 'Crane Yard', x: 185, z: -47, radius: 36, plot: 31,
    biome: 'industrial', flat: true, description: 'Two tower cranes overlook open concrete floors and the cargo bays on Freight Loop' },
  { id: 'downtown-bleatsville', name: 'Downtown Bleatsville', x: 145, z: 119, radius: 43, plot: 38,
    biome: 'town', flat: true, description: 'Courier rooftops above the old high street, with cafés and shopfronts along Market Street and Arcade Row' },
  { id: 'mt-gigga', name: 'Mt. Gigga', x: 0, z: 0, radius: 63, plot: 8,
    biome: 'highlands', flat: false, description: 'Four grassy climbing terraces, caves and summit dish' },
  { id: 'whispering-pines', name: 'Whispering Pines', x: -147, z: -143, radius: 41, plot: 0,
    biome: 'pine-forest', flat: false, description: 'A lookout above the stepping-stone river and woodland camps along Foresters’ Walk' },
  { id: 'the-dam', name: 'The Dam', x: -17, z: -202, radius: 25, plot: 11,
    biome: 'highlands', flat: false, description: 'Foaming spillways and the service yards along Reservoir Lane' },
  { id: 'old-lighthouse', name: 'Old Lighthouse', x: -259, z: -18, radius: 26, plot: 12,
    biome: 'cliff', flat: false, description: 'Netmakers’ Lane on the mainland, with a rope bridge out to the tower and sea cave' },
];

/**
 * A town plot is not a building foundation. The farmhouse and barn sit outside
 * the original 31-m village pad, so terrain used to bury their lower facades.
 * Flatten the *actual rotated footprint*, feather its surround, and keep the
 * top of each prop's existing collider at its authored height. No physics
 * primitives or external lanes need to be changed.
 */
function gradeBuildingFootprints(island: IslandData, props: readonly PropDescriptor[]): void {
  const buildings = new Set(['barn', 'house', 'shop', 'booth', 'cottage', 'control-house']);
  const scale = island.size / 600;
  for (const prop of props) {
    if (!buildings.has(prop.kind) || prop.body.type !== 'static') continue;
    // The pier is elevated and Downtown stalls use their own small foundations.
    if (prop.kind === 'booth' && (prop.poiId === 'baa-ardwalk' || prop.poiId === 'downtown-bleatsville')) continue;
    // A bounding circle covers every corner even when the facade is rotated.
    const radius = Math.hypot(prop.size.x, prop.size.z) * 0.5 + 5 * scale;
    stampPlot(island, {
      poiId: prop.poiId ?? 'hoofington',
      center: { x: prop.transform.position.x, z: prop.transform.position.z },
      elevation: prop.transform.position.y - prop.size.y * 0.5,
      radius, flat: true,
    });
  }
  for (const prop of props) {
    if (!buildings.has(prop.kind) || prop.body.type !== 'static') continue;
    // The pier is elevated and Downtown stalls use their own small foundations.
    if (prop.kind === 'booth' && (prop.poiId === 'baa-ardwalk' || prop.poiId === 'downtown-bleatsville')) continue;
    const pos = prop.transform.position;
    pos.y = gridSample(island, pos.x, pos.z) + prop.size.y * 0.5;
  }
}

/** Block out two small stall pads without changing existing street grades or seeded dressing. */
function gradeDowntownMarket(island: IslandData): void {
  const scale = island.size / 600;
  const furniture = island.props.filter(prop =>
    prop.id.startsWith('downtown-market-') || prop.id.startsWith('downtown-square-'));
  for (const prop of furniture) {
    if (prop.kind !== 'booth') continue;
    const { x, z } = prop.transform.position;
    stampPlot(island, {
      poiId: 'downtown-bleatsville', center: { x, z },
      elevation: gridSample(island, x, z),
      radius: Math.hypot(prop.size.x, prop.size.z) * 0.5 + 5.8 * scale, flat: true,
    }, 1.7 * scale);
  }
  for (const prop of furniture) {
    const position = prop.transform.position;
    position.y = gridSample(island, position.x, position.z) + prop.size.y / 2;
  }
}

export function generateIsland(options: IslandOptions = {}): IslandData {
  const seed = options.seed ?? 'billy-isle';
  const size = options.size ?? 600;
  const resolution = options.resolution ?? 193;
  if (!Number.isFinite(size) || size < 200 || size > 2000 ||
      !Number.isInteger(resolution) || resolution < 33 || resolution > 513) {
    throw new RangeError('Island size must be 200–2000 m and resolution an integer 33–513');
  }
  const scale = size / 600;
  const rng = new SeededRandom(seed);
  const beach: BeachGrade[] = [];
  const heights = makeTerrain(seed, size, resolution, beach);
  // The highland stream feeds the northern dam, then arcs through the NW pines to the sea.
  const river: RiverPoint[] = [
    { x: -30, z: -65, level: 35, width: 4 },
    { x: -40, z: -103, level: 23, width: 5 },
    { x: -27, z: -141, level: 14, width: 7 },
    { x: -18, z: -174, level: 12, width: 9 },
    { x: -31, z: -198, level: 9, width: 11 },
    // The spillway now opens into a broad pool and flows toward the camera;
    // the old westward diagonal from the wall crossed dry grass.
    { x: -27, z: -188, level: 6.2, width: 39 },
    { x: -28, z: -174, level: 5.8, width: 46 },
    { x: -32, z: -161, level: 5.2, width: 34 },
    { x: -37, z: -145, level: 4.6, width: 25 },
    { x: -42, z: -127, level: 4.0, width: 21 },
    { x: -44, z: -107, level: 3.5, width: 19 },
    // It rejoins the forest river beyond the bookmark's foreground.
    { x: -70, z: -126, level: 3.1, width: 16 },
    { x: -113, z: -161, level: 2.9, width: 11 },
    { x: -157, z: -183, level: 2.1, width: 13 },
    { x: -196, z: -214, level: 0.6, width: 16 },
    { x: -227, z: -243, level: -1, width: 20 },
  ].map(p => ({ x: p.x * scale, z: p.z * scale, level: p.level * scale, width: p.width * scale }));
  const reservoir = {
    center: { x: -16 * scale, z: -175 * scale },
    radiusX: 26 * scale, radiusZ: 22 * scale, level: 12 * scale,
  };
  const island: IslandData = {
    seed, size, resolution, seaLevel: 0,
    heights, biomeMap: new Uint8Array(resolution * resolution),
    zoneMap: new Uint8Array(resolution * resolution),
    pois: [], plots: [], river, reservoir, roads: [], props: [], colliders: [],
    spawns: [], relics: [], tideLevels: [],
  };
  carveWater(island, river, reservoir);
  // Cut the wide four-fall plunge pool and raise its rocky lips in Rapier terrain.
  sculptDamOutflow(island);
  for (const definition of SITES) {
    const x = (definition.x + (definition.id === 'mt-gigga' ? 0 : rng.range(-2.3, 2.3))) * scale;
    const z = (definition.z + (definition.id === 'mt-gigga' ? 0 : rng.range(-2.3, 2.3))) * scale;
    const y = gridSample(island, x, z);
    const poi: PoiDescriptor = {
      id: definition.id, name: definition.name, radius: definition.radius * scale,
      center: { x, y, z }, biome: definition.biome, description: definition.description,
    };
    island.pois.push(poi);
    const plot: PlotDescriptor = {
      poiId: poi.id, center: { x, z },
      elevation: y, radius: definition.plot * scale, flat: definition.flat,
    };
    island.plots.push(plot);
    stampPlot(island, plot);
    poi.center.y = gridSample(island, x, z);
  }
  const lighthouse = island.pois.find(p => p.id === 'old-lighthouse')!;
  sculptLighthouseSeaCave(island, {
    x: lighthouse.center.x + 2 * scale,
    z: lighthouse.center.z + 23 * scale,
  });
  island.roads = makeRoads(island, rng);
  sculptMountainCaveLanding(island);
  island.props = populateProps(island, rng);
  // Grade authored foundations first so nearby street furniture is placed
  // on the final terrain, not hovering at pre-grade elevations.
  gradeBuildingFootprints(island, island.props);
  const dressed = dressIsland(island, rng);
  gradeBuildingFootprints(island, dressed);
  gradeDowntownMarket(island);
  island.props.push(...dressed);
  // Keep the seeded scenery and the Lighthouse deck on their original plan.
  // Fit the shared coastal lane before the final bridge and terrain passes.
  separateLighthouseFork(island);
  fitPinesBridgeApproach(island);
  island.props.push(...makeBridgeDecks(island));
  for (const trail of island.roads) {
    if (!MOUNTAIN_BRIDGE_PREFIXES.some(prefix => prefix === 'bridge-' + trail.id + '-')) continue;
    const reach = trail.points.filter(point => point.x < 0 && point.z >= -94 * scale && point.z <= -58 * scale);
    clearTerrainUnderBridge(island, { ...trail, points: reach }, trail.width + 1);
  }
  // Restore the full water gap after footings have feathered toward the bridge.
  preserveLighthouseChannel(island, lighthouse.center);
  const wreck = island.props.find(prop => prop.kind === 'shipwreck' && prop.poiId === 'old-lighthouse');
  if (wreck) sculptWreckReef(island, wreck.transform.position);
  const lighthouseRoad = island.roads.find(road => road.to === 'old-lighthouse' || road.from === 'old-lighthouse');
  const capeRockGround = new Map<PropDescriptor, number>();
  if (lighthouseRoad) {
    for (const prop of island.props) {
      if (prop.poiId !== 'old-lighthouse' || prop.kind !== 'rock') continue;
      const { x, z } = prop.transform.position;
      capeRockGround.set(prop, gridSample(island, x, z));
    }
    clearTerrainUnderBridge(island, lighthouseRoad, lighthouseRoad.width + 1);
  }
  gradeLighthouseDockLanding(island);
  const fishLanding = { x: lighthouse.center.x + LIGHTHOUSE_FISH_LANDING.x * scale,
    z: lighthouse.center.z + LIGHTHOUSE_FISH_LANDING.z * scale };
  const fishApproach = { x: lighthouse.center.x - 3 * scale, z: lighthouse.center.z + 10 * scale };
  const fishGrade = gridSample(island, fishLanding.x, fishLanding.z);
  stampRoad(island, { ...fishApproach, y: gridSample(island, fishApproach.x, fishApproach.z) },
    { ...fishLanding, y: fishGrade }, 3.2 * scale, []);
  stampPlot(island, { poiId: 'old-lighthouse', center: fishLanding,
    elevation: fishGrade, radius: 6.9 * scale, flat: true }, 4.6 * scale);
  // The channel is carved after scenery placement. Drop any newly unsupported
  // ground dressing (rather than moving it) without consuming further RNG draws.
  const groundKinds = new Set<PropDescriptor['kind']>([
    'rock', 'bush', 'flower', 'grass-tuft', 'tree-pine', 'tree-oak',
    'palm-tree', 'mushroom',
  ]);
  island.props = island.props.filter(prop => {
    if (!groundKinds.has(prop.kind)) return true;
    const position = prop.transform.position;
    const ground = gridSample(island, position.x, position.z);
    const capeGround = capeRockGround.get(prop);
    if (capeGround === undefined) {
      const tier = /^detail-mt-gigga-(tree-pine|bush)-/.test(prop.id);
      return tier || position.y - prop.size.y / 2 - ground <= 0.5;
    }
    // Retain the channel's original culling, then keep surviving rocks seated
    // at their authored offset on the newly graded terrain.
    if (position.y - prop.size.y / 2 - capeGround > 0.5) return false;
    position.y += ground - capeGround;
    return true;
  });
  sculptDamHeadwater(island);
  clearDamTrafficApproach(island);
  uncoverPavedLanes(island);
  clearLighthouseDockRocks(island);
  island.legacySummitLedgePositions = clearMountainLedges(island);
  clearMountainRocks(island);
  assignBiomes(island);
  island.spawns = makeSpawns(island);
  island.relics = makeRelics(island, rng);
  island.props.push(...makeRoadsideProps(island));
  clearPavedRoadScenery(island);
  fitDowntownServiceRamps(island);
  seatDowntownStock(island);
  island.colliders = makePropColliderDescriptors(island);
  island.districtSets = districtSets(island);
  island.colliders.push(...districtSetColliders(island.districtSets));
  const firstStreetProp = island.props.length;
  expandNeighborhoods(island);
  island.colliders.push(...island.props.slice(firstStreetProp).filter(p => p.collidable).map(sceneryCollider));
  island.colliders.push(...districtSetColliders(island.streets!.flatMap(street => street.courts)));
  finishBeaches(island, beach);
  finishRiverMouth(island);
  finishPavedBeds(island);
  cutDamTailrace(island);
  const damFootbridge = damBankBridge(island);
  island.colliders.push(...accessSlabs(DAM_TAILRACE_BRIDGE_ID, damFootbridge.sections, damFootbridge.thickness),
    ...damFootbridge.guards.flatMap((side, index) => accessSlabs(DAM_TAILRACE_BRIDGE_ID + 'guard-' + index + '-', side, 1.22 * scale)));
  seatReservePieces(island);
  // The summit junction cuts into the original pedestal's plot. Seat the
  // dish and its shared collider on the finished pad with its authored lift.
  const dish = island.props.find(prop => prop.kind === 'satellite-dish' && prop.poiId === 'mt-gigga');
  if (dish) {
    const foot = dish.transform.position;
    foot.y = gridSample(island, foot.x, foot.z) + dish.size.y / 2 + 1;
  }
  // Ground scenery after placement of seeded gameplay objects. Scenery colliders
  // share their prop transform and follow the final seated position.
  groundMountainRocks(island);
  // Seat the water and foam on the final cliff after displaced boulders have settled.
  island.props = island.props.filter(p => !p.id.startsWith('waterfall-cascade-'));
  island.props.push(...makeMountainCascades(island));
  island.colliders.push(...mountainShelfRoots(island));
  island.vergeLamps = planVergeLamps(island);
  island.townSites = placeTownSites(island);
  island.colliders.push(...townColliders(island));
  island.colliders.push(...vergeLampColliders(island), ...copperClawColliders(island));
  spaceLooseScenery(island);
  const wetScenery = new Set(island.props.filter(prop => groundKinds.has(prop.kind) && prop.kind !== 'rock' &&
    isDamHeadwater(island, prop.transform.position.x, prop.transform.position.z)).map(prop => prop.id));
  island.props = island.props.filter(prop => !wetScenery.has(prop.id));
  island.colliders = island.colliders.filter(collider => !('id' in collider && wetScenery.has(collider.id)));
  clearTerraceWaterPlants(island);
  for (const prop of island.props) {
    const { position } = prop.transform;
    const ground = gridSample(island, position.x, position.z);
    const loosePines = /^whispering-pines-(rock|log)-\d+$/.test(prop.id) ||
      prop.id.startsWith('whispering-pines-glade-lip-');
    if (loosePines || (groundKinds.has(prop.kind) && position.y - prop.size.y / 2 > ground + .5)) {
      position.y = ground + prop.size.y / 2;
    }
  }
  fitSceneryFootings(island);
  island.colliders.push(...lighthouseBridgePiers(island));
  for (const [index, side] of pinesRoadBridge(island).guards.entries()) {
    island.colliders.push(...accessSlabs(PINES_ROAD_BRIDGE_GUARD + index + '-', side, 1.22 * scale));
  }
  island.colliders.push(...fieldStackColliders(island));
  island.colliders.unshift(makeHeightfieldCollider(island));
  // The last round leaves only the mountain's highest scramble.
  const summit = island.pois.find(p => p.id === 'mt-gigga')!.center.y;
  island.tideLevels = [...[0, 3, 7, 12, 20, 32, 49, 70, 91].map(value => value * scale),
    Math.max(92 * scale, summit - 2 * scale)].sort((a, b) => a - b);
  return island;
}
export class IslandGenerator {
  constructor(private readonly defaults: IslandOptions = {}) {}
  generate(options: IslandOptions = {}): IslandData {
    return generateIsland({ ...this.defaults, ...options });
  }
}

/** Bilinear height, including the exact cut-and-fill alterations. */
export function heightAt(island: IslandData, x: number, z: number): number {
  return gridSample(island, x, z);
}
/** Area in m² sampled at cell centres. Monotonically nonincreasing for all tide heights. */
export function landAreaAtTideLevel(island: IslandData, level: number): number {
  if (!Number.isFinite(level)) throw new RangeError('Tide must be finite');
  let dryCells = 0;
  const n = island.resolution;
  for (let z = 0; z < n - 1; z++) for (let x = 0; x < n - 1; x++) {
    const base = gridIndex(n, x, z);
    const h = (island.heights[base]! + island.heights[base + 1]! +
      island.heights[base + n]! + island.heights[base + n + 1]!) * 0.25;
    if (h > level) dryCells++;
  }
  const cellSize = island.size / (n - 1);
  return dryCells * cellSize * cellSize;
}

/** Non-cryptographic, byte-for-byte deterministic fingerprint, including authored content. */
export function hashIsland(island: IslandData): string {
  let state = hashString(String(island.seed));
  const update = (n: number): void => {
    if (!Number.isFinite(n)) throw new Error('Nonfinite value in island');
    const value = Math.round(n * 1000);
    state = Math.imul(state ^ (value | 0), 16777619) >>> 0;
  };
  const updateText = (s: string): void => {
    for (let i = 0; i < s.length; i++) update(s.charCodeAt(i));
  };
  update(island.size); update(island.resolution);
  for (const h of island.heights) update(h);
  for (const b of island.biomeMap) update(b);
  for (const z of island.zoneMap) update(z);
  for (const poi of island.pois) {
    updateText(poi.id); update(poi.center.x); update(poi.center.y); update(poi.center.z);
  }
  for (const road of island.roads) {
    updateText(road.id);
    for (const p of road.points) {
      update(p.x); update(p.y); update(p.z); update(Number(p.bridge));
    }
  }
  for (const prop of island.props) {
    updateText(prop.id); updateText(prop.kind);
    if (prop.homeStyle || prop.shopStyle) updateText((prop.homeStyle ?? prop.shopStyle)!);
    update(prop.transform.position.x); update(prop.transform.position.y);
    update(prop.transform.position.z); update(prop.transform.rotationY);
    if (prop.transform.rotationX !== undefined) update(prop.transform.rotationX);
    update(prop.size.x); update(prop.size.y); update(prop.size.z);
    update(prop.body.type === 'dynamic' ? prop.body.mass : 0);
    if (prop.restitution !== undefined) update(prop.restitution);
  }
  for (const street of island.streets ?? []) {
    updateText(street.id); update(street.width); update(street.sidewalk);
    for (const p of street.points) { update(p.x); update(p.z); }
    for (const court of street.courts) for (const piece of court.pieces) {
      updateText(piece.model); update(piece.bottom.x); update(piece.bottom.y); update(piece.bottom.z);
      update(piece.yaw); update(piece.length);
    }
  }
  for (const p of island.spawns) {
    update(p.position.x); update(p.position.y); update(p.position.z);
  }
  for (const p of island.relics) {
    update(p.position.x); update(p.position.y); update(p.position.z);
    updateText(p.category);
  }
  return state.toString(16).padStart(8, '0');
}

export function worldGridPositions(island: IslandData): Vec2[] {
  const result: Vec2[] = [];
  for (let z = 0; z < island.resolution; z++) for (let x = 0; x < island.resolution; x++) {
    result.push({ x: gridCoordinate(island.size, island.resolution, x),
      z: gridCoordinate(island.size, island.resolution, z) });
  }
  return result;
}
