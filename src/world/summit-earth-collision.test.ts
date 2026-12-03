import * as THREE from 'three';
import { expect, it } from 'vitest';
import { Game } from '../core/Game';
import { RAPIER, V, forward } from '../physics';
import { buildRapierColliders, createWorldScene, generateIsland } from './index';
import { SUMMIT_ASCENT_TRAIL } from './road-ribbons';

it('adds a physical face to an exposed Hoofington summit bank without sealing the bridge approach', async () => {
  await RAPIER.init();
  const island = generateIsland();
  const scene = createWorldScene(island);
  const world = new RAPIER.World(V(0, -9.81, 0));
  try {
    const { paths } = buildRapierColliders(world, island);
    const trail = scene.group.getObjectByName('paths-trail')!;
    const bank = paths.at(-1)!;
    scene.group.updateMatrixWorld(true);
    const source = V(-32.570183, 59.775763, 51.254276);
    const direction = forward(.69885126);
    const drawn = new THREE.Raycaster(new THREE.Vector3().copy(source),
      new THREE.Vector3().copy(direction), 0, 1.25).intersectObject(trail)[0];
    expect(drawn).toBeDefined();
    expect(bank.castRay(new RAPIER.Ray(source, direction), 1.25, false)).toBeCloseTo(drawn!.distance, 3);
    const bridge = V(-40.545309, 28.517239, -85.232532);
    expect(bank.castRay(new RAPIER.Ray(bridge, forward(2.78335420)), 1.25, false)).toBeLessThan(0);
  } finally {
    scene.dispose();
    world.free();
  }
});

it('keeps the original trail crest grounded for ordinary walking in both directions', async () => {
  const game = await Game.create();
  try {
    const road = game.island.roads.find(road => road.id === SUMMIT_ASCENT_TRAIL)!;
    const route = [110, 112, 114, 116, 118].map(i => road.points[i]!);
    for (const way of [route, [...route].reverse()]) {
      const start = way[0]!, next = way[1]!;
      const yaw = Math.atan2(next.x - start.x, start.z - next.z);
      const down = new RAPIER.Ray(V(start.x, 140, start.z), V(0, -1, 0));
      const trail = game.colliders.paths[1]!;
      const ground = 140 - trail.castRay(down, 140, false);
      game.teleport(V(start.x, ground, start.z), -yaw);
      for (let i = 0; i < 40; i++) game.step({ cameraYaw: yaw });

      let unsupported = 0;
      let longestGap = 0;
      for (const goal of way.slice(1)) {
        let reached = false;
        for (let step = 0; step < 200; step++) {
          const current = game.goat.torso.translation();
          const dx = goal.x - current.x, dz = goal.z - current.z;
          if (Math.hypot(dx, dz) < .55) {
            reached = true;
            break;
          }
          game.step({ moveZ: 1, cameraYaw: Math.atan2(dx, -dz) });
          unsupported = game.goat.locomotion.grounded ? 0 : unsupported + 1;
          longestGap = Math.max(longestGap, unsupported);
          expect(game.goat.isRagdoll).toBe(false);
          expect(game.goat.locomotion.isClinging).toBe(false);
        }
        expect(reached).toBe(true);
      }
      expect(longestGap).toBeLessThan(12);
    }
    expect(game.respawns).toBe(0);
  } finally {
    game.dispose();
  }
});
