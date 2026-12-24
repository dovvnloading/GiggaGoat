import { Euler, Quaternion } from 'three';
import { RAPIER, collisionGroups, type PhysicsWorld, type Vec3 } from '../physics';
import { deliveryRun } from '../world/delivery-run';
import type { IslandData } from '../world/types';

/** A kinematic delivery vehicle driven by the same route clock as the painted truck. */
export class SeafoodDelivery {
  private readonly run;
  private readonly body;
  private readonly scale;
  private readonly angles = new Euler(0, 0, 0, 'YXZ');
  private readonly rotation = new Quaternion();
  private pace = 1;
  private time = 0;
  get renderTime(): number | null {
    return this.body.isEnabled() ? this.time : null;
  }

  constructor(physics: PhysicsWorld, island: IslandData) {
    const s = (this.scale = island.size / 600);
    this.run = deliveryRun(island);
    const p = this.run.at(0);
    this.rotation.setFromEuler(this.angles.set(p.pitch, p.yaw, p.roll));
    this.body = physics.raw.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(p.x, p.y, p.z).setRotation(this.rotation),
    );
    // The load box, cab and bonnet follow the silhouette at three different heights.
    for (const [w, h, d, x, y, z] of [
      [1.96, 1.82, 2.81, 0, 1.53, -0.73],
      [1.78, 1.65, 1.1, 0, 1.21, 1.15],
      [1.59, 0.62, 0.66, 0, 0.94, 1.95],
    ] as const)
      physics.raw.createCollider(
        RAPIER.ColliderDesc.cuboid((w * s) / 2, (h * s) / 2, (d * s) / 2)
          .setTranslation(x * s, y * s, z * s)
          .setFriction(0.85)
          .setCollisionGroups(collisionGroups('prop')),
        this.body,
      );
    physics.registerBody(this.body, { kind: 'prop', owner: 'copper-claw-delivery', data: 'truck' });
  }

  step(dt: number, player: Vec3, goatSize: number, party: boolean, hailed = false) {
    if (this.body.isEnabled() === party) this.body.setEnabled(!party);
    if (party) return;
    const p = this.run.at(this.time);
    const dx = player.x - p.x,
      dz = player.z - p.z,
      c = Math.cos(p.yaw),
      s = Math.sin(p.yaw);
    const ahead = dx * s + dz * c,
      across = Math.abs(dx * c - dz * s);
    const inLane =
      ahead > 0 &&
      across < 1.12 * this.scale + 0.47 * goatSize &&
      Math.abs(player.y - p.y - this.scale) < 1.5 * this.scale + goatSize;
    // He pulls up for anybody who has business with him, so nobody has to chase the van.
    const target = hailed ? 0 : inLane
      ? Math.min(1, Math.max(0, (ahead - 2.6 * this.scale - 0.6 * goatSize) / (5 * this.scale)))
      : 1;
    this.pace = Math.max(this.pace - 3 * dt, Math.min(this.pace + 0.8 * dt, target));
    // The cat works on foot even if a goat waits in front of the parked truck.
    const end =
      this.time < this.run.pickup.duration
        ? this.run.pickup.duration
        : this.time >= this.run.marketArrival &&
            this.time < this.run.marketArrival + this.run.dropoff.duration
          ? this.run.marketArrival + this.run.dropoff.duration
          : undefined;
    // On foot he waits for anybody who wants a word.
    if (end === undefined || !hailed) this.time =
      end === undefined ? (this.time + dt * this.pace) % this.run.period : Math.min(end, this.time + dt);
    const next = this.run.at(this.time);
    this.body.setNextKinematicTranslation(next);
    this.body.setNextKinematicRotation(
      this.rotation.setFromEuler(this.angles.set(next.pitch, next.yaw, next.roll)),
    );
  }
}
