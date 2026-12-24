import { Euler, Quaternion, Vector3, type Object3D } from 'three';
import type { Puppet } from './Puppet';
import { Arm, Limb } from './Limb';

const { sin, max, min } = Math, ease = (x: number): number => { const t = min(1, max(0, x)); return t * t * (3 - 2 * t); };
/** What very sharp lemonade does to a face: it takes a moment, then everything screws up, hands fly to the cheeks and the head shivers. */
export class Sour {
  static readonly LONG = 2.9;
  private readonly head: Object3D | undefined; private readonly nod: Limb | undefined; private readonly arms: Array<[Arm, number]> = []; private readonly plain = new Vector3(1, 1, 1); private readonly q = new Quaternion(); private readonly turn = new Euler();
  constructor(private readonly puppet: Puppet) {
    this.head = puppet.bone(/^head$/i); if (this.head) { this.plain.copy(this.head.scale); this.nod = new Limb(this.head, new Vector3(0, 1, 0)); }
    for (const side of ['left', 'right'] as const) { const arm = Arm.of(puppet, side); if (arm) this.arms.push([arm, side === 'left' ? 1 : -1]); }
  }
  /** `t` is seconds since the last sip. Returns how screwed up the face is, 0 to 1. */
  update(t: number, calm: boolean): number {
    const p = ease((t - .22) / .16) * (1 - ease((t - 2.1) / .5)), shiver = p * sin(t * (calm ? 22 : 38)) * (1 - .45 * ease((t - .5) / 1.4)), { pivot } = this.puppet;
    this.head?.scale.set(this.plain.x * (1 - .23 * p), this.plain.y * (1 - .19 * p + .04 * shiver), this.plain.z * (1 + .12 * p)); this.nod?.extra.setFromEuler(this.turn.set(.2 * p - .22 * ease(t / .2) * (1 - ease((t - .2) / .2)), .24 * shiver, .12 * p * sin(t * 5)));
    pivot.scale.set(1 + .05 * p, 1 - .06 * p + .015 * shiver, 1 + .05 * p); pivot.rotation.x = .1 * p; pivot.rotation.z = .02 * shiver; pivot.getWorldQuaternion(this.q);
    for (const [arm, s] of this.arms) arm.aim(new Vector3(.75 * s, -.35, .5).applyQuaternion(this.q), new Vector3(-.42 * s, .95, .25 + .05 * shiver).applyQuaternion(this.q), p);
    return p;
  }
  release(): void { this.head?.scale.copy(this.plain); this.nod?.release(); for (const [a] of this.arms) a.release(); this.puppet.pivot.rotation.set(0, this.puppet.pivot.rotation.y, 0); this.puppet.pivot.scale.setScalar(1); }
}
