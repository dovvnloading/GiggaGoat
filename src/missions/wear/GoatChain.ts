import * as T from 'three';
import { Clay, noise, type V3 } from '../Clay';
import { livingMaterial } from '../finish';
import { ink, mixed, part, poses, type Wearer } from './kit';
import { necklace, slack } from './necklace';

const { sin, cos, PI, max, abs } = Math;
const FITS: Record<Wearer, { links: number; bar: number; coin: number; proud: number }> = {
  goat: { links: 27, bar: .0125, coin: .125, proud: .016 },
  roman: { links: 31, bar: .0074, coin: .07, proud: .009 },
};

/** The G.O.A.T. Chain. Each link is a bent bar threaded through the next; the medal hangs from its own ring. */
export function makeGoatChain(wearer: Wearer): T.Group {
  const { links, bar, coin: r, proud } = FITS[wearer], lie = necklace(wearer, proud), gold = ink(0xffc238), bright = ink(0xffe08a), old = ink(0x9a5e12), purple = ink(0x5b1fb0), dark = ink(0x2a0f55);
  const metal = (p: T.Vector3): T.Color => mixed(mixed(gold, bright, .5 * noise(p.x * 26, p.y * 26, p.z * 26)), old, .4 * T.MathUtils.smoothstep(noise(p.x * 40 + 5, p.y * 40, p.z * 40), .6, .9));
  const c = new Clay(), material = livingMaterial(), chain = new T.Group(), frame = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler();
  let total = 0; for (let i = 0, last = lie(0).at; i < 200; i++) { const p = lie((i + 1) / 200).at; total += p.distanceTo(last); last = p; }
  const long = total / links * .5 + bar * 1.12, wide = bar * 2.15;
  for (let i = 0; i < links; i++) {
    const spot = lie((i + .5) / links), side = new T.Vector3().crossVectors(spot.way, spot.out);
    q.setFromRotationMatrix(frame.makeBasis(side, spot.way, spot.out)).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), (i % 2 ? 1 : -1) * PI / 4 + .12 * sin(i * 2.7))); e.setFromQuaternion(q);
    c.place(spot.at.toArray(), [e.x, e.y, e.z]);
    // A stadium-shaped link with flattened, polished flanks.
    c.surface(56, 14, (u, v, out) => {
      const a = u * PI * 2, b = v * PI * 2, x = cos(a), y = sin(a), n = Math.hypot(x / wide, y / long), cx = Math.sign(x) * abs(x) ** .72 * wide, cy = Math.sign(y) * abs(y) ** .86 * long, nx = x / wide / n, ny = y / long / n;
      const thick = bar * (1 - .1 * cos(b * 2)); out.set(cx + nx * cos(b) * thick, cy + ny * cos(b) * thick, sin(b) * bar * .92);
    }, (_, __, p) => metal(p), 'gold');
  }
  c.place();
  const loop = part('links', c, material); poses(loop, { swing: p => { const k = slack(wearer, p.y); return [k * k * r * .9, 0, 0]; }, jump: p => { const k = slack(wearer, p.y); return [0, k * r * .8, -k * r * .35]; } });
  const m = new Clay(), z = -r * .16;
  // Bail and jump ring.
  m.surface(40, 12, (u, v, out) => { const a = u * PI * 2, b = v * PI * 2; out.set(sin(b) * r * .055, -r * .1 + cos(a) * r * (.17 + .05 * cos(b)), z + sin(a) * r * (.17 + .05 * cos(b))); }, (_, __, p) => metal(p), 'gold');
  const y0 = -r * 1.36; m.place([0, y0, z], [-PI / 2, 0, 0], r);
  m.turned([[0, -.16], [.86, -.16], [.98, -.1], [1, 0], [.98, .1], [.9, .14], [.9, .14], [.8, .1], [.78, .03], [.78, .03], [0, .03]], (_, __, p) => metal(p.clone().multiplyScalar(.5)), 'gold', 90, 6);
  m.turned([[0, .034], [.5, .038], [.775, .034]], (_, __, p) => mixed(purple, dark, .6 * T.MathUtils.smoothstep(Math.hypot(p.x, p.z), .35, .78)), 'icing', 72, 6);
  // Milled dots round the rim, then brilliant-cut stones with flat faces.
  for (let i = 0; i < 48; i++) { const a = i / 48 * PI * 2; m.ball([sin(a) * .95, .125, cos(a) * .95], [.026, .024, .026], bright, 'gold', 8); }
  const gem = (x: number, y: number, h: number, s: number, hue: T.Color): void => {
    const g = new T.BufferGeometry(), points: number[] = [], n = 8, ring = (d: number, up: number, off: number): V3[] => Array.from({ length: n }, (_, i) => { const a = (i + off) / n * PI * 2; return [x + cos(a) * d * s, h + up * s, y + sin(a) * d * s]; });
    const table = ring(.55, .52, 0), crown = ring(.86, .3, .5), girdle = ring(1, .05, 0), face = (...t: V3[]): void => { for (let i = 2; i < t.length; i++) points.push(...t[0]!, ...t[i]!, ...t[i - 1]!); };
    face(...table); for (let i = 0; i < n; i++) { const j = (i + 1) % n; face(table[i]!, crown[i]!, table[j]!); face(crown[i]!, girdle[i]!, girdle[j]!); face(table[j]!, crown[i]!, crown[j]!); face(crown[i]!, girdle[j]!, crown[j]!); }
    g.setAttribute('position', new T.Float32BufferAttribute(points, 3)); g.computeVertexNormals(); const nn = g.getAttribute('normal') as T.BufferAttribute; for (let i = 0; i < nn.count; i++) if (nn.getY(i) < 0) nn.setXYZ(i, -nn.getX(i), -nn.getY(i), -nn.getZ(i));
    m.mesh(g, (_, w) => mixed(hue, ink(0xffffff), .02 + .3 * abs(sin(w.x * 9 + w.z * 5))), 'gloss');
  };
  const stones = [0xe0103c, 0x0a7fe8, 0x0fae4e, 0xf4f8ff].map(ink);
  for (let i = 0; i < 12; i++) { const a = (i + .5) / 12 * PI * 2; gem(sin(a) * .845, cos(a) * .84, .125, .082, stones[i % 4]!); }
  // The raised G: a squared bar bent into a letter, seen from the front.
  const G: V3[] = []; for (let i = 0; i <= 16; i++) { const a = .82 + i / 16 * 4.72; G.push([-cos(a) * .47, .1, sin(a) * .5]); } G.push([-.46, .1, .0], [-.3, .1, -.0], [-.06, .1, -.0]);
  m.loft(G, [.105, .115, .115, .115, .1], [.085, .09, .09, .09, .085], (_, a, p) => mixed(metal(p), old, .5 * max(0, -sin(a))), 'gold', { rings: 110, sides: 20, side: [0, 1, 0], caps: [.012, .012], bump: (_, a) => 1 / Math.max(abs(cos(a)), abs(sin(a))) ** .55 });
  // Horns that curl up and out over the rim.
  for (const s of [-1, 1]) {
    const horn: V3[] = [[s * .3, .02, .86], [s * .5, .06, 1.2], [s * .92, .1, 1.32], [s * 1.26, .1, 1.06], [s * 1.24, .1, .74], [s * 1.02, .12, .72], [s * .98, .13, .88]];
    m.loft(horn, [.17, .17, .15, .12, .085, .05, .015], [.15, .15, .135, .11, .08, .045, .015], (t, _, p) => mixed(metal(p), old, .55 * max(0, sin(t * 88)) ** 4), 'gold', { rings: 96, sides: 18, side: [0, 1, 0], caps: [.02, .05], bump: t => 1 + .075 * sin(t * 88) });
  }
  m.place();
  const front = lie(0).at, medal = part('pendant', m, material, [front.x, front.y - bar * .5, front.z - bar * 1.4]); chain.add(loop, medal); chain.name = 'goat-chain'; return chain;
}
