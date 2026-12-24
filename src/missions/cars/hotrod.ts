import type { V3 } from '../Clay';
import { Clay } from '../Clay';
import type { RideModel } from '../../core/MidwayModels';
import { BRASS, bulkheads, CarBuild, CHROME, DARK, flameTongue, gauge, GOLD, horns, ink, IRON, IVORY, lamp, outward, padded, pedals, rimOf, Shell, STEEL, TAU, TYRE, tyre, words } from './kit';

/** Aunt Gertrude's hot rod: open engine, side pipes, and far too much flame paint. */
export function hotrod(): RideModel {
  const car = new CarBuild('hotrod'), c = car.body, purple = ink(0x5320b4), red = ink(0xd8321f), cream = ink(0xf6dcae);
  const shell = new Shell([[-1.7, .27, .42, .9], [-1.4, .37, .36, .95], [-.9, .47, .33, .99], [-.42, .62, .31, 1.03], [0, .71, .3, 1.02], [.6, .735, .3, 1.02], [1.05, .7, .34, 1.08], [1.5, .54, .42, 1.0], [1.96, .24, .54, .8]], { corner: [.52, .46], caps: [.05, .14] });
  const rim = .62, front = -.4, back = 1.02;
  shell.skin(c, purple, 'paint', { a: [Math.PI - rim, TAU + rim], around: 46, every: .06 });
  shell.skin(c, purple, 'paint', { a: [rim, Math.PI - rim], to: front, around: 24, every: .06 }).skin(c, purple, 'paint', { a: [rim, Math.PI - rim], from: back, around: 24, every: .06 });
  shell.skin(c, ink(0x2a1746), 'felt', { a: [Math.PI - rim, TAU + rim], from: -.66, to: back + .02, around: 40, every: .09, lift: -.045, floor: .43 });
  c.cord(rimOf(shell, front, back, rim), .03, cream, 'plastic', { rings: 110, sides: 9, side: [0, 1, 0], caps: [0, 0] });
  bulkheads(c, shell, -.66, back, .43, rim, ink(0x2a1746), 'felt');
  // Flames lick back from the nose: three coats, each one inside the last.
  const licks = [[-1.6, .82, 1.0, .085, .05], [-1.6, .66, 1.42, .085, .03], [-1.6, .52, 1.05, .07, -.02], [-.5, .78, .95, .07, .05], [-.35, .55, 1.15, .075, .02]] as const;
  for (const s of [-1, 1]) for (const [hex, k, lift] of [[0xff4a12, 1, .003], [0xff9d1c, .66, .0055], [0xffe25a, .34, .008]] as const) for (const [z, y, long, wide, wave] of licks)
    shell.decal(c, s, (x, t) => { const f = t * (.6 + .4 * k), body = Math.sin(Math.min(1, f * 1.25 + .22) * Math.PI) ** .7 * (1 - f * .35); return [z + f * long, y + wave * Math.sin(f * 7) + x * wide * k * Math.max(0, body)]; }, ink(hex), 'paint', lift, 3, 18);
  for (const s of [-1, 1]) c.cord(shell.line(s, z => .415 + .02 * Math.max(0, z), -1.45, 1.6, 14, .006), .012, CHROME, 'chrome', { rings: 40, sides: 8, side: [0, 1, 0] });

  // The engine sits out in the open with six brass trumpets, all of them loud.
  c.block([0, .98, -.96], [.46, .34, .8], .03, IRON, 'steel', { steps: 2 }).block([0, 1.13, -.96], [.24, .1, .7], .02, STEEL, 'steel', { steps: 2 });
  for (const s of [-1, 1]) {
    c.place([s * .2, 1.17, -.96], [0, 0, -s * .5]).block([0, 0, 0], [.17, .1, .8], .035, red, 'gloss', { steps: 2 });
    for (let i = -2; i <= 2; i++) c.block([i * .026, .052, 0], [.01, .012, .68], .004, red, 'gloss', { steps: 1 });
    for (let i = 0; i < 4; i++) c.ball([s * .055, .05, -.3 + i * .2], [.018, .012, .018], CHROME, 'chrome', 12);
    c.place();
    for (let i = 0; i < 4; i++) {
      const z = -1.27 + i * .2;
      c.cord([[s * .24, 1.06, z], [s * .44, 1.1, z + .02], [s * .66, .96, z + .08], [s * .76, .7, z + .2], [s * .82, .5, z + .4]], .046, CHROME, 'chrome', { rings: 20, sides: 12, side: [0, 0, 1] });
      c.place([s * .245, 1.06, z], [0, 0, s * -1.4]).turned([[.066, 0], [.066, .018], [.046, .02]], STEEL, 'steel', 18, 1).place();
      c.cord([[s * .13, 1.13, z + .04], [s * .3, 1.29, z + .05], [s * .33, 1.12, z + .05]], .011, ink(0xffb000), 'rubber', { rings: 12, sides: 8, side: [0, 0, 1] });
    }
    c.cord([[s * .82, .5, -1.0], [s * .86, .42, -.6], [s * .875, .4, 0], [s * .89, .4, .28], [s * .98, .42, .44]], .085, CHROME, 'chrome', { rings: 32, sides: 18, side: [0, 1, 0], caps: [.03, 0] });
    c.cord([[s * .955, .413, .4], [s * 1.0, .425, .5]], .1, CHROME, 'chrome', { rings: 8, sides: 24, side: [0, 1, 0], caps: [.1, 0] }).cord([[s * .975, .42, .44], [s * .999, .4245, .497]], .082, DARK, 'matte', { rings: 4, sides: 18, side: [0, 1, 0] });
    for (const z of [-.42, .2]) c.cord([[s * .72, .42, z], [s * .87, .32, z], [s * .97, .4, z]], .012, STEEL, 'steel', { rings: 12, sides: 8, side: [0, 0, 1] });
    car.moving(flameTongue(), [s * 1.0, .426, .48], (m, { drive, on, time, pulling }) => { const fire = Math.max(drive.pulse, pulling && Math.sin(time * 27 + s * 2) > .1 ? .35 : 0); m.visible = on && fire > .05; m.scale.set(.7, .7, .3 + fire * .8 + Math.sin(time * 47 + s) * .25); m.rotation.set(0, s * .8, time * 9); }, 'light').visible = false;
    for (let i = 0; i < 3; i++) c.place([s * .085, 1.17, -1.2 + i * .24], [0, 0, -s * .13]).turned([[.05, 0], [.047, .16], [.056, .24], [.1, .33], [.112, .345], [.112, .345], [.1, .34], [.05, .23], [.044, .1], [0, .09]], t => t > .7 ? DARK : BRASS, 'brass', 22, 2).turned([[.058, .05], [.06, .07], [.058, .09]], red, 'gloss', 18, 2);
    c.place();
  }
  // Fan belt, pulleys and a round of bolts at the front of the block.
  for (const [x, y, r] of [[0, .92, .11], [-.13, 1.08, .06], [.13, 1.08, .06]] as const) c.place([x, y, -1.37], [-Math.PI / 2, 0, 0]).turned([[0, .05], [r * .4, .05], [r * .5, .02], [r * .9, .02], [r, .04], [r, .04], [r, 0]], CHROME, 'chrome', 26, 2).place();
  c.cord([[-.19, 1.09, -1.385], [-.13, 1.145, -1.385], [0, 1.15, -1.385], [.13, 1.145, -1.385], [.19, 1.09, -1.385], [.11, .9, -1.385], [0, .8, -1.385], [-.11, .9, -1.385], [-.19, 1.09, -1.385]], .012, TYRE, 'rubber', { rings: 60, sides: 8, side: [0, 0, 1], caps: [0, 0] });

  // A tall grille with a chrome surround.
  c.block([0, .665, -1.7], [.5, .56, .05], .02, DARK, 'matte', { steps: 2 });
  const frame: V3[] = []; for (let i = 0; i <= 28; i++) { const t = i / 28 * TAU, w = Math.sign(Math.cos(t)) * Math.abs(Math.cos(t)) ** .35 * (.26 - .04 * Math.sin(t)), y = Math.sign(Math.sin(t)) * Math.abs(Math.sin(t)) ** .4; frame.push([w, .67 + y * .3 + (y > .9 ? .035 * (1 - Math.abs(w) / .26) : 0), -1.725]); }
  c.cord(frame, .034, CHROME, 'chrome', { rings: 100, sides: 14, side: [0, 0, 1], caps: [0, 0] });
  for (let i = -5; i <= 5; i++) c.cord([[i * .042, .39, -1.735], [i * .042, .67, -1.75], [i * .042, .95, -1.735]], .0095, CHROME, 'chrome', { rings: 10, sides: 8, side: [1, 0, 0] });
  c.place([0, 1.0, -1.72]).turned([[0, .11], [.022, .1], [.03, .07], [.018, .05], [.045, .03], [.06, 0]], GOLD, 'gold', 22, 3).place();
  for (const s of [-1, 1]) { lamp(car, s * .45, .83, -1.52, .14); c.cord([[s * .24, .7, -1.5], [s * .38, .72, -1.48], [s * .45, .72, -1.46]], .022, CHROME, 'chrome', { side: [0, 0, 1] }); }

  // Windscreen: a raked pane in a chrome frame, with two stanchions.
  const glass = (u: number, y: number): V3 => { const x = (u * 2 - 1); return [x * (.53 - .05 * y), 1.02 + y * .3, -.42 + y * .08 + x * x * .07]; };
  car.pane().surface(20, 6, (u, v, out) => out.set(...glass(u, v)), () => CHROME, 'gloss', true);
  c.cord([...[0, .25, .5, .75].map(v => glass(0, v)), ...[0, .15, .3, .5, .7, .85, 1].map(u => glass(u, 1)), ...[.75, .5, .25, 0].map(v => glass(1, v))], .015, CHROME, 'chrome', { rings: 60, sides: 10, side: [0, .1, 1] });
  c.cord([0, .2, .4, .6, .8, 1].map(u => glass(u, 0)), .015, CHROME, 'chrome', { rings: 24, sides: 10, side: [0, 1, 0] });

  // Dashboard, dials, gear stick and pedals.
  c.place([0, .97, -.4], [-.15, 0, 0]).block([0, 0, 0], [1.02, .17, .05], .02, STEEL, 'steel', { steps: 2 }).place();
  for (const [x, r, n] of [[-.34, .055, -1.2], [.34, .055, 1.4], [-.2, .036, .5], [.2, .036, -.4]] as const) gauge(c, [x, .975, -.374], -.15, r, n);
  c.cord([[.02, .44, -.02], [.03, .6, -.05], [.015, .74, -.02]], .012, CHROME, 'chrome').ball([.015, .765, -.02], [.034, .034, .034], IVORY, 'gloss', 18);
  pedals(c, .18, .53, -.58);
  // Buttoned cream leather.
  padded(c, [0, .73, .24], [Math.PI / 2 - .08, 0, 0], [1.1, .6, .17], cream, { cols: 7, rows: 3 });
  padded(c, [0, .99, .645], [-.2, 0, 0], [1.12, .62, .2], cream, { cols: 7, rows: 4 });
  car.steering('hotrod', [0, .985, -.39], ink(0x2a1746), (w, r) => { w.place([0, 0, .002], [Math.PI / 2, 0, 0]).turned([[r * .3, -.01], [r * .3, .012], [r * .2, .024], [0, .028]], BRASS, 'brass', 24, 3).place(); });

  horns(c, .1, .98, -1.58, .62);
  // Running gear you can see through the gaps.
  c.cord([[-.72, .34, -1.3], [-.4, .3, -1.3], [0, .29, -1.3], [.4, .3, -1.3], [.72, .34, -1.3]], .035, CHROME, 'chrome', { side: [0, 0, 1] }).cord([[-.86, .5, 1.02], [0, .5, 1.02], [.86, .5, 1.02]], .055, IRON, 'steel', { side: [0, 0, 1] }).ball([0, .45, 1.02], [.15, .16, .17], IRON, 'steel');
  for (const s of [-1, 1]) {
    c.cord([[s * .34, .6, -1.28], [s * .56, .36, -1.29]], .034, ink(0xffb000), 'gloss', { side: [0, 0, 1] });
    for (let i = 0; i < 6; i++) { const t = i / 5; c.place([s * (.36 + .18 * t), .578 - .2 * t, -1.281], [0, 0, s * .72]).surface(20, 8, (u, v, o) => { const a = u * TAU, b = v * TAU, d = .046 + .009 * Math.cos(b); o.set(Math.cos(a) * d, Math.sin(b) * .009, Math.sin(a) * d); }, () => CHROME, 'chrome').place(); }
    c.place([s * .3, .73, 1.87], [Math.PI / 2, 0, 0]).turned([[.0, .05], [.05, .045], [.06, .02]], ink(0xc01018), 'gloss', 22, 3).turned([[.06, -.02], [.075, .0], [.074, .03], [.06, .034]], CHROME, 'chrome', 22, 3).place();
  }
  const stop = new Clay(); for (const s of [-1, 1]) stop.ball([s * .3, .73, 1.905], [.056, .056, .03], ink(0xff3020), 'glow', 16); car.brake(stop);
  c.block([0, .62, 1.96], [.42, .15, .02], .008, GOLD, 'gloss', { steps: 2 }).block([0, .62, 1.968], [.385, .118, .02], .006, IVORY, 'gloss', { steps: 2 });
  words(c, 'GERTIE', [0, .62, 1.981], [0, Math.PI, 0], .0145, ink(0x5320b4));

  const wheel = (r: number, wide: number, bore: number): Clay => {
    const w = new Clay(); tyre(w, r, wide, bore, { lugs: 24, print: 'BILLY' });
    outward(w, 0).turned([[bore * 1.02, -wide * .42], [bore * .9, -wide * .3], [bore * .84, 0], [bore * .92, wide * .34], [bore * 1.05, wide * .45], [bore * 1.05, wide * .45], [bore * 1.02, wide * .48], [bore * .96, wide * .42]], CHROME, 'chrome', 32, 2).turned([[bore * .86, 0], [bore * .5, wide * .06], [bore * .28, wide * .3]], red, 'gloss', 32, 3).turned([[bore * .3, wide * .28], [bore * .3, wide * .4], [bore * .2, wide * .5], [0, wide * .53]], CHROME, 'chrome', 30, 3);
    for (let i = 0; i < 5; i++) { const t = i / 5 * TAU; w.place([wide * .2, Math.cos(t) * bore * .42, Math.sin(t) * bore * .42], [0, 0, -Math.PI / 2]).turned([[.017, 0], [.017, .022], [0, .026]], CHROME, 'chrome', 8, 1); }
    outward(w).turned([[bore * .9, -wide * .1], [bore * .2, -wide * .12]], IRON, 'steel', 30, 1).place();
    return w;
  };
  car.wheels([[-.82, .34, -1.3], [.82, .34, -1.3]], .34, wheel(.34, .17, .2));
  car.wheels([[-.95, .5, 1.02], [.95, .5, 1.02]], .5, wheel(.5, .32, .27));
  return car.finish();
}
