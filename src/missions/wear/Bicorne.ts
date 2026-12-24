import * as T from 'three';
import { Clay, bell, noise, type V3 } from '../Clay';
import { livingMaterial } from '../finish';
import { ink, mixed, part, rope, sheet, type Wearer } from './kit';

const { smoothstep, lerp } = T.MathUtils;
const { sin, cos, PI, max, min, pow, abs, sign, sqrt } = Math;

interface HatFit { wide: number; deep: number; /** Half the span from tip to tip. */ span: number; tip: number; high: number; /** Straight rise at the sides before the brim opens. */ stem: number; y: number; z: number; pitch: number; roll: number; size: number }
/** Goat: the brim climbs clear of both horns before it spreads. Roman: low and wide, just above his brows. */
const FITS: Record<Wearer, HatFit> = {
  goat: { wide: .195, deep: .246, span: .5, tip: .24, high: .45, stem: .38, y: -.035, z: -.03, pitch: .02, roll: .1, size: 1 },
  roman: { wide: .136, deep: .158, span: .325, tip: .075, high: .245, stem: .02, y: -.004, z: .004, pitch: .1, roll: .07, size: .62 },
};

/** The Captain's Bicorne in thick navy felt, with bullion rope, an enamel badge, a cockade and one borrowed gull feather. */
export function makeBicorne(wearer: Wearer): T.Group {
  const goat = wearer === 'goat', fit = FITS[wearer], { wide, deep, span, tip, high, stem, size: k } = fit, c = new Clay();
  const navy = ink(0x213568), soft = ink(0x4f6aa8), night = ink(0x0e1733), gold = ink(0xf0b63a), old = ink(0x93601a), cream = ink(0xf7efdd), red = ink(0xc92f38), enamel = ink(0x6a24b8), bone = ink(0xfaf3e2), orange = ink(0xff8422), leaf = ink(0x3f9a45), black = ink(0x191420);
  const start = new T.Vector3(), bow = new T.Vector3(), end = new T.Vector3();
  const edge = (a: number, out: T.Vector3): T.Vector3 => {
    const s = sin(a), f = cos(a), back = f < 0, x = sign(s) * pow(abs(s), .8), rise = pow(max(0, 1 - abs(x) ** 2.1), .8), h = high * (back ? 1.06 : 1);
    return out.set(span * x, tip + (h - tip) * rise + .022 * k * abs(x) ** 6 + .012 * k * sin(x * 7 + (back ? 2 : 0)), -sign(f) * (deep * .62 * pow(abs(f), .7) + .03 * k * sin(x * 5) * f * f));
  };
  /** Tucked in behind each ear, where the goat's horns take up the room. */
  const tuck = (a: number): number => goat ? 1 - .28 * smoothstep(-cos(a), .1, .6) * smoothstep(abs(sin(a)), .25, .6) : 1;
  // Round the head in u, and from the sweatband out to the edge of the brim in v.
  const brim = (u: number, v: number, out: T.Vector3): void => {
    const a = u * PI * 2, s = sin(a), f = cos(a), side = pow(abs(s), 3);
    const t = tuck(a); start.set(wide * s * t, 0, -deep * f * t); edge(a, end);
    // Where the goat's horns stand, beside and behind the crown, the felt climbs straight up before it opens.
    const horn = goat ? smoothstep(-f, -.45, .1) * smoothstep(abs(s), .12, .45) : 0;
    bow.set(wide * s * t * (1 + .16 * side * (1 - horn)), max(stem * (goat ? horn : side), .1 * high) + .02 * k, -deep * f * t * (goat && f < 0 ? .9 : 1.42));
    const m = 1 - v; out.set(0, 0, 0).addScaledVector(start, m * m).addScaledVector(bow, 2 * m * v).addScaledVector(end, v * v);
    // Felt that has been sat on: a few long soft folds.
    const dent = .042 * k * (noise(s * 2.4 + 3, v * 2, f * 2.4) - .5) * sin(min(1, v * 1.15) * PI) + .011 * k * sin(a * 5 + v * 4) * sin(v * PI) - .013 * k * (bell(sin(a * 1.5 + 1.1) - v * .8, .09) + bell(cos(a * 2.5 + .4) + v * .7 - .2, .07)) * sin(v * PI);
    out.x += s * dent; out.z -= f * dent;
  };
  sheet(c, 136, 38, brim, .017 * k, (u, v, side) => mixed(mixed(side ? night : navy, soft, .75 * smoothstep(v + .07 * noise(sin(u * 6.28) * 9, 2, cos(u * 6.28) * 9), .88, 1) + (.12 + .5 * smoothstep(noise(sin(u * 6.28) * 5, v * 6, cos(u * 6.28) * 5), .5, .8)) * (side ? .3 : 1)), night, side ? .3 : .5 * bell(v - .02, .05)), 'felt', { ring: true, soft: .04 });
  // The crown inside the fold.
  c.surface(64, 26, (u, v, out) => { const a = u * PI * 2, h = v, pinch = 1 - .72 * smoothstep(h, .15, 1), r = sqrt(max(0, 1 - h ** 5)); const t = tuck(a) * .985 * r; out.set(sin(a) * wide * t * (1 + .1 * h), h * high * .8, -cos(a) * deep * t * pinch); }, (_, v) => mixed(navy, night, .7 * v), 'felt');
  // Gold sweatband piping, and rope laid all the way round the edge.
  const twine = (t: number, a: number, p: T.Vector3): T.Color => mixed(gold, old, .45 * pow(abs(sin(1.5 * a + t * 150)), 3) + .2 * noise(p.x * 20 / k, p.y * 20 / k, p.z * 20 / k));
  const loop = (at: (a: number, o: T.Vector3) => unknown, n: number): V3[] => Array.from({ length: n + 1 }, (_, i) => { const p = new T.Vector3(); at(i / n * PI * 2 + .12, p); return p.toArray(); });
  rope(c, loop((a, o) => { edge(a, o); }, 72), .0125 * k, twine, 'gold', 78, true);
  rope(c, loop((a, o) => { brim((a / (PI * 2)) % 1, .045, o); const d = Math.hypot(o.x, o.z); o.x *= 1 + .011 * k / d; o.z *= 1 + .011 * k / d; }, 40), .008 * k, twine, 'gold', 60, true);
  // Somewhere on the outside of the front flap, and which way it faces there.
  const on = (a: number, v: number): { at: T.Vector3; way: T.Vector3 } => {
    const u = a / (PI * 2), at = new T.Vector3(), p = new T.Vector3(), q = new T.Vector3(); brim((u + 1) % 1, v, at); brim((u + 1.01) % 1, v, p); brim((u + .99) % 1, v, q); const x = p.clone().sub(q); brim((u + 1) % 1, v + .01, p); brim((u + 1) % 1, v - .01, q);
    const way = x.cross(p.sub(q)).normalize(); if (way.z > 0) way.negate(); return { at: at.addScaledVector(way, .009 * k), way };
  };
  // A stitched ribbon strap under the cockade.
  const badge = on(0, .64), b = .088 * k;
  c.placeOn(badge.at, badge.way, 0, b);
  c.turned([[0, .13], [.9, .13], [.9, .13], [.97, .17], [1.05, .15], [1.1, .05], [1.08, -.06]], gold, 'gold', 56, 5);
  c.turned([[0, .165], [.6, .16], [.88, .14]], (_, __, p) => mixed(enamel, black, .35 * smoothstep(Math.hypot(p.x, p.z), .5, .95)), 'icing', 56);
  for (const s of [-1, 1]) {
    // Crossed carrots with their tops still on.
    c.loft([[s * .62, .2, -.62], [s * .2, .24, -.3], [-s * .3, .22, .02], [-s * .5, .2, .16]], [.02, .07, .125, .1], [.02, .06, .1, .08], (t, a, p) => mixed(orange, ink(0xc85a10), .5 * max(0, sin(t * 60)) ** 4 + .2 * noise(p.x * 60, a, 1)), 'icing', { rings: 26, sides: 14, side: [0, 0, 1], caps: [.05, .1] });
    for (let i = -1; i <= 1; i++) c.loft([[-s * .5, .21, .15], [-s * (.62 + .05 * i), .25, .27 + i * .02], [-s * (.68 + .1 * i), .23, .4 - .07 * abs(i)]], [.03, .045, .01], [.02, .025, .01], leaf, 'leaf', { rings: 10, sides: 8, side: [0, 1, 0] });
  }
  c.surface(36, 30, (u, v, out) => { const a = u * PI * 2, y = v * PI, x = sin(y) * cos(a), z = cos(y), long = z < 0 ? .56 : .4, wide2 = z < 0 ? lerp(.34, .19, min(1, -z * 1.35)) : .36; out.set(x * wide2 / 1, .2 + sin(y) * max(0, sin(a)) * .2 * (1 - .25 * max(0, -z)) + (sin(a) < 0 ? -.02 : 0), z * long + .08); }, (_, v, p) => mixed(bone, ink(0xb9a27e), .5 * noise(p.x * 60, p.y * 60, p.z * 60) + .3 * smoothstep(v, .8, 1)), 'shell');
  for (const s of [-1, 1]) {
    c.ball([s * .17, .345, .1], [.095, .055, .11], black, 'gloss', 20).ball([s * .055, .35, -.3], [.026, .03, .055], black, 'gloss', 12);
    c.loft([[s * .2, .24, .4], [s * .42, .27, .66], [s * .72, .27, .56], [s * .74, .24, .24], [s * .56, .22, .18]], [.085, .08, .065, .045, .012], [.08, .075, .06, .04, .012], (t, _, p) => mixed(gold, old, .5 * max(0, sin(t * 70)) ** 3 + .1 * p.x), 'gold', { rings: 46, sides: 14, side: [0, 1, 0], caps: [.02, .05], bump: t => 1 + .07 * sin(t * 70) });
  }
  c.place();
  // Cockade: three pleated ribbon rounds and a button.
  const knot = on(-.62, .66), r = .086 * k; c.placeOn(knot.at, knot.way, .2, r);
  for (const [out1, high1, hue] of [[1, .02, navy], [.74, .11, cream], [.46, .2, red]] as const) c.surface(156, 8, (u, w, out) => {
    const a = u * PI * 2, under = w > .5, v = under ? (1 - w) * 2 : w * 2, d = lerp(.06, out1, v), zig = abs(((u * 26) % 1) - .5) * 2; out.set(sin(a) * d, high1 + .1 * zig * v + (under ? -.035 : 0) - .05 * v, cos(a) * d * (1 - .03 * zig * v));
  }, (u, w) => mixed(hue, black, .35 * (1 - abs(((u * 26) % 1) - .5) * 2) * (w > .5 ? 1 : .8)), 'satin');
  for (const s of [-1, 1]) sheet(c, 10, 22, (u, v, out) => out.set((u - .5) * .42 * (1 + .3 * v) + s * (.12 + .5 * v), .02 + .07 * sin(v * 6 + s) , -.35 - v * 1.25), .02, () => s < 0 ? red : navy, 'satin');
  c.ball([0, .27, 0], [.2, .1, .2], p => mixed(gold, old, .4 * noise(p.x * 9, 1, p.z * 9)), 'gold', 26).place();
  const material = livingMaterial(), hat = new T.Group(), seat = new T.Group(); seat.add(part('felt', c, material));
  // Bullion tassels swing from the two tips.
  for (const s of [-1, 1]) {
    const t = new Clay(), n = .085 * k, strand = (u: number): number => .82 + .18 * abs(sin(u * PI * 22));
    t.cord([[0, n * .1, 0], [0, -n * .25, 0], [0, -n * .5, 0]], n * .07, twine, 'gold').ball([0, -n * .62, 0], [n * .25, n * .24, n * .25], (p: T.Vector3) => mixed(gold, old, .5 * abs(sin(Math.atan2(p.x, p.z) * 9)) ** 3), 'gold', 28)
      .surface(24, 8, (u, v, out) => { const a = u * PI * 2, b2 = v * PI * 2; out.set(cos(a) * n * (.19 + .05 * cos(b2)), -n * .84 + sin(b2) * n * .05, sin(a) * n * (.19 + .05 * cos(b2))); }, () => old, 'gold')
      .surface(132, 14, (u, v, out) => { const a = u * PI * 2, d = n * (.17 + .2 * pow(v, .6)) * strand(u) * (v > .96 ? .5 : 1); out.set(cos(a) * d, -n * (.86 + 1.15 * v + .05 * v * sin(u * 90)), sin(a) * d); }, (u, v) => mixed(gold, old, .75 * (1 - abs(sin(u * PI * 22))) + .2 * v), 'satin');
    seat.add(part(s < 0 ? 'tassel-left' : 'tassel-right', t, material, [s * (span + .004 * k), tip + .014 * k, 0]));
  }
  // The seagull has not been told.
  const f = new Clay(), long = .42 * k, white = ink(0xfbfaf5), grey = ink(0x8a93a3), tipc = ink(0x2e3440), curve = (v: number): number => .085 * k * v * v;
  sheet(f, 34, 66, (u, v, out) => { const s = u * 2 - 1, w = .047 * k * pow(sin(PI * min(1, .06 + v * .94)), .55) * (1 - .35 * v) * (s < 0 ? .72 : 1.1), notch = 1 - .3 * bell(v - .37, .02) * smoothstep(abs(s), .45, 1) - .4 * bell(v - .66, .016) * smoothstep(abs(s), .35, 1) * (s > 0 ? 1 : 0); out.set(s * w * notch, long * (v * .97 + .03 - .1 * abs(s) * (1 - v)), curve(v) + .012 * k * s * s); },
    .0022 * k, (u, v) => mixed(mixed(white, grey, .75 * smoothstep(v, .35, .8) + .2 * abs(sin((v * 60 + abs(u - .5) * 24)))), tipc, smoothstep(v, .86, .94)), 'feather');
  f.loft([[0, -long * .12, 0], [0, long * .3, curve(.3) - .001 * k], [0, long * .65, curve(.65) - .001 * k], [0, long * .96, curve(.96)]], [.0055 * k, .0048 * k, .003 * k, .001 * k], [.0055 * k, .0048 * k, .003 * k, .001 * k], cream, 'plastic', { rings: 24, sides: 8 });
  const plume = new T.Group(); plume.position.copy(knot.at).addScaledVector(knot.way, .012 * k); plume.rotation.set(.12, -.35, .42); plume.add(part('feather', f, material)); seat.add(plume);
  seat.position.set(0, fit.y, fit.z); seat.rotation.set(fit.pitch, 0, fit.roll); hat.add(seat); hat.name = 'captain-bicorne'; return hat;
}
