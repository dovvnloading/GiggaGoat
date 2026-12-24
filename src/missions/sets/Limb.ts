import { Group, Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import type { Puppet } from './Puppet';

/* Islanders write their own bones every frame, after the sets have run. So nothing here changes a bone: it changes what is drawn, at the moment a bone's
 * matrix is worked out, and leaves the bone's own turn as it was. The order things run in never matters, and letting go puts everything back. */

const plain = Object3D.prototype.updateMatrix, parentTurn = new Quaternion(), swing = new Quaternion(), was = new Quaternion(), way = new Vector3(), spare = new Vector3(), flat = new Matrix4();
const turnOf = (o: Object3D | null, out: Quaternion): Quaternion => { if (!o) return out.identity(); o.matrixWorld.decompose(spare, out, new Vector3()); return out; };

/** One bone that leans towards a direction in the world. */
export class Limb {
  /** World direction the bone should point along, and how far it gives in to it, 0 to 1. */
  readonly to = new Vector3(0, 1, 0); weight = 0;
  /** Extra turn on top, about the bone's own axes. */
  readonly extra = new Quaternion();
  /** `tip` is where the bone ends, in its own space. */
  constructor(readonly bone: Object3D, readonly tip: Vector3) {
    const mine = this;
    bone.updateMatrix = function (this: Object3D): void {
      was.copy(this.quaternion);
      if (mine.weight > .001) {
        turnOf(this.parent, parentTurn); way.copy(mine.tip).normalize().applyQuaternion(this.quaternion).applyQuaternion(parentTurn);
        swing.setFromUnitVectors(way, spare.copy(mine.to).normalize()); swing.slerp(parentTurn.clone().identity(), 1 - Math.min(1, mine.weight));
        // From the world's axes into the parent's.
        this.quaternion.premultiply(parentTurn.clone().invert().multiply(swing).multiply(parentTurn));
      }
      this.quaternion.multiply(mine.extra); plain.call(this); this.quaternion.copy(was);
    };
  }
  /** Where the end of the bone is drawn. */
  end(out: Vector3): Vector3 { this.bone.updateWorldMatrix(true, false); return out.copy(this.tip).applyMatrix4(this.bone.matrixWorld); }
  release(): void { this.bone.updateMatrix = plain; }
}
/** Something carried by a bone. It keeps its own size and faces wherever `turn` says, in the world. */
export class Held {
  readonly root = new Group(); readonly turn = new Quaternion(); size = 1;
  /** Where it sits: a point in the bone's space, then a shift in the prop's own. */
  constructor(private readonly bone: Object3D, readonly grip: Vector3, readonly shift = new Vector3()) {
    const mine = this, at = new Vector3(), size = new Vector3(), world = new Matrix4(), root = this.root; root.name = 'held by an islander';
    root.updateMatrix = function (): void {
      const up = bone.matrixWorld; size.setScalar(Math.max(1e-4, mine.size)); at.copy(mine.shift).multiply(size).applyQuaternion(mine.turn).add(way.copy(mine.grip).applyMatrix4(up));
      world.compose(at, mine.turn, size); this.matrix.copy(flat.copy(up).invert()).multiply(world); this.matrixWorldNeedsUpdate = true;
    };
    bone.add(root);
  }
  release(): void { this.root.removeFromParent(); }
}
/** An islander's arm: shoulder to elbow, elbow to hand. */
export class Arm {
  readonly upper: Limb; readonly fore: Limb; readonly hand: Object3D; readonly palm: Vector3;
  private constructor(upper: Object3D, fore: Object3D, hand: Object3D | undefined) {
    const down = hand ? hand.position.clone() : fore.position.clone().multiplyScalar(1.46);
    this.upper = new Limb(upper, fore.position.clone()); this.fore = new Limb(fore, down); this.hand = hand ?? fore; this.palm = hand ? hand.children.find(c => c.name.startsWith('fingers'))?.position.clone().multiplyScalar(.85) ?? new Vector3() : down.clone();
  }
  /** `side` as the islander sees it. Undefined when the model has no such arm. */
  static of(puppet: Pick<Puppet, 'bone'>, side: 'left' | 'right'): Arm | undefined {
    const l = side === 'left', find = (s: string): Object3D | undefined => puppet.bone(new RegExp('^(' + s + ')$', 'i')), upper = find(l ? 'LeftArm|armL' : 'RightArm|armR'), fore = find(l ? 'LeftForeArm|forearmL|ElbowL' : 'RightForeArm|forearmR|ElbowR');
    return upper && fore ? new Arm(upper, fore, find(l ? 'LeftHand|WristL|handL' : 'RightHand|WristR|handR')) : undefined;
  }
  /** Points both halves along world directions. */
  aim(upper: Vector3, fore: Vector3, weight: number): void { this.upper.to.copy(upper); this.fore.to.copy(fore); this.upper.weight = this.fore.weight = weight; }
  /** Puts a prop in the hand. */
  give(shift?: Vector3): Held { return new Held(this.hand, this.palm, shift); }
  release(): void { this.upper.release(); this.fore.release(); }
}
