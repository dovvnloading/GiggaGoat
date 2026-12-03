import type { IslandData, PropColliderDescriptor, PropDescriptor, Vec3 } from './types';
import { terrainSurfaceHeight as capeSurface, exposeRoadBed, gridSample, seabedHeight, segmentProjection, stampRoad } from './terrain';
import { clamp } from './random';
import { accessGuard, sectionCenter, type AccessSection } from './access-path';

/** Centreline knots shared by the cape walking route and the visible dirt track. */
export const LIGHTHOUSE_FOOTPATH = [
  [-17, 4], [-15, 8], [-12, 10], [-8, 12], [-3, 10], [-3, 6], [-2, 2],
] as const;
export const LIGHTHOUSE_FISH_LANDING = { x: 6.5, z: 9.2 } as const;


export const LIGHTHOUSE_ACCESS_ID = 'lighthouse-access-';
export const LIGHTHOUSE_ACCESS_GUARD_ID = LIGHTHOUSE_ACCESS_ID + 'guard-';
const WALK_WIDTH = 2.75;
const GALLERY_RADIUS = 3.35;

/** Native heights of the shipped lighthouse mesh, after the renderer's fit. */
export function lighthouseModelY(tower: PropDescriptor, height: number): number {
  return tower.transform.position.y + (height / 29 - .5) * tower.size.y * .98;
}

export function lighthouseShaftRadius(tower: PropDescriptor, y: number): number {
  const level = clamp((y - lighthouseModelY(tower, 1.05)) /
    (lighthouseModelY(tower, 19.6) - lighthouseModelY(tower, 1.05)), 0, 1);
  return (3.75 - level * 1.10) * tower.size.x / 9 * .98;
}

/** The keeper's walk follows the shaft taper and joins the lantern gallery floor. */
export function lighthouseAccess(tower: PropDescriptor,
  surface: (x: number, z: number) => number): AccessSection[] {
  const { position } = tower.transform, scale = tower.size.y / 29;
  const steps = 48, startAngle = .42;
  const startY = surface(position.x + 8.15 * scale * Math.cos(startAngle),
    position.z + 8.15 * scale * Math.sin(startAngle)) - .045 * scale;
  const gallery = lighthouseModelY(tower, 19.95);
  return Array.from({ length: steps + 1 }, (_, step) => {
    const progress = step / steps;
    // Turn away from the mainland bridge so the low flight clears its landing.
    const angle = startAngle + progress * 2.65 * Math.PI;
    const rise = Math.min(1, progress / .875);
    const y = startY + (gallery - startY) * rise;
    const entrance = Math.max(0, 1 - progress / .18) ** 2;
    const collar = y > gallery - 1.05 * scale;
    const shaft = lighthouseShaftRadius(tower, y) + .12 * scale;
    const inner = Math.max(shaft, collar ? GALLERY_RADIUS * .98 * scale : 0);
    const overlap = .25 * scale * clamp((progress - .875) / .05, 0, 1);
    const inside = inner + (6.775 * scale - inner) * entrance;
    const at = (radius: number): Vec3 => ({
      x: position.x + Math.cos(angle) * radius,
      y,
      z: position.z + Math.sin(angle) * radius,
    });
    return { outer: at(inside + WALK_WIDTH * scale), inner: at(inside - overlap) };
  });
}

/** Checkpoint coordinates used by persisted Beacon Bleat offers. */
export function formerLighthouseAccess(tower: PropDescriptor,
  surface: (x: number, z: number) => number): AccessSection[] {
  const { position } = tower.transform;
  const scale = tower.size.y / 29;
  const startAngle = 0.42;
  const startRadius = 8.15 * scale;
  const startY = surface(position.x + startRadius * Math.cos(startAngle),
    position.z + startRadius * Math.sin(startAngle)) - 0.06 * scale;
  const beaconY = position.y + tower.size.y / 2 - 0.45 * scale;
  return Array.from({ length: 37 }, (_, step) => {
    const progress = step / 36;
    const angle = startAngle - progress * 2.5 * Math.PI;
    const y = startY + (beaconY - startY) * Math.min(1, progress / 0.94);
    const at = (radius: number): Vec3 => ({
      x: position.x + Math.cos(angle) * radius * scale,
      y,
      z: position.z + Math.sin(angle) * radius * scale,
    });
    return { outer: at(10.7), inner: at(5.6) };
  });
}

/** Leave the low entrance open and close the exposed end of the gallery. */
export function lighthouseGuards(path: readonly AccessSection[], scale: number): AccessSection[][] {
  const end = path.at(-1)!, previous = path.at(-2)!;
  return [accessGuard(path.slice(3), 'outer', scale), accessGuard([
    { outer: end.outer, inner: previous.outer }, { outer: end.inner, inner: previous.inner },
  ], 'outer', scale)];
}

/** Fit the solid shaft and lantern independently of the broad stone plinth. */
export function lighthouseUpperColliders(tower: PropDescriptor): PropColliderDescriptor[] {
  const { position } = tower.transform;
  const scale = tower.size.y / 29;
  const foot = lighthouseModelY(tower, 1.00), top = lighthouseModelY(tower, 19.95);
  const shaft = [foot, top].flatMap(y => Array.from({ length: 16 }, (_, i) => {
    const angle = i * Math.PI / 8;
    const radius = lighthouseShaftRadius(tower, y);
    return [radius * Math.cos(angle), y - foot, radius * Math.sin(angle)];
  }).flat());
  const cabinTop = lighthouseModelY(tower, 27.3);
  return [{
    id: tower.id + '-shaft', shape: 'convex', body: { type: 'static' }, surface: 'stone',
    transform: { position: { ...position, y: foot }, rotationY: 0 },
    size: { x: 7.35 * scale, y: top - foot, z: 7.35 * scale },
    vertices: Float32Array.from(shaft),
  }, {
    id: tower.id + '-lantern-cabin', shape: 'cylinder', body: { type: 'static' }, surface: 'metal',
    transform: { position: { ...position, y: (top + cabinTop) / 2 }, rotationY: 0 },
    size: { x: 4.56 * scale, y: cabinTop - top, z: 4.56 * scale },
  }];
}

export function lighthouseFlagPositions(sections: readonly AccessSection[],
  count: number, offset: number): Vec3[] {
  return Array.from({ length: count }, (_, i) => {
    const index = i === count - 1
      ? sections.length - 2 : Math.round((i + 1) * (sections.length - 1) / count) + offset;
    return sectionCenter(sections[index]!);
  });
}

/** Keep the tower solid below the surrounding uneven cape so a climb cannot enter underneath. */
export function lighthouseFoundationDepth(island: IslandData, tower: PropDescriptor): number {
  const radius = tower.size.x / 2;
  const { x, y, z } = tower.transform.position;
  const originalBottom = y - tower.size.y / 2;
  const nearby = Array.from({ length: 16 }, (_, i) => {
    const angle = i * Math.PI / 8;
    return gridSample(island, x + Math.cos(angle) * radius, z + Math.sin(angle) * radius);
  });
  return Math.max(0, originalBottom - Math.min(...nearby)) + 1.25 * island.size / 600;
}

export { capeSurface };

interface KeeperCottagePier {
  id: string;
  corners: Array<{ top: Vec3; foot: Vec3 }>;
}

/** Seat the two downhill sill corners, leaving the opening between them clear. */
export function keeperCottagePiers(island: IslandData, cottage: PropDescriptor): KeeperCottagePier[] {
  const { position, rotationY } = cottage.transform;
  const scale = island.size / 600;
  const c = Math.cos(rotationY), s = Math.sin(rotationY);
  const sill = position.y - cottage.size.y / 2;
  const cap = sill + .04 * scale;
  const sites: { id: string; corners: number[][] }[] = cottage.kind === 'house' ? [{
    id: 'lighthouse-north-house-stone-plinth',
    corners: [[-.49, -.49], [.49, -.49], [.49, .49], [-.49, .49]],
  }] : [-1, 1].map(side => {
    // The rendered sill ends at local x = .46 and z = plus or minus .425 of the descriptor.
    // Set the feet on final terrain, after the channel has been carved.
    const near = side < 0 ? -.425 : .27;
    const far = side < 0 ? -.27 : .425;
    return { id: 'lighthouse-keeper-cottage-pier-' + (side < 0 ? 'north' : 'south'),
      corners: [[.325, near], [.46, near], [.46, far], [.325, far]] };
  });
  return sites.flatMap(site => {
    let exposed = false;
    const corners = site.corners.map(([localX, localZ]) => {
        const dx = localX! * cottage.size.x, dz = localZ! * cottage.size.z;
        const x = position.x + c * dx + s * dz;
        const z = position.z - s * dx + c * dz;
        const surface = capeSurface(island, x, z);
        exposed ||= sill - surface > .12 * scale;
        return {
          top: { x, y: cap, z },
          foot: { x, y: Math.min(cap - .18 * scale, surface - .28 * scale), z },
        };
      });
    return exposed ? [{ id: site.id, corners }] : [];
  });
}

export const LIGHTHOUSE_DOCK_LANDING = 'lighthouse-dock-stone-landing-';

/** A short lateral landing joins the lowest cliff terrace to the first dock bay. */
export function lighthouseDockLanding(island: IslandData): AccessSection[] {
  const dock = island.props.find(prop => prop.poiId === 'old-lighthouse' && prop.kind === 'dock');
  if (!dock) return [];
  const scale = island.size / 600;
  const base = dock.transform.position;
  const deck = base.y + dock.size.y / 2;
  return [[-1.1, 1.35, -.015], [-3.6, 1.55, .16], [-6.7, 2.1, .44],
    [-9.6, 2.85, .38], [-12.5, 4.3, .15], [-14.6, 4.85, -.25]].map(([x, z, y]) => {
    const point = { x: base.x + x! * scale, y: deck + y! * scale, z: base.z + z! * scale };
    return { outer: { ...point, z: point.z + 1.38 * scale }, inner: { ...point, z: point.z - 1.38 * scale } };
  });
}

/** The end of the landing opens onto the cliff floor at the cave entrance. */
export function lighthouseDockGuard(landing: readonly AccessSection[], scale: number): AccessSection[] {
  return accessGuard(landing.slice(1, -2), 'outer', scale);
}

export function gradeLighthouseDockLanding(island: IslandData): void {
  const scale = island.size / 600;
  const points = lighthouseDockLanding(island).slice(1).map(section => {
    const point = sectionCenter(section);
    return { ...point, y: point.y - .24 * scale };
  });
  for (let i = 1; i < points.length; i++) stampRoad(island, points[i - 1]!, points[i]!, 2.9 * scale, []);
  exposeRoadBed(island, points.slice(0, 2), 2.75 * scale);
}

export function onLighthouseDockRoute(island: IslandData, at: { x: number; z: number }, radius: number): boolean {
  const decks = island.props.filter(prop => prop.poiId === 'old-lighthouse' && prop.kind === 'dock');
  for (const deck of decks) {
    const point = deck.transform.position;
    if (Math.abs(at.x - point.x) < deck.size.x / 2 + radius && Math.abs(at.z - point.z) < deck.size.z / 2 + radius) return true;
  }
  const landing = lighthouseDockLanding(island).map(sectionCenter);
  return landing.slice(1).some((point, i) =>
    segmentProjection(at, landing[i]!, point).distance < 1.38 * island.size / 600 + radius);
}

export function clearLighthouseDockRocks(island: IslandData): void {
  const scale = island.size / 600;
  const { center } = island.pois.find(poi => poi.id === 'old-lighthouse')!;
  const fishLanding = { x: center.x + LIGHTHOUSE_FISH_LANDING.x * scale,
    z: center.z + LIGHTHOUSE_FISH_LANDING.z * scale };
  const blocksLanding = (point: Vec3, radius: number) => onLighthouseDockRoute(island, point, radius) ||
    Math.hypot(point.x - fishLanding.x, point.z - fishLanding.z) < radius + 4.3 * scale;
  const cape = island.props.filter(prop => prop.poiId === 'old-lighthouse');
  for (const rock of cape) {
    if (rock.kind !== 'rock') continue;
    const at = rock.transform.position, radius = Math.hypot(rock.size.x, rock.size.z) / 2;
    if (!blocksLanding(at, radius)) continue;
    const shoulders = [2, 4, 6, 8].flatMap(reach => Array.from({ length: 8 }, (_, i) => {
      const angle = i * Math.PI / 4;
      const x = at.x + Math.cos(angle) * reach * scale, z = at.z + Math.sin(angle) * reach * scale;
      return { x, z, y: capeSurface(island, x, z) };
    }));
    const shoulder = shoulders.find(point => point.y > island.seaLevel - .7 * scale &&
      !blocksLanding(point, radius + .2 * scale) && cape.every(other => other === rock ||
        Math.hypot(other.transform.position.x - point.x, other.transform.position.z - point.z) >
          (other.size.x + rock.size.x) / 2 + .35 * scale));
    if (shoulder) Object.assign(at, shoulder, { y: shoulder.y + rock.size.y * .26 });
  }
}

/** Each frame spans two timber piles keyed into the seabed. */
export function lighthouseBridgePiers(island: IslandData): PropColliderDescriptor[] {
  const road = island.roads.find(route => route.id === 'whispering-pines--old-lighthouse');
  const points = road?.points.filter(point => point.bridge) ?? [];
  if (!road || points.length < 5) return [];
  const scale = island.size / 600;
  return [.24, .51, .76].flatMap((fraction, row) => {
    const index = Math.round(fraction * (points.length - 1));
    const point = points[index]!, a = points[index - 1]!, b = points[index + 1]!;
    const dx = b.x - a.x, dz = b.z - a.z;
    const offset = (road.width / 2 - .3 * scale) / Math.hypot(dx, dz);
    return [-1, 1].map((side, column) => {
      const x = point.x - side * dz * offset, z = point.z + side * dx * offset;
      const top = point.y - .28 * scale;
      const floor = Math.min(top - .6 * scale, seabedHeight(island, x, z) - .55 * scale);
      return { id: 'lighthouse-bridge-pile-' + row + '-' + column, shape: 'cuboid' as const,
        body: { type: 'static' as const }, size: { x: .53 * scale, y: top - floor, z: .53 * scale },
        transform: { position: { x, z, y: (top + floor) / 2 }, rotationY: Math.atan2(dx, dz) } };
    });
  });
}

/** Static hulls follow the same exposed masonry, without filling the cottage opening. */
export function keeperCottagePierColliders(island: IslandData,
  cottage: PropDescriptor): PropColliderDescriptor[] {
  return keeperCottagePiers(island, cottage).map(({ id, corners }) => {
    const points = corners.flatMap(({ top, foot }) => [top, foot]);
    const bounds = (axis: keyof Vec3) => points.map(point => point[axis]);
    const size = (axis: keyof Vec3) => {
      const values = bounds(axis);
      return Math.max(...values) - Math.min(...values);
    };
    const position = { ...corners[0]!.top };
    return {
      id, shape: 'convex', body: { type: 'static' },
      transform: { position, rotationY: 0 },
      size: { x: size('x'), y: size('y'), z: size('z') },
      vertices: Float32Array.from(points.flatMap(point => [
        point.x - position.x, point.y - position.y, point.z - position.z,
      ])),
    };
  });
}
