import { RAPIER, collisionGroups, type PhysicsWorld, type Vec3 } from '../physics';
import type { Collider } from '@dimforge/rapier3d-compat';

/** Solid character trunks. Camera visibility and mesh LOD never determine contact. */
export class NpcCapsules {
  private readonly entries = new Map<string, { collider: Collider; x: number; y: number; z: number; height: number }>();

  constructor(private readonly physics: PhysicsWorld) {}

  sync(id: string, foot: Vec3, height: number, radius: number, active = true): void {
    const entry = this.entries.get(id);
    if (!active) {
      if (entry?.collider.isEnabled()) entry.collider.setEnabled(false);
      return;
    }
    const { x, z } = foot, y = foot.y + height / 2;
    const half = Math.max(0, height / 2 - radius);
    if (!entry) {
      const collider = this.physics.raw.createCollider(RAPIER.ColliderDesc.capsule(half, radius)
        .setTranslation(x, y, z).setFriction(.35).setCollisionGroups(collisionGroups('npc', 'goat')));
      this.entries.set(id, { collider, x, y, z, height });
      return;
    }
    if (entry.height !== height) {
      entry.collider.setHalfHeight(half);
      entry.height = height;
    }
    if (entry.x !== x || entry.y !== y || entry.z !== z) {
      entry.collider.setTranslation({ x, y, z });
      entry.x = x; entry.y = y; entry.z = z;
    }
    if (!entry.collider.isEnabled()) entry.collider.setEnabled(true);
  }

  dispose(): void {
    for (const { collider } of this.entries.values()) {
      if (collider.isValid()) this.physics.raw.removeCollider(collider, true);
    }
    this.entries.clear();
  }
}
