import * as T from 'three';
import { Clay, noise, ramp, type V3 } from '../Clay';
import { beam, hash, masonry, stoneTint } from './House';

const { PI, sin, cos, abs, min, max, floor, hypot } = Math, { lerp } = T.MathUtils, ink = (hex: number): T.Color => new T.Color(hex);
const wood = (seed: number, dark = 0x5d3b22, pale = 0x9a6b3f) => (p: T.Vector3): T.Color => ink(dark).lerp(ink(pale), .25 + .75 * noise(p.x * 2 + seed, p.y * 3, p.z * 2 + seed));
type Parts = Record<string, T.BufferGeometry>;

/** A little rubber duck, for the hot tub, and very much bigger for the lawn. */
export function duck(c: Clay, s: number, shades = false): void {
  const yellow = ink(0xffcf1f), warm = ink(0xf29a10), body = (p: T.Vector3): T.Color => yellow.clone().lerp(warm, .7 * ramp(p.y, .35 * s, .02 * s)), orange = ink(0xf2701d);
  c.surface(64, 40, (u, v, p) => { const a = u * PI * 2, b = v * PI, x = sin(b) * cos(a), y = cos(b), z = sin(b) * sin(a), tail = ramp(z, .45, 1); p.set(x * .74 * (1 - .25 * tail) * s, (.44 + y * .46 * (y < 0 ? .92 : 1) + tail * tail * .42) * s, z * .95 * s); }, (_, __, p) => body(p), 'plastic');
  c.ball([0, 1.18 * s, -.42 * s], [.47 * s, .46 * s, .46 * s], yellow, 'plastic', 48);
  for (const x of [-1, 1]) {
    c.surface(36, 22, (u, v, p) => { const a = u * PI * 2, b = v * PI, l = -cos(b), w = sin(b) ** .8; p.set(x * (.66 + .1 * w * max(0, cos(a)) + .05 * l) * s, (.52 + sin(a) * w * .25 + .14 * (l * .5 + .5) ** 2) * s, (.12 + l * .52) * s); }, (_, __, p) => body(p), 'plastic');
    c.ball([x * .2 * s, 1.3 * s, -.8 * s], [.085 * s, .115 * s, .05 * s], ink(0xffffff), 'gloss', 24).ball([x * .19 * s, 1.3 * s, -.842 * s], [.045 * s, .07 * s, .03 * s], ink(0x16141c), 'eye', 20);
  }
  for (const y of [0, 1]) c.surface(44, 14, (u, v, p) => { const a = u * PI * 2, b = v * PI, w = sin(b), r = .26 + .04 * cos(a * 2); p.set(cos(a) * r * w * s, (1.09 + (y ? .035 : -.045) - cos(b) * .035 + (y ? .05 * abs(cos(a)) * w : 0)) * s, (-.83 + min(0, -sin(a)) * .24 * w - sin(a) * .06 * w) * s); }, () => orange, 'plastic');
  if (shades) { for (const x of [-1, 1]) c.block([x * .22 * s, 1.33 * s, -.885 * s], [.38 * s, .24 * s, .05 * s], .07 * s, ink(0x111016), 'gloss', { steps: 5 }); c.cord([[-.46 * s, 1.36 * s, -.45 * s], [-.4 * s, 1.41 * s, -.86 * s], [0, 1.41 * s, -.93 * s], [.4 * s, 1.41 * s, -.86 * s], [.46 * s, 1.36 * s, -.45 * s]], .025 * s, ink(0x111016), 'gloss', { rings: 40 }); }
}

export function hotTub(): Parts {
  const c = new Clay(), water = new Clay(), duckling = new Clay(), R = 1.6, H = .95;
  for (let i = 0; i < 34; i++) { const a = i / 34 * PI * 2; c.place([cos(a) * R, H / 2, sin(a) * R], [0, -a, 0]).block([0, 0, 0], [.1, H, PI * 2 * R / 34 - .012], .03, wood(i, 0x6b3f1f, 0xb77a43), 'wood', { steps: 2 }); } c.place();
  for (const y of [.16, .72]) c.surface(96, 8, (u, v, p) => { const a = u * PI * 2, b = v * PI * 2; p.set(cos(a) * (R + .06 + .016 * cos(b)), y + .05 * sin(b), sin(a) * (R + .06 + .016 * cos(b))); }, () => ink(0xc98d3a), 'brass');
  c.turned([[1.5, .1], [1.5, .9], [1.5, .9], [1.52, .99], [1.76, 1.0], [1.8, .95], [1.78, .9], [1.62, .9]], (_, a) => ink(0x8a5a30).lerp(ink(0xc99557), noise(cos(a) * 9, 2, sin(a) * 9)), 'beamx', 90, 3); c.turned([[1.52, .12], [0, .12]], ink(0x3f7d86), 'gloss', 40);
  for (let i = 0; i < 2; i++) c.block([0, .16 + i * .26, -2.32 + i * .32], [1.1, .1, .36], .03, wood(i + 40), 'beamx', { steps: 2 }); for (const x of [-.5, .5]) beam(c, [x, .2, -2.12], [.09, .4, .5], x);
  // Two towels over the edge, a bucket of ice and somebody's drink.
  for (const [a, tint] of [[.7, 0xff5d8f], [1.05, 0x35b6d6]] as const) c.place([cos(a) * 1.67, 0, sin(a) * 1.67], [0, -a, 0]).surface(14, 30, (u, v, p) => { const t = (v - .5) * 1.5, y = 1.025 - (abs(t) > .16 ? abs(t) - .16 : 0); p.set(max(-.16, min(.16, t)) * 1.05 + (t > .16 ? .03 : 0) + .012 * sin(u * 20 + v * 5), y + .008 * sin(u * 14), (u - .5) * .46); }, (_, v) => floor(v * 12) % 3 ? ink(tint) : ink(0xfff6e8), 'wool', true).place();
  c.place([-1.68, 1.0, .25]).turned([[0, 0], [.075, 0], [.075, 0], [.085, .22], [.08, .22], [.07, .02]], ink(0xff9f43), 'gloss', 28).cord([[.02, .05, 0], [.05, .3, .02], [.13, .36, .04]], .008, ink(0xff3d6e), 'plastic').ball([-.07, .23, .02], [.05, .05, .015], ink(0xffd84a), 'fruit', 18).place();
  water.surface(80, 26, (u, v, p) => { const a = u * PI * 2, r = v * 1.5, x = cos(a) * r, z = sin(a) * r; p.set(x, .84 + .02 * noise(x * 3, 1, z * 3), z); }, (_, __, p) => ink(0x49c6cf).lerp(ink(0xe9fbff), .6 * ramp(noise(p.x * 9, 5, p.z * 9), .55, .8)), 'gloss'); duck(duckling, .17);
  return { solid: c.geometry(), water: water.geometry(), duck: duckling.geometry() };
}

/** Clay turns every shape outside out, and takes the hollow side of a shallow dish for its inside. This turns whatever lies flat to face the sky. */
function skyward(g: T.BufferGeometry): T.BufferGeometry {
  const n = g.getAttribute('normal'), index = g.getIndex()!, down = (i: number): boolean => n.getY(i) < -.5;
  for (let i = 0; i < index.count; i += 3) { const [a, b, d] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)]; if (down(a) && down(b) && down(d)) { index.setX(i + 1, d); index.setX(i + 2, b); } }
  for (let i = 0; i < n.count; i++) if (down(i)) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); return g;
}
/** A strip that lies on the sagging sail, for patches, stitches and numbers. */
const SAIL = 1.62, sag = (x: number, z: number): number => .64 - .06 * (1 - min(1, (x * x + z * z) / SAIL ** 2));
function onSail(c: Clay, points: readonly (readonly [x: number, z: number])[], wide: number, tint: (u: number, v: number, p: T.Vector3) => T.Color, lift = .004): void {
  const lengths = [0]; for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1]! + hypot(points[i]![0] - points[i - 1]![0], points[i]![1] - points[i - 1]![1])); const total = lengths[lengths.length - 1]!;
  const at = (t: number, out: T.Vector3): void => { const d = t * total; let i = 1; while (i < points.length - 1 && lengths[i]! < d) i++; const q = (d - lengths[i - 1]!) / (lengths[i]! - lengths[i - 1]!); out.set(lerp(points[i - 1]![0], points[i]![0], q), 0, lerp(points[i - 1]![1], points[i]![1], q)); }, a = new T.Vector3(), b = new T.Vector3();
  c.surface(4, max(3, Math.ceil(total * 22)), (u, v, p) => { at(max(0, v - .03), a); at(min(1, v + .03), b); const dx = b.x - a.x, dz = b.z - a.z, l = hypot(dx, dz) || 1, w = (.5 - u) * wide; at(v, a); p.set(a.x + dz / l * w, 0, a.z - dx / l * w); p.y = sag(p.x, p.z) + lift; }, tint, 'canvas', true);
}
/** An old sail laced to a round timber frame. */
export function trampoline(): Parts {
  const c = new Clay(), bed = new Clay(), R = 2.0, y = .62, oak = wood(3, 0x5b3a20, 0xa8794a), hemp = ink(0xcdb07c), hempDark = ink(0x80633a), rope = (_: number, a: number, p: T.Vector3): T.Color => hemp.clone().lerp(hempDark, .6 * ramp(sin(a * 2 + (p.x + p.y + p.z) * 95), -.1, .9)), iron = ink(0x3f444c);
  // The frame: eight steamed beams, scarfed together under iron bands.
  c.surface(220, 22, (u, v, p) => { const a = u * PI * 2, b = v * PI * 2, knot = 1 + .05 * noise(cos(a) * 5, b, sin(a) * 5) + .012 * sin(b * 9 + a * 6); p.set(cos(a) * (R + .078 * knot * cos(b)), y + .078 * knot * sin(b), sin(a) * (R + .078 * knot * cos(b))); }, (u, v) => { const grain = noise(u * 46, v * 34, 2), split = abs((u * 8) % 1 - .5) > .493 ? .45 : 1; return ink(0x5b3a20).lerp(ink(0xb78a55), .2 + .75 * grain).multiplyScalar(split); }, 'husk');
  for (let i = 0; i < 8; i++) {
    const a = (i + .5) / 8 * PI * 2, dx = cos(a), dz = sin(a);
    for (const s of [-1, 1]) { const q = a + PI / 8 + s * .035; c.surface(30, 9, (u, v, p) => { const b = u * PI * 2, w = (v - .5) * .02, r = .086 + .004 * (1 - (v * 2 - 1) ** 4); p.set(cos(q + w) * (R + r * cos(b)), y + r * sin(b), sin(q + w) * (R + r * cos(b))); }, (_, __, p) => iron.clone().lerp(ink(0x8a4a26), .7 * ramp(noise(p.x * 14, p.y * 14, p.z * 14), .55, .8)), 'iron', true); }
    // A round post, splayed for balance and lashed on with rope.
    c.loft([[dx * (R - .02), y + .02, dz * (R - .02)], [dx * (R + .07), .3, dz * (R + .07)], [dx * (R + .14), -.02, dz * (R + .14)]], [.062, .068, .078], [.062, .068, .078], (_, __, p) => oak(p).lerp(ink(0x4d5a2c), .4 * (1 - ramp(p.y, .02, .16))), 'wood', { rings: 26, sides: 22, caps: [.04, .04] });
    for (let n = 0; n < 5; n++) { const up = y - .1 - n * .021, out = R + .003 + (y - up) * .17; c.surface(26, 8, (u, v, p) => { const g = u * PI * 2, h = v * PI * 2, r = .073 + .012 * cos(h); p.set(dx * out + cos(g) * r, up + .012 * sin(h) + .008 * sin(g + n), dz * out + sin(g) * r); }, (u, _, p) => rope(0, u * 12, p), 'canvas'); }
    for (const s of [-1, 1]) c.cord([[dx * (R - .09) - dz * .06 * s, y - .13, dz * (R - .09) + dx * .06 * s], [dx * (R + .02) - dz * .1 * s, y + .06, dz * (R + .02) + dx * .1 * s], [dx * (R + .09) + dz * .05 * s, y + .04, dz * (R + .09) - dx * .05 * s], [dx * (R + .1) + dz * .06 * s, y - .13, dz * (R + .1) - dx * .06 * s]], .015, rope, 'canvas', { rings: 20, sides: 10 });
  }
  // One long rope, in through each brass eye and out round the timber.
  const EYES = 40; for (let i = 0; i < EYES; i++) { const a = i / EYES * PI * 2, m = (i + .5) / EYES * PI * 2, n = (i + 1) / EYES * PI * 2, at = (q: number, r: number, h: number): V3 => [cos(q) * r, h, sin(q) * r]; c.cord([at(a, 1.555, y + .035), at(lerp(a, m, .5), 1.78, y + .035), at(m, 1.95, y + .088), at(m, 2.09, y + .02), at(m, 2.04, y - .085), at(m, 1.93, y - .04), at(lerp(m, n, .5), 1.76, y + .005), at(n, 1.56, y + .012)], .013, rope, 'canvas', { rings: 30, sides: 8 }); }
  // The sail: long panels sewn side by side, sun-bleached, salt-stained and scuffed in the middle.
  const cloth = ink(0xe9dcbd), stain = ink(0xb39a6b), PANEL = .42, thread = ink(0x8a4a2e); bed.surface(150, 46, (u, v, p) => {
    const a = u * PI * 2, r = v * SAIL * (1 - .012 * (1 - abs(cos(a * EYES / 2))) * ramp(v, .9, 1)); p.set(cos(a) * r, 0, sin(a) * r); const pull = .007 * cos(a * EYES) * ramp(v, .72, 1); p.y = sag(p.x, p.z) + pull + .004 * noise(p.x * 5, 1, p.z * 5) + .005 * (abs((p.x / PANEL + 40.5) % 1 - .5) < .03 ? 1 : 0);
  }, (_, v, p) => { const seam = abs((p.x / PANEL + 40.5) % 1 - .5) < .035, tone = noise(floor(p.x / PANEL + 40.5) * 7.3, 1, 2); return cloth.clone().lerp(stain, .16 * tone + .4 * ramp(noise(p.x * 2.1, 4, p.z * 2.1), .55, .8) + .25 * ramp(v, .9, 1)).multiplyScalar((seam ? .8 : 1) * (.93 + .1 * noise(p.x * 30, 2, p.z * 30))).lerp(ink(0x8c8070), .35 * (1 - ramp(v, .05, .4)) * noise(p.x * 9, 3, p.z * 9)); }, 'canvas', true);
  bed.surface(150, 8, (u, v, p) => { const a = u * PI * 2, b = v * PI * 2, r = SAIL - .035 + .032 * cos(b); p.set(cos(a) * r, .642 + .007 * cos(a * EYES) + .012 * sin(b), sin(a) * r); }, u => cloth.clone().multiplyScalar(.82 + .08 * sin(u * 900)), 'canvas');
  for (let i = 0; i < EYES; i++) { const a = i / EYES * PI * 2; bed.place([cos(a) * 1.565, .65, sin(a) * 1.565]).turned([[.012, .004], [.018, .013], [.03, .011], [.035, .0]], ink(0xd9a441), 'brass', 18, 3); } bed.place();
  // Patches over the old wounds, each sewn on by somebody in a hurry.
  const PATCHES: readonly [x: number, z: number, w: number, d: number, turn: number, hue: number][] = [[-.86, -.5, .52, .4, .3, 0x6f8fb0], [.72, .82, .44, .5, -.35, 0xb5533c], [.98, -.42, .34, .3, .7, 0xd8b45a], [-.55, .98, .4, .28, -.1, 0x7d8f5a]];
  for (const [x, z, w, d, turn, hue] of PATCHES) {
    const cs = cos(turn), sn = sin(turn), to = (a: number, b: number): [number, number] => [x + a * cs - b * sn, z + a * sn + b * cs], base = ink(hue).lerp(cloth, .25);
    bed.surface(16, 14, (u, v, p) => { const a = (.5 - u) * w, b = (v - .5) * d, fray = .008 * noise(a * 40, 2, b * 40), [px, pz] = to(a + fray * Math.sign(a), b + fray * Math.sign(b)); p.set(px, sag(px, pz) + .009 - .006 * ramp(max(abs(u - .5), abs(v - .5)), .42, .5), pz); }, (u, v, p) => base.clone().multiplyScalar(.86 + .2 * noise(p.x * 22, 5, p.z * 22) - .1 * ramp(max(abs(u - .5), abs(v - .5)), .44, .5)), 'canvas', true);
    const nx = Math.round(w / .062), nz = Math.round(d / .062), stitch = (a: number, b: number, da: number, db: number): void => { const [ax, az] = to(a - da, b - db), [bx, bz] = to(a + da, b + db); bed.loft([[ax, sag(ax, az) + .002, az], [(ax + bx) / 2, sag((ax + bx) / 2, (az + bz) / 2) + .018, (az + bz) / 2], [bx, sag(bx, bz) + .002, bz]], [.0055, .0065, .0055], [.0055, .0065, .0055], thread, 'canvas', { rings: 6, sides: 6 }); };
    for (let i = 0; i < nx; i++) for (const e of [-1, 1]) stitch(((i + .5) / nx - .5) * w, e * (d / 2 - .008), .007 * (hash(i + hue) - .5) * 2, .028); for (let i = 0; i < nz; i++) for (const e of [-1, 1]) stitch(e * (w / 2 - .008), ((i + .5) / nz - .5) * d, .028, .007 * (hash(i + hue + 9) - .5) * 2);
  }
  // Seam stitching, and the sail's old racing number, mostly gone.
  for (let k = -3; k <= 3; k++) { const x = k * PANEL + PANEL * .0, half = Math.sqrt(max(0, (SAIL - .09) ** 2 - x * x)); for (const e of [-1, 1]) onSail(bed, [[x + e * .012, -half], [x + e * .012, half]], .005, (_, v) => sin(v * half * 330) > -.1 ? thread : ink(0xcdbd98), .0085); }
  const faded = (_: number, __: number, p: T.Vector3): T.Color => ink(0x2f5f8a).lerp(cloth, .22 + .62 * ramp(noise(p.x * 13, 7, p.z * 13), .35, .7)), arc = (x: number, z: number, r: number, from: number, to: number, tall = 1): [number, number][] => Array.from({ length: 18 }, (_, i) => { const a = lerp(from, to, i / 17); return [-x - cos(a) * r, -z + sin(a) * r * tall]; });
  onSail(bed, [...arc(-.32, -.14, .19, PI * .95, -.25 * PI), [.5, -.36], [.1, -.36]], .085, faded, .0095); onSail(bed, arc(.3, -.13, .15, .5 * PI, 2.5 * PI, 1.1), .08, faded, .0095); onSail(bed, arc(.3, .19, .18, .5 * PI, 2.5 * PI), .08, faded, .0095);
  return { solid: c.geometry(), bed: skyward(bed.geometry()) };
}

/** Basin and pedestal, carved from blocks that have stood out in the weather. The view stands a stone copy of the player on top, spitting. */
export function fountain(): Parts {
  const c = new Clay(), water = new Clay(), BLOCKS = 14, pale = ink(0xd2c9b8), mid = ink(0xa39b8d), dark = ink(0x6d675e), moss = ink(0x5d7330), mossLight = ink(0x8ba046), lichen = ink(0xd9cf9a);
  const joint = (u: number, n: number, off = 0): number => { const d = abs(((u * n + off) % 1 + 1) % 1 - .5); return Math.exp(-(((.5 - d) * PI * 2 * 1.4 / n) ** 2) / .00016); };
  const stone = (p: T.Vector3, crack: number, soak: number): T.Color => {
    const n = noise(p.x * 3, p.y * 3, p.z * 3), fine = noise(p.x * 19, p.y * 19, p.z * 19), out = pale.clone().lerp(mid, .75 * n + .35 * fine).lerp(dark, .4 * ramp(noise(p.x * 7 + 3, p.y * 2, p.z * 7), .55, .8)); out.lerp(lichen, .6 * ramp(noise(p.x * 8 + 20, p.y * 8, p.z * 8), .7, .76)); out.lerp(dark, .6 * crack);
    const green = ramp(noise(p.x * 2.6 + 4, p.y * 2.6, p.z * 2.6) + .45 * crack + .22 * (1 - ramp(p.y, 0, .22)), .72, .9); out.lerp(moss.clone().lerp(mossLight, fine), .9 * green); return out.multiplyScalar(1 - .5 * soak);
  };
  /** A ring of blocks. `edges` are the arrises that get knocked about. */
  const ring = (shape: readonly (readonly [r: number, y: number])[], blocks: number, edges: readonly (readonly [r: number, y: number])[], flutes: readonly [n: number, deep: number, from: number, to: number], soak: (p: T.Vector3, r: number) => number, around = 300, down = 96): void => {
    const curve = new T.CatmullRomCurve3(shape.map(([r, y]) => new T.Vector3(r, y, 0)), false, 'centripetal'), at = new T.Vector3();
    c.surface(around, down, (u, v, p) => {
      const a = u * PI * 2; curve.getPointAt(min(1, v), at); let r = at.x, y = at.y; const crack = joint(u, blocks, y > .55 ? 0 : .5); let bash = 0; for (const [er, ey] of edges) bash += Math.exp(-((r - er) ** 2 + (y - ey) ** 2) / .0011); const chip = min(1, bash) * ramp(noise(cos(a) * 6 + 2, y * 5, sin(a) * 6), .56, .74);
      r += flutes[1] * ramp(y, flutes[2], flutes[2] + .05) * (1 - ramp(y, flutes[3] - .05, flutes[3])) * abs(cos(a * flutes[0] / 2)) - .02 * crack - .034 * chip + .007 * (noise(cos(a) * 9, y * 9, sin(a) * 9) - .5); y -= (.014 * crack + .026 * chip) * ramp(y, .1, .2); p.set(cos(a) * r, y, sin(a) * r);
    }, (u, _, p) => stone(p, joint(u, blocks, p.y > .55 ? 0 : .5), soak(p, hypot(p.x, p.z))), 'stone');
  };
  const streak = (p: T.Vector3): number => { const a = Math.atan2(p.z, p.x); return ramp(noise(cos(a) * 8, p.y * .5, sin(a) * 8), .5, .72); };
  ring([[1.5, -.12], [1.52, .0], [1.52, .1], [1.5, .15], [1.42, .175], [1.35, .21], [1.29, .27], [1.3, .38], [1.37, .5], [1.46, .575], [1.53, .6], [1.545, .64], [1.545, .7], [1.52, .735], [1.44, .745], [1.34, .74], [1.3, .715], [1.275, .64], [1.25, .5], [1.2, .32], [1.1, .25], [.75, .24], [.3, .24]], BLOCKS, [[1.545, .72], [1.52, .14], [1.31, .735]], [32, .05, .26, .56],
    (p, r) => r < 1.33 ? 1 - ramp(p.y, .625, .66) : p.y < .58 && p.y > .2 ? .45 * streak(p) : .8 * ramp(noise(p.x * 4 + 8, 2, p.z * 4), .56, .66) * ramp(p.y, .7, .73));
  ring([[.44, .2], [.45, .32], [.43, .4], [.34, .45], [.285, .52], [.27, .7], [.285, .86], [.33, .91], [.36, .93], [.34, .955], [.43, .985], [.475, 1.01], [.48, 1.06], [.46, 1.085], [.3, 1.09], [.02, 1.09]], 6, [[.48, 1.07]], [16, .024, .47, .9], p => max(1 - ramp(p.y, .62, .68), .5 * streak(p)), 150, 70);
  // Wishes. Mostly small change, and one button.
  for (let i = 0; i < 34; i++) { const a = hash(i) * PI * 2, r = .52 + .58 * Math.sqrt(hash(i + 50)), silver = i % 5 === 2; c.place([cos(a) * r, .252 + .006 * hash(i + 4), sin(a) * r], [(hash(i + 7) - .5) * .5, 0, (hash(i + 9) - .5) * .5]).turned([[.001, .006], [.034, .006], [.037, .011], [.044, .011], [.046, .005], [.044, 0]], silver ? ink(0xd8dde2) : ink(0xe3ae3c), silver ? 'chrome' : 'gold', 22, 3); } c.place();
  water.surface(150, 60, (u, v, p) => { const a = u * PI * 2, r = v * 1.3; p.set(cos(a) * r, 0, sin(a) * r); const d = hypot(p.x, p.z + 1.02); p.y = .585 + .007 * noise(p.x * 5, 1, p.z * 5) + .011 * sin(d * 34) * Math.exp(-d * 2.6); }, (_, v, p) => { const d = hypot(p.x, p.z + 1.02), foam = Math.exp(-((d / .13) ** 2)); return ink(0x2f93a8).lerp(ink(0x9be6ee), .25 + .4 * v).lerp(ink(0xffffff), .8 * foam + .35 * ramp(sin(d * 34), .7, 1) * Math.exp(-d * 2.6)); }, 'gloss', true);
  return { solid: c.geometry(), water: skyward(water.geometry()) };
}

/** Where the fountain's water comes down, in front of the pedestal. */
export const SPLASH = { y: .585, z: 1.02 };
/** The arc of water, starting at the statue's mouth and leaning out along −z. Stretch it along z to spit further. */
export function jet(mouth: readonly [y: number, z: number]): T.BufferGeometry {
  const c = new Clay(), reach = SPLASH.z - mouth[1], drop = mouth[0] - SPLASH.y, rise = .16, peak = 1 / (1 + Math.sqrt((drop + rise) / rise)), end = 1.16;
  c.surface(22, 80, (u, v, p) => { const a = u * PI * 2, t = v * end, y = rise - rise * ((t - peak) / peak) ** 2, r = (.026 + .008 * sin(t * 31 + sin(a) * .9) * t + .016 * t * t) * (1 + .22 * noise(cos(a) * 2, t * 11, sin(a) * 2) * t) * (v < .02 ? .6 : 1); p.set(cos(a) * r, y + sin(a) * r * .8, -t * reach + sin(a) * r * .5); }, (_, v) => ink(0xbff0fa).lerp(ink(0xffffff), .3 + .6 * v * v), 'gloss');
  return c.geometry();
}

export function fireworkRack(): Parts {
  const c = new Clay(); for (const x of [-.85, .85]) for (const z of [-.28, .28]) beam(c, [x, .62, z], [.09, 1.24, .09], x + z); for (const z of [-.28, .28]) for (const y of [.42, 1.12]) beam(c, [0, y, z], [1.85, .1, .07], y + z); beam(c, [0, .24, 0], [1.75, .06, .5], 9);
  c.place([1.02, 0, -.12], [0, .3, 0]).turned([[0, 0], [.17, 0], [.17, 0], [.2, .36], [.21, .37], [.21, .39], [.18, .38], [.15, .05]], ink(0xd62839), 'steel', 48).ball([0, .3, 0], [.175, .05, .175], p => ink(0xb99b62).lerp(ink(0xe4cf9c), noise(p.x * 40, p.y * 40, p.z * 40)), 'sand', 40).cord([[.2, .36, 0], [.17, .5, .0], [0, .57, 0], [-.17, .5, 0], [-.2, .36, 0]], .009, ink(0xb4bac2), 'steel', { rings: 40, sides: 10 }).place();
  return { solid: c.geometry() };
}

/** Paper lanterns on strings over the drive. `lamps` glow; each is a hue. */
export function lanterns(top: number): Parts {
  const c = new Clay(), lamps = new Clay(), hues = [0xff5d5d, 0xffb02e, 0x7be495, 0x59c3ff, 0xc77dff, 0xff8fd0].map(ink);
  for (let row = 0; row < 3; row++) { const z = -8.9 + row * 2.3, y = top + 3.7 + row * .12, at = (t: number): V3 => [lerp(-2.5, 2.5, t), y - 2.0 * t * (1 - t), z]; c.cord(Array.from({ length: 9 }, (_, i) => at(i / 8)), .013, ink(0x2c2a35), 'rubber', { sides: 6, rings: 30 });
    for (let i = 0; i < 6; i++) { const [x, h, d] = at((i + .5) / 6), r = .15 + .04 * hash(i + row * 6), tint = hues[(i + row * 2) % 6]!, tall = i % 2 ? 1.35 : .95, low = h - .1 - r * tall; c.cord([[x, h, d], [x, low + r * tall, d]], .006, ink(0x2c2a35), 'rubber', { sides: 5 });
      lamps.surface(40, 26, (u, v, p) => { const a = u * PI * 2, b = lerp(.35, PI - .35, v), rib = 1 - .035 * abs(sin(v * PI * 9)); p.set(x + cos(a) * sin(b) * r * rib, low + cos(b) * r * tall, d + sin(a) * sin(b) * r * rib); }, (_, v) => tint.clone().lerp(ink(0xfff6d8), .55 * sin(v * PI) ** 2).multiplyScalar(.8 + .2 * abs(sin(v * PI * 9))), 'petal');
      for (const k of [-1, 1]) c.place([x, low + k * r * tall * .93, d]).turned([[r * .38, -.018], [r * .4, 0], [r * .38, .018]], ink(0x3b2a20), 'gloss', 24).place(); for (let t = 0; t < 5; t++) c.cord([[x + (t - 2) * .012, low - r * tall * .93, d], [x + (t - 2) * .018, low - r * tall * .93 - .16, d]], .005, tint, 'satin', { sides: 5, rings: 5 }); } }
  return { solid: c.geometry(), lamps: lamps.geometry() };
}

/** Five flamingos. One is wearing dark glasses and an earpiece. */
export function flamingos(ground: (x: number, z: number) => number): Parts {
  const c = new Clay(), pink = ink(0xff7eb0), hot = ink(0xf0457f), pale = ink(0xffc4da), black = ink(0x1b181d);
  for (let i = 0; i < 5; i++) {
    const x = (i % 2 ? .75 : -.55) + .3 * hash(i), z = (i - 2) * .95, s = .95 + .22 * hash(i + 4), peck = i === 1 || i === 4; c.place([x, ground(x, z), z], [0, hash(i + 9) * 1.6 - 2.2, 0], s);
    for (const k of [-1, 1]) c.cord([[k * .05, -.1, .02], [k * .05, .42, .02], [k * .06, .8, 0]], .012, ink(0x8f8a92), 'steel', { sides: 8, rings: 12 });
    c.loft([[0, .84, .42], [0, .92, .24], [0, .95, 0], [0, 1.0, -.2], [0, 1.08, -.26]], [.02, .14, .19, .13, .07], [.02, .12, .18, .13, .07], (t, a) => pink.clone().lerp(hot, .5 * (1 - t)).lerp(pale, .3 * max(0, sin(a))), 'plastic', { rings: 34, sides: 26 });
    for (const k of [-1, 1]) for (let f = 0; f < 3; f++) c.surface(22, 14, (u, v, p) => { const a = u * PI * 2, w = sin(v * PI) ** .7 * (.105 - .018 * f); p.set(k * (.165 + .025 * f + .02 * max(0, cos(a) * k)), .97 - f * .05 + sin(a) * w - .05 * v, -.14 + v * (.42 + f * .05)); }, (_, v) => pink.clone().lerp(hot, .25 + .4 * v), 'plastic');
    const neck: V3[] = peck ? [[0, 1.06, -.22], [0, 1.24, -.36], [0, 1.1, -.55], [0, .72, -.58], [0, .5, -.6]] : [[0, 1.05, -.22], [0, 1.16, -.36], [0, 1.34, -.28], [0, 1.56, -.2], [0, 1.7, -.3], [0, 1.66, -.4]], h = neck.at(-1)!, d = peck ? -.12 : 0;
    c.loft(neck, [.07, .055, .045, .042, .045], [.07, .055, .045, .042, .045], pink, 'plastic', { rings: 46, sides: 18 }).ball([0, h[1], h[2]], [.065, .068, .085], pink, 'plastic', 26);
    c.loft([[0, h[1] - .01, h[2] - .06], [0, h[1] - .03 + d, h[2] - .15 - d * .5], [0, h[1] - .12 + d, h[2] - .18]], [.034, .032, .008], [.036, .034, .008], t => t > .55 ? black : ink(0xfff0e0), 'plastic', { rings: 20, sides: 16 });
    for (const k of [-1, 1]) c.ball([k * .055, h[1] + .018, h[2] - .03], [.014, .018, .018], ink(0xfff6c9), 'gloss', 14).ball([k * .064, h[1] + .018, h[2] - .034], [.008, .01, .01], black, 'eye', 12);
    if (i === 2) { for (const k of [-1, 1]) c.block([k * .066, h[1] + .02, h[2] - .035], [.018, .055, .085], .008, black, 'gloss', { steps: 3 }); c.cord([[.07, h[1], h[2] + .03], [.085, h[1] - .08, h[2] + .06], [.07, h[1] - .14, h[2] + .1], [.08, h[1] - .22, h[2] + .08]], .006, ink(0xe9e5dc), 'plastic', { sides: 6 }); c.block([0, h[1] + .012, h[2] - .083], [.05, .012, .012], .004, black, 'gloss'); }
  } c.place();
  return { solid: c.geometry() };
}
export function giantDuck(): Parts { const c = new Clay(); duck(c, 1.32, true); return { solid: c.geometry() }; }

export const TILES = 6;
/** The floor's frame. Its tiles are drawn on their own so each can light up. */
export function discoFloor(): Parts {
  const c = new Clay(), tile = new Clay(), ball = new Clay(), w = 3.9; for (const s of [-1, 1]) { c.block([s * w / 2, .07, 0], [.16, .2, w + .16], .035, ink(0xffffff), 'chrome', { steps: 3 }).block([0, .07, s * w / 2], [w + .16, .2, .16], .035, ink(0xffffff), 'chrome', { steps: 3 }); } c.block([0, .03, 0], [w, .08, w], .01, ink(0x18141f), 'rubber');
  tile.block([0, 0, 0], [w / TILES - .05, .06, w / TILES - .05], .018, ink(0xffffff), 'glow', { steps: 2 });
  for (const x of [-1, 1]) c.cord([[x * 2.02, 0, 2.02], [x * 2.02, 2.4, 2.02], [x * 1.4, 3.05, 1.4], [0, 3.25, 0]], .045, ink(0xffffff), 'chrome', { rings: 60 }); c.cord([[0, 3.25, 0], [0, 2.95, 0]], .012, ink(0xffffff), 'chrome');
  // A real mirror ball: flat little facets, each with its own tilt.
  const n = 15; for (let j = 0; j < n; j++) { const b = (j + .5) / n * PI, count = max(4, Math.round(sin(b) * 30)); for (let i = 0; i < count; i++) { const a = i / count * PI * 2, h = PI / n * .46, g = PI / count * .92, tilt = (hash(i * 7 + j * 31) - .5) * .05; ball.surface(1, 1, (u, v, p) => { const bb = b + (v - .5) * 2 * h, aa = a + (u - .5) * 2 * g; p.set(sin(bb) * cos(aa), cos(bb), sin(bb) * sin(aa)).multiplyScalar(.36 + tilt * (u - .5)); }, () => ink(0xffffff).multiplyScalar(.8 + .4 * hash(i + j * 17)), 'chrome', true); } } ball.ball([0, 0, 0], [.35, .35, .35], ink(0x2a2730), 'steel', 24);
  return { solid: c.geometry(), tile: tile.geometry(), ball: ball.geometry() };
}
/** Marble under the statue. */
export function plinth(): Parts {
  const c = new Clay(), marble = (p: T.Vector3): T.Color => ink(0xf5f1ea).lerp(ink(0x9d97a5), .8 * ramp(abs(noise(p.x * 1.6 + 2 * noise(p.x * 2, p.y * 2, p.z * 2), p.y * 1.9, p.z * 1.6) - .5), .05, 0));
  for (const [y, h, w] of [[.09, .18, 1.8], [.25, .14, 1.62], [.66, .7, 1.4], [1.06, .1, 1.56], [1.14, .08, 1.68]] as const) c.block([0, y, 0], [w, h, w], .03, marble, 'gloss', { steps: 3, fill: 10 });
  c.block([0, .66, -.71], [.9, .4, .04], .015, ink(0xe0ae45), 'brass', { steps: 2 });
  return { solid: c.geometry() };
}
