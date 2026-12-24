import * as T from 'three';
import { Clay, bell, noise } from './Clay';

const { smoothstep, lerp, clamp } = T.MathUtils, { sin, cos, abs, PI, min } = Math;
const ink = (hex: number): T.Color => new T.Color(hex);
const dry = ink(0xe6c68c), damp = ink(0xb98e55), wet = ink(0x86633a), stick = ink(0xc9a071), shell = ink(0xffe9dc), blush = ink(0xf2a08e);
const sand = (p: T.Vector3): T.Color => wet.clone().lerp(damp, smoothstep(p.y, 0, .22)).lerp(dry, .75 * smoothstep(p.y + .35 * noise(p.x * 5, p.y * 5, p.z * 5), .35, 1));
const gritty = (x: number, y: number, z: number): number => .012 * noise(x * 22, y * 22, z * 22) + .02 * noise(x * 6, y * 6, z * 6);

interface TowerPlan { x: number; z: number; r: number; h: number; peak?: boolean; flag?: number }
interface Plan { towers: TowerPlan[]; walls: Array<readonly [number, number]> }
const PLANS: Plan[] = [
  { towers: [{ x: -.5, z: -.3, r: .24, h: .62 }, { x: .5, z: -.3, r: .24, h: .62 }, { x: 0, z: .3, r: .32, h: .95, flag: 0xd6402f }], walls: [[0, 1], [0, 2], [1, 2]] },
  { towers: [{ x: -.48, z: .42, r: .21, h: .5 }, { x: .48, z: .42, r: .21, h: .5 }, { x: -.48, z: -.42, r: .21, h: .5 }, { x: .48, z: -.42, r: .21, h: .5 }, { x: 0, z: 0, r: .3, h: 1.12, peak: true, flag: 0x2f7fc4 }], walls: [[0, 1], [1, 3], [3, 2], [2, 0]] },
  { towers: [{ x: -.42, z: -.1, r: .27, h: .8, peak: true, flag: 0xf0b429 }, { x: .36, z: .18, r: .23, h: .58 }, { x: .3, z: -.44, r: .2, h: .42 }], walls: [[0, 1], [1, 2], [2, 0]] },
];
/** Straight out of the bucket: tapered, ribbed by the mould, with a notched top. */
function tower(c: Clay, { r, h, peak }: TowerPlan): void {
  c.surface(56, 36, (u, v, out) => {
    const a = u * PI * 2, up = min(1, v / .72), inn = smoothstep(v, .72, .8), over = clamp((v - .8) / .2, 0, 1), rib = 1 + .035 * smoothstep(cos(a * 12), .2, .7) * smoothstep(up, .05, .12) * (1 - smoothstep(up, .8, .86));
    const lip = .07 * smoothstep(up, .84, .88), notch = smoothstep(cos(a * 7), -.15, .2), radius = r * (1.16 - .2 * up + lip) * rib, y = up * h + notch * .1 * r / .25 * smoothstep(up, .93, 1);
    const top = lerp(radius, r * .74, inn) * (1 - over), high = lerp(y, h * .985, inn);
    const n = gritty(cos(a) + r * 9, y * 2, sin(a)); out.set(cos(a) * (top + n), high + n * .6, sin(a) * (top + n));
  }, (_, __, p) => sand(p), 'sand');
  if (peak) c.surface(36, 18, (u, v, out) => { const a = u * PI * 2, k = (1 - v) ** .9, n = gritty(cos(a) * 2, v * 3, sin(a) * 2), swirl = .03 * sin(a * 2 + v * 17) * (1 - v); out.set(cos(a) * (r * .8 * k + n * k + swirl * k), h * .96 + v * r * 2.1, sin(a) * (r * .8 * k + n * k + swirl * k)); }, (_, __, p) => sand(p), 'sand');
  // Shells pressed in for windows, each one a little ribbed fan.
  for (const [a, y] of [[PI / 2, .62], [PI / 2 + 2, .55], [PI / 2 - 2, .7]] as const) {
    c.surface(20, 6, (u, v, out) => { const s = (u > .5 ? (1 - u) * 2 : u * 2) - .5, fan = s * 2.1, q = v * r * .36, cup = (u > .5 ? -.004 : .014) * sin(v * PI) + r * 1.045 * (1.16 - .2 * y); out.set(0, 0, 0); const x = sin(fan) * q, yy = cos(fan) * q + y * h - r * .12; out.set(cos(a) * cup - sin(a) * x, yy, sin(a) * cup + cos(a) * x); },
      (u, v) => shell.clone().lerp(blush, .8 * smoothstep(v, .3, 1) * (.5 + .5 * cos(u * PI * 28))), 'pearl');
  }
}
export interface Castle { root: T.Group; /** 0 whole, 1 flat. */ crumble(t: number, away: number): void }
interface Cut { base: T.BufferGeometry; heap: T.BufferGeometry; towers: T.BufferGeometry[]; flags: Array<T.BufferGeometry | undefined> }
const cuts: Array<Cut | undefined> = [];

function build(plan: Plan): Cut {
  const base = new Clay(), heap = new Clay();
  // A trampled mound with a moat round it, and a bank of dug-out sand beyond that.
  base.surface(64, 26, (u, v, out) => {
    const a = u * PI * 2, r = v * 1.28 * (1 + .05 * noise(cos(a) * 3, sin(a) * 3, 2)), y = .07 * (1 - smoothstep(r, .78, .88)) - .05 * bell(r - .97, .09) + .06 * bell(r - 1.13, .07) - .08 * smoothstep(r, 1.16, 1.28); out.set(cos(a) * r, y + .035 * noise(cos(a) * r * 6, 1, sin(a) * r * 6) + .045 * (1 - smoothstep(r, 1.18, 1.28)), sin(a) * r);
  }, (_, v, p) => sand(p).lerp(wet, .8 * bell(v * 1.28 - .97, .09)), 'sand');
  for (const [i, j] of plan.walls) {
    const a = plan.towers[i]!, b = plan.towers[j]!, long = Math.hypot(b.x - a.x, b.z - a.z), way = Math.atan2(b.x - a.x, b.z - a.z), high = min(a.h, b.h) * .52;
    base.place([(a.x + b.x) / 2, 0, (a.z + b.z) / 2], [0, way, 0]);
    base.surface(28, 30, (u, v, out) => {
      const s = u * PI * 2, z = (v - .5) * long * .96, x = cos(s), y = sin(s), k = (abs(x) ** 7 + abs(y) ** 7) ** (-1 / 7), notch = smoothstep(sin(z * 34), -.2, .2), n = gritty(x * 3, y * 3 + i, z * 4), end = Math.sqrt(1 - abs(v * 2 - 1) ** 14);
      const yy = clamp(y * k, -1, 1); out.set((clamp(x * k, -1, 1) * (.085 - .02 * yy) + n * x) * end, (yy * .5 + .5) * (high + .055 * notch * smoothstep(yy, .7, 1)) * (end || .001) + n * .5, z);
    }, (_, __, p) => sand(p), 'sand');
  }
  base.place();
  heap.surface(48, 20, (u, v, out) => { const a = u * PI * 2, r = v * 1.02, lump = noise(cos(a) * r * 4 + 3, 2, sin(a) * r * 4); out.set(cos(a) * r, .3 * (1 - v * v) ** 1.4 * (.55 + .8 * lump) + .03 * noise(cos(a) * r * 16, 3, sin(a) * r * 16) * (1 - v) - .01, sin(a) * r); }, (_, __, p) => sand(p), 'sand');
  for (let i = 0; i < 13; i++) { const a = i * 2.4, r = .25 + .6 * ((i * .618) % 1), s = .05 + .06 * ((i * .37) % 1); heap.ball([cos(a) * r, .1 + .1 * (1 - r), sin(a) * r], [s, s * .8, s], sand, 'sand', 12, (x, y, z) => .8 + .5 * noise(x * 3 + i, y * 3, z * 3)); }
  return { base: base.geometry(), heap: heap.geometry(), towers: plan.towers.map(t => { const c = new Clay(); tower(c, t); return c.geometry(); }), flags: plan.towers.map(t => {
    if (!t.flag) return undefined;
    const c = new Clay(), paper = ink(t.flag), fold = paper.clone().lerp(ink(0xffffff), .75);
    c.loft([[0, -.1, 0], [.004, .2, 0], [0, .5, 0]], [.0095, .0085, .006], [.0095, .0085, .006], stick, 'wood', { rings: 12, sides: 9, side: [0, 0, 1], caps: [.02, .03] });
    // Folded paper, creased down the middle and curling at the tip.
    c.surface(12, 8, (u, v, out) => { const x = u * .3; out.set(x + .008, .47 - v * .17 * (1 - u * .92) - .085 * u, .02 * sin(u * 7) * u + .035 * u * u + (abs(v - .5) < .1 ? .006 : 0)); }, (u, v) => (abs(v - .5) < .16 && u < .62 ? fold : paper).clone().multiplyScalar(.9 + .1 * sin(u * 9)), 'matte', true);
    return c.geometry();
  }) };
}
/** A rival castle in damp packed sand. Three designs. The doorway side faces +Z. */
export function makeCastle(material: T.Material, design: number): Castle {
  const n = ((design % PLANS.length) + PLANS.length) % PLANS.length, plan = PLANS[n]!, cut = cuts[n] ??= build(plan), root = new T.Group(); root.name = 'Sandcastle';
  const add = (g: T.BufferGeometry, to: T.Object3D = root): T.Mesh => { const m = new T.Mesh(g, material); m.castShadow = m.receiveShadow = true; to.add(m); return m; };
  const base = add(cut.base), heap = add(cut.heap), towers = plan.towers.map((t, i) => { const g = new T.Group(); g.position.set(t.x, 0, t.z); add(cut.towers[i]!, g); const f = cut.flags[i]; let flag: T.Mesh | undefined; if (f) { flag = add(f); flag.position.set(t.x, t.h * .98 + (t.peak ? t.r * 2.02 : 0), t.z); } root.add(g); return { g, t, flag, at: 0 }; });
  heap.visible = false;
  return { root, crumble(t, away) {
    heap.visible = t > 0; heap.scale.set(1, clamp(t * 1.4, .01, 1), 1); base.scale.y = 1 - .75 * smoothstep(t, .1, .7);
    towers.forEach(({ g, t: plan, flag }, i) => {
      // Each tower leans away from the blow, slumps, and pours into the heap a moment after the last.
      const s = smoothstep(t, i * .07, .62 + i * .07), lean = s * (.5 + .16 * i), pour = s * s;
      g.rotation.set(cos(away) * lean, 0, -sin(away) * lean); g.scale.set(1 + .5 * pour, 1 - .93 * pour, 1 + .5 * pour); g.position.set(plan.x + sin(away) * .3 * s, -.05 * pour, plan.z + cos(away) * .3 * s); g.children[0]!.visible = s < .995;
      if (flag) { const high = plan.h * .98 + (plan.peak ? plan.r * 2.02 : 0), tip = high * Math.sin(lean) * (1 - pour); flag.rotation.set(cos(away) * lean * .6, 0, -1.2 * smoothstep(t, .3, 1)); flag.position.set(g.position.x + sin(away) * tip, lerp(high * cos(lean), .26, pour), g.position.z + cos(away) * tip); }
    });
  } };
}
