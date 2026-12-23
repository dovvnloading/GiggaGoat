import * as T from 'three';
import { ToyPaint } from '../core/PrizeArt';
import { seg } from './fidelity';
import { made, type Finish } from './finish';
import { trim } from './GarageModels';
import type { ThingModel } from './catalogue';

/** Everything a job drops into the world. Feet on the ground, nose toward −Z, about knee-high to a goat. */
type P = [number, number, number];
const half = Math.PI / 2, tau = Math.PI * 2;
const ink = 0x2a1c2c, white = 0xfffaf0, cream = 0xffedc4, gold = 0xffc62e, brass = 0xc98a24, red = 0xe8452c, orange = 0xff891e;
const pink = 0xff7fb0, purple = 0x7a4cff, violet = 0x4b2c9e, sky = 0x57c4f2, lime = 0x9be23c, green = 0x4fa845, leaf = 0x3c8a3e;
const wood = 0xb07a46, woodDark = 0x7b5233, steel = 0xb9c3d1, steelDark = 0x6b7489, sand = 0xf2cf86;

/** Bend a tapering tube along a path: limbs, stalks, trunks and seaweed. */
export function limb(a: ToyPaint, colour: number, path: P[], radii: number[], sides = 10, squash = 1): void {
  const curve = new T.CatmullRomCurve3(path.map(p => new T.Vector3(...p))), rings = (path.length - 1) * seg(6);
  sides = seg(sides);
  const frames = curve.computeFrenetFrames(rings), points: number[] = [], index: number[] = [];
  for (let j = 0; j <= rings; j++) {
    const t = j / rings, at = curve.getPoint(t), f = t * (radii.length - 1), i = Math.min(radii.length - 2, Math.floor(f));
    const r = radii[i]! + (radii[i + 1]! - radii[i]!) * (f - i), n = frames.normals[j]!, b = frames.binormals[j]!;
    for (let s = 0; s < sides; s++) {
      const angle = s / sides * Math.PI * 2, c = Math.cos(angle) * r, d = Math.sin(angle) * r * squash;
      points.push(at.x + n.x * c + b.x * d, at.y + n.y * c + b.y * d, at.z + n.z * c + b.z * d);
      if (!j) continue;
      const here = j * sides + s, next = j * sides + (s + 1) % sides;
      index.push(here - sides, next - sides, here, next - sides, next, here);
    }
  }
  const last = points.length / 3 - sides;
  for (let s = 1; s < sides - 1; s++) index.push(0, s + 1, s, last, last + s, last + s + 1);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(points.length / 3 * 2), 2));
  g.setIndex(index);
  g.computeVertexNormals();
  a.add(g, colour);
}

function eyes(a: ToyPaint, x: number, y: number, z: number, r: number, cross = false): void {
  for (const side of [-1, 1]) {
    a.ball(white, [side * x, y, z], [r, r * 1.12, r * .7]);
    a.ball(ink, [side * x * .9, y - r * .06, z - r * .52], [r * .48, r * .6, r * .34]);
    a.ball(white, [side * x * .9 + r * .16, y + r * .24, z - r * .8], [r * .15, r * .15, r * .1]);
    if (cross) a.box(ink, [side * x, y + r * 1.22, z - r * .2], [r * 1.7, r * .34, r * .3], [0, 0, side * .42]);
  }
}
function grin(a: ToyPaint, y: number, z: number, w: number, frown = false): void {
  const path: P[] = [-1, -.5, 0, .5, 1].map(t => [t * w, y + (frown ? -1 : 1) * t * t * w * .5, z + t * t * w * .35] as P);
  limb(a, ink, path, [.018, .028, .028, .018], 7);
}
const legs = (a: ToyPaint, colour: number, y: number, x: number, shoe: number): void => {
  for (const side of [-1, 1]) {
    a.rod(colour, [side * x, y, 0], [side * x * 1.15, .07, side * .06], .035);
    a.ball(shoe, [side * x * 1.15, .055, side * .06 - .05], [.075, .055, .12]);
  }
};
const cone = (a: ToyPaint, colour: number, p: P, r: number, h: number, rot: P = [0, 0, 0], sides = 12): void => a.add(new T.ConeGeometry(r, h, sides), colour, p, [1, 1, 1], rot);
const star = (a: ToyPaint, colour: number, p: P, r: number, depth: number, rot: P = [0, 0, 0]): void => {
  const s = new T.Shape();
  for (let i = 0; i < 10; i++) { const t = half + i * Math.PI / 5, q = i % 2 ? r * .48 : r; s[i ? 'lineTo' : 'moveTo'](Math.cos(t) * q, Math.sin(t) * q); }
  s.closePath();
  a.add(new T.ExtrudeGeometry(s, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2), colour, p, [1, 1, 1], rot);
};
const heartShape = (r: number): T.Shape => {
  const s = new T.Shape();
  s.moveTo(0, -r); s.bezierCurveTo(-r * 1.5, -r * .1, -r * 1.05, r * 1.05, 0, r * .42); s.bezierCurveTo(r * 1.05, r * 1.05, r * 1.5, -r * .1, 0, -r);
  return s;
};
export const heartGeometry = (r: number, depth: number): T.BufferGeometry =>
  new T.ExtrudeGeometry(heartShape(r), { depth, bevelSize: r * .12, bevelThickness: depth * .3, bevelSegments: 2, curveSegments: 10 }).translate(0, 0, -depth / 2);

const DRAW: Record<ThingModel, (a: ToyPaint) => void> = {
  junk: a => {
    // A dead telly, a tyre, a boot and a lamp that has given up.
    a.box(0xd2694b, [0, .42, .05], [.95, .72, .66], [0, .2, .07]);
    a.box(0x9fe3dc, [-.07, .47, -.3], [.6, .45, .06], [0, .2, .07]);
    a.box(ink, [-.05, .47, -.318], [.07, .38, .05], [0, .2, .7]);
    for (const y of [.56, .4]) a.ball(gold, [.33, y, -.24], [.045, .045, .04]);
    for (const side of [-1, 1]) { a.rod(steel, [0, .78, .1], [side * .28, 1.16, .16], .016); a.ball(red, [side * .28, 1.17, .16], [.045, .045, .045]); }
    a.ring(0x3a3444, [.55, .22, .33], .29, .115, [half - .18, .2, 0]); a.ring(steel, [.55, .27, .33], .15, .03, [half - .18, .2, 0]);
    a.ball(woodDark, [-.56, .14, -.1], [.14, .13, .24], [0, .7, 0]); a.tube(woodDark, [-.64, .32, .02], .11, .32, .12); a.ring(cream, [-.64, .48, .02], .112, .022);
    a.box(wood, [-.36, .16, .46], [.52, .32, .42], [0, -.5, 0]);
    cone(a, 0xffe08a, [-.35, .57, .47], .25, .3, [.3, 0, .35], 14); a.rod(brass, [-.34, .3, .46], [-.36, .5, .47], .025);
    a.ball(0x9be23c, [.28, .86, .1], [.13, .1, .12]);
  },
  radish: a => {
    a.ball(0xe8386f, [0, .42, 0], [.27, .3, .27]); a.ball(0xffe3ee, [0, .25, 0], [.2, .17, .2]);
    for (let i = 0; i < 5; i++) { const t = i * 1.257; limb(a, i % 2 ? leaf : 0x6cc24a, [[0, .66, 0], [Math.cos(t) * .1, .86, Math.sin(t) * .1], [Math.cos(t) * .28, 1.0, Math.sin(t) * .28]], [.03, .085, .02], 7, .4); }
    eyes(a, .1, .47, -.225, .075); grin(a, .33, -.255, .08); legs(a, 0xffb3cc, .22, .11, 0xffffff);
    for (const side of [-1, 1]) limb(a, 0xffb3cc, [[side * .25, .42, 0], [side * .38, .52, -.04], [side * .43, .66, -.02]], [.03, .028, .035], 6);
  },
  melon: a => {
    const g = new T.SphereGeometry(1, seg(28), seg(16));
    a.add(g, 0x4aa53c, [0, .52, 0], [.56, .5, .52]);
    for (let i = 0; i < 9; i++) {
      const t = i / 9 * tau, path: P[] = [];
      for (let j = 0; j <= 6; j++) { const v = -1.25 + j * .417, w = Math.sin(j * 2 + i) * .05; path.push([Math.cos(t + w) * Math.cos(v) * .565, .52 + Math.sin(v) * .505, Math.sin(t + w) * Math.cos(v) * .525]); }
      limb(a, 0x246b2d, path, [.015, .06, .045, .062, .015], 6, .4);
    }
    limb(a, 0x7a9a3c, [[0, .99, 0], [.03, 1.12, .03], [.13, 1.16, .02]], [.05, .035, .045], 7);
    // Rival showbiz: a bow tie and a very smug face.
    eyes(a, .17, .62, -.46, .105, true); grin(a, .42, -.53, .15);
    for (const side of [-1, 1]) a.ball(pink, [side * .1, .19, -.46], [.09, .06, .04], [0, 0, side * .3]);
    a.ball(red, [0, .19, -.49], [.04, .04, .035]);
  },
  'honey-roll': a => {
    a.tube(steel, [0, .04, 0], .42, .04, .38); a.ring(0xe7eef7, [0, .065, 0], .41, .022);
    for (const [x, z, r] of [[-.17, -.1, .19], [.18, -.08, .18], [0, .17, .19], [.01, .02, .17]] as const) {
      const y = x === .01 ? .33 : .17;
      a.ball(0xd98a3a, [x, y, z], [r, r * .72, r]); a.ball(0xf7bd62, [x, y + r * .3, z], [r * .78, r * .48, r * .78]);
      a.ball(0xffe08a, [x - r * .25, y + r * .7, z - r * .1], [r * .24, r * .09, r * .16]);
    }
    for (const x of [-.12, .1]) limb(a, 0xffffff, [[x, .5, 0], [x + .05, .62, 0], [x - .04, .74, .02], [x + .03, .88, 0]], [.018, .03, .025, .004], 6);
  },
  doughnut: a => {
    a.add(new T.TorusGeometry(.32, .17, seg(14), seg(28)), 0xdd9a4a, [0, .5, 0], [1, 1, 1], [0, half, 0]);
    a.add(new T.TorusGeometry(.32, .178, seg(14), seg(28)), pink, [.045, .5, 0], [1, 1, .85], [0, half, 0]);
    for (let i = 0; i < 24; i++) {
      const t = i * 2.4, r = .32 + ((i * 5) % 7 - 3) * .033;
      a.box([gold, sky, white, lime, purple][i % 5]!, [.2 - Math.abs(r - .32) * .45, .5 + Math.sin(t) * r, Math.cos(t) * r], [.02, .085, .028], [i, 0, 0]);
    }
    for (const side of [-1, 1]) { a.ball(white, [side * .12, .92, -.13], [.075, .085, .07]); a.ball(ink, [side * .12, .92, -.185], [.036, .045, .025]); }
  },
  record: a => {
    a.tube(0x241c2e, [0, .62, 0], .44, .035); a.tube(0xff4f8f, [0, .62, 0], .17, .05); a.tube(gold, [0, .62, 0], .075, .058); a.tube(ink, [0, .62, 0], .025, .064);
    for (const r of [.24, .3, .36]) a.ring(0x4b3f5e, [0, .641, 0], r, .006);
    for (const r of [.24, .3, .36]) a.ring(0x4b3f5e, [0, .599, 0], r, .006);
  },
  heart: a => {
    // Folded paper on a wire stand. The bulb inside waits for a bleat.
    a.tube(violet, [0, .05, 0], .2, .1, .26); a.rod(brass, [0, .08, 0], [0, .62, 0], .025);
    a.add(heartGeometry(.36, .16), 0xb9a7b5, [0, .98, 0]);
    a.add(heartGeometry(.23, .22), 0xd8cbd4, [0, .99, 0]);
  },
  battery: a => {
    a.tube(ink, [0, .42, 0], .2, .5); a.tube(orange, [0, .56, 0], .205, .2); a.tube(steel, [0, .7, 0], .17, .06); a.tube(steel, [0, .75, 0], .07, .07);
    a.tube(steelDark, [0, .17, 0], .17, .03);
    for (const [y, x] of [[.42, .045], [.36, -.03]] as const) a.box(gold, [x * .4, y, -.196], [.14, .035, .03], [0, 0, x > 0 ? .9 : .9]);
    eyes(a, .08, .59, -.18, .06); legs(a, ink, .18, .09, red);
    for (const side of [-1, 1]) limb(a, ink, [[side * .2, .45, 0], [side * .31, .4, -.05], [side * .36, .5, -.1]], [.022, .022, .035], 6);
  },
  antenna: a => {
    for (let i = 0; i < 3; i++) { const t = i * tau / 3; a.rod(steelDark, [Math.cos(t) * .5, 0, Math.sin(t) * .5], [0, .95, 0], .035); a.ball(ink, [Math.cos(t) * .5, .04, Math.sin(t) * .5], [.08, .045, .08]); }
    a.rod(steel, [0, .6, 0], [0, 2.05, 0], .04);
    a.add(new T.SphereGeometry(.52, seg(24), seg(8), 0, tau, 0, .95), 0xf0f4fa, [0, 1.33, .3], [1, 1, 1], [-half - .35, 0, 0]);
    a.add(new T.SphereGeometry(.5, seg(24), seg(8), 0, tau, 0, .95).scale(1, -1, 1).toNonIndexed(), purple, [0, 1.33, .3], [1, -1, 1], [-half - .35, 0, 0]);
    a.rod(gold, [0, 1.3, -.08], [0, 1.45, -.42], .022); a.ball(red, [0, 1.46, -.44], [.07, .07, .07]);
    for (const y of [1.75, 1.95]) a.rod(steel, [-.3 + (y - 1.75) * .5, y, 0], [.3 - (y - 1.75) * .5, y, 0], .02);
    a.ball(0x8c94a8, [0, 2.12, 0], [.09, .09, .09]);
  },
  grocery: a => {
    a.box(0xd9a765, [0, .32, 0], [.52, .62, .36], [0, .1, 0]); a.box(0xc48f4e, [0, .62, 0], [.54, .05, .38], [0, .1, 0]);
    limb(a, 0xe8b45c, [[-.13, .4, .02], [-.16, .8, .02], [-.22, 1.08, .03]], [.07, .075, .045], 8);
    for (let i = 0; i < 3; i++) a.ball(0xc8853a, [-.155 - i * .022, .78 + i * .095, -.055], [.05, .012, .02], [0, 0, -.5]);
    a.ball(red, [.12, .69, -.05], [.12, .11, .12]); a.rod(woodDark, [.12, .78, -.05], [.14, .85, -.05], .012); a.ball(lime, [.18, .85, -.05], [.05, .014, .03], [0, 0, .4]);
    a.box(white, [.05, .7, .11], [.15, .32, .13], [0, .2, .05]); a.box(sky, [.05, .72, .042], [.13, .11, .02], [0, .2, .05]);
    a.ball(green, [-.03, .7, .1], [.1, .1, .1]);
    a.add(heartGeometry(.1, .02), red, [0, .32, -.2], [1, 1, 1], [0, .1, 0]);
  },
  bottle: a => {
    // Half stuck in the ground, cork first, message showing.
    const t: P = [.34, .3, .1];
    a.add(new T.LatheGeometry([[.001, 0], [.17, .01], [.19, .05], [.19, .42], [.16, .52], [.075, .62], [.07, .78], [.09, .8], [.09, .85], [.06, .86]].map(([x, y]) => new T.Vector2(x, y)), seg(18)), 0x58c9a4, [0, -.06, 0], [1, 1, 1], t);
    a.add(new T.CylinderGeometry(.062, .055, .16, seg(12)), 0xc98f57, [-.27, .87, .24], [1, 1, 1], t);
    a.add(new T.CylinderGeometry(.193, .193, .2, seg(18)), cream, [-.075, .19, .068], [1, 1, 1], t);
    a.add(heartGeometry(.06, .012), red, [-.075, .2, -.128], [1, 1, 1], [.34, 0, .1]);
    a.ball(sand, [0, .02, 0], [.32, .08, .3]);
  },
  lemon: a => {
    a.ball(0xffd92e, [0, .3, 0], [.31, .25, .25]); a.ball(0xffd92e, [.29, .3, 0], [.09, .07, .07]); a.ball(0xffd92e, [-.29, .3, 0], [.07, .06, .06]);
    a.ball(0xfff08a, [-.06, .46, -.08], [.12, .05, .08]); a.ball(0x5fb847, [-.36, .4, 0], [.13, .025, .07], [0, 0, -.7]); a.rod(leaf, [-.33, .3, 0], [-.39, .35, 0], .016);
  },
  crab: a => {
    a.ball(orange, [0, .3, 0], [.34, .19, .25]); a.ball(cream, [0, .25, -.03], [.3, .14, .22]);
    for (const side of [-1, 1]) {
      a.rod(orange, [side * .11, .42, -.13], [side * .12, .56, -.15], .025); a.ball(white, [side * .12, .62, -.16], [.075, .08, .07]); a.ball(ink, [side * .11, .62, -.215], [.035, .042, .025]);
      for (let i = 0; i < 3; i++) limb(a, 0xe86a14, [[side * .27, .28, -.1 + i * .13], [side * .45, .35, -.13 + i * .17], [side * .53, .02, -.15 + i * .2]], [.035, .035, .01], 6);
      limb(a, 0xe86a14, [[side * .28, .3, -.15], [side * .43, .36, -.28], [side * .4, .48, -.36]], [.04, .04, .04], 6);
      a.ball(orange, [side * .38, .55, -.4], [.11, .12, .09]); cone(a, orange, [side * .33, .69, -.42], .05, .16, [0, 0, -side * .2], 8); cone(a, orange, [side * .43, .68, -.42], .045, .14, [0, 0, side * -.35], 8);
    }
    grin(a, .26, -.245, .09);
    // Party hat, slightly too small.
    cone(a, purple, [.02, .62, .04], .12, .32, [.1, 0, -.12], 14); a.ball(gold, [.04, .79, .025], [.05, .05, .05]); a.ring(pink, [.01, .5, .045], .12, .02, [half + .1, .12, 0]);
  },
  'fish-dish': a => {
    a.tube(white, [0, .05, 0], .44, .035, .3); a.ring(sky, [0, .07, 0], .41, .018);
    a.ball(0xff9a5c, [0, .16, .02], [.27, .1, .14]); cone(a, 0xff7a3c, [.33, .17, .02], .13, .18, [0, 0, half], 10); a.ball(white, [-.17, .21, -.06], [.04, .045, .03]); a.ball(ink, [-.175, .215, -.085], [.02, .024, .014]);
    a.ball(0xffd92e, [.1, .1, -.24], [.1, .03, .08]); for (const [x, z] of [[-.13, .24], [.03, .27], [.17, .22]] as const) a.ball(green, [x, .11, z], [.07, .06, .06]);
  },
  fish: a => {
    // Flapping on its side with the face of somebody who has just been told it's Monday.
    a.ball(0x5aa7e0, [0, .32, 0], [.24, .28, .46]); a.ball(0xe8f6ff, [0, .21, -.04], [.2, .18, .38]);
    a.add(new T.ConeGeometry(.24, .32, 4), 0x3c7fc0, [0, .34, .58], [.3, 1, 1.1], [-half, 0, 0]);
    a.ball(0x3c7fc0, [0, .62, .02], [.04, .15, .2]); for (const side of [-1, 1]) a.ball(0x3c7fc0, [side * .24, .3, .02], [.13, .04, .09], [0, side * .4, side * .5]);
    eyes(a, .15, .42, -.34, .1); a.ring(0xff9fb8, [0, .25, -.46], .075, .032, [0, 0, 0]); a.ball(ink, [0, .25, -.46], [.055, .055, .02]);
  },
  splat: a => {
    a.ball(0xfaf6ea, [0, .025, 0], [.52, .05, .46]);
    for (let i = 0; i < 7; i++) { const t = i * .9 + .2, r = .5 + (i * 3 % 4) * .07; a.ball(0xfaf6ea, [Math.cos(t) * r, .022, Math.sin(t) * r], [.14, .038, .12]); }
    a.ball(0x86b84f, [.05, .06, .02], [.24, .045, .2]); a.ball(0x5f8f3a, [-.1, .07, -.08], [.1, .035, .08]); a.ball(0xffffff, [.17, .085, -.1], [.07, .02, .05]);
  },
  chicken: a => {
    a.ball(white, [0, .38, .03], [.25, .25, .31]); a.ball(white, [0, .66, -.17], [.15, .19, .15]); a.ball(cream, [0, .3, .08], [.2, .16, .25]);
    for (const side of [-1, 1]) { a.ball(0xf0e4d0, [side * .25, .4, .07], [.06, .15, .21], [.3, 0, side * -.3]); a.ball(red, [side * .035, .54, -.29], [.035, .06, .03]); }
    for (let i = 0; i < 3; i++) { a.ball(red, [0, .87 - i * .02, -.24 + i * .09], [.035, .065, .055]); a.ball(i % 2 ? white : cream, [(i - 1) * .08, .58, .33], [.05, .17, .07], [-.5, 0, (i - 1) * -.3]); }
    cone(a, orange, [0, .65, -.36], .055, .15, [-half, 0, 0], 8); eyes(a, .075, .73, -.29, .055); legs(a, orange, .2, .09, orange);
  },
  suitcase: a => {
    a.box(0xc2573a, [0, .38, 0], [.86, .6, .3], [0, 0, .05]); a.box(0xe07a4e, [0, .38, 0], [.8, .54, .33], [0, 0, .05]);
    for (const x of [-.24, .24]) { a.box(woodDark, [x, .38, 0], [.09, .62, .35], [0, 0, .05]); a.box(gold, [x, .53, -.18], [.08, .08, .03], [0, 0, .05]); }
    limb(a, woodDark, [[-.13, .68, 0], [-.1, .8, 0], [.09, .81, 0], [.11, .69, 0]], [.03, .035, .03], 7);
    star(a, sky, [-.02, .42, -.175], .12, .02); a.ball(lime, [.01, .22, -.17], [.09, .05, .02]);
    a.ball(pink, [.42, .12, .1], [.12, .05, .2], [0, .4, 0]); // A sock making a break for it.
  },
  spot: a => {
    a.ring(gold, [0, .045, 0], .95, .055); a.ring(violet, [0, .035, 0], 1.06, .04);
    for (let i = 0; i < 12; i++) { const t = i * tau / 12; a.box(i % 2 ? purple : gold, [Math.cos(t) * .8, .04, Math.sin(t) * .8], [.12, .03, .06], [0, -t, 0]); }
    for (const [x, z] of [[-.17, -.26], [.17, -.26], [-.17, .26], [.17, .26]] as const) for (const s of [-1, 1]) a.ball(gold, [x + s * .055, .035, z], [.05, .022, .1]);
  },
  gull: a => {
    a.ball(white, [0, .42, .04], [.2, .19, .33]); a.ball(white, [0, .7, -.2], [.13, .14, .14]); a.rod(white, [0, .5, -.12], [0, .68, -.19], .09);
    for (const side of [-1, 1]) { a.ball(0x9fb0c4, [side * .19, .46, .1], [.05, .12, .32], [.12, 0, side * .15]); a.ball(ink, [side * .17, .45, .38], [.03, .05, .12]); a.rod(orange, [side * .08, .28, .03], [side * .08, .03, .02], .02); a.ball(orange, [side * .08, .02, -.03], [.06, .02, .09]); }
    cone(a, orange, [0, .67, -.38], .05, .2, [-half, 0, 0], 8); eyes(a, .07, .75, -.29, .05, true);
    // The stolen goods.
    a.box(0xffd45c, [0, .66, -.47], [.34, .045, .045], [0, .1, .1]); a.box(0xffd45c, [.02, .7, -.46], [.28, .045, .045], [0, -.25, -.12]);
  },
  lantern: a => {
    a.rod(woodDark, [0, 0, 0], [0, 1.55, 0], .06); a.rod(woodDark, [0, 1.5, 0], [.36, 1.6, 0], .045); a.ball(0x8c94a8, [0, .03, 0], [.18, .08, .18]);
    a.rod(steelDark, [.35, 1.6, 0], [.35, 1.42, 0], .014); a.tube(violet, [.35, 1.37, 0], .1, .1, .2); a.tube(0x8f8798, [.35, 1.17, 0], .15, .3, .13); a.tube(violet, [.35, 1.0, 0], .17, .06, .15);
    for (let i = 0; i < 6; i++) { const t = i * tau / 6; a.rod(violet, [.35 + Math.cos(t) * .155, 1.02, Math.sin(t) * .155], [.35 + Math.cos(t) * .165, 1.33, Math.sin(t) * .165], .014); }
  },
  microphone: a => {
    a.tube(ink, [0, .04, 0], .28, .07, .32); a.rod(steel, [0, .06, 0], [0, 1.18, 0], .03);
    limb(a, steel, [[0, 1.16, 0], [0, 1.28, -.02], [0, 1.34, -.12]], [.03, .03, .035], 7);
    a.add(new T.CylinderGeometry(.085, .06, .34, seg(14)), 0x3a3444, [0, 1.38, -.22], [1, 1, 1], [-1.15, 0, 0]); a.ball(steelDark, [0, 1.46, -.42], [.15, .15, .15]);
    a.ring(gold, [0, 1.43, -.35], .115, .025, [.42, 0, 0]);
    for (const t of [-.5, 0, .5]) a.ring(steel, [0, 1.46, -.42], .15, .008, [t, t, 0]);
  },
  'snow-billy': a => {
    a.ball(0xf6fbff, [0, .34, .06], [.42, .36, .46]); a.ball(0xffffff, [0, .86, -.06], [.3, .29, .31]); a.ball(0xe6f1fb, [0, .78, -.33], [.17, .13, .15]);
    for (const side of [-1, 1]) { limb(a, wood, [[side * .15, 1.08, 0], [side * .3, 1.28, .08], [side * .25, 1.42, .22]], [.055, .045, .012], 7); a.ball(0xdcecf8, [side * .33, .92, .02], [.13, .05, .08], [0, 0, side * -.4]); a.ball(ink, [side * .11, .94, -.325], [.042, .05, .03]); }
    cone(a, orange, [0, .84, -.55], .045, .22, [-half, 0, 0], 8); a.ring(red, [0, .63, -.02], .26, .07); a.box(red, [.16, .46, -.31], [.12, .32, .06], [-.2, 0, .15]);
    for (const y of [.26, .42]) a.ball(ink, [0, y, -.38], [.035, .035, .03]);
  },
  gate: () => {}, 'road-gate': () => {},
  parcel: a => {
    a.box(0xd9a765, [0, .32, 0], [.62, .56, .5]); a.box(red, [0, .32, 0], [.11, .58, .52]); a.box(red, [0, .32, 0], [.64, .58, .11]);
    for (const side of [-1, 1]) a.ball(red, [side * .12, .67, 0], [.13, .07, .08], [0, 0, side * .5]);
    a.ball(gold, [0, .64, 0], [.05, .05, .05]);
  },
  speaker: a => { a.box(violet, [0, .5, 0], [.62, 1, .5]); for (const [y, r] of [[.32, .22], [.75, .14]] as const) { a.ring(gold, [0, y, -.26], r, .03, [0, 0, 0]); a.ball(ink, [0, y, -.25], [r * .9, r * .9, .05]); a.ball(steelDark, [0, y, -.29], [r * .35, r * .35, .04]); } },
};
/** What each prop is mostly made of. */
const FINISH: Partial<Record<ThingModel, Finish>> = {
  radish: 'belly', melon: 'gloss', doughnut: 'husk', record: 'gloss', heart: 'gloss', battery: 'gloss', bottle: 'gloss', lemon: 'belly',
  crab: 'shell', fish: 'weed', splat: 'gloss', suitcase: 'husk', lantern: 'gloss', microphone: 'gloss', junk: 'stone',
};
export function thingArt(model: ThingModel): T.BufferGeometry {
  const a = made(trim(new ToyPaint()), FINISH[model] ?? 'matte');
  DRAW[model](a);
  const mesh = a.mesh(new T.MeshBasicMaterial());
  return mesh.geometry;
}
/** Two horned posts and a banner. The road version spans a lane. */
export function gateArt(road: boolean): T.BufferGeometry {
  const a = made(trim(new ToyPaint()), 'wood'), w = road ? 4.4 : 2.1, h = road ? 3.6 : 2.7;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) a.tube(i % 2 ? white : purple, [side * w, (i + .5) * h / 6, 0], .13, h / 6, .13);
    a.ball(violet, [side * w, .09, 0], [.36, .13, .36]);
    a.ball(gold, [side * w, h + .13, 0], [.2, .2, .2]);
    limb(a, cream, [[side * w, h + .24, 0], [side * (w + .22), h + .5, 0], [side * (w + .1), h + .78, 0]], [.09, .07, .015], 8);
  }
  const swag: P[] = [-1, -.6, -.2, .2, .6, 1].map(t => [t * w, h - .05 - (1 - t * t) * .28, 0] as P);
  limb(a, gold, swag, [.05, .05], 7);
  const flags = road ? 13 : 8;
  for (let i = 0; i < flags; i++) {
    const t = (i + .5) / flags * 2 - 1, s = new T.Shape();
    s.moveTo(-.17, 0); s.lineTo(.17, 0); s.lineTo(0, -.42); s.closePath();
    a.add(new T.ExtrudeGeometry(s, { depth: .03, bevelEnabled: false }).translate(0, 0, -.015), [red, gold, sky, lime, pink][i % 5]!, [t * w, h - .08 - (1 - t * t) * .28, 0]);
  }
  return a.mesh(new T.MeshBasicMaterial()).geometry;
}
/** The gold mark that floats over somebody with work ("!") or a prize waiting ("?" would only confuse people, so it is a star). */
export function markArt(kind: 'offer' | 'ready' | 'talk'): T.BufferGeometry {
  const a = made(trim(new ToyPaint()), 'gloss');
  if (kind === 'offer') {
    a.add(new T.CylinderGeometry(.17, .085, .56, seg(16)), gold, [0, .56, 0]); a.ball(gold, [0, .84, 0], [.17, .1, .17]); a.ball(gold, [0, .09, 0], [.115, .115, .115]);
    a.add(new T.CylinderGeometry(.205, .115, .6, seg(16)), brass, [0, .56, .045], [1, 1, .55]); a.ball(brass, [0, .09, .04], [.15, .15, .085]);
  } else if (kind === 'ready') {
    star(a, brass, [0, .5, .03], .56, .1); star(a, gold, [0, .5, -.02], .46, .16); a.ball(0xfff2b0, [-.1, .62, -.1], [.07, .05, .03]);
  } else for (const x of [-.24, 0, .24]) a.ball(x ? cream : gold, [x, .45, 0], [.1, .1, .1]);
  return a.mesh(new T.MeshBasicMaterial()).geometry;
}
/** A chunky arrow that bobs over the next target. */
export function arrowArt(): T.BufferGeometry {
  const a = made(trim(new ToyPaint()), 'gloss');
  a.add(new T.ConeGeometry(.36, .5, 4), gold, [0, .25, 0], [1, 1, 1], [Math.PI, Math.PI / 4, 0]);
  a.box(gold, [0, .68, 0], [.26, .4, .26]);
  a.box(violet, [0, .88, 0], [.3, .08, .3]);
  return a.mesh(new T.MeshBasicMaterial()).geometry;
}
