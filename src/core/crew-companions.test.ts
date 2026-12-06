import { describe, expect, it } from 'vitest';
import { Game, FIXED_DT } from './Game';
import { CREW, type CrewId, type CrewMember } from './IslandCrew';
import { RAPIER } from '../physics';

const distance = (a: { x: number; z: number }, b: { x: number; z: number }) =>
  Math.hypot(a.x - b.x, a.z - b.z);
function actor(game: Game, id: CrewId): CrewMember {
  const found = game.crew.members.find(member => member.id === id);
  expect(found, id + ' must be present in the playable town').toBeDefined();
  return found!;
}

describe('the record shop’s friends', () => {
  it.each(['billy-isle', 'pine-run'])('places all three friends on clear nearby frontage routes for %s', async seed => {
    const game = await Game.create({ seed });
    try {
      const beth = actor(game, 'beth'), skyler = actor(game, 'skyler');
      const sailor = actor(game, 'sailor'), noni = actor(game, 'noni');
      const shop = game.happenings.sites.find(site => site.definition.id === 'needle-drop')!;
      const unit = game.crew.scale;
      expect(distance(beth.position, skyler.position) / unit).toBeGreaterThanOrEqual(1.8);
      expect(distance(beth.position, skyler.position) / unit).toBeLessThanOrEqual(3);
      expect(distance(sailor.position, noni.position) / unit).toBeLessThanOrEqual(4.5);
      expect(CREW.sailor.name).toBe('Sailor');
      expect(game.crew.members.some(member => String(member.id) === 'sailer')).toBe(false);
      expect(new Set(game.crew.members.map(member => member.id)).size).toBe(game.crew.members.length);
      game.physics.raw.step();
      for (const member of [beth, skyler, sailor]) {
        for (const point of member.points) {
          expect(distance(point, shop.position) / unit, member.id + ' record-shop frontage').toBeLessThan(15);
          expect(point.y).toBeGreaterThan(game.island.seaLevel + .18 * unit);
          const hits: number[] = [];
          game.physics.raw.intersectionsWithShape({ ...point, y: point.y + .9 * unit },
            { x: 0, y: 0, z: 0, w: 1 }, new RAPIER.Capsule(.45 * unit, .3 * unit), collider => {
              if (!collider.isSensor()) hits.push(collider.handle);
              return true;
            });
          expect(hits, member.id + ' cannot stand in a prop at ' + JSON.stringify(point)).toEqual([]);
        }
      }
    } finally { game.dispose(); }
  });

  it('keeps the friends conversationally close through strolling and a player greeting', async () => {
    const game = await Game.create();
    try {
      const beth = actor(game, 'beth'), skyler = actor(game, 'skyler');
      const sailor = actor(game, 'sailor'), noni = actor(game, 'noni');
      for (const member of [beth, skyler, sailor, noni]) member.ready = true;
      const spectator = { ...beth.position, x: beth.position.x + 10 };
      let furthestPair = 0, furthestFriends = 0;
      for (let tick = 0; tick < 2400; tick++) {
        game.crew.step(.05, tick * .05, spectator, game.water.seaLevel, true);
        furthestPair = Math.max(furthestPair, distance(beth.position, skyler.position));
        furthestFriends = Math.max(furthestFriends, distance(sailor.position, noni.position));
      }
      expect(beth.gait).toBeGreaterThan(0);
      expect(skyler.gait).toBeGreaterThan(0);
      expect(furthestPair / game.crew.scale).toBeLessThan(3);
      expect(furthestFriends / game.crew.scale).toBeLessThan(4.5);
      const bethAt = { ...beth.position }, skylerAt = { ...skyler.position };
      const visitor = { ...bethAt, x: bethAt.x + 2.5 * game.crew.scale };
      for (let tick = 0; tick < 120; tick++) game.crew.step(FIXED_DT, 121 + tick * FIXED_DT,
        visitor, game.water.seaLevel, true);
      expect(beth.position).toEqual(bethAt);
      expect(skyler.position).toEqual(skylerAt);
      expect(beth.near || skyler.near).toBe(true);
    } finally { game.dispose(); }
  });

  it('moves the same two actors and their colliders between the shop and the car in one game tick', async () => {
    const game = await Game.create();
    try {
      const beth = actor(game, 'beth'), skyler = actor(game, 'skyler'), pair = [beth, skyler];
      const homes = pair.map(member => ({ ...member.points[0]! }));
      const count = game.crew.members.length;
      for (const member of pair) member.ready = true;
      game.teleport({ ...homes[0]!, x: homes[0]!.x + 10 });
      game.step();
      for (const member of pair) expect(member.collider?.isEnabled()).toBe(true);
      const handles = pair.map(member => member.collider!.handle);
      const car = game.traffic.companionCar!;
      const far = { x: 1000, y: 100, z: 1000 };
      const tick = { enabled: true, player: { position: far, radius: .65, height: 1.2 },
        obstacles: [], residents: [], seaLevel: game.water.seaLevel, wet: 0 };
      // Advance only the traffic clock while its real model is unavailable, then let Game
      // perform the departure itself. This catches a one-tick lag between traffic and crew.
      car.available = false;
      for (let i = 0; i < 1400; i++) game.traffic.step(.1, tick);
      expect(car.active).toBe(false);
      car.available = true;
      game.teleport(far);
      for (let i = 0; i < 240 && !car.active; i++) game.step();
      expect(car.active).toBe(true);
      expect(game.traffic.companionState.phase).toBe('driving');
      for (const member of pair) {
        expect(actor(game, member.id)).toBe(member);
        expect(member.riding).toBe(car);
        expect(member.collider?.isEnabled()).toBe(false);
        expect(distance(member.position, car.pose)).toBeLessThan(.001);
      }
      expect(game.crew.members).toHaveLength(count);

      // A fresh encounter with the car must refresh a caption even when Beth
      // was the most recent speaker back at the shop.
      const visitor = { x: car.pose.x + 3, y: car.pose.y + 1, z: car.pose.z };
      game.crew.step(0, 200, visitor, game.water.seaLevel, true);
      expect(beth.greetedAt).toBe(200);
      game.crew.step(0, 201, far, game.water.seaLevel, true);
      game.crew.step(0, 202, visitor, game.water.seaLevel, true);
      expect(beth.greetedAt).toBe(202);
      expect(skyler.greetedAt).toBe(202);

      // Finish the real paved lap in the traffic simulation, then use Game's next fixed
      // tick to restore the very same character objects to their reserved sidewalk homes.
      for (let i = 0; i < 5000 && car.active; i++) game.traffic.step(.1, tick);
      expect(car.odometer).toBeGreaterThanOrEqual(car.lane.length);
      expect(car.active).toBe(false);
      game.step();
      expect(game.traffic.companionState.phase).toBe('hangout');
      for (const [i, member] of pair.entries()) {
        expect(member.riding).toBeUndefined();
        expect(member.position).toEqual(homes[i]);
        expect(member.collider?.isEnabled()).toBe(false);
      }
      game.teleport({ ...homes[0]!, x: homes[0]!.x + 10 });
      game.step();
      for (const [i, member] of pair.entries()) {
        expect(member.collider?.handle).toBe(handles[i]);
        expect(member.collider?.isEnabled()).toBe(true);
        const center = member.collider!.translation();
        expect(distance(center, member.position)).toBeLessThan(.001);
        expect(center.y).toBeCloseTo(member.position.y + CREW[member.id].height * game.crew.scale / 2, 5);
      }
      expect(game.crew.members).toHaveLength(count);
      expect(car.body?.isEnabled() ?? false).toBe(false);
    } finally { game.dispose(); }
  });
});
