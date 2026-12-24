import * as T from 'three';
import type { Clay } from '../Clay';
import { TAU, cos, damp, ink, mix, sin, smoothstep, type Kit } from '../things/kit';
import type { SetFrame } from './set';

export type Taste = 'lovely' | 'odd' | 'bad' | 'worst';
/** A wet pink tongue hanging from the origin, with its groove. */
const tongueShape = (c: Clay): void => {
  const pink = ink(0xf2788c), deep = ink(0xc2455f); c.surface(28, 30, (u, v, out) => { const a = u * TAU, t = v, w = .05 * (1 + .12 * sin(t * 3)) * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - .72) / .28) ** 2)), thick = .013 * (1 - .4 * t) * Math.min(1, w * 40); out.set(cos(a) * w, -t * t * .2 * 1.05, -Math.sqrt(t) * .075 + sin(a) * thick - (sin(a) < 0 ? .007 * Math.max(0, 1 - Math.abs(cos(a)) * 5) * -1 : 0)); }, (u, v) => mix(pink, deep, .5 * smoothstep(.1 - Math.abs(cos(u * TAU)), 0, .1) + .35 * (1 - v)), 'icing');
};
/** Where the mouth is from the head mount. */
const LIPS = { goat: [0, -.475, .13, 1], roman: [0, -.138, -.115, .36] } as const;
/** What the player thinks of what they have just licked: the tongue stays out and shivers, and the head shakes with it. */
export class Reaction {
  readonly root = new T.Group();
  private readonly tongue: T.Mesh; private t = 9; private taste: Taste = 'odd'; private out = 0; private drip = 0; private readonly q = new T.Quaternion();
  constructor(private readonly kit: Kit) { this.root.name = 'taste'; this.tongue = kit.mesh('player tongue', tongueShape, this.root); this.root.visible = false; }
  play(taste: Taste): void { this.t = 0; this.taste = taste; }
  update(f: SetFrame): void {
    this.t += f.dt; const { t, taste, kit } = this, long = taste === 'worst' ? 2.6 : taste === 'bad' ? 1.7 : 1.1, on = t > .22 && t < long; this.out = damp(this.out, on ? 1 : 0, on ? 16 : 9, f.dt); this.root.visible = this.out > .02; if (!this.root.visible) return;
    const head = f.mounts.head, [x, y, z, size] = LIPS[f.isRoman ? 'roman' : 'goat'], hard = taste === 'lovely' ? 0 : taste === 'odd' ? .45 : taste === 'bad' ? .8 : 1.15, shiver = f.reducedMotion ? 0 : hard * Math.exp(-Math.max(0, t - .3) * (taste === 'worst' ? .7 : 1.6)); head.updateWorldMatrix(true, false);
    // The rig is posed fresh every frame, so a shake here never builds up.
    const bone = head.parent; if (bone && shiver > .02) { bone.quaternion.multiply(this.q.setFromAxisAngle(T.Object3D.DEFAULT_UP, .11 * shiver * sin(t * 47))); bone.updateWorldMatrix(false, true); }
    this.root.position.set(x, y, z).applyMatrix4(head.matrixWorld); head.getWorldQuaternion(this.root.quaternion); const s = size * f.size * f.k; this.root.scale.set(s, s * this.out, s * (.4 + .6 * this.out));
    this.tongue.rotation.set(.14 * shiver * sin(t * 39), 0, taste === 'lovely' ? .5 * sin(t * 9) : .3 * shiver * sin(t * 53)); if (f.reducedMotion || (this.drip -= f.dt) > 0) return;
    if (taste === 'lovely') { this.drip = .16; kit.loose('heart', this.root, (Math.random() - .5) * .5, .25, 0, (Math.random() - .5) * .5, .8, 0, { size: .1, colour: 0xff5d8f, life: 1, gravity: -.4 }); }
    else if (taste === 'worst') { this.drip = .1; kit.puff(this.root, (Math.random() - .5) * .3, -.02, -.12, (Math.random() - .5) * .5, .35, -.35, { size: .09, grow: 3, life: 1, alpha: .42, colour: 0x9ccf4a, drag: 1 }); }
    else { this.drip = .09; kit.loose('crumb', this.root, (Math.random() - .5) * .1, -.18, -.06, (Math.random() - .5) * 1.4, .7, (Math.random() - .5) * 1.4, { size: .022, colour: 0xd8f4ff, life: .5, gravity: 7 }); }
  }
}
