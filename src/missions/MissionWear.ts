import * as T from 'three';
import type { MissionWearId } from './catalogue';
import type { Point, Section } from '../core/WearableSurfaces';

/** The modelling bench in KeepsakeModels, lent out so these pieces share its fabric and metal swatches. */
export interface WearBench {
  parts: T.BufferGeometry[];
  shape(geometry: T.BufferGeometry, colour: number, p: Point, rotation?: Point, size?: Point): void;
  box(p: Point, size: Point, c: number, r?: Point, bevel?: number): void;
  ball(p: Point, size: Point, c: number, r?: Point): void;
  ring(p: Point, radius: number, tube: number, c: number, r?: Point, size?: Point): void;
  lathe(p: Point, profile: [number, number][], c: number, r?: Point): void;
  rod(a: Point, b: Point, r: number, c: number, r2?: number, sides?: number): void;
  star(p: Point, r: number, c: number, rot?: Point): void;
  vein(points: Point[], radius: number, colour: number, steps?: number): void;
  sweep(sections: Section[], widthAxis: Point, colour: number): void;
  plaque(outline: T.Shape, depth: number, colour: number, p: Point, rot?: Point, bevel?: number): void;
  glass(profile: [number, number][], colour: number): void;
}
/** A piece that moves on its own: the wings and the cape cloth hang off the shell. */
export type WearPart = 'shell' | 'left' | 'right' | 'cloth';

const half = Math.PI / 2;
const gold = 0xe9b85e, brass = 0xa16b37, cream = 0xf4dfab, red = 0xaf4649, navy = 0x304d62, linen = 0xf4edcf;
const flat = 0xfff8ea, ink = 0x241c2b, orange = 0xff8a1f, bullion = 0xffc62e, bullionDark = 0xd98f1c;

export const isMissionWear = (id: string): id is MissionWearId => id in PIECES;
/** Neck pieces that hang round the collar instead of pinning to one side of it. */
export const DRAPED: ReadonlySet<string> = new Set<MissionWearId>(['goat-chain', 'flower-lei']);

/** The curve of a necklace across the chest, from shoulder to shoulder. */
const drape = (t: number, drop = .3): Point => [.225 * Math.sin(t * 1.5), .18 - drop * (1 - t * t), -.165 + .11 * t * t];

/** A sheet of cloth with a lining, thick enough to read from both sides. */
function cloth(b: WearBench, at: (u: number, v: number) => Point, top: number, lining: number): void {
  const nu = 14, nv = 12;
  for (const under of [false, true]) {
    const points: number[] = [], uv: number[] = [], index: number[] = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu * 2 - 1, v = j / nv, [x, y, z] = at(u, v);
      const edge = i === 0 || i === nu || j === 0 || j === nv;
      points.push(x, y - (under && !edge ? .02 : 0), z);
      uv.push(i / nu, v);
      if (!i || !j) continue;
      const d = j * (nu + 1) + i, c = d - 1, a = c - nu - 1, e = d - nu - 1;
      if (under) index.push(a, e, c, e, d, c); else index.push(a, c, e, e, c, d);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    b.shape(g, under ? lining : top, [0, 0, 0]);
  }
}
export const capeEdge = (u: number, v: number): Point => {
  const width = .2 + .15 * v ** .7, wave = Math.sin(u * 5.2 + v * 3) * .02 * v;
  return [u * width, .075 - .16 * Math.abs(u) ** 2.4 * (.35 + .65 * v) + .1 * v * v + wave, -.13 + v * .82 - .035 * u * u * v];
};

function flower(b: WearBench, at: Point, size: number, colour: number, tilt: Point): void {
  const start = b.parts.length;
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * .4;
    b.ball([Math.cos(a) * size * .62, Math.sin(a) * size * .62, 0], [size * .52, size * .37, size * .2], colour, [0, 0, a]);
  }
  b.ball([0, 0, -size * .17], [size * .27, size * .27, size * .2], bullion);
  b.ball([0, 0, -size * .36], [size * .1, size * .1, size * .12], orange);
  for (const g of b.parts.slice(start)) g.rotateX(tilt[0]).rotateY(tilt[1]).rotateZ(tilt[2]).translate(...at);
}

const PIECES: Record<MissionWearId, (b: WearBench, part?: WearPart) => void> = {
  'chef-tower': b => {
    b.lathe([0, 0, 0], [[.175, 0], [.2, .006], [.206, .05], [.2, .1], [.182, .106]], linen);
    b.ring([0, .012, 0], .2, .006, red, [half, 0, 0]);
    // Four pleated puffs, each one further off balance than the last.
    let x = 0, y = .1, z = 0;
    for (let i = 0; i < 4; i++) {
      const r = .225 - i * .018, tall = .15 - i * .008, lean = [.02, -.055, .06, -.05][i]!;
      const puff = new T.SphereGeometry(1, 40, 14), p = puff.getAttribute('position');
      for (let k = 0; k < p.count; k++) {
        const a = Math.atan2(p.getZ(k), p.getX(k)), fold = 1 + .055 * Math.cos(11 * a) * (1 - Math.abs(p.getY(k)) ** 3);
        p.setXYZ(k, p.getX(k) * fold, p.getY(k), p.getZ(k) * fold);
      }
      puff.computeVertexNormals();
      x += lean; z += .012;
      b.shape(puff, i % 2 ? linen : flat, [x, y + tall * .5, z], [0, i, -lean * 2.6], [r, tall * .8, r]);
      y += tall * .82;
      if (i < 3) b.ring([x, y + .004, z], r * .58, .012, i === 1 ? red : cream, [half, 0, 0]);
    }
    // A hot roll on top, and the wooden spoon holding the whole thing up.
    b.ball([x, y + .05, z], [.085, .055, .08], 0xd88c43);
    b.ball([x, y + .083, z], [.05, .03, .046], 0xf2b867);
    b.rod([.2, .04, .03], [.215, .47, .05], .012, 0xb8824d, .012, 8);
    b.ball([.217, .52, .052], [.042, .062, .022], 0xb8824d);
    for (const [bx, by, a] of [[.17, .2, .5], [-.17, .29, -.4]] as const) b.box([bx, by, -.115], [.09, .025, .008], 0xffd9a0, [0, -bx * 3, a], .004);
  },
  'captain-bicorne': b => {
    b.lathe([0, 0, 0], [[.17, 0], [.192, .01], [.188, .07], [.15, .13], [.08, .165], [.002, .17]], navy);
    for (const side of [-1, 1]) {
      const flap = new T.Shape();
      flap.moveTo(-.37, .02); flap.quadraticCurveTo(-.4, .085, -.33, .11); flap.quadraticCurveTo(-.17, .3, 0, .315);
      flap.quadraticCurveTo(.17, .3, .33, .11); flap.quadraticCurveTo(.4, .085, .37, .02); flap.quadraticCurveTo(0, -.06, -.37, .02);
      const start = b.parts.length;
      b.plaque(flap, .02, side < 0 ? 0x2c3f8f : navy, [0, 0, 0], [0, 0, 0], .008);
      const trim: Point[] = [[-.375, .045, 0], [-.33, .112, 0], [-.19, .248, 0], [0, .315, 0], [.19, .248, 0], [.33, .112, 0], [.375, .045, 0]];
      b.vein(trim.map(([x, y]) => [x, y, .012] as Point), .015, bullion, 28);
      for (const g of b.parts.slice(start)) {
        // Wrap both flaps round the crown so the two points meet over the ears.
        const p = g.getAttribute('position');
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), y = p.getY(i);
          p.setZ(i, p.getZ(i) + side * (.17 - 1.02 * x * x) + side * (.12 - y) * .16);
        }
        g.computeVertexNormals();
      }
    }
    // The badge: crossed carrots under a very serious goat.
    b.shape(new T.CylinderGeometry(.075, .075, .03, 24), bullionDark, [0, .16, -.185], [half, 0, 0]);
    b.ball([0, .165, -.205], [.04, .046, .022], flat);
    for (const side of [-1, 1]) {
      b.vein([[side * .018, .2, -.206], [side * .04, .23, -.205], [side * .062, .222, -.2]], .009, flat, 8);
      b.ball([side * .015, .172, -.226], [.007, .009, .005], ink);
      b.rod([side * -.055, .098, -.212], [side * .05, .135, -.214], .006, orange, .014, 8);
      b.ball([side * .372, .035, 0], [.026, .026, .026], bullion);
      for (let i = 0; i < 5; i++) b.rod([side * .372, .02, 0], [side * (.355 + i * .009), -.062, -.018 + i * .009], .006, bullionDark, .008, 6);
    }
  },
  'astro-bubble': b => {
    // A goldfish bowl worn as a hat, with the previous tenant still in it.
    b.lathe([0, 0, 0], [[.16, 0], [.196, .004], [.208, .03], [.2, .062], [.172, .07]], 0xffffff);
    b.ring([0, .033, 0], .206, .011, orange, [half, 0, 0]);
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + .39; b.ball([Math.sin(a) * .2, .062, Math.cos(a) * .2], [.015, .011, .015], brass); }
    b.lathe([0, .06, 0], [[.002, 0], [.16, 0], [.178, .024], [.165, .042], [.002, .05]], 0xf9b245);
    for (let i = 0; i < 16; i++) { const a = i * 2.4, r = .03 + .118 * (i / 16); b.ball([Math.cos(a) * r, .108, Math.sin(a) * r], [.018, .013, .018], [0xff7fa5, 0x57d8e8, 0xfff4dc, 0x9be23c][i % 4]!); }
    // Neil.
    b.ball([.015, .24, -.035], [.066, .05, .086], 0xff7a1c);
    b.ball([.015, .222, -.055], [.05, .032, .062], 0xffc070);
    b.shape(new T.ConeGeometry(.055, .085, 10), 0xff9f3c, [.015, .245, .075], [-half, 0, 0], [.35, 1, 1.15]);
    b.shape(new T.ConeGeometry(.032, .06, 8), 0xff9f3c, [.015, .3, -.022], [.5, 0, 0], [.35, 1, 1]);
    for (const side of [-1, 1]) {
      b.ball([.015 + side * .05, .256, -.088], [.021, .023, .021], 0xffffff);
      b.ball([.015 + side * .063, .257, -.099], [.011, .013, .01], ink);
    }
    for (const [x, z, h] of [[-.095, .05, .17], [-.112, .02, .11], [.1, .075, .13]] as const) b.vein([[x, .1, z], [x + .018, .1 + h * .4, z], [x - .014, .1 + h * .72, z + .01], [x + .01, .1 + h, z]], .01, 0x4fbf63, 12);
    for (const [x, y, z, r] of [[.05, .32, -.06, .011], [.062, .353, -.05, .015], [.042, .39, -.055, .01]] as const) b.ball([x, y, z], [r, r, r], 0xdff8ff);
    b.rod([-.15, .05, .09], [-.215, .37, .125], .007, brass, .007, 8);
    b.ball([-.218, .392, .126], [.03, .03, .03], 0xff4f6d);
    b.glass([[.172, .06], [.232, .13], [.256, .22], [.238, .31], [.188, .385], [.158, .405], [.15, .415]], 0xbfeaff);
    b.ring([0, .414, 0], .152, .01, 0xdff6ff, [half, 0, 0]);
  },
  'party-afro': b => {
    const hair = 0x6d2bbd, deep = 0x54209a, bright = 0x8d45e0;
    b.ball([0, .2, .02], [.3, .265, .285], deep);
    for (let i = 0; i < 46; i++) {
      const y = 1 - i / 45 * 1.45, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996, s = .072 + (i * 7 % 5) * .006;
      b.ball([Math.cos(a) * r * .285, .2 + y * .25, .02 + Math.sin(a) * r * .27], [s, s, s], [hair, bright, deep][i % 3]!);
    }
    b.ring([0, .055, 0], .235, .028, orange, [half, 0, 0], [1, 1, 1.5]);
    b.ring([0, .055, 0], .247, .012, bullion, [half, 0, 0]);
    b.star([0, .066, -.262], .05, bullion, [0, Math.PI, 0]);
    // The pick, permanently lost in there.
    b.box([.17, .47, .03], [.095, .04, .024], 0xff4f8f, [0, 0, -.5], .012);
    b.box([.193, .51, .03], [.034, .06, .022], 0xff4f8f, [0, 0, -.5], .012);
    for (let i = 0; i < 5; i++) b.rod([.135 + i * .017, .475 - i * .0095, .03], [.085 + i * .017, .385 - i * .0095, .03], .0045, 0xff4f8f, .003, 6);
    for (let i = 0; i < 9; i++) { const a = i * 2.4 + .4, y = .3 + (i % 4) * .045; b.star([Math.cos(a) * .27, y, .02 + Math.sin(a) * .255], .021, 0xfff2a8, [0, half - a, 0]); }
  },
  'goat-chain': b => {
    for (let i = -8; i <= 8; i++) {
      const t = i / 8.6, at = drape(t), next = drape(t + .02);
      const lean = Math.atan2(next[1] - at[1], next[0] - at[0]);
      b.ring(at, .024, .0085, i % 2 ? bullion : bullionDark, i % 2 ? [0, 0, lean] : [half, lean, 0], [1.35, 1, 1]);
    }
    const y = -.235, z = -.185;
    b.ring([0, y + .145, z + .006], .022, .009, bullion, [0, half, 0]);
    b.shape(new T.CylinderGeometry(.135, .135, .035, 40), bullion, [0, y, z], [half, 0, 0]);
    b.ring([0, y, z - .017], .121, .014, bullionDark);
    b.shape(new T.CylinderGeometry(.1, .1, .01, 32), 0xffe08a, [0, y, z - .018], [half, 0, 0]);
    // A fat G. The rest of the letters are implied.
    const arc: Point[] = [];
    for (let i = 0; i <= 12; i++) { const a = .72 + i / 12 * 4.9; arc.push([-.06 * Math.cos(a), y + .064 * Math.sin(a), z - .03]); }
    arc.push([-.058, y - .004, z - .03], [-.012, y - .004, z - .03]);
    b.vein(arc, .015, 0x8a4bd0, 44);
    for (const side of [-1, 1]) b.vein([[side * .055, y + .118, z], [side * .1, y + .175, z], [side * .155, y + .17, z], [side * .165, y + .13, z]], .017, bullionDark, 14);
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + .26; b.shape(new T.OctahedronGeometry(.013), 0xe9fbff, [Math.sin(a) * .121, y + Math.cos(a) * .121, z - .032]); }
  },
  'flower-lei': b => {
    b.vein([-1, -.75, -.5, -.25, 0, .25, .5, .75, 1].map(t => drape(t, .27)), .018, 0x4fa85a, 32);
    const colours = [0xff5f9e, 0xffd23c, 0xfff6ec, 0xff8a3c, 0xc77dff];
    for (let i = -6; i <= 6; i++) {
      const t = i / 6.2, [x, y, z] = drape(t, .27);
      flower(b, [x, y - .004, z - .03], .064 - Math.abs(t) * .006, colours[(i + 20) % 5]!, [.12 - .25 * t * t, -t * .85, i]);
      if (i < 6) {
        const [lx, ly, lz] = drape((i + .5) / 6.2, .27);
        b.ball([lx, ly - .045, lz - .012], [.014, .038, .01], 0x6fc45c, [0, 0, (i + .5) * .2]);
      }
    }
  },
  'hero-cape': (b, part) => {
    if (part !== 'cloth') {
      // A stiff collar and two gold clasps stay put while the cloth flies.
      b.sweep([[-.2, .02, -.1, .05, .014], [-.13, .085, -.15, .06, .016], [0, .108, -.165, .062, .017], [.13, .085, -.15, .06, .016], [.2, .02, -.1, .05, .014]], [0, .8, -.6], 0xd8283c);
      for (const side of [-1, 1]) { b.shape(new T.CylinderGeometry(.036, .036, .02, 20), bullion, [side * .16, .075, -.135], [.5, 0, side * -.5]); b.ball([side * .163, .086, -.14], [.016, .012, .016], 0x57d8e8); }
    }
    if (part !== 'shell') {
      cloth(b, capeEdge, 0xe0303f, bullion);
      // The badge of a hero who has not picked a name yet.
      const [, y, z] = capeEdge(0, .46);
      b.shape(new T.CylinderGeometry(.115, .115, .016, 32), bullion, [0, y + .012, z], [-.13, 0, 0]);
      b.shape(new T.CylinderGeometry(.097, .097, .02, 32), 0x6d2bbd, [0, y + .014, z], [-.13, 0, 0]);
      b.star([0, y + .02, z], .083, 0xfff2a8, [-half - .13, 0, 0]);
      const hem = (u: number): Point => { const [x, h, d] = capeEdge(u, .985); return [x, h + .006, d]; };
      b.vein([-1, -.75, -.5, -.25, 0, .25, .5, .75, 1].map(hem), .012, bullion, 32);
    }
  },
  'butterfly-wings': (b, part) => {
    if (part !== 'left' && part !== 'right') {
      // A fuzzy little bug strapped between the shoulder blades, working very hard.
      for (let i = 0; i < 6; i++) b.ball([0, .085, -.07 + i * .062], [.062 - Math.abs(i - 1.6) * .007, .056 - Math.abs(i - 1.6) * .006, .045], i % 2 ? bullion : 0x3a2947);
      b.ball([0, .125, -.125], [.055, .055, .055], 0x3a2947);
      for (const side of [-1, 1]) {
        b.ball([side * .028, .145, -.163], [.02, .025, .017], 0xffffff);
        b.ball([side * .028, .146, -.176], [.01, .013, .008], ink);
        b.vein([[side * .02, .17, -.13], [side * .045, .23, -.155], [side * .075, .25, -.19]], .0055, 0x3a2947, 10);
        b.ball([side * .077, .252, -.194], [.014, .014, .014], orange);
        b.sweep([[side * .04, .05, -.03, .02, .009], [side * .15, .02, -.07, .02, .009], [side * .22, -.07, -.1, .02, .009]], [0, .3, 1], red);
      }
    }
    for (const side of [-1, 1]) if (!part || (part === 'left') === (side < 0)) wing(b, side, part ? 0 : .62);
  },
  'clam-crown': b => {
    b.lathe([0, 0, 0], [[.172, 0], [.196, .004], [.204, .035], [.2, .075], [.18, .08]], bullion);
    b.ring([0, .008, 0], .199, .012, bullionDark, [half, 0, 0]);
    b.ring([0, .075, 0], .199, .009, bullionDark, [half, 0, 0]);
    for (let i = 0; i < 7; i++) {
      const a = i * Math.PI * 2 / 7, front = i === 0, s = front ? 1.5 : 1, start = b.parts.length;
      // Scallop shells instead of spikes. The biggest one faces forward.
      for (let k = -2; k <= 2; k++) b.ball([k * .021 * s, .062 * s - Math.abs(k) * .008 * s, 0], [.0155 * s, .058 * s, .017 * s], front ? 0xff9fc0 : k % 2 ? 0xffd3e0 : flat, [0, 0, -k * .24]);
      b.ball([0, .008, -.006], [.022 * s, .016 * s, .018 * s], bullionDark);
      if (front) b.ball([0, .03, -.03], [.026, .026, .026], 0xf4ecff);
      for (const g of b.parts.slice(start)) g.translate(0, .078, -.193).rotateY(-a);
      const c = a + Math.PI / 7;
      b.ball([Math.sin(c) * .2, .042, -Math.cos(c) * .2], [.02, .02, .02], i % 2 ? 0x57d8e8 : 0xf4ecff);
    }
    for (const [x, z, lean] of [[-.13, .1, -.3], [.14, .08, .35]] as const) {
      b.vein([[x, .07, z], [x + lean * .06, .16, z + .01], [x + lean * .2, .235, z]], .013, 0xff6f86, 12);
      b.vein([[x + lean * .06, .15, z + .01], [x - lean * .08, .215, z + .025]], .01, 0xff6f86, 8);
      b.ball([x + lean * .2, .24, z], [.016, .016, .016], 0xffb3c0);
      b.ball([x - lean * .08, .22, z + .025], [.013, .013, .013], 0xffb3c0);
    }
  },
};

/** A monarch wing: dark frame, two glowing panels and a dotted rim. It lies flat and hinges along the spine. */
function wing(b: WearBench, side: number, raise: number): void {
  const start = b.parts.length, frame = 0x35243f;
  const outline = (points: readonly (readonly [number, number])[], shrink: number, cx: number, cy: number): T.Shape => {
    const s = new T.Shape();
    const curve = new T.CatmullRomCurve3(points.map(([x, y]) => new T.Vector3(side * (cx + (x - cx) * shrink), cy + (y - cy) * shrink, 0)), true, 'catmullrom', .55);
    curve.getPoints(30).forEach((p, i) => i ? s.lineTo(p.x, p.y) : s.moveTo(p.x, p.y));
    return s;
  };
  const upper = [[.02, .03], [.12, -.16], [.33, -.33], [.54, -.36], [.6, -.24], [.5, -.02], [.28, .1]] as const;
  const lower = [[.02, .05], [.2, .06], [.42, .12], [.46, .28], [.34, .43], [.2, .4], [.09, .24]] as const;
  for (const [points, cx, cy, colour, hot] of [[upper, .34, -.13, 0xff8a1f, 0xffc23c], [lower, .25, .22, 0xff6f2c, 0xffb03c]] as const) {
    b.plaque(outline(points, 1, cx, cy), .012, frame, [0, 0, -.006], [0, 0, 0], .006);
    b.plaque(outline(points, .77, cx, cy), .026, colour, [0, 0, -.013], [0, 0, 0], .003);
    b.plaque(outline(points, .4, cx, cy), .034, hot, [0, 0, -.017], [0, 0, 0], .003);
    for (let i = 1; i < 6; i++) {
      const [x, y] = points[i]!, px = side * (cx + (x - cx) * .895), py = cy + (y - cy) * .895;
      b.ball([px, py, 0], [.017, .017, .019], flat);
    }
    for (const i of [2, 3, 4, 5]) { const [x, y] = points[i]!; b.rod([side * .03, .04, 0], [side * (cx + (x - cx) * .8), cy + (y - cy) * .8, 0], .02, frame, .008, 6); }
  }
  for (const g of b.parts.slice(start)) g.rotateX(half).rotateZ(side * raise).translate(side * (raise ? .035 : 0), raise ? .1 : 0, 0);
}
export const WING_HINGE = { x: .035, y: .1, z: .02 } as const;

export function buildMissionWear(bench: WearBench, id: MissionWearId, part?: WearPart): void {
  // Beads, petals and curls come by the dozen, so small balls get fewer faces than big ones.
  const ball: WearBench['ball'] = (p, size, c, r = [0, 0, 0]) => {
    const reach = Math.max(...size), wide = reach < .022 ? 6 : reach < .05 ? 8 : reach < .1 ? 10 : 18;
    bench.shape(new T.SphereGeometry(1, wide, Math.max(4, Math.round(wide * .6))), c, p, r, size);
  };
  PIECES[id]({ ...bench, ball }, part);
}
