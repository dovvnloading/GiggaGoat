import * as T from 'three';
import { Clay, noise, type V3 } from '../Clay';
import { livingMaterial } from '../finish';
import { ink, mixed, part, poses, sheet, type Wearer } from './kit';
import { necklace, slack } from './necklace';

const { smoothstep } = T.MathUtils;
const { sin, cos, PI, pow, abs, sqrt, max } = Math;
const FITS: Record<Wearer, { flowers: number; size: number; proud: number }> = { goat: { flowers: 30, size: .088, proud: .03 }, roman: { flowers: 32, size: .049, proud: .018 } };

interface Bloom { edge: T.Color; heart: T.Color; vein: T.Color }
/** One petal lying along +z from the middle of a flower that faces +y. */
function petal(c: Clay, turn: number, size: number, hibiscus: boolean, hue: Bloom, seed: number, fine: number): void {
  const ca = cos(turn), sa = sin(turn);
  sheet(c, Math.round(7 * fine), Math.round(9 * fine), (u, v, out) => {
    const s = u * 2 - 1, broad = hibiscus ? .62 * pow(sin(PI * (.1 + .68 * v)), .8) : .43 * sin(PI * (.12 + .7 * v)), tip = hibiscus ? 1 - .1 * s * s : sqrt(max(0, 1 - .3 * s * s));
    const x = s * broad, z = (.06 + .94 * v) * tip, frill = hibiscus ? .07 * v * v * sin(s * 7 + seed * 3) : .02 * v * sin(s * 3 + seed);
    const y = (hibiscus ? .62 * sin(v * 1.9) - .42 * v * v : .4 * sin(v * 2.2) - .2 * v * v) + .1 * s * (hibiscus ? .7 : 1.4) * (1 - .3 * v) - .1 * s * s * v + frill + .05 * noise(seed, v * 3, s);
    out.set((x * ca + z * sa) * size, y * size, (z * ca - x * sa) * size);
  }, .022 * size, (u, v, side) => { const s = abs(u * 2 - 1), rib = pow(abs(cos(s * 13 * (1 - .35 * v))), 8) * (1 - v * .6); return mixed(mixed(mixed(hue.heart, hue.edge, smoothstep(v, hibiscus ? .1 : .12, hibiscus ? .42 : .62)), hue.vein, (hibiscus ? .4 : .12) * rib), ink(0xffffff), side ? .18 : .1 * v); }, 'petal', { soft: .12 });
}
const HIBISCUS: Bloom[] = [
  { edge: ink(0xff3f78), heart: ink(0x8d0f3c), vein: ink(0xb8164f) }, { edge: ink(0xff8a2b), heart: ink(0xb3202c), vein: ink(0xd9531c) }, { edge: ink(0xffc93a), heart: ink(0xc9342c), vein: ink(0xe79a1e) },
], FRANGIPANI: Bloom[] = [{ edge: ink(0xfffaf0), heart: ink(0xffc21f), vein: ink(0xffe9a8) }, { edge: ink(0xffb7d3), heart: ink(0xffc640), vein: ink(0xff93bb) }, { edge: ink(0xd9a4ff), heart: ink(0xffd45c), vein: ink(0xb77bea) }];

/** The Road Trip Lei: thirty real-shaped blooms threaded nose to tail, with glossy leaves tucked between them. */
export function makeFlowerLei(wearer: Wearer): T.Group {
  const { flowers, size, proud } = FITS[wearer], lie = necklace(wearer, proud), c = new Clay(), pollen = ink(0xffcf2e), stalk = ink(0xffe3b0), leaf = ink(0x2f9447), pale = ink(0x8fd06a), stem = ink(0x4c8a3c);
  const string: V3[] = Array.from({ length: 49 }, (_, i) => { const s = lie(i / 48); return s.at.addScaledVector(s.out, -proud * .5).toArray(); }); c.cord(string, size * .13, stem, 'leaf', { rings: 150, sides: 8, caps: [0, 0] });
  for (let i = 0; i < flowers; i++) {
    const t = i / flowers, spot = lie(t), side = new T.Vector3().crossVectors(spot.way, spot.out), zig = i % 2 ? 1 : -1, face = spot.out.clone().addScaledVector(side, zig * .42).addScaledVector(spot.way, .22 * sin(i * 2.3)).normalize();
    const big = i % 2 === 0, k = size * (big ? 1 : .84) * (.94 + .12 * noise(i * 1.7, 2, 3)), at = spot.at.clone().addScaledVector(side, zig * size * .24);
    c.placeOn(at, face, i * 1.9, 1); const hue = big ? HIBISCUS[(i / 2) % 3]! : FRANGIPANI[((i - 1) / 2) % 3]!;
    for (let j = 0; j < 5; j++) petal(c, j / 5 * PI * 2, k, big, hue, i * 5 + j, 1);
    if (big) {
      const lean = .25 * sin(i); c.loft([[0, 0, 0], [lean * .1 * k, k * .45, 0], [lean * .4 * k, k * .88, k * .05]], [k * .05, k * .035, k * .025], [k * .05, k * .035, k * .025], (v) => mixed(hue.heart, stalk, smoothstep(v, .1, .6)), 'petal', { rings: 8, sides: 7 });
      for (let n = 0; n < 13; n++) { const h = .42 + .5 * n / 13, a = n * 2.4, d = k * .1; c.ball([lean * .42 * h * k + cos(a) * d, k * h, sin(a) * d], [k * .034, k * .034, k * .034], pollen, 'felt', 6); }
      for (let n = 0; n < 5; n++) { const a = n * 1.257; c.ball([lean * .42 * k + cos(a) * k * .05, k * .96, k * .05 + sin(a) * k * .05], [k * .03, k * .03, k * .03], hue.edge, 'petal', 6); }
    }
    // A leaf either side, half hidden under the blooms.
    const next = lie(t + .5 / flowers), s2 = new T.Vector3().crossVectors(next.way, next.out);
    c.placeOn(next.at.clone().addScaledVector(next.out, -proud * .35), next.out.clone().addScaledVector(s2, -zig * .35).normalize(), 0, 1);
    const way = s2.multiplyScalar(-zig), local = way.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), next.out.clone().addScaledVector(way, .35).normalize()).invert()), a = Math.atan2(local.x, local.z) + .3 * sin(i * 3), ca = cos(a), sa = sin(a);
    sheet(c, 6, 10, (u, v, out) => { const s = u * 2 - 1, w = .34 * pow(sin(PI * (.04 + .94 * v)), .8), x = s * w, z = .2 + 1.35 * v, y = .12 * sin(v * 3) - .18 * v * v + .12 * abs(s) * (1 - v * .5); out.set((x * ca + z * sa) * size, y * size, (z * ca - x * sa) * size); }, .025 * size,
      (u, v) => { const s = abs(u * 2 - 1); return mixed(mixed(leaf, stem, .35 * v), pale, .75 * (1 - smoothstep(s, .02, .14)) + .3 * pow(abs(sin(v * 24 + s * 5)), 14)); }, 'fruit', { soft: .1 });
  }
  c.place();
  const material = livingMaterial(), lei = new T.Group(), loop = part('loop', c, material), reach = size * 1.5;
  poses(loop, { swing: p => { const k = slack(wearer, p.y); return [k * k * reach, 0, 0]; }, lift: p => { const k = slack(wearer, p.y), d = Math.hypot(p.x, p.z) + .05; return [p.x / d * k * reach * .5, k * k * reach * .95, -k * reach * .55]; } });
  const one = new Clay(); petal(one, 0, size * .9, true, HIBISCUS[0]!, 2, 1.4); const at = lie(.06), loose = part('petal', one, material, [at.at.x, at.at.y - size * .6, at.at.z - size * .8], false); loose.visible = false;
  lei.add(loop, loose); lei.name = 'flower-lei'; return lei;
}
