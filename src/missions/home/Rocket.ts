import * as T from 'three';
import { noise, type Clay } from '../Clay';

const { PI, sin, cos, abs, floor, max } = Math, TAU = PI * 2, ink = (hex: number): T.Color => new T.Color(hex);
export type Burst = 'ball' | 'ring' | 'willow' | 'star' | 'goat';
export interface RocketPlan { name: string; paper: number; print: number; cone: number; pattern: Burst; colours: readonly number[]; tall: number; r: number; lean: number; wrap: 'spiral' | 'stripe' | 'band' }
/** The seven on the rack, left to right, and what each one does in the sky. */
export const ROCKETS: readonly RocketPlan[] = [
  { name: 'RAM BANG', paper: 0xd62f3c, print: 0xffe9c2, cone: 0xf3b21a, pattern: 'ball', colours: [0xff4d5e, 0xffd27a], tall: .66, r: .074, lean: .04, wrap: 'spiral' },
  { name: 'SATURN BAA', paper: 0x2f6fe0, print: 0xffe9c2, cone: 0xd62f3c, pattern: 'ring', colours: [0x5fb4ff, 0xfff0a8], tall: .74, r: .08, lean: -.03, wrap: 'stripe' },
  { name: 'WEEPING WOOL', paper: 0xf0a81c, print: 0x5a2f96, cone: 0x5a2f96, pattern: 'willow', colours: [0xffc65a, 0xfff2c8], tall: .7, r: .076, lean: .02, wrap: 'band' },
  { name: 'THE GOAT', paper: 0x5a2f96, print: 0xffc93a, cone: 0xffc93a, pattern: 'goat', colours: [0xffd34d, 0xc08bff], tall: .84, r: .09, lean: 0, wrap: 'spiral' },
  { name: 'HOOF STAR', paper: 0x149c78, print: 0xffe9c2, cone: 0xf0702a, pattern: 'star', colours: [0x4dffb8, 0xfff6c8], tall: .72, r: .078, lean: -.035, wrap: 'stripe' },
  { name: 'PINK BLEAT', paper: 0xe85a9c, print: 0xffe9c2, cone: 0x2f6fe0, pattern: 'ball', colours: [0xff7ac6, 0xb98bff], tall: .64, r: .072, lean: .05, wrap: 'band' },
  { name: 'GRAND GRUFF', paper: 0xf0702a, print: 0xffe9c2, cone: 0x149c78, pattern: 'willow', colours: [0xff9a4d, 0xffe08a], tall: .78, r: .082, lean: -.045, wrap: 'spiral' },
];
export const LABEL = { from: .3, tall: .2 } as const;

/** One rocket standing on its own base: a paper tube, rolled and glued, crimped at the foot, with a card nose and a split-pine stick. */
export const rocket = (plan: RocketPlan, seed: number) => (c: Clay): void => {
  const { r, tall } = plan, paper = ink(plan.paper), print = ink(plan.print), kraft = ink(0xb98d5a), pine = ink(0xd9b27a), worn = (p: T.Vector3): number => .9 + .16 * noise(p.x * 60 + seed, p.y * 14, p.z * 60);
  // The tube, with the edge of the last turn of paper running up it.
  c.surface(72, 44, (u, v, p) => { const a = u * TAU, k = r * (1 + .012 * (1 - u) + .006 * noise(cos(a) * 3 + seed, v * 9, sin(a) * 3) - .1 * max(0, 1 - v * 14) * (.5 + .5 * sin(a * 14))); p.set(cos(a) * k, v * tall, sin(a) * k); }, (_, v, p) => (v < .035 ? kraft : paper).clone().multiplyScalar(worn(p) * (v < .045 && v > .03 ? .7 : 1)), 'satin');
  const ribbon = (at: (u: number, v: number) => readonly [angle: number, y: number], long: number): void => { c.surface(6, long, (u, v, p) => { const [a, y] = at(u, v), k = r * 1.02 + .0006; p.set(cos(a) * k, y, sin(a) * k); }, (_, __, p) => print.clone().multiplyScalar(worn(p)), 'satin', true); };
  if (plan.wrap === 'spiral') for (const s of [0, PI]) ribbon((u, v) => [-v * TAU * 1.6 + s, .05 + v * (tall - .11) + (u - .5) * .055], 130);
  else if (plan.wrap === 'stripe') for (let i = 0; i < 6; i++) ribbon((u, v) => [(i + u * .42) / 6 * TAU, .04 + v * (tall - .05)], 24);
  else for (const [y, h] of [[.07, .03], [.12, .012], [tall - .07, .03], [tall - .11, .012]] as const) ribbon((u, v) => [v * TAU, y + u * h], 72);
  // A rolled card cone with a glued lap and a tiny bead on top.
  c.surface(72, 26, (u, v, p) => { const a = u * TAU, t = Math.max(0, (v - .08) / .92), k = v < .08 ? r * (.98 + .42 * v / .08) : r * 1.4 * (1 - t) ** .96 * (1 + .02 * (1 - u)); p.set(cos(a) * k, tall + (v < .08 ? 0 : -.012 + t * r * 3.5), sin(a) * k); }, (_, __, p) => ink(plan.cone).multiplyScalar(worn(p)), 'satin'); c.ball([0, tall + r * 3.47, 0], [.011, .011, .011], print, 'gloss', 14);
  c.turned([[0, .006], [r * .55, .006], [r * .6, .0], [r * .99, .001]], (_, a) => ink(0x4a3a2c).multiplyScalar(.9 + .1 * sin(a * 9)), 'matte', 40);
  // Stick down the back, held on with two turns of twine.
  c.block([0, tall * .3 - .28, r + .011], [.018, tall * .9 + .36, .014], .003, p => pine.clone().lerp(ink(0xa87a45), .6 * noise(p.x * 180, p.y * 5, seed)), 'beamx', { steps: 2 });
  for (const y of [.13, tall - .15]) for (let i = 0; i < 3; i++) c.cord(Array.from({ length: 13 }, (_, n) => { const a = n / 12 * TAU, back = max(0, sin(a)) ** 6; return [cos(a) * (r * 1.03 + .004), y + i * .009, sin(a) * (r * 1.03 + .004) + .02 * back] as [number, number, number]; }), .0042, ink(0xe8d9b4), 'wool', { rings: 52, sides: 7 });
};
/** Two strands of touch-paper twisted together, hanging out of the foot and curling up at the end. The root is where it leaves the rocket. */
export const fuse = (seed: number) => (c: Clay): void => {
  const way = (t: number): [number, number, number] => [.05 * sin(t * 4 + seed), -.16 * sin(t * 2.5), -.03 - .1 * t + .03 * sin(t * 6 + seed)];
  for (const s of [0, PI]) c.cord(Array.from({ length: 40 }, (_, i) => { const t = i / 39, [x, y, z] = way(t), a = t * 46 + s; return [x + cos(a) * .0052, y + sin(a) * .0052, z] as [number, number, number]; }), .0056, t => (abs((t * 9) % 1 - .5) > .4 ? ink(0x6f8f3f) : ink(s ? 0xe9dcb8 : 0xc7b683)).multiplyScalar(t > .97 ? .35 : 1), 'wool', { rings: 120, sides: 7 });
};
export const fuseTip = (seed: number, t: number): [number, number, number] => [.05 * sin(t * 4 + seed), -.16 * sin(t * 2.5), -.03 - .1 * t + .03 * sin(t * 6 + seed)];

/** Every label on one printed sheet: name, picture and small print, a bit off register the way cheap printing is. */
export function labels(): T.CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined; const canvas = document.createElement('canvas'), pen = canvas.getContext('2d'), W = 1024, H = 256; canvas.width = W; canvas.height = H * ROCKETS.length; if (!pen) return undefined;
  ROCKETS.forEach(({ name, paper, cone, pattern }, i) => {
    const hex = (n: number): string => '#' + n.toString(16).padStart(6, '0'), y = i * H; pen.save(); pen.translate(0, y); pen.fillStyle = '#f4e6c6'; pen.fillRect(0, 0, W, H); for (let n = 0; n < 500; n++) { pen.fillStyle = n % 2 ? 'rgba(120,80,30,.05)' : 'rgba(255,255,255,.1)'; pen.fillRect((n * 397) % W, (n * 151) % H, 14, 2); }
    pen.fillStyle = hex(paper); pen.fillRect(0, 10, W, 12); pen.fillRect(0, H - 22, W, 12); pen.fillStyle = hex(cone); pen.fillRect(0, 28, W, 4); pen.fillRect(0, H - 32, W, 4);
    pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.lineJoin = 'round';
    for (const x of [256, 768]) {
      pen.save(); pen.translate(x, 92); for (let n = 0; n < 24; n++) { pen.rotate(TAU / 24); pen.fillStyle = n % 2 ? hex(cone) : hex(paper); pen.beginPath(); pen.moveTo(0, 0); pen.lineTo(-6, -52); pen.lineTo(6, -52); pen.fill(); } pen.fillStyle = '#2a1c3c';
      pen.beginPath(); if (pattern === 'goat') { pen.moveTo(-16, -6); pen.quadraticCurveTo(0, -16, 16, -6); pen.lineTo(8, 24); pen.lineTo(0, 34); pen.lineTo(-8, 24); pen.fill(); pen.lineWidth = 8; pen.strokeStyle = '#2a1c3c'; for (const s of [-1, 1]) { pen.beginPath(); pen.moveTo(s * 8, -8); pen.bezierCurveTo(s * 14, -36, s * 42, -30, s * 36, -6); pen.stroke(); } }
      else if (pattern === 'star') { for (let n = 0; n < 10; n++) { const a = n * PI / 5 - PI / 2, d = n % 2 ? 11 : 28; pen.lineTo(cos(a) * d, sin(a) * d); } pen.fill(); }
      else if (pattern === 'ring') { pen.arc(0, 0, 15, 0, TAU); pen.fill(); pen.lineWidth = 5; pen.strokeStyle = '#2a1c3c'; pen.beginPath(); pen.ellipse(0, 0, 34, 10, -.3, 0, TAU); pen.stroke(); }
      else { pen.arc(0, 0, pattern === 'willow' ? 12 : 20, 0, TAU); pen.fill(); } pen.restore();
      pen.font = '900 58px Georgia, serif'; pen.fillStyle = hex(cone); pen.fillText(name, x + 3, 181, 400); pen.fillStyle = '#2a1c3c'; pen.fillText(name, x, 178, 400); pen.font = '700 19px Georgia, serif'; pen.fillText('LIGHT FUSE · STAND BACK · BLEAT', x, 212, 380);
    }
    pen.restore();
  });
  const map = new T.CanvasTexture(canvas); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8; return map;
}
/** The strip of paper the label is printed on, wrapped round the tube with the name to the front. */
export function wrapper(i: number): T.BufferGeometry {
  const { r, tall } = ROCKETS[i]!, k = r * 1.026 + .0012, g = new T.CylinderGeometry(k, k, LABEL.tall, 72, 1, true, 0, TAU), uv = g.getAttribute('uv'), n = ROCKETS.length;
  g.translate(0, tall * LABEL.from + LABEL.tall / 2, 0).rotateY(PI / 2); for (let p = 0; p < uv.count; p++) uv.setY(p, 1 - (i + 1 - uv.getY(p)) / n); return g;
}
/** Where each stands on the rack. */
export const stand = (i: number): [number, number, number] => [-.72 + i * .24, .5, 0];
export const spin = (i: number): number => (floor(sin(i * 7.3) * 50) % 5) * .06;
