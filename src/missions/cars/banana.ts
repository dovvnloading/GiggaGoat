import { Vector3 } from 'three';
import type { RideModel } from '../../core/MidwayModels';
import { Clay, noise, type V3 } from '../Clay';
import { box, bulkheads, CarBuild, cherry, CHROME, gauge, horns, ink, IRON, IVORY, lamp, mix, padded, pedals, piped, rimOf, roadWheel, sauce, scoop, Shell, sprinkles, TAU } from './kit';

/** Mr. Melon's parade float: a banana split with a driving seat. */
export function banana(): RideModel {
  const car = new CarBuild('banana', .8), c = car.body, yellow = ink(0xffc91c), gold = ink(0xf0a512), green = ink(0x86a02c), brown = ink(0x4a2a17), flesh = ink(0xfff0c4), red = ink(0xe0375c), cocoa = ink(0x3f1d10);
  // Five soft edges run the length of a real banana.
  const shell = new Shell([[-2.14, .07, 1.16, 1.3], [-2, .16, .98, 1.32], [-1.7, .42, .66, 1.24], [-1.1, .66, .38, 1.1], [0, .76, .3, 1.0], [.95, .7, .36, 1.06], [1.55, .46, .58, 1.18], [1.86, .18, .88, 1.28], [2.02, .09, 1.04, 1.34]],
    { corner: .8, caps: [.05, .03], swell: (z, a) => 1 + .035 * Math.cos(5 * (a + Math.PI / 2)) * taper(2.1 - Math.abs(z)) });
  const skin = (p: Vector3): ReturnType<typeof ink> => { const t = mix(yellow, gold, .55 * Math.max(0, .75 - p.y) + .35 * noise(p.x * 2, p.y * 2, p.z * 1.4)).clone(); mix(t, green, Math.max(0, (p.z - 1.35) / .6)); t.lerp(green, Math.min(1, Math.max(0, (p.z - 1.3) / .6))); return t.lerp(brown, Math.min(1, Math.max(0, (-1.96 - p.z) / .1))); };
  const rim = .42, front = -.68, back = .84;
  shell.skin(c, skin, 'paint', { a: [Math.PI - rim, TAU + rim], around: 60, every: .06 });
  shell.skin(c, skin, 'paint', { a: [rim, Math.PI - rim], to: front, around: 32, every: .06 }).skin(c, skin, 'paint', { a: [rim, Math.PI - rim], from: back, around: 32, every: .06 });
  shell.skin(c, flesh, 'petal', { a: [Math.PI - rim, TAU + rim], from: -.86, to: back, around: 40, every: .09, lift: -.05, floor: .5 });
  bulkheads(c, shell, -.86, back, .5, rim, flesh, 'petal');
  c.cord(rimOf(shell, front, back, rim), .032, flesh, 'petal', { rings: 110, sides: 9, side: [0, 1, 0], caps: [0, 0] });
  // The dried tip and the snapped stem.
  c.place([0, 1.23, -2.13], [-Math.PI / 2, 0, 0]).turned([[.075, -.02], [.085, .02], [.05, .05], [0, .035]], brown, 'bark', 24, 3).place();
  c.loft([[0, 1.2, 1.94], [0, 1.31, 2.1], [0, 1.47, 2.2]], [.1, .075, .1], [.1, .07, .095], t => mix(green, ink(0x6d6a2a), t).clone(), 'fruit', { rings: 18, sides: 20, caps: [0, .04], bump: (_t, a) => 1 + .07 * Math.cos(a * 5) }).place([0, 1.475, 2.202], [.5, 0, 0]).turned([[.085, 0], [.06, .012], [0, .008]], brown, 'bark', 20, 2).place();
  // Freckles, and long dark lines on the ridges, painted into the skin.
  for (let i = 0; i < 70; i++) {
    const s = i % 2 ? 1 : -1, z = -1.75 + ((i * .618) % 1) * 3.3, [, low, high] = shell.section(z), y = low + (high - low) * (.18 + .62 * ((i * .381) % 1)), long = .012 + .045 * ((i * .73) % 1) ** 3 + .01, wide = .006 + .008 * ((i * .29) % 1);
    if (Math.hypot(z + 1.08, y - .32) < .46 || Math.hypot(z - 1.02, y - .32) < .46) continue;
    shell.decal(c, s, (x, t) => { const b = Math.sin(t * Math.PI) ** .5; return [z + (t - .5) * 2 * long, y + x * wide * b]; }, brown, 'paint', .0025, 4, 6);
  }
  // Two strips of peel flop outward and make handy mudguards. A third curls off the tail.
  const peel = (path: (t: number) => V3, across: (t: number) => V3, wide: (t: number) => number): void => {
    for (const [tint, off] of [[yellow, .012], [flesh, -.006]] as const) c.surface(14, 36, (u, v, out) => {
      const p = new Vector3(...path(v)), q = new Vector3(...path(Math.min(1, v + .01))).sub(new Vector3(...path(Math.max(0, v - .01)))).normalize(), w = new Vector3(...across(v)).normalize(), n = q.cross(w).normalize(), x = u * 2 - 1;
      out.copy(p).addScaledVector(w, x * wide(v)).addScaledVector(n, (.05 * (1 - x * x) + off * Math.sqrt(1 - x * x * .98)));
    }, (u, v, p) => { const edge = Math.abs(u * 2 - 1); return mix(tint, tint === yellow ? gold : ink(0xf2cf7a), .5 * edge ** 6 + .35 * noise(p.x * 6, p.y * 6, p.z * 6) + .4 * Math.max(0, v - .8)).clone(); }, tint === yellow ? 'paint' : 'petal', true);
  };
  for (const s of [-1, 1]) {
    // Out from the rim, over the wheels and down.
    c.surface(16, 56, (u, v, out) => { const z = -1.42 + v * 2.78, k = Math.sin(v * Math.PI) ** .6, p = shell.point(z, s > 0 ? rim + .02 : Math.PI - rim - .02, new Vector3()), a = u * 2.15, reach = .42 * k; out.set(p.x + s * (Math.sin(a) * reach * .95 + .01), p.y + .012 + (Math.sin(a * .9) * .1 - (1 - Math.cos(a)) * .24) * k, z + .03 * Math.sin(v * 9) * u); }, (u, _v, p) => mix(flesh, ink(0xf0cd78), .3 * noise(p.x * 7, p.y * 7, p.z * 7) + .5 * u ** 8).clone(), 'petal', true);
    c.surface(16, 56, (u, v, out) => { const z = -1.42 + v * 2.78, k = Math.sin(v * Math.PI) ** .6, p = shell.point(z, s > 0 ? rim + .02 : Math.PI - rim - .02, new Vector3()), a = u * 2.15, reach = .42 * k + .014; out.set(p.x + s * (Math.sin(a) * reach * .95 + .01), p.y - .014 + (Math.sin(a * .9) * .1 - (1 - Math.cos(a)) * .24) * k, z + .03 * Math.sin(v * 9) * u); }, (u, _v, p) => mix(yellow, gold, .6 * u ** 4 + .3 * noise(p.x * 5, p.y * 5, p.z * 5)).clone(), 'paint', true);
  }
  peel(t => [.0, 1.17 + Math.sin(t * 2.5) * .5, 1.62 + t * .42 + Math.sin(t * 3) * .1], () => [1, 0, 0], t => .2 * (1 - t) ** .6 + .015);

  // Dessert goes in the boot: three scoops, sauce, cream and a cherry with a proper stalk.
  const berry = ink(0xf58ab4), vanilla = ink(0xffeec2), choc = ink(0x7a4a30);
  for (const [x, y, z, tint, chips] of [[-.31, 1.28, 1.1, berry, ink(0xb8285a)], [.31, 1.28, 1.1, vanilla, ink(0x4a2a17)], [0, 1.31, 1.4, choc, ink(0x2c140b)]] as const) { scoop(c, [x, y, z], .31, tint, chips); sauce(c, [x, y, z], .312, cocoa, .95, 6); }
  piped(c, [0, 1.52, 1.18], .23, .32); cherry(c, [0, 1.88, 1.18], .105);
  for (const x of [-.31, .31]) sprinkles(c, [x, 1.28, 1.1], .328, 22, .55);
  c.place([-.47, 1.56, 1.4], [.14, .3, .3]); box(c, [0, 0, 0], [.045, .66, .3], .012, ink(0xe2a655), 'baked');
  for (let i = -5; i <= 5; i++) box(c, [0, i * .058, 0], [.056, .012, .29], .004, ink(0xc9833a), 'baked'); for (let i = -2; i <= 2; i++) box(c, [0, 0, i * .058], [.056, .64, .012], .004, ink(0xc9833a), 'baked'); c.place();
  // One slow drip that never quite makes it off the scoop.
  const drip = new Clay().ball([0, 0, 0], [.022, .04, .02], cocoa, 'icing', 12);
  car.moving(drip, [0, 0, 0], (m, { time }) => { const t = (time * .11) % 1, b = .75 + t * .85, r = .333; m.position.set(.31 + Math.sin(b) * .55 * r, 1.28 + Math.cos(b) * r, 1.1 - Math.sin(b) * .84 * r); m.scale.setScalar(Math.min(1, t * 9) * Math.min(1, (1 - t) * 6)); });

  // The driver's end.
  c.place([0, 1.02, -.66], [-.25, 0, 0]); box(c, [0, 0, 0], [.86, .15, .05], .02, red, 'gloss'); c.place();
  gauge(c, [-.24, 1.03, -.628], -.25, .05, .7); gauge(c, [.24, 1.03, -.628], -.25, .05, -1.1);
  pedals(c, .19, .6, -.72);
  padded(c, [0, .79, .1], [Math.PI / 2 - .08, 0, 0], [.98, .56, .16], red, { cols: 6, rows: 3, piping: IVORY });
  padded(c, [0, 1.06, .43], [-.2, 0, 0], [1.0, .6, .18], red, { cols: 6, rows: 4, piping: IVORY });
  car.steering('banana', [0, 1.03, -.645], red, (w, r) => { w.place([0, 0, -.004], [0, 0, 0]).loft([[-r * .34, .03, 0], [0, -.02, .012], [r * .34, .03, 0]], [.004, .026, .004], [.004, .024, .004], ink(0xffd22e), 'gloss', { rings: 16, sides: 12, side: [0, 0, 1] }).place(); }, 'gloss');
  // A face at the front.
  for (const s of [-1, 1]) { lamp(car, s * .34, 1.04, -1.9, .125); c.place([s * .35, 1.2, -1.92], [0, 0, -s * .25]).loft([[-.12, -.02, 0], [0, .03, -.02], [.12, -.01, 0]], [.02, .024, .006], [.02, .028, .006], brown, 'gloss', { rings: 12, sides: 10, side: [0, 0, 1] }).place(); }
  const grin: V3[] = [-1, -.6, -.2, .2, .6, 1].map(x => { const z = -1.84 - x * x * .15; const p = shell.point(z, -Math.PI / 2 + x * .75, new Vector3(), .004); return [p.x, p.y, p.z]; });
  c.cord(grin, .016, brown, 'gloss', { rings: 30, sides: 8, side: [0, 1, 0] });
  horns(c, .1, 1.26, -1.62, .5);
  box(c, [0, .46, -1.5], [.9, .07, .06], .03, CHROME, 'chrome'); box(c, [0, .5, 1.6], [.8, .07, .06], .03, CHROME, 'chrome');
  const stop = new Clay();
  for (const s of [-1, 1]) { c.place([s * .34, .74, 1.62], [Math.PI / 2, 0, -s * .4]).turned([[.0, .04], [.045, .035], [.056, .01]], ink(0xb01020), 'gloss', 18, 2).turned([[.056, -.05], [.07, .0], [.068, .025], [.056, .028]], CHROME, 'chrome', 18, 2).place(); stop.ball([s * .34, .74, 1.655], [.05, .05, .02], ink(0xff3020), 'glow', 14); }
  car.brake(stop);
  for (const z of [-1.08, 1.02]) c.cord([[-.7, .32, z], [.7, .32, z]], .05, IRON, 'steel', { rings: 4, side: [0, 0, 1], caps: [0, 0] });
  car.wheels([[-.78, .32, -1.08], [.78, .32, -1.08], [-.78, .32, 1.02], [.78, .32, 1.02]], .32, roadWheel(.32, .2, .19, red, { lugs: 24, band: IVORY, print: 'SPLIT' }), 0, undefined, .3);
  return car.finish();
}
const taper = (v: number): number => { const t = Math.min(1, Math.max(0, v / .7)); return t * t * (3 - 2 * t); };
