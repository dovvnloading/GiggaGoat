import * as T from 'three';
import { Clay, bell, noise, type V3 } from './Clay';
import { livingMaterial } from './finish';

const { smoothstep, lerp, clamp } = T.MathUtils;
const { sin, cos, abs, PI, max } = Math;
export interface CrownFit { wide: number; deep: number; tall: number; /** 1 for a crown that is worn and seen up close. */ detail?: number }
const ink = (hex: number): T.Color => new T.Color(hex);

/** The Crown of the Tides: a beaten gold band, seven scallop shells, pearls and two sprigs of coral. Front is +Z, the band's lower edge is y = 0. */
export function tideCrown(c: Clay, { wide, deep, tall, detail = 1 }: CrownFit): void {
  const many = (n: number): number => Math.round(n * detail);
  const gold = ink(0xe8ab2e), bright = ink(0xffd872), old = ink(0x7d4d12), blush = ink(0xffb3a6), cream = ink(0xfff0dc), rose = ink(0xe4687c), pearl = ink(0xf6efe9), sea = ink(0xcfe6ee), coral = ink(0xe8483f), bud = ink(0xffc2ad);
  const k = (wide + deep) / 2, worn = (p: T.Vector3): T.Color => gold.clone().lerp(bright, .7 * smoothstep(noise(p.x / k * 9, p.y / k * 9, p.z / k * 9), .5, .8)).lerp(old, .75 * smoothstep(noise(p.x / k * 6 + 4, p.y / k * 6, p.z / k * 6), .58, .8));
  const seven = PI * 2 / 7, high = tall * .4;
  const mark = (a: number, h: number): number => { let m = 0; for (let i = -1; i <= 1; i++) m = max(m, bell(a - .34 - i * .055 - h * .1, .012)); return m * bell(h - .5, .35); };
  // The band flares, is hammered all over, and has a rolled rim top and bottom. Three small rakes show where Pinchy held on.
  c.surface(many(220), many(34), (u, v, out) => {
    const a = u * PI * 2, inner = v > .5, h = inner ? (1 - v) * 2 : v * 2, near = abs(a > PI ? a - PI * 2 : a);
    const roll = .055 * (bell(h - .06, .07) + bell(h - .94, .07)), dents = .012 * noise(a * 6, h * 4, 1), flare = 1 + .1 * h, r = inner ? flare * .945 : flare + roll + dents - .03 * mark(a, h);
    out.set(sin(a) * wide * r, h * high + .014 * k * cos(a * 7) * h * (near < 9 ? 1 : 0), cos(a) * deep * r);
  }, (u, v, p) => { const a = u * PI * 2, h = v > .5 ? (1 - v) * 2 : v * 2; return worn(p).lerp(old, v > .5 ? .5 : .8 * mark(a, h) + .45 * bell(h - .17, .05) + .45 * bell(h - .83, .05)); }, 'gold');
  const seat = (a: number, h: number, out = 1): V3 => [sin(a) * wide * (1 + .1 * h) * out, h * high, cos(a) * deep * (1 + .1 * h) * out];
  for (let i = 0; i < 7; i++) {
    const a = i * seven, front = i === 0, size = tall * (front ? 1 : i === 1 || i === 6 ? .78 : .66), at = seat(a, .72, 1.02);
    c.place(at, [-.16 * cos(a), a, .16 * sin(a) * 0]);
    // Scallops: real ribs that run from the hinge to a scalloped lip, cupped, with growth lines across them.
    c.surface(many(96), many(30), (u, v, out) => {
      const back = u > .5, s = back ? (1 - u) * 2 : u * 2, w = (s - .5) * 2, fan = w * 1.12, ribs = cos(w * PI * 9), lip = 1 - .1 * w * w + .035 * ribs * v ** 3, r = v * size * lip;
      const cup = size * (.24 * sin(v * PI * .8) * (1 - .5 * w * w)), ridge = size * .03 * ribs * smoothstep(v, .05, .4), thick = size * .035 * (1 - .4 * v) * Math.sqrt(max(0, 1 - w ** 8));
      out.set(sin(fan) * r * .92, cos(fan) * r, (back ? cup - thick : cup + thick) + ridge + size * .008 * sin(v * 42) * (back ? 0 : 1));
    }, (u, v) => { const s = u > .5 ? (1 - u) * 2 : u * 2, ribs = cos((s - .5) * 2 * PI * 9); return cream.clone().lerp(front ? rose : blush, clamp(.85 * smoothstep(v, .15, .9) * (.62 + .38 * sin(v * 21)) , 0, 1)).lerp(front ? rose : blush, .3 * (1 - ribs) * .5); }, 'pearl');
    // The little ears by the hinge, and a gold claw holding each shell.
    for (const s of [-1, 1]) c.ball([s * size * .15, size * .05, size * .05], [size * .13, size * .075, size * .035], blush, 'pearl', 16);
    c.loft([[0, -size * .16, size * .05], [0, 0, size * .15], [0, size * .16, size * .2]], [size * .1, size * .085, size * .02], [size * .05, size * .045, size * .015], (_, __, p) => worn(p), 'gold', { rings: 18, sides: 14, caps: [.1, .05] });
    c.place();
    const b = a + seven / 2, r = tall * (i === 0 || i === 6 ? .15 : .115), top = seat(b, 1, 1.02), lustre = (p: T.Vector3): T.Color => pearl.clone().lerp(i % 2 ? sea : blush, .5 * smoothstep(noise(p.x / k * 5, p.y / k * 5, p.z / k * 5), .3, .8));
    c.ball([top[0], top[1] + r * .85, top[2]], [r, r * .97, r], lustre, 'pearl', 28);
    c.surface(28, 8, (u, v, out) => { const x = u * PI * 2, y = v * PI * 2; out.set(top[0] + cos(x) * r * (.78 + .17 * cos(y)), top[1] + r * .22 + r * .17 * sin(y), top[2] + sin(x) * r * (.78 + .17 * cos(y))); }, (_, __, p) => worn(p), 'gold');
    const low = seat(b, .45, 1.05); c.ball([low[0], low[1], low[2]], [tall * .055, tall * .055, tall * .055], lustre, 'pearl', 18);
  }
  // Coral grows out from behind the shells on both sides, thinning and forking like the real thing.
  let seed = 3; const roll = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const grow = (from: T.Vector3, way: T.Vector3, long: number, thick: number, left: number): void => {
    const bend = new T.Vector3(roll() - .5, roll() * .3, roll() - .5).multiplyScalar(long * .35), mid = from.clone().addScaledVector(way, long * .5).add(bend), end = from.clone().addScaledVector(way, long).add(bend.multiplyScalar(.4));
    const side = new T.Vector3(way.z, 0, -way.x); if (side.lengthSq() < .01) side.set(1, 0, 0); side.normalize();
    c.loft([from.toArray(), mid.toArray(), end.toArray()], [thick, thick * .86, thick * (left ? .74 : .6)], [thick, thick * .86, thick * (left ? .74 : .6)], (t, _, p) => coral.clone().lerp(bud, (left ? .15 : .85) * smoothstep(t, .5, 1) + .3 * smoothstep(noise(p.x / k * 40, p.y / k * 40, p.z / k * 40), .6, .8)), 'husk',
      { rings: 14, sides: 12, side: side.toArray(), caps: [0, left ? .06 : .2], bump: (t, a) => 1 + .16 * noise(t * 8, cos(a) * 2, sin(a) * 2 + left) });
    if (!left) return;
    for (let i = 0, forks = left === 3 ? 3 : 2; i < forks; i++) grow(end.clone().addScaledVector(way, -long * .08 * i), way.clone().add(new T.Vector3(roll() - .5, roll() * .35, roll() - .5).multiplyScalar(1.5)).normalize(), long * lerp(.62, .82, roll()), thick * .74, left - 1);
  };
  for (const s of [-1, 1]) { const at = seat(s * 1.95, .8, .97); grow(new T.Vector3(...at), new T.Vector3(s * .35, 1, -.12).normalize(), tall * .42, tall * .062, 3); }
}

/** The crown as a prize: one cut for the space between the goat's horns, another for Roman's hair. Its front is −Z, like every other hat. */
export function makeCrown(wearer: 'goat' | 'roman'): T.Group {
  const fit = wearer === 'goat' ? { wide: .215, deep: .215, tall: .165, y: .012, z: .03, tip: -.03 } : { wide: .21, deep: .247, tall: .165, y: .04, z: -.012, tip: -.05 };
  const c = new Clay(); tideCrown(c, fit); const band = new T.Mesh(c.geometry(), livingMaterial()), crown = new T.Group(); band.castShadow = band.receiveShadow = true;
  band.position.set(0, fit.y, fit.z); band.rotation.set(-fit.tip, PI, 0, 'YXZ'); crown.add(band); crown.name = 'clam-crown'; return crown;
}
