import * as T from 'three';
import { ink, max, min, mix, rough, smoothstep, type Kit } from '../things/kit';

interface Finger { base: T.Group; tip: T.Group; out: number }
/** One big padded skate glove whose fingers open one at a time. The wrist is at the origin, fingers go up y, and the palm faces −z. `side` 1 is a right hand. */
export class CountingHand {
  readonly root = new T.Group(); private readonly fingers: Finger[] = [];
  constructor(kit: Kit, side: 1 | -1) {
    this.root.name = 'counting glove'; const black = ink(0x23202c), orange = ink(0xff6a1f), pad = ink(0xf6efe0), purple = ink(0x5c36b8), hand = new T.Group(); hand.scale.x = side; this.root.add(hand);
    kit.mesh('glove palm', c => {
      c.loft([[0, -.055, 0], [0, -.02, 0], [0, .03, 0], [0, .09, 0], [0, .125, 0]], [.044, .043, .058, .064, .054], [.034, .032, .036, .034, .022], (_, a, p) => p.y < -.018 ? orange : Math.sin(a) < -.2 ? mix(black, ink(0x3a3446), rough(p, 40)) : mix(purple, ink(0x432590), rough(p, 30)), 'felt', { rings: 34, sides: 34, caps: [.03, .22] });
      c.loft([[-.052, -.036, -.002], [0, -.036, -.036], [.052, -.036, -.002]], [.013, .013], [.004, .004], pad, 'canvas', { rings: 20, sides: 12, side: [0, 1, 0] }); c.place([0, .055, -.037], [-Math.PI / 2, 0, 0]).turned([[0, .012], [.03, .012], [.035, .008], [.036, 0]], pad, 'plastic', 36).place();
      for (let i = 0; i < 4; i++) c.ball([-.045 + i * .03, .1, .03], [.0135, .014, .01], orange, 'rubber', 18);
    }, hand);
    const finger = (key: string, long: number, fat: number, at: T.Vector3, turn: number): void => {
      const base = new T.Group(), tip = new T.Group(); base.position.copy(at); base.rotation.order = 'ZXY'; base.rotation.z = turn; tip.position.y = long * .5; hand.add(base); base.add(tip); this.fingers.push({ base, tip, out: 0 });
      kit.mesh('glove ' + key + ' base', c => c.loft([[0, -.014, 0], [0, long * .25, .001], [0, long * .52, 0]], [fat, fat * 1.02, fat * .95], [fat, fat * 1.02, fat * .95], purple, 'felt', { rings: 18, sides: 22, caps: [.2, .22] }), base);
      kit.mesh('glove ' + key + ' tip', c => { c.loft([[0, -.012, 0], [0, long * .2, 0], [0, long * .5, -.002]], [fat * .97, fat * .97, fat * .84], [fat * .97, fat * .97, fat * .8], v => v > .5 ? orange : purple, 'felt', { rings: 22, sides: 22, caps: [.18, .32] }); c.cord([[-fat * .95, long * .21, -.002], [0, long * .21, fat * .98], [fat * .95, long * .21, -.002]], .0022, pad, 'wool', { rings: 16, sides: 6 }); }, tip);
    };
    // Order they open in: first finger, middle, ring, little, thumb.
    finger('first', .108, .0165, new T.Vector3(-.043, .112, 0), .1); finger('middle', .12, .017, new T.Vector3(-.0145, .12, 0), .02); finger('ring', .11, .0165, new T.Vector3(.0145, .118, 0), -.05); finger('little', .09, .0145, new T.Vector3(.043, .106, 0), -.14); finger('thumb', .1, .019, new T.Vector3(-.05, .026, -.004), .85);
  }
  /** Opens `count` fingers and curls the rest. */
  update(dt: number, count: number): void {
    this.fingers.forEach((f, i) => { f.out += ((i < count ? 1 : 0) - f.out) * min(1, dt * 11); const curl = 1 - smoothstep(f.out, 0, 1), pop = .12 * Math.sin(max(0, min(1, f.out)) * Math.PI); if (i < 4) { f.base.rotation.x = -1.5 * curl + pop; f.tip.rotation.x = -1.75 * curl; } else { f.base.rotation.z = .85 - .6 * curl; f.base.rotation.x = -.95 * curl; f.tip.rotation.z = -1.1 * curl; } });
  }
}
