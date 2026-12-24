import * as T from 'three';
import { TAU, ink, mix, rough, sin, smoothstep, type Kit } from '../things/kit';

/** An orange marshalling wand with a lit cone. The grip is at the origin and it points along y. */
export function landingBat(kit: Kit): T.Group {
  const g = new T.Group(), black = ink(0x191a20), orange = ink(0xff5a12);
  kit.mesh('landing bat grip', c => { c.turned([[0, -.09], [.02, -.09], [.024, -.082], [.024, -.082], [.021, -.07], [.0215, .06], [.0215, .06], [.032, .072], [.036, .09], [.036, .1], [0, .1]], black, 'rubber', 30); for (let i = 0; i < 6; i++) c.turned([[.021, -.06 + i * .02], [.0245, -.055 + i * .02], [.021, -.05 + i * .02]], black, 'rubber', 24, 2); c.block([0, .075, .034], [.012, .02, .008], .003, ink(0xd9dce4), 'steel', { steps: 2 }); }, g);
  const cone = kit.mesh('landing bat cone', c => c.turned([[.033, .1], [.034, .2], [.034, .2], [.036, .206], [.034, .212], [.034, .212], [.031, .34], [.026, .43], [.014, .47], [0, .478]], (v, _, p) => mix(orange, ink(0xffc06a), .55 * smoothstep(p.y, .1, .3) * (1 - smoothstep(p.y, .3, .47)) + .12 * sin(p.y * 300)), 'glow', 32, 4), g); cone.castShadow = false; return g;
}
/** The pilot's clipboard: a landing form that gets a fat tick and a stamp for every flight. It faces −z; its middle is at the origin. */
export class FlightLog {
  readonly root = new T.Group(); private readonly ticks: T.Mesh[] = []; private readonly pen: T.Mesh; private since = 9; private done = 0;
  constructor(kit: Kit, private readonly rows: number) {
    this.root.name = 'flight log'; const board = ink(0x8a5a30), dark = ink(0x55331a), paper = ink(0xfbf6e8), rule = ink(0x9db4c6), navy = ink(0x1d2a52), steel = ink(0xc9cdd6), red = ink(0xe23a2e);
    kit.mesh('flight log board ' + rows, c => {
      c.block([0, 0, 0], [.3, .4, .012], .012, p => mix(board, dark, .55 * rough(p, 24)), 'cork', { steps: 3 }); c.block([0, -.012, -.0082], [.262, .342, .004], .0018, paper, 'matte', { steps: 1, fill: [8, 8, 1], bend: p => { p.z -= .016 * smoothstep(-p.y, .1, .19) * smoothstep(-p.x, .02, .14); } });
      c.block([0, .182, -.016], [.13, .04, .016], .007, steel, 'chrome', { steps: 3 }); c.cord([[-.032, .196, -.016], [-.022, .226, -.016], [.022, .226, -.016], [.032, .196, -.016]], .0048, steel, 'chrome', { rings: 26, sides: 10 }); for (const s of [-1, 1]) c.ball([s * .045, .182, -.025], [.006, .006, .003], dark, 'steel', 12);
      // A little plane, a title bar, and a box and two lines for each flight.
      c.block([.03, .13, -.0112], [.15, .017, .002], .001, navy, 'matte', { steps: 1 }); c.place([-.092, .13, -.0115]).block([0, 0, 0], [.052, .007, .002], .001, red, 'matte', { steps: 1 }).block([.004, 0, 0], [.011, .042, .002], .001, red, 'matte', { steps: 1 }).block([.022, 0, 0], [.006, .02, .002], .001, red, 'matte', { steps: 1 }).place();
      for (let i = 0; i < rows; i++) { const y = this.y(i); for (const [x, dy, w, h] of [[.082, .028, .056, .004], [.082, -.028, .056, .004], [.054, 0, .004, .056], [.11, 0, .004, .056]] as const) c.block([x, y + dy, -.0112], [w, h, .002], .0008, navy, 'matte', { steps: 1 }); for (const [dy, w] of [[.014, .15], [-.012, .11]] as const) c.block([.02 - .04 - w / 2 + .055, y + dy, -.0112], [w, .0045, .0016], .0007, rule, 'matte', { steps: 1 }); }
    }, this.root);
    for (let i = 0; i < rows; i++) { const m = kit.mesh('flight log tick', c => c.cord([[.03, .004, 0], [.006, -.022, 0], [-.042, .044, 0]], .0075, (_, __, p) => mix(ink(0x16a34a), ink(0x0c6a30), rough(p, 120)), 'paint', { rings: 30, sides: 12, bump: t => .75 + .4 * sin(t * 2.6) }), this.root); m.position.set(.082, this.y(i), -.0135); m.visible = false; this.ticks.push(m); }
    this.pen = kit.mesh('flight log pen', c => { c.turned([[0, -.075], [.0035, -.07], [.0075, -.052], [.0075, -.052], [.0085, -.045], [.0085, .05], [.007, .058], [.004, .062], [.004, .07], [0, .072]], (_, __, p) => p.y < -.052 ? steel : p.y > .058 ? steel : red, 'gloss', 24, 3); c.block([0, .04, -.0105], [.004, .045, .002], .001, steel, 'chrome', { steps: 1 }); }, this.root);
  }
  private y(i: number): number { return .068 - i * (.24 / Math.max(3, this.rows)); }
  mark(done: number): void { this.done = done; this.since = 0; }
  /** Draws the newest tick, with the pen following it. */
  update(dt: number): void {
    this.since += dt; const t = smoothstep(this.since, .55, .95), i = this.done - 1, writing = i >= 0 && this.since < 1.3; this.ticks.forEach((m, j) => { m.visible = j < i || (j === i && t > .02); const s = j === i ? t : 1; m.scale.set(s, s, 1); });
    this.pen.position.set(writing ? .11 - .1 * t : .165, writing ? this.y(i) + .06 + .05 * Math.sin(t * TAU * .4) : 0, writing ? -.05 : -.012); this.pen.rotation.set(writing ? .7 : 0, 0, writing ? -.5 : 0);
  }
}
