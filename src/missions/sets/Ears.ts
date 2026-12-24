import { Vector3, type Object3D } from 'three';
import { max, min, sin } from '../things/kit';
import { Limb } from './Limb';

/** The goat's ear bones, root to tip, on its right and its left. */
const EARS = [['joint_35', 'joint_34', 1], ['joint_38', 'joint_37', -1]] as const;
/** Lets the goat's ears lift and flap while it is in the air. */
export class Ears {
  private readonly limbs: Array<{ limb: Limb; side: number; lag: number }> = []; private flap = 0; private readonly r = new Vector3();
  constructor(body: Object3D) {
    for (const [root, mid, side] of EARS) for (const [name, lag] of [[root, 0], [mid, .9]] as const) { let bone: Object3D | undefined; body.traverse(o => { if (o.name === name) bone = o; }); const end = bone?.children[0]; if (bone && end) this.limbs.push({ limb: new Limb(bone, end.position.clone()), side, lag }); }
  }
  /** `fall` is how fast they are going up or down, −1 to 1: ears stream the other way. */
  update(dt: number, time: number, flying: boolean, heading: number, fall: number, calm: boolean): void {
    this.flap += ((flying ? 1 : 0) - this.flap) * min(1, dt * 8); this.r.set(Math.cos(heading), 0, Math.sin(heading));
    for (const { limb, side, lag } of this.limbs) { const beat = sin(time * (calm ? 8 : 21) - lag), up = -.55 * max(-1, min(1, fall)) + .15 + beat * (.5 + .35 * (lag > 0 ? 1 : 0)); limb.to.set(this.r.x * side + Math.sin(heading) * -.25, up, this.r.z * side + Math.cos(heading) * .25); limb.weight = this.flap * .85; }
  }
  release(): void { for (const { limb } of this.limbs) limb.release(); }
}
