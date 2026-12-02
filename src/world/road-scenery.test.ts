import { describe, expect, it } from 'vitest';
import { Game } from '../core/Game';
import { RAPIER } from '../physics';
import { generateIsland } from './island';
import { clearPavedRoadScenery, pavedRoadOverlap } from './road-scenery';
import { gridSample } from './terrain';

describe('paved road scenery', () => {
  it.each([
    { seed: 'billy-isle', size: 600 },
    { seed: 'hoofington-geometry', size: 320 },
    { seed: 'pier-run', size: 900 },
  ])('leaves a pole and mirror allowance outside the final pavement on $seed', ({ seed, size }) => {
    const island = generateIsland({ seed, size, resolution: 97 });
    const overlaps = pavedRoadOverlap(island), unit = size / 600;
    const lamps = island.props.filter(prop => prop.kind === 'lamp' && !prop.poiId && prop.id.startsWith('scenery-'));
    expect(lamps.length).toBeGreaterThan(0);
    const blocked = lamps.filter(prop => overlaps(prop.transform.position, prop.size.x / 2 + .15 * unit));
    expect(blocked.map(prop => prop.id), JSON.stringify(blocked.map(prop => ({ ...prop,
      ground: gridSample(island, prop.transform.position.x, prop.transform.position.z) })))).toEqual([]);
    const positions = lamps.map(prop => ({ ...prop.transform.position }));
    clearPavedRoadScenery(island);
    expect(lamps.map(prop => prop.transform.position)).toEqual(positions);
  });

  it.each(['billy-isle', 'hoofington-geometry', 'full-loop-core-test'])(
    'keeps the full solid footprint of generic plants off the asphalt on %s', seed => {
      const island = generateIsland({ seed });
      const overlapsRoad = pavedRoadOverlap(island);
      const blocked = island.colliders.flatMap(collider => {
        if (collider.shape !== 'cylinder' || !collider.id.startsWith('detail-island-')) return [];
        const radius = Math.max(collider.size.x, collider.size.z) / 2;
        return overlapsRoad(collider.transform.position, radius) ? [collider.id] : [];
      });
      expect(blocked).toEqual([]);
    },
  );

  it('keeps a single lantern at the shopfront on the Downtown approach', () => {
    const island = generateIsland({ seed: 'billy-isle', resolution: 193 });
    const shopfront = island.props.find(p => p.id === 'downtown-bleatsville-lamp-75')!;
    const a = shopfront.transform.position;
    const adjacent = island.props.filter(p => p.kind === 'lamp' &&
      Math.hypot(p.transform.position.x - a.x, p.transform.position.z - a.z) < 2.5);
    expect(adjacent).toEqual([shopfront]);
  });

  it('preserves the seeded Crane bypass bushes and clears the center and edge for a sprint', async () => {
    const game = await Game.create();
    try {
      game.step();
      const probes = [
        ['detail-island-bush-470', 123.11, -39, 2.40317],
        ['detail-island-bush-500', 120.42, -42.56, 2.23989],
      ] as const;
      const down = { x: 0, y: -1, z: 0 };
      const onPavement = (x: number, z: number) => game.physics.raycast({ x, y: 25, z }, down, 30, {
        predicate: collider => game.colliders.paths.some(path => path.handle === collider.handle),
      })!;
      const goat = new RAPIER.Capsule(.23, .31);
      const rotation = { x: 0, y: 0, z: 0, w: 1 };
      for (const [id, x, z, radius] of probes) {
        const bush = game.colliders.props.get(id)!;
        expect(bush.isEnabled(), id).toBe(true);
        expect(bush.radius(), id).toBeCloseTo(radius, 4);
        const y = onPavement(x, z).point.y + .5;
        expect(bush.intersectsShape(goat, { x, y, z }, rotation), id).toBe(false);
      }

      const road = game.island.roads.find(x => x.id === 'downtown-bleatsville--the-dam')!;
      const first = road.points[63]!;
      const last = road.points[67]!;
      game.teleport(onPavement(first.x, first.z).point);
      for (let tick = 0; tick < 30; tick++) game.step();
      const startY = game.goat.torso.translation().y;
      let peak = startY;
      for (const target of road.points.slice(64, 68)) {
        for (let tick = 0; tick < 120; tick++) {
          const pos = game.goat.torso.translation();
          const dx = target.x - pos.x, dz = target.z - pos.z;
          if (Math.hypot(dx, dz) < .6) break;
          game.step({ moveZ: 1, sprint: true, cameraYaw: Math.atan2(dx, -dz) });
          peak = Math.max(peak, game.goat.torso.translation().y);
        }
      }
      const pos = game.goat.torso.translation();
      expect(Math.hypot(pos.x - last.x, pos.z - last.z)).toBeLessThan(.65);
      expect(peak - startY).toBeLessThan(.2);
      expect(game.goat.locomotion.grounded).toBe(true);
      expect(game.respawns).toBe(0);
    } finally {
      game.dispose();
    }
  });
});
