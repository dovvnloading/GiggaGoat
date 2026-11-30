import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, expect, it } from 'vitest';
import { addRapierPropCollider } from './colliders';
import { copperClaw, diningFloor, dinnerInReach } from './copper-claw';
import { generateIsland } from './island';
import { buildCopperClaw } from './visual-copper-claw';
import { terrainSurfaceHeight } from './terrain';

beforeAll(async () => {
  await RAPIER.init();
});

it('cooks tickets in sequence and keeps the plated supper on the pass during the next takeaway', () => {
  const restaurant = buildCopperClaw(generateIsland(), { value: 0 }, () => {});
  const item = (name: string) => restaurant.group.getObjectByName(name)!;
  try {
    restaurant.update(0, null);
    restaurant.serve('lobster');
    restaurant.update(1, null);
    expect(item('galley-lobster').visible).toBe(true);
    expect(item('copper-claw-lobster-supper').visible).toBe(false);
    restaurant.update(6.5, null);
    expect(item('galley-steam').visible).toBe(true);
    expect(item('galley-lobster').position.x).toBeCloseTo(-5.95);
    restaurant.update(11, null);
    expect(item('copper-claw-lobster-supper').visible).toBe(true);
    expect(restaurant.update(14, 0)).toBe(false);
    expect(item('galley-served-lobster').visible).toBe(true);
    restaurant.serve('steak');
    restaurant.update(18, 4);
    expect(item('copper-claw-lobster-supper').visible).toBe(true);
    expect(restaurant.update(27, 13)).toBe(true);
    restaurant.update(41, 27);
    expect(item('copper-claw-surf-and-turf').visible).toBe(true);
    expect(item('copper-claw-lobster-supper').visible).toBe(false);
  } finally {
    restaurant.dispose();
  }
});

it.each([
  { seed: 'billy-isle', size: 600, resolution: 193 },
  { seed: 'low-tide', size: 400, resolution: 97 },
  { seed: 'headlands', size: 850, resolution: 129 },
])('supports the shore walk and serves the public side of the galley at $size m', (options) => {
  const island = generateIsland(options);
  const { walk, scale, origin } = copperClaw(island);
  const point = (x: number, y: number, z: number) => ({
    x: origin.x + x * scale,
    y: origin.y + y * scale,
    z: origin.z + z * scale,
  });
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  try {
    const props = new Map<string, RAPIER.Collider>();
    for (const c of island.colliders) {
      if (c.shape !== 'heightfield' && c.id.startsWith('copper-claw-'))
        addRapierPropCollider(world, { props, bodies: new Map() }, c);
    }
    for (let i = 1; i < walk.length; i++) {
      const a = walk[i - 1]!,
        b = walk[i]!;
      expect(Math.abs((b.y - a.y) / (b.z - a.z))).toBeLessThan(0.23);
      const slab = props.get('copper-claw-walk-' + (i - 1))!;
      for (const x of [-1.7, 0, 1.7])
        for (const t of [0.01, 0.5, 0.99]) {
          const p = point(x, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
          const ray = new RAPIER.Ray({ ...p, y: p.y + scale }, { x: 0, y: -1, z: 0 });
          expect(slab.castRay(ray, scale * 2, true)).toBeCloseTo(scale, 3);
          expect(diningFloor(island, p)).toBeCloseTo(p.y, 5);
          expect(p.y).toBeGreaterThan(terrainSurfaceHeight(island, p.x, p.z) - 0.015);
        }
    }
    expect(walk.at(-1)!.y).toBe(0);
    expect(diningFloor(island, point(9, 1, 14))).toBe(origin.y);
    expect(diningFloor(island, point(13, 1, 14))).toBeUndefined();
    expect(dinnerInReach(island, point(-2, 0.8, 6))).toBe(true);
    for (const p of [point(-5.5, 1, 6), point(-2, -1, 6), point(-2, 5, 6), point(9, 1, 6)])
      expect(dinnerInReach(island, p)).toBe(false);
  } finally {
    world.free();
  }
});
