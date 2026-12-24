import * as T from 'three';
import { noise, type V3 } from '../Clay';
import { slice } from '../things/table';
import { PI, TAU, abs, cos, floor as whole, hypot, ink, max, min, mix, roll, rough, sin, smoothstep, type Kit } from '../things/kit';
import { Painted, flecks } from './Painted';

const white = ink(0xfff8ea), yellow = ink(0xffcf3a), aqua = ink(0x63c3c4), wood = ink(0xc79558), woodDark = ink(0x7a5230), lemonade = ink(0xffe25a), pale = ink(0xfff2a8), glassy = ink(0xffffff), rope = ink(0xd8bd8a);
const W = 1.5, D = .72, TOP = .86, HIGH = 2.12, JUG = [-.36, .9, -.14] as const, R = .135, TALL = .34;
/** Painted planks that have been out in the sun: brush marks, and bare wood where the paint has rubbed off the edges. */
const plank = (tone: T.Color, seed: number, edge: number) => (p: T.Vector3): T.Color => mix(mix(tone, white, .16 * smoothstep(sin(p.x * 160 + 5 * rough(p, 4, seed)), 0, 1)), mix(wood, woodDark, rough(p, 18, seed)), max(.85 * smoothstep(rough(p, 9, seed), .68, .78), .7 * smoothstep(edge, .5, 1) * smoothstep(rough(p, 22, seed + 3), .45, .6)));

/** The Lemonade Kid's stand: a painted counter, a striped cloth roof, a sign done by hand, and a glass jug that fills up. */
export class LemonadeStand {
  readonly root = new T.Group(); private readonly cloth = new T.Group(); private readonly liquid: T.Object3D; private readonly surface = new T.Group(); private readonly lemons: T.Object3D[] = []; private readonly sign: Painted; private readonly board = new T.Group(); private level = 0; private slosh = 0; private show = 0;
  constructor(private readonly kit: Kit) {
    const { root } = this; root.add(this.cloth, this.board);
    kit.mesh('lemonade counter', c => {
      for (let i = 0; i < 10; i++) { const x = (i - 4.5) * W / 10; c.block([x, .45, -D / 2], [W / 10 - .008, .76, .03], .007, plank(i % 2 ? yellow : white, i, 0), 'paint', { steps: 2, fill: [5, 14, 1] }); }
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) c.block([s * W / 2, .45, (i - 1.5) * D / 4], [.03, .76, D / 4 - .008], .007, plank(i % 2 ? white : yellow, i + 20, 0), 'paint', { steps: 2, fill: [1, 14, 5] });
      for (let i = 0; i < 4; i++) c.block([0, TOP, (i - 1.5) * (D + .12) / 4 - .02], [W + .14, .045, (D + .12) / 4 - .005], .014, p => mix(mix(wood, woodDark, .3 * rough(p, 5, i) + .4 * smoothstep(sin(p.z * 130 + 7 * noise(p.x * 1.4, i, 3)), .3, 1)), woodDark, .7 * smoothstep(hypot(p.x - .42, p.z + .1), .062, .052) * smoothstep(hypot(p.x - .42, p.z + .1), .04, .05)), 'wood', { steps: 3, fill: [32, 1, 5] });
      c.block([0, .1, -D / 2 - .012], [W + .03, .09, .035], .01, plank(aqua, 31, 0), 'paint', { steps: 2, fill: [20, 2, 1] }); c.block([0, .8, -D / 2 - .012], [W + .03, .07, .035], .01, plank(aqua, 33, 0), 'paint', { steps: 2, fill: [20, 2, 1] });
      for (const s of [-1, 1]) { c.cord([[s * (W / 2 + .02), 0, -D / 2 - .05], [s * (W / 2 + .02), 1.2, -D / 2 - .05], [s * (W / 2 + .02), HIGH - .16, -D / 2 - .05]], .029, (_, a, p) => floorBand(p.y + a * .035) ? white : aqua, 'paint', { rings: 74, sides: 16 }); c.cord([[s * (W / 2 + .02), 0, D / 2], [s * (W / 2 + .02), 1.2, D / 2], [s * (W / 2 + .02), HIGH + .1, D / 2]], .029, (_, a, p) => floorBand(p.y + a * .035) ? white : aqua, 'paint', { rings: 74, sides: 16 }); }
      // A squeezer with half a lemon on it, a knife's worth of slices, and a stack of paper cups.
      c.place([.02, TOP + .022, -.12]).turned([[0, 0], [.085, 0], [.1, .012], [.105, .04], [.098, .044], [.09, .02], [.05, .02], [.046, .03]], white, 'gloss', 40).surface(48, 18, (u, v, out) => { const a = u * TAU, r = .046 * (1 - v ** 2.2) * (1 + .13 * sin(a * 9) * (1 - v)); out.set(cos(a) * r, .03 + v * .055, sin(a) * r); }, () => white, 'gloss');
      for (let i = 0; i < 3; i++) { c.place([.2 + i * .035, TOP + .034 + i * .008, -.2 + i * .02], [PI / 2 - .2, 0, i * .7]); slice(c, .05); }
      for (let j = 0; j < 2; j++) for (let i = 0; i < 5 - j * 2; i++) c.place([.42 + j * .12, TOP + .022 + i * .02, .08 - j * .1]).turned([[.03, 0], [.033, 0], [.044, .1], [.046, .103], [.043, .102], [.03, .006]], (_, a, p) => p.y > .03 && p.y < .075 && sin(a * 9) > 0 ? yellow : white, 'matte', 36); c.place();
    }, root);
    // Canvas roof: it sags between the poles, scallops at the front and lifts in the breeze.
    const roof = (u: number, v: number, out: T.Vector3): T.Vector3 => { const x = (u * 2 - 1) * (W / 2 + .13), back = D / 2 + .08, front = -D / 2 - .3, flat = min(1, v / .8), z = back + (front - back) * flat, drop = max(0, v - .8) / .2, scallop = abs(cos(u * PI * 8)) ** .6; return out.set(x, HIGH + .13 - .3 * flat - .05 * sin(flat * PI) * (1 - .3 * abs(x)) - drop * (.1 + .07 * scallop), z - .035 * sin(min(1, drop * 1.3) * PI / 2) + .008 * sin(u * 40) * drop); }; this.cloth.position.set(0, HIGH + .13, D / 2);
    const edges = Array.from({ length: 8 }, (_, i) => [i / 8, i / 8 + .042, i / 8 + .083, i / 8 + .125]).flat(), tones = (u: number): number => whole(u * 4 + .001);
    kit.mesh('lemonade roof', c => { for (const side of [1, -1]) c.surface(edges.length - 1, 34, (u, v, out) => { roof(edges[Math.round(u * (edges.length - 1))]!, v, out); out.y += side * .004 - this.cloth.position.y; out.z -= this.cloth.position.z; }, (u) => tones(u) % 2 ? white : yellow, 'canvas', true); c.cord([[-W / 2 - .06, HIGH + .13 - this.cloth.position.y - .02, 0], [0, HIGH + .13 - this.cloth.position.y - .02, 0], [W / 2 + .06, HIGH + .13 - this.cloth.position.y - .02, 0]], .02, wood, 'wood'); }, this.cloth);
    this.sign = new Painted(1024, 420, paintSign, { rough: .75 }); const face = new T.Mesh(new T.PlaneGeometry(1.12, .46).rotateY(PI), this.sign.material); face.position.z = -.021; face.receiveShadow = true; this.board.add(face); this.board.position.set(0, .47, -D / 2 - .06); this.board.rotation.set(-.03, 0, .025);
    kit.mesh('lemonade sign', c => { c.block([0, 0, 0], [1.17, .51, .036], .012, p => mix(mix(wood, woodDark, .5 * smoothstep(sin(p.y * 90 + 6 * noise(p.x * 2, p.y * 6, 2)), 0, 1)), woodDark, .4 * rough(p, 12)), 'wood', { steps: 3, fill: [20, 10, 1] }); for (const s of [-1, 1]) { c.cord([[s * .48, .24, -.01], [s * .485, .33, .02], [s * .49, .4, .03]], .009, (t, a) => mix(rope, woodDark, .5 + .5 * sin(a * 3 + t * 60)), 'canvas', { rings: 30, sides: 8 }); c.ball([s * .48, .235, -.022], [.014, .014, .01], ink(0x8d9298), 'steel', 14); } }, this.board);
    const jug = new T.Group(); jug.position.set(...JUG); jug.scale.setScalar(1.15); root.add(jug);
    this.liquid = kit.mesh('jug lemonade', c => c.surface(48, 12, (u, v, out) => { const a = u * TAU, r = bulge(v * TALL) - .012; out.set(cos(a) * r, .012 + v * (TALL - .012), sin(a) * r); }, (_, v) => mix(lemonade, pale, v * .6), 'icing'), jug); this.liquid.castShadow = false;
    jug.add(this.surface); kit.mesh('jug top', c => c.surface(48, 8, (u, v, out) => { const a = u * TAU, r = v; out.set(cos(a) * r, .008 * sin(v * 3), sin(a) * r); }, (_, v) => mix(pale, lemonade, .4 * v), 'gloss'), this.surface);
    for (let i = 0; i < 5; i++) { const m = kit.mesh(i < 3 ? 'jug slice' : 'jug ice', c => { if (i < 3) { c.place([0, 0, 0], [PI / 2 - .12, 0, 0]); slice(c, .046); } else c.block([0, 0, 0], [.042, .042, .042], .01, ink(0xeefaff), 'icing', { steps: 3 }); }, jug); m.castShadow = false; this.lemons.push(m); }
    kit.glass('lemonade jug', 0xffffff, .07, c => { c.turned([[0, 0], [.11, 0], [bulge(.03), .03], [bulge(.1), .1], [bulge(.2), .2], [bulge(.3), .3], [bulge(TALL) + .002, TALL], [bulge(TALL) + .012, TALL + .05], [bulge(TALL) + .006, TALL + .056], [bulge(TALL) - .006, TALL + .04], [bulge(.3) - .009, .3], [bulge(.1) - .009, .1], [.1, .014], [0, .014]], glassy, 'gloss', 56); const h: V3[] = [[bulge(.3) - .004, .3, 0], [.2, .315, 0], [.232, .22, 0], [.2, .11, 0], [bulge(.09), .085, 0]]; c.cord(h, .013, glassy, 'gloss', { rings: 50, sides: 16 }); }, jug).renderOrder = 3;
  }
  /** Something has just gone in. */
  plop(): void { this.slosh = 1; for (let i = 0; i < 12; i++) { const a = roll(i) * TAU; this.kit.loose('crumb', this.root, JUG[0], JUG[1] + .42, JUG[2], cos(a) * .5, 1 + Math.random(), sin(a) * .5, { size: .022, colour: i % 3 ? 0xffe25a : 0xfff8d0, life: .8, gravity: 9 }); } }
  /** `full` is how much lemonade there should be, 0 to 1. */
  update(dt: number, time: number, full: number, up: boolean): boolean {
    this.show = max(0, min(1, this.show + (up ? dt * 1.6 : -dt * 2))); const t = this.show, s = t >= 1 ? 1 : 1 - (1 - t) ** 3 * cos(t * 7); this.root.visible = t > .01; this.root.scale.setScalar(max(.01, s)); this.level += (full - this.level) * min(1, dt * 2.6); this.slosh *= Math.exp(-1.6 * dt);
    const high = max(.02, this.level * .86), y = .012 + high * (TALL - .012), r = bulge(y) - .013, tilt = .13 * this.slosh; this.liquid.visible = this.surface.visible = this.level > .02; this.liquid.scale.y = high; this.surface.position.y = y - .003; this.surface.scale.set(r, 1, r); this.surface.rotation.set(tilt * sin(time * 9), 0, tilt * cos(time * 8));
    this.lemons.forEach((m, i) => { m.visible = this.level > .12 + i * .16; const a = i * 2.4 + time * (.12 + .5 * this.slosh), q = i ? .066 : .01; m.position.set(cos(a) * q, y + .004 + .004 * sin(time * 1.7 + i) + (i > 2 ? .006 : 0), sin(a) * q); m.rotation.set(.1 * sin(time + i) + tilt * sin(time * 9 + i), a, .1 * cos(time * 1.2 + i)); });
    this.cloth.rotation.x = .018 * sin(time * 1.3) + .012 * sin(time * 3.1); this.cloth.scale.y = 1 + .05 * sin(time * 1.7); this.board.rotation.z = .025 + .008 * sin(time * 1.1); return t > 0;
  }
  dispose(): void { this.sign.dispose(); this.board.traverse(o => { if (o instanceof T.Mesh && o.material === this.sign.material) (o.geometry as T.BufferGeometry).dispose(); }); }
}
const floorBand = (h: number): boolean => ((h * 5) % 1 + 1) % 1 > .5;
/** The jug's outline: a round belly and a narrower neck. */
function bulge(y: number): number { const t = y / TALL; return .095 + (R - .095) * sin(min(1, t * 1.25 + .12) * PI * .82) ** .8 + .012 * smoothstep(t, .85, 1); }
/** Big wobbly brush letters by somebody small. */
function paintSign(c: CanvasRenderingContext2D, w: number, h: number): void {
  c.fillStyle = '#fff6dc'; c.fillRect(0, 0, w, h); c.globalAlpha = .1; c.strokeStyle = '#a98240'; for (let i = 0; i < 26; i++) { c.lineWidth = 3 + 9 * roll(i); c.beginPath(); c.moveTo(0, roll(i + 3) * h); c.bezierCurveTo(w * .3, roll(i + 3) * h + 14, w * .6, roll(i + 3) * h - 14, w, roll(i + 3) * h + 5); c.stroke(); } c.globalAlpha = 1; c.lineCap = c.lineJoin = 'round';
  // Each letter is a few strokes on a grid one wide and two high.
  const A: Record<string, number[][]> = { L: [[0, 0, 0, 2, 1, 2]], E: [[1, 0, 0, 0, 0, 2, 1, 2], [0, 1, .8, 1]], M: [[0, 2, .1, 0, .5, 1.1, .9, 0, 1, 2]], O: [[.5, 0, .05, .5, .05, 1.5, .5, 2, .95, 1.5, .95, .5, .5, 0]], N: [[0, 2, 0, 0, 1, 2, 1, 0]], A: [[0, 2, .5, 0, 1, 2], [.2, 1.3, .8, 1.3]], D: [[0, 0, 0, 2, .6, 1.8, 1, 1, .6, .2, 0, 0]], F: [[1, 0, 0, 0, 0, 2], [0, 1, .8, 1]], R: [[0, 2, 0, 0, .8, .15, .85, .8, 0, 1.05, 1, 2]] };
  const write = (text: string, x: number, y: number, size: number, gap: number, tone: (i: number) => string): void => { [...text].forEach((ch, i) => { const s = size * (.94 + .16 * roll(i + 5)), dy = (roll(i + 9) - .5) * size * .34, lean = (roll(i + 2) - .5) * .2; for (const pass of [0, 1]) for (const line of A[ch] ?? []) { c.save(); c.translate(x + i * gap, y + dy); c.rotate(lean); c.beginPath(); for (let j = 0; j < line.length; j += 2) { const px = line[j]! * s * .74, py = line[j + 1]! * s; if (j) c.lineTo(px, py); else c.moveTo(px, py); } c.strokeStyle = pass ? tone(i) : 'rgba(120,70,20,.28)'; c.lineWidth = size * (pass ? .3 : .34); if (!pass) c.translate(4, 6); c.stroke(); c.restore(); } }); };
  write('LEMONADE', 78, 62, 66, 112, i => ['#f2553d', '#f29a1f', '#3f9fb0', '#5aa845'][i % 4]!); write('FREE', 250, 268, 42, 74, () => '#7a4bd0');
  // A proud lemon, and drips where the brush was too full.
  c.save(); c.translate(690, 318); c.rotate(-.25); c.fillStyle = '#ffcf26'; c.strokeStyle = '#d99a12'; c.lineWidth = 7; c.beginPath(); c.moveTo(-88, 0); c.bezierCurveTo(-58, -62, 58, -62, 92, 0); c.bezierCurveTo(58, 60, -58, 60, -88, 0); c.fill(); c.stroke(); c.fillStyle = '#4f9a3a'; c.beginPath(); c.ellipse(-66, -50, 34, 13, .7, 0, 7); c.fill(); c.strokeStyle = c.fillStyle = '#4a2f18'; c.beginPath(); c.arc(-24, -10, 6, 0, 7); c.arc(24, -10, 6, 0, 7); c.fill(); c.lineWidth = 6; c.beginPath(); c.arc(0, 4, 24, .3, 2.8); c.stroke(); c.restore();
  for (const [x, y, l, t] of [[122, 196, 40, '#f2553d'], [470, 200, 26, '#f2553d'], [800, 192, 34, '#3f9fb0'], [330, 352, 28, '#7a4bd0']] as const) { c.strokeStyle = t; c.lineWidth = 8; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 2, y + l); c.stroke(); } flecks(c, w, h, 4200, '#6b4a20', 3, .1);
}
