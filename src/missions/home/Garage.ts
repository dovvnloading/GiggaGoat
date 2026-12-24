import * as T from 'three';
import { Clay, noise, ramp, type V3 } from '../Clay';
import { BAY_X, BAY_Z, PORT, POSTS } from './plan';
import type { CarId } from '../catalogue';
import { beam, hash } from './House';

const { PI, sin, cos, abs, min, max } = Math, { lerp } = T.MathUtils, ink = (hex: number): T.Color => new T.Color(hex);
/** Timber frame and gutters. `ground` gives the height of the grass, `top` how high the roof has to be to clear it. */
export function carPorts(ground: (x: number, z: number) => number, top: number): T.BufferGeometry {
  const c = new Clay(), { from, to, front, back, low, high } = PORT, wide = to - from;
  for (const [x, z] of POSTS) {
    const g = ground(x, z), up = top + (z < BAY_Z ? low : high); beam(c, [x, (g + up) / 2 - .15, z], [.2, up - g + .3, .2], x + z);
    c.block([x, g + .1, z], [.42, .4, .42], .05, p => ink(0x9c948a).multiplyScalar(.8 + .35 * noise(p.x * 5, p.y * 5, p.z * 5)), 'stone', { steps: 2 });
    for (const s of [-1, 1]) if (abs(x + s * .9) > from && abs(x + s * .9) < to) beam(c, [x + s * .42, up - .42, z], [.11, 1.08, .11], x + s, [0, 0, -s * .8]);
  }
  for (const s of [-1, 1]) {
    const mid = s * (from + to) / 2;
    beam(c, [mid, top + low, front + .15], [wide + .5, .26, .2], s); beam(c, [mid, top + high, back - .15], [wide + .5, .26, .2], s + 3);
    const tilt = Math.atan2(high - low, back - front - .3);
    for (let i = 0; i <= 12; i++) beam(c, [s * lerp(from, to, i / 12), top + (low + high) / 2 + .2, (front + back) / 2], [.1, .15, (back - front) / cos(tilt) + .55], i + s, [-tilt, 0, 0]);
    // A lead gutter with a down pipe.
    c.surface(80, 10, (u, v, p) => { const a = v * PI; p.set(mid + (u - .5) * (wide + .6), top + low + .12 - sin(a) * .09, front - .22 - cos(a) * .09); }, (_, __, p) => ink(0x6f737c).multiplyScalar(.85 + .3 * noise(p.x * 2, p.y * 9, 1)), 'steel', true);
    const x = s * (to + .12), g = ground(x, front); c.cord([[x, top + low + .05, front - .22], [x, top + low - .25, front - .1], [x, top + low - .5, front], [x, g + .3, front], [x, g + .12, front - .16]], .045, ink(0x6f737c), 'steel', { rings: 40 });
  }
  // Gravel under each bay and down the middle, with a kerb of split logs.
  for (const x of BAY_X) c.surface(22, 30, (u, v, p) => { const px = x + (u - .5) * 3.9, pz = lerp(front - .7, back + .1, v), e = min(min(u, 1 - u), min(v, 1 - v)); p.set(px, ground(px, pz) + .05 * ramp(e, 0, .06) + .018 * noise(px * 9, 1, pz * 9) - .02, pz); }, (_, __, p) => ink(0xc2b69c).lerp(ink(0x5a5148), .45 * Math.exp(-((p.x - x) ** 2) * 6 - (p.z - BAY_Z) ** 2)), 'sand', true);
  for (const x of BAY_X) for (let i = 0; i < 60; i++) { const edge = i < 40, px = x + (edge ? (hash(i) < .5 ? -1 : 1) * (1.8 + .25 * hash(i + 1)) : (hash(i + x) - .5) * 3.6), pz = lerp(front - .7, back + .1, hash(i * 3 + x)), r = .035 + .05 * hash(i + 5); c.ball([px, ground(px, pz) + r * .4 + .02, pz], [r * 1.25, r * .8, r], ink([0xcfc4ad, 0x9c948a, 0xb39f86, 0x857d78][i % 4]!), 'stone', 8); }
  return c.geometry();
}
/** Clear roof sheets. */
export function portGlass(top: number): T.BufferGeometry {
  const c = new Clay(), { from, to, front, back, low, high } = PORT;
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const w = (to - from) / 6, x = s * (from + (i + .5) * w); c.surface(10, 10, (u, v, p) => { p.set(x + (u - .5) * (w - .04), top + lerp(low - .06, high + .06, v) + .3 + .012 * sin(u * PI), lerp(front - .25, back + .15, v)); }, () => ink(0xffffff), 'gloss', true); }
  return c.geometry();
}

/** Rough outline of each car, seen from the side and from above: [z, height, half width]. */
const LUMPS: Record<CarId, readonly (readonly [number, number, number])[]> = {
  hotrod: [[-2.1, .75, .75], [-1.2, 1.0, .85], [-.2, 1.1, .9], [.5, 1.55, .95], [1.3, 1.2, .95], [2.0, .8, .85]],
  banana: [[-2.2, 1.35, .3], [-1.4, .95, .7], [0, 1.25, .85], [1.1, 1.05, .8], [2.2, 1.5, .28]],
  icecream: [[-1.9, 1.3, .9], [-1.2, 2.05, .95], [0, 2.3, 1], [.7, 3.0, .75], [1.3, 2.3, 1], [2.0, 1.7, .95]],
  monster: [[-2.1, 1.5, 1.15], [-1.1, 1.75, 1.15], [0, 2.6, 1.05], [.8, 2.55, 1.05], [1.4, 1.85, 1.15], [2.1, 1.6, 1.1]],
  saucer: [[-1.9, .7, .7], [-1.2, .95, 1.4], [0, 1.95, 1.75], [1.2, .95, 1.4], [1.9, .7, .7]],
  limo: [[-2.5, .8, .8], [-1.4, 1.0, .9], [-.6, 1.5, .85], [1.0, 1.5, .85], [1.9, 1.05, .9], [2.5, .8, .8]],
};
/** A dust sheet thrown over a car you haven't won, hanging in folds to the ground. Front is −z. */
export function dustSheet(id: CarId): T.BufferGeometry {
  const c = new Clay(), line = LUMPS[id], first = line[0]![0], last = line.at(-1)![0], lilac = ink(0xb7a9d6), pale = ink(0xe9e2f6);
  const at = (z: number, k: 1 | 2): number => { let i = 0; while (i < line.length - 2 && z > line[i + 1]![0]) i++; return lerp(line[i]![k], line[i + 1]![k], ramp(z, line[i]![0], line[i + 1]![0])); };
  c.surface(150, 44, (u, v, p) => {
    // Rings spread from the middle of the car to the hem.
    const a = u * PI * 2, r = min(1, v / .62), hang = ramp(v, .6, 1), z = lerp((first + last) / 2, cos(a) > 0 ? last : first, abs(cos(a)) ** .8 * r), half = at(max(first, min(last, z)), 2), x = sin(a) * half * (abs(sin(a)) > .01 ? min(1, r * 1.03) : 0);
    const tall = at(max(first, min(last, z)), 1) * (1 - .13 * r ** 6), folds = sin(a * 11 + 2 * sin(a * 3 + id.length)) * .6 + sin(a * 23 + id.length) * .4, flare = 1 + hang * (.1 + .07 * folds);
    p.set(x * flare, lerp(tall + .03 * noise(x * 3, z * 3, id.length) * r, .015 + .03 * abs(folds), hang ** 1.15), z * flare + .05 * hang * folds);
  }, (u, v, p) => pale.clone().lerp(lilac, ramp(v, .55, 1) * (.35 + .4 * (sin(u * PI * 22 + 2 * sin(u * PI * 6 + id.length)) < 0 ? 1 : 0)) + .25 * noise(p.x * 2, p.y * 2, p.z * 2)), 'canvas');
  return c.geometry();
}
/** Where each bay's sign hangs, in bay order. */
export const signAt = (top: number, i: number): V3 => [BAY_X[i]!, top + PORT.low - .52, PORT.front - .04];
/** The board each bay's name is painted on. */
export function signBoards(top: number): T.BufferGeometry {
  const c = new Clay(); BAY_X.forEach((x, i) => {
    const at = signAt(top, i), tilt = (hash(i) - .5) * .05; c.place(at, [0, 0, tilt]).block([0, 0, 0], [2.5, .5, .06], .03, p => ink(0xf6e7c4).lerp(ink(0xcfae78), .5 * noise(p.x * 3, p.y * 30, i)), 'beamx', { steps: 2, fill: [8, 1, 1] }).block([0, 0, .012], [2.62, .62, .06], .03, ink(0x5a2f96), 'beamx', { steps: 2 }).place();
    for (const s of [-1, 1]) { c.cord([[x + s * 1.1, at[1] + .22, at[2] - .03], [x + s * 1.1, at[1] + .42, at[2] - .06]], .014, ink(0x6b6257), 'iron'); c.ball([x + s * 1.1, at[1] + .2, at[2] - .05], [.03, .03, .02], ink(0xd9a441), 'brass', 14); }
  }); return c.geometry();
}
