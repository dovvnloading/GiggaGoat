import * as T from 'three';

/** How far to turn a joint from where the animation left it: x nods, y turns, z tips to the side, measured the way the body faces. */
export type Joints = Readonly<Record<string, readonly [x: number, y: number, z: number]>>;
interface Held { bone: T.Object3D; base: T.Quaternion; wrote: T.Quaternion }
/** Strikes a pose on top of whatever the animation is doing, and hands every joint back afterwards. */
export class Poser {
  private readonly held = new Map<string, Held>(); private hero?: T.Object3D;
  private readonly q = new T.Quaternion(); private readonly face = new T.Quaternion(); private readonly around = new T.Quaternion(); private readonly e = new T.Euler();
  /** `much` runs from 0, at ease, to 1. Give it the outermost object that turns with the body. */
  apply(hero: T.Object3D | undefined, joints: Joints, much: number): void {
    if (hero !== this.hero) { this.release(); this.hero = hero; } if (!hero) return; this.release(); if (much <= .001) return;
    hero.updateWorldMatrix(true, true); hero.getWorldQuaternion(this.face);
    for (const [name, [x, y, z]] of Object.entries(joints)) {
      let h = this.held.get(name); if (!h) { const bone = hero.getObjectByName(name); if (!bone) continue; h = { bone, base: new T.Quaternion(), wrote: new T.Quaternion() }; this.held.set(name, h); }
      const { bone } = h; h.base.copy(bone.quaternion);
      // The turn is given in the body's own directions, so take it into the parent joint's.
      this.q.setFromEuler(this.e.set(x * much, y * much, z * much)).premultiply(this.face).multiply(this.around.copy(this.face).invert()); bone.parent!.getWorldQuaternion(this.around); this.q.premultiply(this.around.clone().invert()).multiply(this.around); bone.quaternion.premultiply(this.q); h.wrote.copy(bone.quaternion); bone.updateMatrixWorld(true);
    }
  }
  /** Give back every joint the animation has not already taken over. */
  release(): void { for (const { bone, base, wrote } of this.held.values()) if (bone.quaternion.equals(wrote)) bone.quaternion.copy(base); }
}

/** Three for the goat: nose in the air, up on the hind legs, and a coy look back. */
export const GOAT: readonly Joints[] = [
  { joint_16: [.18, 0, 0], joint_15: [.2, .2, 0], joint_30: [.42, .5, .08], joint_22: [1.55, 0, 0], joint_20: [-1.75, 0, 0], joint_19: [-.6, 0, 0] },
  { joint_01: [.85, 0, 0], joint_10: [-.8, 0, 0], joint_14: [-.8, 0, 0], joint_16: [-.25, 0, 0], joint_15: [-.35, 0, 0], joint_30: [.1, .25, 0], joint_22: [.95, 0, .12], joint_20: [-1.1, 0, 0], joint_27: [.45, 0, -.12], joint_25: [-1.3, 0, 0] },
  { joint_16: [0, .45, 0], joint_15: [0, .55, .1], joint_30: [.12, .6, .32], joint_14: [-.75, 0, 0], joint_12: [-.35, 0, 0], joint_27: [.3, 0, 0] },
];
/** And three for Roman: strongman, superhero and ballerina. */
export const ROMAN: readonly Joints[] = [
  { Chest: [.08, 0, 0], Head: [.05, .55, 0], ArmL: [0, 0, -1.45], ElbowL: [.25, 0, -1.75], ArmR: [0, 0, 1.45], ElbowR: [.25, 0, 1.75], ThighL: [0, 0, -.16], ThighR: [0, 0, .16] },
  { Spine: [.06, 0, .1], Head: [.3, -.3, 0], ArmR: [.25, 0, 2.75], ElbowR: [0, 0, .12], ArmL: [-.35, 0, -.95], ElbowL: [.5, 0, 1.5], ThighR: [.45, 0, .22], KneeR: [-.75, 0, 0], ThighL: [0, 0, -.12] },
  { Spine: [0, 0, -.06], Head: [.1, .3, .2], ArmL: [.35, 0, -2.35], ElbowL: [.15, 0, -1.1], ArmR: [.35, 0, 2.35], ElbowR: [.15, 0, 1.1], ThighR: [.55, -.6, .75], KneeR: [-.5, 0, -1.75] },
];
