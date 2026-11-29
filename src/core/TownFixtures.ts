import { RAPIER, type PhysicsWorld, collisionGroups } from '../physics';
import type { RigidBody } from '@dimforge/rapier3d-compat';
import type { IslandData } from '../world/types';
import { terrainFaceHeight } from '../world/terrain';
import { townWorld, type TownId, type TownSite } from './TownSites';

type Box = [x: number, z: number, width: number, height: number, depth: number];
// Structural pieces only. The goat can stand on the pedals and reach moving handles.
const supports: Partial<Record<TownId, Box[]>> = {
  sock: [
    [-1.85, 0, 0.13, 1.62, 0.14],
    [1.95, 0, 0.13, 1.62, 0.14],
    [2, 0.6, 0.62, 0.4, 0.6],
  ],
  tractor: [[0, 0, 1.4, 0.96, 0.7]],
  egg: [[2, 0, 0.42, 0.49, 0.41]],
  sunflower: [
    [-1.5, -0.12, 0.42, 0.36, 0.42],
    [0, -0.12, 0.42, 0.36, 0.42],
    [1.5, -0.12, 0.42, 0.36, 0.42],
  ],
  striker: [[0, -0.26, 0.24, 2.36, 0.22]],
  churn: [[0, 0, 0.64, 0.92, 0.64]],
  apple: [[-1.8, 0, 0.25, 1.55, 0.24]],
  regatta: [[0, -0.16, 4.67, 0.46, 0.47]],
  echo: [
    [-2, 0, 0.18, 1.04, 0.18],
    [2, 0, 0.18, 1.04, 0.18],
  ],
  pedals: [[0, -0.65, 1.78, 1.03, 0.59]],
  biscuit: [[0.9, -0.38, 1.06, 0.36, 0.64]],
  photo: [[0, -1.25, 0.5, 1.48, 0.4]],
  hydrant: [[-1.6, 0, 0.44, 1.13, 0.42]],
  magnet: [[0, 0, 3.78, 0.2, 0.77]],
  foley: [[0, -0.65, 1.27, 0.94, 0.38]],
  zip: [
    [-2.25, -0.38, 0.12, 2.2, 0.12],
    [2.25, -0.38, 0.12, 2.2, 0.12],
  ],
  ducks: [[2, 0, 0.53, 0.39, 0.51]],
};
export class TownFixtures {
  private readonly bodies: RigidBody[] = [];
  private enabled = true;
  constructor(physics: PhysicsWorld, island: IslandData, sites: readonly TownSite[]) {
    for (const s of sites) {
      const boxes = supports[s.entry[0]];
      if (!boxes) continue;
      const q = { x: 0, y: Math.sin(s.yaw / 2), z: 0, w: Math.cos(s.yaw / 2) };
      const body = physics.raw.createRigidBody(
        RAPIER.RigidBodyDesc.fixed().setTranslation(s.at.x, s.at.y, s.at.z).setRotation(q),
      );
      for (const [x, z, w, h, d] of boxes) {
        const p = townWorld(s, x, z),
          y = terrainFaceHeight(island, p.x, p.z) - s.at.y;
        physics.raw.createCollider(
          RAPIER.ColliderDesc.cuboid((w * s.scale) / 2, (h * s.scale) / 2, (d * s.scale) / 2)
            .setTranslation(x * s.scale, y + (h * s.scale) / 2, z * s.scale)
            .setFriction(0.8)
            .setCollisionGroups(collisionGroups('terrain')),
          body,
        );
      }
      physics.registerBody(body, { kind: 'town-fixture' });
      this.bodies.push(body);
    }
  }
  setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return;
    for (const body of this.bodies) body.setEnabled(enabled);
    this.enabled = enabled;
  }
}
