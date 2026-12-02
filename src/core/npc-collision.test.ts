import { expect, it } from 'vitest';
import { RAPIER, collisionGroups } from '../physics';
import { createWorldScene } from '../world/render';
import { islandGuests } from '../world/island-guests';
import { deliveryRun } from '../world/delivery-run';
import { Game } from './Game';
import { NpcCapsules } from './NpcCapsules';

it('keeps solid capsules on the cast and blocks a walking goat at the pier', async () => {
  const game = await Game.create();
  const capsules = new NpcCapsules(game.physics);
  const scene = createWorldScene(game.island, { syncNpcCapsule: capsules.sync.bind(capsules) });
  const world = game.physics.raw;
  const active = () => {
    const found: RAPIER.Collider[] = [];
    world.forEachCollider(c => {
      if (c.isEnabled() && c.collisionGroups() === collisionGroups('npc', 'goat')) found.push(c);
    });
    return found;
  };
  try {
    const sea = game.water.seaLevel, route = deliveryRun(game.island);
    scene.updatePeople(0, sea, 0);
    game.step();
    const cast = islandGuests(game.island);
    const diners = scene.group.getObjectByName('Island guests')!;
    const initial = active();
    expect(initial).toHaveLength(cast.length + 1 + game.life.residents.length);
    for (const c of initial) {
      expect(c.shapeType()).toBe(RAPIER.ShapeType.Capsule);
      expect(c.isSensor()).toBe(false);
    }
    const atRoot = (id: string) => {
      const p = diners.getObjectByName(id)!.position;
      return active().find(c => Math.hypot(c.translation().x - p.x, c.translation().z - p.z) < .001);
    };
    for (const g of cast) {
      const collider = atRoot(g.id);
      expect(collider, g.id).toBeDefined();
      expect(2 * (collider!.halfHeight() + collider!.radius())).toBeCloseTo(g.seatedHeight ?? g.height, 4);
    }
    const walker = atRoot('seafront-jogger')!;
    const start = walker.translation();
    scene.updatePeople(2.5, sea, 2.5);
    expect(active()).toHaveLength(initial.length + 1);
    expect(atRoot('seafront-jogger')?.handle).toBe(walker.handle);
    expect(Math.hypot(walker.translation().x-start.x, walker.translation().z-start.z)).toBeGreaterThan(.1);
    scene.updatePeople(3, sea, route.pickup.duration + 1);
    expect(active()).toHaveLength(initial.length);
    const target = atRoot('sailor-gull')!;
    const foot = diners.getObjectByName('sailor-gull')!.position;
    game.teleport({ x: foot.x, y: foot.y + .03, z: foot.z - 2.4 }, Math.PI);
    let contactTicks = 0;
    for (let i = 0; i < 90; i++) {
      game.step({ cameraYaw: Math.PI, moveZ: 1 });
      world.contactPairsWith(target, other => {
        if (game.goat.ownsBody(other.parent())) {
          world.contactPair(target, other, manifold => {
            if (manifold.numSolverContacts() > 0) contactTicks++;
          });
        }
      });
    }
    expect(contactTicks).toBeGreaterThan(0);
    expect(game.goat.torso.translation().z).toBeLessThan(foot.z);
    scene.updatePeople(4, foot.y + 2, null);
    expect(target.isEnabled()).toBe(false);
    scene.updatePeople(5, sea, 0);
    expect(atRoot('sailor-gull')?.handle).toBe(target.handle);
  } finally {
    scene.dispose();
    capsules.dispose();
    game.dispose();
  }
}, 60000);
