import * as T from 'three';
import { ToyPaint } from '../core/PrizeArt';
import { paintPot } from '../core/MidwayRides';
import { axle, brass, chrome, cushion, hoop, hull, iron, ivory, line, panel, rubber, steeringWheel, type Build, type P } from '../core/MidwayModels';
import { WHEELS } from '../character/RomanDriver';
import type { CarId } from './catalogue';
import { seg } from './fidelity';

/** The six cars parked at the goat's house. Each one is a joke you can drive. */
const h = Math.PI / 2, tau = Math.PI * 2;
const purple = 0x7a4cff, violet = 0x4b2c9e, gold = 0xffc62e, amber = 0xff9c24, flame = 0xff5a22, white = 0xfffaf0;
const pink = 0xff8fc4, mint = 0x8fe3cf, sky = 0x6cc9f2, lime = 0x9be23c, cocoa = 0x6b3b2a;

/** Spend triangles on the big round shapes, not on the sprinkles. */
export function trim(a: ToyPaint): ToyPaint {
  a.ball = (colour, p, s, rot = [0, 0, 0]) => {
    const size = Math.max(...s), wide = seg(size < .07 ? 10 : size < .16 ? 14 : size < .4 ? 20 : 28);
    a.add(new T.SphereGeometry(1, wide, Math.ceil(wide * .6)), colour, p, s, rot);
  };
  a.ring = (colour, p, r, wire, rot = [h, 0, 0]) => {
    a.add(new T.TorusGeometry(r, wire, seg(wire < .03 ? 6 : 8), seg(r < .25 ? 22 : 36)), colour, p, [1, 1, 1], rot);
  };
  a.tube = (colour, p, r, height, r2 = r) => { a.add(new T.CylinderGeometry(r, r2, height, seg(20)), colour, p); };
  a.rod = (colour, from, to, r) => {
    const start = new T.Vector3(...from), end = new T.Vector3(...to), run = end.clone().sub(start), length = run.length();
    const g = new T.CylinderGeometry(r, r, length, seg(12));
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), run.normalize()));
    a.add(g, colour, start.lerp(end, .5).toArray() as P);
  };
  return a;
}
export type Station = [z: number, halfWidth: number, bottom: number, top: number];
/** Smooth coachwork: a rounded-box section swept from nose (−Z) to tail. */
export function loft(a: ToyPaint, colour: number, stations: Station[], corner = .5): void {
  const at = (f: number): Station => {
    const i = Math.min(stations.length - 2, Math.floor(f)), t = f - i;
    const [p0, p1, p2, p3] = [stations[Math.max(0, i - 1)]!, stations[i]!, stations[i + 1]!, stations[Math.min(stations.length - 1, i + 2)]!];
    return p1.map((v, n) => {
      const m1 = (p2[n]! - p0[n]!) / 2, m2 = (p3[n]! - v) / 2;
      const blend = (2 * v - 2 * p2[n]! + m1 + m2) * t ** 3 + (-3 * v + 3 * p2[n]! - 2 * m1 - m2) * t * t + m1 * t + v;
      // Never overshoot the two stations it runs between, or a thin edge folds through itself.
      return Math.max(Math.min(v, p2[n]!), Math.min(Math.max(v, p2[n]!), blend));
    }) as Station;
  };
  const around = seg(28), along = (stations.length - 1) * seg(4), points: P[] = [], index: number[] = [];
  const power = (v: number): number => Math.sign(v) * Math.abs(v) ** corner;
  for (let j = 0; j <= along; j++) {
    const [z, half, low, high] = at(j / along * (stations.length - 1));
    for (let i = 0; i < around; i++) {
      const t = i / around * tau;
      points.push([half * power(Math.cos(t)), (low + high) / 2 + (high - low) / 2 * power(Math.sin(t)), z]);
      if (!j) continue;
      const b = j * around + i, c = j * around + (i + 1) % around;
      index.push(b - around, c - around, b, c - around, c, b);
    }
  }
  for (const end of [0, along]) {
    const [z, , low, high] = at(end / along * (stations.length - 1)), centre = points.length;
    points.push([0, (low + high) / 2, z]);
    for (let i = 0; i < around; i++) {
      const p = end * around + i, q = end * around + (i + 1) % around;
      index.push(centre, end ? p : q, end ? q : p);
    }
  }
  panel(a, colour, points, index);
}
/** Every car in the garage wears the family horns. */
function horns(a: ToyPaint, x: number, y: number, z: number, size: number): void {
  for (const s of [-1, 1]) {
    line(a, ivory, [[s * x, y, z], [s * (x + .16 * size), y + .24 * size, z + .02], [s * (x + .4 * size), y + .3 * size, z + .12 * size],
      [s * (x + .55 * size), y + .16 * size, z + .02], [s * (x + .52 * size), y + .02 * size, z - .1 * size]], .062 * size);
    a.ball(0xc99a62, [s * x, y, z], [.1 * size, .08 * size, .1 * size]);
  }
}
function steering(a: ToyPaint, car: 'hotrod' | 'banana' | 'icecream' | 'monster' | 'limo', rim = rubber): void {
  const { at: [x, y, z] } = WHEELS[car];
  steeringWheel(a, WHEELS[car], [x, y - .3, z - .4], rim);
}
function lamps(a: ToyPaint, x: number, y: number, z: number, r: number, glass = 0xfff0a8): void {
  for (const s of [-1, 1]) {
    a.ball(chrome, [s * x, y, z + r * .3], [r * 1.08, r * 1.08, r]);
    a.ball(glass, [s * x, y, z - r * .28], [r * .9, r * .9, r * .7]);
    a.ring(chrome, [s * x, y, z - r * .1], r, r * .16, [0, 0, 0]);
    a.ball(white, [s * x - r * .28, y + r * .3, z - r * .9], [r * .2, r * .2, r * .1]);
  }
}

/** Aunt Gertrude's hot rod: open engine, side pipes, and far too much flame paint. */
function hotrod(b: Build): void {
  const a = trim(b.body), body = 0x5a2a9e;
  loft(a, body, [[-1.72, .26, .42, .74], [-1.5, .36, .36, .88], [-.9, .46, .34, .98], [-.42, .62, .32, 1.02]], .55);
  loft(a, body, [[-.5, .6, .32, .7], [-.2, .68, .3, .73], [.9, .72, .3, .73], [1.2, .68, .34, .74]], .42);
  loft(a, body, [[.86, .68, .36, 1.1], [1.15, .66, .36, 1.12], [1.55, .5, .42, .98], [1.92, .22, .52, .74]], .6);
  for (const s of [-1, 1]) {
    line(a, body, [[s * .62, .96, -.5], [s * .7, .92, -.1], [s * .73, .9, .5], [s * .68, 1.04, 1]], .1);
    line(a, gold, [[s * .63, 1.04, -.48], [s * .71, 1.0, -.1], [s * .74, .99, .5], [s * .69, 1.12, .98]], .026);
    // Flames lick back from the nose in three overlapping coats.
    for (const [colour, lift, wide] of [[flame, 0, 1], [amber, .012, .68], [gold, .022, .38]] as const) {
      for (const [z, y, long, tilt] of [[-1.12, .82, .5, .1], [-.98, .62, .62, -.02], [-1.2, .5, .46, -.12], [-.3, .72, .52, .1], [-.16, .52, .6, -.03]] as const) {
        const x = z < -.5 ? .42 + (z + 1.2) * .12 : .665;
        a.ball(colour, [s * (x + lift), y, z + long * .12 * (1 - wide)], [.05, .1 * wide, long * (.55 + .45 * wide) * .62], [tilt, 0, 0]);
      }
    }
    // Four headers sweep down into one fat side pipe.
    for (let i = 0; i < 4; i++) {
      const z = -1.24 + i * .2;
      line(a, chrome, [[s * .3, 1.12, z], [s * .56, 1.13, z + .02], [s * .74, .86, z + .1], [s * .8, .52, z + .3]], .052);
    }
    line(a, chrome, [[s * .8, .5, -.96], [s * .86, .4, -.4], [s * .87, .38, .4], [s * .92, .44, .92]], .098);
    a.ring(iron, [s * .92, .44, .96], .1, .026, [0, 0, 0]);
    const fire = new ToyPaint();
    fire.ball(flame, [0, 0, .3], [.17, .17, .42]); fire.ball(amber, [0, .03, .22], [.13, .13, .32]); fire.ball(gold, [0, .05, .14], [.09, .09, .22]);
    b.moving(fire, [s * .92, .44, .98], (m, d, _c, t, on) => {
      m.visible = on && d.pulse > .05;
      m.scale.set(1, 1, 1 + d.pulse * 1.3 + Math.sin(t * 47 + s) * .25);
      m.rotation.z = t * 9;
    });
  }
  // The engine sits out in the open with six brass trumpets, all of them loud.
  a.box(iron, [0, 1.02, -.96], [.5, .3, .82]);
  for (const s of [-1, 1]) {
    a.box(0xe8452f, [s * .2, 1.21, -.96], [.2, .13, .84], [0, 0, -s * .36]);
    for (let i = 0; i < 4; i++) a.ball(chrome, [s * .245, 1.275, -1.24 + i * .19], [.032, .026, .032]);
    for (let i = 0; i < 3; i++) {
      a.tube(brass, [s * .1, 1.4, -1.2 + i * .24], .052, .24);
      a.add(new T.CylinderGeometry(.105, .052, .13, 20), brass, [s * .1, 1.575, -1.2 + i * .24]);
      a.tube(iron, [s * .1, 1.638, -1.2 + i * .24], .078, .012);
    }
  }
  // Tall grille, cow-catcher grin and a scoop of sky for a windscreen.
  a.box(chrome, [0, .66, -1.73], [.56, .54, .08]);
  for (let i = -3; i <= 3; i++) a.box(i % 2 ? iron : 0x2c1a4a, [i * .07, .66, -1.778], [.046, .46, .02]);
  a.ball(gold, [0, .97, -1.74], [.085, .06, .06]);
  lamps(a, .44, .78, -1.62, .15);
  for (const s of [-1, 1]) a.rod(chrome, [s * .2, .62, -1.56], [s * .42, .74, -1.55], .03);
  line(a, chrome, [[-.52, 1.0, -.44], [-.46, 1.34, -.36], [0, 1.42, -.35], [.46, 1.34, -.36], [.52, 1.0, -.44]], .034);
  panel(a, 0xa9e6f5, [[-.5, 1.02, -.43], [.5, 1.02, -.43], [.45, 1.33, -.355], [-.45, 1.33, -.355], [-.5, 1.02, -.42], [.5, 1.02, -.42], [.45, 1.33, -.345], [-.45, 1.33, -.345]],
    [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7]);
  cushion(a, ivory, [0, .73, .36], [1.08, .12, .92]);
  cushion(a, ivory, [0, 1.06, .92], [1.12, .62, .22], -.2);
  for (const x of [-.34, -.11, .11, .34]) for (const y of [.95, 1.14]) a.ball(gold, [x, y, .81 - (y - .95) * .2], [.03, .03, .02]);
  steering(a, 'hotrod');
  horns(a, .1, 1.0, -1.66, .8);
  axle(a, iron, [0, .34, -1.3], .06, 1.5);
  axle(a, iron, [0, .5, 1.02], .08, 1.8);
  a.box(gold, [0, .66, 1.86], [.44, .16, .03]);
  a.box(violet, [0, .66, 1.878], [.34, .07, .012]);
  b.wheels([[-.8, .34, -1.3], [.8, .34, -1.3]], .34, 0xe8452f);
  b.wheels([[-.94, .5, 1.02], [.94, .5, 1.02]], .5, 0xe8452f, true);
}

/** Mr. Melon's parade float: a banana split with a driving seat. */
function banana(b: Build): void {
  const a = trim(b.body), skin = 0xffd52e, ripe = 0xe8a81c, flesh = 0xfff3cf;
  loft(a, skin, [[-2.12, .07, 1.16, 1.3], [-2.0, .15, .98, 1.3], [-1.7, .42, .66, 1.16], [-1.1, .66, .38, .96], [0, .76, .3, .78], [.95, .7, .36, .9], [1.55, .46, .6, 1.12], [1.86, .17, .9, 1.24], [2.0, .09, 1.06, 1.24]], .72);
  a.ball(cocoa, [0, 1.25, -2.14], [.1, .1, .13], [.6, 0, 0]);
  a.rod(0x8a9a2e, [0, 1.14, 1.96], [0, 1.4, 2.16], .085); a.ball(cocoa, [0, 1.41, 2.17], [.1, .06, .1]);
  loft(a, flesh, [[-1.46, .22, .74, 1.08], [-1.0, .5, .56, .96], [0, .62, .5, .81], [.9, .54, .56, .93], [1.36, .28, .78, 1.1]], .7);
  for (const s of [-1, 1]) {
    // Two strips of peel flop outward and make handy mudguards.
    const strip: P[] = [], index: number[] = [];
    for (let i = 0; i <= 12; i++) {
      const u = i / 12, z = -1.35 + u * 2.6, wide = Math.sin(u * Math.PI);
      const rows: P[] = [[s * (.5 + .2 * wide), .6, z], [s * (.72 + .3 * wide), .94 + .1 * wide, z], [s * (.76 + .5 * wide), .82 + .02 * wide, z], [s * (.76 + .56 * wide), .72 - .1 * wide, z]];
      strip.push(...rows);
      if (i) for (let r = 0; r < 3; r++) {
        const p = i * 4 + r, q = p - 4;
        index.push(q, p, q + 1, q + 1, p, p + 1, q, q + 1, p, q + 1, p + 1, p);
      }
    }
    panel(a, skin, strip, index);
    line(a, ripe, [[s * .7, .56, -1.5], [s * .84, .5, -.6], [s * .86, .46, .3], [s * .72, .56, 1.3]], .03);
    for (const [z, y] of [[-1.3, .72], [.2, .62], [1.1, .7]] as const) a.ball(cocoa, [s * (.62 + .06), y, z], [.03, .035, .08]);
  }
  // Dessert goes in the boot: three scoops, sauce, cream and a cherry with a proper stalk.
  for (const [x, y, z, r, c] of [[-.32, 1.2, 1.06, .33, pink], [.32, 1.2, 1.06, .33, 0xfff3d2], [0, 1.27, 1.36, .33, 0x8a5136]] as const) {
    a.ball(c, [x, y, z], [r, r * .94, r]);
    for (let i = 0; i < 9; i++) a.ball(c, [x + Math.cos(i * .7) * r * .92, y - r * .6, z + Math.sin(i * .7) * r * .92], [.09, .075, .09]);
  }
  a.ball(cocoa, [0, 1.52, 1.16], [.4, .11, .34]);
  for (const [x, z, drop] of [[-.38, 1.0, .22], [-.12, .84, .3], [.2, .85, .22], [.42, 1.08, .3], [.08, 1.62, .26], [-.3, 1.46, .2]] as const)
    a.ball(cocoa, [x, 1.44 - drop * .4, z], [.062, drop * .7, .062]);
  a.ball(white, [0, 1.66, 1.16], [.23, .13, .23]); a.ball(white, [0, 1.77, 1.16], [.15, .1, .15]);
  a.ball(0xe8213f, [0, 1.92, 1.16], [.13, .125, .13]); a.ball(white, [-.05, 1.97, 1.07], [.028, .028, .02]);
  line(a, 0x5d8a2f, [[0, 2.02, 1.16], [.05, 2.16, 1.18], [.16, 2.25, 1.24]], .017);
  a.box(0xe9b66b, [-.5, 1.62, 1.34], [.05, .66, .34], [.12, 0, .26]);
  for (let i = 0; i < 14; i++) {
    const t = i * 2.4, r = .33;
    a.ball([0xff4f7a, sky, lime, gold, purple][i % 5]!, [Math.sin(t) * r * .8 + (i % 2 ? .3 : -.3), 1.42 + .05 * Math.cos(i * 3), 1.06 + Math.cos(t) * r * .55], [.017, .017, .045], [0, t, .4]);
  }
  cushion(a, 0xe8446a, [0, .8, .1], [.8, .1, .86]);
  cushion(a, 0xe8446a, [0, 1.04, .62], [.86, .5, .17], -.22);
  steering(a, 'banana', 0xe8446a);
  lamps(a, .34, .93, -1.68, .13);
  line(a, 0x7a3a1a, [[-.2, .9, -1.93], [-.09, .84, -1.99], [.09, .84, -1.99], [.2, .9, -1.93]], .022);
  horns(a, .1, 1.17, -1.78, .62);
  for (const z of [-1.08, 1.02]) axle(a, iron, [0, .32, z], .06, 1.4);
  b.wheels([[-.78, .32, -1.08], [.78, .32, -1.08], [-.78, .32, 1.02], [.78, .32, 1.02]], .32, 0xe8446a);
}

/** The Lemonade Kid's old van, with a freezer full of ammunition. */
function icecream(b: Build): void {
  const a = trim(b.body);
  loft(a, pink, [[-1.78, .56, .34, .82], [-1.62, .78, .3, .94], [-1.1, .88, .28, 1.02], [-.62, .9, .28, .96]], .42);
  loft(a, pink, [[-.7, .88, .28, .84], [.4, .9, .28, .86], [.7, .9, .28, .92]], .4);
  loft(a, white, [[.46, .86, .84, 1.78], [.62, .92, .84, 1.84], [1.6, .92, .84, 1.84], [1.76, .84, .86, 1.76]], .34);
  loft(a, pink, [[.46, .88, .28, .92], [.62, .93, .28, .94], [1.62, .93, .28, .94], [1.78, .84, .34, .9]], .36);
  loft(a, mint, [[-1.72, .7, .58, .7], [-1.2, .905, .56, .69], [0, .925, .56, .69], [1.66, .95, .56, .69]], .4);
  // Striped awning with a scalloped edge over each hatch.
  for (const s of [-1, 1]) {
    a.box(0x5a4668, [s * .915, 1.36, 1.1], [.04, .5, .86]);
    a.box(white, [s * .96, 1.07, 1.1], [.2, .06, .98]);
    for (let i = 0; i < 7; i++) {
      const z = .68 + i * .14, c = i % 2 ? white : 0xff5d8f;
      a.box(c, [s * 1.06, 1.66, z], [.38, .045, .138], [0, 0, -s * .42]);
      a.ball(c, [s * 1.225, 1.565, z], [.03, .075, .069]);
    }
    for (const [z, c] of [[.92, 0xffb347], [1.12, pink], [1.3, mint]] as const) {
      a.add(new T.ConeGeometry(.07, .2, 14), 0xe9a85a, [s * .95, 1.2, z], [1, 1, 1], [Math.PI, 0, 0]);
      a.ball(c, [s * .95, 1.33, z], [.085, .08, .085]);
    }
    line(a, chrome, [[s * .74, 1.0, -.66], [s * .72, 1.52, -.5], [s * .74, 1.86, .1], [s * .8, 1.84, .56]], .034);
  }
  line(a, chrome, [[-.72, 1.52, -.5], [0, 1.58, -.54], [.72, 1.52, -.5]], .034);
  // One enormous cone lies along the roof. It has already started to melt.
  a.add(new T.ConeGeometry(.5, 1.15, 26), 0xe39b45, [0, 2.2, 1.5], [1, 1, 1], [h + .22, 0, 0]);
  for (let i = 0; i < 5; i++) {
    const z = 1.06 + i * .17;
    a.ring(0xb76f27, [0, 2.2 - (z - 1.5) * .224, z], .5 * (1 - (z - .925) / 1.15), .017, [.22, 0, 0]);
  }
  a.ball(pink, [0, 2.3, .78], [.6, .56, .5]);
  a.ball(0xfff3d2, [0, 2.56, .36], [.5, .48, .46]);
  a.ball(0x8a5136, [0, 2.78, .02], [.38, .37, .36]);
  for (let i = 0; i < 10; i++) a.ball(pink, [Math.cos(i * .63) * .55, 2.22 + Math.sin(i * .63) * .5, 1.02], [.13, .13, .15]);
  a.ball(0xe8213f, [0, 3.14, -.12], [.13, .13, .13]);
  line(a, 0x5d8a2f, [[0, 3.24, -.12], [.05, 3.38, -.1], [.17, 3.46, -.06]], .017);
  for (let i = 0; i < 24; i++) {
    const t = i * 2.4, up = .15 + (i % 6) * .13, r = Math.sqrt(1 - up * up);
    a.ball([0xff4f7a, sky, lime, gold, purple][i % 5]!, [Math.sin(t) * r * .39, 2.8 + up * .36, .02 + Math.cos(t) * r * .37], [.018, .018, .05], [t, t * .7, .4]);
  }
  a.ball(0xff5d8f, [0, .72, -1.83], [.15, .12, .1]);
  lamps(a, .5, .8, -1.62, .21, white);
  for (const s of [-1, 1]) a.ball(0x3a2350, [s * .5, .79, -1.83], [.1, .12, .05]);
  line(a, 0x8c2f5b, [[-.34, .54, -1.74], [-.16, .47, -1.8], [.16, .47, -1.8], [.34, .54, -1.74]], .03);
  a.box(chrome, [0, .36, -1.76], [1.36, .13, .15]);
  cushion(a, mint, [0, .89, .02], [1.16, .1, .92]);
  cushion(a, mint, [0, 1.14, .42], [1.2, .5, .16], -.1);
  steering(a, 'icecream', white);
  horns(a, .12, 1.0, -1.3, .74);
  // A single scoop is loaded in the bonnet tube, then sent on its way.
  a.add(new T.CylinderGeometry(.2, .2, .46, 24), chrome, [0, 1.02, -1.42], [1, 1, 1], [h + .12, 0, 0]);
  a.ring(gold, [0, 1.05, -1.65], .2, .034, [.12, 0, 0]);
  paintPot.forEach((colour, i) => {
    const scoop = new ToyPaint();
    scoop.ball(colour, [0, 0, 0], [.27, .26, .27]);
    for (let j = 0; j < 7; j++) scoop.ball(colour, [Math.cos(j * .9) * .23, -.12, Math.sin(j * .9) * .23], [.085, .07, .085]);
    scoop.ball(white, [-.09, .13, -.17], [.05, .04, .03]);
    b.moving(scoop, [0, 1.05, -1.7], (m, d, _c, _t, on) => {
      const u = 1 - d.pulse;
      m.visible = on && d.color === i && d.pulse > .04;
      m.position.set(0, 1.05 + Math.sin(Math.min(1, u) * Math.PI) * 1.1 - u * .8, -1.7 - u * 5.4);
      m.rotation.x = -u * 9;
    });
  });
  for (const z of [-1.12, 1.04]) axle(a, iron, [0, .34, z], .06, 1.5);
  b.wheels([[-.86, .34, -1.12], [.86, .34, -1.12], [-.86, .34, 1.04], [.86, .34, 1.04]], .34, mint);
}

/** Mad Max's monster truck: enormous tyres, a mouthful of teeth, and no indoor voice. */
function monster(b: Build): void {
  const a = trim(b.body), paint = 0x7cc92f, dark = 0x3c2270;
  loft(a, paint, [[-1.72, .66, 1.18, 1.62], [-1.5, .84, 1.12, 1.76], [-.9, .9, 1.1, 1.84], [-.5, .88, 1.1, 1.8]], .4);
  loft(a, paint, [[-.58, .86, 1.08, 1.56], [.6, .9, 1.08, 1.58], [.8, .9, 1.08, 1.62]], .4);
  loft(a, paint, [[.66, .9, 1.1, 1.86], [.9, .92, 1.1, 1.9], [1.6, .9, 1.12, 1.88], [1.78, .8, 1.2, 1.78]], .36);
  a.box(dark, [0, 1.9, 1.24], [1.4, .08, .82]);
  a.box(iron, [0, .98, 0], [.86, .18, 3.1]);
  for (const s of [-1, 1]) {
    // Purple thunderbolts, because green alone was "too quiet".
    for (const [z, y] of [[-1.16, 1.5], [-.3, 1.36], [.95, 1.5]] as const) {
      a.box(purple, [s * .905, y + .1, z - .1], [.04, .15, .5], [.42, 0, 0]);
      a.box(purple, [s * .905, y - .06, z + .2], [.04, .13, .5], [.42, 0, 0]);
    }
    line(a, chrome, [[s * .74, 1.6, -.52], [s * .7, 2.36, -.22], [s * .7, 2.5, .46], [s * .74, 1.8, .84]], .058);
    a.rod(chrome, [s * .56, 1.72, .98], [s * .56, 2.62, 1.1], .085);
    a.ring(iron, [s * .56, 2.63, 1.1], .086, .02);
    const puff = new ToyPaint();
    puff.ball(0x8b8397, [0, 0, 0], [.17, .15, .17]); puff.ball(0xa8a0b4, [.1, .1, .04], [.12, .11, .12]);
    b.moving(puff, [s * .56, 2.7, 1.1], (m, d, c, t, on) => {
      const u = (t * 1.6 + (s > 0 ? .5 : 0)) % 1;
      m.visible = on && (d.pulse > .05 || Math.abs(c.speed) > 5);
      m.position.set(s * .56, 2.7 + u * .85, 1.1 + u * .7);
      m.scale.setScalar(.4 + u * 1.1);
    });
    // Coil-over springs at every corner.
    for (const z of [-1.2, 1.2]) {
      a.rod(chrome, [s * .5, 1.18, z * .84], [s * .92, .78, z], .05);
      for (let i = 0; i < 6; i++) a.ring(gold, [s * (.56 + i * .062), 1.12 - i * .06, z * (.86 + i * .024)], .105, .021, [.1, 0, -s * .75 + h]);
    }
    a.ball(ivory, [s * .62, 2.62, -.02], [.13, .1, .1]);
  }
  for (const [z, y] of [[-.22, 2.36], [.46, 2.5]] as const) a.rod(chrome, [-.7, y, z], [.7, y, z], .058);
  for (const x of [-.42, -.14, .14, .42]) {
    a.ball(iron, [x, 2.5, -.24], [.125, .125, .09]); a.ball(0xfff0a8, [x, 2.5, -.3], [.1, .1, .06]);
  }
  // The grin.
  loft(a, dark, [[-1.84, .5, 1.24, 1.5], [-1.74, .64, 1.2, 1.55], [-1.6, .66, 1.2, 1.56]], .5);
  for (let i = -3; i <= 3; i++) {
    a.add(new T.ConeGeometry(.075, .17, 8), white, [i * .15, 1.47, -1.83], [1, 1, .7], [Math.PI, 0, 0]);
    if (i < 3) a.add(new T.ConeGeometry(.07, .15, 8), white, [i * .15 + .075, 1.28, -1.83], [1, 1, .7]);
  }
  for (const s of [-1, 1]) {
    a.ball(white, [s * .44, 1.8, -1.44], [.2, .2, .17]); a.ball(0x2a1840, [s * .4, 1.8, -1.6], [.085, .1, .05]);
    a.box(dark, [s * .45, 1.98, -1.47], [.38, .07, .2], [0, 0, -s * .38]);
  }
  a.box(chrome, [0, 1.06, -1.78], [1.5, .16, .16]);
  horns(a, .3, 1.86, -1.02, 1.25);
  cushion(a, dark, [0, 1.63, .1], [1.16, .12, .9]);
  cushion(a, dark, [0, 1.94, .56], [1.2, .56, .18], -.12);
  steering(a, 'monster', purple);
  a.rod(chrome, [-.7, 1.86, 1.58], [-.7, 3.1, 1.66], .022);
  const flag = new ToyPaint();
  flag.box(purple, [.36, 0, 0], [.72, .42, .02]); flag.ball(ivory, [.34, .02, 0], [.1, .11, .024]);
  for (const s of [-1, 1]) flag.rod(ivory, [.34 + s * .06, .1, 0], [.34 + s * .17, .17, 0], .02);
  b.moving(flag, [-.7, 2.9, 1.66], (m, _d, c, t, on) => {
    m.rotation.y = -h + Math.sin(t * (on ? 9 : 2)) * .22;
    m.rotation.x = Math.sin(t * 3) * .06 - Math.min(.2, Math.abs(c.speed) * .01);
  });
  for (const z of [-1.2, 1.2]) axle(a, iron, [0, .78, z], .1, 2);
  b.wheels([[-1.12, .78, -1.2], [1.12, .78, -1.2], [-1.12, .78, 1.2], [1.12, .78, 1.2]], .78, purple, true);
}

/** Matt's flying saucer. The hay bale underneath is a passenger. */
function saucer(b: Build): void {
  const a = trim(b.body), shell = 0xb9a8f0, deep = 0x6a48c8;
  hull(a, [[.1, .3, .3, 0], [.18, .86, .86, 0], [.42, 1.66, 1.66, 0], [.5, 1.74, 1.74, 0], [.6, 1.62, 1.62, 0], [.86, .98, .98, 0], [.94, .9, .9, 0], [.9, .82, .82, 0], [.68, .76, .76, 0]],
    [deep, deep, shell, 0xdcd2ff, shell, shell, gold, deep]);
  hoop(a, chrome, [0, .5, 0], 1.74, 1.74, .045);
  hoop(a, gold, [0, .95, 0], .88, .88, .05);
  // Half a glass dome swings up behind the seat, so the horns fit.
  for (let i = 0; i < 5; i++) {
    const t = -1.05 + i * .525;
    line(a, chrome, [[Math.sin(t) * .86, .96, Math.cos(t) * .86], [Math.sin(t) * .74, 1.48, Math.cos(t) * .74 + .04], [Math.sin(t) * .42, 1.88, Math.cos(t) * .42 + .06], [0, 2.02, .08]], .028);
  }
  a.ball(lime, [0, 2.1, .08], [.09, .09, .09]);
  a.rod(chrome, [0, 2.0, .08], [0, 2.1, .08], .025);
  cushion(a, 0xff7ab8, [0, .7, .1], [1.02, .1, .96]);
  cushion(a, 0xff7ab8, [0, 1.02, .6], [1.0, .6, .18], -.18);
  a.box(deep, [0, .96, -.62], [.78, .2, .24], [.5, 0, 0]);
  for (let i = 0; i < 5; i++) a.ball([0xff4f7a, gold, lime, sky, pink][i]!, [-.28 + i * .14, 1.07, -.6], [.04, .034, .04]);
  for (const s of [-1, 1]) {
    a.rod(chrome, [s * .16, 1.02, -.56], [s * .19, 1.28, -.4], .026); a.ball(0xff4f7a, [s * .19, 1.3, -.39], [.06, .06, .06]);
  }
  horns(a, .22, .92, -.92, .86);
  // Two sleepy eyes on the front rim: it runs on curiosity and sandwiches.
  for (const s of [-1, 1]) {
    a.ball(white, [s * .4, .72, -1.36], [.2, .19, .13], [-.5, -s * .26, 0]); a.ball(0x2a1840, [s * .38, .73, -1.47], [.08, .1, .05]);
    a.ball(shell, [s * .4, .82, -1.36], [.215, .13, .15], [-.5, -s * .26, 0]);
  }
  for (let i = 0; i < 3; i++) {
    const t = i * tau / 3 + h, leg = new ToyPaint();
    leg.rod(chrome, [0, 0, 0], [Math.cos(t) * .2, -.42, Math.sin(t) * .2], .045); leg.ball(gold, [Math.cos(t) * .2, -.42, Math.sin(t) * .2], [.15, .05, .15]);
    b.moving(leg, [Math.cos(t) * 1.05, .34, Math.sin(t) * 1.05], (m, _d, _c, _t, on) => { m.position.y = on ? .52 : .46; m.scale.y = on ? .22 : 1; });
  }
  const lights = new ToyPaint();
  for (let i = 0; i < 16; i++) lights.ball([0xff4f7a, gold, lime, sky][i % 4]!, [Math.sin(i * tau / 16) * 1.52, 0, Math.cos(i * tau / 16) * 1.52], [.1, .075, .1]);
  b.moving(lights, [0, .65, 0], (m, _d, _c, t, on) => { m.rotation.y = t * (on ? 2.4 : .35); });
  // The tractor beam: rings that slide down to a very surprised bale.
  for (let i = 0; i < 4; i++) {
    const beam = new ToyPaint(); beam.ring(i % 2 ? lime : 0xeaffb0, [0, 0, 0], .5, .034);
    b.moving(beam, [0, 0, 0], (m, d, _c, t, on) => {
      const u = (t * .9 + i / 4) % 1;
      m.visible = on && d.pulse > .04; m.position.y = .05 - u * 1.5; m.scale.set(.6 + u * 1.3, 1, .6 + u * 1.3);
    });
  }
  const bale = new ToyPaint();
  bale.box(0xf2c14f, [0, 0, 0], [.6, .4, .42]); for (const s of [-1, 1]) bale.box(0xd84f3d, [s * .17, 0, 0], [.05, .42, .44]);
  for (const s of [-1, 1]) { bale.ball(white, [s * .1, .05, -.21], [.075, .085, .04]); bale.ball(0x2a1840, [s * .1, .04, -.245], [.034, .044, .02]); }
  b.moving(bale, [0, -.8, 0], (m, d, _c, t, on) => {
    m.visible = on && d.pulse > .04; m.position.y = -.95 + Math.sin(t * 3) * .1; m.rotation.set(Math.sin(t * 2) * .3, t * 1.2, Math.cos(t * 1.7) * .3);
  });
}

/** Vesper's tour limo. There is a mirror ball. There is a paddling pool. There is no roof. */
function limo(b: Build): void {
  const a = trim(b.body), coat = 0x2b1b52;
  loft(a, coat, [[-2.62, .56, .36, .74], [-2.45, .78, .3, .86], [-1.9, .86, .27, .95], [-1.15, .88, .27, .94], [-.9, .88, .27, .9]], .38);
  loft(a, coat, [[-1, .88, .27, .7], [0, .9, .27, .71], [1.05, .9, .27, .7]], .38);
  loft(a, coat, [[.92, .88, .27, .94], [1.2, .9, .27, .97], [2.1, .88, .3, .95], [2.5, .78, .36, .88], [2.62, .6, .42, .8]], .38);
  for (const s of [-1, 1]) {
    loft(a, coat, [[-1.05, .07, .6, .94], [0, .07, .6, .9], [1.05, .07, .6, .96]], .5);
    line(a, coat, [[s * .84, .88, -1.05], [s * .86, .87, 0], [s * .84, .9, 1.05]], .085);
    line(a, gold, [[s * .72, .96, -2.4], [s * .88, .95, -1.1], [s * .9, .94, 0], [s * .88, .97, 1.1], [s * .74, .95, 2.42]], .026);
    line(a, chrome, [[s * .78, .46, -2.42], [s * .92, .44, -1.1], [s * .94, .44, 0], [s * .92, .44, 1.1], [s * .78, .46, 2.44]], .032);
    // Star stickers all down the doors.
    for (let i = 0; i < 5; i++) {
      const z = -1.5 + i * .78;
      for (let j = 0; j < 5; j++) a.ball(gold, [s * .915, .68 + Math.cos(j * tau / 5) * .055, z + Math.sin(j * tau / 5) * .055], [.012, .05, .03], [j * tau / 5, 0, 0]);
    }
    // Star-shaped sunglasses, because it is a celebrity.
    a.ring(0xff5db1, [s * .4, .78, -2.6], .19, .045, [0, 0, 0]); a.ball(0x24153f, [s * .4, .78, -2.58], [.18, .18, .05]); a.ball(white, [s * .4 - .06, .85, -2.62], [.04, .03, .02]);
  }
  a.rod(0xff5db1, [-.22, .8, -2.61], [.22, .8, -2.61], .034);
  a.box(chrome, [0, .5, -2.62], [1.02, .17, .08]);
  for (let i = -5; i <= 5; i++) a.box(gold, [i * .088, .5, -2.668], [.034, .12, .02]);
  a.box(chrome, [0, .36, -2.58], [1.5, .12, .14]); a.box(chrome, [0, .38, 2.6], [1.5, .12, .12]);
  for (const s of [-1, 1]) a.ball(0xff4f5f, [s * .58, .66, 2.56], [.14, .08, .06]);
  // Buttoned velvet for the driver, a dance floor behind, and the pool in the boot.
  cushion(a, 0xe83e8c, [0, .73, -.42], [1.36, .11, .88]);
  cushion(a, 0xe83e8c, [0, 1.02, .08], [1.4, .56, .2], -.14);
  for (const x of [-.48, -.16, .16, .48]) for (const y of [.94, 1.14]) a.ball(gold, [x, y, -.03 - (1.14 - y) * .12], [.034, .034, .022]);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) a.box([sky, 0xff5db1, gold, lime][(i + j * 2) % 4]!, [-.51 + i * .34, .715, .4 + j * .34], [.32, .03, .32]);
  steering(a, 'limo', white);
  line(a, chrome, [[-.74, .92, -1.18], [-.66, 1.28, -1.02], [0, 1.36, -1.0], [.66, 1.28, -1.02], [.74, .92, -1.18]], .034);
  hoop(a, white, [0, .98, 1.72], .7, .62, .1);
  a.add(new T.CylinderGeometry(.68, .68, .04, 40), 0x55d3ee, [0, .96, 1.72], [1, 1, .9]);
  for (const [x, z, r] of [[-.3, 1.5, .1], [-.16, 1.44, .07], [.36, 1.9, .1], [.24, 2.0, .07], [.46, 1.7, .06]] as const) a.ball(white, [x, 1.0, z], [r, r * .7, r]);
  a.ball(gold, [-.14, 1.08, 1.86], [.17, .11, .2]); a.ball(gold, [-.14, 1.24, 1.74], [.11, .11, .11]); a.ball(0xff7a1a, [-.14, 1.22, 1.62], [.06, .03, .06]);
  for (const s of [-1, 1]) a.ball(0x24153f, [-.14 + s * .055, 1.27, 1.65], [.018, .022, .014]);
  horns(a, .14, .95, -2.28, .95);
  a.rod(chrome, [0, .72, 1.02], [0, 2.02, 1.02], .04); a.rod(chrome, [0, 2.02, 1.02], [0, 2.06, .62], .034);
  const mirror = new ToyPaint();
  for (let i = 0; i < 9; i++) for (let j = 0; j < 14; j++) {
    const v = (i + .5) / 9 * Math.PI, t = (j + (i % 2) * .5) / 14 * tau, r = .33;
    mirror.box([0xe9f3ff, 0xbcd0ea, 0xf7d9ff, 0xffffff, 0xaee7f5][(i * 3 + j * 2) % 5]!, [Math.sin(v) * Math.sin(t) * r, Math.cos(v) * r, Math.sin(v) * Math.cos(t) * r],
      [.118 * Math.max(.4, Math.sin(v)), .104, .03], [v - h, t, 0]);
  }
  mirror.ball(0x8c9bb8, [0, 0, 0], [.32, .32, .32]);
  b.moving(mirror, [0, 1.72, .62], (m, _d, _c, t, on) => { m.rotation.y = t * (on ? 2.2 : .3); });
  a.rod(chrome, [0, 2.06, .62], [0, 1.98, .62], .02);
  // Neon under the sills. Each tap swaps the tube.
  paintPot.forEach((colour, i) => {
    const neon = new ToyPaint();
    for (const s of [-1, 1]) neon.rod(colour, [s * .86, 0, -1.4], [s * .86, 0, 1.36], .052);
    for (const z of [-2.44, 2.44]) neon.rod(colour, [-.6, .02, z], [.6, .02, z], .05);
    b.moving(neon, [0, .23, 0], (m, d, _c, _t, on) => { m.visible = on ? d.color === i : i === 4; });
  });
  for (const z of [-1.86, 1.78]) axle(a, iron, [0, .34, z], .06, 1.5);
  b.wheels([[-.84, .34, -1.86], [.84, .34, -1.86], [-.84, .34, 1.78], [.84, .34, 1.78]], .34, gold);
}

export const GARAGE_MODELS: Record<CarId, (b: Build) => void> = { hotrod, banana, icecream, monster, saucer, limo };
