import * as T from 'three';
import { Clay } from '../Clay';
import { PI, TAU, cos, ink, max, sin, type Kit } from '../things/kit';

const black = ink(0x1a1720), edge = ink(0x0d0b12), steel = ink(0xc4c8d2), gold = ink(0xf0b43a), web = ink(0x4a4060);
/** The box itself: rough black covering, steel corners, a handle on each side and rubber feet. */
function cabinet(c: Clay, w: number, h: number, d: number, y: number): void {
  c.block([0, y + h / 2, 0], [w, h, d], .035, black, 'canvas', { steps: 4, fill: 2 });
  c.block([0, y + h / 2, -d / 2 + .004], [w - .07, h - .07, .03], .02, edge, 'matte', { steps: 3, fill: 2 });
  for (const sx of [-1, 1]) {
    for (const sy of [0, 1]) for (const sz of [-1, 1]) c.block([sx * (w / 2 - .034), y + (sy ? h - .034 : .034), sz * (d / 2 - .034)], [.082, .082, .082], .028, steel, 'steel', { steps: 2, fill: 2 });
    c.block([sx * (w / 2 + .001), y + h * .62, 0], [.012, .1, .24], .005, edge, 'plastic', { steps: 2, fill: 2 }); c.cord([[sx * (w / 2), y + h * .6, -.085], [sx * (w / 2 + .035), y + h * .62, -.07], [sx * (w / 2 + .035), y + h * .62, .07], [sx * (w / 2), y + h * .6, .085]], .013, steel, 'steel', { rings: 20, sides: 12 });
  }
}
/** The steel ring round a cone, and its eight bolts. */
function ring(c: Clay, x: number, y: number, z: number, r: number, bolts = 8): void {
  c.place([x, y, z], [-PI / 2, 0, 0]).turned([[r * .985, 0], [r, .012], [r * 1.05, .018], [r * 1.12, .012], [r * 1.14, 0]], steel, 'steel', 48).place();
  for (let i = 0; i < bolts; i++) { const a = (i + .5) / bolts * TAU; c.ball([x + cos(a) * r * 1.065, y + sin(a) * r * 1.065, z - .017], [.009, .009, .006], edge, 'steel', 12); }
}
/** Two boxes high, with a horn on top. Every cone sits under a stretched cloth cover, and pushes it out on the beat. It looks to −z. */
export class SpeakerStack {
  readonly root = new T.Group(); private readonly body = new T.Group(); private readonly cones: Array<{ at: T.Group; r: number; lag: number }> = []; private readonly lamp: T.Mesh;
  constructor(private readonly kit: Kit) {
    this.root.name = 'speaker stack'; this.root.add(this.body);
    kit.mesh('speaker boxes', c => Clay.at(.62, () => {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) c.place([sx * .34, 0, sz * .24]).turned([[0, 0], [.045, 0], [.05, .01], [.045, .055], [0, .055]], edge, 'rubber', 24).place();
      cabinet(c, .92, .92, .66, .05); cabinet(c, .92, .62, .58, .985); ring(c, 0, .51, -.336, .345); for (const s of [-1, 1]) ring(c, s * .225, 1.295, -.296, .185, 6);
      // The horn: a flared mouth in its own steel frame.
      c.block([0, 1.8, .02], [.8, .3, .46], .03, black, 'canvas', { steps: 4, fill: 2 });
      c.surface(64, 16, (u, v, p) => { const a = u * TAU, n = .28, s = (x: number): number => Math.sign(x) * Math.abs(x) ** n, open = v ** 1.8; p.set(s(cos(a)) * (.06 + .28 * open), 1.8 + s(sin(a)) * (.045 + .068 * open), .06 - .285 * v); }, (_, v) => v > .93 ? steel : v < .1 ? edge : ink(0x3a3346), 'gloss');
      for (const s of [-1, 0, 1]) c.block([s * .15, 1.8, -.13], [.012, .17, .12], .005, edge, 'gloss', { steps: 2 });
      c.block([0, .985 + .06, -.31], [.24, .045, .012], .006, gold, 'brass', { steps: 3 }); c.block([0, .985 + .06, -.318], [.2, .012, .006], .002, edge, 'gloss', { steps: 1 });
    }), this.body);
    this.lamp = kit.mesh('speaker lamp', c => c.ball([0, 0, 0], [.014, .014, .008], ink(0xff3b55), 'glow', 14), this.body); this.lamp.position.set(.18, 1.045, -.32); this.lamp.castShadow = false;
    const cone = (x: number, y: number, z: number, r: number, lag: number): void => { const at = new T.Group(); at.position.set(x, y, z); at.scale.setScalar(r); this.body.add(at); this.cones.push({ at, r, lag }); const m = kit.mesh('speaker cone', cover, at); m.castShadow = false; };
    cone(0, .51, -.336, .345, 0); cone(-.225, 1.295, -.296, .185, .05); cone(.225, 1.295, -.296, .185, .05);
  }
  /** `since` seconds since the last beat. `up` runs from 0, packed flat, to 1. */
  update(since: number, power: number, up: number, calm: boolean): void {
    this.root.visible = up > .01; if (!this.root.visible) return; const quick = calm ? .35 : 1;
    for (const { at, r, lag } of this.cones) { const t = max(0, since - lag), push = Math.exp(-t * 9) * cos(t * 26) * power * quick; at.scale.set(r, r, r * (1 + 1.5 * push)); at.position.z = (r > .3 ? -.336 : -.296) - .022 * push; }
    const jump = Math.exp(-since * 14) * power * quick, bounce = up < 1 ? sin(up * PI) * .12 : 0; this.body.scale.set((1 + .012 * jump + bounce) * (.3 + .7 * Math.min(1, up * 1.6)), Math.max(.01, up * (1 + bounce)) * (1 - .014 * jump), (1 + .012 * jump + bounce) * (.3 + .7 * Math.min(1, up * 1.6)));
    this.lamp.scale.setScalar(1 + .8 * jump);
  }
  /** Dust shaken off the top on a big hit. */
  shake(): void { for (let i = 0; i < 5; i++) this.kit.puff(this.root, (i - 2) * .17, 1.98, 0, (i - 2) * .3, .5, -.3, { size: .16, grow: 3, life: .9, alpha: .25, colour: 0xb9b2c4 }); }
}
/** A cone with cloth stretched over it, one unit across the radius: woven threads, a soft fold round the edge and a round cap showing through. */
function cover(c: Clay): void {
  c.place([0, 0, 0], [-PI / 2, 0, 0]).turned([[1, 0], [.985, .05], [.95, .075], [.9, .06], [.86, .035], [.8, .03], [.55, .045], [.38, .06], [.36, .085], [.3, .14], [.18, .185], [0, .2]], (_, __, p) => {
    // Threads cross both ways; the cone and its cap show through as darker and lighter rounds.
    const r = Math.hypot(p.x, p.z), thread = .5 + .5 * sin(p.x * 48) * sin(p.z * 48); return r > .9 ? edge.clone().lerp(web, .25) : web.clone().multiplyScalar(.62 + .6 * thread).lerp(ink(0xe8a53a), r < .33 ? .5 : r < .4 ? .12 : 0).multiplyScalar(r > .8 ? .8 : r > .42 && r < .5 ? .6 : 1);
  }, 'canvas', 64, 3).place();
}
