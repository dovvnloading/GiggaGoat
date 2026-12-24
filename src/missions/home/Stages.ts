import * as T from 'three';
import { Clay, noise, ramp, type V3 } from '../Clay';
import { HOUSE, PORT, TOWER } from './plan';
import { hash, hornPath, masonry, slate, stoneTint } from './House';

const { PI, sin, cos, abs, floor, hypot } = Math, { lerp } = T.MathUtils, ink = (hex: number): T.Color => new T.Color(hex);
type Ground = (x: number, z: number) => number;

/** One flower: five to eight cupped petals round a seedy middle, on a stem with two leaves. */
export function flower(c: Clay, x: number, y: number, z: number, tall: number, size: number, petal: T.Color, seed: number): void {
  const lean = (hash(seed) - .5) * .3 * tall, side = (hash(seed + 1) - .5) * .3 * tall, green = ink(0x4c8a3a), head: V3 = [x + lean, y + tall, z + side], n = 5 + floor(hash(seed + 2) * 4);
  c.cord([[x, y - .05, z], [x + lean * .3, y + tall * .5, z + side * .2], head], .011, green, 'leaf', { sides: 6, rings: 8 });
  for (const s of [-1, 1]) c.place([x + lean * .2, y + tall * (.25 + .12 * s), z], [.9, hash(seed + 3) * 6 + s * 1.6, 0], tall * .42).surface(5, 5, (u, v, p) => { const k = (u - .5) * 2; p.set(k * .17 * sin(v * PI), v * .9, .12 * k * k - .25 * v * v); }, (_, v) => green.clone().multiplyScalar(.8 + .4 * v), 'leaf', true);
  const nod = new T.Vector3(lean, tall * .8, side - tall * .55).normalize();
  c.placeOn(new T.Vector3(...head), nod, seed, size);
  for (let i = 0; i < n; i++) { const a = i / n * PI * 2; c.surface(6, 6, (u, v, p) => { const k = (u - .5) * 2, w = .42 * sin(PI * (.12 + v * .8)) ** .7, r = .12 + v * .9, t = a + k * w * 2.1 / n * 3 / (.6 + r); p.set(cos(t) * r, .22 * v * v + .1 * k * k - .28 * Math.max(0, v - .7), sin(t) * r); }, (u, v) => petal.clone().lerp(ink(0xffffff), .35 * v).multiplyScalar(.75 + .25 * ramp(v, 0, .4) - .12 * (1 - abs(u - .5) * 2)), 'petal', true); }
  c.ball([0, .07, 0], [.21, .13, .21], p => ink(0xe9a21e).lerp(ink(0x8a4f12), noise(p.x * 400, p.y * 400, p.z * 400)), 'felt', 14, (a, b, d) => 1 + .1 * noise(a * 9, b * 9, d * 9)); c.place();
}
const PETALS = [0xff5d8f, 0xffb02e, 0x9b5de5, 0xff7043, 0x4ea8de, 0xf7f3ff].map(ink);

/** Five jobs: beds, a crazy-paved path and a hedge of colour. */
export function garden(ground: Ground): T.BufferGeometry {
  const c = new Clay();
  for (const s of [-1, 1]) {
    const x0 = s * 3.75, z0 = 1.85, soil = ink(0x4a3123);
    c.surface(64, 12, (u, v, p) => { const a = u * PI * 2, e = 1 / (abs(cos(a)) ** 5 + abs(sin(a)) ** 5) ** .2, r = 1 - v, px = x0 + cos(a) * e * 1.28 * r, pz = z0 + sin(a) * e * .58 * r; p.set(px, ground(px, pz) + .2 * ramp(v, 0, .3) + .04 * noise(px * 7, 2, pz * 7) - .03, pz); }, (_, __, p) => soil.clone().multiplyScalar(.7 + .6 * noise(p.x * 13, 1, p.z * 13)), 'clay');
    for (let i = 0; i < 30; i++) { const a = i / 30 * PI * 2, e = 1 / (abs(cos(a)) ** 5 + abs(sin(a)) ** 5) ** .2, px = x0 + cos(a) * e * 1.36, pz = z0 + sin(a) * e * .66; c.ball([px, ground(px, pz) + .06, pz], [.13 + .03 * hash(i), .1 + .03 * hash(i + 3), .11], stoneTint(1, i * 7 + s, .2), 'stone', 16, (a, b, d) => 1 + .16 * (noise(a * 2 + i, b * 2, d * 2) - .5)); }
    for (let i = 0; i < 20; i++) { const px = x0 + (hash(i + s * 40) - .5) * 2.2, pz = z0 + (hash(i * 3 + s) - .5) * .95, back = ramp(pz, z0 - .5, z0 + .5); flower(c, px, ground(px, pz) + .16, pz, lerp(.32, .85, back) * (.85 + .3 * hash(i + 9)), lerp(.1, .16, hash(i + 5)), PETALS[(i + (s > 0 ? 2 : 0)) % 6]!, i * 17 + s * 7); }
  }
  // Crazy paving, winding round the fountain and out to the road.
  for (let i = 0; i < 15; i++) {
    const t = i / 14, z = lerp(-3.9, -12.7, t), swing = 2.15 * ramp(z, -7.3, -9) * ramp(z, -12.8, -11.3), side = (i % 2 ? 1 : -1) * .3 * (1 - .4 * ramp(t, .4, .5));
    for (const mirror of swing > .4 ? [-1, 1] : [1]) { const x = mirror * swing + side, n = 6, turn = hash(i + 4) * 6, r = .4 + .08 * hash(i); c.surface(48, 5, (u, v, p) => { const a = u * PI * 2, poly = cos(PI / n) / cos(((a + turn) % (PI * 2 / n)) - PI / n) * (.9 + .16 * noise(cos(a) * 2 + i, sin(a) * 2, 4)), k = [1.03, 1, .95, .6, .3, 0][Math.round(v * 5)]!, px = x + cos(a) * r * poly * k, pz = z + sin(a) * r * poly * k * .92; p.set(px, ground(x, z) + [-.08, .02, .055, .06, .06, .06][Math.round(v * 5)]! + (ground(px, pz) - ground(x, z)) * .9, pz); }, (_, __, p) => stoneTint(1, i * 5, .5 * ramp(noise(p.x * 3, 1, p.z * 3), .55, .75)), 'slate'); }
  }
  return c.geometry();
}
/** Flags on a string, hung between points. Used for bunting. */
export function bunting(lines: readonly (readonly [V3, V3])[]): T.BufferGeometry {
  const c = new Clay(), a = new T.Vector3(), b = new T.Vector3();
  lines.forEach(([from, to], n) => {
    const long = hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]), at = (t: number): V3 => [lerp(from[0], to[0], t), lerp(from[1], to[1], t) - long * .09 * 4 * t * (1 - t), lerp(from[2], to[2], t)], flags = floor(long / .42);
    c.cord(Array.from({ length: 9 }, (_, i) => at(i / 8)), .012, ink(0xf1e8d4), 'cloth', { sides: 6, rings: 40 });
    for (let i = 0; i < flags; i++) { const t0 = (i + .12) / flags, t1 = (i + .88) / flags; a.set(...at(t0)); b.set(...at(t1)); const lift = (hash(i + n * 9) - .3) * .16, dx = (b.z - a.z) / .32, dz = -(b.x - a.x) / .32, tint = PETALS[(i + n) % 6]!;
      c.surface(6, 8, (u, v, p) => { p.lerpVectors(a, b, lerp(u, .5, v)); const k = lift * v * v + .025 * sin(v * 5 + i) * v; p.x += dx * k; p.z += dz * k; p.y -= v * .36; }, (_, v) => tint.clone().multiplyScalar(v < .1 ? 1.15 : .95), 'cloth', true); }
  });
  return c.geometry();
}
/** Twelve jobs: a round stone lookout with an open top, slate hat and a flag. */
export function tower(): T.BufferGeometry {
  const c = new Clay(), { x, z, r, from, floor: deck, top, tip } = TOWER, wood = (seed: number) => (p: T.Vector3): T.Color => ink(0x5d3b22).lerp(ink(0x8a6038), noise(p.x * 3 + seed, p.y * 2, p.z * 3));
  c.place([x, 0, z]);
  c.surface(110, 60, (u, v, p) => { const y = lerp(from, deck, v), a = u * PI * 2, m = masonry(u * PI * 2 * r, y, .3, .48), k = r - .06 + m.rise * .06 + .16 * ramp(y, deck - .5, deck - .1); p.set(cos(a) * k, y, sin(a) * k); }, (u, v) => { const y = lerp(from, deck, v), m = masonry(u * PI * 2 * r, y, .3, .48); return stoneTint(m.rise, m.id, .3 * ramp(noise(u * 9, y, 3), .55, .8)); }, 'stone');
  c.turned([[1.34, deck - .12], [1.34, deck - .12], [1.34, deck + .04], [1.34, deck + .04], [0, deck + .04]], ink(0x7a5230), 'wood', 48);
  for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * PI * 2; c.block([cos(a) * 1.18, (deck + top) / 2, sin(a) * 1.18], [.14, top - deck, .14], .025, wood(i), 'wood', { steps: 2 }); }
  for (const y of [deck + .36, deck + .7]) c.surface(64, 8, (u, v, p) => { const a = u * PI * 2, b = v * PI * 2, k = 1.18 + .045 * cos(b); p.set(cos(a) * k, y + .045 * sin(b), sin(a) * k); }, (_, __, p) => wood(4)(p), 'wood');
  const slope = Math.atan2(tip - top, 1.72), long = hypot(tip - top, 1.72), q = new T.Quaternion(), out = new T.Vector3(), down = new T.Vector3(), at = new T.Vector3();
  c.surface(40, 6, (u, v, p) => { const a = u * PI * 2; p.set(cos(a) * 1.66 * v, tip - .06 - v * (tip - top), sin(a) * 1.66 * v); }, () => ink(0x2c2a35), 'wood');
  for (let row = 0; row < 12; row++) { const t = (row + .7) / 12, ring = 1.72 * t, n = Math.max(5, Math.round(ring * PI * 2 / .32)); for (let i = 0; i < n; i++) { const a = (i + (row % 2) * .5) / n * PI * 2; down.set(cos(a) * cos(slope), -sin(slope), sin(a) * cos(slope)); out.set(cos(a) * sin(slope), cos(slope), sin(a) * sin(slope)); q.setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3().crossVectors(out, down), out, down)); at.set(0, tip, 0).addScaledVector(down, t * long).addScaledVector(out, .035); slate(c, at, q, ring * PI * 2 / n * .96, long / 12 * 1.45, ink([0x5b6078, 0x4c5268, 0x6d6f86, 0x64586e][(i * 3 + row) % 4]!).multiplyScalar(.85 + .3 * hash(i + row * 31)), i + row * 40); } }
  c.cord([[0, tip - .2, 0], [0, tip + 1.7, 0]], .035, ink(0xd9a441), 'brass').ball([0, tip + 1.74, 0], [.09, .09, .09], ink(0xe9b440), 'brass', 24).ball([0, tip, 0], [.17, .13, .17], ink(0x6f737c), 'steel', 20);
  return c.place().geometry();
}
/** The tower's flag, a waving sheet with a goat on it. The view moves its points. */
export function flagCloth(): T.BufferGeometry {
  const c = new Clay(), purple = ink(0x6a2fc0), gold = ink(0xffc93a), head = (x: number, y: number): boolean => { const horn = abs(hypot((abs(x) - .17) / 1, y - .1) - .13) < .035 && y > .0, face = (x / .115) ** 2 + ((y + .06) / .2) ** 2 < 1, ear = abs(y - .02 + abs(x) * .25) < .035 && abs(x) > .08 && abs(x) < .26; return horn || face || ear; };
  c.surface(110, 66, (u, v, p) => { p.set(u * 1.5, (.5 - v) * .9, 0); }, (u, v) => head(u * 1.5 - .72, (.5 - v) * .9) ? gold : v < .07 || v > .93 ? gold : purple, 'satin', true);
  return c.geometry();
}
/** Twenty jobs: neon laid along the horns, and round the eyes. */
export function neon(): { pink: T.BufferGeometry; blue: T.BufferGeometry } {
  const pink = new Clay(), blue = new Clay(), hot = ink(0xff3d9a), cold = ink(0x35d6ff);
  for (const x of [-1, 1]) {
    const line = new T.CatmullRomCurve3(hornPath(x).slice(1).map(p => new T.Vector3(...p))), wide = [.6, .55, .47, .38, .28, .17, .06], n = 40;
    const lay = (c: Clay, side: number, tint: T.Color): void => { c.cord(Array.from({ length: n }, (_, i): V3 => { const t = i / (n - 1) * .96, p = line.getPoint(t), j = Math.min(5, floor(t * 6)), k = lerp(wide[j]!, wide[j + 1]!, t * 6 - j) + .07, y = p.y - 7.35, z = p.z - 4.6 - .9 * t, l = hypot(y, z) || 1, a = side * PI / 2; return [p.x + x * sin(a) * k, p.y + y / l * cos(a) * k, p.z + z / l * cos(a) * k]; }), .042, tint, 'glow', { sides: 8, rings: 120 }); };
    lay(pink, .72, hot); lay(blue, 0, cold); lay(pink, -.72, hot);
  }
  return { pink: pink.geometry(), blue: blue.geometry() };
}
/** A searchlight on a swivel: stand and drum. The beam is drawn by the view. */
export function searchlight(): { stand: T.BufferGeometry; drum: T.BufferGeometry; lens: T.BufferGeometry } {
  const stand = new Clay(), drum = new Clay(), lens = new Clay(), green = ink(0x4e5a45), steel = ink(0x9aa1a8);
  stand.turned([[.42, 0], [.42, .06], [.36, .1], [.1, .16], [.08, .5], [.11, .56]], green, 'steel', 40);
  stand.cord([[-.4, .98, 0], [-.4, .72, 0], [-.2, .56, 0], [.2, .56, 0], [.4, .72, 0], [.4, .98, 0]], .04, green, 'steel', { rings: 40, side: [0, 0, 1] });
  for (const s of [-1, 1]) stand.place([s * .4, .98, 0], [0, 0, PI / 2]).turned([[.075, -.04], [.08, 0], [.075, .04]], ink(0xd9a441), 'brass', 24).place();
  drum.place([0, 0, 0], [-PI / 2, 0, 0]).turned([[0, -.34], [.16, -.33], [.27, -.24], [.32, -.1], [.33, .22], [.33, .22], [.37, .22], [.37, .22], [.37, .3], [.37, .3], [.32, .3], [.32, .3], [.3, .1], [.12, -.12]], (v, _, p) => (p.y > .05 && hypot(p.x, p.z) < .31 ? steel : green), 'steel', 52);
  for (let i = 0; i < 5; i++) drum.turned([[.31, -.2 + i * .06], [.345, -.185 + i * .06], [.31, -.17 + i * .06]], green, 'steel', 44, 3);
  lens.place([0, 0, 0], [-PI / 2, 0, 0]).surface(40, 8, (u, v, p) => { const a = u * PI * 2, r = v * .315; p.set(cos(a) * r, .27 + .05 * (1 - v * v), sin(a) * r); }, (_, v) => ink(0xfff6d8).lerp(ink(0xffe08a), v), 'glow');
  return { stand: stand.geometry(), drum: drum.geometry(), lens: lens.geometry() };
}
export const BUNTING = (top: number): (readonly [V3, V3])[] => [-1, 1].flatMap(s => [[[s * .1, HOUSE.ridge - .55, 1.9], [s * 5.4, HOUSE.wall - .3, 1.95]], [[s * 5.3, HOUSE.wall - .2, 1.9], [s * PORT.from, top + PORT.high + .2, PORT.back - .1]], [[s * 5.4, HOUSE.wall - .2, 1.95], [s * (PORT.to - .2), top + PORT.high + .2, PORT.back - .1]]] as [V3, V3][]);
