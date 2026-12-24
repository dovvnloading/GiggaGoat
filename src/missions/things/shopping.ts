import * as T from 'three';
import { bell, noise, type Clay } from '../Clay';
import { PI, TAU, abs, cos, damp, floor, hopHome, hypot, ink, lerp, max, min, mix, roll, rough, sin, smoothstep, type Kit, type ThingFrame, type ThingView } from './kit';

const cream = ink(0xfff6dc), stalkBrown = ink(0x6a4a28), leafDark = ink(0x2f7a2c), leafLight = ink(0x9bd65a);

function cheese(c: Clay): void {
  const rind = ink(0xd9542a), paste = ink(0xffcf4d), deep = ink(0xd9952a), holes = Array.from({ length: 13 }, (_, i) => new T.Vector3(-.25 + .5 * roll(i), .03 + .24 * roll(i + 20), -.17 + .34 * roll(i + 40))), size = holes.map((_, i) => .028 + .035 * roll(i + 60));
  const wedge = (p: T.Vector3): void => { p.z *= lerp(1, .12, (p.x + .3) / .6); p.x += .02 * bell(p.y - .15, .1) * (p.x > .2 ? 1 : 0); };
  c.block([0, .15, 0], [.6, .3, .46], .018, p => { let hole = 0; holes.forEach((h, i) => { hole = max(hole, 1 - smoothstep(p.distanceTo(h), size[i]! * .7, size[i]!)); }); return mix(mix(paste, cream, .25 * rough(p, 6)), p.x < -.285 ? rind : deep, p.x < -.285 ? 1 : hole); }, 'icing',
    { fill: 26, bend: p => { wedge(p); for (let i = 0; i < holes.length; i++) { const h = holes[i]!, s = size[i]!, d = hypot(p.x - h.x, p.y - h.y, p.z - Math.sign(p.z || 1) * abs(p.z)); if (d < s && abs(p.z) > .03) p.z -= Math.sign(p.z) * .8 * Math.sqrt(s * s - d * d); } } });
}
function apple(c: Clay): void {
  const red = ink(0xc81e2e), warm = ink(0xf2b13a), green = ink(0xb5cf4a);
  c.surface(56, 44, (u, v, out) => { const a = u * TAU, b = v * PI, five = 1 + .035 * cos(a * 5) * smoothstep(b, 1.6, 3), r = .21 * sin(b) ** .8 * five * (1.03 - .1 * smoothstep(b, 1.4, 3)); out.set(cos(a) * r, .205 + cos(b) * .2 - .1 * (1 - smoothstep(r, 0, .1)) * (b < 1 ? 1 : -.7), sin(a) * r); },
    (_, __, p) => { const a = Math.atan2(p.z, p.x), streak = noise(cos(a) * 22, p.y * 2.5, sin(a) * 22); return mix(mix(red, warm, smoothstep(streak, .5, .85) * .7 + .4 * smoothstep(sin(a + 1), .3, 1)), green, 1 - smoothstep(hypot(p.x, p.z), .02, .09)); }, 'fruit');
  c.cord([[0, .3, 0], [.01, .37, 0], [.04, .43, .01]], .009, stalkBrown, 'bark'); blade(c, [.02, .38, 0], .16, 1.2);
}
/** A single leaf with a crease down the middle. */
function blade(c: Clay, at: readonly [number, number, number], long: number, spin: number): void {
  c.place([...at], [.5, spin, 0]).surface(12, 18, (u, v, out) => { const s = u * 2 - 1; out.set(s * long * .32 * sin(min(1, v * .96 + .04) * PI) ** .8, abs(s) * long * .1 + .12 * long * sin(v * PI), v * long); }, (u, v) => mix(mix(leafDark, leafLight, .3 + .4 * v), cream, .4 * bell(u - .5, .03)), 'petal', true).place();
}
function baguette(c: Clay): void {
  const crust = ink(0xc47a2c), dark = ink(0x8a4716), crumb = ink(0xfbe2ae);
  c.loft([[-.5, .06, 0], [-.25, .085, .01], [0, .09, 0], [.25, .085, -.01], [.5, .06, 0]], [.05, .095, .1, .095, .05], [.045, .078, .085, .078, .045], (t, a, p) => {
    const cut = slash(t, a); return mix(mix(mix(crust, dark, .7 * smoothstep(rough(p, 13), .4, .8)), dark, .8 * slashEdge(t, a)), mix(crumb, crust, .25 + .5 * rough(p, 34)), cut); }, 'baked', { rings: 120, sides: 36, side: [0, 0, 1], caps: [.05, .05], bump: (t, a) => 1 + .1 * slash(t, a) - .06 * slashEdge(t, a) + .03 * noise(t * 30, cos(a) * 3, sin(a) * 3) });
}
const slashAt = (t: number, a: number): number => { const q = ((t * 5.4 + .42 * cos(a) + .05) % 1 + 1) % 1; return abs(q - .5); };
const topside = (a: number): number => smoothstep(-sin(a), -.1, .55), slash = (t: number, a: number): number => topside(a) * (1 - smoothstep(slashAt(t, a), .1, .17)) * (t > .1 && t < .9 ? 1 : 0), slashEdge = (t: number, a: number): number => topside(a) * bell(slashAt(t, a) - .2, .035);
function milk(c: Clay): void {
  c.turned([[0, .014], [.1, .014], [.112, .05], [.112, .36], [.108, .4], [.108, .4], [0, .402]], (_, __, p) => mix(cream, ink(0xfff0b8), smoothstep(p.y, .33, .38)), 'icing', 40);
  c.turned([[0, .61], [.052, .608], [.06, .598], [.062, .57], [.058, .566]], ink(0xd8dfe8), 'chrome', 40).turned([[.062, .582], [.068, .579], [.062, .573]], ink(0xe8385a), 'chrome', 40);
}
const bottleGlass = (c: Clay): void => { c.turned([[0, .004], [.11, 0], [.128, .02], [.128, .38], [.122, .42], [.062, .52], [.055, .56], [.062, .575], [.062, .59]], cream, 'gloss', 44); };
function tin(c: Clay): void {
  const red = ink(0xd62f2f), steel = ink(0xe4e8ee), dent = (a: number, y: number): number => .045 * bell(a - 1.1, .42) * bell(y - .24, .07);
  c.surface(84, 44, (u, v, out) => { const a = u * TAU, y = .015 + v * .37, r = .15 + .0025 * sin(y * 150) - dent(a, y); out.set(cos(a) * r, y, sin(a) * r); }, (u, v) => {
    const a = u * TAU, y = .015 + v * .37; if (y < .04 || y > .36) return steel; if (y < .06 || y > .34) return cream; return mix(red, ink(0x9a1420), .25 * v); }, 'plastic');
  const printed = (edge: (q: number) => number, lift: number, tint: (v: number, q: number) => T.Color): unknown => c.surface(48, 10, (u, v, out) => { const q = u * TAU, r = edge(q) * v, a = -PI / 2 + cos(q) * r / .15, y = .2 + sin(q) * r, R = .1535 + lift; out.set(cos(a) * R, y, sin(a) * R); }, (u, v) => tint(v, u * TAU), 'plastic');
  printed(() => .118, 0, () => cream); printed(q => .092 * (1 + .05 * cos(q * 5)), .002, (v, q) => mix(ink(0xff8a4a), red, .25 + .5 * v - .2 * sin(q))); printed(q => .02 + .042 * max(0, cos((q - PI / 2) * 2.5)) ** 2, .004, () => leafDark);
  for (const y of [.008, .388]) c.turned([[.15, y - .006], [.157, y - .004], [.159, y], [.157, y + .004], [.15, y + .006], [.143, y], [.143, y], [.14, y - .006], [.1, y - .008], [.09, y - .004], [0, y - .004]], steel, 'steel', 56);
  c.place([.06, .396, 0], [PI / 2, 0, .3]).surface(28, 8, (u, v, out) => { const a = u * TAU, b = v * TAU; out.set(cos(a) * (.035 + .006 * cos(b)), sin(a) * (.026 + .006 * cos(b)), .005 * sin(b)); }, () => steel, 'steel').place();
}
function eggs(c: Clay): void {
  const pulp = ink(0xb9ada0), dark = ink(0x8d8177), shells = [0xf6e3cc, 0xe2b48c, 0xfdf6ea, 0xd9a27a, 0xf2d4b4, 0xf9ecd9];
  c.surface(110, 40, (u, v, out) => {
    const a = u * TAU, ca = cos(a), sa = sin(a), box = 1 / (abs(ca / .33) ** 7 + abs(sa / .225) ** 7) ** (1 / 7), out1 = v < .55, r = out1 ? lerp(.82, 1, v / .55) : lerp(.985, 0, (v - .55) / .45), x = ca * box * r, z = sa * box * r, wave = .012 * cos(x * 29) * cos(z * 28);
    if (out1) out.set(x + wave * ca, lerp(.0, .15, v / .55), z + wave * sa); else { const cx = (floor(max(-1, min(1, x / .2 + 0) + 1.5) - 0) - 1) * .2, cz = z > 0 ? .1 : -.1, d = hypot(x - cx, z - cz); out.set(x, .15 - .085 * (1 - smoothstep(d, .05, .1)), z); }
  }, (_, __, p) => mix(pulp, dark, .6 * rough(p, 40)), 'felt');
  shells.forEach((hex, i) => { if (i === 4) return; const x = (i % 3 - 1) * .2, z = i < 3 ? -.1 : .1; c.place([x, .155, z], [.12 * (roll(i) - .5), 0, .12 * (roll(i + 5) - .5)]).ball([0, 0, 0], [.074, .1, .074], p => mix(ink(hex), ink(0x8a5a38), .4 * smoothstep(rough(p, 60), .72, .8)), 'plastic', 30, (_, y) => y > 0 ? 1 - .1 * y : 1); }); c.place();
  c.place([0, .15, .228], [-.95, 0, 0]).block([0, .16, 0], [.64, .34, .035], .016, p => mix(pulp, abs(p.y - .17) < .06 && abs(p.x) < .2 ? ink(0x4f9a4a) : dark, abs(p.y - .17) < .06 && abs(p.x) < .2 ? .85 : .4 * rough(p, 40)), 'felt', { fill: 12, bend: p => { p.z += .012 * cos(p.x * 31) * cos(p.y * 30); } }).place();
}
function cabbage(c: Clay): void {
  const heart = ink(0xd4ec98), outer = ink(0x78b84e), edge = ink(0x3f8038), rib = ink(0xf0f8d4);
  c.ball([0, .235, 0], [.19, .19, .19], heart, 'petal', 26);
  for (let i = 0; i < 11; i++) {
    const layer = floor(i / 4), a = i * 2.4, R = .2 + .013 * layer, open = [.0, .1, .42][layer]!;
    c.place([0, .235, 0], [0, a, 0]).surface(24, 22, (u, v, out) => {
      const s = u * 2 - 1, b = lerp(2.85, .15 + .42 * layer, v), wide = (.75 + .6 * smoothstep(v, 0, .45)) * Math.sqrt(max(.02, 1 - max(0, (v - .62) / .39) ** 2)), th = s * wide, frill = (.004 + .009 * layer) * smoothstep(v, .6, 1) * sin(s * 15 + i) + (.003 + .007 * layer) * smoothstep(abs(s), .75, 1) * sin(v * 25), r = R + frill + open * .16 * smoothstep(v, .35, 1) ** 2 + .012 * bell(s, .07) * (1 - v); out.set(sin(b) * sin(th) * r, cos(b) * r, sin(b) * cos(th) * r);
    }, (u, v) => { const s = abs(u * 2 - 1), vein = max(bell(s, .05) * (1 - .6 * v), .7 * bell(((v * 5 - s * 2.2) % 1 + 1) % 1 - .5, .09) * (1 - s * .6)); return mix(mix(mix(heart, outer, .35 + .28 * layer), edge, .5 * smoothstep(v, .7, 1)), rib, vein); }, 'petal', true);
  } c.place();
}
function banana(c: Clay): void {
  const yellow = ink(0xf6c92e), brown = ink(0x4a2a12), tip = ink(0x2f2014), green = ink(0xa8b83a);
  const path = [[-.3, .3, 0], [-.27, .17, 0], [-.15, .07, 0], [.03, .05, 0], [.2, .11, 0], [.31, .24, 0]] as const;
  c.loft(path, [.024, .062, .078, .078, .06, .018], [.022, .06, .076, .076, .058, .018], (t, a, p) => { const spots = smoothstep(noise(p.x * 26, p.y * 26, p.z * 26), .62, .7) + .7 * smoothstep(noise(p.x * 9 + 4, p.y * 9, p.z * 9), .58, .7), ridge = .35 * bell(((a / TAU * 5) % 1 + 1) % 1 - .5, .06); return mix(mix(mix(yellow, green, 1 - smoothstep(t, .06, .16)), brown, min(.92, spots * .85 + ridge)), tip, max(1 - smoothstep(t, .02, .045), smoothstep(t, .955, .975))); }, 'fruit', { rings: 70, sides: 40, side: [0, 0, 1], caps: [.015, .02], bump: (_, a) => 1 + .045 * cos(a * 5) });
}
/** A brown paper bag that gave way, torn open and flattened. */
function bag(c: Clay): void {
  const paper = ink(0xc09866), dark = ink(0x8a673c);
  c.surface(64, 26, (u, v, out) => {
    const a = u * TAU, torn = .43 + .1 * noise(cos(a) * 3, sin(a) * 3, 1) + .045 * noise(cos(a) * 14, sin(a) * 14, 4), r = v * torn, x = cos(a) * r * 1.25, z = sin(a) * r, crease = .05 * abs(noise(x * 9, z * 9, 2) - .5) + .022 * abs(noise(x * 24, z * 24, 6) - .5); out.set(x, .012 + crease + .16 * smoothstep(v, .68, 1) * noise(cos(a) * 2 + 3, sin(a) * 2, 9) ** 1.6, z);
  }, (_, v, p) => mix(mix(paper, dark, .8 * abs(noise(p.x * 9, p.z * 9, 2) - .5) * 2), cream, .5 * smoothstep(v, .97, 1)), 'canvas');
}
const GOODS: Array<[string, (c: Clay) => void, number, number]> = [['cheese', cheese, .04, 0], ['apple', apple, .03, .2], ['baguette', baguette, .05, 0], ['milk', milk, .03, 0], ['tin', tin, .03, .16], ['eggs', eggs, .03, 0], ['cabbage', cabbage, .03, .23], ['banana', banana, .03, 0]];
/** The Gingham Mouse's shopping: eight different things, each lying on what is left of its bag. */
export function grocery(kit: Kit, id: number): ThingView {
  const n = id % 8, [name, build, lift, round] = GOODS[n]!, root = new T.Group(), seat = new T.Group(), good = new T.Group(), paper = kit.mesh('torn bag', bag, root); paper.rotation.y = roll(id) * TAU; paper.castShadow = false; root.add(seat); seat.add(good); good.scale.setScalar(1.35);
  const item = kit.mesh(name, build, good); if (round) { item.position.y = -round; good.position.y = round * 1.35; } if (name === 'milk') { kit.glass('milk glass', 0xf2fbff, .06, bottleGlass, item); good.rotation.z = 0; } let away = 0, sway = 0;
  return { root, update(f: ThingFrame): boolean {
    if (f.state === 'done') { paper.scale.setScalar(max(.01, 1 - smoothstep(f.age, .3, .8))); return hopHome(seat, f) || f.age < .8; }
    seat.position.y = lift; const near = 1 - smoothstep(f.player.length(), 1.6, 4), s = Math.sign(f.player.x || 1);
    if (round) { away = damp(away, -s * near * .28, 3, f.dt); good.position.x = away; good.rotation.z = -away / (round * 1.35) + .1 * sin(f.time * 1.2 + id); } else { sway = damp(sway, near, 4, f.dt); good.rotation.z = .035 * sway * sin(f.time * 17); } return true;
  } };
}

const peel = ink(0xffd21f), peelDeep = ink(0xe8a80c), unripe = ink(0x9ac23a);
export function lemonBody(c: Clay): void {
  c.surface(64, 48, (u, v, out) => { const a = u * TAU, b = v * PI, dimple = 1 - .012 * smoothstep(noise(cos(a) * 17, cos(b) * 17, sin(a) * 17), .55, .8), nub = .06 * bell(b, .22) + .1 * bell(b - PI, .24), r = .19 * sin(b) * (1 - .22 * abs(cos(b)) ** 3) * dimple; out.set(cos(b) * .235 * dimple + Math.sign(cos(b)) * nub, cos(a) * r, sin(a) * r); }, (_, __, p) => { const end = smoothstep(abs(p.x), .18, .3); return mix(mix(peel, peelDeep, .5 * rough(p, 24)), unripe, .7 * end); }, 'fruit');
  c.cord([[.28, 0, 0], [.33, .005, 0], [.355, .02, .005]], .014, stalkBrown, 'bark');
  c.place([.31, .01, 0], [0, 0, .5]); c.surface(14, 24, (u, v, out) => { const s = u * 2 - 1, w = .062 * sin(min(1, v * .96 + .04) * PI) ** .75, curl = v * 1.9; out.set(-.13 * sin(curl) * .5 + .02, .13 * (1 - cos(curl)) * .75 + abs(s) * w * .3, s * w + v * .09); }, (u, v) => mix(mix(leafDark, leafLight, .2 + .5 * v), cream, .4 * bell(u - .5, .035)), 'petal', true); c.place();
}
/** How steeply the ground climbs behind each lemon, in metres a metre. Its set fills this in. */
export const LEMON_SLOPES = new Map<number, number>();
/** A spilled lemon: it bounces and rolls the way it is facing, which its set makes downhill, then settles. */
export function lemon(kit: Kit, id: number): ThingView {
  const root = new T.Group(), seat = new T.Group(), turn = new T.Group(), LONG = 2.1 + .5 * roll(id), FAR = 2 + roll(id + 4); root.add(seat); seat.add(turn); seat.scale.setScalar(1.15); turn.rotation.order = 'YXZ'; kit.mesh('lemon', lemonBody, turn); let nudge = 0;
  return { root, update(f: ThingFrame): boolean {
    if (f.state === 'done') return hopHome(seat, f);
    const from = FAR * (1 - min(1, f.age / LONG)) ** 2, near = 1 - smoothstep(f.player.length(), 1.4, 3), d = hypot(f.player.x, f.player.z) || 1; nudge = damp(nudge, near * .22, 4, f.dt); const x = -f.player.x / d * nudge + .18 * from * sin(from * 1.7 + id), z = from - f.player.z / d * nudge; seat.position.set(x, .205 + from * (LEMON_SLOPES.get(id) ?? 0) + .1 * abs(sin(f.age * 9)) * Math.exp(-f.age * 3), z);
    turn.rotation.set((from + nudge) / .21 + roll(id + 2) * TAU + .12 * sin(f.time * 1.4 + id) * Math.exp(-f.age * .4), .5 * (roll(id + 7) - .5), 0); return true;
  } };
}
