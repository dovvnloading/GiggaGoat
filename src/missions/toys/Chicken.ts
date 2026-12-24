import * as T from 'three';
import { Clay, noise, bell } from '../Clay';

const { PI, sin, cos, abs, max, exp } = Math, ink = (hex: number): T.Color => new T.Color(hex);
const RUBBER = ink(0xffcf2e), DEEP = ink(0xe8960f), RED = ink(0xe5262b), ORANGE = ink(0xff7d1a), BLACK = ink(0x14100f), WHITE = ink(0xfffdf4), DIRT = ink(0x8a6326);
/** A joke-shop rubber chicken, .95 m from feet to comb. It hangs along −y from its neck; its body, neck and legs flop on their own. */
export class Chicken {
  readonly root = new T.Group(); private readonly neck = new T.Group(); private readonly tail = new T.Group(); private readonly legs: T.Group[] = []; private readonly wings: T.Group[] = []; private readonly made: T.BufferGeometry[] = []; private flop = 0; private lag = 0;
  constructor(paint: T.Material) {
    this.root.name = 'Rubber chicken';
    const mesh = (to: T.Object3D, build: (c: Clay) => void): void => { const c = new Clay(); build(c); const g = c.geometry(), m = new T.Mesh(g, paint); this.made.push(g); m.castShadow = m.receiveShadow = true; to.add(m); };
    const skin = (x: number, y: number, z: number, seam = true): T.Color => { const c = RUBBER.clone().lerp(DEEP, .5 * noise(x * 5, y * 5, z * 5 + 2)); if (noise(x * 13, y * 9, z * 13 + 8) > .74) c.lerp(DIRT, .45); return seam ? c.lerp(DEEP, .8 * bell(x, .005)) : c; };
    // Plucked skin: little pimples all over, and the line where the two halves of the mould met.
    mesh(this.root, c => c.loft([[0, .02, 0], [0, -.09, 0], [0, -.23, .02], [0, -.36, .03], [0, -.43, .03]], [.052, .09, .125, .11, .04], [.05, .085, .12, .115, .04], (_, __, p) => skin(p.x, p.y, p.z), 'rubber', { rings: 60, sides: 44, caps: [.02, .14], bump: (t, a) => 1 + .022 * max(0, noise(t * 34, cos(a) * 9, sin(a) * 9) - .55) * 3 + .02 * (bell(cos(a), .05)) }));
    this.neck.position.set(0, .01, 0); this.root.add(this.neck);
    mesh(this.neck, c => {
      c.loft([[0, -.02, 0], [0, .1, -.012], [0, .21, 0], [0, .27, -.01]], [.05, .038, .037, .045], [.05, .038, .037, .045], (_, __, p) => skin(p.x, p.y, p.z), 'rubber', { rings: 40, sides: 26, caps: [0, 0], bump: t => 1 + .05 * sin(t * 44) });
      c.ball([0, .31, -.018], [.067, .076, .08], p => skin(p.x, p.y, p.z), 'rubber', 34);
      c.loft([[0, .37, .055], [0, .405, .02], [0, .42, -.03], [0, .385, -.075]], [.014, .018, .018, .01], [.02, .045, .05, .02], RED, 'rubber', { rings: 44, sides: 16, bump: t => 1 + .3 * abs(sin(t * PI * 4)) });
      c.loft([[0, .318, -.075], [0, .315, -.12], [0, .298, -.168]], [.034, .024, .004], [.02, .015, .003], ORANGE, 'rubber', { rings: 16, sides: 18 }).loft([[0, .285, -.07], [0, .268, -.105], [0, .25, -.135]], [.03, .021, .005], [.012, .009, .003], ORANGE.clone().multiplyScalar(.85), 'rubber', { rings: 14, sides: 16 }).ball([0, .291, -.088], [.022, .014, .03], ink(0x7a1420), 'matte', 12);
      for (const s of [-1, 1]) { c.ball([s * .044, .335, -.062], [.027, .033, .022], WHITE, 'gloss', 20).ball([s * .053, .331 - s * .006, -.078], [.011, .013, .009], BLACK, 'gloss', 14).loft([[s * .016, .256, -.078], [s * .02, .222, -.086], [s * .018, .196, -.082]], [.009, .017, .009], [.009, .014, .009], RED, 'rubber', { rings: 14, sides: 14 }); c.cord([[s * .025, .377, -.07], [s * .05, .384, -.06], [s * .068, .372, -.04]], .006, BLACK, 'matte', { rings: 10, sides: 7 }); }
    });
    for (const s of [-1, 1]) {
      const wing = new T.Group(); wing.position.set(s * .1, -.13, .02); this.root.add(wing); this.wings.push(wing); mesh(wing, c => c.loft([[0, 0, 0], [s * .06, -.05, 0], [s * .075, -.13, .01], [s * .05, -.2, .02]], [.03, .045, .04, .012], [.018, .02, .018, .008], (_, __, p) => skin(p.x + .5, p.y, p.z, false), 'rubber', { rings: 26, sides: 18, bump: (t, a) => 1 + .12 * max(0, sin(a)) * abs(sin(t * 12)) }));
      const leg = new T.Group(); leg.position.set(s * .055, -.4, .025); this.root.add(leg); this.legs.push(leg); mesh(leg, c => { c.loft([[0, .03, 0], [s * .008, -.05, 0], [s * .004, -.1, -.004], [0, -.24, 0]], [.05, .045, .018, .016], [.05, .045, .018, .016], (t, _, p) => t > .42 ? ORANGE : skin(p.x + .5, p.y, p.z, false), 'rubber', { rings: 34, sides: 18, bump: t => t > .45 ? 1 + .05 * sin(t * 90) : 1 }); for (const a of [-.6, 0, .6, PI]) c.loft([[0, -.235, 0], [sin(a) * .04, -.25, -cos(a) * .045], [sin(a) * .085, -.262, -cos(a) * .09]], [.016, .012, .005], [.013, .01, .005], ORANGE, 'rubber', { rings: 12, sides: 12 }); });
    }
    this.tail.position.set(0, -.38, .1); this.root.add(this.tail); mesh(this.tail, c => { for (const s of [-1, 0, 1]) c.loft([[0, 0, 0], [s * .025, -.01, .04], [s * .05, .005, .085]], [.018, .02, .005], [.012, .012, .004], (_, __, p) => skin(p.x + .5, p.y, p.z, false), 'rubber', { rings: 14, sides: 12 }); });
  }
  /** `flat` 0–1 is how squashed it is, `pull` how hard it is being swung, `sway` where to. */
  update(time: number, dt: number, pull: number, sway: number, flat: number): void {
    this.lag += (sway - this.flop) * 90 * dt; this.lag *= exp(-5 * dt); this.flop += this.lag * dt; const f = this.flop, w = sin(time * 23) * pull * .35;
    this.neck.rotation.set(f * .5 + w, 0, .16 * sin(time * 9) * pull); this.legs.forEach((l, i) => { l.rotation.set(-f * .9 + sin(time * 19 + i * 2.1) * pull * .55, 0, (i ? 1 : -1) * (.06 + .3 * pull * abs(sin(time * 13 + i)))); }); this.wings.forEach((l, i) => { l.rotation.z = (i ? 1 : -1) * (.12 + pull * (.7 + .5 * sin(time * 27 + i))); }); this.tail.rotation.x = f * .4;
    const long = 1 + .3 * pull; this.root.scale.set((1 + .7 * flat) / Math.sqrt(long), long * (1 - .55 * flat), (1 + .7 * flat) / Math.sqrt(long));
  }
  dispose(): void { this.made.forEach(g => g.dispose()); }
}
