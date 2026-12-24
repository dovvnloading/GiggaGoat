import * as T from 'three';
import type { Clay, V3 } from '../Clay';
import { PI, TAU, abs, cos, hopHome, ink, max, min, mix, roll, rough, sin, smoothstep, type Kit, type ThingFrame, type ThingView } from './kit';

const red = ink(0xd3120a), ember = ink(0xff6a14), dark = ink(0x74060a), green = ink(0x5c9a34), green2 = ink(0x2e5a1e), pale = ink(0xa8c65a);
/** A Volcano Pepper: tight shiny skin, puckered round the stem, and hot enough to see. */
const pepper = (n: number) => (c: Clay): void => {
  const bow = .09 + .07 * roll(n * 3 + 1), long = .4 + .07 * roll(n + 8), hook = (roll(n + 4) - .3) * .12;
  c.loft([[0, .3, 0], [bow * .55, .3 - long * .3, .01], [bow * .8, .3 - long * .62, 0], [bow * .3, .3 - long * .9, hook * .5], [-bow * .35, .3 - long * 1.05, hook]], [.05, .098, .088, .052, .006], [.05, .092, .082, .048, .006],
    (t, a, p) => mix(mix(mix(red, ember, .75 * smoothstep(t, .35, .95) * (.6 + .4 * rough(p, 14))), dark, .55 * smoothstep(sin(a * 5 + .8), .8, 1) * (1 - smoothstep(t, .1, .55))), ember, .3 * smoothstep(rough(p, 9, 3), .55, .85)), 'gloss',
    { rings: 74, sides: 56, side: [.02, .02, 1], caps: [.09, .02], bump: (t, a) => { const near = 1 - smoothstep(t, .02, .46); return 1 + .075 * near * sin(a * 5 + .6 + t * 4) + .022 * near * sin(t * 88 + 1.6 * sin(a * 3)) + .02 * sin(a * 2 + t * 5); } });
  // The cap grips the shoulders with five points, under a bent woody stem.
  c.surface(60, 14, (u, v, p) => { const a = u * TAU, r = .002 + (.052 + .021 * cos(a * 5)) * v; p.set(cos(a) * r, .312 - .03 * v ** 2.4 + .004 * sin(a * 5) * v, sin(a) * r); }, (u, v) => mix(green, green2, .35 + .5 * v * abs(cos(u * TAU * 2.5))), 'leaf');
  c.loft([[0, .3, 0], [-.004, .345, .003], [-.03, .39, .012], [-.062, .408, .02]], [.021, .0125, .011, .0165], [.021, .0125, .011, .0165], (t, a) => mix(mix(green, green2, .4 + .35 * sin(a * 4)), pale, smoothstep(t, .86, 1)), 'husk', { rings: 26, sides: 18, caps: [0, .04], bump: (_, a) => 1 + .07 * cos(a * 5) });
};
export function peppers(kit: Kit, index: number): ThingView {
  const root = new T.Group(), body = new T.Group(), n = index % 3; root.add(body); const m = kit.mesh('volcano pepper ' + n, pepper(n), body); m.rotation.z = .25 + .3 * roll(index); m.rotation.y = index * 2.1;
  return { root, floats: true, update(f: ThingFrame): boolean { if (f.state === 'done') return hopHome(body, f); const beat = f.calm ? 0 : .02 * max(0, sin(f.time * 5 + index)) ** 6; body.scale.setScalar(1.05 + beat); body.position.y = .14; return true; } };
}

export interface MilkBarrel { readonly root: T.Group; update(time: number, stir: number, drop: number): void }
const oak = ink(0xa8743f), oak2 = ink(0x6d4322), iron = ink(0x4a4e57), milk = ink(0xfffaf0), cream = ink(0xf3e4c8), blue = ink(0x2f6fb0);
export const MILK = { radius: .42, high: .56 } as const;
/** An open oak barrel, brim-full of cold milk. The origin is on the ground. */
export function milkBarrel(kit: Kit): MilkBarrel {
  const root = new T.Group(), { radius: R, high: H } = MILK, belly = (y: number): number => R * (.84 + .16 * sin(PI * min(1, max(0, y / H))) ** .8), staves = 19;
  kit.mesh('milk barrel', c => {
    const grain = (p: T.Vector3): T.Color => { const s = Math.floor((Math.atan2(p.z, p.x) / TAU + .5) * staves), wet = smoothstep(p.y, H * .72, H) * smoothstep(rough(p, 5), .35, .65); return mix(mix(mix(oak, oak2, .25 + .4 * roll(s)), oak2, .55 * smoothstep(rough(new T.Vector3(p.x * 6, p.y * .7, p.z * 6), 6), .5, .8)), oak2, .35 * wet); };
    const groove = (u: number): number => 1 - .022 * smoothstep(cos(u * TAU * staves + PI), .9, 1);
    c.surface(staves * 14, 54, (u, v, p) => { const a = (u - .5) * TAU, wall = .034; let y: number, r: number; if (v < .62) { y = v / .62 * H; r = belly(y) * groove(u); } else if (v < .7) { const t = (v - .62) / .08; y = H + .008 * sin(t * PI); r = belly(H) - wall * t; } else { y = H - (v - .7) / .3 * .2; r = belly(y) - wall; } p.set(cos(a) * r, y, sin(a) * r); }, (_, __, p) => grain(p), 'wood');
    for (const y of [.06, .17, .4, .505]) { const r = belly(y) + .006; c.surface(110, 10, (u, v, p) => { const a = u * TAU, b = v * TAU; p.set(cos(a) * (r + .007 * cos(b)), y + .026 * Math.sign(sin(b)) * abs(sin(b)) ** .5, sin(a) * (r + .007 * cos(b))); }, (_, __, p) => mix(iron, ink(0x7a4a2c), .75 * smoothstep(rough(p, 17), .55, .8)), 'iron'); c.ball([0, y, -r - .008], [.013, .013, .007], iron, 'iron', 14); c.ball([.03, y, -r - .007], [.013, .013, .007], iron, 'iron', 14); }
    // Spills that ran down and dried, and an enamel plate with one fat drop on it.
    for (let i = 0; i < 9; i++) { const a = roll(i + 2) * TAU, end = .3 + .34 * roll(i + 21), path: V3[] = [0, .15, .4, .7, 1].map(t => { const y = H + .006 - t * end * H, r = belly(min(H, y)) + .004; return [cos(a + .03 * sin(t * 6 + i)) * r, y, sin(a + .03 * sin(t * 6 + i)) * r]; }); c.loft(path, [.022, .016, .011, .012, .017], [.006, .006, .005, .007, .009], milk, 'gloss', { rings: 26, sides: 12, side: [-sin(a), 0, cos(a)], caps: [.02, .05] }); }
    const plate = (u: number, v: number, proud: number, p: T.Vector3, wide: number, tall: number): unknown => { const a = u * TAU, x = cos(a) * v * wide, y = .285 + sin(a) * v * tall; return p.set(x, y, -Math.sqrt(max(0, belly(y) ** 2 - x * x)) - proud * (1 - v ** 8)); };
    c.surface(64, 12, (u, v, p) => plate(u, v, .013, p, .115, .088), (_, v) => v > .86 ? blue : cream, 'paint');
    c.surface(48, 10, (u, v, p) => { const a = u * TAU, r = v * .046, tip = max(0, sin(a)) ** 6; const x = cos(a) * r * (1 - .2 * tip), y = .277 + sin(a) * r * (1 + .55 * tip); return p.set(x, y, -Math.sqrt(belly(y) ** 2 - x * x) - .014 - .007 * (1 - v * v)); }, () => blue, 'gloss');
  }, root);
  const top = kit.mesh('milk', c => c.surface(72, 30, (u, w, p) => { const under = w > .8, v = under ? (1 - w) / .2 : w / .8, a = u * TAU, r = v * (belly(H) - .036); if (under) return p.set(cos(a) * r, -.03 * Math.sqrt(max(0, 1 - v ** 6)), sin(a) * r); return p.set(cos(a) * r, .008 * smoothstep(v, .9, 1) + .004 * rough(new T.Vector3(cos(a) * r, 0, sin(a) * r), 16), sin(a) * r); }, (_, __, p) => mix(milk, cream, .4 * smoothstep(rough(p, 12), .55, .8)), 'icing'), root);
  const foam = kit.mesh('milk foam', c => { for (let i = 0; i < 46; i++) { const a = roll(i) * TAU, r = (belly(H) - .06) * Math.sqrt(roll(i + 50)) * .5 + (belly(H) - .06) * .5, s = .008 + .017 * roll(i + 90); c.ball([cos(a) * r, .002, sin(a) * r], [s, s * .7, s], milk, 'gloss', 14); } }, root);
  return { root, update(time, stir, drop): void { const y = H - .055 - .06 * drop + .006 * sin(time * 2.2); top.position.y = y + .012 * stir * sin(time * 23); top.rotation.set(.05 * stir * sin(time * 17), 0, .05 * stir * cos(time * 14)); foam.position.y = top.position.y + .003; foam.rotation.y = time * .12 + 2 * stir * sin(time * 3); } };
}

/** What was in the parcels: a ship for Marlo, one single colour for the Painter, a left shoe for the Skater. */
export function unwrapped(kit: Kit, n: number): { root: T.Group; update(time: number, age: number, dt: number): boolean } {
  const root = new T.Group(), box = new T.Group(), gift = new T.Group(); root.add(box, gift); const w = .42, h = .24, kraft = ink(0xc0925a), kraft2 = ink(0x8a6236), paper = ink(0xf2e6cf);
  kit.mesh('opened parcel', c => {
    // Torn brown paper, peeled back in points round an open box.
    c.surface(120, 30, (u, v, p) => { const a = u * TAU, q = abs(cos(a)) ** 6 + abs(sin(a)) ** 6, square = q ** (-1 / 6), tear = .82 + .18 * sin(a * 7) + .09 * sin(a * 23), t = max(0, v - .5) * 2 * tear, r = w / 2 * square * (v < .5 ? 1 : 1 + .75 * sin(t * 1.4)), y = v < .5 ? v * 2 * h : h + .11 * sin(t * 2.7) - .13 * t * t; p.set(cos(a) * r, y + .008 * rough(new T.Vector3(cos(a), v * 3, sin(a)), 7), sin(a) * r); }, (_, v, p) => mix(mix(kraft, kraft2, .7 * rough(p, 12)), paper, v > .55 ? .55 * smoothstep(v, .55, .97) : 0), 'matte');
    c.surface(120, 14, (u, v, p) => { const a = u * TAU, q = (abs(cos(a)) ** 6 + abs(sin(a)) ** 6) ** (-1 / 6), r = w / 2 * .965 * q * (v < .6 ? 1 : 1 - (v - .6) / .4); p.set(cos(a) * r, v < .6 ? h * (1 - v / .6 * .94) : h * .06, sin(a) * r); }, (_, __, p) => mix(kraft2, ink(0x4a3018), .6 * (1 - p.y / h)), 'matte');
    for (let i = 0; i < 40; i++) { const a = roll(i) * TAU, r = roll(i + 40) * w * .4, y = h * (.45 + .3 * roll(i + 80)), b = roll(i + 9) * TAU; c.cord([[cos(a) * r, y, sin(a) * r], [cos(a) * r + .05 * cos(b), y + .035, sin(a) * r + .05 * sin(b)], [cos(a) * r + .1 * cos(b + .6), y + .005, sin(a) * r + .1 * sin(b + .6)]], .0035, mix(paper, ink(0xe0b860), roll(i + 5)), 'matte', { rings: 12, sides: 6 }); }
  }, box);
  if (n === 0) kit.mesh('tiny ship', ship, gift); else if (n === 1) { kit.mesh('one colour', pot, gift); } else kit.mesh('left shoe', shoe, gift);
  const blob = n === 1 ? kit.mesh('all the blue', c => c.ball([0, 0, 0], [.09, .09, .09], ink(0x1631ff), 'gloss', 60, (x, y, z) => 1 + .06 * sin(x * 5 + 1) * sin(y * 4) + .05 * sin(z * 6)), gift) : undefined;
  return { root, update(time, age, dt): boolean {
    const pop = 1 + .22 * sin(min(1, age / .4) * PI), gone = smoothstep(age, 5, 5.6), up = 1 - (1 - min(1, max(0, age - .15) / .8)) ** 3; box.scale.set(pop * (1 - gone), (2 - pop) * min(1, age / .12) * (1 - gone), pop * (1 - gone)); gift.visible = age > .12;
    gift.position.y = .16 + .72 * up + .035 * sin(time * 2.1); gift.rotation.set(.12 * sin(time * 1.6), time * 1.1, .09 * sin(time * 2.3)); gift.scale.setScalar(max(.01, (.35 + .65 * up) * (1 - gone)));
    if (blob) { const q = .09 * sin(time * 5); blob.position.y = .27 + .02 * sin(time * 3); blob.scale.set(1 + q, 1 - q, 1 + q * cos(time * 3)); }
    if (age < .3) for (let i = 0; i < 2; i++) kit.loose('flake', root, 0, h, 0, (Math.random() - .5) * 3, 2 + Math.random() * 1.6, (Math.random() - .5) * 3, { size: .1, colour: i ? 0xc0925a : 0xf2e6cf, life: 1.5, gravity: 4, drag: 1.4, spin: 8 });
    if (age < 4.6 && Math.random() < dt * 9) { const a = Math.random() * TAU; kit.loose('glint', gift, cos(a) * .24, (Math.random() - .2) * .3, sin(a) * .24, 0, .25, 0, { size: .035, colour: 0xffe08a, life: .8, twinkle: 9 }); }
    return age < 5.6;
  } };
}
function ship(c: Clay): void {
  const plum = ink(0x5a2f9a), gold = ink(0xe8b43c), deck = ink(0xc99a5c), sail = ink(0xfff6e2), rope = ink(0x8a6a3c);
  const beam = (t: number): number => .085 * sin(PI * min(1, .16 + t * .8)) ** .7 * (t > .9 ? 1 - (t - .9) * 5 : 1), sheer = (t: number): number => .03 + .05 * (2 * t - 1) ** 2;
  c.surface(72, 20, (u, v, p) => { const side = u < .5 ? 1 : -1, t = u < .5 ? u * 2 : 2 - u * 2, a = v * PI / 2, z = (t - .5) * .42 * (1 - .16 * sin(a) ** 2 * (t > .5 ? 1 : .6)); p.set(side * beam(t) * cos(a) ** .7, sheer(t) - (.085 + sheer(t)) * sin(a) ** 1.1, z); }, (_, v, p) => v < .13 ? gold : v < .5 ? mix(plum, ink(0x2f1a58), .4 * rough(p, 30)) : ink(0xb5452a), 'paint');
  c.surface(60, 6, (u, v, p) => { const side = u < .5 ? 1 : -1, t = u < .5 ? u * 2 : 2 - u * 2; p.set(side * beam(t) * .95 * v, sheer(t) - .012, (t - .5) * .42); }, (_, __, p) => mix(deck, ink(0x7a5228), .6 * smoothstep(sin(p.x * 380), .8, 1)), 'wood');
  c.block([0, .05, .15], [.1, .055, .08], .01, mix(deck, plum, .3), 'wood', { steps: 3 }); for (const x of [-.03, 0, .03]) c.block([x, .052, .191], [.017, .02, .004], .003, ink(0xffd98a), 'glow', { steps: 2 });
  const masts: [number, number][] = [[.08, .31], [-.07, .37]]; for (const [z, top] of masts) {
    c.loft([[0, 0, z], [0, top, z]], [.0062, .0035], [.0062, .0035], deck, 'wood', { rings: 10, sides: 12 });
    for (const [y, wide, tall] of [[top * .34, .19, .115], [top * .7, .14, .085]] as const) {
      c.cord([[-wide / 2 - .01, y + tall, z - .006], [0, y + tall + .003, z - .006], [wide / 2 + .01, y + tall, z - .006]], .0034, deck, 'wood', { sides: 8 });
      c.surface(40, 40, (u, v, p) => { const back = v > .5, q = back ? (1 - v) * 2 : v * 2, x = (u * 2 - 1), full = (1 - x * x) * sin(PI * min(1, q * .95 + .02)); p.set(x * wide / 2 * (.9 + .1 * q), y + tall * (1 - q) + .012 * x * x * q, z - .009 - .042 * full + (back ? .003 : 0)); }, (_, v, p) => mix(sail, ink(0xd9c49a), .4 * rough(p, 26) + (abs((v * 6) % 1 - .5) < .04 ? .25 : 0)), 'cloth', true);
    }
    c.loft([[0, top, z], [.025, top + .004, z + .012], [.055, top - .005, z + .005]], [.001, .001, .0004], [.013, .012, .004], ink(0xff5d6f), 'cloth', { rings: 14, sides: 10, side: [0, 0, 1] });
  }
  for (const s of [-1, 1]) for (const [z, top] of masts) for (const o of [-.04, 0, .04]) c.cord([[s * .072, .035, z + o], [0, top * .82, z]], .0011, rope, 'canvas', { rings: 6, sides: 5 });
  c.loft([[0, .06, -.19], [0, .09, -.25], [0, .11, -.3]], [.006, .005, .003], [.006, .005, .003], deck, 'wood', { sides: 10 }); c.cord([[0, .11, -.297], [0, .37, -.07]], .0011, rope, 'canvas', { rings: 6, sides: 5 });
}
function pot(c: Clay): void {
  const tin = ink(0xc9ced8), blue = ink(0x1631ff); c.turned([[.001, 0], [.082, 0], [.082, 0], [.088, .004], [.085, .012], [.085, .15], [.09, .158], [.092, .166], [.086, .17], [.08, .166], [.08, .15], [.078, .14]], tin, 'steel', 64);
  c.turned([[.001, .15], [.04, .148], [.079, .15]], blue, 'gloss', 48); c.turned([[.0862, .035], [.0868, .04], [.0868, .125], [.0862, .13]], (_, a) => abs(((a / TAU) * 8) % 1 - .5) < .06 ? ink(0xffffff) : ink(0xfff6e2), 'matte', 64); c.turned([[.0874, .055], [.0878, .06], [.0878, .105], [.0874, .11]], blue, 'gloss', 64);
  for (let i = 0; i < 6; i++) { const a = roll(i + 3) * TAU, l = .04 + .07 * roll(i + 12); c.loft([[cos(a) * .088, .168, sin(a) * .088], [cos(a) * .092, .168 - l * .5, sin(a) * .092], [cos(a) * .0915, .168 - l, sin(a) * .0915]], [.012, .008, .01], [.004, .0035, .006], blue, 'gloss', { rings: 16, sides: 12, side: [-sin(a), 0, cos(a)] }); }
}
function shoe(c: Clay): void {
  const white = ink(0xfbf6ee), red2 = ink(0xe0342b), grey = ink(0xb9b4b0), gum = ink(0xd49a5a), inside = ink(0x3b2a4a);
  // Toe to −z. A left shoe curves in to the right.
  const curve = (t: number): number => .02 * sin((t - .1) * PI * 1.1), half = (t: number): number => .05 + .012 * sin((t - .55) * -5) , z = (t: number): number => -.17 + t * .34;
  const ring = (u: number, grow: number, p: T.Vector3, y: number): T.Vector3 => { const a = u * TAU, s = sin(a), tt = min(1, max(0, .5 + .5 * -cos(a))); return p.set(curve(tt) + Math.sign(s) * abs(s) ** .72 * (half(tt) + grow) , y, z(tt) + (tt < .5 ? -grow : grow) * abs(cos(a))); };
  c.surface(96, 18, (u, v, p) => { const y = v < .12 ? 0 : v > .88 ? .036 : (v - .12) / .76 * .036, inn = v < .12 ? v / .12 : v > .88 ? (1 - v) / .12 : 1; ring(u, .008 * min(1, inn * 2) - (1 - inn) * .035, p, y); }, (_, v, p) => v < .14 ? gum : abs(p.y - .025) < .0025 ? red2 : white, 'rubber');
  const lift = (tt: number): number => tt < .42 ? .052 + .055 * smoothstep(tt, .02, .42) : .107 + .04 * smoothstep(tt, .6, 1);
  c.surface(110, 40, (u, v, p) => { const tt = .5 + .5 * -cos(u * TAU), top = lift(tt), open = smoothstep(tt, .3, .48), roof = v ** 1.15, close = open > 0 ? .32 * open : 0, shrink = v < .5 ? .004 * sin(v * PI) : 0; ring(u, 0, p, .03 + (top - .03) * sin(min(1, v * 1.15) * PI / 2)); const mid = curve(tt), k = 1 - (1 - close) * smoothstep(roof, .35, 1) * (1 - .3 * open) - .1 * roof; p.x = mid + (p.x - mid) * max(open * .55, k) + Math.sign(p.x - mid) * shrink; }, (u, v, p) => { const tt = .5 + .5 * -cos(u * TAU), cap = tt < .2, heel = tt > .87, swoosh = abs(v - .42 - .3 * sin((tt - .45) * 6)) < .07 && tt > .34 && tt < .8; return swoosh || heel ? red2 : cap ? mix(white, grey, .22) : mix(white, grey, .18 * rough(p, 60)); }, 'cloth');
  c.surface(48, 12, (u, v, p) => { const a = u * TAU; p.set(curve(.72) + sin(a) * .034 * v, .1 - .03 * (1 - v), .072 + cos(a) * .075 * v); }, () => inside, 'cloth');
  c.loft([[curve(.72), .148, .148], [curve(.7) + .036, .137, .11], [curve(.6) + .036, .122, .04], [curve(.5), .116, .0], [curve(.6) - .036, .122, .04], [curve(.7) - .036, .137, .11], [curve(.72), .148, .148]], [.008, .008], [.008, .008], red2, 'cloth', { rings: 60, sides: 14, side: [0, 1, .02], caps: [0, 0] });
  c.loft([[curve(.3), .098, -.055], [curve(.42), .122, -.02], [curve(.52), .158, .012], [curve(.56), .176, .02]], [.024, .027, .03, .024], [.006, .006, .007, .005], white, 'cloth', { rings: 24, sides: 18 });
  for (let i = 0; i < 5; i++) { const t = .3 + i * .05, y = .1 + i * .0125, zz = -.058 + i * .016; for (const s of [-1, 1]) c.cord([[curve(t) - s * .03, y - .004, zz], [curve(t), y + .011, zz + .007], [curve(t) + s * .03, y + .004, zz + .014]], .0036, red2, 'cloth', { rings: 18, sides: 9 }); }
  for (const s of [-1, 1]) { c.cord([[0, .168, .016], [s * .035, .194, -.004], [s * .062, .17, -.012], [s * .035, .158, -.002], [0, .167, .014]], .0034, red2, 'cloth', { rings: 30, sides: 9 }); c.cord([[0, .167, .012], [s * .03, .148, -.03], [s * .055, .108, -.05]], .0034, red2, 'cloth', { rings: 20, sides: 9 }); }
}
