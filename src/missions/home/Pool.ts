import * as T from 'three';
import { Clay, noise, ramp, type V3 } from '../Clay';
import { beam, hash } from './House';

const { PI, sin, cos, abs, max } = Math, ink = (hex: number): T.Color => new T.Color(hex);

/** Pinchy's own rock pool: boulders, a sandy shelf to sit on, weed, a starfish, and a sign so nobody treads on him. */
export function rockPool(): { solid: T.BufferGeometry; water: T.BufferGeometry } {
  const c = new Clay(), water = new Clay(), greys = [0x8d8780, 0x77716c, 0xa39a8c, 0x6f6c72].map(ink), moss = ink(0x6c7d35), wet = ink(0x4d4a4c);
  for (let ring = 0; ring < 2; ring++) for (let i = 0, n = 17 - ring * 3; i < n; i++) {
    const id = i + ring * 40, a = (i + ring * .5 + .3 * hash(id)) / n * PI * 2, r = .92 - ring * .12 + .07 * hash(id + 3), s = .16 + .07 * hash(id + 5) - ring * .035, tint = greys[i % 4]!;
    c.ball([cos(a) * r, .03 + ring * .09, sin(a) * r], [s * 1.15, s * .85, s], p => tint.clone().multiplyScalar(.8 + .4 * noise(p.x * 5, p.y * 5, p.z * 5)).lerp(moss, .55 * ramp(noise(p.x * 3 + 3, 2, p.z * 3), .5, .7) * ramp(p.y, .1, .3)).lerp(wet, .6 * ramp(Math.hypot(p.x, p.z), .84, .7)), 'stone', 22,
      (x, y, z) => 1 + .24 * (noise(x * 2 + id, y * 2, z * 2) - .5) + .05 * (noise(x * 7 + id, y * 7, z * 7) - .5));
  }
  // The bottom, rising to a dry shelf at the back.
  c.surface(48, 18, (u, v, p) => { const a = u * PI * 2, x = cos(a) * v * .9, z = sin(a) * v * .9; p.set(x, .03 + .16 * ramp(z, -.05, .4) + .015 * noise(x * 9, 1, z * 9), z); }, (_, __, p) => ink(0xe6cf9c).lerp(ink(0xa98d5e), ramp(p.y, .16, .06)), 'sand');
  for (let i = 0; i < 9; i++) { const a = 3.6 + i * .34, r = .55 + .16 * hash(i), x = cos(a) * r, z = sin(a) * r, h = .22 + .16 * hash(i + 4), b: V3[] = [[x, .03, z], [x + .04 * sin(i), h * .55, z + .03], [x - .05 * cos(i * 2), h, z - .04]]; c.loft(b, [.028, .035, .006], [.006, .006, .003], t => ink(0x2f6b45).lerp(ink(0x7fae4c), t), 'leaf', { rings: 14, sides: 8 }); }
  c.place([-.48, .22, .34], [.2, .5, .1], .15).surface(80, 10, (u, v, p) => { const a = u * PI * 2, k = .38 + .62 * abs(cos(a * 2.5)) ** 1.6; p.set(cos(a) * k * sin(v * PI), max(0, cos(v * PI)) * .26 * (1 - .5 * k), sin(a) * k * sin(v * PI)); }, (u, v) => ink(0xf0713f).lerp(ink(0xffc27a), v < .3 ? .5 : .2 * abs(cos(u * PI * 25))), 'plaster').place();
  c.place([.46, .23, .3], [.3, 1, .4], .1).loft([[-.9, 0, 0], [-.2, .1, 0], [.4, .1, 0], [.9, 0, 0]], [.08, .34, .42, .12], [.08, .34, .42, .12], t => ink(0xf6d7c4).lerp(ink(0xc9785e), .5 + .5 * sin(t * 40)), 'shell', { rings: 40, sides: 22, bump: t => 1 + .1 * abs(sin(t * 22)) }).place();
  beam(c, [.72, .42, .78], [.055, .9, .055], 4, [0, 0, .06]); c.block([.7, .72, .74], [.62, .24, .035], .02, p => ink(0xf6e7c4).lerp(ink(0xcfae78), .5 * noise(p.x * 5, p.y * 30, 7)), 'beamx', { steps: 2, fill: [6, 1, 1] });
  water.surface(56, 12, (u, v, p) => { const a = u * PI * 2, r = v * .86; p.set(cos(a) * r, .13 + .006 * noise(cos(a) * r * 8, 3, sin(a) * r * 8), sin(a) * r); }, (_, v) => ink(0x3fb6c2).lerp(ink(0xc8f4f6), .6 * ramp(v, .8, 1)), 'gloss');
  return { solid: c.geometry(), water: water.geometry() };
}
