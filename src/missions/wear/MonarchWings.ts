import * as T from 'three';
import { Clay, noise, type V3 } from '../Clay';
import { livingMaterial } from '../finish';
import { ink, mixed, part, poses, sheet, type Wearer } from './kit';

const { smoothstep, lerp } = T.MathUtils;
const { sin, cos, PI, max, min, pow, abs } = Math;
const fade = (x: number, from: number, to: number): number => 1 - smoothstep(x, from, to);

interface Blade { /** Swing from straight out towards the tail, in radians: leading edge, trailing edge. */ lead: number; trail: number; /** Reach from the root at even steps between them. */ reach: readonly number[] }
interface WingFit { upper: Blade; lower: Blade; root: V3; size: number; tuft: V3 }
/** Goat: swept to the sides, clear of his horns. Roman: raised between the shoulder blades, clear of his arms. */
const FITS: Record<Wearer, WingFit> = {
  goat: { upper: { lead: -.2, trail: .86, reach: [.7, .755, .735, .665, .59, .545, .525] }, lower: { lead: .62, trail: 1.42, reach: [.5, .56, .575, .555, .5, .42, .33] }, root: [.035, .03, .08], size: 1, tuft: [.1, .06, .16] },
  roman: { upper: { lead: -.98, trail: .22, reach: [.66, .72, .7, .62, .54, .49, .47] }, lower: { lead: .06, trail: 1.14, reach: [.44, .5, .53, .52, .48, .42, .34] }, root: [.022, .025, -.02], size: .92, tuft: [.066, .042, .13] },
};
const ORANGE = ink(0xff7a12), AMBER = ink(0xffb52e), RUST = ink(0xc9430c), BLACK = ink(0x17100f), WHITE = ink(0xfff8ea), DUSK = ink(0x33201b);

/** One wing, right-hand side, hinged at its root with the leading edge to the front (−z). */
function blade(c: Clay, b: Blade, size: number, upper: boolean, seed: number): void {
  const curve = new T.CatmullRomCurve3(b.reach.map((r, i) => new T.Vector3(i / (b.reach.length - 1), r, 0))), p = new T.Vector3(), reach = (u: number): number => curve.getPoint(min(1, max(0, u)), p).y * size;
  const cells = upper ? 8 : 7, span = b.trail - b.lead;
  const shape = (u: number, v: number, out: T.Vector3): T.Vector3 => {
    const a = b.lead + span * u, scallop = 1 - (.012 + .012 * sin(u * 9 + seed)) * (1 - abs(sin(u * PI * cells))), r = reach(u) * (.035 + .965 * v) * scallop;
    // Domed along the front edge, softly pleated between the veins.
    const lift = size * (.05 * sin(v * 2.4) * (1 - u * .6) - .035 * v * v + .0045 * v * abs(sin(u * PI * cells)) + .012 * v * sin(u * 5 + seed));
    return out.set(cos(a) * r, lift, sin(a) * r);
  };
  const gap = (u: number, v: number): number => { const x = u * cells, near = abs(x - Math.round(x)) / cells * span * reach(u) * v; return Math.round(x) % cells === 0 ? near * .6 : near; };
  sheet(c, upper ? 72 : 60, 46, shape, .0045 * size, (u, v, side) => {
    const r = reach(u) * v, edge = reach(u) - r, vein = v > .44 ? fade(gap(u, v), .005 * size, .012 * size) : 0, border = .068 * size * (1 + (upper ? 1.3 * pow(max(0, 1 - u * 3), 2) : 0));
    const margin = max(fade(edge, border * .85, border * 1.15), fade(min(u, 1 - u) * span * r, .009 * size, .02 * size)), dust = noise(u * 40, v * 40, seed), glow = pow(sin(PI * min(1, v * 1.05)), 1.2);
    const cloth = mixed(mixed(mixed(ORANGE, AMBER, .5 * glow * (upper ? 1 : .7) + .25 * dust), RUST, .55 * fade(v, 0, .35) + .2 * fade(gap(u, v), 0, .035 * size)), WHITE, side ? .2 : 0);
    return mixed(cloth, mixed(BLACK, DUSK, .6 * dust), max(vein, margin));
  }, 'petal', { soft: .02 });
  // Raised veins, a closed cell near the root, and the stout front edge.
  const line = (from: [number, number], to: [number, number], r0: number, r1: number): void => {
    const path: V3[] = Array.from({ length: 7 }, (_, i) => { const t = i / 6; return shape(lerp(from[0], to[0], smoothstep(t, 0, 1)), lerp(from[1], to[1], t), new T.Vector3()).toArray(); });
    c.loft(path, [r0 * size, r1 * size], [r0 * size * 1.5, r1 * size * 1.5], BLACK, 'husk', { rings: 16, sides: 6, caps: [0, .002] });
  };
  line([0, 0], [0, .98], .0105, .0045); line([1, 0], [1, .97], .006, .003);
  const c0 = upper ? .2 : .25, c1 = upper ? .68 : .75, close = .44;
  line([.3, 0], [c0, close], .007, .0055); line([.6, 0], [c1, close], .0065, .005);
  { const path: V3[] = Array.from({ length: 9 }, (_, i) => { const t = i / 8; return shape(lerp(c0, c1, t), close + .05 * sin(t * PI), new T.Vector3()).toArray(); }); c.loft(path, [.0055 * size, .0055 * size], [.009 * size, .009 * size], BLACK, 'husk', { rings: 16, sides: 6 }); }
  for (let i = 1; i < cells; i++) { const u = i / cells, inside = u > c0 && u < c1; line([inside ? u : u < c0 ? .24 * u / c0 : lerp(.62, 1, (u - c1) / (1 - c1)), inside ? close + .05 * sin((u - c0) / (c1 - c0) * PI) : .06], [u, .96], .0052, .003); }
  // Two rows of powder-white spots in the dark border, thick enough to show on both faces.
  const dots = upper ? 19 : 17, n = new T.Vector3(0, 1, 0);
  for (const row of [0, 1]) for (let i = 0; i < dots; i++) {
    const u = (i + .5 + row * .5) / (dots + .5), depth = size * (row ? .046 : .019), v = 1 - depth / reach(u), s = size * (row ? .0085 : .0058) * (.8 + .4 * noise(i * 3.1, row, seed)); if (gap(u, v) < s * .55) continue;
    c.placeOn(shape(u, v, new T.Vector3()), n, -(b.lead + span * u), 1).ball([0, 0, 0], [s, .0052 * size, s * .8], WHITE, 'petal', 8).place();
  }
  if (upper) for (let i = 0; i < 6; i++) { const u = .05 + .035 * i, v = .74 - .035 * i; c.placeOn(shape(u, v, new T.Vector3()), n, -(b.lead + span * u), 1).ball([0, 0, 0], [size * .017, .0055 * size, size * .009], i % 2 ? WHITE : AMBER, 'petal', 10).place(); }
}

/** Monarch Wings: four veined wings on furry roots, bending as they beat, shedding a little orange dust. */
export function makeMonarchWings(wearer: Wearer): T.Group {
  const { upper, lower, root, size, tuft } = FITS[wearer], material = livingMaterial(), wings = new T.Group(), seat = new T.Group();
  for (const side of [1, -1]) for (const which of ['lower', 'upper'] as const) {
    const c = new Clay(); if (side < 0) c.place([0, 0, 0], [0, 0, 0], 1);
    blade(c, which === 'upper' ? upper : lower, size, which === 'upper', which === 'upper' ? 1.3 : 4.1);
    // The left pair is the right pair seen in a mirror, turned inside out so it still faces outwards.
    if (side < 0) flip(c);
    const mesh = part(which + (side < 0 ? '-left' : '-right'), c, material, [side * root[0], root[1] - (which === 'lower' ? .006 : 0), root[2] + (which === 'lower' ? .035 * size : 0)]);
    poses(mesh, { bow: p => { const d = Math.hypot(p.x, p.z) / size; return [-Math.sign(p.x) * .1 * d * d * size, .3 * d * d * size, 0]; } }); seat.add(mesh);
  }
  // Fur where the wings join: a soft pad with hundreds of fine tufts combed backwards.
  const f = new Clay(), [w, h, l] = tuft, brown = ink(0x2c1b17), tip = ink(0x7a4a2c), gold = ink(0xf5a53a); let seed = 11; const roll = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const middle: V3 = [0, 0, root[2] + l * .25]; f.ball(middle, [w, h, l], () => brown, 'wool', 34);
  const way = new T.Vector3(), at = new T.Vector3();
  for (let i = 0; i < 440; i++) {
    const y = roll() * 1.05 - .05, a = roll() * PI * 2, r = Math.sqrt(max(0, 1 - y * y)); way.set(cos(a) * r, y, sin(a) * r); at.set(way.x * w, way.y * h, way.z * l).add(new T.Vector3(...middle));
    const out = way.clone().divide(new T.Vector3(w, h, l)).normalize(), long = h * (.42 + .3 * roll()), end = at.clone().addScaledVector(out, long * .75).add(new T.Vector3(0, -.1 * long, long * .75)), mid = at.clone().lerp(end, .5).addScaledVector(out, long * .22), band = sin((at.z - middle[2]) / l * 7) > .35;
    f.loft([at.toArray(), mid.toArray(), end.toArray()], [h * .1, h * .075, .0004], [h * .1, h * .075, .0004], t => mixed(brown, band ? gold : tip, .25 + .75 * t), 'wool', { rings: 4, sides: 5, caps: [0, 0] });
  }
  seat.add(part('fur', f, material)); if (wearer === 'roman') { seat.rotation.x = PI / 2; seat.position.set(0, .1, .012); }
  const d = new Clay(); for (let i = 0; i < 46; i++) { const s = roll() < .5 ? -1 : 1, x = s * (.2 + .45 * roll()) * size, z = (roll() - .3) * .5, y = .12 * (roll() - .5), k = .0045 + .005 * roll(); d.ball(wearer === 'goat' ? [x, y, z + .1] : [x, .1 - z, .1 + y], [k, k, k], [ORANGE, AMBER, WHITE][i % 3]!, 'glow', 5); }
  const dust = part('dust', d, material, [0, 0, 0], false); dust.visible = false;
  wings.add(seat, dust); wings.name = 'butterfly-wings'; return wings;
}
const mirrored = new WeakSet<Clay>();
function flip(c: Clay): void {
  if (mirrored.has(c)) return; mirrored.add(c); const build = c.geometry.bind(c);
  c.geometry = () => {
    const g = build(), at = g.getAttribute('position') as T.BufferAttribute, way = g.getAttribute('normal') as T.BufferAttribute, order = g.getIndex()!;
    for (let i = 0; i < at.count; i++) { at.setX(i, -at.getX(i)); way.setX(i, -way.getX(i)); }
    for (let i = 0; i < order.count; i += 3) { const a = order.getX(i); order.setX(i, order.getX(i + 1)); order.setX(i + 1, a); }
    g.computeBoundingBox(); g.computeBoundingSphere(); return g;
  };
}
