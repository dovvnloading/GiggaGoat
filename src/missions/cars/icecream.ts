import type * as T from 'three';
import type { RideModel } from '../../core/MidwayModels';
import { paintPot } from '../../core/MidwayRides';
import { Clay, type V3 } from '../Clay';
import { box, bulkheads, CarBuild, cherry, CHROME, DARK, gauge, GOLD, horns, ink, IRON, IVORY, lamp, mix, padded, pedals, rimOf, roadWheel, sauce, scoop, Shell, sprinkles, STEEL, TAU, words } from './kit';

/** The Lemonade Kid's old van, with a freezer full of ammunition. */
export function icecream(): RideModel {
  const car = new CarBuild('icecream'), c = car.body, pink = ink(0xff74ae), cream = ink(0xfff3dc), mint = ink(0x7fdcc4), rose = ink(0xf0407c), cone = ink(0xe0a04c);
  const shell = new Shell([[-1.82, .6, .34, .86], [-1.6, .8, .29, .99], [-1.1, .89, .27, 1.08], [-.6, .92, .27, 1.04], [.42, .93, .27, 1.02], [1.1, .93, .27, 1.035], [1.6, .92, .28, 1.02], [1.82, .86, .33, .94]], { corner: [.42, .34], caps: [.1, .06], arches: [[-1.12, .34, .43, .6], [1.04, .34, .43, .6]] });
  const rim = .5, front = -.58, back = .5;
  shell.skin(c, pink, 'paint', { a: [Math.PI - rim, TAU + rim], around: 50, every: .06 });
  shell.skin(c, pink, 'paint', { a: [rim, Math.PI - rim], to: front, around: 26, every: .06 }).skin(c, pink, 'paint', { a: [rim, Math.PI - rim], from: back, around: 20, every: .1 });
  shell.skin(c, cream, 'plastic', { a: [Math.PI - rim, TAU + rim], from: -.86, to: back, around: 36, every: .1, lift: -.05, floor: .59 });
  bulkheads(c, shell, -.86, back, .59, rim, cream, 'plastic');
  c.cord(rimOf(shell, front, back, rim), .03, CHROME, 'chrome', { rings: 90, sides: 9, side: [0, 1, 0], caps: [0, 0] });
  shell.lips(c, CHROME, 'chrome', .022);
  // A mint flash with a chrome line on each edge.
  for (const s of [-1, 1]) {
    shell.decal(c, s, (x, t) => { const z = -1.62 + t * 3.36; return [z, .77 + x * (.07 - .055 * Math.max(0, -z - .9))]; }, mint, 'paint', .004, 6, 60);
    for (const d of [-1, 1]) c.cord(shell.line(s, z => .77 + d * (.075 - .055 * Math.max(0, -z - .9)), -1.62, 1.74, 16, .006), .009, CHROME, 'chrome', { rings: 48, sides: 6, side: [0, 1, 0] });
  }
  // The shop behind the seats: cream enamel with a rounded roof.
  const shop = new Shell([[.46, .88, .94, 1.82], [.7, .92, .94, 1.86], [1.55, .92, .94, 1.86], [1.8, .87, .94, 1.8]], { corner: [.3, .16], caps: [.07, .07] });
  shop.skin(c, cream, 'paint', { around: 64, every: .09 });
  for (const s of [-1, 1]) {
    // A hatch with depth, a counter, cones in a rack and a board.
    box(c, [s * .905, 1.37, 1.12], [.05, .54, .92], .03, CHROME, 'chrome'); box(c, [s * .915, 1.37, 1.12], [.05, .47, .85], .02, ink(0x3c2745), 'felt');
    box(c, [s * 1.0, 1.1, 1.12], [.26, .04, 1.0], .018, STEEL, 'steel');
    for (const [z, tint, r] of [[.86, 0xffeec2, .07], [1.06, 0xff8fc0, .075], [1.26, 0x8fe3cf, .07]] as const) {
      c.place([s * 1.0, 1.125, z]).turned([[.012, 0], [.058, .2], [.064, .2], [.064, .2], [.06, .215]], cone, 'baked', 18, 1).place(); scoop(c, [s * 1.0, 1.365, z], r, ink(tint), undefined, .5);
      c.place([s * 1.0, 1.12, z]).turned([[.05, 0], [.05, .06], [.044, .06]], CHROME, 'chrome', 14, 1).place();
    }
    words(c, 'ICE', [s * .945, 1.36, 1.43], [0, s > 0 ? -Math.PI / 2 : Math.PI / 2, 0], .015, GOLD);
    // Striped cloth on a chrome frame. It shivers as the van goes along.
    const cloth = new Clay();
    for (let i = 0; i < 9; i++) {
      const z = (i - 4) * .116;
      cloth.surface(5, 14, (u, v, out) => { const w = (u - .5) * .116, hem = v > .8 ? (v - .8) / .2 : 0, t = Math.min(1, v / .8), scallop = .035 * Math.sin(u * Math.PI); out.set(s * (t * .36 + hem * .012), .0 - t * .17 - .02 * Math.sin(t * Math.PI) - hem * (.055 + scallop), z + w); }, () => i % 2 ? cream : rose, 'canvas', true);
    }
    cloth.cord([[s * .365, -.172, -.53], [s * .365, -.172, .53]], .011, CHROME, 'chrome', { rings: 4, sides: 8, side: [1, 0, 0] });
    for (const z of [-.52, .52]) cloth.cord([[0, -.2, z], [s * .36, -.172, z]], .009, CHROME, 'chrome', { rings: 4, sides: 6, side: [0, 0, 1] });
    let still: Float32Array | undefined;
    car.moving(cloth, [s * .92, 1.79, 1.12], (m, { craft, time }) => {
      // Ripples run back along the cloth, biggest at the loose hem.
      const go = .12 + Math.min(1, Math.abs(craft.speed) / 10), p = m.geometry.getAttribute('position') as T.BufferAttribute; still ??= Float32Array.from(p.array);
      for (let i = 0; i < p.count; i++) { const x = still[i * 3]!, z = still[i * 3 + 2]!, loose = Math.min(1, Math.abs(x) / .36) ** 1.5; p.setY(i, still[i * 3 + 1]! + go * loose * (.026 * Math.sin(z * 9 - time * 19 + s) + .012 * Math.sin(z * 21 - time * 31))); }
      p.needsUpdate = true; m.rotation.z = s * go * (.03 * Math.sin(time * 17) + .02 * Math.sin(time * 29 + s));
    });
    c.cord([[s * .8, 1.02, -.56], [s * .775, 1.36, -.47], [s * .74, 1.72, -.3], [s * .76, 1.86, .06], [s * .8, 1.8, .5]], .028, CHROME, 'chrome', { rings: 40, sides: 12, side: [1, 0, 0] });
  }
  // Windscreen between the front posts.
  const pane = (u: number, v: number): V3 => { const x = u * 2 - 1; return [x * (.785 - .035 * v), 1.04 + v * .5, -.6 + v * .13 - (1 - x * x) * .1]; };
  car.pane().surface(20, 6, (u, v, out) => out.set(...pane(u, v)), () => CHROME, 'gloss', true);
  for (const v of [0, 1]) c.cord([0, .2, .4, .6, .8, 1].map(u => pane(u, v)), .015, CHROME, 'chrome', { rings: 24, sides: 8, side: [0, 1, 0] });
  c.cord([[-.02, 1.06, -.715], [.2, 1.2, -.68], [.4, 1.36, -.61]], .008, DARK, 'rubber', { rings: 8, sides: 6, side: [0, 0, 1] });

  // One enormous cone lies along the roof, already melting.
  const wall = (t: number): number => .47 * (1 - t) ** .92 + .012;
  c.place([0, 2.2, 1.12], [Math.PI / 2 + .1, 0, 0]).surface(48, 14, (u, v, out) => { const a = u * TAU, r = wall(v); out.set(Math.cos(a) * r, v * 1.18, Math.sin(a) * r); }, () => ink(0xc98838), 'baked').turned([[.44, -.05], [.5, -.05], [.51, .02], [.49, .07], [.45, .06]], ink(0xe8aa54), 'baked', 48, 3);
  // The waffle iron leaves raised ridges running both ways round.
  for (const way of [-1, 1]) for (let i = 0; i < 10; i++) c.cord(Array.from({ length: 9 }, (_, k): V3 => { const t = k / 8 * .93, a = (i / 10 + way * t * .42) * TAU; return [Math.cos(a) * wall(t), t * 1.18, Math.sin(a) * wall(t)]; }), .017, ink(0xefb860), 'baked', { rings: 20, sides: 6, side: [0, 1, 0], caps: [0, 0] });
  c.place();
  for (const s of [-1, 1]) for (const z of [1.3, 1.75]) c.cord([[s * (z > 1.5 ? .14 : .3), 1.8, z], [s * (z > 1.5 ? .14 : .3), 1.94, z]], .025, CHROME, 'chrome', { rings: 5, side: [1, 0, 0] });
  const berry = ink(0xff86ba), vanilla = ink(0xffeec2), choc = ink(0x7a4a30), jam = ink(0xc31845);
  scoop(c, [0, 2.36, .98], .5, berry, ink(0xb8285a), 1.75); scoop(c, [0, 2.66, .68], .42, vanilla, undefined, 1.5); scoop(c, [0, 2.92, .44], .34, choc, ink(0x2c140b), 1.25);
  sauce(c, [0, 2.92, .44], .342, jam, 1.0, 7); cherry(c, [0, 3.32, .42], .11); sprinkles(c, [0, 2.92, .44], .362, 40, .35);
  const drop = new Clay().ball([0, 0, 0], [.035, .06, .03], berry, 'icing', 14);
  car.moving(drop, [0, 0, 0], (m, { time }) => { const t = (time * .16) % 1; m.position.set(.35, 2.22 - (t > .7 ? (t - .7) ** 2 * 9 : 0) - .06 * t, .64); m.scale.set(1, 1 + t * .5, 1).multiplyScalar(Math.min(1, t * 4) * (t > .93 ? 0 : 1)); });

  // The face.
  for (const s of [-1, 1]) { lamp(car, s * .52, .82, -1.66, .19, { light: IVORY }); c.ball([s * .5, .82, -1.79], [.085, .105, .03], ink(0x2a1640), 'gloss', 18); c.ball([s * .5 - .03, .86, -1.817], [.024, .028, .01], IVORY, 'glow', 10); c.cord([[s * .36, 1.07, -1.62], [s * .52, 1.1, -1.65], [s * .68, 1.04, -1.6]], .022, rose, 'gloss', { rings: 12, side: [0, 0, 1] }); }
  c.ball([0, .74, -1.85], [.12, .1, .08], rose, 'gloss', 22);
  c.cord([[-.34, .56, -1.79], [-.18, .48, -1.83], [0, .455, -1.84], [.18, .48, -1.83], [.34, .56, -1.79]], .022, ink(0x7a1c46), 'gloss', { rings: 24, sides: 10, side: [0, 0, 1] });
  for (const z of [-1.86, 1.86]) { c.loft([[-.8, .35, z * .985], [-.4, .35, z], [.4, .35, z], [.8, .35, z * .985]], [.07, .07], [.045, .045], CHROME, 'chrome', { rings: 24, sides: 16, side: [0, 1, 0] }); for (const s of [-1, 1]) c.ball([s * .42, .35, z * 1.012], [.045, .085, .055], CHROME, 'chrome', 16); }
  box(c, [0, .58, 1.835], [.36, .12, .02], .008, IVORY, 'gloss'); words(c, 'BRRR 1', [0, .58, 1.848], [0, Math.PI, 0], .0125, rose);
  const stop = new Clay();
  for (const s of [-1, 1]) { box(c, [s * .68, .7, 1.8], [.12, .2, .05], .025, ink(0xb01020), 'gloss'); stop.block([s * .68, .7, 1.806], [.1, .18, .05], .02, ink(0xff3020), 'glow', { steps: 2 }); box(c, [s * .31, 1.38, 1.794], [.585, .645, .015], .006, DARK, 'rubber'); box(c, [s * .31, 1.38, 1.8], [.56, .62, .018], .008, mix(cream, pink, .25).clone(), 'paint'); c.cord([[s * .05, 1.28, 1.81], [s * .05, 1.34, 1.84], [s * .05, 1.46, 1.84], [s * .05, 1.52, 1.81]], .011, CHROME, 'chrome', { rings: 12, side: [1, 0, 0] }); }
  car.brake(stop);

  c.place([0, 1.03, -.66], [-.2, 0, 0]); box(c, [0, 0, 0], [1.4, .16, .07], .03, mint, 'gloss'); c.place();
  gauge(c, [-.36, 1.045, -.618], -.2, .058, .3); gauge(c, [.36, 1.045, -.618], -.2, .058, -1.3);
  pedals(c, .2, .69, -.78);
  padded(c, [0, .88, .08], [Math.PI / 2 - .08, 0, 0], [1.4, .6, .16], mint, { cols: 8, rows: 3, piping: cream });
  padded(c, [0, 1.16, .385], [-.12, 0, 0], [1.4, .56, .15], mint, { cols: 8, rows: 3, piping: cream });
  car.steering('icecream', [0, 1.05, -.63], cream, (w, r) => { w.place([0, 0, .0], [Math.PI / 2, 0, 0]).turned([[r * .3, -.012], [r * .3, .01], [r * .18, .024], [0, .028]], rose, 'gloss', 24, 3).place(); });
  horns(c, .14, 1.05, -1.24, .62);

  // A single scoop is loaded in the bonnet tube, then sent on its way.
  for (const z of [-1.24, -1.46]) c.block([0, 1.08, z], [.3, .14, .07], .03, STEEL, 'steel', { steps: 2 });
  c.place([0, 1.23, -1.2], [-Math.PI / 2 + .1, 0, 0]).turned([[.16, -.1], [.19, 0], [.19, .36], [.235, .44], [.24, .47], [.24, .47], [.2, .47], [.19, .3], [.18, .1], [0, .08]], STEEL, 'steel', 36, 2).turned([[.2, .1], [.215, .12], [.2, .14]], GOLD, 'gold', 32, 2).place();
  paintPot.forEach((hex, i) => {
    const ball = new Clay(); scoop(ball, [0, 0, 0], .2, ink(hex), undefined, .5);
    car.moving(ball, [0, 1.26, -1.62], (m, { drive, on }) => { const u = 1 - drive.pulse; m.visible = on && drive.color === i && drive.pulse > .04; m.position.set(0, 1.26 + Math.sin(Math.min(1, u) * Math.PI) * 1.05 - u * .98, -1.62 - u * 5.4); m.rotation.x = -u * 9; }).visible = false;
  });
  for (const z of [-1.12, 1.04]) c.cord([[-.75, .34, z], [.75, .34, z]], .05, IRON, 'steel', { rings: 4, side: [0, 0, 1], caps: [0, 0] });
  car.wheels([[-.84, .34, -1.12], [.84, .34, -1.12], [-.84, .34, 1.04], [.84, .34, 1.04]], .34, roadWheel(.34, .2, .2, mint, { lugs: 24, band: IVORY, print: 'YUM' }, rose, 'gloss'));
  return car.finish();
}
