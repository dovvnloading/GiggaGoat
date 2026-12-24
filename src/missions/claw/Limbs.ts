import * as T from 'three';

/** Bends a character's bones on top of whatever they are already doing. Call `begin` once a frame, then any of the others. */
export class Limbs {
  private readonly held = new Map<T.Object3D, { from: T.Quaternion; to: T.Quaternion }>();
  private readonly turn = new T.Quaternion(); private readonly over = new T.Quaternion(); private readonly a = new T.Vector3(); private readonly b = new T.Vector3(); private readonly c = new T.Vector3();
  /** Puts back any bone nothing else has moved since, so a bend never adds to itself. */
  begin(): void { for (const [bone, { from, to }] of this.held) if (bone.quaternion.equals(to)) bone.quaternion.copy(from); this.held.clear(); }
  /** Turns a bone by `angle` about a direction in the world. */
  bend(bone: T.Object3D | null | undefined, axis: T.Vector3, angle: number): void { if (bone && Math.abs(angle) > 1e-4) this.apply(bone, this.turn.setFromAxisAngle(axis, angle)); }
  /** Points a bone so that its child lies towards a place in the world. */
  aim(bone: T.Object3D | undefined, child: T.Object3D | undefined, to: T.Vector3, amount = 1): void {
    if (!bone || !child || amount <= 0) return; bone.getWorldPosition(this.a); child.getWorldPosition(this.b).sub(this.a).normalize(); this.c.copy(to).sub(this.a).normalize();
    this.turn.setFromUnitVectors(this.b, this.c); if (amount < 1) this.turn.slerp(this.over.identity(), 1 - amount); this.apply(bone, this.turn);
  }
  private apply(bone: T.Object3D, world: T.Quaternion): void {
    const from = this.held.get(bone)?.from ?? bone.quaternion.clone(), parent = bone.parent!.getWorldQuaternion(this.over), back = parent.clone().invert();
    bone.quaternion.premultiply(parent).premultiply(world).premultiply(back).normalize(); bone.updateWorldMatrix(false, true); this.held.set(bone, { from, to: bone.quaternion.clone() });
  }
}
