import { describe, expect, it } from 'vitest';
import { Euler, Quaternion, Vector3 } from 'three';
import { generateIsland } from '../world/island';
import { PhysicsWorld, RAPIER } from '../physics';
import { buildRapierColliders } from '../world/colliders';
import { IslandTraffic } from './IslandTraffic';
import { MAX_ACTIVE_SPECIALTIES, SPECIALTY_HIDDEN_DISTANCE, SPECIALTY_VEHICLES,
  type SpecialtyVehicleId } from './specialty-vehicles';

const island = generateIsland({ seed: 'billy-isle', resolution: 193 });
const clear = {
  enabled: true,
  player: { position: { x: 1000, y: 100, z: 1000 }, radius: .65, height: 1.2 },
  obstacles: [], residents: [], seaLevel: 0, wet: 0,
};
const active = (traffic: IslandTraffic) => traffic.vehicles.filter(car => car.service.specialty && car.active);

describe('rare specialty traffic', () => {
  it('leaves an unavailable road circuit inert after appearance deadlines', () => {
    const traffic = new IslandTraffic({ ...island, roads: [] }, []);
    expect(() => traffic.step(300, clear)).not.toThrow();
    expect(traffic.vehicles).toEqual([]);
    expect(traffic.specialtyState.active).toEqual([]);
  });

  it('keeps five distinct loaded customs dormant, silent and absent from roof queries', () => {
    const traffic = new IslandTraffic(island, []);
    const cars = traffic.vehicles.filter(car => car.service.specialty);
    expect(cars).toHaveLength(5);
    expect(new Set(cars.map(car => car.service.specialty)).size).toBe(5);
    for (const car of traffic.vehicles) if (!car.service.specialty) car.available = false;
    for (const car of cars) {
      expect(car.available).toBe(true);
      expect(car.active).toBe(false);
      expect(traffic.driverNear(car.pose)).toBeUndefined();
      expect(traffic.hail(car.pose)).toBe(false);
      expect(traffic.sounds(car.pose).emitters).toEqual([]);
      expect(traffic.roofAt(car.pose.x, car.pose.z, .3, 100)).toBe(-Infinity);
    }
  });

  it('replays a seeded rotation through every custom with bounded population and safe headway', () => {
    const first = new IslandTraffic(island, []), second = new IslandTraffic(island, []);
    const seen = new Set<SpecialtyVehicleId>();
    const sequence: string[] = [];
    let closest = Infinity;
    for (let tick = 0; tick < 15000; tick++) {
      const before = first.specialtyState.appearances;
      first.step(.1, clear);
      second.step(.1, clear);
      expect(first.specialtyState.active).toEqual(second.specialtyState.active);
      const cars = active(first);
      expect(cars.length).toBeLessThanOrEqual(MAX_ACTIVE_SPECIALTIES);
      for (const car of cars) seen.add(car.service.specialty!);
      if (first.specialtyState.appearances !== before) sequence.push(first.specialtyState.active.join(','));
      for (const car of first.vehicles) {
        if (!car.active) continue;
        for (const other of first.vehicles) {
          if (other === car || !other.active || other.lane !== car.lane) continue;
          closest = Math.min(closest, car.lane.ahead(car.distance, other.distance) - (car.length + other.length) / 2);
        }
      }
    }
    expect(seen.size).toBe(5);
    expect(sequence.length).toBeGreaterThanOrEqual(6);
    expect(first.specialtyState.appearances).toBeLessThan(10);
    expect(closest).toBeGreaterThan(2.6);
    expect(first.specialtyState).toEqual(second.specialtyState);
  });

  it('varies the initial schedule across island seeds without using wall-clock time', () => {
    const times = new Set(['billy-isle', 'pine-run', 'pier-run'].map(seed =>
      new IslandTraffic({ ...island, seed }, []).specialtyState.nextAppearanceIn));
    expect(times.size).toBe(3);
  });

  it('pauses the appearance clock in disabled modes and never activates an unloaded custom', () => {
    const traffic = new IslandTraffic(island, []);
    const initial = traffic.specialtyState;
    for (let tick = 0; tick < 400; tick++) traffic.step(.25, { ...clear, enabled: false });
    expect(traffic.specialtyState).toEqual(initial);
    for (const car of traffic.vehicles) if (car.service.specialty) car.available = false;
    for (let tick = 0; tick < 800; tick++) traffic.step(.25, clear);
    expect(active(traffic)).toHaveLength(0);
    expect(traffic.specialtyState.appearances).toBe(0);
    for (const car of traffic.vehicles) if (car.service.specialty) car.available = true;
    for (let tick = 0; tick < 40; tick++) traffic.step(.25, clear);
    expect(active(traffic)).toHaveLength(1);
  });

  it('rejects flooded appearances and starts naturally after the road dries', () => {
    const traffic = new IslandTraffic(island, []);
    for (let tick = 0; tick < 400; tick++) traffic.step(.25, { ...clear, seaLevel: 100 });
    expect(active(traffic)).toHaveLength(0);
    for (let tick = 0; tick < 40; tick++) traffic.step(.25, clear);
    expect(active(traffic)).toHaveLength(1);
  });

  it('introduces cars outside the protected viewing distance and keeps a nearby sighting alive', () => {
    const traffic = new IslandTraffic(island, []);
    const player = { ...clear.player, position: { x: 0, y: 100, z: 0 } };
    let before = new Set<SpecialtyVehicleId>();
    let followed = false;
    for (let tick = 0; tick < 4800; tick++) {
      traffic.step(.1, { ...clear, player });
      const cars = active(traffic);
      for (const car of cars) if (!before.has(car.service.specialty!)) {
        expect(Math.hypot(car.pose.x - player.position.x, car.pose.z - player.position.z))
          .toBeGreaterThan(SPECIALTY_HIDDEN_DISTANCE * traffic.scale - .1);
      }
      if (cars.length && !followed) {
        const car = cars[0]!;
        for (let follow = 0; follow < 2300; follow++) {
          player.position = { x: car.pose.x, y: car.pose.y + car.height + 3, z: car.pose.z };
          traffic.step(.1, { ...clear, player });
          expect(car.active).toBe(true);
        }
        followed = true;
        player.position = { ...clear.player.position };
      }
      before = new Set(traffic.specialtyState.active);
    }
    expect(followed).toBe(true);
  });

  it('disables a preview collider immediately and keeps ornamental height out of roof support', async () => {
    const physics = await PhysicsWorld.create();
    try {
      const traffic = new IslandTraffic(island, [], physics);
      const dormant = traffic.vehicles.find(candidate => candidate.service.specialty === 'sundae')!;
      traffic.step(1 / 60, { ...clear, player: { ...clear.player,
        position: { x: dormant.pose.x + 4, y: dormant.pose.y + 1, z: dormant.pose.z } } });
      expect(dormant.body).toBeUndefined();
      const car = traffic.previewSpecialty('sundae')!;
      expect(car.service.specialty).toBe('sundae');
      expect(car.height).toBeGreaterThan(car.bodyHeight);
      const player = { ...clear.player, position: { x: car.pose.x + 4, y: car.pose.y + 1, z: car.pose.z } };
      traffic.step(1 / 60, { ...clear, player });
      expect(car.body?.isEnabled()).toBe(true);
      expect(traffic.roofAt(car.pose.x, car.pose.z, .1, 100)).toBeCloseTo(car.pose.y + car.bodyHeight);
      expect(traffic.specialtyState.preview).toBe('sundae');
      traffic.previewSpecialty(undefined);
      expect(car.active).toBe(false);
      expect(car.body?.isEnabled()).toBe(false);
      expect(traffic.driverNear(car.pose, .1)).toBeUndefined();
      traffic.dispose();
      expect(traffic.vehicles).toHaveLength(0);
    } finally { physics.dispose(); }
  });

  it('continues under a rider on the chassis roof below tall ornamental hardware', () => {
    const traffic = new IslandTraffic(island, []);
    const car = traffic.previewSpecialty('sundae')!;
    for (let tick = 0; tick < 180; tick++) {
      const player = { ...clear.player,
        position: { x: car.pose.x, y: car.pose.y + car.bodyHeight + .6, z: car.pose.z } };
      traffic.step(1 / 60, { ...clear, player });
    }
    expect(car.speed).toBeGreaterThan(2);
    expect(car.odometer).toBeGreaterThan(4);
  });

  it('answers a bleat with the existing nearby record playback on the sound truck', () => {
    const traffic = new IslandTraffic(island, []);
    const car = traffic.previewSpecialty('bass')!;
    expect(traffic.sounds(car.pose).radio).toBeUndefined();
    expect(traffic.hail(car.pose)).toBe(true);
    expect(traffic.sounds(car.pose).radio?.side).toBe(1);
    expect(car.hailed).toBe(4);
    traffic.previewSpecialty(undefined);
    expect(traffic.sounds(car.pose).radio).toBeUndefined();
  });

  it('fits the full custom envelopes through both physical road circuits', async () => {
    const physics = await PhysicsWorld.create();
    try {
      const collision = buildRapierColliders(physics.raw, island);
      physics.raw.step();
      const names = new Map([...collision.props].map(([id, collider]) => [collider.handle, id]));
      const traffic = new IslandTraffic(island, []);
      const hits = new Set<string>();
      const contacts: unknown[] = [];
      for (const definition of SPECIALTY_VEHICLES) {
        const [width, height, length] = definition.dimensions.map(size => size * 1.22);
        const shape = new RAPIER.Cuboid(width! * .5, height! * .5, length! * .5);
        for (const lane of traffic.lanes) for (const p of lane.poses) {
          const rotation = new Quaternion().setFromEuler(new Euler(p.pitch, p.yaw, p.roll, 'YXZ'));
          const centre = new Vector3(0, height! * .5, 0).applyQuaternion(rotation).add(p);
          physics.raw.intersectionsWithShape(centre, rotation, shape, other => {
            const name = names.get(other.handle);
            if (name) {
              const key = definition.id + ':' + name;
              if (!hits.has(key)) contacts.push({ vehicle: definition.id, pose: p,
                prop: island.props.find(prop => prop.id === name) });
              hits.add(key);
            }
            return true;
          });
        }
      }
      expect([...hits], JSON.stringify(contacts)).toEqual([]);
    } finally { physics.dispose(); }
  });
});
