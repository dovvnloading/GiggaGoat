import { WONDERS, generateHollyMaze, SLALOM, CATCH, CHASE, HERD, DOCK_SIZE, BEAM_SIZE,
  type HollyMaze, type WonderDefinition, type WonderId } from '../gameplay/winterlight-wonders';
import { biomeAt, riverAt, segmentProjection, terrainFaceHeight } from './terrain';
import { gigBoardPosition } from './gig-board-sites';
import { hashString } from './random';
import { distanceFromBox, winterlightGround, type WinterlightLayout } from './winterlight-layout';
import type { IslandData, Transform, Vec2, Vec3 } from './types';

/** Local metres (before island scale) for every puzzle's footprint. */
export const WONDER_GEOMETRY = {
  mazeCell: 2.7,
  mazeSizes: [7, 6, 5] as const,
  dockCells: [1.8, 1.6] as const,
  beamCell: 1.6,
  bellArc: 3.3,
  penRadius: HERD.pen,
} as const;

export interface SlalomGate { position: Vec3; yaw: number }
export interface WonderSite extends WonderDefinition {
  position: Vec3;
  /** Local +Z faces the district (or, on the slalom, straight down the mountain). */
  yaw: number;
  /** Clear ground around `position`, in world metres. */
  radius: number;
  /** Runner arena for the chase, round-up and sleigh drop, in world metres. */
  arena: number;
  scale: number;
  maze?: { maze: HollyMaze; cell: number };
  dockCell?: number;
  gates?: SlalomGate[];
  courseLength?: number;
}
export interface WonderLayout { sites: WonderSite[] }

interface Blocker { transform: Transform; size: Vec3 }
const SOFT = new Set(['grass-tuft', 'flower', 'mushroom', 'fern']);

/** Static boxes near a point, for runners and arena checks. Small ground cover is ignored. */
export function wonderBlockers(island: IslandData, centre: Vec2, reach: number): Blocker[] {
  const near = (t: Transform, s: Vec3): boolean =>
    Math.abs(t.position.x - centre.x) < reach + Math.hypot(s.x, s.z) && Math.abs(t.position.z - centre.z) < reach + Math.hypot(s.x, s.z);
  return [
    ...island.props.filter(p => !SOFT.has(p.kind) && near(p.transform, p.size)).map(p => ({ transform: p.transform, size: p.size })),
    ...island.colliders.flatMap(c => c.shape !== 'heightfield' && near(c.transform, c.size) ? [{ transform: c.transform, size: c.size }] : []),
  ];
}

/** Dry, gentle, uncluttered ground a little runner can cross. */
export function wonderOpenGround(island: IslandData, blockers: readonly Blocker[], x: number, z: number,
  clearance = .45): boolean {
  const scale = island.size / 600;
  if (!Number.isFinite(x) || !Number.isFinite(z) || Math.max(Math.abs(x), Math.abs(z)) > island.size / 2 - 2 * scale) return false;
  const h = terrainFaceHeight(island, x, z);
  if (h < island.seaLevel + .5 * scale || ['ocean', 'freshwater', 'cliff'].includes(biomeAt(island, x, z))) return false;
  const river = riverAt({ x, z }, island.river);
  if (river.distance < river.width / 2 + .6 * scale) return false;
  for (const [dx, dz] of [[.7, 0], [-.7, 0], [0, .7], [0, -.7]] as const) {
    if (Math.abs(terrainFaceHeight(island, x + dx * scale, z + dz * scale) - h) > .55 * scale) return false;
  }
  for (const b of blockers) {
    const top = b.transform.position.y + b.size.y / 2, bottom = b.transform.position.y - b.size.y / 2;
    if (top < h + .12 * scale || bottom > h + 2.6 * scale) continue;
    if (distanceFromBox({ x, z }, b.transform, b.size) < clearance * scale) return false;
  }
  return true;
}

/** Share of an arena's sample ring that is open ground. */
function openness(island: IslandData, blockers: readonly Blocker[], centre: Vec2, radius: number): number {
  let open = 0, total = 0;
  for (const ring of [.35, .65, .95]) for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2 + ring;
    total++;
    if (wonderOpenGround(island, blockers, centre.x + Math.cos(a) * radius * ring, centre.z + Math.sin(a) * radius * ring)) open++;
  }
  return open / total;
}

/** Height spread across a square footprint of local half-size `half` (world metres). */
function flatness(island: IslandData, centre: Vec2, yaw: number, half: number): number {
  let low = Infinity, high = -Infinity;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
    const lx = i / 2 * half, lz = j / 2 * half;
    const h = terrainFaceHeight(island, centre.x + lx * c + lz * s, centre.z - lx * s + lz * c);
    low = Math.min(low, h); high = Math.max(high, h);
  }
  return high - low;
}

/** A strip of road, street or pavement, widened by the clearance a gate pole keeps from it. */
interface Lane { a: Vec2; b: Vec2; half: number }
function routeLanes(island: IslandData, centre: Vec2, reach: number): Lane[] {
  const scale = island.size / 600, lanes: Lane[] = [];
  const add = (a: Vec2, b: Vec2, half: number): void => {
    if (Math.min(a.x, b.x) - half > centre.x + reach || Math.max(a.x, b.x) + half < centre.x - reach ||
      Math.min(a.z, b.z) - half > centre.z + reach || Math.max(a.z, b.z) + half < centre.z - reach) return;
    lanes.push({ a, b, half });
  };
  for (const road of [...island.roads, ...(island.localStreets ?? []), ...(island.streets ?? [])]) {
    for (let i = 1; i < road.points.length; i++) add(road.points[i - 1]!, road.points[i]!, road.width / 2 + .5 * scale);
  }
  for (const street of island.streets ?? []) for (const walk of street.walks) add(walk.from, walk.to, walk.width / 2 + .3 * scale);
  return lanes;
}

/** A gate stands on the slope itself: both poles on open, dry ground and level with each
 * other, clear of every road and pavement, and the run through it no steeper than a goat can take at speed. */
function gateGround(island: IslandData, blockers: readonly Blocker[], lanes: readonly Lane[], x: number, z: number,
  heading: number): number | undefined {
  const scale = island.size / 600, half = SLALOM.width / 2 * scale;
  const lx = Math.cos(heading), lz = -Math.sin(heading), heights: number[] = [];
  for (const side of [-1, 0, 1]) {
    const px = x + lx * half * side, pz = z + lz * half * side;
    if (!wonderOpenGround(island, blockers, px, pz, .55)) return;
    heights.push(terrainFaceHeight(island, px, pz));
  }
  if (Math.abs(heights[0]! - heights[2]!) > .8 * scale) return;
  const fx = Math.sin(heading) * 2 * scale, fz = Math.cos(heading) * 2 * scale;
  if (Math.abs(terrainFaceHeight(island, x + fx, z + fz) - terrainFaceHeight(island, x - fx, z - fz)) > 2.6 * scale) return;
  // Candy canes never stand in a road, a street or on a pavement.
  for (const side of [-1, 1]) {
    const pole = { x: x + lx * half * side, z: z + lz * half * side };
    if (lanes.some(lane => segmentProjection(pole, lane.a, lane.b).distance < lane.half)) return;
  }
  // The rigid gate sits on its lower pole, so neither candy cane floats.
  return Math.min(...heights);
}

const angleBetween = (a: number, b: number): number => Math.atan2(Math.sin(a - b), Math.cos(a - b));
/** Course turns tried at each gate (radians), straight on first. */
const SLALOM_TURNS = [0, -.25, .25, -.5, .5, -.8, .8] as const;

/** Lay a gate course down the hill from the start hut. Each gate takes the most downhill open
 * spot ahead, turning to skirt trees, rocks and water, but the run never doubles back. */
export function slalomCourse(island: IslandData, start: Vec3,
  blockers: readonly Blocker[] = wonderBlockers(island, start, (SLALOM.gates + 1) * SLALOM.spacing * island.size / 600)):
  { gates: SlalomGate[]; length: number; yaw: number } | undefined {
  const scale = island.size / 600;
  const lanes = routeLanes(island, start, ((SLALOM.gates + 1) * SLALOM.spacing + SLALOM.width) * scale);
  let fallLine = 0, bestDrop = -Infinity;
  for (let i = 0; i < 24; i++) {
    const a = i / 24 * Math.PI * 2;
    const drop = start.y - terrainFaceHeight(island, start.x + Math.sin(a) * 24 * scale, start.z + Math.cos(a) * 24 * scale);
    if (drop > bestDrop) { bestDrop = drop; fallLine = a; }
  }
  if (bestDrop < .6 * scale) return;
  let heading = fallLine, previous: Vec3 = start, length = 0;
  const gates: SlalomGate[] = [];
  for (let g = 0; g < SLALOM.gates; g++) {
    const sway = (g % 2 ? 1 : -1) * SLALOM.sway * scale;
    let pick: { position: Vec3; yaw: number; score: number } | undefined;
    for (const turn of SLALOM_TURNS) {
      const yaw = heading + turn;
      if (Math.abs(angleBetween(yaw, fallLine)) > 1.9) continue;
      for (const nudge of [0, -1.6, 1.6, -3.2, 3.2]) {
        const x = previous.x + Math.sin(yaw) * SLALOM.spacing * scale + Math.cos(yaw) * (sway + nudge * scale);
        const z = previous.z + Math.cos(yaw) * SLALOM.spacing * scale - Math.sin(yaw) * (sway + nudge * scale);
        // Keep the run clear of its own start hut and earlier gates.
        if ([start, ...gates.map(gate => gate.position)].some(p => Math.hypot(p.x - x, p.z - z) < 7 * scale)) continue;
        const y = gateGround(island, blockers, lanes, x, z, yaw);
        if (y === undefined) continue;
        const score = (previous.y - y) / scale - Math.abs(turn) * 1.5 - Math.abs(nudge) * .2;
        if (!pick || score > pick.score) pick = { position: { x, y, z }, yaw, score };
      }
    }
    if (!pick) break;
    length += Math.hypot(pick.position.x - previous.x, pick.position.z - previous.z);
    gates.push({ position: pick.position, yaw: pick.yaw });
    heading = pick.yaw; previous = pick.position;
  }
  // A real run: most of the gates, and the finish clearly below the start hut.
  if (gates.length < 7 || start.y - gates[gates.length - 1]!.position.y < 1.5 * scale) return;
  return { gates, length: length / scale, yaw: fallLine };
}

const FOOTPRINT: Record<WonderDefinition['kind'], number> = {
  maze: 0, bells: 6.1, chase: 3.7, herd: 7.4, catch: 2.4, sokoban: 0, slalom: 2.8, lights: 5.7, riddle: 6.1, mirrors: 7.2,
};
const UNBUILDABLE: readonly string[] = ['ocean', 'freshwater', 'cliff'];
/** How far past its district's edge each kind may look for room (local metres). The maze is
 * big, and the lighthouse headland is steep rock, so the mirror floor walks inland to the meadow. */
const SEARCH_REACH: Partial<Record<WonderDefinition['kind'], number>> = { maze: 110, mirrors: 100 };
const ARENA: Partial<Record<WonderDefinition['kind'], number>> = { chase: CHASE.arena, herd: HERD.arena, catch: CATCH.radius + 1.2 };
/** How far from the district centre each wonder hopes to stand (local metres, rotated by its hash). */
const REACH: Record<WonderId, number> = {
  'holly-maze': 46, 'carol-bells': 14, 'gingerbread-runaways': 24, 'reindeer-roundup': 30, 'sleigh-drop': 26,
  'dock-shuffle': 22, 'bell-slalom': 30, 'lantern-lights': 18, 'frost-oracle': 26, 'starlight-beam': 22,
};

/** Deterministic placement for every wonder that fits. A wonder whose district has no
 * room is left out rather than squeezed somewhere unsafe; placement never throws. */
export function placeWonderSites(island: IslandData, festival?: WinterlightLayout, excluded: readonly Vec2[] = []): WonderLayout {
  const scale = island.size / 600, sites: WonderSite[] = [];
  const reserved: Array<Vec2 & { radius: number }> = [
    ...excluded.map(p => ({ x: p.x, z: p.z, radius: 4.5 * scale })),
    ...island.spawns.map(p => ({ ...p.position, radius: 3.5 * scale })),
    ...island.relics.map(p => ({ ...p.position, radius: 2.4 * scale })),
    ...(island.townSites ?? []).map(p => ({ ...p, radius: 3.4 * scale })),
    ...island.pois.map(p => ({ ...gigBoardPosition(island, p), radius: 4.8 * scale })),
    ...(festival?.stations ?? []).map(s => ({ ...s.position, radius: s.radius + 1.5 * scale })),
    ...(festival?.items ?? []).map(s => ({ ...s.position, radius: 1.6 * scale })),
  ];
  for (const definition of WONDERS) {
    try {
      const site = placeOne(island, definition, reserved, scale);
      if (!site) continue;
      sites.push(site);
      reserved.push({ ...site.position, radius: Math.max(site.radius, site.arena * .55) });
      for (const gate of site.gates ?? []) reserved.push({ ...gate.position, radius: SLALOM.width / 2 * scale + scale });
    } catch {
      // A malformed district must never take the rest of the island's wonders with it.
    }
  }
  return { sites };
}

function placeOne(island: IslandData, definition: WonderDefinition, reserved: ReadonlyArray<Vec2 & { radius: number }>,
  scale: number): WonderSite | undefined {
  const poi = island.pois.find(p => p.id === definition.district);
  if (!poi) return;
  const seed = hashString(definition.id + ':wonder'), phase = seed / 4294967296 * Math.PI * 2;
  const target = { x: poi.center.x + Math.cos(phase) * REACH[definition.id] * scale, z: poi.center.z + Math.sin(phase) * REACH[definition.id] * scale };
  const variants: Array<{ radius: number; mazeSize?: number; dockCell?: number }> = definition.kind === 'maze'
    ? WONDER_GEOMETRY.mazeSizes.map(n => ({ mazeSize: n, radius: n * WONDER_GEOMETRY.mazeCell / 2 * Math.SQRT2 + .7 }))
    : definition.kind === 'sokoban'
      ? WONDER_GEOMETRY.dockCells.map(c => ({ dockCell: c, radius: Math.hypot(DOCK_SIZE * c / 2 + 1.3, DOCK_SIZE * c / 2 - .2) + .9 }))
      : [{ radius: FOOTPRINT[definition.kind] }];
  const limit = poi.radius / scale + (SEARCH_REACH[definition.kind] ?? 70);
  const candidates: Array<Vec2 & { score: number }> = [];
  for (let r = 0; r <= limit; r += 2.5) {
    const count = Math.max(1, Math.ceil(r * 1.6));
    for (let j = 0; j < count; j++) {
      const a = phase + j / count * Math.PI * 2;
      const x = poi.center.x + Math.cos(a) * r * scale, z = poi.center.z + Math.sin(a) * r * scale;
      candidates.push({ x, z, score: Math.hypot(x - target.x, z - target.z) / scale + r * .06 });
    }
  }
  candidates.sort((a, b) => a.score - b.score);
  const arena = (ARENA[definition.kind] ?? 0) * scale;
  const blockers = arena ? wonderBlockers(island, poi.center, limit * scale + arena + 4 * scale) : [];
  for (const variant of variants) {
    const radius = variant.radius * scale;
    let checked = 0;
    for (const point of candidates) {
      if (reserved.some(p => Math.hypot(p.x - point.x, p.z - point.z) < p.radius + radius + 2 * scale)) continue;
      // Sea, water and cliff are never a site, so they do not use up the search budget below.
      if (terrainFaceHeight(island, point.x, point.z) < island.seaLevel + .8 * scale ||
        UNBUILDABLE.includes(biomeAt(island, point.x, point.z))) continue;
      // A wonder belongs to its own district: never nearer another district's edge.
      const own = Math.hypot(poi.center.x - point.x, poi.center.z - point.z) - poi.radius;
      if (island.pois.some(p => p !== poi && Math.hypot(p.center.x - point.x, p.center.z - point.z) - p.radius < own)) continue;
      // Bound the work on hilly, crowded districts: the best thousand or so dry spots are plenty.
      if (++checked > 1500) break;
      const y = winterlightGround(island, point, radius);
      if (y === undefined) continue;
      const position = { x: point.x, y, z: point.z };
      let yaw = Math.atan2(poi.center.x - point.x, poi.center.z - point.z);
      if (!Number.isFinite(yaw) || (poi.center.x === point.x && poi.center.z === point.z)) yaw = phase;
      const site: WonderSite = { ...definition, position, yaw, radius, arena, scale };
      if (variant.mazeSize) {
        const half = variant.mazeSize * WONDER_GEOMETRY.mazeCell / 2 * scale;
        if (flatness(island, point, yaw, half) > 2.2 * scale) continue;
        site.maze = { maze: generateHollyMaze(variant.mazeSize, hashString('holly-maze:' + island.seed)), cell: WONDER_GEOMETRY.mazeCell };
      }
      if (variant.dockCell) {
        if (flatness(island, point, yaw, DOCK_SIZE * variant.dockCell / 2 * scale) > .9 * scale) continue;
        site.dockCell = variant.dockCell;
      }
      if (definition.kind === 'mirrors' && flatness(island, point, yaw, BEAM_SIZE * WONDER_GEOMETRY.beamCell / 2 * scale) > 1.2 * scale) continue;
      if (definition.kind === 'lights' && flatness(island, point, yaw, 3.4 * scale) > 1.1 * scale) continue;
      if (definition.kind === 'bells' && flatness(island, point, yaw, 4 * scale) > 1 * scale) continue;
      if (arena) {
        if (reserved.some(p => Math.hypot(p.x - point.x, p.z - point.z) < p.radius + arena * .6)) continue;
        if (openness(island, blockers, point, arena) < (definition.kind === 'catch' ? .8 : .62)) continue;
      }
      if (definition.kind === 'slalom') {
        const course = slalomCourse(island, position);
        if (!course) continue;
        if (course.gates.some(g => reserved.some(p => Math.hypot(p.x - g.position.x, p.z - g.position.z) < p.radius + SLALOM.width / 2 * scale))) continue;
        site.gates = course.gates; site.courseLength = course.length; site.yaw = course.yaw;
      }
      return site;
    }
  }
  return undefined;
}

/** World position of a site-local point (local metres), on the site's own height. */
export function wonderLocalToWorld(site: Pick<WonderSite, 'position' | 'yaw' | 'scale'>, lx: number, lz: number): Vec2 {
  const c = Math.cos(site.yaw), s = Math.sin(site.yaw);
  return { x: site.position.x + (lx * c + lz * s) * site.scale, z: site.position.z + (-lx * s + lz * c) * site.scale };
}
/** Site-local metres of a world point. */
export function wonderWorldToLocal(site: Pick<WonderSite, 'position' | 'yaw' | 'scale'>, x: number, z: number): Vec2 {
  const c = Math.cos(site.yaw), s = Math.sin(site.yaw), dx = (x - site.position.x) / site.scale, dz = (z - site.position.z) / site.scale;
  return { x: dx * c - dz * s, z: dx * s + dz * c };
}
