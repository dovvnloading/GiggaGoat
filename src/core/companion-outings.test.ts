import { describe, expect, it } from 'vitest';
import { generateIsland } from '../world/island';
import { IslandTraffic } from './IslandTraffic';
import { COMPANION_CAR_HIDDEN_DISTANCE } from './companion-outings';
import { PhysicsWorld, RAPIER } from '../physics';

const island = generateIsland({ seed: 'billy-isle', resolution: 193 });
const clear = {
  enabled: true,
  player: { position: { x: 1000, y: 100, z: 1000 }, radius: .65, height: 1.2 },
  obstacles: [], residents: [], seaLevel: 0, wet: 0,
};
type Tick = Parameters<IslandTraffic['step']>[1];

function setup(physics?: PhysicsWorld): IslandTraffic {
  const traffic = new IslandTraffic(island, [], physics);
  const home = island.pois.find(p => p.id === 'downtown-bleatsville')!.center;
  traffic.setCompanionHome([{ ...home, y: 30 }, { ...home, x: home.x + 2, y: 30 }]);
  traffic.companionsReady = true;
  return traffic;
}

function advance(traffic: IslandTraffic, seconds: number, tick: Tick = clear): void {
  for (let i = 0; i < Math.ceil(seconds * 10); i++) traffic.step(.1, tick);
}

function depart(traffic: IslandTraffic): void {
  for (let i = 0; i < 1600 && traffic.companionState.phase !== 'driving'; i++) traffic.step(.1, clear);
  expect(traffic.companionState.phase).toBe('driving');
}

describe('Beth and Skyler’s shared outings', () => {
  it('starts at their sidewalk hangout and keeps a missing road circuit inert', () => {
    const traffic = setup(), car = traffic.companionCar!;
    expect(car.service.companions).toBe(true);
    expect(car.active).toBe(false);
    expect(traffic.companionState.phase).toBe('hangout');
    expect(traffic.companionState.nextDriveIn).toBeGreaterThanOrEqual(90);
    expect(traffic.companionState.nextDriveIn).toBeLessThanOrEqual(135);
    for (const other of traffic.vehicles) if (other !== car) other.available = false;
    expect(traffic.driverNear(car.pose)).toBeUndefined();
    expect(traffic.sounds(car.pose).emitters).toEqual([]);
    expect(traffic.roofAt(car.pose.x, car.pose.z, .2, 100)).toBe(-Infinity);

    const noRoads = new IslandTraffic({ ...island, roads: [] }, []);
    noRoads.setCompanionHome([{ x: 0, y: 30, z: 0 }, { x: 2, y: 30, z: 0 }]);
    noRoads.companionsReady = true;
    expect(() => advance(noRoads, 200)).not.toThrow();
    expect(noRoads.companionCar).toBeUndefined();
    expect(noRoads.companionState.phase).toBe('hangout');
  });

  it('pauses in disabled modes and waits for both real occupants and the car asset', () => {
    const traffic = setup(), car = traffic.companionCar!;
    const initial = traffic.companionState;
    advance(traffic, 200, { ...clear, enabled: false });
    expect(traffic.companionState).toEqual(initial);
    traffic.companionsReady = false;
    advance(traffic, 160);
    expect(car.active).toBe(false);
    traffic.companionsReady = true;
    car.available = false;
    advance(traffic, 15);
    expect(car.active).toBe(false);
    car.available = true;
    advance(traffic, 4);
    expect(car.active).toBe(true);
    const at = car.odometer, state = traffic.companionState;
    advance(traffic, 60, { ...clear, enabled: false });
    expect(car.odometer).toBe(at);
    expect(traffic.companionState).toEqual(state);
  });

  it('leaves the pair together while their hangout or road handoff is being watched', () => {
    const traffic = setup(), car = traffic.companionCar!;
    const home = island.pois.find(p => p.id === 'downtown-bleatsville')!.center;
    advance(traffic, 160, { ...clear, observer: home });
    expect(traffic.companionState.outings).toBe(0);
    const road = car.lane.sample(car.lane.nearest(home), { ...car.pose });
    // A distant camera can see the road while its player is at the other end of town.
    advance(traffic, 15, { ...clear, observer: { ...road, x: road.x + 120 } });
    expect(car.active).toBe(false);
    advance(traffic, 4);
    expect(car.active).toBe(true);
    expect(Math.hypot(car.pose.x - clear.player.position.x, car.pose.z - clear.player.position.z))
      .toBeGreaterThan(COMPANION_CAR_HIDDEN_DISTANCE);
  });

  it('waits for a dry and unobstructed home road and enters behind a safe traffic gap', () => {
    const traffic = setup(), car = traffic.companionCar!;
    const home = island.pois.find(p => p.id === 'downtown-bleatsville')!.center;
    advance(traffic, 160, { ...clear, seaLevel: 100 });
    expect(car.active).toBe(false);
    const road = car.lane.sample(car.lane.nearest(home), { ...car.pose });
    advance(traffic, 15, { ...clear,
      obstacles: [{ position: { ...road, y: road.y + 2 }, radius: 100, height: 10 }] });
    expect(car.active).toBe(false);
    for (let i = 0; i < 100 && !car.active; i++) traffic.step(.1, clear);
    expect(car.active).toBe(true);
    for (const other of traffic.vehicles) {
      if (other === car || !other.available || !other.active || other.lane !== car.lane) continue;
      const gap = Math.min(car.lane.ahead(car.distance, other.distance),
        car.lane.ahead(other.distance, car.distance)) - (car.length + other.length) / 2;
      expect(gap).toBeGreaterThan(23);
    }
  });

  it('rejects solid physics obstructions even far outside the player’s simulation bubble', async () => {
    const physics = await PhysicsWorld.create();
    try {
      const traffic = setup(physics), car = traffic.companionCar!;
      const home = island.pois.find(p => p.id === 'downtown-bleatsville')!.center;
      const road = car.lane.sample(car.lane.nearest(home), { ...car.pose });
      const barricade = physics.raw.createCollider(RAPIER.ColliderDesc.cuboid(100, 15, 100)
        .setTranslation(road.x, road.y + 3, road.z));
      physics.raw.step();
      advance(traffic, 160);
      expect(car.active).toBe(false);
      physics.raw.removeCollider(barricade, true);
      physics.raw.step();
      advance(traffic, 4);
      expect(car.active).toBe(true);
      traffic.dispose();
    } finally { physics.dispose(); }
  });

  it('completes actual road laps, returns together, and repeats with a long seeded hangout', () => {
    const first = setup(), second = setup();
    let completed = 0, previousActive = false, closest = Infinity;
    const car = first.companionCar!;
    for (let i = 0; i < 14500 && completed < 2; i++) {
      const lastOdometer = car.odometer;
      first.step(.1, clear);
      second.step(.1, clear);
      expect(first.companionState).toEqual(second.companionState);
      expect(car.active).toBe(second.companionCar!.active);
      if (previousActive && !car.active) {
        completed++;
        expect(lastOdometer).toBeGreaterThanOrEqual(car.lane.length);
        expect(first.companionState.phase).toBe('hangout');
        expect(first.companionState.nextDriveIn).toBeGreaterThanOrEqual(300);
        expect(first.companionState.nextDriveIn).toBeLessThanOrEqual(420);
      }
      if (car.active) for (const other of first.vehicles) {
        if (other === car || !other.active || other.lane !== car.lane) continue;
        closest = Math.min(closest,
          car.lane.ahead(car.distance, other.distance) - (car.length + other.length) / 2);
      }
      previousActive = car.active;
    }
    expect(completed).toBe(2);
    expect(first.companionState.outings).toBe(2);
    expect(closest).toBeGreaterThan(2.6);
  });

  it('keeps both passengers on a followed car beyond its planned lap and brakes for the goat', () => {
    const traffic = setup(), car = traffic.companionCar!;
    depart(traffic);
    for (let i = 0; i < 5200; i++) {
      const player = { ...clear.player, position: { ...car.pose, y: car.pose.y + car.height + 3 } };
      traffic.step(.1, { ...clear, player });
      expect(car.active).toBe(true);
    }
    expect(car.odometer).toBeGreaterThan(car.lane.length);
    const ahead = car.lane.sample(car.distance + 15, { ...car.pose });
    const player = { ...clear.player, position: { ...ahead, y: ahead.y + .8 } };
    advance(traffic, 10, { ...clear, player });
    expect(car.speed).toBeLessThan(.02);
    expect(car.braking).toBe(true);
    expect(Math.hypot(car.pose.x - ahead.x, car.pose.z - ahead.z)).toBeGreaterThan(car.length * .5 + .5);
    const distance = car.odometer;
    advance(traffic, 5, { ...clear, player: { ...player, position: { ...player.position, y: 100 } } });
    expect(car.odometer).toBeGreaterThan(distance + 2);
  });

  it('keeps the pair in their car if a new prop occupies their sidewalk home', () => {
    const traffic = setup(), car = traffic.companionCar!;
    depart(traffic);
    const home = island.pois.find(p => p.id === 'downtown-bleatsville')!.center;
    advance(traffic, 430, { ...clear,
      obstacles: [{ position: { ...home, y: 30.8 }, radius: 1, height: 1.6 }] });
    expect(car.odometer).toBeGreaterThan(car.lane.length);
    expect(car.active).toBe(true);
    for (let i = 0; i < 4000 && car.active; i++) traffic.step(.1, clear);
    expect(car.active).toBe(false);
    expect(traffic.companionState.phase).toBe('hangout');
  });
});
