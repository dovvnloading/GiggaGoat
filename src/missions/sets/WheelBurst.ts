import * as T from 'three';
import { TAU, Wreck, cos, ink, mix, roll, sin, type Kit } from '../things/kit';

const HUES = [0xff4f94, 0xffc42e, 0x2fd0c4, 0x7d4dff, 0xff7a24].map(ink);
/** Skate wheels and gold stars flying out of a landing. They bounce, roll to a stop and sink away. */
export class WheelBurst {
  readonly root = new T.Group(); private readonly bits = new Wreck(); private age = -1;
  constructor(private readonly kit: Kit) { this.root.name = 'wheel burst'; this.root.visible = false; }
  /** The root must already stand where the landing was, scaled to metres. */
  go(): void {
    this.root.visible = true; this.age = 0; const { kit, root } = this;
    for (let i = 0; i < 17; i++) {
      const star = i % 2 === 1, a = i * 2.4, r = .25 + .2 * roll(i), hue = HUES[i % 5]!, m = star ? kit.mesh('landing star', c => c.surface(60, 16, (u, v, p) => { const b = u * TAU, e = v * Math.PI, q = .118 + .062 * cos(b * 5) + .012 * cos(b * 10), s = sin(e) ** .7; p.set(sin(b) * q * s, cos(b) * q * s, cos(e) * .045); }, (_, v) => mix(ink(0xffb91e), ink(0xffe38a), sin(v * Math.PI) * .5), 'paint'), root)
        : kit.mesh('skate wheel ' + i % 5, c => {
          c.place([0, 0, 0], [Math.PI / 2, 0, 0]).turned([[.062, .046], [.09, .052], [.104, .046], [.114, .03], [.1165, 0], [.114, -.03], [.104, -.046], [.09, -.052], [.062, -.046]], (_, __, p) => { const q = Math.hypot(p.x, p.z); return q > .082 && q < .094 ? ink(0xfff6e4) : hue; }, 'gloss', 56, 4);
          c.turned([[.03, .034], [.062, .04], [.062, .04], [.062, .046]], ink(0xf6f1e6), 'plastic', 44, 2).turned([[.062, -.046], [.062, -.04], [.062, -.04], [.03, -.034]], ink(0xf6f1e6), 'plastic', 44, 2); for (const s of [-1, 1]) c.turned([[.013, s * .034], [.013, s * .037], [.024, s * .038], [.024, s * .038], [.031, s * .036]], (_, __, p) => Math.hypot(p.x, p.z) > .0245 ? ink(0xd5d8df) : ink(0x2a2c33), 'steel', 34, 2); c.turned([[.013, .037], [.013, -.037]], ink(0x9a9da6), 'steel', 24).place();
        }, root);
      m.position.set(sin(a) * r, .35 + .3 * roll(i + 3), cos(a) * r); m.rotation.set(roll(i) * 6, roll(i + 1) * 6, roll(i + 2) * 6); this.bits.add(m, star ? .06 : .1);
    }
    this.bits.blow(new T.Vector3(.001, 0, 0), 1.1); kit.dust(root, 26, 3.6, 0xd9c7a4, .55); for (let i = 0; i < 30; i++) { const a = i * 2.4; kit.loose('glint', root, sin(a) * .3, .5, cos(a) * .3, sin(a) * (2 + 2 * roll(i)), 2.4 + 3 * roll(i + 4), cos(a) * (2 + 2 * roll(i)), { size: .08 + .06 * roll(i + 8), colour: i % 3 ? 0xffd34d : 0xffffff, life: 1.2, gravity: 6 }); }
  }
  update(dt: number): void { if (this.age < 0) return; this.age += dt; this.bits.tick(dt, this.age > 3.4 ? 1 : 0); if (this.age > 5) { this.root.visible = false; this.age = -1; this.root.clear(); } }
}
