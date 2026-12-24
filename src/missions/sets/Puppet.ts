import { Group, Quaternion, Vector3, type Object3D } from 'three';

/** Moves an islander on top of their own animation: hops, leans, turns and things held. Put back exactly as they were when the set packs up. */
export class Puppet {
  /** Shift, turn and squash this. It sits between the islander's place in the world and their body. */
  readonly pivot = new Group();
  constructor(readonly root: Object3D) {
    this.pivot.name = 'mission puppet';
    for (const child of [...root.children]) this.pivot.add(child);
    root.add(this.pivot);
  }
  /** Turns the body to face a place, at most `speed` radians a second. */
  face(at: { x: number; z: number }, dt: number, speed = 4): void {
    const p = this.root.getWorldPosition(new Vector3()), front = new Vector3(0, 0, 1).applyQuaternion(this.root.getWorldQuaternion(new Quaternion()));
    this.ease(Math.atan2(at.x - p.x, at.z - p.z) - Math.atan2(front.x, front.z), dt, speed);
  }
  /** Eases the turn back to how they normally stand. */
  relax(dt: number): void { this.ease(0, dt, 3); this.pivot.position.multiplyScalar(Math.max(0, 1 - dt * 6)); this.pivot.rotation.x *= Math.max(0, 1 - dt * 6); this.pivot.rotation.z *= Math.max(0, 1 - dt * 6); this.pivot.scale.lerp(new Vector3(1, 1, 1), Math.min(1, dt * 6)); }
  private ease(to: number, dt: number, speed: number): void {
    const now = this.pivot.rotation.y, gap = Math.atan2(Math.sin(to - now), Math.cos(to - now)); this.pivot.rotation.y = now + Math.sign(gap) * Math.min(Math.abs(gap), speed * dt);
  }
  /** First bone whose name matches, such as /right.*hand|hand.*r$/i. */
  bone(name: RegExp): Object3D | undefined { let found: Object3D | undefined; this.pivot.traverse(o => { if (!found && name.test(o.name)) found = o; }); return found; }
  release(): void { for (const child of [...this.pivot.children]) this.root.add(child); this.pivot.removeFromParent(); }
}
