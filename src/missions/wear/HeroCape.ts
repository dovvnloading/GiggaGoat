import * as T from 'three';
import { Clay, noise, type V3 } from '../Clay';
import { livingMaterial } from '../finish';
import { ink, mixed, part, poses, rope, sheet, type Bend, type Wearer } from './kit';

const { smoothstep, lerp } = T.MathUtils;
const { sin, cos, PI, max, min, pow, abs, sign } = Math;

/** How far the goat's back is from the middle of the barrel: rows run from neck to rump, columns every 24° round from the top. */
const BARREL: readonly (readonly number[])[] = [
  [.5, .42, .31, .27, .27, .27], [.47, .39, .32, .3, .31, .32], [.37, .345, .32, .305, .315, .33], [.325, .32, .315, .305, .305, .31], [.295, .295, .295, .305, .31, .31], [.285, .29, .29, .305, .31, .31],
  [.29, .29, .285, .295, .31, .31], [.295, .3, .31, .33, .31, .31], [.3, .305, .32, .345, .36, .35], [.295, .3, .315, .335, .36, .36], [.28, .285, .3, .325, .35, .37], [.28, .285, .3, .325, .35, .37],
];
export const barrel = (a: number, z: number): number => {
  const r = min(BARREL.length - 1.001, max(0, (z + .24) / .08)), c = min(4.999, abs(a) / (24 * PI / 180)), i = Math.floor(r), j = Math.floor(c), s = smoothstep(r - i, 0, 1), t = smoothstep(c - j, 0, 1);
  return lerp(lerp(BARREL[i]![j]!, BARREL[i]![j + 1]!, t), lerp(BARREL[i + 1]![j]!, BARREL[i + 1]![j + 1]!, t), s);
};
/** Across Roman's shoulders, from under the hood out to the shoulder seam. */
const YOKE: readonly V3[] = [[0, .175, .022], [.055, .185, .02], [.1, .225, .012], [.14, .3, -.03], [.178, .338, -.085], [.205, .325, -.15]];

const yoke = new T.CatmullRomCurve3(YOKE.map(p => new T.Vector3(...p)));

/** The Slightly Super Cape: heavy red satin with a plum lining, a stitched hem, gold cord and an embroidered star. */
export function makeHeroCape(wearer: Wearer): T.Group {
  const goat = wearer === 'goat', c = new Clay(), red = ink(0xc20008), deep = ink(0x560008), glow = ink(0xf01a16), plum = ink(0x3c1147), plum2 = ink(0x5f2170), gold = ink(0xffc541), old = ink(0x99631a), cream = ink(0xfff3cf);
  const LONG = goat ? .74 : 1.12, v0 = goat ? .5 : .42, flat = (s: number, v: number): number => 1 - .85 * Math.exp(-(((s * (goat ? .36 : .3)) / .13) ** 4) - (((v - v0) * LONG) / .15) ** 4);
  const lap = new T.Vector3(), over = new T.Vector3();
  // s runs from one edge to the other, v from the shoulders to the hem.
  const cloth = (u: number, v: number, out: T.Vector3): T.Vector3 => {
    const s = 1 - 2 * u, e = abs(s);
    if (goat) {
      const wide = lerp(1.55, 1.42, smoothstep(v, 0, .5)) + .04 * v, a = s * wide, z = lerp(-.1 - .17 * e ** 1.6, .575 - .07 * e * e + .012 * cos(s * 15), v);
      const fold = (.004 + .026 * pow(v, 1.1)) * (cos(s * 13.5 + .6 * sin(v * 3)) * .7 + cos(s * 23 + 1.3 + v) * .3) + .012 * (1 - v) * e * cos(s * 30);
      const r = barrel(a, z) + .022 + .034 * (1 - smoothstep(v, .06, .34)) * (1 - e ** 4) + .02 * smoothstep(v, .2, 1) + .012 * e * e * v + fold * flat(s, v);
      return out.set(sin(a) * r, -.3 + cos(a) * r, z);
    }
    yoke.getPoint(e, lap); lap.x *= sign(s); lap.y += .012; lap.z += .012;
    const hem = .35 * s, drop = -.9 - .03 * s * s + .012 * cos(s * 17);
    over.set(s * (.2 + .09 * e * e), lerp(.12, .33, e ** 3), lerp(.055, .045, e));
    const m = 1 - v; out.set(0, 0, 0).addScaledVector(lap, m * m).addScaledVector(over, 2 * m * v); out.x += hem * v * v; out.y += drop * v * v; out.z += (.12 - .06 * s * s) * v * v;
    // Gathered at the shoulders, opening into deep pipes at the hem.
    const pipe = cos(s * 14 + .5 * sin(v * 4)) * .7 + cos(s * 25 + 1 + v * 1.5) * .3;
    out.z += (.004 + .036 * pow(v, .9)) * pipe * flat(s, v) * smoothstep(v, 0, .12) + .01 * smoothstep(v, 0, .3); out.x += .02 * v * sin(s * 14) * flat(s, v); return out;
  };
  const near = (u: number, v: number): number => min(min(u, 1 - u) * (goat ? .72 : .6), (1 - v) * LONG, v * LONG + .03);
  sheet(c, 108, 84, cloth, (u, v) => near(u, v) < .024 ? .0125 : .0068, (u, v, side) => {
    const s = 1 - 2 * u, crest = goat ? cos(s * 13.5 + .6 * sin(v * 3)) : cos(s * 14 + .5 * sin(v * 4)), weave = noise(s * 7, v * 11, side * 5), hem = near(u, v) < .026;
    return side ? mixed(mixed(plum, plum2, .3 + .4 * weave), ink(0x1d0724), hem ? .35 : .35 * max(0, crest)) : mixed(mixed(red, deep, .1 + .45 * max(0, -crest) * v + (hem ? .25 : 0)), glow, .26 * max(0, crest) * v + .12 * weave);
  }, 'plastic', { soft: .012 });
  // A spot on the outside of the cloth, a little proud of it.
  const x1 = new T.Vector3(), x2 = new T.Vector3(), y1 = new T.Vector3(), y2 = new T.Vector3();
  const on = (u: number, v: number, proud: number): { at: T.Vector3; way: T.Vector3 } => {
    const e = .012, uu = min(1 - e, max(e, u)), vv = min(1 - e, max(e, v)); cloth(uu + e, vv, x1); cloth(uu - e, vv, x2); cloth(uu, vv + e, y1); cloth(uu, vv - e, y2);
    const way = new T.Vector3().crossVectors(x1.sub(x2), y1.sub(y2)).normalize(); return { at: cloth(u, v, new T.Vector3()).addScaledVector(way, proud), way };
  };
  // Hand stitches in gold thread all the way round the hem.
  const border = (t: number): [number, number] => { const g = .036; return t < 1 / 3 ? [g, lerp(.04, 1 - g / LONG, t * 3)] : t < 2 / 3 ? [lerp(g, 1 - g, t * 3 - 1), 1 - g / LONG] : [1 - g, lerp(1 - g / LONG, .04, t * 3 - 2)]; };
  for (let i = 0; i < 168; i++) {
    const a = on(...border((i + .2) / 168), .005), b = on(...border((i + .78) / 168), .005), m = a.at.clone().lerp(b.at, .5).addScaledVector(a.way, .0024);
    c.loft([a.at.toArray(), m.toArray(), b.at.toArray()], [.0008, .0024, .0008], [.0008, .0024, .0008], gold, 'satin', { rings: 4, sides: 5, caps: [0, 0] });
  }
  // The star is satin stitch: raised threads that change direction at every point, with corded edges.
  const size = goat ? .15 : .125, lu = cloth(.53, v0, new T.Vector3()).distanceTo(cloth(.47, v0, new T.Vector3())) / .06, lv = cloth(.5, v0 + .03, new T.Vector3()).distanceTo(cloth(.5, v0 - .03, new T.Vector3())) / .06;
  const star = (a: number): number => { const k = ((a / (PI * 2)) * 5 % 1 + 1) % 1, f = abs(k - .5) * 2, p = PI / 5, inner = .42; const x = lerp(inner * cos(p), 1, f), y = lerp(inner * sin(p), 0, f); return Math.hypot(x, y); };
  const starAngle = (a: number): number => { const n = Math.floor(a / (PI * 2) * 5), k = a / (PI * 2) * 5 - n, f = abs(k - .5) * 2, p = PI / 5, inner = .42, x = lerp(inner * cos(p), 1, f), y = lerp(inner * sin(p), 0, f), off = Math.atan2(y, x); return n * PI * 2 / 5 + (k < .5 ? off : PI * 2 / 5 - off); };
  const spot = (a: number, r: number, proud: number): T.Vector3 => { const w = starAngle(a), d = star(a) * r * size; return on(.5 - sin(w) * d / lu, v0 - cos(w) * d / lv, proud).at; };
  c.surface(200, 16, (u, v, out) => { const thread = .0011 * abs(sin(u * PI * 100)) * smoothstep(v, .3, .65), h = .004 + .0085 * pow(max(0, 1 - v * v), .5) + thread; out.copy(spot(u * PI * 2, v, h)); }, (u, v) => mixed(mixed(cream, ink(0xffd23c), .5 + .3 * v), gold, .6 * pow(1 - abs(sin(u * PI * 100)), 3) * smoothstep(v, .3, .65) + (((u * 10) % 1) < .06 ? .15 : 0)), 'satin');
  rope(c, Array.from({ length: 101 }, (_, i) => spot(i / 100 * PI * 2, 1.03, .007).toArray()), .0048, (t, a) => mixed(gold, old, .5 * pow(abs(sin(1.5 * a + t * 250)), 3)), 'gold', 80, true);
  const twine = (t: number, a: number): T.Color => mixed(gold, old, .5 * pow(abs(sin(1.5 * a + t * 110)), 3));
  const material = livingMaterial(), cape = new T.Group(), body = part('cloth', c, material);
  if (goat) {
    const reach = (p: T.Vector3): number => max(0, min(1.15, (p.z + .06) / .64)), low = (p: T.Vector3): number => smoothstep(.12 - p.y, 0, .5);
    const bends: Record<string, Bend> = {
      run: p => { const k = reach(p), l = low(p); return [sign(p.x) * .07 * k * l, (.3 + .16 * l) * k ** 1.8, .05 * k * k]; },
      billow: p => { const k = reach(p), l = low(p); return [sign(p.x) * (.1 * k + .06 * sin(k * PI)) * l, .42 * k ** 1.6 + .07 * sin(min(1, k) * PI) * (1 - l), -.07 * k * k]; },
      swing: p => { const k = reach(p); return [.2 * k * k, .06 * k * k * p.x / .3, 0]; },
      sit: () => [0, 0, 0],
      'ripple-a': p => { const k = reach(p); return [sign(p.x) * .02 * k * sin(p.z * 15 + 1), .062 * k * sin(p.z * 13 + p.x * 3), 0]; },
      'ripple-b': p => { const k = reach(p); return [sign(p.x) * .02 * k * cos(p.z * 15 + 1), -.062 * k * cos(p.z * 13 + p.x * 3), 0]; },
    };
    poses(body, bends);
  } else {
    const hang = (p: T.Vector3): number => max(0, .17 - p.y), H = 1.07;
    poses(body, {
      run: p => { const h = hang(p), k = h / H, a = .92 * smoothstep(k, 0, .75), back = sin(a) * h; return [p.x * .12 * k, h - cos(a) * h, back]; },
      billow: p => { const h = hang(p), k = h / H; return [p.x * .45 * k, .34 * k ** 1.5, .2 * sin(min(1, k) * PI * .8)]; },
      swing: p => { const h = hang(p), k = h / H; return [.32 * k ** 1.3, .05 * k * p.x / .3, 0]; },
      // Seated: the long half is swept up round the hips and lies on the seat instead of passing through it.
      sit: p => { const h = hang(p), over2 = max(0, h - .3), k = over2 / .77; return [p.x * .22 * smoothstep(k, 0, .4) * (abs(p.x) > .05 ? 1 : abs(p.x) / .05), over2 * .82, -(p.z - .02) * .75 * smoothstep(h, .05, .35) + .02 * k]; },
      'ripple-a': p => { const k = hang(p) / H; return [.02 * k * sin(p.y * 8), 0, .075 * k * sin(p.y * 9 + p.x * 4)]; },
      'ripple-b': p => { const k = hang(p) / H; return [-.02 * k * cos(p.y * 8), 0, -.075 * k * cos(p.y * 9 + p.x * 4)]; },
    });
  }
  // Clasps and the cord between them stay with the shoulders.
  const f = new Clay(), clasp: { at: T.Vector3; way: T.Vector3 } = goat ? { at: new T.Vector3(.283, -.275, -.262), way: new T.Vector3(.9, .1, -.45).normalize() } : { at: new T.Vector3(.172, .27, -.222), way: new T.Vector3(.35, .62, -.72).normalize() };
  const mirror = (p: T.Vector3, s: number): T.Vector3 => new T.Vector3(p.x * s, p.y, p.z), k = goat ? .048 : .036;
  const sag: V3[] = goat ? [[.275, -.29, -.285], [.21, -.33, -.36], [.11, -.37, -.435], [0, -.39, -.465], [-.11, -.37, -.435], [-.21, -.33, -.36], [-.275, -.29, -.285]] : [[.165, .262, -.236], [.115, .185, -.275], [.05, .135, -.292], [0, .125, -.296], [-.05, .135, -.292], [-.115, .185, -.275], [-.165, .262, -.236]];
  rope(f, sag, goat ? .0135 : .009, twine, 'gold', goat ? 34 : 30);
  for (const s of [-1, 1]) {
    // Gathered satin runs from the clasp back to the cape.
    const from = mirror(clasp.at, s), to = on(s > 0 ? .02 : .98, goat ? .05 : .03, 0).at, up = mirror(clasp.way, s), mid = from.clone().lerp(to, .5).addScaledVector(up, .012);
    f.loft([from.toArray(), mid.toArray(), to.toArray()], goat ? [.028, .04, .05] : [.02, .032, .04], goat ? [.014, .018, .016] : [.01, .014, .013], (_, a) => mixed(red, deep, .5 * abs(sin(a * 5))), 'satin', { rings: 16, sides: 40, side: goat ? [0, 1, 0] : [1, 0, .1], caps: [.004, .004], bump: (_, a) => 1 + .1 * cos(a * 9) });
    f.placeOn(from.clone().addScaledVector(up, .01), up, 0, k).turned([[0, .34], [.5, .3], [.62, .22], [.62, .22], [.74, .2], [.8, .3], [.92, .3], [1, .18], [1, -.12]], (_, __, p) => mixed(gold, old, .35 * noise(p.x * 60, p.y * 60, p.z * 60)), 'gold', 48, 4);
    for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; f.ball([sin(a) * .7, .25, cos(a) * .7], [.055, .05, .055], cream, 'gold', 8); }
    f.ball([0, .3, 0], [.44, .2, .44], p => mixed(red, glow, .5 * noise(p.x * 30, p.y * 30, p.z * 30)), 'gloss', 28).place();
  }
  cape.add(body, part('clasps', f, material)); cape.name = 'hero-cape'; return cape;
}
