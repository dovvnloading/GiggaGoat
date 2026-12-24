import * as T from 'three';
import { Clay, bell, noise, type V3 } from '../Clay';

const { PI, sin, cos, abs, min, max, hypot, floor, random } = Math, TAU = PI * 2, ink = (hex: number): T.Color => new T.Color(hex), { smoothstep } = T.MathUtils;
const terracotta = ink(0xb5603a), clayDark = ink(0x7d3c22), moss = ink(0x5f7f2c), mossPale = ink(0x93a84a), black = ink(0x17141a), white = ink(0xfff6e4), steel = ink(0xb8bec6), rosy = ink(0xe2574c);

/** Painted and fired: the colour pools in the folds, chips off to bare clay, and moss has crept up the damp side. */
class Glaze {
  constructor(private readonly seed: number) {}
  at(base: T.Color, p: T.Vector3, m: T.Matrix4, wear = 1): T.Color {
    const w = this.here.copy(p).applyMatrix4(m), s = this.seed * 7.3, tone = base.clone().multiplyScalar(.86 + .28 * noise(w.x * 9 + s, w.y * 9, w.z * 9));
    const big = noise(w.x * 13 + s, w.y * 13, w.z * 13 + s), fine = noise(w.x * 34, w.y * 34 + s, w.z * 34), chip = smoothstep(big + .34 * fine, .98, 1.01) * wear; if (chip > 0) tone.lerp(terracotta.clone().lerp(clayDark, fine), chip);
    const damp = noise(w.x * 6 + s, w.y * 6, w.z * 6) + .3 * fine, grown = smoothstep(damp - max(0, w.y - .06) * 1.15 + max(0, w.z) * .35, .62, .82); return grown > 0 ? tone.lerp(moss.clone().lerp(mossPale, fine), grown) : tone;
  }
  private readonly here = new T.Vector3();
}
/** A frame to model in, that remembers where it is so arms can reach out of a leaning body. */
const frame = (at: V3, turn: V3 = [0, 0, 0], on?: T.Matrix4): T.Matrix4 => { const m = new T.Matrix4().compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(...turn)), new T.Vector3(1, 1, 1)); return on ? m.premultiply(on) : m; };
const from = (m: T.Matrix4, p: V3): V3 => { const v = new T.Vector3(...p).applyMatrix4(m); return [v.x, v.y, v.z]; };
interface Pose { hip: V3; lean?: V3; nod?: V3; feet: readonly [V3, V3]; toes?: V3; knees: readonly [V3, V3]; hands: readonly [V3, V3]; elbows: readonly [V3, V3]; asleep?: boolean; shades?: boolean; specs?: boolean; low?: boolean; coat: number; hat: number; legs: number; flop?: V3 }

class Sculptor {
  /** The gnome himself. What he brought along stays standing in `kept` when he goes over. */
  c = new Clay(); readonly kept = new Clay(); readonly glaze: Glaze; private m = new T.Matrix4();
  constructor(seed: number) { this.glaze = new Glaze(seed); }
  keep(build: () => unknown): void { const was = this.c; this.c = this.kept; build(); this.c = was; this.on(); }
  on(m = new T.Matrix4()): Clay { this.m = m; const at = new T.Vector3(), q = new T.Quaternion(), s = new T.Vector3(); m.decompose(at, q, s); const e = new T.Euler().setFromQuaternion(q); return this.c.place([at.x, at.y, at.z], [e.x, e.y, e.z]); }
  p(tone: T.Color | number, wear = 1): (p: T.Vector3) => T.Color { const base = typeof tone === 'number' ? ink(tone) : tone, m = this.m; return p => this.glaze.at(base, p, m, wear); }
  t(tone: T.Color | number, wear = 1): (_: number, __: number, p: T.Vector3) => T.Color { const f = this.p(tone, wear); return (_, __, p) => f(p); }

  gnome({ hip, lean = [0, 0, 0], nod = [0, 0, 0], feet, toes = [0, 0, -1], knees, hands, elbows, asleep, shades, specs, low, coat, hat, legs, flop = [.12, 1.02, .16] }: Pose): T.Matrix4 {
    const body = frame(hip, lean), head = frame([0, .5, -.02], nod, body), skin = ink(0xf0b083), trim = ink(coat).lerp(white, .55); let c = this.on();
    for (const i of [0, 1] as const) {
      const s = i ? 1 : -1, foot = feet[i], hold = from(body, [s * .11, .02, 0]), sole = new T.Vector3(...toes).normalize(), up: V3 = abs(sole.y) > .7 ? [0, 0, 1] : [0, 1, 0];
      c.loft([hold, knees[i], foot], [.105, .095, .085], [.105, .095, .085], this.t(legs), 'gloss', { rings: 18, sides: 18 });
      // Boots with a rolled cuff and a turned-up toe.
      const along = (d: number, h: number): V3 => [foot[0] + sole.x * d + up[0] * h, foot[1] + sole.y * d + up[1] * h, foot[2] + sole.z * d + up[2] * h];
      c.loft([along(-.075, -.01), along(0, -.005), along(.1, -.02), along(.19, -.005), along(.235, .05)], [.07, .09, .088, .065, .022], [.06, .08, .062, .05, .02], this.t(0x4a2f22), 'gloss', { rings: 22, sides: 20, side: [1, 0, 0], caps: [.12, .1] });
      const cuff = new T.Vector3(...knees[i]).sub(new T.Vector3(...foot)).normalize(); c.placeOn(new T.Vector3(...foot).addScaledVector(cuff, .075), cuff).turned([[.08, -.03], [.112, -.022], [.12, 0], [.112, .022], [.08, .03]], this.t(0x6a4530), 'gloss', 24, 3); c = this.on();
      const shoulder = from(body, [s * .175, .37, 0]); c.loft([shoulder, elbows[i], hands[i]], [.092, .085, .07], [.092, .085, .07], this.t(coat), 'gloss', { rings: 22, sides: 18, caps: [.1, .02] });
      const wrist = new T.Vector3(...hands[i]).sub(new T.Vector3(...elbows[i])).normalize(); c.placeOn(new T.Vector3(...hands[i]).addScaledVector(wrist, -.03), wrist).turned([[.05, -.026], [.088, -.02], [.094, 0], [.088, .02], [.05, .026]], this.t(trim), 'gloss', 22, 3); c = this.on(); c.ball([hands[i][0] + wrist.x * .035, hands[i][1] + wrist.y * .035, hands[i][2] + wrist.z * .035], [.062, .06, .062], this.p(skin, .4), 'gloss', 18);
    }
    c = this.on(body); c.surface(44, 34, (u, v, p) => { const a = u * TAU, y = -.17 + v * .64, r = (.27 - .05 * smoothstep(v, .05, 0) - .12 * smoothstep(v, .45, 1) + .02 * bell(v - .3, .2)) * (1 + .035 * sin(a * 9) * smoothstep(v, .3, 0)); p.set(cos(a) * r, y, sin(a) * r * .9); }, this.t(coat), 'gloss');
    c.surface(44, 8, (u, v, p) => { const a = u * TAU, b = v * TAU; p.set(cos(a) * (.268 + .016 * cos(b)), .04 + .034 * sin(b), sin(a) * (.243 + .016 * cos(b))); }, this.t(0x2b1c15), 'gloss').block([0, .04, -.262], [.105, .09, .022], .014, ink(0xe0ae45), 'brass', { steps: 3 }).block([0, .04, -.27], [.06, .046, .022], .008, this.p(0x2b1c15), 'gloss', { steps: 2 });
    c.surface(44, 6, (u, v, p) => { const a = u * TAU, b = v * TAU; const r = 1 + .035 * sin(a * 9); p.set(cos(a) * (.224 + .022 * cos(b)) * r, -.165 + .02 * sin(b), sin(a) * (.202 + .022 * cos(b)) * r); }, this.t(trim), 'gloss'); for (const y of [.13, .22]) c.ball([0, y, -.232 + (y - .13) * .25], [.02, .02, .012], ink(0xe0ae45), 'brass', 12);
    // The face: big soft nose, apple cheeks, ears, and either a stare or a snore.
    c = this.on(head); c.ball([0, .04, 0], [.185, .175, .172], this.p(skin, .5), 'gloss', 36); c.ball([0, .025, -.185], [.062, .055, .062], this.p(skin.clone().lerp(rosy, .4), .3), 'gloss', 22);
    for (const s of [-1, 1]) {
      c.ball([s * .105, .02, -.142], [.052, .04, .034], this.p(skin.clone().lerp(rosy, .42), .2), 'gloss', 18).ball([s * .185, .03, .0], [.028, .05, .036], this.p(skin, .3), 'gloss', 16);
      if (shades) c.block([s * .076, .092, -.178], [.118, .072, .022], .026, black, 'gloss', { steps: 4 }); else if (asleep) c.cord([[s * .035, .088, -.176], [s * .066, .072, -.181], [s * .1, .086, -.166]], .0085, black, 'gloss', { rings: 12, sides: 8 }); else c.ball([s * .066, .088, -.158], [.034, .038, .02], white, 'gloss', 18).ball([s * .062, .088 - (low ? .012 : 0), -.1735], [.017, .021, .009], black, 'eye', 16).ball([s * .062 + .006, .098 - (low ? .012 : 0), -.182], [.005, .005, .003], ink(0xffffff), 'glow', 8);
      if (specs) c.surface(28, 8, (u, v, p) => { const a = u * TAU, b = v * TAU, r = .05 + .006 * cos(b); p.set(s * .062 + cos(a) * r, .075 + sin(a) * r, -.2 + .006 * sin(b)); }, () => ink(0xe0ae45), 'brass');
      c.loft([[s * .018, .135, -.18], [s * .07, .162, -.176], [s * .13, .128, -.148]], [.016, .024, .008], [.014, .018, .008], this.t(white, .3), 'gloss', { rings: 14, sides: 12 }); c.loft([[s * .012, -.022, -.205], [s * .085, -.035, -.2], [s * .17, .0, -.17], [s * .2, .045, -.155]], [.03, .036, .024, .006], [.026, .032, .02, .006], this.t(white, .3), 'gloss', { rings: 20, sides: 14, bump: (t, a) => 1 + .08 * sin(a * 6 + t * 5) });
    }
    if (shades) c.cord([[-.03, .1, -.19], [0, .106, -.194], [.03, .1, -.19]], .009, black, 'gloss', { rings: 6 }); if (specs) c.cord([[-.014, .085, -.2], [0, .092, -.204], [.014, .085, -.2]], .006, ink(0xe0ae45), 'brass', { rings: 6, sides: 8 });
    // A beard in combed locks, longest in the middle.
    c.surface(60, 26, (u, v, p) => { const a = u * TAU, front = max(0, -sin(a)), long = .1 + .36 * front ** 1.4, w = (1 - .78 * v ** 1.7) * (1 + .07 * sin(a * 11 + v * 5) * (.4 + v)); p.set(cos(a) * .19 * w + .02 * sin(v * 4), .03 - v * long, -.015 + sin(a) * (.172 + .055 * front * sin(v * PI)) * w); }, (u, v, p) => this.glaze.at(white, p, this.m, .5).multiplyScalar(.84 + .16 * abs(sin(u * PI * 11 + v * 2.5))), 'gloss');
    if (asleep) c.surface(18, 10, (u, v, p) => { const a = u * TAU, b = v * PI; p.set(cos(a) * sin(b) * .026, -.055 + sin(a) * sin(b) * .02, -.226 - .012 * cos(b)); }, () => ink(0x5a2226), 'gloss');
    // A proper pointed hat, creased where it folds, with a rolled brim.
    c.loft([[0, .115, 0], [0, .3, .012], [flop[0] * .25, .58, .03], [flop[0] * .7, flop[1] * .84, flop[2] * .6], flop], [.205, .165, .1, .052, .012], [.2, .16, .095, .05, .012], this.t(hat), 'gloss', { rings: 44, sides: 30, caps: [.01, .04], bump: (t, a) => 1 + .045 * sin(t * 21 + .8 * sin(a)) * smoothstep(t, .1, .3) }); c.surface(48, 10, (u, v, p) => { const a = u * TAU, b = v * TAU, r = .204 + .03 * cos(b); p.set(cos(a) * r, .125 + .034 * sin(b) + .012 * sin(a * 3), sin(a) * r * .97); }, this.t(ink(hat).lerp(white, .3)), 'gloss');
    this.on(); return body;
  }
}
const timber = (_: number, __: number, p: T.Vector3): T.Color => ink(0x5b3a20).lerp(ink(0x9a6d40), noise(p.x * 40, p.y * 8, p.z * 40));

/** One gnome to a job. Each stands at the origin, faces −z and is about 1.6 tall with its hat on. */
const JOBS: ReadonlyArray<{ name: string; flat?: boolean; build(s: Sculptor): void }> = [
  { name: 'fishing', build(s) { // sat on an upturned pot, with a sardine to show for it
    s.gnome({ hip: [0, .52, .1], lean: [-.08, 0, 0], nod: [.18, .1, 0], feet: [[-.15, .09, -.34], [.17, .09, -.3]], knees: [[-.15, .42, -.24], [.17, .42, -.22]], hands: [[-.07, .62, -.36], [.1, .56, -.33]], elbows: [[-.33, .66, -.08], [.33, .62, -.08]], coat: 0x2f7dd1, hat: 0xd62839, legs: 0xcaa25a, low: true, flop: [-.12, .98, .2] });
    s.keep(() => s.on(frame([0, 0, .1])).turned([[0, .36], [.25, .36], [.27, .33], [.27, .3], [.3, .29], [.335, .02], [.33, 0]], s.t(terracotta), 'clay', 40, 3)); s.on().cord([[.13, .5, -.2], [0, .62, -.42], [-.12, .88, -.86], [-.16, 1.2, -1.16], [-.16, 1.36, -1.24]], .019, timber, 'wood', { rings: 40, sides: 10, bump: t => 1 - .68 * t }).cord([[-.16, 1.36, -1.24], [-.165, .9, -1.25], [-.16, .4, -1.24]], .0035, white, 'canvas', { rings: 14, sides: 5 });
    s.c.place([-.16, .28, -1.24], [PI / 2, .3, 0]).surface(26, 24, (u, v, p) => { const a = u * TAU, w = sin(min(1, v * 1.12 + .02) * PI) ** .8; p.set(cos(a) * .028 * w, (v - .5) * .001 + sin(a) * .055 * w, (v - .5) * .27); }, (_, v, p) => ink(0x8fb8c8).lerp(ink(0xf2f6f8), smoothstep(-p.y, -.02, .04)).lerp(ink(0x3b6a86), .6 * bell(v - .5, .3) * smoothstep(p.y, 0, .04)), 'gloss'); s.c.surface(8, 8, (u, v, p) => { const q = u * 2 - 1; p.set(.002, q * .06 * v * (1.2 - .3 * (1 - abs(q))), .1 + v * .075 - .03 * (1 - abs(q)) * v); }, () => ink(0x5d8ca4), 'gloss', true);
    s.keep(() => s.on(frame([.42, 0, -.3])).turned([[0, .02], [.115, .02], [.12, 0], [.13, 0], [.16, .24], [.172, .245], [.17, .26], [.155, .26], [.14, .19], [0, .19]], (_, a, p) => p.y > .18 && hypot(p.x, p.z) < .142 ? ink(0x3a7f96) : s.glaze.at(steel, p, frame([.42, 0, -.3]), 1), 'steel', 34, 3).cord([[-.165, .24, 0], [-.13, .4, 0], [0, .46, 0], [.13, .4, 0], [.165, .24, 0]], .008, steel, 'steel', { rings: 24, sides: 8 })); } },
  { name: 'guarding', build(s) { // a fork for a spear, a dustbin lid for a shield
    s.gnome({ hip: [0, .46, 0], nod: [-.06, .12, 0], feet: [[-.15, .09, 0], [.15, .09, 0]], knees: [[-.14, .28, -.01], [.14, .28, -.01]], hands: [[-.4, .74, -.2], [.3, .6, -.27]], elbows: [[-.38, .62, .02], [.38, .6, .0]], coat: 0x3f9b52, hat: 0xf2b01e, legs: 0x40506e, flop: [.02, 1.12, .06] });
    s.c.cord([[-.4, .01, -.25], [-.4, .8, -.25], [-.4, 1.32, -.25]], .02, timber, 'wood', { rings: 18, sides: 12 }); s.c.cord([[-.51, 1.62, -.25], [-.51, 1.44, -.25], [-.47, 1.36, -.25], [-.4, 1.35, -.25], [-.33, 1.36, -.25], [-.29, 1.44, -.25], [-.29, 1.62, -.25]], .013, steel, 'steel', { rings: 36, sides: 10, caps: [.12, .12] }).cord([[-.4, 1.3, -.25], [-.4, 1.62, -.25]], .013, steel, 'steel', { rings: 10, sides: 10, caps: [.02, .3] }).place([-.4, 1.29, -.25]).turned([[.02, -.06], [.028, -.05], [.028, .04], [.015, .06]], ink(0xe0ae45), 'brass', 18).place();
    const m = frame([.33, .56, -.34], [-PI / 2 - .1, 0, -.22]); s.on(m).turned([[0, .055], [.05, .052], [.1, .028], [.115, .03], [.2, .018], [.215, .024], [.27, .004], [.285, -.014], [.27, -.016], [0, .0]], (_, __, p) => s.glaze.at(steel, p, m, 1).multiplyScalar(.9 + .1 * sin(hypot(p.x, p.z) * 300)), 'steel', 52, 3).cord([[-.05, .05, 0], [-.045, .09, 0], [.045, .09, 0], [.05, .05, 0]], .011, ink(0x3a3d44), 'steel', { rings: 18, sides: 8 }); s.on(); } },
  { name: 'digging', build(s) { // up to his ankles in somebody's lawn
    s.gnome({ hip: [0, .47, .1], lean: [-.42, .1, 0], nod: [.2, 0, 0], feet: [[-.17, .09, .16], [.18, .13, -.26]], knees: [[-.15, .29, .1], [.17, .38, -.14]], hands: [[-.02, .86, -.36], [.05, .56, -.45]], elbows: [[-.34, .74, -.16], [.33, .6, -.2]], coat: 0x8a4bd0, hat: 0xd62839, legs: 0x5a4632, low: true, flop: [.16, .94, .24] });
    s.c.cord([[-.05, 1.0, -.33], [.03, .62, -.48], [.1, .3, -.6]], .02, timber, 'wood', { rings: 14, sides: 12 }).cord([[-.13, .99, -.35], [-.055, 1.02, -.325], [.02, 1.05, -.3]], .022, timber, 'wood', { rings: 8, sides: 12, caps: [.1, .1] });
    const m = frame([.125, .17, -.645], [.34, 0, .18]); s.on(m).surface(24, 16, (u, v, p) => { const q = u * 2 - 1, w = .1 * (v < .6 ? 1 : max(0, 1 - ((v - .6) / .4) ** 2) ** .5); p.set(q * w, .15 - v * .3, .022 * (1 - q * q) + .004); }, (_, __, p) => s.glaze.at(steel, p, m, .6), 'steel', true).surface(24, 16, (u, v, p) => { const q = u * 2 - 1, w = .1 * (v < .6 ? 1 : max(0, 1 - ((v - .6) / .4) ** 2) ** .5); p.set(q * w, .15 - v * .3, .022 * (1 - q * q) - .006); }, () => steel, 'steel', true);
    const soil = (p: T.Vector3): T.Color => ink(0x3a2415).lerp(ink(0x7a5230), noise(p.x * 26, p.y * 26, p.z * 26)); s.keep(() => { s.on().surface(48, 18, (u, v, p) => { const a = u * TAU, r = v * .36 * (1 + .14 * noise(cos(a) * 2, sin(a) * 2, 5)); p.set(.1 + cos(a) * r, .2 * (1 - v * v) ** 1.3 * (1 + .35 * noise(cos(a) * r * 14, sin(a) * r * 14, 1)) - .012, -.78 + sin(a) * r * .8); }, (_, __, p) => soil(p), 'sand'); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = .3 + .13 * ((i * 7) % 5) / 5; s.c.ball([.1 + cos(a) * r, .015, -.78 + sin(a) * r * .85], [.03, .024, .028], soil, 'sand', 10); }
    s.c.cord([[.3, .1, -.72], [.34, .17, -.76], [.4, .14, -.8], [.42, .07, -.82]], .014, ink(0xe08a8a), 'gloss', { rings: 20, sides: 10, caps: [.1, .1], bump: t => 1 + .1 * sin(t * 70) }); }); } },
  { name: 'sunbathing', flat: true, build(s) { // flat out on a stripy towel
    s.keep(() => s.on().surface(30, 40, (u, v, p) => { const x = (u - .5) * .92, z = (v - .5) * 2.15 + .1; p.set(x + .012 * sin(z * 9), .05 + .012 * sin(z * 7 + x * 4) + .008 * sin(x * 13), z); }, (_, v) => floor(v * 15) % 2 ? white : ink(0x25a8c4), 'cloth', true));
    s.gnome({ hip: [0, .22, 0], lean: [PI / 2 - .1, 0, 0], nod: [-.18, 0, 0], feet: [[-.13, .13, -.6], [.17, .3, -.34]], toes: [0, .85, -.4], knees: [[-.13, .18, -.32], [.18, .46, -.24]], hands: [[-.26, .15, .78], [.26, .15, .78]], elbows: [[-.46, .12, .54], [.46, .12, .54]], coat: 0xd1552f, hat: 0x3a9d64, legs: 0xf3d9a0, shades: true, flop: [.1, .96, -.02] });
    s.keep(() => s.on(frame([.62, 0, .18])).turned([[0, .012], [.05, .01], [.056, 0], [.062, .01], [.075, .19], [.068, .195], [.06, .16], [0, .16]], (_, __, p) => p.y > .155 && hypot(p.x, p.z) < .061 ? ink(0xffa53a) : s.glaze.at(ink(0xff8fb0), p, frame([.62, 0, .18]), 1), 'gloss', 28, 3).cord([[.01, .12, 0], [.03, .26, .01], [.08, .3, .02]], .008, white, 'gloss', { rings: 14, sides: 8 }).place([.56, .2, .18], [.2, .5, .3]).surface(26, 6, (u, v, p) => { const a = u * TAU, r = .045 * v; p.set(cos(a) * r, sin(a) * r, .004 * (1 - v)); }, (u, v) => v > .8 ? ink(0xf08a1a) : abs(sin(u * PI * 7)) < .2 ? white : ink(0xffbf3a), 'gloss')); } },
  { name: 'reading', build(s) { // on a toadstool, at the good bit
    const spot = (p: T.Vector3): T.Color => { let d = 1; for (let i = 0; i < 11; i++) { const a = i * 2.4, r = .1 + .27 * ((i * 5) % 11) / 11; d = min(d, hypot(p.x - cos(a) * r, p.z - sin(a) * r) / (.035 + .02 * ((i * 3) % 4) / 4)); } return ink(0xd6282f).lerp(white, 1 - smoothstep(d, .85, 1.05)); }, m = frame([0, 0, .1]);
    s.keep(() => s.on(m).turned([[0, 0], [.17, 0], [.15, .06], [.115, .16], [.12, .3]], s.t(0xf3e6cc), 'gloss', 36, 4).turned([[.12, .3], [.3, .27], [.385, .26], [.4, .28], [.36, .37], [.24, .435], [0, .455]], (_, __, p) => p.y > .275 ? s.glaze.at(spot(p), p, m) : ink(0xf0dfc0).multiplyScalar(.8 + .2 * abs(sin(Math.atan2(p.x, p.z) * 28))), 'gloss', 64, 6));
    s.gnome({ hip: [0, .6, .1], lean: [-.1, 0, 0], nod: [-.3, 0, 0], feet: [[-.16, .15, -.36], [.12, .24, -.4]], knees: [[-.17, .5, -.26], [.17, .54, -.24]], hands: [[-.17, .68, -.4], [.17, .68, -.4]], elbows: [[-.34, .72, -.08], [.34, .72, -.08]], coat: 0x2a9d8f, hat: 0xff7043, legs: 0x6b4a86, specs: true, low: true, flop: [-.16, .96, .2] });
    const book = frame([0, .71, -.42], [-.85, 0, 0]); s.on(book); for (const x of [-1, 1]) { s.c.surface(14, 14, (u, v, p) => { p.set(x * u * .19, -.012 + .035 * sin(u * PI) ** .7 * (1 - u * .5) + .01, (v - .5) * .27); }, (u, v) => u > .12 && u < .9 && v > .08 && v < .9 && sin(v * 62) > .35 ? ink(0x8b7f76) : ink(0xfff3d6), 'matte', true).block([x * .1, -.018, 0], [.205, .014, .292], .005, s.p(0x9c2438), 'gloss', { steps: 2, fill: 5 }).block([x * .098, -.004, 0], [.185, .018, .272], .004, ink(0xeadfbe), 'matte', { steps: 2 }); } s.on(); } },
  { name: 'saluting', build(s) { // reporting for duty, chest full of medals
    const body = s.gnome({ hip: [0, .46, 0], lean: [.08, 0, 0], nod: [.1, 0, 0], feet: [[-.09, .09, 0], [.09, .09, 0]], toes: [0, 0, -1], knees: [[-.09, .28, -.01], [.09, .28, -.01]], hands: [[-.31, .46, .02], [.2, 1.07, -.2]], elbows: [[-.31, .64, .06], [.47, .86, -.04]], coat: 0xb02a50, hat: 0x3454b4, legs: 0xe8dfc8, flop: [0, 1.16, .02] });
    s.on(body); [0xd62839, 0x2f7dd1, 0xf2b01e].forEach((t, i) => { const x = -.15 + i * .052, z = -.225 - i * .008; s.c.block([x, .25, z], [.036, .05, .01], .003, ink(t), 'satin', { steps: 2 }); s.c.ball([x, .205, z - .004], [.02, .02, .007], ink(0xf0c04a), 'gold', 14); }); for (const x of [-1, 1]) { s.c.ball([x * .19, .42, 0], [.085, .026, .08], ink(0xf0c04a), 'gold', 18); for (let i = 0; i < 7; i++) { const a = (i / 6 - .5) * 2.2 + (x > 0 ? 0 : PI); s.c.cord([[x * .19 + cos(a) * .08, .415, sin(a) * .075], [x * .19 + cos(a) * .092, .37, sin(a) * .087]], .009, ink(0xe0ae45), 'gold', { rings: 5, sides: 7, caps: [.1, .2] }); } }
    s.on(frame([0, .625, -.02], [.18, 0, 0], body)).ball([0, .1, -.215], [.032, .038, .012], ink(0xf0c04a), 'gold', 18); s.on(); } },
  { name: 'asleep', flat: true, build(s) { // propped on a log, dead to the world
    s.keep(() => s.on().loft([[-.55, .2, .36], [0, .21, .38], [.55, .2, .35]], [.2, .21, .19], [.2, .21, .19], (t, a, p) => { const bark = noise(p.x * 5, a * 5, 2); return t < .012 || t > .988 ? ink(0xc99a5c).lerp(ink(0x8a5a2c), .5 + .5 * sin(hypot(p.y - .2, p.z - .36) * 190)) : s.glaze.at(ink(0x4a3222).lerp(ink(0x86664a), bark), p, new T.Matrix4(), 0).lerp(moss, .7 * smoothstep(p.y + .2 * bark, .4, .5)); }, 'wood', { rings: 60, sides: 40, caps: [.012, .012], bump: (t, a) => 1 + .07 * noise(t * 12, cos(a) * 5, sin(a) * 5) }));
    s.gnome({ hip: [0, .24, -.12], lean: [.62, 0, 0], nod: [-.42, .1, .3], feet: [[-.16, .12, -.86], [.12, .13, -.88]], toes: [0, .85, -.45], knees: [[-.16, .24, -.48], [.15, .22, -.5]], hands: [[-.05, .5, -.2], [.08, .46, -.23]], elbows: [[-.35, .42, .06], [.35, .4, .06]], coat: 0x5c7596, hat: 0xd62839, legs: 0x7a4a32, asleep: true, flop: [.34, .82, -.06] });
    const cap = (x: number, z: number, h: number): void => { s.c.place([x, 0, z]).cord([[0, 0, 0], [.01, h * .6, 0], [0, h, 0]], .016, white, 'gloss', { rings: 8, sides: 12 }).turned([[0, h - .004], [.05, h - .008], [.054, h + .004], [.03, h + .04], [0, h + .05]], (_, a, p) => sin(a * 5 + p.y * 90) > .75 ? white : ink(0xd0762e), 'gloss', 26, 3).place(); }; s.keep(() => { cap(-.48, .02, .1); cap(-.4, -.06, .07); cap(.5, .08, .09); }); } },
];

const KEEPS = new Set(['fishing', 'digging', 'sunbathing', 'reading', 'asleep']);
interface Gnome { hold: T.Group; tip: T.Group; mesh: T.Mesh; flat: boolean; spot: number; bump: number; dir: number }
/** Where they may turn up, in metres from the middle of their patch, and which way each place looks. */
const SPOTS: ReadonlyArray<readonly [x: number, z: number, turn: number]> = [[-1.8, .05, -.3], [-.65, -.12, .12], [.55, -.04, -.15], [1.75, .02, .3], [-1.2, 1.3, -.2], [.05, 1.25, .1], [1.3, 1.35, .25]], SCALE = .62;
/** Seven clay gnomes who are only ever still when somebody is looking. */
export class Gnomes {
  private readonly all: Gnome[]; private seen = -Infinity; private moved = 0; private now = 0;
  constructor(root: T.Object3D, material: T.Material, private readonly ground: (x: number, z: number) => number) {
    this.all = JOBS.map((job, i) => {
      const s = new Sculptor(i + 1); job.build(s); const hold = new T.Group(), tip = new T.Group(), show = (c: Clay, into: T.Group): T.Mesh => { const m = new T.Mesh(c.geometry(), material); m.castShadow = m.receiveShadow = true; m.name = 'gnome ' + job.name; m.onBeforeRender = () => { this.seen = this.now; }; into.add(m); return m; }, mesh = show(s.c, tip); if (KEEPS.has(job.name)) show(s.kept, hold); hold.scale.setScalar(SCALE * (.94 + .12 * noise(i * 3.1, 1, 1))); hold.add(tip); root.add(hold);
      return { hold, tip, mesh, flat: !!job.flat, spot: i, bump: -Infinity, dir: 0 };
    }); this.stand();
  }
  /** Put everybody on their spot, on the slope that is there. Some of them look straight at `eye`. */
  private stand(eye?: T.Vector3): void {
    for (const [i, g] of this.all.entries()) { const [x, z, turn] = SPOTS[g.spot]!, { ground } = this; g.hold.position.set(x, ground(x, z) - .012, z); const stare = eye && !g.flat && (i + g.spot) % 3 !== 0; g.hold.rotation.set(0, stare ? Math.atan2(-(eye.x - x), -(eye.z - z)) : turn, 0); if (g.flat) { const d = .35, q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(ground(x - d, z) - ground(x + d, z), 2 * d, ground(x, z - d) - ground(x, z + d)).normalize()); g.hold.quaternion.premultiply(q); } }
  }
  /** Something with horns came through at `at`, measured from the middle of the patch. */
  bump(at: T.Vector3): void {
    for (const g of this.all) { const x = g.hold.position.x - at.x, z = g.hold.position.z - at.z, far = hypot(x, z); if (far > 1.45 || g.bump > -Infinity) continue; g.bump = this.now + far * .1; g.dir = Math.atan2(x, z); }
  }
  /** `eye` is the player, measured from the middle of the patch. */
  update(time: number, eye: T.Vector3, calm: boolean): void {
    const away = time - this.seen; this.now = time;
    // Nobody is looking: up they get, and off to somebody else's spot.
    if (away > .9 && time - this.moved > 3.5) {
      this.moved = time; for (const g of this.all) { g.bump = -Infinity; g.tip.rotation.set(0, 0, 0); g.tip.position.set(0, 0, 0); }
      const order = this.all.map(g => g.spot); for (let i = order.length - 1; i > 0; i--) { const j = floor(random() * i); [order[i], order[j]] = [order[j]!, order[i]!]; } this.all.forEach((g, i) => { g.spot = order[i]!; }); this.stand(eye);
    }
    for (const g of this.all) {
      // Walking into one counts as well.
      const x = g.hold.position.x - eye.x, z = g.hold.position.z - eye.z; if (g.bump === -Infinity && abs(eye.y) < 1 && hypot(x, z) < .45) { g.bump = time; g.dir = Math.atan2(x, z); }
      const t = time - g.bump; if (!(t >= 0) || t > 2.6) continue;
      // Wobble like a skittle, go over, bounce twice and lie there.
      const rock = t < .75 ? sin(t * 17) * (.06 + .26 * t) : 0, fall = min(1, max(0, t - .75) / .42), over = 1.5 * fall * fall, rest = max(0, t - 1.17), hop = fall >= 1 ? (calm ? 0 : .16) * abs(sin(rest * 9)) * Math.exp(-rest * 4.2) : 0, most = g.flat ? .16 : 1, lean = (rock + over - hop) * most, h = g.dir - g.hold.rotation.y;
      g.tip.rotation.set(lean * cos(h), 0, -lean * sin(h), 'XYZ'); g.tip.position.y = .3 * sin(min(PI / 2, abs(lean))) * (g.flat ? .2 : .7);
    }
  }
}
