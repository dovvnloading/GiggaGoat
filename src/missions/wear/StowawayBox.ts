import * as T from 'three';
import { Clay, noise, type V3 } from '../Clay';
import { livingMaterial } from '../finish';
import { barrel } from './HeroCape';
import { ink, mixed, part, rope, sheet, type Wearer } from './kit';

const { smoothstep, lerp } = T.MathUtils;
const { sin, cos, PI, max, min, abs, hypot } = Math, TAU = PI * 2;

/** Width, height and depth of the parcel, and where the middle of its floor goes. */
interface Fit { size: V3; at: V3; hole: number; cat: number }
const FITS: Record<Wearer, Fit> = {
  goat: { size: [.44, .31, .4], at: [0, -.012, .22], hole: .062, cat: 1 },
  roman: { size: [.35, .34, .23], at: [0, -.17, .135], hole: .055, cat: .8 },
};
const CARD = ink(0xb98a52), PALE = ink(0xdcb680), SHADE = ink(0x7d5830), RED = ink(0xb8231c), TAPE = ink(0xd9b06a), TAPE2 = ink(0xa87a3a), HEMP = ink(0xd2b176), HEMP2 = ink(0x8a6636), DARK = ink(0x120c0a);

/** Printed cardboard: fine flutes under the paper, scuffs, and pale worn edges. `edge` is how far the nearest corner is. */
const card = (x: number, y: number, edge: number, seed: number): T.Color => {
  const flute = .5 + .5 * sin(x * 520), grain = noise(x * 34 + seed, y * 34, seed), stain = smoothstep(noise(x * 9 - seed, y * 9, 3), .52, .8);
  return mixed(mixed(mixed(CARD, SHADE, .08 * flute + .22 * grain + .3 * stain), PALE, .8 * (1 - smoothstep(edge, .004, .026)) * smoothstep(grain, .3, .62)), SHADE, .16 * (1 - smoothstep(y, 0, .09)));
};
/** One side of the box, standing on y = 0 and facing +z, with round holes cut through it. */
function wall(c: Clay, w: number, h: number, hole: { x: number; y: number; r: number } | undefined, seed: number): void {
  const edge = (x: number, y: number): number => min(w / 2 - abs(x), y, h - y), warp = (x: number, y: number): number => .006 * sin(x / w * PI * 1.6 + seed) * sin(y / h * PI) - .003 * noise(x * 14, y * 14, seed);
  if (!hole) { sheet(c, 44, 34, (u, v, out) => { const x = (u - .5) * w, y = (1 - v) * h; out.set(x, y, warp(x, y)); }, .009, (u, v) => { const x = (u - .5) * w, y = (1 - v) * h; return card(x, y, edge(x, y), seed); }, 'plaster', { soft: .02 }); return; }
  const rim = (u: number): [number, number] => { const s = u * 4 % 4, side = Math.floor(s), t = s - side - .5; return side === 0 ? [w / 2, h / 2 + t * h] : side === 1 ? [-t * w, h] : side === 2 ? [-w / 2, h / 2 - t * h] : [t * w, 0]; };
  const spot = (u: number, v: number): [number, number] => { const [x, y] = rim(((u % 1) + 1) % 1), dx = x - hole.x, dy = y - hole.y, l = hypot(dx, dy), ragged = hole.r * (1 + .05 * sin(u * 44) * sin(u * 101)), t = v ** 1.25; return [hole.x + dx * lerp(ragged / l, 1, t), hole.y + dy * lerp(ragged / l, 1, t)]; };
  sheet(c, 128, 22, (u, v, out) => { const [x, y] = spot(u, v); out.set(x, y, warp(x, y) + .006 * (1 - smoothstep(hypot(x - hole.x, y - hole.y) - hole.r, 0, .02))); }, .009, (u, v) => { const [x, y] = spot(u, v); return mixed(card(x, y, edge(x, y), seed), PALE, .85 * (1 - smoothstep(hypot(x - hole.x, y - hole.y) - hole.r, .001, .009))); }, 'plaster', { ring: true, soft: .03 });
}
const STROKES: Record<string, readonly (readonly (readonly [number, number])[])[]> = {
  F: [[[0, 0], [0, 1]], [[0, 1], [.56, 1]], [[0, .54], [.44, .54]]], R: [[[0, 0], [0, 1]], [[0, 1], [.36, .98], [.54, .8], [.38, .56], [0, .53]], [[.26, .52], [.58, 0]]], A: [[[0, 0], [.31, 1]], [[.31, 1], [.62, 0]], [[.13, .34], [.49, .34]]],
  G: [[[.56, .82], [.32, 1], [.04, .78], [0, .5], [.06, .2], [.32, 0], [.56, .16], [.56, .44], [.34, .44]]], I: [[[.08, 0], [.08, 1]]], L: [[[0, 1], [0, 0]], [[0, 0], [.5, 0]]], E: [[[0, 0], [0, 1]], [[0, 1], [.54, 1]], [[0, .53], [.42, .53]], [[0, 0], [.54, 0]]],
};
const WIDE: Record<string, number> = { I: .16, L: .5, G: .58, A: .62, R: .58 };
/** Ink pressed on with a rubber stamp: a flat raised line, thin where the stamp missed. */
function stamp(c: Clay, lines: readonly (readonly (readonly [number, number])[])[], put: (x: number, y: number) => V3, thick: number, seed: number): void {
  for (const line of lines) c.loft(line.map(([x, y]) => put(x, y)), [thick, thick], [.0011, .0011], (t, _, p) => mixed(RED, CARD, .75 * smoothstep(noise(p.x * 130 + seed, p.y * 130, p.z * 130), .58, .78)), 'matte', { rings: line.length * 6, sides: 8, side: [.02, .03, 1], caps: [.03, .03] });
}
function word(c: Clay, text: string, x: number, y: number, tall: number, tilt: number, z: number): void {
  const gap = .2, total = [...text].reduce((n, l) => n + (WIDE[l] ?? .56) + gap, -gap); let at = -total / 2;
  const put = (a: number, b: number): V3 => { const q = a * tall, r = (b - .5) * tall; return [x + q * cos(tilt) - r * sin(tilt), y + q * sin(tilt) + r * cos(tilt), z]; };
  for (const l of text) { const from = at; stamp(c, STROKES[l] ?? [], (a, b) => put(from + a, b), tall * .14, at * 9); at += (WIDE[l] ?? .56) + gap; }
  const w = total / 2 + .34, h = .5 + .34; stamp(c, [[[-w, -h], [w, -h]], [[w, -h], [w, h]], [[w, h], [-w, h]], [[-w, h], [-w, -h]]], (a, b) => put(a, b + .5), tall * .1, 5);
}
/** Two arrows over a line: this way up. */
const upright = (c: Clay, x: number, y: number, s: number, z: number): void => { const put = (a: number, b: number): V3 => [x + a * s, y + b * s, z]; for (const o of [-.4, .4]) stamp(c, [[[o, -.4], [o, .55]], [[o - .26, .24], [o, .6]], [[o + .26, .24], [o, .6]]], put, s * .15, o); stamp(c, [[[-.85, -.62], [.85, -.62]]], put, s * .14, 2); };

/** Short thick fur: the skin is combed into tufts, so the edge of it is never a clean curve. */
const fluff = (at: V3, size: V3, tint: (p: T.Vector3) => T.Color, c: Clay, detail: number, depth = .13): unknown => c.ball(at, size, tint, 'wool', detail, (x, y, z) => {
  const a = Math.atan2(x, z), lock = abs(sin(a * 19 + 5 * noise(x * 4, y * 9, z * 4))) * abs(sin(y * 21 + a * 3 + 4 * noise(x * 7, y * 7, z * 7))); return 1 + depth * (lock - .4) + .05 * noise(x * 16, y * 16, z * 16);
});
const FUR = ink(0xe8944a), FUR2 = ink(0xb9612a), CREAM = ink(0xfff1dc), PINK = ink(0xf08a94);
const stripes = (p: T.Vector3): T.Color => { const s = smoothstep(sin(p.y * 105 + 9 * abs(p.x) * 14 + 3 * noise(p.x * 40, p.y * 40, p.z * 40)), .25, .85), face = smoothstep(p.z, .03, .075) * smoothstep(.02 - p.y, -.01, .03); return mixed(mixed(FUR, FUR2, .75 * s), CREAM, max(face, .15 * noise(p.x * 60, p.y * 60, p.z * 60))); };
/** The stowaway: a very round ginger kitten who faces +z. The origin is under the chin. */
function kitten(material: T.Material): T.Group {
  const head = new T.Group(), c = new Clay(), at: V3 = [0, .062, 0]; head.name = 'face';
  fluff(at, [.088, .074, .074], stripes, c, 116, .085); fluff([0, -.02, -.012], [.062, .07, .055], p => mixed(stripes(p), CREAM, smoothstep(p.z, 0, .04)), c, 56);
  for (const s of [-1, 1]) {
    // Cheek ruffs, muzzle, ears with pink insides and a tuft.
    fluff([s * .058, .04, .022], [.036, .03, .034], p => mixed(FUR, CREAM, .55 + .4 * smoothstep(p.z, .02, .05)), c, 40, .2);
    fluff([s * .017, .041, .07], [.022, .017, .018], () => CREAM, c, 30, .06);
    const ear = (r: number, lift: number, tint: T.Color, finish: 'wool' | 'matte'): void => { c.loft([[s * .05, .108, -.006 + lift], [s * .062, .142, -.004 + lift], [s * .074, .176, .004 + lift]], [.032 * r, .024 * r, .003], [.012 * r, .009 * r, .003], tint, finish, { rings: 18, sides: 20, caps: [0, .05] }); };
    ear(1, 0, FUR, 'wool'); ear(.7, .0068, PINK, 'matte');
    for (let i = 0; i < 4; i++) c.loft([[s * (.046 + i * .006), .112, .008], [s * (.05 + i * .006), .13 + .004 * i, .015]], [.004, .0008], [.004, .0008], CREAM, 'wool', { rings: 6, sides: 6 });
    // Eyes: wet, green and enormous, with a slit and a catchlight.
    c.ball([s * .035, .073, .054], [.0235, .026, .021], p => { const x = p.x - s * .035, y = p.y - .075, r = hypot(x, y); return r > .0195 ? ink(0x2b1610) : hypot(x / .0065, y / .015) < 1 ? ink(0x070506) : mixed(ink(0xbdf25c), ink(0x3d9a3a), smoothstep(r, .004, .015)); }, 'eye', 40);
    c.ball([s * .035 - .007, .084, .0738], [.005, .006, .0024], ink(0xffffff), 'glow', 12);
    for (let i = 0; i < 4; i++) c.loft([[s * .024, .04 - i * .0035, .083], [s * .06, .043 - i * .009, .092], [s * .108, .036 - i * .017, .08]], [.0009, .0007, .0002], [.0009, .0007, .0002], CREAM, 'plastic', { rings: 10, sides: 5 });
  }
  c.ball([0, .053, .087], [.0078, .0055, .005], PINK, 'gloss', 18, (x, y) => 1 - .25 * max(0, -y) * abs(x) * 2); c.cord([[-.012, .036, .087], [-.005, .032, .09], [0, .038, .0895], [.005, .032, .09], [.012, .036, .087]], .0013, ink(0x6a2f22), 'matte', { rings: 20, sides: 6 });
  head.add(part('kitten', c, material)); return head;
}
/** One furry paw hooked over the edge, toes to +z. */
const paw = (c: Clay): void => { fluff([0, 0, 0], [.024, .02, .028], () => CREAM, c, 34, .1); c.loft([[0, -.004, -.01], [0, -.03, -.03], [0, -.08, -.036]], [.018, .02, .022], [.018, .02, .022], p => mixed(CREAM, FUR, smoothstep(p, .25, .5)), 'wool', { rings: 18, sides: 20, bump: (t, a) => 1 + .07 * sin(a * 7 + t * 21) }); for (const x of [-1, 0, 1]) fluff([x * .0125, -.002, .021], [.0095, .0105, .011], () => CREAM, c, 18, .05); };

/** The Stowaway Box: a battered parcel on rope straps, with somebody in it. */
export const makeStowawayBox = (wearer: Wearer): T.Group => Clay.at(.76, () => make(wearer));
function make(wearer: Wearer): T.Group {
  const { size: [w, h, d], at, hole, cat } = FITS[wearer], goat = wearer === 'goat', material = livingMaterial(), piece = new T.Group(), box = new T.Group(), c = new Clay(), peep = { x: 0, y: h * .47, r: hole };
  piece.name = 'stowaway-box'; box.name = 'box'; box.position.set(...at); piece.add(box);
  // In a car it sits on top of the seat's back instead of going through it.
  box.userData['lift'] = goat ? 0 : .31;
  const out = .005, sides: [V3, number, number, typeof peep | undefined][] = [[[0, 0, d / 2], 0, w, peep], [[0, 0, -d / 2], PI, w, undefined], [[w / 2, 0, 0], PI / 2, d, { x: 0, y: h * .72, r: .017 }], [[-w / 2, 0, 0], -PI / 2, d, { x: 0, y: h * .72, r: .017 }]];
  sides.forEach(([p, turn, wide, cut], i) => { c.place(p, [0, turn, 0]); wall(c, wide, h, cut, i * 2.3 + 1); });
  // Floor, and soft crushed corners where the sides meet.
  c.place([0, .006, 0]).block([0, 0, 0], [w, .01, d], .004, p => card(p.x, p.z, .1, 7), 'plaster', { steps: 1, fill: 8 }).place();
  const crush = (t: number, a: number): number => 1 + .25 * noise(t * 9, a, w * 9) - .12;
  for (const x of [-1, 1]) for (const z of [-1, 1]) c.loft([[x * w / 2, .003, z * d / 2], [x * w / 2 * .994, h * .5, z * d / 2 * .994], [x * w / 2, h - .001, z * d / 2]], [.0095, .0075, .0095], [.0095, .0075, .0095], (t, a, p) => mixed(card(p.x + p.z, p.y, .004, x + z), PALE, .35), 'plaster', { rings: 30, sides: 14, bump: crush });
  for (const [a, b] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]] as const) c.loft([[a[0] * w / 2, .004, a[1] * d / 2], [(a[0] + b[0]) * w / 4, .004, (a[1] + b[1]) * d / 4], [b[0] * w / 2, .004, b[1] * d / 2]], [.0085, .007, .0085], [.0085, .007, .0085], (t, _, p) => mixed(card(p.x + p.z, t * w, .004, 3), SHADE, .2), 'plaster', { rings: 26, sides: 12, side: [.03, 1, .02], bump: crush });
  // Parcel tape down the front and back, wrinkled and lifting at one end. The print.
  const strip = (side: number): void => sheet(c, 12, 30, (u, v, p) => { const y = h * (1 - .3 * v); p.set((u - .5) * .052 + .004 * sin(v * 5), y, side * (d / 2 + .0075 + .0012 * sin(v * 41 + u * 9) + .012 * smoothstep(v, .86, 1) * u)); }, .0014, (u, v) => mixed(TAPE, TAPE2, .35 + .4 * noise(u * 5, v * 22, side)), 'vinyl', { soft: .05 });
  strip(-1); if (!goat) strip(1);
  c.place([0, 0, d / 2 + .0055]); word(c, 'FRAGILE', goat ? .012 : 0, h * .16, h * .115, .05, .001); upright(c, -w * .33, h * .72, h * .13, .001); upright(c, w * .33, h * .72, h * .13, .001);
  for (const s of [-1, 1]) { c.place([s * (w / 2 + .0055), 0, 0], [0, s * PI / 2, 0]); word(c, 'FRAGILE', 0, h * .42, h * (goat ? .11 : .075), -.08 * s, .001); }
  if (goat) { c.place([0, 0, -d / 2 - .0055], [0, PI, 0]); word(c, 'FRAGILE', 0, h * .4, h * .15, -.06, .001); }
  c.place(); box.add(part('card', c, material));
  // The dark inside, with a pair of eyes in it.
  const gloom = new Clay(); gloom.surface(40, 6, (u, v, p) => { const a = u * TAU, r = hole * 1.7 * v; p.set(cos(a) * r, h * .47 + sin(a) * r, d / 2 - .035 - .02 * (1 - v)); }, () => DARK, 'matte'); box.add(part('gloom', gloom, material, [0, 0, 0], false));
  const look = new T.Group(); look.name = 'peek'; look.position.set(0, h * .47, d / 2 - .03); const e = new Clay();
  for (const s of [-1, 1]) e.ball([s * hole * .43, 0, 0], [hole * .3, hole * .33, .01], p => { const x = (p.x - s * hole * .43) / hole, y = p.y / hole; return hypot(x / .075, y / .24) < 1 ? DARK : mixed(ink(0xd8ff7a), ink(0x52c04a), smoothstep(hypot(x, y), .1, .3)); }, 'glow', 34);
  look.add(part('eyes', e, material, [0, 0, 0], false)); box.add(look);
  // Two flaps that meet in the middle, each hinged along its own side.
  for (const s of [-1, 1]) {
    const hinge = new T.Group(), f = new Clay(); hinge.name = s < 0 ? 'flap-left' : 'flap-right'; hinge.position.set(s * w / 2, h + .004, 0); const deep = d * .985, wide = w / 2 - .002;
    sheet(f, 34, 34, (u, v, p) => { const x = -s * v * wide, z = (u - .5) * deep; p.set(x, .006 * sin(v * 2.6) + .007 * sin(u * 5 + s) * v * v + .012 * v ** 6 * abs(2 * u - 1) ** 5, z); }, .008, (u, v) => card((u - .5) * deep, v * wide, min(u, 1 - u, (1 - v) * 1.2) * wide, s + 9), 'plaster', { soft: .025 });
    if (s > 0) sheet(f, 14, 40, (u, v, p) => { const x = -(wide - .03 + .056 * u), z = (v - .5) * deep; p.set(x, .0085 + .006 * sin((wide - .03) / wide * 2.6) + .0016 * sin(v * 38 + u * 7) + .004 * sin(v * 5), z); }, .0014, (u, v) => mixed(TAPE, TAPE2, .3 + .5 * noise(u * 5, v * 24, 2)), 'vinyl', { soft: .04 });
    hinge.add(part('card ' + hinge.name, f, material)); box.add(hinge);
  }
  // Who is in there.
  const inside = new T.Group(); inside.name = 'cat'; inside.position.set(0, h - .235, 0); inside.scale.setScalar(cat); inside.add(kitten(material)); box.add(inside);
  const p = new Clay(); paw(p); const g = part('paw', p, material); for (const s of [-1, 1]) { const m = s < 0 ? g : g.clone(); m.name = s < 0 ? 'paw-left' : 'paw-right'; m.position.set(s * .062 * cat, h, d / 2 - .012); m.scale.setScalar(cat); box.add(m); }
  piece.add(part('straps', goat ? goatStraps(at, w, h) : romanStraps(at, w, h, d), material)); return piece;
}
const twist = (t: number, a: number): T.Color => mixed(HEMP, HEMP2, .55 * abs(sin(1.5 * a + t * 170)) ** 3 + .2 * noise(t * 60, a, 1));
const knot = (c: Clay, p: V3, r: number, side: V3): void => { const n = new T.Vector3(...side), a = new T.Vector3(0, 1, 0), b = new T.Vector3().crossVectors(n, a).normalize(); for (let i = 0; i < 2; i++) { const o = new T.Vector3(...p).addScaledVector(n, r * (.3 + .5 * i)); rope(c, Array.from({ length: 13 }, (_, j): V3 => { const t = j / 12 * TAU, q = o.clone().addScaledVector(a, cos(t) * r * (i ? .8 : 1)).addScaledVector(b, sin(t) * r).addScaledVector(n, .3 * r * sin(t * 2)); return [q.x, q.y, q.z]; }), r * .55, twist, 'canvas', 9, true); } c.loft([p, [p[0] + side[0] * r + .004, p[1] - r * 2.4, p[2] + side[2] * r + r * .4], [p[0] + side[0] * r * .7, p[1] - r * 4.2, p[2] + side[2] * r * .7 + r]], [r * .5, r * .5, r * .75], [r * .5, r * .5, r * .75], twist, 'canvas', { rings: 18, sides: 10 }); };
/** Two ropes round the barrel, tied to the box, over a folded blanket. */
function goatStraps(at: V3, w: number, h: number): Clay {
  const c = new Clay(), plum = ink(0x6a3fb0), gold = ink(0xffc541), z0 = at[2] - .2, z1 = at[2] + .2;
  for (const z of [z0 + .07, z1 - .07]) {
    const round: V3[] = Array.from({ length: 27 }, (_, i) => { const a = lerp(.98, TAU - .98, i / 26), b = a > PI ? a - TAU : a, r = barrel(b, z) + .013; return [sin(b) * r, -.3 + cos(b) * r, z + .01 * sin(a * 2)]; });
    const s = w / 2 + .018, y = at[1] + h * .34; rope(c, [[s, y, z], [s + .002, at[1] + .06, z], ...round, [-s - .002, at[1] + .06, z], [-s, y, z]], .0125, twist, 'canvas', 66); knot(c, [s - .004, y, z], .02, [1, 0, 0]); knot(c, [-s + .004, y, z], .02, [-1, 0, 0]);
  }
  sheet(c, 60, 44, (u, v, p) => { const a = lerp(-1.02, 1.02, u), z = lerp(z0 - .035, z1 + .035, v), r = barrel(a, z) + .012 + .003 * sin(u * 40) * abs(2 * u - 1); p.set(sin(a) * r, -.3 + cos(a) * r, z); }, .012, (u, v) => { const e = min(min(u, 1 - u) * .6, min(v, 1 - v) * .47); return e < .02 || (e > .034 && e < .041) ? gold : mixed(plum, ink(0x3c2170), .5 * noise(u * 50, v * 50, 1)); }, 'felt', { soft: .03 });
  return c;
}
/** Up from the top of the box, over each shoulder, down the chest and back under the arm. */
function romanStraps(at: V3, w: number, h: number, d: number): Clay {
  const c = new Clay();
  for (const s of [-1, 1]) {
    const path: V3[] = [[s * .1, at[1] + h * .82, at[2] - d / 2 - .008], [s * .108, .27, .035], [s * .114, .355, -.02], [s * .117, .39, -.075], [s * .118, .368, -.145], [s * .118, .29, -.21], [s * .12, .17, -.262], [s * .124, .03, -.297], [s * .136, -.1, -.292], [s * .168, -.19, -.235], [s * .198, -.225, -.14], [s * .185, -.2, -.05], [s * .15, -.155, .0], [s * (w / 2 - .03), at[1] + .05, at[2] - d / 2 - .006]];
    rope(c, path, .0125, twist, 'canvas', 74); knot(c, [s * .118, .1, -.29], .017, [0, 0, -1]);
  }
  rope(c, [[-.12, .1, -.292], [-.06, .088, -.3], [0, .084, -.302], [.06, .088, -.3], [.12, .1, -.292]], .009, twist, 'canvas', 22); return c;
}
