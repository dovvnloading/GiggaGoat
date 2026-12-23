import * as T from 'three';
import { ToyPaint } from '../core/PrizeArt';
import { seg } from './fidelity';
import { made } from './finish';
import { trim } from './GarageModels';

type P = [number, number, number];
const half = Math.PI / 2;
const shell = 0xe8452c, shellDark = 0xb82c22, shellLight = 0xff7a45, belly = 0xffdca6, cream = 0xfff4dc, ink = 0x2a1c2c;
const gold = 0xffc62e, goldDark = 0xd98f1c, weed = 0x3f9b57, weedDark = 0x27734a, pearl = 0xf4ecff, coral = 0xff7fa5;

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

/** A dome with an inside, so an eyelid has a real edge. `open` is how far down it reaches, in radians. */
function cap(open: number): T.BufferGeometry {
  const steps = seg(9), profile: T.Vector2[] = [];
  for (let i = 0; i <= steps; i++) { const a = i / steps * open; profile.push(new T.Vector2(Math.sin(a) * 1.13, Math.cos(a) * 1.13)); }
  for (let i = steps; i >= 0; i--) { const a = i / steps * open; profile.push(new T.Vector2(Math.sin(a) * .98, Math.cos(a) * .98)); }
  return new T.LatheGeometry(profile.reverse(), seg(20));
}
export interface CrabPose {
  /** 0–1, how fast he is scuttling. */
  walk: number;
  /** 0–1, claws thrown up in the air. */
  cheer?: number;
  /** 0–1, jaws of the claws open. */
  open?: number;
  /** 0–1, eyes shut. */
  blink?: number;
  /** Where the eyes swing, in radians. */
  look?: number;
}
/** A crab made of a few moving pieces. Faces +Z with his feet on the ground; the shell is two units wide. */
export class CrabRig {
  readonly root = new T.Group();
  readonly body = new T.Group();
  private readonly legs: T.Group[] = [];
  private readonly arms: T.Group[] = [];
  private readonly jaws: T.Group[] = [];
  private readonly eyes: T.Group[] = [];
  private readonly lids: T.Mesh[] = [];
  private stride = 0;

  constructor(material: T.Material, private readonly king: boolean) {
    this.root.name = king ? 'King Clawd' : 'Pinchy';
    this.root.add(this.body);
    const main = king ? shell : 0xff6f5e, dark = king ? shellDark : 0xe0463f, light = king ? shellLight : 0xff9c80;
    const a = trim(new ToyPaint());
    // One big smooth shell, a pale underside and a rounded brow ridge.
    made(a, 'shell');
    a.ball(main, [0, .74, -.03], [1.02, .5, .74]);
    made(a, 'belly').ball(belly, [0, .6, .05], [.93, .4, .7]);
    made(a, 'shell').ball(light, [0, .98, -.12], [.66, .28, .48]);
    for (const side of [-1, 1]) {
      a.ball(main, [side * .5, .96, .4], [.34, .19, .24]);
      made(a, 'belly').ball(coral, [side * .56, .62, .62], [.13, .09, .06]);
      made(a, 'shell');
      if (!king) continue;
      // Battle-worn: rim spikes, barnacles and one starfish that refuses to leave.
      for (const [x, z, r] of [[.93, -.3, .13], [.99, -.02, .15], [.86, -.55, .11]] as const) a.ball(shellLight, [side * x, .84, z], [r, r * .8, r]);
    }
    if (king) {
      for (const [x, y, z, r] of [[-.52, 1.12, -.28, .1], [-.66, 1.03, -.12, .075], [-.45, 1.16, -.46, .07], [.6, 1.06, -.36, .085]] as const) {
        made(a, 'stone').add(new T.CylinderGeometry(r * .45, r, r * 1.1, seg(14)), cream, [x, y, z], [1, 1, 1], [-.2, 0, -x * .5]);
        a.ball(0x8a6f73, [x * 1.01, y + r * .55, z], [r * .36, r * .2, r * .36]);
      }
      made(a, 'belly');
      for (let i = 0; i < 5; i++) {
        const angle = i * Math.PI * .4;
        a.ball(gold, [.42 + Math.cos(angle) * .1, 1.17 - Math.sin(angle) * .01, -.4 + Math.sin(angle) * .1], [.1, .045, .05], [0, -angle, -.25]);
      }
      a.ball(goldDark, [.42, 1.2, -.4], [.055, .045, .055]);
    } else for (const [x, z, r] of [[-.34, -.3, .11], [.3, -.38, .09], [.02, -.52, .07], [.46, -.1, .06]] as const) a.ball(cream, [x, 1.13 - Math.abs(x) * .2, z], [r, r * .4, r]);
    // A grin wide enough to sell the joke.
    made(a, 'gloss').ball(ink, [0, .6, .68], [.34, .13, .1]);
    a.ball(0xe2566f, [0, .54, .745], [.18, .055, .045]);
    made(a, 'pearl');
    if (king) for (const x of [-.16, .02, .19]) a.box(cream, [x, .665, .762], [.09, .075, .03]);
    else a.box(cream, [.03, .665, .766], [.12, .08, .03]);
    this.piece(this.body, a, material, 'body');

    if (king) {
      const crown = made(trim(new ToyPaint()), 'gold');
      crown.tube(gold, [0, .06, 0], .31, .16, .28);
      crown.ring(goldDark, [0, -.01, 0], .285, .032);
      crown.ring(goldDark, [0, .14, 0], .315, .026);
      for (let i = 0; i < 6; i++) {
        const angle = i * Math.PI / 3, x = Math.sin(angle), z = Math.cos(angle);
        made(crown, 'gold').add(new T.ConeGeometry(.115, .28, seg(16)), gold, [x * .3, .27, z * .3], [1, 1, .55], [z * .16, angle, -x * .16]);
        made(crown, 'gloss').ball(i % 2 ? coral : pearl, [x * .325, .43, z * .325], [.055, .055, .055]);
        crown.ball(i % 2 ? pearl : 0x57d8e8, [x * .315, .065, z * .315], [.048, .048, .03], [0, angle, 0]);
      }
      const hat = this.piece(this.body, crown, material, 'crown');
      hat.position.set(-.05, 1.22, .06); hat.rotation.set(-.08, 0, .13);
      // A kelp moustache, because he is a serious monarch.
      const tache = made(trim(new ToyPaint()), 'weed');
      for (const side of [-1, 1]) {
        limb(tache, weed, [[0, .79, .79], [side * .24, .8, .82], [side * .48, .69, .76], [side * .63, .75, .69]], [.05, .085, .06, .012], 8, .6);
        limb(tache, weedDark, [[side * .05, .755, .82], [side * .22, .74, .84], [side * .4, .64, .79]], [.02, .04, .008], 7, .7);
      }
      this.piece(this.body, tache, material, 'moustache');
    }

    for (const side of [-1, 1]) {
      const tag = side < 0 ? 'left' : 'right', eye = new T.Group(), stalk = made(trim(new ToyPaint()), 'shell'), r = king ? .2 : .27, x = side * (king ? .33 : .29);
      eye.position.set(x, .98, .45);
      const top = king ? .5 : .4;
      limb(stalk, main, [[0, -.08, 0], [side * .02, top * .5, .02], [side * .04, top, .03]], [.1, .075, .085], 9);
      made(stalk, 'eye').ball(0xfffdf6, [side * .04, top + r * .6, .04], [r, r * 1.06, r]);
      // A proper amber iris, dark at the rim, with the pupil sunk into it.
      stalk.ball(0x9a4a12, [side * .032, top + r * .62, .04 + r * .62], [r * .62, r * .68, r * .42]);
      stalk.ball(0xffb02a, [side * .032, top + r * .62, .04 + r * .69], [r * .53, r * .59, r * .375]);
      stalk.ball(ink, [side * .03, top + r * .62, .04 + r * .79], [r * .34, r * .42, r * .3]);
      stalk.ball(0xffffff, [side * .03 + r * .17, top + r * .86, .04 + r * 1.02], [r * .16, r * .16, r * .1]);
      this.piece(eye, stalk, material, tag + '-eye');
      const lid = made(trim(new ToyPaint()), 'shell');
      // Resting lids give the king his permanent look of mild disappointment.
      lid.add(cap(king ? 1.18 : .8), dark, [0, 0, 0], [r, r * 1.06, r]);
      const shut = this.piece(eye, lid, material, tag + '-lid');
      shut.position.set(side * .04, top + r * .6, .04); shut.rotation.set(king ? .12 : -.2, 0, king ? side * -.16 : 0);
      this.lids.push(shut); this.eyes.push(eye); this.body.add(eye);

      // Four legs a side in two alternating pairs, each swinging from the hip.
      for (const pair of [0, 1]) {
        const leg = new T.Group(), paint = made(trim(new ToyPaint()), 'shell');
        leg.position.set(side * .74, .55, 0);
        for (const i of [pair, pair + 2]) {
          const z = .28 - i * .27, spread = (1.5 - i) * .24;
          limb(paint, i % 2 ? main : dark, [[-side * .1, .02, z], [side * .33, .27, z + spread * .5], [side * .6, .13, z + spread]], [.11, .105, .075], 9);
          limb(paint, i % 2 ? light : main, [[side * .58, .16, z + spread], [side * .75, -.18, z + spread * 1.35], [side * .8, -.55, z + spread * 1.6]], [.085, .068, .018], 9);
        }
        this.piece(leg, paint, material, tag + '-legs-' + pair);
        this.legs.push(leg); this.body.add(leg);
      }

      // The king's right claw is comically oversized.
      const arm = new T.Group(), size = king ? (side < 0 ? 1.34 : .94) : .74, paint2 = made(trim(new ToyPaint()), 'shell');
      arm.position.set(side * .72, .72, .42);
      limb(paint2, dark, [[0, 0, 0], [side * .36, -.02, .22], [side * .5, .12, .5]], [.12, .13, .115], 10);
      paint2.ball(light, [side * .5, .13, .5], [.15, .15, .15]);
      const wrist: P = [side * .47, .2, .58], hand = new T.Group();
      this.piece(arm, paint2, material, tag + '-arm');
      hand.position.set(...wrist); hand.scale.setScalar(size); hand.rotation.set(-.35, -side * .42, 0);
      const palm = made(trim(new ToyPaint()), 'shell');
      palm.ball(main, [0, .13, .27], [.27, .27, .36]);
      palm.ball(light, [0, .27, .2], [.18, .14, .22]);
      limb(palm, main, [[0, -.02, .42], [0, -.05, .68], [0, .1, .92]], [.17, .15, .025], 10);
      if (king) for (let i = 0; i < 4; i++) palm.ball(light, [side * .2, .2 - Math.abs(i - 1.5) * .04, .1 + i * .12], [.05, .05, .05]);
      made(palm, 'pearl');
      for (const z of [.6, .72]) palm.ball(cream, [0, .075, z], [.045, .05, .045]);
      this.piece(hand, palm, material, tag + '-claw');
      const jaw = new T.Group(), finger = made(trim(new ToyPaint()), 'shell');
      jaw.position.set(0, .2, .46);
      limb(finger, main, [[0, .02, -.08], [0, .13, .26], [0, .02, .52]], [.17, .15, .022], 10);
      made(finger, 'pearl');
      for (const z of [.18, .31]) finger.ball(cream, [0, -.015, z], [.045, .05, .045]);
      this.piece(jaw, finger, material, tag + '-jaw');
      hand.add(jaw); arm.add(hand);
      this.arms.push(arm); this.jaws.push(jaw); this.body.add(arm);
    }
  }
  private piece(parent: T.Object3D, paint: ToyPaint, material: T.Material, name: string): T.Mesh {
    const mesh = paint.mesh(material);
    mesh.name = name;
    parent.add(mesh);
    return mesh;
  }
  pose(time: number, dt: number, { walk, cheer = 0, open = 0, blink = 0, look = 0 }: CrabPose): void {
    this.stride += dt * (3 + 15 * walk);
    const step = Math.min(1, walk * 1.6);
    this.legs.forEach((leg, i) => {
      const side = i < 2 ? -1 : 1, phase = this.stride + (i % 2) * Math.PI + (side < 0 ? 0 : 1.2);
      leg.rotation.set(0, Math.cos(phase) * .3 * step, side * Math.max(0, Math.sin(phase)) * .34 * step);
    });
    const breathe = Math.sin(time * 1.9);
    this.body.position.y = breathe * .018 + Math.abs(Math.sin(this.stride)) * .05 * step + cheer * .05 * (1 + Math.sin(time * 13));
    this.body.rotation.z = Math.sin(this.stride) * .045 * step;
    this.arms.forEach((arm, i) => {
      const side = i ? 1 : -1, sway = Math.sin(time * 1.5 + i * 1.7);
      arm.rotation.set(-.12 + sway * .06 - cheer * (1.05 + .22 * Math.sin(time * 12 + i * 2)), -side * (.18 * cheer), side * (.06 * sway + .3 * cheer));
      // An idle click now and then, a proper snap when he has something to say.
      const idle = Math.max(0, Math.sin(time * 1.1 + i * 2.6) - .86) * 3;
      this.jaws[i]!.rotation.x = -.16 - .62 * Math.max(open, idle);
    });
    this.eyes.forEach((eye, i) => { eye.rotation.set(Math.sin(time * 1.3 + i * .8) * .05, look * .6, Math.sin(time * 1.7 + i * 1.9) * .07); });
    const shut = Math.max(blink, Math.sin(time * .83) > .986 ? 1 : 0);
    for (const lid of this.lids) lid.scale.set(1, 1, 1), lid.rotation.x = (this.king ? .12 : -.2) + shut * 1.15;
  }
}

/** A tall lazy palm. The crown is separate so it can shiver, and the nuts so they can fall. */
export function coconutTree(material: T.Material): { root: T.Group; crown: T.Group; nuts: T.Mesh[] } {
  const root = new T.Group(), crown = new T.Group(), a = made(trim(new ToyPaint()), 'bark');
  root.name = 'Coconut tree';
  const path: P[] = [[0, -.35, 0], [0, 1.5, -.02], [0, 3.2, -.34], [0, 4.7, -.98], [0, 5.9, -1.78]];
  const curve = new T.CatmullRomCurve3(path.map(p => new T.Vector3(...p))), up = new T.Vector3(0, 1, 0);
  limb(a, 0xa9764a, path, [.36, .29, .25, .22, .2], 12);
  // Chunky trunk rings, each one tipped with the lean.
  for (let i = 1; i < 15; i++) {
    const t = i / 15, p = curve.getPoint(t), turn = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(up, curve.getTangent(t)));
    const r = .345 - t * .125;
    a.add(new T.CylinderGeometry(r * 1.13, r * .96, .17, seg(12)), i % 2 ? 0xc08a58 : 0xb57f4f, [p.x, p.y, p.z], [1, 1, 1], [turn.x, turn.y, turn.z]);
  }
  for (let i = 0; i < 6; i++) { const t = i * 1.05; a.ball(0x96683f, [Math.cos(t) * .3, .02, Math.sin(t) * .3], [.17, .15, .17]); }
  // A dent at horn height, where somebody has done this before.
  a.ball(0x7b5233, [0, .95, .27], [.15, .19, .06]);
  const trunk = a.mesh(material);
  trunk.name = 'trunk';
  root.add(trunk);

  const top = path.at(-1)!;
  crown.position.set(...top);
  const leaves = made(trim(new ToyPaint()), 'leaf');
  for (let i = 0; i < 10; i++) {
    const inner = i > 6, turn = inner ? (i - 7) * 2.09 + .5 : i * Math.PI * 2 / 7, reach = inner ? 1.75 : 2.5, lift = inner ? 1.05 : .52;
    frond(leaves, turn, reach, lift, inner ? 0x8fd158 : i % 2 ? 0x57b04b : 0x6bc152);
  }
  leaves.ball(0x7ea33f, [0, .06, 0], [.27, .24, .27]);
  const fronds = leaves.mesh(material);
  fronds.name = 'fronds';
  crown.add(fronds);
  const nuts: T.Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const nut = coconut(material), angle = i * 1.256 + .3;
    nut.position.set(Math.cos(angle) * .31, -.16 - (i % 2) * .13, Math.sin(angle) * .31);
    nut.name = 'nut-' + i;
    crown.add(nut);
    nuts.push(nut);
  }
  root.add(crown);
  return { root, crown, nuts };
}
export function coconut(material: T.Material): T.Mesh {
  const a = made(trim(new ToyPaint()), 'husk');
  a.ball(0x7a4a2b, [0, 0, 0], [.2, .22, .2]);
  a.ball(0x95603a, [.03, .05, .03], [.18, .18, .18]);
  for (const [x, y] of [[-.06, .06], [.06, .06], [0, -.03]] as const) a.ball(0x3a2117, [x, y, .195], [.03, .032, .018]);
  return a.mesh(material);
}
/** One broad leaf: a thick folded blade with lobes cut into both edges, hung over a fat midrib. */
function frond(a: ToyPaint, turn: number, reach: number, lift: number, colour: number): void {
  const along = seg(27), across = seg(3), lobes = 7, points: number[] = [], index: number[] = [], c = Math.cos(turn), s = Math.sin(turn);
  const spine = (t: number): number => lift * Math.sin(t * 2.1) * 1.25 - t * t * (1.5 - lift * .35);
  const width = (t: number, side: number): number => {
    const blade = Math.sin(Math.min(1, t * .93 + .07) ** .72 * Math.PI) ** .62 * .66 + .015, cut = (t * lobes + (side > 0 ? .5 : 0)) % 1;
    return blade * (t < .1 || t > .95 ? 1 : 1 - .46 * Math.max(0, 1 - cut / .22) ** 1.6 - .1 * Math.max(0, cut - .8) / .2);
  };
  for (const face of [1, -1]) for (let i = 0; i <= along; i++) for (let j = -across; j <= across; j++) {
    const t = i / along, u = j / across, side = u * width(t, u), rim = Math.abs(u) === 1 || i === 0 || i === along;
    const out = t * reach + Math.abs(side) * .42, y = spine(t) - Math.abs(side) ** 1.35 * (.62 + .5 * t) + face * (rim ? .012 : .032);
    points.push(c * out - s * side, y, s * out + c * side);
  }
  const row = across * 2 + 1, layer = (along + 1) * row;
  const quad = (p: number, q: number, r: number, t: number): number => index.push(p, q, r, p, r, t);
  for (let i = 0; i < along; i++) for (let j = 0; j < row - 1; j++) {
    const p = i * row + j;
    quad(p, p + 1, p + row + 1, p + row);
    quad(layer + p, layer + p + row, layer + p + row + 1, layer + p + 1);
  }
  for (let i = 0; i < along; i++) {
    const p = i * row, q = p + row - 1;
    quad(p, p + row, layer + p + row, layer + p);
    quad(q, layer + q, layer + q + row, q + row);
  }
  for (let j = 0; j < row - 1; j++) { quad(j, layer + j, layer + j + 1, j + 1); const p = along * row + j; quad(p, p + 1, layer + p + 1, layer + p); }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(points.length / 3 * 2), 2));
  g.setIndex(index);
  g.computeVertexNormals();
  a.add(g, colour);
  const rib: P[] = [0, .25, .5, .75, .97].map(t => [c * t * reach, spine(t) + .02, s * t * reach] as P);
  limb(a, 0xb9d66a, rib, [.075, .055, .04, .028, .01], 7);
}
/** The sign that has never once worked. */
export function noBonkSign(material: T.Material, words?: T.Material): T.Group {
  const root = new T.Group(), a = made(trim(new ToyPaint()), 'wood');
  root.name = 'Do not headbutt sign';
  a.rod(0x8a5c37, [0, -.3, 0], [0, 1.15, 0], .06);
  a.box(0xb07a46, [0, 1.28, .05], [1.5, .72, .09], [0, 0, -.05]);
  a.box(0xe2b378, [0, 1.28, .092], [1.38, .6, .03], [0, 0, -.05]);
  for (const x of [-.62, .62]) a.ball(0x6d5a55, [x, 1.28 - x * .05, .12], [.035, .035, .02]);
  root.add(a.mesh(material));
  if (words) {
    const board = new T.Mesh(new T.PlaneGeometry(1.36, .58), words);
    board.position.set(0, 1.28, .115); board.rotation.z = -.05;
    root.add(board);
  }
  return root;
}
/** Pearls, coral and shells: the crown King Clawd hands down. Shared with the wardrobe piece. */
export const TIDE = { gold, goldDark, pearl, coral, aqua: 0x57d8e8 } as const;
export const quarter = half;
