import { CRITTERS, CRITTER_ORDER, JAMBOREE_GAMES, SWEETS, type Critter, type JamboreeGameId, type Sweet } from '../gameplay/jamboree';
import { biomeAt, terrainFaceHeight } from './terrain';
import { gigBoardPosition } from './gig-board-sites';
import { hashString } from './random';
import { winterlightGround, type WinterlightLayout } from './winterlight-layout';
import type { WonderLayout } from './wonder-layout';
import { makeDowntownPlacements } from './visual-downtown';
import { makeHoofingtonPlacements } from './visual-hoofington';
import type { IslandData, PoiDescriptor, PoiId, Transform, Vec2, Vec3 } from './types';

export interface SweetSite extends Sweet { position: Vec3; yaw: number }
export interface CaneSite { critter: Critter; district: PoiId; position: Vec3; yaw: number }
export interface JamboreeGameSite {
  id: JamboreeGameId; district: PoiId; position: Vec3;
  /** Local +Z faces the Great Snowgoat. */
  yaw: number;
  /** Clear ground around `position`, in world metres. */
  radius: number;
  scale: number;
}
export const COOKIE_SCENES = ['ring', 'choir', 'snowfight', 'sledders', 'band', 'waver'] as const;
export type CookieSceneKind = (typeof COOKIE_SCENES)[number];
/** A little gingerbread tableau. Purely decoration: it has no collider and no rules. */
export interface CookieSceneSite {
  id: string; kind: CookieSceneKind; district: PoiId; position: Vec3; yaw: number; radius: number; seed: number;
}
export interface PlazaSite { position: Vec3; yaw: number; radius: number; poles: Vec3[] }
export interface JamboreeLayout {
  sweets: SweetSite[];
  canes: CaneSite[];
  games: JamboreeGameSite[];
  scenes: CookieSceneSite[];
  /** The Snowgoat's own party ground, when the Snowgoat has a site. */
  plaza?: PlazaSite;
}

/** Local metres of clear ground each tableau needs. */
export const COOKIE_SCENE_RADIUS: Readonly<Record<CookieSceneKind, number>> = {
  ring: 2.5, choir: 2.4, snowfight: 3.2, sledders: 3, band: 2.8, waver: .8,
};
/** How level each game's ground must be: the height spread across its footprint, in local metres. */
const GAME_FLATNESS: Readonly<Record<JamboreeGameId, number>> = {
  'cookie-bowl': .7, 'peekaboo-presents': 1, 'jingle-jump': .7, 'great-cracker': .9, 'sky-doodle': 1.2,
};
const DISTRICT_SCENES: readonly CookieSceneKind[] = ['ring', 'waver', 'choir', 'waver', 'snowfight', 'waver',
  'sledders', 'waver', 'band', 'waver', 'waver'];
const UNBUILDABLE: readonly string[] = ['ocean', 'freshwater', 'cliff'];
const TAU = Math.PI * 2;
const turn = (key: string): number => hashString(key) / 4294967296 * TAU;

interface Reserved { x: number; z: number; radius: number }

/** Height spread across a round footprint. */
function spread(island: IslandData, x: number, z: number, radius: number): number {
  let low = Infinity, high = -Infinity;
  for (let ring = 0; ring <= 2; ring++) {
    const count = ring ? 6 : 1;
    for (let i = 0; i < count; i++) {
      const angle = i / count * TAU + ring, reach = radius * ring / 2;
      const height = terrainFaceHeight(island, x + Math.cos(angle) * reach, z + Math.sin(angle) * reach);
      low = Math.min(low, height); high = Math.max(high, height);
    }
  }
  return high - low;
}

/** Walk outwards from a target in widening rings until a spot is accepted. `quick` rejects
 * cheaply; only spots that pass it count against the budget of full ground checks. */
function search(target: Vec2, phase: number, step: number, rings: number, budget: number,
  quick: (x: number, z: number) => boolean, accept: (x: number, z: number) => Vec3 | undefined): Vec3 | undefined {
  let checked = 0;
  for (let ring = 0; ring <= rings; ring++) {
    const count = ring ? Math.max(6, Math.round(ring * TAU * .9)) : 1;
    for (let j = 0; j < count; j++) {
      const angle = phase + j / count * TAU;
      const x = target.x + Math.sin(angle) * ring * step, z = target.z + Math.cos(angle) * ring * step;
      if (!quick(x, z)) continue;
      if (++checked > budget) return undefined;
      const spot = accept(x, z);
      if (spot) return spot;
    }
  }
  return undefined;
}

/** The shared festival ground test walks every road, prop and collider on the island. This
 * hands it only the neighbourhood: each view keeps whatever could reach a footprint of up to
 * eight metres inside its cell, so the answer is the same as asking the whole island. */
export function jamboreeGroundView(island: IslandData): (x: number, z: number) => IslandData {
  const scale = island.size / 600;
  const cell = 48 * scale, margin = 9 * scale, views = new Map<string, IslandData>();
  return (x: number, z: number): IslandData => {
    const i = Math.floor(x / cell), j = Math.floor(z / cell), key = i + ',' + j;
    let local = views.get(key);
    if (!local) {
      const cx = (i + .5) * cell, cz = (j + .5) * cell, half = cell / 2;
      const near = (transform: Transform, size: Vec3): boolean => {
        const extent = Math.hypot(size.x, size.z) / 2 + half + margin;
        return Math.abs(transform.position.x - cx) <= extent && Math.abs(transform.position.z - cz) <= extent;
      };
      const reaches = (a: Vec2, b: Vec2, width: number): boolean => {
        const pad = half + margin + width / 2;
        return Math.min(a.x, b.x) <= cx + pad && Math.max(a.x, b.x) >= cx - pad &&
          Math.min(a.z, b.z) <= cz + pad && Math.max(a.z, b.z) >= cz - pad;
      };
      // A road becomes just its nearby spans. The Dam's own roads stay whole: they shape its reservoir bank.
      const spans = <T extends { points: Vec2[]; width: number }>(road: T): T[] => {
        const kept: T[] = [];
        for (let k = 1; k < road.points.length; k++) {
          const a = road.points[k - 1]!, b = road.points[k]!;
          if (reaches(a, b, road.width)) kept.push({ ...road, points: [a, b] } as T);
        }
        return kept;
      };
      local = { ...island,
        roads: island.roads.flatMap(road => road.from === 'the-dam' || road.to === 'the-dam' ? [road] : spans(road)),
        localStreets: island.localStreets?.flatMap(spans),
        streets: island.streets?.flatMap(street => [
          ...spans({ ...street, walks: [] }),
          { ...street, points: [], walks: street.walks.filter(walk => reaches(walk.from, walk.to, walk.width)) },
        ]),
        props: island.props.filter(prop => near(prop.transform, prop.size)),
        colliders: island.colliders.filter(collider => collider.shape === 'heightfield' || near(collider.transform, collider.size)) };
      views.set(key, local);
    }
    return local;
  };
}

/** The district a point belongs to: the one whose edge it is deepest inside, or nearest to. */
export function jamboreeDistrict(island: IslandData, point: Vec2): PoiId {
  let best: PoiDescriptor | undefined, nearest = Infinity;
  for (const poi of island.pois) {
    const distance = Math.hypot(poi.center.x - point.x, poi.center.z - point.z) - poi.radius;
    if (distance < nearest) { nearest = distance; best = poi; }
  }
  return best?.id ?? 'hoofington';
}

/** Deterministic, best-effort placement for the whole Jamboree. Anything that has no safe
 * room is left out rather than squeezed somewhere unsafe, and a fault in one part never
 * takes the rest with it: this function does not throw. */
export function placeJamboree(island: IslandData, festival: WinterlightLayout, wonders: WonderLayout,
  parcels: ReadonlyArray<{ position: Vec3 }> = [], excluded: readonly Vec2[] = []): JamboreeLayout {
  const scale = island.size / 600;
  const layout: JamboreeLayout = { sweets: [], canes: [], games: [], scenes: [] };
  const reserved: Reserved[] = [];
  const reserve = (at: Vec2, radius: number): void => { reserved.push({ x: at.x, z: at.z, radius }); };
  try {
    for (const p of excluded) reserve(p, 4.5 * scale);
    for (const p of island.spawns) reserve(p.position, 4 * scale);
    for (const p of island.relics) reserve(p.position, 3 * scale);
    for (const p of island.townSites ?? []) reserve(p, 3.4 * scale);
    for (const p of island.pois) reserve(gigBoardPosition(island, p), 5 * scale);
    for (const p of festival.items) reserve(p.position, 3 * scale);
    for (const p of festival.stations) reserve(p.position, p.radius + 3 * scale);
    for (const p of wonders.sites) {
      // Decorative cookies keep well away from the runaway gingerbread chase, so nobody chases the wrong one.
      reserve(p.position, Math.max(p.radius, p.arena * .55) + (p.id === 'gingerbread-runaways' ? 9 : 2) * scale);
      for (const gate of p.gates ?? []) reserve(gate.position, 4 * scale);
    }
    for (const p of parcels) reserve(p.position, 3 * scale);
  } catch {
    // A malformed island still gets whatever the checks below can place.
  }
  // The painted districts stand shade trees, bushes, planters and market stalls that are scenery only. They
  // have no prop or collider, so the ground checks below cannot see them: keep clear of each one by hand.
  for (const painted of [makeHoofingtonPlacements, makeDowntownPlacements]) {
    try {
      for (const piece of painted(island)) {
        if (piece.source || piece.model === 'lights') continue;
        // A party may sit under a shade tree's crown, but never around its trunk.
        reserve(piece.position, /^oak/.test(piece.model) ? Math.max(.9 * scale, piece.size.x * .1)
          : Math.hypot(piece.size.x, piece.size.z) / 2);
      }
    } catch {
      // An island without that district has none of its scenery to avoid.
    }
  }

  const free = (x: number, z: number, radius: number, gap: number): boolean => {
    if (!Number.isFinite(x) || !Number.isFinite(z) || Math.max(Math.abs(x), Math.abs(z)) + radius > island.size / 2 - 2 * scale) return false;
    for (const p of reserved) {
      const reach = p.radius + radius + gap;
      if ((x - p.x) ** 2 + (z - p.z) ** 2 < reach * reach) return false;
    }
    return terrainFaceHeight(island, x, z) > island.seaLevel + .8 * scale && !UNBUILDABLE.includes(biomeAt(island, x, z));
  };
  const view = jamboreeGroundView(island);
  const ground = (x: number, z: number, radius: number): Vec3 | undefined => {
    const y = winterlightGround(view(x, z), { x, z }, radius);
    return y === undefined ? undefined : { x, y, z };
  };
  const byDistance = (from: Vec2): PoiDescriptor[] => [...island.pois].sort((a, b) =>
    Math.hypot(a.center.x - from.x, a.center.z - from.z) - Math.hypot(b.center.x - from.x, b.center.z - from.z));
  const facing = (from: Vec2, to: Vec2, fallback: number): number =>
    Math.hypot(to.x - from.x, to.z - from.z) < 1e-3 ? fallback : Math.atan2(to.x - from.x, to.z - from.z);

  const snowgoat = festival.stations.find(station => station.kind === 'snowman');
  const hub: Vec2 = snowgoat?.position ?? island.pois[0]?.center ?? { x: 0, z: 0 };

  // The five games gather round the Snowgoat; a crowded village sends them to the nearest open ground.
  try {
    const hubs = [{ at: hub, rings: 60 }, ...byDistance(hub).map(poi => ({ at: poi.center as Vec2, rings: Math.ceil((poi.radius / scale + 45) / 3) }))];
    for (const game of JAMBOREE_GAMES) {
      const radius = game.radius * scale, phase = turn(game.id + ':jamboree');
      let spot: Vec3 | undefined;
      for (const centre of hubs) {
        spot = search(centre.at, phase, 3 * scale, centre.rings, 900, (x, z) => free(x, z, radius, 3 * scale), (x, z) => {
          const at = ground(x, z, radius);
          return at && spread(island, x, z, radius) <= GAME_FLATNESS[game.id] * scale ? at : undefined;
        });
        if (spot) break;
      }
      if (!spot) continue;
      layout.games.push({ id: game.id, district: jamboreeDistrict(island, spot), position: spot,
        yaw: facing(spot, hub, phase), radius, scale });
      reserve(spot, radius);
    }
  } catch {
    // Games that were placed before the fault stay.
  }

  // One giant themed cane for each critter, in the critter's own district where there is room.
  try {
    for (const critter of CRITTER_ORDER) {
      const home = island.pois.find(poi => poi.id === CRITTERS[critter].district);
      const phase = turn(critter + ':cane');
      for (const poi of home ? [home, ...byDistance(home.center).filter(other => other !== home)] : island.pois) {
        const target = { x: poi.center.x + Math.sin(phase) * poi.radius * .55, z: poi.center.z + Math.cos(phase) * poi.radius * .55 };
        const spot = search(target, phase, 2.5 * scale, Math.ceil((poi.radius / scale + 40) / 2.5), 900,
          (x, z) => free(x, z, 1.5 * scale, 4 * scale), (x, z) => ground(x, z, 1.5 * scale));
        if (!spot) continue;
        layout.canes.push({ critter, district: poi.id, position: spot, yaw: facing(spot, poi.center, phase) });
        reserve(spot, 2 * scale);
        break;
      }
    }
  } catch {
    // A critter without a cane simply waits for a later island.
  }

  // Stockings and candy canes first, then a trail of sweets leading to each stocking.
  try {
    const candies: SweetSite[] = [];
    for (const sweet of SWEETS) {
      if (sweet.kind === 'candy') continue;
      const poi = island.pois.find(entry => entry.id === sweet.district);
      if (!poi) continue;
      const reach = poi.radius * sweet.distance;
      const target = { x: poi.center.x + Math.sin(sweet.angle) * reach, z: poi.center.z + Math.cos(sweet.angle) * reach };
      const spot = search(target, sweet.angle, 2 * scale, Math.ceil((poi.radius / scale + 70) / 2), 700,
        (x, z) => free(x, z, 1.1 * scale, 4 * scale), (x, z) => ground(x, z, 1.1 * scale));
      if (!spot) continue;
      const site: SweetSite = { ...sweet, position: spot, yaw: facing(spot, poi.center, sweet.angle) };
      layout.sweets.push(site);
      reserve(spot, 1.1 * scale);
      if (sweet.kind !== 'stocking') continue;
      const steps = SWEETS.filter(candy => candy.trail === sweet.id).sort((a, b) => (a.step ?? 0) - (b.step ?? 0));
      // Try a few headings and keep the one that lays the longest unbroken trail.
      let trail: Vec3[] = [];
      for (let attempt = 0; attempt < 12 && trail.length < steps.length; attempt++) {
        const heading = turn(sweet.id + ':trail') + attempt * TAU / 12 * 5, laid: Vec3[] = [];
        let previous = spot;
        for (let step = 0; step < steps.length; step++) {
          const bend = heading + step * .32 * (attempt % 2 ? -1 : 1), from: Vec3 = previous;
          const ideal = { x: from.x + Math.sin(bend) * 5.2 * scale, z: from.z + Math.cos(bend) * 5.2 * scale };
          const next = search(ideal, bend, 1.1 * scale, 3, 40,
            (x, z) => free(x, z, .6 * scale, 1.4 * scale) && !laid.some(p => Math.hypot(p.x - x, p.z - z) < 3 * scale),
            (x, z) => {
              const at = ground(x, z, .6 * scale);
              return at && Math.abs(at.y - from.y) < 2.2 * scale ? at : undefined;
            });
          if (!next) break;
          laid.push(next); previous = next;
        }
        if (laid.length > trail.length) trail = laid;
      }
      for (const [index, candy] of steps.entries()) {
        // A broken trail still hides its last sweets close to the stocking.
        const at = trail[index] ?? search(spot, sweet.angle + index * 2.1, 1.8 * scale, 8, 120,
          (x, z) => free(x, z, .6 * scale, 1.4 * scale) && !candies.some(p => Math.hypot(p.position.x - x, p.position.z - z) < 3 * scale),
          (x, z) => ground(x, z, .6 * scale));
        if (!at) continue;
        const placed: SweetSite = { ...candy, position: at, yaw: facing(at, spot, sweet.angle) };
        candies.push(placed);
        reserve(at, .6 * scale);
      }
    }
    layout.sweets.push(...candies);
    // Journal order follows the catalogue, not the planner's priorities.
    const order = new Map(SWEETS.map((sweet, index) => [sweet.id, index]));
    layout.sweets.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  } catch {
    // Sweets placed before the fault stay findable.
  }

  // The Snowgoat's party ground: candy poles for the light strings, where the ground is clear.
  try {
    if (snowgoat) {
      const poles: Vec3[] = [];
      for (let i = 0; i < 6; i++) {
        // Each pole takes the first clear spot along its spoke.
        for (const [out, lean] of [[4.4, 0], [5.6, 0], [3.4, 0], [5, .22], [5, -.22], [6.8, 0]] as const) {
          const angle = snowgoat.yaw + (i + .5) * TAU / 6 + lean, reach = snowgoat.radius + out * scale;
          const pole = ground(snowgoat.position.x + Math.sin(angle) * reach, snowgoat.position.z + Math.cos(angle) * reach, .5 * scale);
          if (!pole || Math.abs(pole.y - snowgoat.position.y) > 1.6 * scale) continue;
          poles.push(pole);
          break;
        }
      }
      layout.plaza = { position: snowgoat.position, yaw: snowgoat.yaw, radius: snowgoat.radius, poles };
      for (const pole of poles) reserve(pole, .8 * scale);
    }
  } catch {
    // The plaza is dressing only.
  }

  // Gingerbread folk all over: a handful of tableaux and lone wavers in every district.
  try {
    const crowded = (x: number, z: number, room: number): boolean =>
      layout.scenes.some(scene => Math.hypot(scene.position.x - x, scene.position.z - z) < scene.radius + room);
    // The Snowgoat's own party: a ring dance and a band, as close to the plaza as the ground allows.
    if (snowgoat) for (const [index, kind] of (['ring', 'band', 'choir'] as const).entries()) {
      const id = 'cookies-plaza-' + kind, radius = COOKIE_SCENE_RADIUS[kind] * scale, phase = snowgoat.yaw + index * TAU / 3 + .5;
      const reach = snowgoat.radius + radius + 5 * scale;
      const target = { x: snowgoat.position.x + Math.sin(phase) * reach, z: snowgoat.position.z + Math.cos(phase) * reach };
      const spot = search(target, phase, 2 * scale, 10, 260,
        (x, z) => free(x, z, radius, 1.5 * scale) && !crowded(x, z, radius + 2 * scale),
        (x, z) => {
          const at = ground(x, z, radius);
          return at && spread(island, x, z, radius) <= .6 * scale ? at : undefined;
        });
      if (!spot) continue;
      layout.scenes.push({ id, kind, district: jamboreeDistrict(island, spot), position: spot, yaw: facing(spot, snowgoat.position, phase), radius, seed: hashString(id) });
      reserve(spot, radius);
    }
    for (const poi of island.pois) {
      for (const [index, kind] of DISTRICT_SCENES.entries()) {
        const id = `cookies-${poi.id}-${index}`, seed = hashString(id), phase = turn(id);
        const radius = COOKIE_SCENE_RADIUS[kind] * scale;
        const reach = poi.radius * (.18 + .8 * ((index * 7 + 3) % DISTRICT_SCENES.length) / DISTRICT_SCENES.length);
        const target = { x: poi.center.x + Math.sin(phase) * reach, z: poi.center.z + Math.cos(phase) * reach };
        const spot = search(target, phase, 2.2 * scale, 26, kind === 'waver' ? 120 : 320,
          (x, z) => free(x, z, radius, 1.5 * scale) && !crowded(x, z, radius + 9 * scale),
          (x, z) => {
            const at = ground(x, z, radius);
            return at && spread(island, x, z, radius) <= .6 * scale ? at : undefined;
          });
        if (!spot) continue;
        layout.scenes.push({ id, kind, district: poi.id, position: spot, yaw: facing(spot, poi.center, phase), radius, seed });
        reserve(spot, radius);
      }
    }
    // A greeter waves beside every festival stop and every game.
    const greet = (id: string, at: Vec3, clear: number): void => {
      const phase = turn(id + ':greeter'), radius = COOKIE_SCENE_RADIUS.waver * scale;
      for (let j = 0; j < 12; j++) {
        const angle = phase + j / 12 * TAU, reach = clear + 1.8 * scale;
        const x = at.x + Math.sin(angle) * reach, z = at.z + Math.cos(angle) * reach;
        if (crowded(x, z, 2 * scale) || layout.sweets.some(p => Math.hypot(p.position.x - x, p.position.z - z) < 1.8 * scale) ||
          layout.canes.some(p => Math.hypot(p.position.x - x, p.position.z - z) < 3 * scale) ||
          festival.items.some(p => Math.hypot(p.position.x - x, p.position.z - z) < 2 * scale) ||
          parcels.some(p => Math.hypot(p.position.x - x, p.position.z - z) < 2.4 * scale)) continue;
        const spot = ground(x, z, radius);
        if (!spot || Math.abs(spot.y - at.y) > 1.5 * scale) continue;
        layout.scenes.push({ id: 'greeter-' + id, kind: 'waver', district: jamboreeDistrict(island, spot), position: spot,
          yaw: facing(spot, at, phase) + Math.PI, radius, seed: hashString(id) });
        return;
      }
    };
    for (const station of festival.stations) if (station.kind !== 'snowman') greet(station.id, station.position, station.radius);
    for (const game of layout.games) greet(game.id, game.position, game.radius);
  } catch {
    // Decoration never blocks the event.
  }
  return layout;
}
