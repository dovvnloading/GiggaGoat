import * as THREE from 'three';
import type { GoatVariant } from './rigged';

/**
 * Model-space pitch (radians about the goat's +X axis) layered over the playing clip so a riding goat
 * sits on its haunches: rump down, hind legs folded under, front legs straight, head level. Positive
 * angles raise the muzzle end of a bone; listed parent first. Tuned per rig against Blender renders of
 * each GLB (the alternate goats share a rig with different rest angles in the hind legs).
 */
const SEATED: Readonly<Record<GoatVariant, readonly (readonly [string, number])[]>> = {
  hero: [
    ['joint_01', .6], ['joint_04', -1],
    ['joint_10', .75], ['joint_14', .75], ['joint_09', -1.9], ['joint_13', -1.9], ['joint_08', 1.05], ['joint_12', 1.05],
    ['joint_22', -.6], ['joint_27', -.6], ['joint_17', -.6],
  ],
  bandana: [
    ['hips', .6], ['tail1', -1],
    ['rearUprL', .5], ['rearUprR', .5], ['rearLwrL', -2.4], ['rearLwrR', -2.4], ['rearHorselinkL', 1.5], ['rearHorselinkR', 1.5],
    ['frontUprL', -.6], ['frontUprR', -.6], ['neck_01', -.7],
  ],
  bell: [
    ['hips', .6], ['tail1', -1],
    ['rearUprL', .75], ['rearUprR', .75], ['rearLwrL', -1.9], ['rearLwrR', -1.9], ['rearHorselinkL', 1.05], ['rearHorselinkR', 1.05],
    ['frontUprL', -.6], ['frontUprR', -.6], ['neck_01', -.6],
  ],
};
/** Lowering of the model (in goat sizes) that puts the folded haunches where the hooves stood. */
export const SEATED_DROP = .37;
const PITCH_AXIS = new THREE.Vector3(1, 0, 0);

interface SeatBone { bone: THREE.Bone; angle: number; base: THREE.Quaternion }

export class SkinnedSeatPose {
  private applied = false;
  private readonly modelInverse = new THREE.Quaternion();
  private readonly parent = new THREE.Quaternion();
  private readonly delta = new THREE.Quaternion();
  private readonly local = new THREE.Quaternion();

  private constructor(private readonly bones: SeatBone[]) {}

  static create(model: THREE.Object3D, variant: GoatVariant): SkinnedSeatPose | null {
    const bones: SeatBone[] = [];
    for (const [name, angle] of SEATED[variant]) {
      const bone = model.getObjectByName(name);
      if (!(bone instanceof THREE.Bone)) return null;
      bones.push({ bone, angle, base: new THREE.Quaternion() });
    }
    return new SkinnedSeatPose(bones);
  }

  /** Undo the last seated layer before the mixer runs: bones without tracks would accumulate it. */
  restore(): void {
    if (!this.applied) return;
    for (const { bone, base } of this.bones) bone.quaternion.copy(base);
    this.applied = false;
  }

  /** Fold the animated pose into a seated one. Call after the mixer, with the model placed. */
  apply(model: THREE.Object3D, weight: number): void {
    if (weight <= 0) return;
    model.updateMatrixWorld(true);
    model.getWorldQuaternion(this.modelInverse).invert();
    for (const { bone, angle, base } of this.bones) {
      base.copy(bone.quaternion);
      // Express the model-space pitch in the bone's parent frame, so it turns about the joint.
      bone.parent!.getWorldQuaternion(this.parent).premultiply(this.modelInverse);
      this.delta.setFromAxisAngle(PITCH_AXIS, angle * weight);
      this.local.copy(this.parent).invert().multiply(this.delta).multiply(this.parent);
      bone.quaternion.premultiply(this.local);
      bone.updateMatrixWorld(true);
    }
    this.applied = true;
  }
}
