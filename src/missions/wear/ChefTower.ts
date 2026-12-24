import * as T from 'three';
import { Clay, bell, noise, type V3 } from '../Clay';
import { livingMaterial } from '../finish';
import { ink, mixed, part, poses, type Wearer } from './kit';

const { smoothstep, lerp } = T.MathUtils;
const { sin, cos, PI, max, pow, abs } = Math;

interface TowerFit { wide: number; deep: number; y: number; z: number; tip: number; band: number; neck: number; puff: number; lean: number }
/** Goat: a slim stem clears both horns before the first puff opens out. Roman: a low band on his hairline and the puffs start straight above it. */
const FITS: Record<Wearer, TowerFit> = {
  goat: { wide: .2, deep: .212, y: -.03, z: .025, tip: .03, band: .13, neck: .1, puff: .3, lean: .26 },
  roman: { wide: .137, deep: .158, y: -.012, z: .004, tip: .1, band: .075, neck: .02, puff: .205, lean: .17 },
};
const PUFFS = [1, .97, .84, .66] as const;

/** The Leaning Tower of Chef: one continuous hat, four gathered puffs high, propped up with two spoons and a peg. */
export function makeChefTower(wearer: Wearer): T.Group {
  const fit = FITS[wearer], { wide, deep, band, neck, puff, lean } = fit, c = new Clay();
  const white = ink(0xfdfaf2), warm = ink(0xe9dfca), shade = ink(0xa99f98), wood = ink(0xd19a58), dark = ink(0x74451f), steel = ink(0xc3c9cf);
  const rise = PUFFS.map(p => puff * (.8 - .03 * p) * p), top = band + neck + rise.reduce((a, b) => a + b, 0), reach = top * 1.02;
  /** The tower's own bend, before it sways. */
  const middle = (y: number): number => lean * pow(max(0, y - band) / reach, 1.55);
  const PLEATS = 30;
  // v runs from the inside of the band, round its hem, up the band and over every puff to the button on top.
  c.surface(168, 176, (u, v, out) => {
    const a = u * PI * 2; let y: number, r: number, folds = 0;
    if (v < .16) {
      const h = v < .04 ? 1 - v / .04 : (v - .04) / .12, inside = v < .04, pleat = ((u * PLEATS + h * .15) % 1 + 1) % 1;
      y = h * band; r = inside ? .95 : 1 + .035 * pow(pleat, 1.6) - .02 * smoothstep(pleat, .9, 1) + .02 * bell(h - .06, .07) + .02 * bell(h - .95, .06);
    } else {
      const t = (v - .16) / .84; let start = band, i = 0, share = t * (reach - band) / (reach - band);
      const stem = .06; if (share < stem) { const h = share / stem; y = band + neck * h; r = 1 - .1 * sin(h * PI) + .02 * cos(a * 21) * sin(h * PI); }
      else {
        share = (share - stem) / (1 - stem) * 4; i = Math.min(3, Math.floor(share)); const h = share - i, p = PUFFS[i]!;
        start = band + neck; for (let j = 0; j < i; j++) start += rise[j]!;
        // Each puff is a cushion: it starts tucked underneath itself, rolls out over the one below and is drawn back in at the top.
        const last = i === 3, size = (j: number): number => puff * PUFFS[j]! / ((wide + deep) / 2), roll = (j: number, t: number): [number, number] => {
          const f = lerp(-2.35, j === 3 ? PI / 2 : 1.95, t), x = cos(f), base = start + (j > i ? rise[i]! : 0) + rise[j]! * .5;
          return [size(j) * (j === 3 && f > 0 ? 1 - .45 * (1 - x) - .55 * pow(1 - x, 5) : .56 + .44 * (x < 0 ? x : pow(x, .8))), base + rise[j]! * .74 * sin(f)];
        };
        [r, y] = roll(i, h); const pinch = pow(abs(cos(h * PI)), 2.2);
        if (!last && h > .88) { const [r2, y2] = roll(i + 1, 0), t = smoothstep(h, .88, 1); r = lerp(r, r2, t); y = lerp(y, y2, t); }
        if (i === 0 && h < .12) { const t = smoothstep(h, 0, .12); r = lerp(1, r, t); y = lerp(start, y, t); }
        folds = (.012 + .13 * pinch) * (cos(a * (13 - i) + i * 1.7 + 1.1 * sin(a * 2 + i)) * .62 + cos(a * (22 - i * 2) + h * 2 + i) * .38) * (last && h > .5 ? 1 - .8 * h : 1);
        r *= 1 + folds + .17 * noise(cos(a) * 1.7 + i * 7, h * 1.8, sin(a) * 1.7) - .085;
      }
    }
    out.set(sin(a) * wide * r + middle(y), y - (y > band ? .06 * lean * sin(a) * smoothstep(y, band, top) : 0), -cos(a) * deep * r);
  }, (u, v) => {
    if (v < .16) { const pleat = ((u * PLEATS + (v - .04) * 1.25) % 1 + 1) % 1; return mixed(white, shade, v < .04 ? .55 : .75 * smoothstep(pleat, .82, 1) + .25 * (1 - smoothstep(pleat, 0, .16))); }
    const t = (v - .16) / .84; if (t < .06) return mixed(warm, shade, .35);
    const share = (t - .06) / .94 * 4, h = share - Math.floor(Math.min(3.999, share)), a = u * PI * 2, i = Math.min(3, Math.floor(share)), fold = cos(a * (13 - i) + i * 1.7 + 1.1 * sin(a * 2 + i));
    return mixed(mixed(white, warm, .5 * noise(cos(a) * 3, share * 2, sin(a) * 3)), shade, (i === 3 && h > .6 ? 0 : .8 * pow(abs(cos(h * PI)), 5)) + .3 * smoothstep(-fold, .2, 1) * pow(abs(cos(h * PI)), 1.5));
  }, 'canvas');
  // The covered button that gathers the crown.
  const tipX = middle(top); c.ball([tipX, top - puff * .02, 0], [puff * .13, puff * .075, puff * .13], white, 'canvas', 28);
  const grain = (_: number, __: number, p: T.Vector3): T.Color => mixed(wood, dark, .55 * noise(p.x * 30, p.y * 7, p.z * 30));
  // Two wooden spoons lashed in as scaffolding, on the side it wants to fall towards.
  const prop = (from: V3, to: V3, size: number): void => {
    const a = new T.Vector3(...from), b = new T.Vector3(...to), way = b.clone().sub(a).normalize(), end = b.clone().addScaledVector(way, size * .17);
    c.loft([from, a.clone().lerp(b, .5).toArray(), to], [size * .034, size * .027, size * .032], [size * .034, size * .027, size * .032], grain, 'wood', { rings: 26, sides: 16, side: [0, 0, 1], caps: [.03, .02] });
    c.placeOn(end, way, .5).surface(32, 22, (u, v, out) => {
      const x = u * PI * 2, b2 = v * PI, dish = cos(x) > 0 ? .55 * sin(b2) * cos(x) ** 2 : 0;
      out.set(cos(x) * sin(b2) * size * .055 * (1 - dish * 1.5), -cos(b2) * size * .19, sin(x) * sin(b2) * size * .095);
    }, (_, __, p) => grain(0, 0, p), 'wood').place();
  };
  const s = puff * 3.1, hold = band + neck;
  prop([wide * 1.05, band * .35, -deep * .32], [middle(hold + rise[0]! + rise[1]! * .6) + puff * .93, hold + rise[0]! + rise[1]! * .72, -deep * .3], s);
  prop([wide * .98, band * .45, deep * .48], [middle(hold + rise[0]! * 1.05) + puff * 1.04, hold + rise[0]! * 1.12, deep * .52], s * .92);
  // A clothes peg nips the top puff to the one underneath.
  const pegY = hold + rise[0]! + rise[1]! + rise[2]! * .98, px = middle(pegY), pz = -puff * .81, w = puff * .1;
  for (const side of [-1, 1]) c.place([px + side * w * .42, pegY, pz], [.35, 0, side * -.07]).block([0, 0, 0], [w * .62, puff * .46, w * .95], w * .14, p => mixed(ink(0xd9a765), dark, .4 * noise(p.x * 40, p.y * 8, p.z * 40)), 'wood', { fill: 3, bend: p => { p.x -= side * w * .3 * smoothstep(-p.y, .02 * puff, .2 * puff); } });
  c.place([px, pegY, pz], [.35, 0, 0]);
  for (let i = -2; i <= 2; i++) c.surface(28, 8, (u, v, out) => { const x = u * PI * 2, y = v * PI * 2; out.set(i * w * .15, cos(x) * w * (.42 + .085 * cos(y)), sin(x) * w * (.62 + .085 * cos(y))); out.x += sin(y) * w * .085; }, () => steel, 'steel');
  c.place();
  const cloth = livingMaterial(), tower = part('tower', c, cloth), hat = new T.Group();
  const bent = (p: T.Vector3): number => pow(max(0, p.y - band * .8) / top, 1.5) * top;
  poses(tower, { left: p => [bent(p), -.12 * bent(p) * p.x / puff * .4, 0], ahead: p => [0, .1 * bent(p) * p.z / puff * .4, bent(p)] });
  // Flour that jumps out of the pleats on landing.
  const f = new Clay(); let seed = 11; const roll = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 170; i++) { const a = i * 2.4, r = puff * (.008 + .034 * roll() ** 3), d = .92 + .42 * roll(); f.ball([sin(a) * wide * 1.25 * d, (roll() - .4) * puff * .8, -cos(a) * deep * 1.25 * d], [r, r * .85, r], white, 'snow', 5); }
  const flour = part('flour', f, cloth, [0, band + neck * .5, 0], false); flour.visible = false;
  const seat = new T.Group(); seat.position.set(0, fit.y, fit.z); seat.rotation.x = fit.tip; seat.add(tower, flour);
  hat.add(seat); hat.name = 'chef-tower'; return hat;
}
