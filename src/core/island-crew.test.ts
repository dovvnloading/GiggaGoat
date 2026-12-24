import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Game } from './Game';
import { CREW } from './IslandCrew';
import { RAPIER } from '../physics';
import { isPerson } from '../world/people-motion';

it.each(Object.keys(CREW))('keeps every exported %s mesh within their Free Roam detail budgets', (id) => {
  const bytes = readFileSync('public/assets/islanders/' + id + '.glb');
  const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12))) as {
    meshes: { name: string; primitives: { indices: number }[] }[];
    accessors: { count: number }[];
  };
  const budgets = isPerson(id) ? [['close', 48100], ['street', 24100], ['far', 5100]] as const : [['close', 8100], ['street', 850]] as const;
  for (const [name, budget] of budgets) {
    const mesh = gltf.meshes.find((m) => m.name === name)!;
    const triangles = mesh.primitives.reduce((total, p) => total + gltf.accessors[p.indices]!.count / 3, 0);
    expect(triangles).toBeGreaterThan(100);
    expect(triangles).toBeLessThanOrEqual(budget);
  }
});

it('places the island’s working residents on clear routes and yields to the approaching goat', async () => {
  const game = await Game.create();
  try {
    const crew = game.crew;
    expect(crew.members.map((a) => a.id).sort()).toEqual(['beth', 'erin', 'lux', 'marlo', 'matt', 'max', 'noni', 'pip', 'sailor', 'skyler', 'tavi', 'vesper']);
    game.physics.raw.step();
    for (const actor of crew.members) {
      for (const point of actor.points) {
        const collisions: number[] = [];
        game.physics.raw.intersectionsWithShape(
          { ...point, y: point.y + 0.85 },
          { x: 0, y: 0, z: 0, w: 1 },
          new RAPIER.Cylinder(0.49, 0.29),
          (collider) => {
            if (!collider.isSensor()) collisions.push(collider.handle);
            return true;
          },
        );
        expect(collisions, actor.id + ' working route ' + JSON.stringify(point)).toEqual([]);
      }
      if (actor.id === 'tavi') {
        const start = actor.points[0]!;
        const landing = {
          x: start.x + 2.6 * Math.sin(actor.yaw + 0.2),
          y: start.y,
          z: start.z + 2.6 * Math.cos(actor.yaw + 0.2),
        };
        for (const foot of [...actor.points, landing]) {
          const ray = new RAPIER.Ray({ ...foot, y: foot.y + 4 }, { x: 0, y: -1, z: 0 });
          const hits = [game.colliders.terrain, ...game.colliders.paths]
            .flatMap((c) => {
              const hit = c.castRayAndGetNormal(ray, 8, false);
              return hit ? [hit] : [];
            })
            .sort((a, b) => a.timeOfImpact - b.timeOfImpact);
          expect(hits[0]?.normal.y).toBeGreaterThan(0.95);
          if (foot !== landing) expect(foot.y + 4 - hits[0]!.timeOfImpact).toBeCloseTo(foot.y, 3);
        }
      }
      actor.ready = true;
      const start = { ...actor.position },
        visitor = { ...start, x: start.x + 9 };
      for (let i = 0; i < 300; i++) crew.step(1 / 60, i / 60, visitor, -100, true);
      expect(actor.gait, actor.id).toBeGreaterThan(0);
      expect(actor.collider?.isEnabled(), actor.id).toBe(true);
      const at = { ...actor.position };
      crew.step(1 / 60, 6, { ...at, x: at.x + 2 }, -100, true);
      crew.step(1 / 60, 7, { ...at, x: at.x + 2 }, -100, true);
      expect(actor.position).toEqual(at);
      expect(actor.greetedAt).toBe(6);
      crew.step(1 / 60, 8, visitor, -100, false);
      expect(actor.collider?.isEnabled()).toBe(false);
      actor.ready = false;
    }
  } finally {
    game.dispose();
  }
});
