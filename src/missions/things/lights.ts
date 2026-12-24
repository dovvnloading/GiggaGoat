import * as T from 'three';
import { bell, noise, type Clay, type V3 } from '../Clay';
import { PI, TAU, abs, around, clamp, cos, damp, ink, max, min, mix, roll, rough, sin, smoothstep, type Kit, type ThingFrame, type ThingView } from './kit';

const iron = ink(0x2b2d33), ironLight = ink(0x5a5e68), rustRed = ink(0x8f4a22), copper = ink(0xc9703a), brass = ink(0xd8a640), cord = ink(0xd9c9a0);
let soft: T.DataTexture | undefined;
/** A soft round falloff, shared by every glow. */
function falloff(): T.DataTexture {
  if (soft) return soft; const n = 64, data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const d = Math.hypot(x - 31.5, y - 31.5) / 31.5, v = 255 * max(0, 1 - d) ** 2.2; data.set([v, v, v, 255], (y * n + x) * 4); }
  soft = new T.DataTexture(data, n, n); soft.magFilter = soft.minFilter = T.LinearFilter; soft.needsUpdate = true; return soft;
}
/** Light around a flame, and the pool it throws on the ground. */
class Glow {
  private readonly halo: T.Sprite; private readonly pool: T.Mesh<T.CircleGeometry, T.MeshBasicMaterial>; private readonly reach: number;
  constructor(parent: T.Object3D, colour: number, y: number, size: number, reach: number) {
    this.reach = reach; const map = falloff(); this.halo = new T.Sprite(new T.SpriteMaterial({ map, color: colour, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); this.halo.position.y = y; this.halo.scale.setScalar(size);
    this.pool = new T.Mesh(new T.CircleGeometry(1, 40), new T.MeshBasicMaterial({ map, color: colour, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, polygonOffset: true, polygonOffsetFactor: -2 })); this.pool.rotation.x = -PI / 2; this.pool.position.y = .03; this.pool.scale.setScalar(reach); parent.add(this.halo, this.pool);
  }
  set(power: number): void { this.halo.material.opacity = .36 * power; this.pool.material.opacity = .32 * power; this.halo.visible = this.pool.visible = power > .01; this.pool.scale.setScalar(this.reach * (.8 + .2 * power)); }
  dispose(): void { this.halo.material.dispose(); this.pool.material.dispose(); this.pool.geometry.dispose(); }
}
/** Once lit, a light stays lit until the whole job is over, then dims away. */
class Lit {
  power = 0; age = 0; private leaving = 0; private was = false; just = false;
  tick(f: ThingFrame): boolean {
    const on = f.state === 'done'; this.just = on && !this.was; this.was = on; if (on) { this.age = f.age; const catching = f.age < .9 ? .55 + .45 * sin(f.age * 41) * sin(f.age * 23) : 1; this.power = smoothstep(f.age, .08, .4) * catching * (1 + .06 * sin(f.time * 13) + .04 * sin(f.time * 29)); }
    if (f.over) this.leaving += f.dt; const left = 1 - clamp((this.leaving - .6) / 1.4, 0, 1); this.power *= left; return this.leaving < 2.4;
  }
  get fade(): number { return max(.01, 1 - smoothstep(this.leaving, 1.7, 2.4)); }
}
const hx = (t: number): number => sin(t) ** 3, hy = (t: number): number => (13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t)) / 16;
/** A blown-up paper heart, folded like a lantern. */
const tissue = (r: number, tint: (y: number, fold: number) => T.Color, lit: boolean) => (c: Clay): void => {
  c.surface(84, 40, (u, v, out) => { const t = u * TAU, s = v * 2 - 1, q = Math.sqrt(max(0, 1 - s * s)) ** .72, y = hy(t) * q, fold = abs(((y * 7 + 9) % 1) - .5) * 2; out.set(hx(t) * q * r * (.965 + .035 * fold), (y - .1 * (1 - q)) * r * 1.02, s * r * .56 * (.95 + .05 * fold)); },
    (_, __, p) => { const y = p.y / r, fold = abs(((y * 7 + 9) % 1) - .5) * 2; return tint(y, fold); }, lit ? 'glow' : 'cloth');
};
const wire = (r: number) => (c: Clay): void => {
  const ring: V3[] = Array.from({ length: 41 }, (_, i) => { const t = i / 40 * TAU; return [hx(t) * r * 1.015, hy(t) * r * 1.035, 0]; }); c.loft(ring, [.009, .009], [.009, .009], brass, 'brass', { rings: 100, sides: 8, side: [0, 0, 1], caps: [.01, .01] });
  c.cord([[0, .3 * r, 0], [0, .55 * r, 0], [0, .9 * r, 0]], .008, brass, 'brass'); c.turned([[0, -1.05 * r], [.022, -1.06 * r], [.03, -1.1 * r], [.02, -1.14 * r], [0, -1.15 * r]], brass, 'brass', 20);
  for (let i = 0; i < 22; i++) { const a = roll(i) * TAU, l = .018 * Math.sqrt(roll(i + 30)); c.cord([[cos(a) * l * .6, -1.13 * r, sin(a) * l * .6], [cos(a) * l * 1.3, -1.35 * r, sin(a) * l * 1.3], [cos(a) * l * 1.8, (-1.5 - .05 * roll(i + 9)) * r, sin(a) * l * 1.8]], .004, i % 3 ? ink(0xd62a4a) : ink(0xffcf5a), 'satin', { rings: 8, sides: 6 }); }
};
/** The Love Shack's paper hearts: pale until a bleat sets them glowing. */
export function heart(kit: Kit, id: number): ThingView {
  const root = new T.Group(), swing = new T.Group(), r = .4, lit = new Lit(); root.add(swing); swing.position.set(0, 2.02, -.3); const drop = new T.Group(); swing.add(drop); drop.position.y = -.84;
  kit.mesh('heart pole', c => {
    c.cord([[0, 0, 0], [.01, .7, .01], [-.01, 1.5, 0], [0, 1.98, 0], [0, 2.14, -.1], [0, 2.13, -.25], [0, 2.03, -.3]], .026, (_, __, p) => mix(ink(0x9a6a3a), ink(0x5a3820), .6 * rough(p, 7) + .6 * smoothstep(sin(p.y * 24), .93, 1)), 'bark', { rings: 70, sides: 14, bump: t => (1 - .45 * t) * (1 + .1 * smoothstep(sin(t * 50), .9, 1)) });
    around(7, (a, i) => c.place([cos(a) * .11, .035, sin(a) * .11], [roll(i), a, roll(i + 3)]).ball([0, 0, 0], [.075, .05, .06], mix(ink(0x9b958a), ink(0x6b675f), roll(i + 5)), 'stone', 14, (x, y, z) => 1 + .16 * noise(x * 3 + i, y * 3, z * 3))); c.place();
  }, root);
  kit.mesh('heart frame', c => { wire(r)(c); c.cord([[0, .82, 0], [0, .6, .002], [0, .34, 0]], .006, cord, 'canvas'); }, drop);
  const pale = kit.mesh('heart pale', tissue(r, (_, fold) => mix(ink(0xf0b9c0), ink(0xffe6e4), fold), false), drop), warm = kit.mesh('heart lit', tissue(r, (y, fold) => mix(mix(ink(0xffc25a), ink(0xff4a63), smoothstep(Math.hypot(y - .15, 0), .05, .75)), ink(0xc81e48), .35 * (1 - fold)), true), drop); warm.visible = false; const glow = new Glow(root, 0xff7a6a, 1.2, 2.5, 1.9); glow.set(0);
  return { root, update(f: ThingFrame): boolean {
    const stay = lit.tick(f), on = lit.power, t = lit.age; if (lit.just) { for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; kit.loose('heart', drop, hx(a) * r, hy(a) * r, -.1, hx(a) * 1.8, hy(a) * 1.5 + .4, -.5, { size: .15, colour: i % 2 ? 0xff5d8f : 0xff9db8, life: 1.3, gravity: .3, drag: 1.6 }); } }
    const lively = f.state === 'done' ? .35 * Math.exp(-t * .9) + .06 : .02; swing.rotation.set(lively * sin(f.time * 3.1 + id), 0, lively * .8 * sin(f.time * 2.3 + id * 2)); const swell = f.state === 'done' ? 1 + .1 * smoothstep(t, 0, .3) + .12 * Math.exp(-t * 3) * sin(t * 18) + .012 * sin(f.time * 2.2 + id) : .93; drop.scale.set(swell, swell, swell * (f.state === 'done' ? 1.06 : .72)); warm.visible = on > .3; pale.visible = !warm.visible; glow.set(on); root.scale.setScalar(lit.fade); return stay;
  }, dispose: () => glow.dispose() };
}
/** Lux's wrought-iron lanterns: a bleat catches the wick, and it burns till the headland is done. */
export function lantern(kit: Kit, id: number): ThingView {
  const root = new T.Group(), lamp = new T.Group(), lit = new Lit(), y = 1.02; root.add(lamp); lamp.position.y = y;
  const metal = (p: T.Vector3): T.Color => mix(mix(iron, ironLight, .5 * rough(p, 14)), rustRed, .75 * smoothstep(rough(p, 7, 3), .52, .72));
  kit.mesh('lantern post', c => {
    c.turned([[0, 0], [.2, 0], [.21, .03], [.17, .055], [.09, .075], [.055, .12], [.036, .2], [.03, .5], [.045, .52], [.045, .56], [.03, .58], [.028, .92], [.05, .96], [.09, .985], [.1, 1.01], [0, 1.012]], (_, __, p) => metal(p), 'iron', 36);
    for (let i = 0; i < 4; i++) { const a = i * PI / 2 + .4, at = (r: number, h: number): V3 => [cos(a) * r, h, sin(a) * r]; c.cord([at(.03, .62), at(.13, .66), at(.18, .76), at(.13, .84), at(.075, .8), at(.09, .75), at(.115, .765)], .011, (_, __, p) => metal(p), 'iron', { rings: 34, sides: 9, bump: t => 1.2 - .5 * t }); }
  }, root);
  kit.mesh('lantern cage', c => {
    const streak = (p: T.Vector3): T.Color => mix(metal(p), ink(0xb9b2a4), .5 * smoothstep(noise(Math.atan2(p.z, p.x) * 9, p.y * 2, 5), .55, .8));
    c.turned([[0, 0], [.17, 0], [.18, .02], [.17, .04], [.15, .05], [0, .052]], (_, __, p) => metal(p), 'iron', 44); c.turned([[.2, .43], [.215, .435], [.21, .455], [.15, .5], [.09, .56], [.06, .6], [.055, .635], [.08, .645], [.08, .66], [.045, .69], [0, .7]], (_, __, p) => streak(p), 'iron', 48);
    around(6, a => c.cord([[cos(a) * .152, .04, sin(a) * .152], [cos(a) * .172, .24, sin(a) * .172], [cos(a) * .165, .44, sin(a) * .165]], .01, (_, __, p) => metal(p), 'iron', { rings: 12, sides: 8 })); for (const h of [.15, .33]) c.surface(48, 8, (u, v, out) => { const a = u * TAU, b = v * TAU; out.set(cos(a) * (.17 + .007 * cos(b)), h + .007 * sin(b), sin(a) * (.17 + .007 * cos(b))); }, (_, __, p) => metal(p), 'iron');
    c.surface(36, 8, (u, v, out) => { const a = u * PI, b = v * TAU; out.set(cos(a) * (.085 + .009 * cos(b)), .69 + sin(a) * (.1 + .009 * cos(b)), .009 * sin(b)); }, (_, __, p) => metal(p), 'iron'); c.turned([[0, .05], [.075, .05], [.085, .08], [.07, .115], [.03, .13], [.028, .15], [0, .15]], brass, 'brass', 32); c.cord([[0, .14, 0], [.004, .17, 0], [.012, .188, 0]], .009, ink(0x1c1714), 'cloth');
  }, lamp);
  kit.glass('lantern glass', 0xe8f2ea, .12, c => c.surface(56, 16, (u, v, out) => { const a = u * TAU, r = .148 + .018 * sin(v * PI) + .004 * noise(cos(a) * 5, v * 7, sin(a) * 5); out.set(cos(a) * r, .05 + v * .385, sin(a) * r); }, (_, v) => mix(ink(0xffffff), ink(0x2b2622), .8 * smoothstep(v, .72, 1)), 'gloss', true), lamp);
  const flame = kit.mesh('flame', c => { c.surface(24, 22, (u, v, out) => { const a = u * TAU, r = .046 * sin(v ** .62 * PI) ** 1.1; out.set(cos(a) * r, v * .2, sin(a) * r); }, (_, v) => mix(mix(ink(0x4f7aff), ink(0xffb52e), smoothstep(v, 0, .2)), ink(0xfff1b0), bell(v - .38, .2)), 'glow'); }, lamp); flame.position.y = .178; flame.castShadow = false; const glow = new Glow(root, 0xffa23a, y + .28, 2.5, 2.8); glow.set(0);
  const moths = [0, 1, 2].map(i => { const g = new T.Group(); root.add(g); const wings = [-1, 1].map(s => { const w = kit.mesh('moth wing', c => c.surface(10, 8, (u, v, out) => { const a = u * PI * .9 - .2; out.set(v * .045 * (1 + .25 * cos(a * 2)) * cos(a * .8), 0, v * .04 * sin(a) - .01); }, (u, v) => mix(ink(0xd8c8a8), ink(0x7a6448), smoothstep(sin(v * 14 + u * 5), .1, .7)), 'petal', true), g); w.scale.x = s; w.castShadow = false; return w; }); return { g, wings, p: i * 2.1 + id }; });
  return { root, update(f: ThingFrame): boolean {
    const stay = lit.tick(f), on = lit.power; flame.visible = on > .04; flame.scale.set(.7 + .35 * on, (.55 + .5 * on) * (1 + .1 * sin(f.time * 17 + id)), .7 + .35 * on); flame.rotation.set(.07 * sin(f.time * 9), f.time, .08 * sin(f.time * 7 + id)); glow.set(on); lamp.rotation.z = f.state === 'done' ? .07 * Math.exp(-f.age * 1.4) * sin(f.age * 13) : 0;
    if (lit.just) for (let i = 0; i < 10; i++) kit.loose('glint', lamp, 0, .25, 0, (Math.random() - .5) * 1.6, 1 + Math.random(), (Math.random() - .5) * 1.6, { size: .07, colour: 0xffb84a, life: .7, gravity: 2, twinkle: 9 });
    moths.forEach(({ g, wings, p }, i) => { const here = smoothstep(lit.age, 1.6 + i * .8, 2.8 + i * .8) * min(1, on * 2), a = f.time * (1.5 + .4 * i) + p, r = .34 + .12 * sin(f.time * 2.3 + p) + 1.4 * (1 - here); g.visible = here > .02; g.position.set(cos(a) * r, y + .3 + .16 * sin(f.time * 3.1 + p), sin(a) * r); g.rotation.set(.3, -a, 0); wings.forEach((w, s) => { w.rotation.z = (s ? 1 : -1) * (.2 + .9 * sin(f.time * 34 + p)); }); }); root.scale.setScalar(lit.fade); return stay;
  }, dispose: () => glow.dispose() };
}

const tripod = (c: Clay, high: number, spread: number, tint: (p: T.Vector3) => T.Color): void => { around(3, a => { c.cord([[0, high, 0], [cos(a) * spread * .5, high * .5, sin(a) * spread * .5], [cos(a) * spread, .015, sin(a) * spread]], .017, (_, __, p) => tint(p), 'steel', { rings: 12, sides: 10 }); c.ball([cos(a) * spread, .02, sin(a) * spread], [.03, .022, .03], ink(0x1e2024), 'rubber', 14); }); c.turned([[0, high - .06], [.045, high - .05], [.05, high], [.045, high + .04], [0, high + .045]], (_, __, p) => tint(p), 'steel', 28); };
const steel = ink(0xb9c0ca), steelDark = ink(0x6a707c);
/** A jagged spark between two points that never looks the same twice. */
class Arc {
  private readonly bits: T.Mesh[]; private next = 0; private readonly a = new T.Vector3(); private readonly b = new T.Vector3(); private readonly up = new T.Vector3(0, 1, 0);
  constructor(kit: Kit, parent: T.Object3D, private readonly from: T.Vector3, private readonly to: T.Vector3) { this.bits = Array.from({ length: 7 }, () => { const m = kit.mesh('arc', c => c.ball([0, .5, 0], [.5, .56, .5], ink(0xd4f2ff), 'glow', 8), parent); m.castShadow = false; return m; }); }
  tick(time: number, on: boolean): void {
    const show = on && sin(time * 7) + sin(time * 11.3) > .2; for (const m of this.bits) m.visible = show; if (!show || time < this.next && time > this.next - 1) return; this.next = time + .055; this.a.copy(this.from);
    this.bits.forEach((m, i) => { const t = (i + 1) / this.bits.length, wild = .2 * sin(t * PI) * this.from.distanceTo(this.to); this.b.lerpVectors(this.from, this.to, t); this.b.x += (Math.random() - .5) * wild; this.b.y += (Math.random() - .3) * wild; this.b.z += (Math.random() - .5) * wild; m.position.copy(this.a); this.b.sub(this.a); const l = this.b.length(); m.quaternion.setFromUnitVectors(this.up, this.b.normalize()); m.scale.set(.018, l, .018); this.a.addScaledVector(this.b, l); });
  }
}
/** One of Matt's home-made aerials. A bleat charges it, and it stays charged. */
export function antenna(kit: Kit, id: number): ThingView {
  const root = new T.Group(), mast = new T.Group(), dish = new T.Group(), lit = new Lit(); root.add(mast); mast.add(dish); dish.position.y = 1.62; const worn = (p: T.Vector3): T.Color => mix(mix(steel, steelDark, .5 * rough(p, 12)), rustRed, .6 * smoothstep(rough(p, 9, 2), .58, .75));
  kit.mesh('aerial', c => {
    tripod(c, .62, .46, worn); c.cord([[0, .6, 0], [0, 1.1, 0], [0, 1.62, 0]], .026, (_, __, p) => worn(p), 'steel', { rings: 16, sides: 14 });
    c.turned([[.03, .7], [.09, .7], [.1, .715], [.1, .735], [.03, .74]], ink(0xe9e2d2), 'gloss', 32).turned([[.03, 1.06], [.09, 1.06], [.1, 1.075], [.1, 1.095], [.03, 1.1]], ink(0xe9e2d2), 'gloss', 32);
    c.loft(Array.from({ length: 73 }, (_, i): V3 => { const a = i / 72 * TAU * 9; return [cos(a) * .072, .75 + i / 72 * .3, sin(a) * .072]; }), [.012, .012], [.012, .012], copper, 'brass', { rings: 200, sides: 8, side: [0, 1, 0], caps: [.01, .01] });
    c.cord([[.06, .74, .03], [.16, .55, .1], [.12, .25, .2], [.25, .02, .26], [.42, .018, .12], [.5, .018, -.1]], .016, (_, __, p) => mix(ink(0x1f2126), ink(0xd8c25a), smoothstep(sin(p.y * 40 + p.x * 30), .75, .85)), 'rubber', { rings: 60, sides: 10 });
    c.block([-.13, .87, 0], [.12, .3, .09], .015, p => mix(ink(0x6a4a30), ink(0x3a2618), .5 + .5 * noise(p.x * 9, p.y * 2 + noise(p.x * 30, 1, 1), p.z * 60)), 'wood', { steps: 2, fill: [6, 14, 6] });
    // Its control box: an enamel plate, a dial, a red knob, and a lot of silver tape holding the lot on.
    c.block([-.13, .885, -.047], [.096, .2, .008], .004, p => mix(ink(0x4f7a6a), ink(0x35564a), .7 * rough(p, 16)), 'gloss', { steps: 2, fill: [4, 8, 1] }); for (const x of [-1, 1]) for (const y of [-1, 1]) c.ball([-.13 + x * .04, .885 + y * .09, -.052], [.0045, .0045, .003], brass, 'brass', 8);
    c.place([-.13, .93, -.051], [-PI / 2, 0, 0]).turned([[0, .002], [.027, .002], [.028, .006], [.033, .008], [.035, .002], [.035, 0]], (_, __, p) => Math.hypot(p.x, p.z) > .0275 ? brass : ink(0xf6ecd0), 'gloss', 28, 2).place(); c.block([-.124, .936, -.055], [.004, .026, .002], .001, ink(0xc8202a), 'gloss', { steps: 1, bend: p => { p.x += (p.y - .925) * .6; } });
    c.place([-.13, .845, -.051], [-PI / 2, 0, 0]).turned([[0, .022], [.012, .021], [.015, .014], [.015, 0]], ink(0xc8202a), 'plastic', 20, 3).place(); const silver = (p: T.Vector3): T.Color => mix(ink(0xc4c9cf), ink(0x868d96), .8 * abs(noise(p.x * 40, p.y * 60, p.z * 40) - .5) * 2);
    for (const [y, tilt] of [[.755, .05], [.79, -.09], [1.0, .04]] as const) c.surface(40, 6, (u, v, out) => { const a = u * TAU, q = 1 / (abs(cos(a)) ** 6 + abs(sin(a)) ** 6) ** (1 / 6), x = cos(a) * q * .104, z = sin(a) * q * .05; out.set(-.09 + x, y + (v - .5) * .034 + tilt * (x + z) + .002 * sin(a * 9), z); }, (_, __, p) => silver(p), 'satin');
    for (const [y, r] of [[.42, .027], [.3, .025]] as const) c.place([.128, y, .155], [.35, 0, .2]).surface(18, 5, (u, v, out) => { const a = u * TAU; out.set(cos(a) * r * (1 + .05 * sin(a * 5)), (v - .5) * .06, sin(a) * r); }, (_, __, p) => silver(p), 'satin').place();
  }, mast);
  const valves = [0, 1].map(i => { const g = new T.Group(); g.position.set(-.13, 1.03, -.022 + i * .06 - .008); mast.add(g); g.scale.setScalar(.9); const wireOn = kit.mesh('filament', c => c.loft(Array.from({ length: 25 }, (_, j): V3 => { const a = j / 24 * TAU * 3; return [cos(a) * .012, .03 + j / 24 * .06, sin(a) * .012]; }), [.004, .004], [.004, .004], ink(0xff9a3a), 'glow', { rings: 60, sides: 6, side: [0, 1, 0] }), g); kit.mesh('valve base', c => c.turned([[0, 0], [.028, 0], [.03, .02], [.024, .028], [0, .03]], brass, 'brass', 20), g); kit.glass('valve', 0xffffff, .1, c => c.turned([[.024, .02], [.031, .05], [.031, .09], [.018, .125], [.006, .135], [0, .14]], ink(0xffffff), 'gloss', 24), g); return wireOn; });
  kit.mesh('dish', c => {
    const at = (a: number, r: number): V3 => [cos(a) * r, sin(a) * r, -.62 * r * r]; around(16, a => c.cord([at(a, .03), at(a, .25), at(a, .47)], .0065, (_, __, p) => worn(p), 'steel', { rings: 14, sides: 7 }));
    for (const [r, w] of [[.12, .004], [.19, .004], [.26, .005], [.33, .004], [.4, .005], [.47, .014]] as const) c.surface(52, 6, (u, v, out) => { const a = u * TAU, b = v * TAU, q = r + w * cos(b); out.set(cos(a) * q, sin(a) * q, -.62 * r * r + w * sin(b)); }, (_, __, p) => worn(p), 'steel');
    around(3, a => c.cord([at(a + .5, .44), [cos(a + .5) * .2, sin(a + .5) * .2, -.3], [0, 0, -.42]], .008, (_, __, p) => worn(p), 'steel', { rings: 12, sides: 8 })); c.ball([0, 0, -.43], [.034, .034, .05], copper, 'brass', 20); c.turned([[0, -.03], [.05, -.03], [.05, .03], [0, .03]], steelDark, 'steel', 24);
  }, dish);
  const mesh = kit.glass('dish mesh', 0xc8d2dc, .16, c => c.surface(48, 10, (u, v, out) => { const a = u * TAU, r = .03 + .44 * v; out.set(cos(a) * r, sin(a) * r, -.62 * r * r); }, () => steel, 'steel', true), dish); mesh.castShadow = false; dish.rotation.x = .5; dish.rotation.order = 'YXZ';
  const arcs = [new Arc(kit, dish, new T.Vector3(0, 0, -.46), new T.Vector3(.33, .33, -.14)), new Arc(kit, mast, new T.Vector3(.08, 1.05, 0), new T.Vector3(.1, .74, 0))], glow = new Glow(root, 0x7ad4ff, 1.2, 2, 1.4); glow.set(0); let turn = roll(id) * TAU, spin = 0;
  return { root, update(f: ThingFrame): boolean {
    const stay = lit.tick(f), on = lit.power, hot = f.state === 'done' && on > .2; spin = damp(spin, hot ? 1.5 : 0, 1.5, f.dt); turn += spin * f.dt; dish.rotation.set(.5 + (hot ? .08 * sin(f.time * 1.3) : -.75), turn, 0); for (const v of valves) v.visible = hot; arcs[0]!.tick(f.time, hot); arcs[1]!.tick(f.time + .37, hot); glow.set(.55 * on); mast.position.x = hot ? .004 * sin(f.time * 90) : 0; root.scale.setScalar(lit.fade);
    if (lit.just) for (let i = 0; i < 18; i++) kit.loose('glint', dish, 0, 0, -.45, (Math.random() - .5) * 3, 2.4 * Math.random(), (Math.random() - .5) * 3, { size: .07, colour: i % 2 ? 0x9fe8ff : 0xffffff, life: .7, gravity: 4, twinkle: 12 }); return stay;
  }, dispose: () => glow.dispose() };
}
/** The Recordist's field microphone. The bleat flattens its fluff, the needle hits the end, and the light goes green. */
export function microphone(kit: Kit, id: number): ThingView {
  const root = new T.Group(), head = new T.Group(), fluff = new T.Group(), lit = new Lit(); root.add(head); head.position.y = 1.32; head.add(fluff); const black = ink(0x24272d);
  kit.mesh('mic stand', c => {
    tripod(c, .56, .4, p => mix(black, steelDark, .4 * rough(p, 12))); c.cord([[0, .56, 0], [0, .9, 0], [0, 1.18, 0]], .017, steel, 'chrome', { rings: 12, sides: 14 }); c.turned([[0, .82], [.032, .82], [.034, .9], [.028, .92], [0, .92]], black, 'rubber', 24); c.cord([[-.05, 1.3, 0], [-.05, 1.2, 0], [0, 1.16, 0], [.05, 1.2, 0], [.05, 1.3, 0]], .011, black, 'plastic', { rings: 26, sides: 9 });
    c.loft(Array.from({ length: 121 }, (_, i): V3 => { const t = i / 120, a = t * TAU * 11, x = .05 + .3 * sin(t * PI) * .7, y = 1.12 - 1.02 * t; return [x * .6 + cos(a) * .028, y, .08 + .12 * t + sin(a) * .028]; }), [.008, .008], [.008, .008], black, 'rubber', { rings: 260, sides: 7, side: [0, 1, 0], caps: [.01, .01] });
    c.place([.02, .12, .2], [-.25, .1, 0]).block([0, 0, 0], [.34, .2, .13], .02, p => mix(ink(0x3f4650), ink(0x2a2e35), .5 * rough(p, 10)), 'plastic', { steps: 3 }); for (let i = 0; i < 3; i++) c.place([-.1 + i * .07 + .02, .235, .19], [-.25, .1, 0]).turned([[0, 0], [.018, 0], [.017, .022], [0, .024]], i === 1 ? ink(0xd8a640) : steel, 'chrome', 18); c.place();
  }, root);
  const panel = new T.Group(); panel.position.set(.02, .12, .2); panel.rotation.set(-.25, .1, 0); root.add(panel); const bars = Array.from({ length: 9 }, (_, i) => { const m = kit.mesh('level ' + (i > 6 ? 'hot' : i > 4 ? 'warm' : 'cool'), c => c.block([0, .055, 0], [.02, .11, .008], .003, ink(i > 6 ? 0xff5a4a : i > 4 ? 0xffd34d : 0x5ae07a), 'glow', { steps: 1 }), panel); m.position.set(-.12 + i * .03, -.075, -.068); m.castShadow = false; return m; });
  const red = kit.mesh('mic red', c => c.ball([0, 0, 0], [.02, .02, .014], ink(0xff3a2e), 'glow', 14), head), green = kit.mesh('mic green', c => c.ball([0, 0, 0], [.024, .024, .016], ink(0x4dff7a), 'glow', 14), head); for (const m of [red, green]) { m.position.set(0, -.105, -.08); m.castShadow = false; }
  kit.mesh('mic body', c => c.cord([[0, 0, .3], [0, 0, .4], [0, 0, .48]], .034, black, 'plastic', { rings: 10, sides: 18 }), head);
  kit.mesh('wind cover', c => {
    const grey = ink(0x8f9299), pale = ink(0xd9dbe0), deep = ink(0x4d5057); c.ball([0, 0, .02], [.115, .115, .3], deep, 'wool', 26); const at = new T.Vector3(), n = new T.Vector3();
    for (let i = 0; i < 1050; i++) { const z = 1 - 2 * (i + .5) / 1050, a = i * 2.39996, r = Math.sqrt(1 - z * z); n.set(cos(a) * r, sin(a) * r, z); at.set(n.x * .112, n.y * .112, .02 + n.z * .295); n.set(n.x, n.y - .25, n.z * .35 + .5).normalize(); const l = .055 + .05 * roll(i), tone = mix(mix(deep, grey, roll(i + 3)), pale, .5 * roll(i + 8)); c.placeOn(at, n, roll(i + 1) * TAU).surface(2, 3, (u, v, out) => { const s = u * 2 - 1; out.set(s * .0115 * (1 - v ** 2), v * l, .012 * v * v + .003 * abs(s)); }, (_, v) => mix(deep, tone, .25 + .75 * v), 'wool', true); } c.place();
  }, fluff); const glow = new Glow(root, 0x6dff9a, 1.25, .8, .7); glow.set(0);
  return { root, update(f: ThingFrame): boolean {
    const stay = lit.tick(f), hit = f.state === 'done', t = f.age, blast = hit ? Math.exp(-t * 1.8) : 0, breeze = .02 * sin(f.time * 2.3 + id); green.visible = lit.power > .2; red.visible = !hit && sin(f.time * 5) > -.2; glow.set(.35 * lit.power * (green.visible ? 1 : 0)); fluff.scale.set(1 - .16 * blast + breeze, 1 - .16 * blast - breeze, 1 + .3 * blast); fluff.position.z = .09 * blast; fluff.rotation.set(blast * .06 * sin(t * 48), 0, .05 * sin(f.time * 1.9 + id)); head.rotation.x = -.5 * blast * sin(min(1, t * 3) * PI) + .06 * blast * sin(t * 40);
    bars.forEach((b, i) => { const idle = .12 + .1 * abs(sin(f.time * (3 + i * .7) + i)); b.scale.y = max(.06, min(1.1, idle + (hit ? .95 * Math.exp(-t * .8) * (.75 + .25 * sin(t * 22 + i)) + .16 : 0))); }); root.scale.setScalar(lit.fade); return stay;
  }, dispose: () => glow.dispose() };
}
