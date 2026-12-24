import { describe, expect, it } from 'vitest';
import { PhysicsWorld } from '../physics';
import { SeafoodDelivery } from '../core/SeafoodDelivery';
import { generateIsland } from './island';
import { deliveryRun } from './delivery-run';
import { segmentProjection } from './terrain';

describe('Copper Claw delivery round', () => {
  it.each([
    { seed: 'billy-isle', size: 600, resolution: 193 },
    { seed: 'bay-fog', size: 400, resolution: 97 },
  ])('follows the streets and stops at both addresses on $seed', (options) => {
    const island = generateIsland(options),
      run = deliveryRun(island),
      scale = island.size / 600;
    const roads = [...island.roads, ...island.streets!].filter((r) =>
      [
        'hoofington--baa-ardwalk',
        'baa-ardwalk--downtown-bleatsville',
        'market',
        'arcade',
        'mews',
        'clover',
      ].includes(r.id),
    );
    const lanes = roads.flatMap((r) =>
      r.points.slice(1).map((b, i) => ({ a: r.points[i]!, b, width: r.width })),
    );
    expect(run.at(0)).toEqual(run.at(8));
    expect(run.at(run.marketArrival + 1)).toEqual(run.at(run.marketArrival + 5));
    expect(run.at(run.period)).toEqual(run.at(0));
    const stop = run.at(run.marketArrival + 2),
      market = roads.find((r) => r.id === 'market')!;
    expect(Math.min(...market.points.map((p) => Math.hypot(p.x - stop.x, p.z - stop.z)))).toBeLessThan(
      market.width / 2,
    );
    for (let t = 0; t < run.period; t += 0.2) {
      const p = run.at(t),
        next = run.at(t + 0.2),
        c = Math.cos(p.yaw),
        s = Math.sin(p.yaw);
      const dyaw = next.yaw - p.yaw;
      expect(Math.abs(Math.atan2(Math.sin(dyaw), Math.cos(dyaw)))).toBeLessThan(0.24);
      expect(Math.hypot(p.x - next.x, p.z - next.z)).toBeLessThan(1.02 * scale);
      for (const side of [-1, 1])
        for (const axle of [-1, 1]) {
          const x = p.x + (side * 0.79 * c + axle * 1.22 * s) * scale,
            z = p.z + (-side * 0.79 * s + axle * 1.22 * c) * scale;
          expect(lanes.some((l) => segmentProjection({ x, z }, l.a, l.b).distance < l.width / 2)).toBe(true);
        }
    }
  });
  it('keeps the truck parked until the cat is back aboard at both stops', () => {
    const run = deliveryRun(generateIsland());
    for (const [plan, start, places] of [
      [run.pickup, 0, ['pass', 'paws', 'cargo']],
      [run.dropoff, run.marketArrival, ['cargo', 'paws', 'market']],
    ] as const) {
      const seen = new Set<string>();
      let openedCab = false,
        openedCargo = false,
        carriedOnFoot = false;
      for (let t = 0; t < plan.duration; t += 0.14) {
        const frame = plan.at(t);
        seen.add(frame.to);
        openedCab ||= frame.cab > 0.95;
        openedCargo ||= frame.hatch > 0.95;
        carriedOnFoot ||= frame.walking > 0.5 && frame.carry === 1 && frame.stand === 1;
        expect(run.at(start + t).distance).toBeCloseTo(run.at(start).distance, 5);
        if (frame.from !== frame.to && [frame.from, frame.to].includes('cargo')) expect(frame.hatch).toBe(1);
      }
      expect([...seen]).toEqual(places);
      expect(openedCab && openedCargo && carriedOnFoot).toBe(true);
      expect(plan.at(plan.duration)).toMatchObject({ stand: 0, cab: 0, hatch: 0, carry: 0 });
    }
  });
  it('brakes for a goat, resumes when clear and takes the solid truck out of party play', async () => {
    const island = generateIsland(),
      physics = await PhysicsWorld.create(),
      run = deliveryRun(island);
    try {
      const truck = new SeafoodDelivery(physics, island),
        away = { x: 0, y: 150, z: 0 };
      let player = away,
        party = false;
      physics.onBeforeStep((dt) => truck.step(dt, player, 1, party));
      const step = (seconds: number) => {
        for (let i = 0; i < seconds * 60; i++) physics.step(1 / 60);
      };
      step(run.pickup.duration + 9);
      const target = run.at(run.pickup.duration + 10.5);
      player = { ...target, y: target.y + 0.85 };
      step(9);
      const p = run.at(truck.renderTime!);
      expect(Math.hypot(p.x - player.x, p.z - player.z)).toBeGreaterThan(2.7);
      const stopped = truck.renderTime!;
      step(1);
      expect(truck.renderTime!).toBeCloseTo(stopped, 2);
      player = away;
      step(3);
      expect(truck.renderTime!).toBeGreaterThan(stopped + 2);
      const [handle] = [...physics.bodyRegistry.keys()],
        body = physics.raw.getRigidBody(handle!)!;
      const at = run.at(truck.renderTime!);
      expect(body.translation().x).toBeCloseTo(at.x, 4);
      expect(body.translation().z).toBeCloseTo(at.z, 4);
      expect(body.numColliders()).toBe(3);
      party = true;
      step(1);
      expect(body.isEnabled()).toBe(false);
      expect(truck.renderTime).toBeNull();
      party = false;
      step(1);
      expect(body.isEnabled()).toBe(true);
    } finally {
      physics.dispose();
    }
  });
  it('pulls up for somebody who has business with him, and drives on afterwards', async () => {
    const island = generateIsland(),
      physics = await PhysicsWorld.create();
    try {
      const truck = new SeafoodDelivery(physics, island),
        away = { x: 0, y: 150, z: 0 };
      let hailed = false;
      physics.onBeforeStep((dt) => truck.step(dt, away, 1, false, hailed));
      const step = (seconds: number) => {
        for (let i = 0; i < seconds * 60; i++) physics.step(1 / 60);
      };
      step(deliveryRun(island).pickup.duration + 9);
      hailed = true;
      step(0.5);
      const stopped = truck.renderTime!;
      step(5);
      expect(truck.renderTime).toBe(stopped);
      hailed = false;
      step(4);
      expect(truck.renderTime!).toBeGreaterThan(stopped + 2);
    } finally {
      physics.dispose();
    }
  });
});
