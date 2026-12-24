import * as T from 'three';
import { Clay, noise, ramp } from '../Clay';
import { around, beam } from './House';
import { HOUSE } from './plan';

const { PI, sin, cos, abs, min, max } = Math, { lerp } = T.MathUtils, ink = (hex: number): T.Color => new T.Color(hex);

/** A tin letterbox on a crooked post, with horns, a tail for a flag and a board for the house's name. */
export function letterbox(): T.BufferGeometry {
  const c = new Clay(), purple = ink(0x6a2fc0), brass = ink(0xe0ae45), cream = ink(0xf6e7c4);
  beam(c, [0, .5, 0], [.15, 1.3, .15], 3, [0, 0, .035]); beam(c, [.02, .93, .03], [.5, .1, .1], 5);
  // Round on top, flat underneath: swept from the mouth to the back.
  c.place([.02, 1.16, 0]).surface(56, 26, (u, v, p) => { const a = u * PI * 2, x = cos(a), y = sin(a), end = min(1, min(v, 1 - v) * 9) ** .4; p.set(Math.sign(x) * abs(x) ** (y < 0 ? .35 : 1) * .21 * end, (y < 0 ? -(abs(y) ** .35) * .16 : y * .23) * end, lerp(-.36, .36, v)); },
    (_, __, p) => purple.clone().lerp(ink(0x8b5a3a), .5 * ramp(noise(p.x * 9, p.y * 9, p.z * 9), .62, .8)), 'paint');
  c.block([0, -.01, -.355], [.3, .3, .03], .03, purple.clone().multiplyScalar(.8), 'paint', { steps: 3 }).block([0, .03, -.375], [.2, .05, .02], .008, ink(0x17111f), 'matte', { steps: 1 }).ball([0, -.09, -.385], [.025, .025, .025], brass, 'brass', 16);
  for (const s of [-1, 1]) c.loft([[s * .09, .2, -.16], [s * .2, .38, -.1], [s * .34, .36, .02], [s * .35, .22, .06]], [.05, .045, .03, .008], [.05, .045, .03, .008], ink(0xd9b27a), 'gloss', { rings: 34, sides: 14, bump: t => 1 + .07 * abs(sin(t * 34)) });
  c.block([.225, .1, .1], [.015, .05, .34], .007, ink(0xd62839), 'paint').block([.228, .2, .24], [.015, .2, .12], .007, ink(0xd62839), 'paint', { steps: 2 }).place();
  c.block([0, .74, -.1], [.98, .24, .035], .02, p => cream.clone().lerp(ink(0xcfae78), .5 * noise(p.x * 3, p.y * 30, 2)), 'beamx', { steps: 2, fill: [8, 1, 1] }).block([0, .74, -.09], [1.04, .3, .035], .02, ink(0x5a2f96), 'beamx', { steps: 2 });
  return c.geometry();
}
/** Where the house's name goes on the letterbox. */
export const NAME_AT = { y: .74, z: -.122, wide: .94, tall: .2 } as const;

/** Builder's canvas over the whole front while the house grows: a tent with a crooked hem, patched in two places. */
export function bigSheet(drop: (x: number, z: number) => number): T.BufferGeometry {
  const c = new Clay(), q = { x: 0, z: 0, s: 0 }, hx = HOUSE.hx + 1.1, top = HOUSE.ridge + .5, wall = HOUSE.wall + .7, mid = 5.2, hz = 6.4;
  c.surface(220, 46, (u, v, p) => {
    around(u, hx, hz, .9, q); const over = min(1, v / .42), down = max(0, (v - .42) / .58), fold = down * (.16 * sin(q.s * 2.6 + sin(q.s) * 2) + .07 * sin(q.s * 7.1)), out = 1 + fold / hypotOf(q.x, q.z);
    const x = q.x * lerp(.03, 1, over) * out, z = mid + q.z * lerp(.9, 1, over) * out, foot = drop(x, z) + .1 + .16 * sin(q.s * 1.3);
    p.set(x, v < .42 ? lerp(top, wall, over ** 1.15) + .08 * sin(q.s * 3) * over : lerp(wall, foot, down), z);
  }, (u, v, p) => ink(0xf1e8d6).lerp(ink(0xc9bda4), .6 * noise(p.x * 1.5, p.y * 1.5, p.z * 1.5)).lerp(ink(0x8a4bd0), (abs(u - .93) < .012 && abs(v - .7) < .06) || (abs(u - .08) < .015 && abs(v - .6) < .05) ? .85 : 0), 'canvas');
  return c.geometry();
}
const hypotOf = (x: number, z: number): number => max(1, Math.hypot(x, z));
