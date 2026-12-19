import { describe, expect, it } from 'vitest';
import { CRITTERS, CRITTER_ORDER, JAMBOREE_GAMES, SWEETS, jamboreeGame } from '../gameplay/jamboree';
import { generateIsland } from './island';
import { COOKIE_SCENES, COOKIE_SCENE_RADIUS, jamboreeDistrict, jamboreeGroundView, placeJamboree, type JamboreeLayout } from './jamboree-layout';
import { placeSnowParcels } from './snow-parcels';
import { terrainFaceHeight } from './terrain';
import type { IslandData, Vec2 } from './types';
import { makeDowntownPlacements } from './visual-downtown';
import { makeHoofingtonPlacements } from './visual-hoofington';
import { placeWinterlightSites, winterlightGround, type WinterlightLayout } from './winterlight-layout';
import { placeWonderSites, type WonderLayout } from './wonder-layout';

interface World { island: IslandData; festival: WinterlightLayout; wonders: WonderLayout; parcels: ReturnType<typeof placeSnowParcels>; layout: JamboreeLayout }
let shared: World | undefined;
/** One island and one placement serve every check: both are deterministic. */
function world(): World {
  if (shared) return shared;
  const island = generateIsland({ seed: 'billy-isle', resolution: 193 });
  const festival = placeWinterlightSites(island), wonders = placeWonderSites(island, festival, []);
  const parcels = placeSnowParcels(island, festival, wonders, []);
  return shared = { island, festival, wonders, parcels, layout: placeJamboree(island, festival, wonders, parcels, []) };
}
const apart = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.z - b.z);
const LONG = 90_000;

describe('Jamboree placement on Billy Isle', () => {
  it('gives all five games level, dry, uncrowded ground facing the Great Snowgoat', () => {
    const { island, festival, wonders, layout } = world(), scale = island.size / 600;
    expect(layout.games.map(game => game.id)).toEqual(JAMBOREE_GAMES.map(game => game.id));
    const snowgoat = festival.stations.find(station => station.kind === 'snowman')!;
    for (const site of layout.games) {
      for (const value of [site.position.x, site.position.y, site.position.z, site.yaw]) expect(Number.isFinite(value), site.id).toBe(true);
      expect(site.radius, site.id).toBe(jamboreeGame(site.id).radius * scale);
      expect(site.scale, site.id).toBe(scale);
      expect(winterlightGround(island, site.position, site.radius), site.id).toBe(site.position.y);
      expect(island.pois.some(poi => poi.id === site.district), site.id).toBe(true);
      // Local +Z looks at the Snowgoat, so every booth is laid out towards the party.
      const forward = { x: Math.sin(site.yaw), z: Math.cos(site.yaw) }, away = apart(site.position, snowgoat.position);
      const facing = ((snowgoat.position.x - site.position.x) * forward.x + (snowgoat.position.z - site.position.z) * forward.z) / away;
      expect(facing, site.id).toBeGreaterThan(.999);
      for (const other of layout.games) {
        if (other !== site) expect(apart(site.position, other.position), `${site.id} / ${other.id}`).toBeGreaterThan(site.radius + other.radius);
      }
      for (const station of festival.stations) expect(apart(site.position, station.position), `${site.id} / ${station.id}`).toBeGreaterThan(site.radius + station.radius);
      for (const wonder of wonders.sites) expect(apart(site.position, wonder.position), `${site.id} / ${wonder.id}`).toBeGreaterThan(site.radius + wonder.radius);
      for (const item of festival.items) expect(apart(site.position, item.position), `${site.id} / ${item.id}`).toBeGreaterThan(site.radius);
    }
  }, LONG);

  it('keeps clear of the painted districts’ scenery, which has no prop or collider to warn of it', () => {
    const { island, layout } = world(), scale = island.size / 600;
    const painted = [...makeHoofingtonPlacements(island), ...makeDowntownPlacements(island)]
      .filter(piece => !piece.source && piece.model !== 'lights');
    // Billy Isle really has such scenery, shade trees included: an empty list would prove nothing.
    expect(painted.filter(piece => piece.model.startsWith('oak')).length).toBeGreaterThan(2);
    const room = (piece: typeof painted[number]): number => piece.model.startsWith('oak')
      ? Math.max(.9 * scale, piece.size.x * .1) : Math.hypot(piece.size.x, piece.size.z) / 2;
    for (const piece of painted) {
      // No trunk, bush or stall inside a game: the Peekaboo presents once ringed a shade tree.
      for (const site of layout.games) expect(apart(site.position, piece.position), `${site.id} / ${piece.model}`).toBeGreaterThan(site.radius + room(piece));
      for (const cane of layout.canes) expect(apart(cane.position, piece.position), `${cane.critter} / ${piece.model}`).toBeGreaterThan(room(piece));
      for (const sweet of layout.sweets) expect(apart(sweet.position, piece.position), `${sweet.id} / ${piece.model}`).toBeGreaterThan(room(piece));
      for (const scene of layout.scenes) expect(apart(scene.position, piece.position), `${scene.kind} / ${piece.model}`).toBeGreaterThan(room(piece));
    }
  }, LONG);

  it('hides every sweet on safe ground, with a trail of candies near each stocking', () => {
    const { island, festival, parcels, layout } = world(), scale = island.size / 600;
    expect(layout.sweets.map(sweet => sweet.id)).toEqual(SWEETS.map(sweet => sweet.id));
    for (const [index, sweet] of layout.sweets.entries()) {
      expect(terrainFaceHeight(island, sweet.position.x, sweet.position.z), sweet.id).toBeGreaterThan(island.seaLevel);
      expect(Number.isFinite(sweet.position.y) && Number.isFinite(sweet.yaw), sweet.id).toBe(true);
      for (const other of layout.sweets.slice(index + 1)) expect(apart(sweet.position, other.position), `${sweet.id} / ${other.id}`).toBeGreaterThan(1.5 * scale);
      for (const item of festival.items) expect(apart(sweet.position, item.position), `${sweet.id} / ${item.id}`).toBeGreaterThan(3 * scale);
      for (const parcel of parcels) expect(apart(sweet.position, parcel.position), `${sweet.id} / ${parcel.id}`).toBeGreaterThan(3 * scale);
      for (const station of festival.stations) expect(apart(sweet.position, station.position), `${sweet.id} / ${station.id}`).toBeGreaterThan(station.radius);
      for (const game of layout.games) expect(apart(sweet.position, game.position), `${sweet.id} / ${game.id}`).toBeGreaterThan(game.radius);
    }
    for (const candy of layout.sweets.filter(sweet => sweet.kind === 'candy')) {
      const stocking = layout.sweets.find(sweet => sweet.id === candy.trail)!;
      expect(apart(candy.position, stocking.position), candy.id).toBeLessThan(30 * scale);
    }
    // A sample of the real ground checks: the placement's local views agree with the whole island.
    for (const sweet of layout.sweets.filter((_, index) => index % 8 === 0)) {
      expect(winterlightGround(island, sweet.position, (sweet.kind === 'candy' ? .6 : 1.1) * scale), sweet.id).toBe(sweet.position.y);
    }
  }, LONG);

  it('plants one themed cane for every critter, in its own district', () => {
    const { island, layout } = world(), scale = island.size / 600;
    expect(layout.canes.map(cane => cane.critter)).toEqual([...CRITTER_ORDER]);
    for (const [index, cane] of layout.canes.entries()) {
      expect(cane.district, cane.critter).toBe(CRITTERS[cane.critter].district);
      expect(winterlightGround(island, cane.position, 1.5 * scale), cane.critter).toBe(cane.position.y);
      for (const other of layout.canes.slice(index + 1)) expect(apart(cane.position, other.position)).toBeGreaterThan(20 * scale);
      for (const sweet of layout.sweets) expect(apart(cane.position, sweet.position), `${cane.critter} / ${sweet.id}`).toBeGreaterThan(2 * scale);
      for (const game of layout.games) expect(apart(cane.position, game.position), `${cane.critter} / ${game.id}`).toBeGreaterThan(game.radius);
    }
  }, LONG);

  it('fills the island with gingerbread folk, and dresses the Snowgoat’s plaza', () => {
    const { island, festival, layout } = world(), scale = island.size / 600;
    const snowgoat = festival.stations.find(station => station.kind === 'snowman')!;
    expect(layout.scenes.length).toBeGreaterThan(50);
    expect(new Set(layout.scenes.map(scene => scene.id)).size).toBe(layout.scenes.length);
    for (const kind of COOKIE_SCENES) expect(layout.scenes.some(scene => scene.kind === kind), kind).toBe(true);
    for (const poi of island.pois) {
      expect(layout.scenes.filter(scene => scene.district === poi.id).length, poi.id).toBeGreaterThan(2);
    }
    for (const scene of layout.scenes) {
      expect(scene.radius, scene.id).toBe(COOKIE_SCENE_RADIUS[scene.kind] * scale);
      expect(Number.isFinite(scene.position.y) && Number.isFinite(scene.yaw) && Number.isInteger(scene.seed), scene.id).toBe(true);
      // Decoration never stands on a game, a sweet or a quest landmark.
      for (const game of layout.games) expect(apart(scene.position, game.position), `${scene.id} / ${game.id}`).toBeGreaterThan(game.radius);
      for (const station of festival.stations) expect(apart(scene.position, station.position), `${scene.id} / ${station.id}`).toBeGreaterThan(station.radius);
      for (const sweet of layout.sweets) expect(apart(scene.position, sweet.position), `${scene.id} / ${sweet.id}`).toBeGreaterThan(1.2 * scale);
    }
    for (const game of layout.games) {
      expect(layout.scenes.some(scene => scene.id === 'greeter-' + game.id), game.id + ' greeter').toBe(true);
    }
    const plaza = layout.plaza!;
    expect(plaza.position).toEqual(snowgoat.position);
    expect(plaza.poles.length).toBeGreaterThanOrEqual(3);
    for (const pole of plaza.poles) {
      const reach = apart(pole, plaza.position);
      expect(reach).toBeGreaterThan(plaza.radius);
      expect(reach).toBeLessThan(plaza.radius + 8 * scale);
    }
    const party = layout.scenes.filter(scene => scene.id.startsWith('cookies-plaza-'));
    expect(party.length).toBeGreaterThanOrEqual(2);
    for (const scene of party) expect(apart(scene.position, plaza.position), scene.id).toBeLessThan(plaza.radius + 40 * scale);
  }, LONG);

  it('is the same every time, and never throws when there is nothing to build on', () => {
    const { island, festival, wonders, parcels, layout } = world();
    expect(placeJamboree(island, festival, wonders, parcels, [])).toEqual(layout);
    // Ground the game keeps clear is left alone.
    const first = layout.games[0]!;
    const moved = placeJamboree(island, festival, wonders, parcels, [first.position]);
    expect(apart(moved.games[0]!.position, first.position)).toBeGreaterThan(first.radius);

    const bare = placeJamboree(island, { items: [], stations: [] }, { sites: [] });
    expect(bare.plaza).toBeUndefined();
    expect(bare.games.length).toBeGreaterThan(0);
    const flooded = placeJamboree({ ...island, seaLevel: 1e6 }, festival, wonders, parcels);
    expect(flooded).toMatchObject({ sweets: [], canes: [], games: [], scenes: [] });
    const broken = placeJamboree({ ...island, heights: new Float32Array(0), props: [], colliders: [] } as IslandData, festival, wonders);
    for (const list of [broken.sweets, broken.canes, broken.games, broken.scenes]) expect(Array.isArray(list)).toBe(true);
  }, LONG);
});

describe('Jamboree ground helpers', () => {
  it('reads the same ground through a neighbourhood view as through the whole island', () => {
    const { island } = world(), view = jamboreeGroundView(island), half = island.size / 2 - 20;
    let state = 20261219, standing = 0;
    const roll = (): number => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
    for (let sample = 0; sample < 400; sample++) {
      const point = { x: (roll() * 2 - 1) * half, z: (roll() * 2 - 1) * half }, radius = .6 + roll() * 5;
      const whole = winterlightGround(island, point, radius);
      expect(winterlightGround(view(point.x, point.z), point, radius), `${point.x}, ${point.z}`).toBe(whole);
      if (whole !== undefined) standing++;
    }
    expect(standing).toBeGreaterThan(20);
  }, LONG);

  it('names the district a point belongs to', () => {
    const { island } = world();
    for (const poi of island.pois) expect(jamboreeDistrict(island, poi.center), poi.id).toBe(poi.id);
    expect(jamboreeDistrict({ ...island, pois: [] }, { x: 0, z: 0 })).toBe('hoofington');
  }, LONG);
});
