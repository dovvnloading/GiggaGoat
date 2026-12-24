import * as T from 'three';
import { Clay, along, bell, noise, type V3 } from './Clay';
import { tideCrown } from './TideCrown';

const { smoothstep, lerp, clamp } = T.MathUtils;
const { sin, cos, abs, PI, max, min, hypot } = Math;
const ink = (hex: number): T.Color => new T.Color(hex);
const blend = new T.Color(), tone = (a: T.Color, b: T.Color, t: number): T.Color => blend.copy(a).lerp(b, clamp(t, 0, 1));

interface Look {
  king: boolean; main: T.Color; deep: T.Color; warm: T.Color; rim: T.Color; pale: T.Color; tip: T.Color; joint: T.Color;
  /** How tall the shell stands, and how deep it is from front to back. */
  dome: number; keel: number; depth: number;
}
const KING: Look = { king: true, main: ink(0xc92f1c), deep: ink(0x5e0f22), warm: ink(0xf0682f), rim: ink(0xffa55a), pale: ink(0xf2cf9f), tip: ink(0x24131a), joint: ink(0xc9744a), dome: .44, keel: .42, depth: .66 };
const BABY: Look = { king: false, main: ink(0xff7a3d), deep: ink(0xd9472b), warm: ink(0xffa866), rim: ink(0xffd0a0), pale: ink(0xffe6c8), tip: ink(0x8a2f24), joint: ink(0xffc9a0), dome: .62, keel: .5, depth: .8 };

/** Another crab of Pinchy's build: its own colours, and a coarser cut when there are several about. */
export interface CrabCoat { name: string; main: number; deep: number; warm: number; rim: number; pale: number; joint: number; detail: number }
let fine = 1;
/** Clay whose surfaces are cut finer or coarser together. */
class Cut extends Clay {
  override surface(...[around, down, ...rest]: Parameters<Clay['surface']>): this { return super.surface(Math.max(7, Math.round(around * fine)), Math.max(4, Math.round(down * fine)), ...rest); }
}

/** The shell, once round from the front and from the top of the dome to the underside. */
function shellAt(look: Look, u: number, v: number, out: T.Vector3): T.Vector3 {
  const a = u * PI * 2, side = sin(a), front = cos(a), from = Math.acos(clamp(front, -1, 1)), n = 2.35;
  const outline = (abs(side) ** n + abs(front / look.depth) ** n) ** (-1 / n) * (1 - .1 * smoothstep(-front, .2, 1) * abs(side));
  const q = v < .5 ? v * 2 : (v - .5) * 2, turn = q * PI / 2;
  const reach = v < .5 ? sin(turn) ** .88 : cos(turn) ** .62;
  let y = v < .5 ? look.dome * cos(turn) ** .92 : -look.keel * sin(turn) ** 1.15, r = outline * reach;
  const edge = bell(v - .5, .07);
  if (look.king) {
    // Seven spines down each front edge, growing towards the corner.
    const s = (from - .66) / .98 * 7;
    if (s > 0 && s < 7) r += edge * max(0, 1 - 2.1 * abs(s % 1 - .42)) ** 1.35 * lerp(.055, .13, s / 7);
    r += edge * .012 * noise(side * 9, front * 9, 3);
  } else r += edge * .016 * cos(from * 14);
  const x = side * r, z = front * r;
  if (v < .5) {
    const k = look.king ? 1 : .45, wide = abs(x), top = smoothstep(.5 - v, 0, .1);
    // The raised regions every crab has, and the grooves that part them.
    y += top * k * (.075 * bell(hypot(wide - .13, z - .2), .17) + .06 * bell(hypot(x, z + .24), .15) + .085 * bell(hypot(wide - .52, z + .08), .23) + .05 * bell(hypot(wide - .52, z - .33), .12));
    const groove = bell(z - (-.06 + .62 * wide ** 1.25), .035) * smoothstep(wide, .06, .16) * (1 - smoothstep(wide, .62, .78)) + bell(wide - .2, .03) * smoothstep(-z, .02, .1) * (1 - smoothstep(-z, .36, .46));
    y -= top * k * .05 * groove;
    if (look.king) {
      y += top * (.03 * noise(x * 15, 1, z * 15) ** 3 + .018 * max(0, noise(x * 34, 5, z * 34) - .55) * 2) * (1 - groove);
      y -= top * .035 * scar(x, z);
    }
  }
  return out.set(x, y, z);
}
/** Three old rakes across the left of the shell. */
function scar(x: number, z: number): number {
  let deepest = 0;
  for (let i = 0; i < 3; i++) { const s = clamp((x - .26 - i * .1) / .3, 0, 1), line = .2 - i * .03 - s * .4; deepest = max(deepest, bell(z - line, .013) * smoothstep(s, 0, .2) * (1 - smoothstep(s, .75, 1))); }
  return deepest;
}
function shellTint(look: Look, v: number, p: T.Vector3): T.Color {
  const wide = abs(p.x), a = Math.atan2(p.x, p.z + .05), r = hypot(p.x, (p.z + .05) / look.depth), blot = noise(p.x * 5 + 9, p.y * 5, p.z * 5);
  if (v > .5) {
    const down = smoothstep(v, .52, .68);
    return tone(look.main, look.pale, down * (.82 + .3 * (blot - .5))).clone().lerp(look.warm, .25 * (1 - down));
  }
  const c = look.main.clone().lerp(look.warm, .75 * smoothstep(blot, .5, .85));
  if (look.king) {
    // A dark swirl from the middle of the back, broken up like a tide line.
    const swirl = sin(a * 2 + r * 8.5 + noise(p.x * 3, 2, p.z * 3) * 2.2);
    c.lerp(look.deep, .8 * smoothstep(swirl, .1, .75) * smoothstep(r, .08, .25) * (1 - smoothstep(r, .74, .95)));
    c.lerp(look.deep, .55 * (bell(p.z - (-.06 + .62 * wide ** 1.25), .05) * smoothstep(wide, .08, .18) * (1 - smoothstep(wide, .6, .76))));
    c.lerp(look.pale, .75 * scar(p.x, p.z));
    c.lerp(look.rim, .5 * smoothstep(noise(p.x * 24, 7, p.z * 24), .74, .86));
  } else c.lerp(look.pale, .8 * smoothstep(noise(p.x * 7, 4, p.z * 7), .68, .76) * smoothstep(p.y, .2, .4));
  return c.lerp(look.rim, .7 * smoothstep(v, .43, .5));
}

const THIGH = .92, SHIN = 1.16;
const limbTint = (look: Look, tipFrom = 2) => (t: number, a: number, p: T.Vector3): T.Color => {
  const c = look.main.clone().lerp(look.pale, .75 * smoothstep(-sin(a), .25, .9)).lerp(look.warm, .5 * smoothstep(noise(p.x * 9, p.y * 9, p.z * 9), .5, .8));
  c.lerp(look.deep, .5 * smoothstep(sin(t * 34 + noise(p.x * 8, p.y * 8, p.z * 8) * 3), .5, .95) * smoothstep(sin(a), -.1, .5));
  return c.lerp(look.rim, .6 * (bell(t, .05) + bell(t - 1, .05))).lerp(look.tip, smoothstep(t, tipFrom - .08, tipFrom + .06));
};
/** Rows of grit along the top edge, so the outline of a limb is never a clean tube. */
const grit = (depth: number, seed: number) => (t: number, a: number): number => 1 + depth * (max(0, noise(t * 26 + seed, cos(a) * 3, sin(a) * 3) - .45) * 1.8 + max(0, sin(a)) ** 6 * abs(sin(t * 30)) * 1.1);

function thigh(look: Look): T.BufferGeometry {
  const c = new Cut();
  c.ball([0, 0, 0], [.13, .15, .13], look.joint, 'belly', 20);
  c.loft([[0, 0, .02], [0, .035, THIGH * .5], [0, 0, THIGH - .03]], [.09, .105, .115, .1], [.12, .17, .165, .12], limbTint(look), 'shell', { rings: 34, sides: 24, caps: [.05, .07], bump: grit(look.king ? .16 : .05, 2) });
  return c.geometry();
}
function shin(look: Look): T.BufferGeometry {
  const c = new Cut();
  c.ball([0, 0, 0], [.1, .122, .1], p => tone(look.main, look.joint, .5 * bell(p.y + .06, .05)).clone().lerp(look.deep, .35 * smoothstep(p.y, .02, .1)), 'shell', 22);
  c.loft([[0, -.01, .02], [0, .05, .12], [0, .03, .3]], [.09, .112, .085], [.1, .135, .1], limbTint(look), 'shell', { rings: 20, sides: 22, caps: [.12, .1], bump: grit(look.king ? .14 : .04, 5) });
  c.loft([[0, .03, .24], [0, .045, .46], [0, .035, .7]], [.07, .092, .07], [.09, .125, .085], limbTint(look), 'shell', { rings: 26, sides: 22, caps: [.08, .1], bump: grit(look.king ? .14 : .04, 8) });
  c.loft([[0, .035, .64], [0, .05, .86], [0, 0, SHIN]], [.058, .05, .006], [.072, .062, .008], limbTint(look, .62), 'shell', { rings: 28, sides: 18, caps: [.1, .02], bump: grit(look.king ? .1 : .03, 11) });
  return c.geometry();
}

/** One claw, reaching along +Z from the wrist. The crusher is broad with molars, the cutter lean with saw teeth. */
function claw(look: Look, crusher: boolean): { palm: T.BufferGeometry; finger: T.BufferGeometry; hinge: V3 } {
  const fat = crusher ? 1.22 : .82, long = crusher ? 1 : 1.14, palm = new Cut(), finger = new Cut(), hinge: V3 = [0, .17 * fat, .62 * long];
  const skin = (tipFrom: number) => (t: number, a: number, p: T.Vector3): T.Color => {
    const top = smoothstep(sin(a), -.55, .35), c = look.pale.clone().lerp(look.main, top).lerp(look.warm, .55 * top * smoothstep(noise(p.x * 6, p.y * 6, p.z * 6), .5, .8));
    c.lerp(look.deep, .6 * top * smoothstep(noise(p.x * 4 + 3, p.y * 4, p.z * 4 + 8), .58, .78));
    c.lerp(look.rim, .55 * smoothstep(noise(p.x * 22, p.y * 22, p.z * 22), .73, .85) * top);
    return c.lerp(look.tip, smoothstep(t, tipFrom - .05, tipFrom + .06) * .96);
  };
  const lumps = (t: number, a: number): number => look.king ? 1 + .1 * max(0, noise(t * 17, cos(a) * 4, sin(a) * 4 + 3) - .5) * 2 * (1 - smoothstep(t, .6, .8)) + .13 * max(0, sin(a)) ** 10 * max(0, sin(t * 40)) * (1 - smoothstep(t, .45, .55)) : 1;
  palm.ball([0, 0, -.02], [.12, .13, .12], look.joint, 'belly', 20);
  palm.loft([[0, 0, 0], [0, .02, .3 * long], [0, -.03 * fat, .6 * long], [0, -.17 * fat, .88 * long], [0, -.13 * fat, 1.12 * long], [0, -.005, 1.3 * long]],
    [.1, .2 * fat, .24 * fat, .16 * fat, .1 * fat, .012], [.11, .27 * fat, .33 * fat, .17 * fat, .1 * fat, .014], skin(.78), 'shell', { rings: 64, sides: 40, caps: [.05, .02], bump: lumps });
  finger.ball([0, -.02, 0], [.11 * fat, .13 * fat, .12 * fat], look.joint, 'belly', 20);
  finger.loft([[0, -.02, -.07], [0, .09 * fat, .16 * long], [0, .085 * fat, .4 * long], [0, -.1 * fat, .68 * long]], [.12 * fat, .13 * fat, .095 * fat, .012], [.12 * fat, .14 * fat, .1 * fat, .014], skin(.66), 'shell',
    { rings: 48, sides: 32, caps: [.1, .02], bump: (t, a) => lumps(t * .6, a) - (look.king && crusher ? .5 * bell(t - .6, .035) * max(0, sin(a - .5)) : 0) });
  // Worn teeth on both edges, set into the shell and not onto it.
  const bone = ink(look.king ? 0xe9dcc0 : 0xfff4e4), stain = ink(0x8d6b4b);
  for (let i = 0, count = crusher ? 5 : 8; i < count; i++) {
    const s = i / (count - 1), size = (crusher ? .062 : .03) * (1 - .5 * s) * (crusher && i === 2 ? 1.25 : 1), z = lerp(.7, 1.13, s) * long;
    const floor = lerp(-.05, -.055, s) * fat - (crusher ? .012 : -.004), roof = lerp(.055, .02, s) * fat - s * s * .06 * fat;
    const tooth = (p: T.Vector3, root: number, way: number): T.Color => tone(bone, stain, 1 - smoothstep(way * (p.y - root), -.01, size)).clone();
    palm.ball([0, floor, z], [size * (crusher ? 1 : .6), size * (crusher ? .8 : 1.5), size * (crusher ? 1.05 : .9)], p => tooth(p, floor, 1), 'pearl', 16);
    finger.ball([0, roof - hinge[1] + .1 * fat, z - hinge[2] + .02], [size * (crusher ? 1 : .6), size * (crusher ? .8 : 1.5), size * (crusher ? 1.05 : .9)], p => tooth(p, roof - hinge[1] + .1 * fat, -1), 'pearl', 16);
  }
  return { palm: palm.geometry(), finger: finger.geometry(), hinge };
}
function forearm(look: Look): { upper: T.BufferGeometry; elbow: T.BufferGeometry } {
  const upper = new Cut(), elbow = new Cut();
  upper.ball([0, 0, 0], [.17, .17, .17], look.joint, 'belly', 22);
  upper.loft([[0, 0, .02], [0, .03, .24], [0, 0, .48]], [.13, .165, .14], [.14, .19, .15], limbTint(look), 'shell', { rings: 28, sides: 26, caps: [.08, .1], bump: grit(look.king ? .14 : .04, 14) });
  elbow.ball([0, 0, 0], [.135, .14, .135], look.joint, 'belly', 22);
  elbow.loft([[0, 0, .01], [0, .02, .16], [0, 0, .33]], [.14, .19, .12], [.14, .2, .13], limbTint(look), 'shell', { rings: 24, sides: 28, caps: [.12, .12], bump: grit(look.king ? .16 : .04, 19) });
  if (look.king) for (const [y, z, r] of [[.17, .1, .055], [.19, .2, .065], [.12, .28, .045]] as const) elbow.loft([[0, y, z], [0, y + r * 1.2, z + .015], [0, y + r * 2.2, z + .05]], [r * .8, r * .45, .004], [r * .8, r * .45, .004], look.rim, 'shell', { rings: 10, sides: 12, side: [1, 0, 0], caps: [0, .05] });
  return { upper: upper.geometry(), elbow: elbow.geometry() };
}

function trunk(look: Look): T.BufferGeometry {
  const c = new Cut(), king = look.king, white = ink(0xe8dfcf), grey = ink(0x8f857b), dark = ink(0x2a1519), at = new T.Vector3(), p1 = new T.Vector3(), p2 = new T.Vector3(), up = new T.Vector3();
  c.surface(king ? 176 : 96, king ? 96 : 48, (u, v, out) => shellAt(look, u, v, out), (_, v, p) => shellTint(look, v, p), 'shell');
  // Sockets for the eyes, and a dark mouth with a rolled lip round it.
  const face = look.depth, y = king ? -.1 : -.08;
  for (const s of [-1, 1]) c.surface(30, 10, (u, v, out) => { const a = u * PI * 2, b = v * PI * 2; out.set(s * .27 + cos(a) * (.115 + .032 * cos(b)), .085 + sin(a) * (.085 + .03 * cos(b)), face * .9 + .035 * sin(b)); }, () => look.rim, 'shell');
  for (const s of [-1, 1]) c.ball([s * .27, .085, face * .88], [.105, .078, .04], dark, 'gloss', 20);
  c.ball([0, y, face * .93], [.19, .13, .05], dark, 'gloss', 24);
  c.surface(48, 10, (u, v, out) => { const a = u * PI * 2, b = v * PI * 2; out.set(cos(a) * (.2 + .03 * cos(b)), y + sin(a) * (.135 + .028 * cos(b)), face * .935 + .03 * sin(b)); }, (_, v) => tone(look.pale, look.warm, .5 + .5 * cos(v * PI * 2)).clone(), 'belly');
  // The tail flap, folded under in plates.
  for (let i = 0; i < 6; i++) c.loft([[-.2 + i * .014, -.36 + i * .028, -.12 - i * .075], [0, -.42 * (look.keel / .42) - .01 + i * .028, -.12 - i * .075], [.2 - i * .014, -.36 + i * .028, -.12 - i * .075]], [.05, .056, .05], [.02, .035, .02], look.pale, 'belly', { rings: 14, sides: 12, side: [0, 0, 1], caps: [.1, .1] });
  if (!king) {
    // Half of the egg he came out of, still on his head.
    const egg = ink(0xfff3df), inside = ink(0xf3d9bd);
    c.place([.03, look.dome + .055, -.1], [-.16, .3, .12]);
    c.surface(56, 26, (u, v, out) => {
      const a = u * PI * 2, inner = v > .5, q = inner ? (1 - v) * 2 : v * 2, crack = .1 * abs((u * 9 % 1) * 2 - 1) + .05 * noise(u * 26, 1, 1), b = q * (1.5 + crack * 1.6), r = inner ? .275 : .292;
      out.set(sin(b) * cos(a) * r, cos(b) * r * 1.12 - .1, sin(b) * sin(a) * r);
    }, (u, v, p) => v > .5 ? inside : tone(egg, look.warm, .7 * smoothstep(noise(p.x * 24, p.y * 24, p.z * 24), .7, .78)).clone(), 'pearl');
    return c.place().geometry();
  }
  const onShell = (u: number, v: number): void => {
    shellAt(look, u, v, at); shellAt(look, (u + .004) % 1, v, p1); shellAt(look, u, v + .006, p2);
    up.crossVectors(p2.sub(at), p1.sub(at)).normalize(); if (up.y < 0) up.negate();
  };
  // Barnacles: ribbed little volcanoes in three families.
  const crust: ReadonlyArray<readonly [number, number, number]> = [[.62, .3, .07], [.65, .33, .05], [.6, .345, .045], [.635, .38, .06], [.58, .28, .04], [.67, .39, .036], [.4, .36, .062], [.42, .32, .045], [.38, .33, .034], [.43, .395, .04], [.86, .4, .055], [.88, .37, .036], [.84, .43, .036], [.13, .42, .04], [.15, .45, .03]];
  crust.forEach(([u, v, r], n) => {
    onShell(u, v); c.placeOn(at, up, n * 1.7);
    c.surface(36, 14, (s, t, out) => {
      const a = s * PI * 2, rib = 1 + .1 * cos(a * 6 + n) + .06 * noise(s * 30, n, 2), profile = along([1.25, 1, .74, .56, .5, .36, .3, .2], t), lift = along([0, .18, .62, 1, 1.02, .8, .5, .4], t);
      out.set(cos(a) * r * profile * rib, r * lift * 1.15 - .006, sin(a) * r * profile * rib);
    }, (s, t) => t > .7 ? dark : tone(white, grey, .65 * max(0, cos(s * PI * 12 + n)) + .4 * (1 - t)).clone(), 'stone');
  });
  // Weed that has taken root down his back, in loose ruffled straps.
  c.place();
  const weed = ink(0x3f7d2f), kelp = ink(0x6f8c2a), shade = ink(0x173f26);
  for (let n = 0; n < 24; n++) {
    const u = .5 + ((n * .618) % 1 - .5) * .42, v = .2 + ((n * .414) % 1) * .2, long = .3 + .28 * ((n * .73) % 1), broad = .028 + .02 * ((n * .37) % 1), hue = n % 3 ? weed : kelp, reach = .5 - v;
    c.surface(6, 22, (s, t, out) => {
      onShell((u + (t * t * .035) * (n % 2 ? 1 : -1) + 1) % 1, min(.498, v + t * reach));
      const off = (s - .5) * 2, w = broad * (.35 + 1.1 * sin(min(1, t * 1.05 + .12) * PI) ** .6), over = max(0, t - .72) / .28;
      out.copy(at).addScaledVector(up, .012 + .03 * sin(t * PI) + .018 * abs(off) * sin(t * 30 + n + off));
      const l = hypot(at.x, at.z) || 1; out.x += -at.z / l * w * off + at.x / l * over * .05; out.z += at.x / l * w * off + at.z / l * over * .05; out.y -= over * over * long * .6;
    }, (s, t) => tone(shade, hue, .3 + .7 * t).clone().lerp(shade, .5 * bell(s - .5, .12)), 'weed', true);
  }
  // The anchor chain: real interlocked links hung from corner to corner, with the anchor on his chest.
  const iron = ink(0x6b6f76), rust = ink(0x8a4a22), hang = new T.CatmullRomCurve3([[-.74, .03, .4], [-.58, -.2, .62], [-.3, -.36, .74], [0, -.42, .78], [.3, -.36, .74], [.58, -.2, .62], [.74, .03, .4]].map(p => new T.Vector3(...p as [number, number, number])));
  const metal = (p: T.Vector3): T.Color => tone(iron, rust, 1.2 * smoothstep(noise(p.x * 11, p.y * 11, p.z * 11), .42, .75)).clone();
  for (let i = 0, links = 27; i < links; i++) {
    const t = (i + .5) / links, p = hang.getPointAt(t), way = hang.getTangentAt(t), q = new T.Quaternion().setFromUnitVectors(new T.Vector3(1, 0, 0), way).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), i % 2 ? .35 : 1.92));
    const e = new T.Euler().setFromQuaternion(q); c.place([p.x, p.y, p.z], [e.x, e.y, e.z]);
    c.surface(20, 8, (s, v, out) => { const a = s * PI * 2, b = v * PI * 2, r = .0135; out.set(cos(a) * .03 + Math.sign(cos(a)) * .02 * min(1, abs(cos(a)) * 3) + cos(a) * r * cos(b), sin(a) * (.03 + r * cos(b)), r * sin(b)); }, (_, __, p) => metal(p), 'iron');
  }
  c.place([0, -.56, .8], [-.12, 0, .06], .82);
  c.loft([[0, .12, 0], [0, 0, 0], [0, -.2, 0]], [.02, .022, .03], [.02, .022, .03], (_, __, p) => metal(p), 'iron', { rings: 16, sides: 14, caps: [.04, .04] });
  c.loft([[-.1, .06, 0], [0, .06, 0], [.1, .06, 0]], [.017, .019, .017], [.017, .019, .017], (_, __, p) => metal(p), 'iron', { rings: 14, sides: 12, side: [0, 0, 1], caps: [.1, .1] });
  c.surface(28, 10, (s, v, out) => { const a = s * PI * 2, b = v * PI * 2; out.set(cos(a) * (.035 + .012 * cos(b)), .15 + sin(a) * (.035 + .012 * cos(b)), .012 * sin(b)); }, (_, __, p) => metal(p), 'iron');
  c.loft([[-.17, -.06, 0], [-.13, -.17, 0], [0, -.225, 0], [.13, -.17, 0], [.17, -.06, 0]], [.018, .028, .034, .028, .018], [.012, .026, .034, .026, .012], (_, __, p) => metal(p), 'iron', { rings: 34, sides: 14, side: [0, 0, 1], caps: [.03, .03] });
  for (const s of [-1, 1]) c.loft([[s * .13, -.1, 0], [s * .165, -.065, 0], [s * .185, -.015, 0]], [.045, .034, .004], [.03, .024, .003], (_, __, p) => metal(p), 'iron', { rings: 14, sides: 12, side: [0, 0, 1], caps: [.1, .05] });
  return c.place().geometry();
}

export interface CrabPose {
  /** 0–1, how fast he is scuttling. Sideways to his left is negative. */
  walk: number;
  cheer?: number; open?: number; talk?: number; blink?: number; look?: number; lookUp?: number;
  /** 0–1, crouched so low that only his eyes show. */
  crouch?: number;
}
interface Leg { hip: T.Group; knee: T.Group; rest: T.Vector3; foot: T.Vector3; phase: number; down: boolean }
interface Arm { shoulder: T.Group; elbow: T.Group; hand: T.Group; jaw: T.Group; side: number }

const cache = new Map<string, ReturnType<typeof cut>>();
const cut = (look: Look) => ({ trunk: trunk(look), thigh: thigh(look), shin: shin(look), ...forearm(look), crusher: claw(look, true), cutter: claw(look, false) });

/** King Clawd or his baby. Faces +Z, feet at y = 0, and the shell is two units wide. */
export class CrabRig {
  readonly root = new T.Group(); readonly body = new T.Group();
  /** Called when a foot comes down, with where it landed in the rig's own space. */
  onStep?: (at: T.Vector3) => void;
  private readonly legs: Leg[] = []; private readonly arms: Arm[] = [];
  private readonly stalks: T.Group[] = []; private readonly globes: T.Group[] = []; private readonly lids: T.Mesh[] = [];
  private readonly plates: T.Group[] = []; private readonly feelers: T.Group[] = []; private readonly own: T.BufferGeometry[] = [];
  private readonly look: Look; private stride = 0; private readonly spot = new T.Vector3();

  constructor(private readonly material: T.Material, readonly king: boolean, coat?: CrabCoat) {
    const look = this.look = king ? KING : coat ? { ...BABY, main: ink(coat.main), deep: ink(coat.deep), warm: ink(coat.warm), rim: ink(coat.rim), pale: ink(coat.pale), joint: ink(coat.joint) } : BABY, key = king ? 'king' : coat?.name ?? 'baby'; fine = coat?.detail ?? 1; this.root.name = king ? 'King Clawd' : coat?.name ?? 'Pinchy'; this.root.add(this.body);
    let shapes = cache.get(key); if (!shapes) cache.set(key, shapes = cut(look));
    this.add(this.body, shapes.trunk, 'shell');
    if (king) {
      const crown = new Cut(); tideCrown(crown, { wide: .27, deep: .25, tall: .2, detail: .55 });
      const worn = this.add(this.body, crown.geometry(), 'crown', true); worn.position.set(.02, look.dome - .035, .0); worn.rotation.set(-.03, 0, -.07);
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const hip = new T.Group(), knee = new T.Group(), scale = king ? [1, 1.06, 1.02, .9][i]! : .62;
        hip.position.set(side * [.7, .8, .78, .64][i]!, -.13, [.3, .1, -.14, -.36][i]! * look.depth / .66); hip.rotation.order = 'YXZ'; hip.scale.setScalar(scale); knee.position.z = THIGH;
        this.add(hip, shapes.thigh, 'thigh'); this.add(knee, shapes.shin, 'shin'); hip.add(knee); this.body.add(hip);
        const rest = new T.Vector3(side * [1.62, 1.92, 1.84, 1.42][i]!, 0, [.86, .32, -.34, -.98][i]!); if (!king) rest.multiplyScalar(.68);
        this.legs.push({ hip, knee, rest, foot: rest.clone(), phase: i * PI * .5 + (side > 0 ? PI * .75 : 0), down: true });
      }
      // His right claw is the crusher. It is on his right, which is our left as he faces us.
      const crusher = side < 0, c = crusher ? shapes.crusher : shapes.cutter, shoulder = new T.Group(), elbow = new T.Group(), hand = new T.Group(), jaw = new T.Group();
      shoulder.position.set(side * .6, -.1, .43 * look.depth / .66); shoulder.rotation.order = elbow.rotation.order = 'YXZ'; elbow.position.z = .47; hand.position.z = .33; jaw.position.set(...c.hinge);
      hand.scale.setScalar(king ? crusher ? 1.12 : .98 : .66); if (!king) shoulder.scale.setScalar(.78);
      this.add(shoulder, shapes.upper, 'arm'); this.add(elbow, shapes.elbow, 'elbow'); this.add(hand, c.palm, 'claw'); this.add(jaw, c.finger, 'finger');
      hand.add(jaw); elbow.add(hand); shoulder.add(elbow); this.body.add(shoulder); this.arms.push({ shoulder, elbow, hand, jaw, side });
      this.eye(side); this.mouth(side);
    }
    fine = 1; this.pose(0, 0, { walk: 0 });
  }
  private add(parent: T.Object3D, g: T.BufferGeometry, name: string, own = false): T.Mesh {
    const mesh = new T.Mesh(g, this.material); mesh.name = name; mesh.castShadow = !/lid|feeler|mouth/.test(name); mesh.receiveShadow = true; parent.add(mesh); if (own) this.own.push(g); return mesh;
  }
  private eye(side: number): void {
    const { look, king } = this, stalk = new T.Group(), globe = new T.Group(), tall = king ? .36 : .24, r = king ? .15 : .24, neck = new Cut(), ball = new Cut(), lid = new Cut();
    stalk.position.set(side * .27, .09, look.depth * .9); stalk.rotation.order = 'ZXY';
    neck.loft([[0, -.05, -.02], [side * .03, tall * .45, .05], [side * .035, tall, .02]], [.075, .058, .08], [.075, .058, .08], (t, _, p) => tone(look.joint, look.main, .4 + .6 * smoothstep(sin(t * 26), -.2, .5)).clone().lerp(look.warm, .3 * noise(p.x * 20, p.y * 20, p.z * 20)), 'shell', { rings: 34, sides: 20, side: [0, 0, 1], caps: [.05, .05], bump: t => 1 + .05 * sin(t * 26) });
    globe.position.set(side * .035, tall + r * .62, .02);
    const white = ink(0xfff8ea), vein = ink(0xe9b9a0), rim = ink(0x5a2405), amber = ink(king ? 0xe88d12 : 0x3fa7a2), glow = ink(king ? 0xffd45c : 0x9ff0dc), black = ink(0x0d0709), shine = ink(0xffffff);
    // One smooth globe, painted by the angle from where he is looking, so there is no stuck-on pupil.
    ball.surface(56, 48, (u, v, out) => {
      const a = u * PI * 2, b = v * PI, cornea = 1 + .06 * smoothstep(cos(b), .8, .95); out.set(sin(b) * cos(a) * r * cornea, sin(b) * sin(a) * r * 1.04 * cornea, cos(b) * r * cornea);
    }, (u, v) => {
      const b = v * PI, a = u * PI * 2, iris = king ? .74 : .92, pupil = king ? .34 + .06 * cos(a * 2) : .6;
      if (b > iris) return tone(white, vein, .7 * smoothstep(b, 1.1, 2.1)).clone().lerp(rim, .5 * bell(b - iris, .05));
      const c = tone(amber, glow, smoothstep(sin(a) * -1, -.6, 1) * .7 + .35 * abs(sin(a * 17 + noise(a * 3, 1, 1) * 4)) * (b / iris)).clone();
      return c.lerp(rim, smoothstep(b, iris * .84, iris)).lerp(black, 1 - smoothstep(b, pupil - .03, pupil + .03));
    }, 'eye');
    for (const [x, y, s] of [[-.34, .42, .16], [.26, -.3, .075]] as const) { const z = Math.sqrt(1 - x * x - y * y) * 1.045; ball.ball([x * r, y * r, z * r], [r * s, r * s, r * .03], shine, 'sign', 14); }
    // A thick lid with a rolled edge, so it has weight when he glares.
    lid.surface(40, 20, (u, v, out) => {
      const a = u * PI * 2, inner = v > .56, t = inner ? (1 - v) / .44 : v / .56, b = t * 1.52, thick = (inner ? 1.045 : 1.15 + .05 * bell(t - 1, .12)) + (king && !inner ? .035 * max(0, noise(a * 3, b * 9, 4) - .4) : 0);
      out.set(sin(b) * cos(a) * r * thick, cos(b) * r * 1.04 * thick, sin(b) * sin(a) * r * thick);
    }, (u, v, p) => tone(look.main, look.deep, king ? .3 + .5 * noise(p.x * 16, p.y * 16, p.z * 16) : .15).clone().lerp(look.rim, .7 * bell(v - .54, .05)), 'shell');
    this.add(stalk, neck.geometry(), 'stalk', true); this.add(globe, ball.geometry(), 'eye', true); const shut = this.add(globe, lid.geometry(), 'lid', true); shut.rotation.order = 'ZXY';
    stalk.add(globe); this.body.add(stalk); this.stalks.push(stalk); this.globes.push(globe); this.lids.push(shut);
    // Two feelers a side: one long and restless, one short.
    for (const long of [true, false]) {
      const feeler = new T.Group(), hair = new Cut(), l = (long ? .85 : .26) * (king ? 1 : .62); feeler.position.set(side * (long ? .13 : .07), .03, look.depth * .97);
      hair.loft([[0, 0, 0], [side * l * .22, l * .3, l * .35], [side * l * .62, l * .52, l * .5]], long ? [.024, .012, .003] : [.028, .02, .008], long ? [.024, .012, .003] : [.028, .02, .008], t => tone(look.warm, look.deep, .5 + .5 * sin(t * 60)).clone(), 'shell', { rings: 40, sides: 9, side: [0, -.8, .6], caps: [.02, .02] });
      this.add(feeler, hair.geometry(), 'feeler', true); this.body.add(feeler); this.feelers.push(feeler);
    }
  }
  private mouth(side: number): void {
    const { look } = this, plate = new T.Group(), c = new Cut(), tuft = ink(0xc98d52);
    plate.position.set(side * .17, this.king ? -.1 : -.08, look.depth * .955);
    // A door with a raised rib and a palp folded over its free edge.
    c.surface(40, 24, (u, v, out) => {
      const a = u * PI * 2, b = v * PI, x = sin(b) * cos(a), y = sin(b) * sin(a), box = 1 / (abs(x) ** 3.4 + abs(y) ** 3.4 + abs(cos(b)) ** 3.4) ** (1 / 3.4);
      out.set(-side * .083 + x * box * .084, y * box * .128, cos(b) * box * .028 + .012 * bell(x * box, .3));
    }, (_, __, p) => tone(look.pale, look.warm, .55 * smoothstep(noise(p.x * 18, p.y * 18, p.z * 18), .45, .75) + .4 * bell(p.y - .11, .03)).clone(), 'belly');
    c.loft([[-side * .1, .1, .03], [-side * .13, .02, .055], [-side * .12, -.075, .045]], [.026, .03, .012], [.022, .024, .01], look.rim, 'shell', { rings: 22, sides: 14, side: [1, 0, 0], caps: [.1, .08] });
    if (this.king) for (let i = 0; i < 9; i++) c.loft([[-side * .155, .09 - i * .022, .025], [-side * .167, .083 - i * .022, .045], [-side * .17, .068 - i * .022, .058]], [.005, .004, .001], [.005, .004, .001], tuft, 'husk', { rings: 5, sides: 5, side: [1, 0, 0], caps: [0, 0] });
    this.add(plate, c.geometry(), 'mouth', true); this.body.add(plate); this.plates.push(plate);
  }
  /** Where a rider or a floating mark should sit, in the rig's own space. */
  get top(): number { return this.body.position.y + this.look.dome; }

  pose(time: number, dt: number, { walk, cheer = 0, open = 0, talk = 0, blink = 0, look = 0, lookUp = 0, crouch = 0 }: CrabPose): void {
    const { king, body, spot } = this, pace = min(1, abs(walk)), way = walk < 0 ? -1 : 1, stand = king ? .98 : .62;
    this.stride += dt * way * (king ? 2.4 + 5.6 * pace : 6 + 16 * pace) * (pace > .02 ? 1 : 0);
    const breathe = sin(time * 1.7), stepping = smoothstep(pace, .02, .3);
    body.position.set(sin(this.stride * 2) * .02 * stepping, lerp(stand, king ? .46 : .44, crouch) + breathe * .014 + abs(sin(this.stride)) * .035 * stepping + cheer * (.09 + .05 * sin(time * 11)), 0);
    body.rotation.set(-.05 * cheer + .015 * breathe, 0, sin(this.stride) * .035 * stepping + cheer * .05 * sin(time * 5.5));
    body.updateMatrix(); const inverse = this.toBody.copy(body.matrix).invert();
    for (const leg of this.legs) {
      const p = this.stride + leg.phase, swing = max(0, sin(p)) * stepping, reach = king ? .3 : .2;
      leg.foot.copy(leg.rest).multiplyScalar(1 + .3 * crouch); leg.foot.x += -cos(p) * reach * stepping; leg.foot.y = swing * (king ? .34 : .22);
      const down = swing < .02; if (down && !leg.down) this.onStep?.(leg.foot); leg.down = down;
      spot.copy(leg.foot).applyMatrix4(inverse).sub(leg.hip.position).divideScalar(leg.hip.scale.x);
      const flat = hypot(spot.x, spot.z), far = clamp(hypot(flat, spot.y), .3, THIGH + SHIN - .02), lift = Math.atan2(spot.y, flat);
      const inside = Math.acos(clamp((THIGH ** 2 + far ** 2 - SHIN ** 2) / (2 * THIGH * far), -1, 1)), bend = Math.acos(clamp((THIGH ** 2 + SHIN ** 2 - far ** 2) / (2 * THIGH * SHIN), -1, 1));
      leg.hip.rotation.set(-(lift + inside), Math.atan2(spot.x, spot.z), 0); leg.knee.rotation.x = PI - bend;
    }
    this.arms.forEach((arm, i) => {
      const { side } = arm, sway = sin(time * 1.3 + i * 1.9), wave = sin(time * 9 + i * 2.2), idle = max(0, sin(time * .9 + i * 2.6) - .88) * 5, weight = side < 0 ? 1 : .75;
      arm.shoulder.rotation.set(.2 + sway * .04 - cheer * (.75 + .16 * wave) - talk * .1 * weight, side * (1.22 - .2 * cheer), 0);
      arm.elbow.rotation.set(-.1 - cheer * .55 + sway * .03, -side * (1.0 - .6 * cheer), 0);
      arm.hand.rotation.set(.02 - cheer * .3, -side * (.3 - .2 * cheer), -side * (.45 - .3 * cheer) + sway * .03);
      arm.jaw.rotation.x = -.06 - .62 * max(open, min(1, idle), talk * .35 * max(0, sin(time * 5 + i * 3)));
    });
    this.stalks.forEach((s, i) => { const side = i ? 1 : -1; s.rotation.set(-.08 + sin(time * 1.1 + i) * .045 + lookUp * -.25 + crouch * -.1, 0, -side * .1 + sin(time * 1.5 + i * 1.9) * .05 - look * .16); });
    const wink = sin(time * .71) > .991 ? 1 : 0, shut = max(blink, wink);
    this.globes.forEach((g, i) => { g.rotation.set(-lookUp * .5, look * .75, 0); const lid = this.lids[i]!, side = i ? 1 : -1; lid.rotation.set((king ? -.36 : -.78) + shut * (king ? 1.25 : 1.8) - cheer * .3, 0, king ? side * (.2 - .24 * cheer) : side * -.06); });
    this.plates.forEach((p, i) => { p.rotation.y = (i ? 1 : -1) * (.06 + .75 * talk * (.5 + .5 * sin(time * 13)) + .5 * cheer); });
    this.feelers.forEach((f, i) => { const flick = max(0, sin(time * (1.7 + i * .23) + i * 2)) ** 6; f.rotation.set(sin(time * 2.1 + i) * .13 - flick * .5, sin(time * 1.6 + i * 1.3) * .18, 0); });
  }
  private readonly toBody = new T.Matrix4();
  dispose(): void { for (const g of this.own) g.dispose(); this.root.removeFromParent(); this.root.clear(); }
}
