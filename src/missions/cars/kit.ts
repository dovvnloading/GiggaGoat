import * as T from 'three';
import { WHEELS } from '../../character/RomanDriver';
import type { Craft } from '../../core/IslandTravel';
import type { RideModel } from '../../core/MidwayModels';
import { MIDWAY, type MidwayDrive } from '../../core/MidwayRides';
import type { CarId } from '../catalogue';
import type { LampSpot } from './Headlights';
import { Clay, noise, type V3 } from '../Clay';
import { glassMaterial, livingMaterial, type Finish } from '../finish';

export const TAU = Math.PI * 2;
export const ink = (hex: number): T.Color => new T.Color(hex);
export const IVORY = ink(0xffedc9), CHROME = ink(0xffffff), DARK = ink(0x17131f), TYRE = ink(0x1d1c20), BRASS = ink(0xe8b24a), STEEL = ink(0xaab1ba), IRON = ink(0x3a4048), GOLD = ink(0xffc62e);
export const mix = (a: T.Color, b: T.Color, t: number): T.Color => blend.copy(a).lerp(b, T.MathUtils.clamp(t, 0, 1));
const blend = new T.Color();
const power = (v: number, c: number): number => Math.sign(v) * Math.abs(v) ** c;
const { clamp, smoothstep, lerp } = T.MathUtils;

/** What a moving part gets to know every frame. */
export interface Moment { drive: MidwayDrive; craft: Craft; time: number; dt: number; on: boolean; /** −1 left to 1 right, eased the way Roman's hands are. */ steer: number; braking: boolean; /** Gathering speed from a near standstill. */ pulling: boolean }

export type Stuff = 'living' | 'clear' | 'tinted' | 'light';
let shared: Record<Stuff, T.Material> | undefined;
const materials = (): NonNullable<typeof shared> => shared ??= { living: livingMaterial(), clear: glassMaterial(0xdff3ff, .1), tinted: glassMaterial(0x8fdcff, .22), light: new T.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }) };

/** One car: a still body, its glass, and whatever moves. Forward is −Z and the ground is y = 0. */
export class CarBuild {
  readonly rig = new T.Group();
  /** Everything carried on the springs. Wheels and axles hang from the rig instead. */
  readonly chassis = new T.Group();
  readonly lamps: LampSpot[] = [];
  readonly body = new Clay();
  readonly glass = new Clay();
  private readonly motions: ((m: Moment) => void)[] = [];
  private panes = false;
  constructor(readonly name: CarId, private readonly spring = 1) { this.rig.name = name; this.rig.add(this.chassis); }

  mesh(clay: Clay, kind: Stuff | T.Material = 'living'): T.Mesh {
    const mesh = new T.Mesh(clay.geometry(), typeof kind === 'string' ? materials()[kind] : kind);
    mesh.castShadow = kind === 'living'; mesh.receiveShadow = kind === 'living';
    return mesh;
  }
  every(f: (m: Moment) => void): void { this.motions.push(f); }
  /** A part with a life of its own, modelled round its own origin. */
  moving(clay: Clay, at: V3, f: (mesh: T.Mesh, m: Moment) => void, kind: Stuff | T.Material = 'living', on: T.Object3D = this.chassis): T.Mesh {
    const mesh = this.mesh(clay, kind);
    mesh.position.set(...at); on.add(mesh);
    this.motions.push(m => f(mesh, m));
    return mesh;
  }
  /** Mark the glass as used and hand it over. */
  pane(): Clay { this.panes = true; return this.glass; }

  /** How far a wheel has moved up against the body right now. */
  travel(m: Moment, i: number, amount: number): number { return m.on ? amount * (clamp(-m.craft.vertical * .09, -1, .8) + .22 * Math.sin(m.time * 11 + i * 2.1) * Math.min(1, Math.abs(m.craft.speed) / 12)) : 0; }
  /** Four or so wheels cut from one model. The front pair steers. `bounce` moves them against the body. */
  wheels(at: readonly V3[], r: number, model: Clay, bounce = 0, still?: Clay, lock = .42): T.Group[] {
    const first = this.mesh(model), rest = still && this.mesh(still);
    return at.map((p, i) => {
      const hub = new T.Group(), mesh = i ? first.clone() : first;
      hub.rotation.order = 'YXZ'; hub.position.set(...p); mesh.rotation.set(0, p[0] < 0 ? Math.PI : 0, 0);
      hub.add(mesh); this.rig.add(hub);
      // The squashed foot of a soft tyre stays on the ground while the rest goes round.
      const foot = rest && new T.Group(); if (foot) { foot.position.set(...p); foot.add(rest.clone()); this.rig.add(foot); }
      this.motions.push(m => {
        if (!m.on) { hub.position.y = p[1]; hub.rotation.y = 0; if (foot) { foot.position.y = p[1]; foot.rotation.y = 0; } return; }
        hub.rotation.x = -m.drive.wheel / r;
        if (p[2] < 0) hub.rotation.y = -m.steer * lock;
        hub.position.y = p[1] + this.travel(m, i, bounce);
        if (foot) { foot.position.y = hub.position.y; foot.rotation.y = hub.rotation.y; }
      });
      return hub;
    });
  }
  /** The wheel Roman holds. It turns exactly as far as his hands do. */
  steering(car: 'hotrod' | 'banana' | 'icecream' | 'monster' | 'saucer' | 'limo', dash: V3, rim: T.Color, hub: (c: Clay, r: number) => void, finish: Finish = 'plastic'): void {
    const { at, r, tilt } = WHEELS[car], c = new Clay(), wire = r * .105;
    // Finger bumps on the underside of the rim.
    c.surface(64, 12, (u, v, out) => { const a = u * TAU, b = v * TAU, w = wire * (1 + .07 * Math.cos(a * 32) * Math.max(0, -Math.cos(b))), d = r + Math.cos(b) * w; out.set(Math.cos(a) * d, Math.sin(a) * d, Math.sin(b) * w); }, () => rim, finish);
    for (let i = 0; i < 3; i++) {
      const a = i * TAU / 3 + Math.PI / 2 + Math.PI, x = Math.cos(a), y = Math.sin(a);
      c.loft([[x * r * .12, y * r * .12, -.012], [x * r * .55, y * r * .55, -.014], [x * r * .98, y * r * .98, 0]], [r * .11, r * .075, r * .1], [.006, .005, .006], CHROME, 'chrome', { rings: 10, sides: 10, side: [-y, x, 0] });
    }
    hub(c, r);
    this.moving(c, at, (m, { steer, on }) => { m.rotation.set(tilt, 0, on ? -steer * .62 : 0); }).rotation.set(tilt, 0, 0);
    // The column runs back down the wheel's own axis and into the dashboard.
    const down = (l: number): V3 => [at[0], at[1] + Math.sin(tilt) * l, at[2] - Math.cos(tilt) * l];
    this.body.place().cord([down(.02), down(.14), dash], .024, CHROME, 'chrome', { rings: 8 }).cord([down(.07), down(.16)], .034, DARK, 'plastic', { rings: 5 });
  }
  brake(clay: Clay): void { this.moving(clay, [0, 0, 0], (mesh, m) => { mesh.visible = m.on && m.braking; }).visible = false; }

  finish(): RideModel {
    if (this.panes) this.chassis.add(this.mesh(this.glass, 'clear'));
    this.chassis.add(this.mesh(this.body));
    const moment: Moment = { drive: undefined!, craft: undefined!, time: 0, dt: 0, on: false, steer: 0, braking: false, pulling: false };
    let pace = 0, dip = 0, dipping = 0, roll = 0, rolling = 0, lift = 0, sinking = 0; const seat = MIDWAY[this.name].seat, { chassis, spring } = this;
    return { rig: this.rig, lamps: this.lamps, move: (drive, craft, time, on) => {
      const dt = clamp(time - moment.time, 0, .1); let pull = 0;
      if (dt > 0) { const slow = (pace - Math.abs(craft.speed)) / dt; pull = on ? clamp(-slow, -26, 14) : 0; pace = Math.abs(craft.speed); moment.braking = slow > 5 || craft.speed < -.4; moment.pulling = slow < -1.5 && pace < 9; }
      Object.assign(moment, { drive, craft, time, dt, on, steer: on ? drive.steer : 0 });
      // The body sits on springs: nose down under the brakes, tail down pulling away, outward in a corner, and a shiver over the bumps.
      const go = on ? Math.min(1, Math.abs(craft.speed) / 14) : 0, want = spring * pull * .0021, side = spring * moment.steer * go * .034;
      for (let left = dt; left > 0; left -= 1 / 60) { const h = Math.min(left, 1 / 60); dipping += ((want - dip) * 130 - dipping * 12) * h; dip += dipping * h; rolling += ((side - roll) * 130 - rolling * 12) * h; roll += rolling * h; }
      const shiver = spring * go * .006 * (Math.sin(time * 17) + .6 * Math.sin(time * 27.3)), idle = on ? (1 - go) * spring * .0025 * Math.sin(time * 46) : 0;
      // Parking takes the air cushion away at once, so the body comes down through what was left of it.
      const now = craft.lift ?? 0; if (!on && lift > .05 && now === 0) sinking = lift; lift = now; sinking = on ? 0 : Math.max(0, sinking - dt * (.12 + sinking * 1.6));
      // Everything turns about the seat, so Roman's hands stay on the wheel.
      chassis.rotation.set(dip, 0, roll + idle); chassis.position.set(seat * Math.sin(roll + idle), seat * (1 - Math.cos(dip)) + shiver + sinking, -seat * Math.sin(dip));
      for (const f of this.motions) f(moment);
    } };
  }
}

export type Station = readonly [z: number, half: number, low: number, high: number];
export interface ShellOptions { corner?: number | readonly [upper: number, lower: number]; caps?: readonly [number, number]; /** Colour inside the wheel arches. */ lining?: T.Color; /** Multiplies the section, for ridges. */ swell?: (z: number, a: number) => number; /** Wheel arches: centre z, centre y, radius, how far in the body goes. */ arches?: readonly (readonly [number, number, number, number])[] }
/** Coachwork swept from nose to tail. The same shape places the panels, the paint on them, the lining and the trim. */
export class Shell {
  private readonly corner: readonly [number, number];
  private readonly caps: readonly [number, number];
  private readonly slopes: number[][];
  private readonly swell: ShellOptions['swell'];
  private readonly lining: T.Color;
  private readonly arches: NonNullable<ShellOptions['arches']>;
  constructor(readonly stations: readonly Station[], { corner = .5, caps = [.08, .08], arches = [], swell, lining = DARK }: ShellOptions = {}) {
    this.corner = typeof corner === 'number' ? [corner, corner] : corner; this.caps = caps; this.arches = arches; this.swell = swell; this.lining = lining;
    const n = stations.length, rise = (i: number, k: number): number => (stations[i + 1]![k]! - stations[i]![k]!) / (stations[i + 1]![0] - stations[i]![0]);
    // Never overshoot between two stations, or a thin edge folds through itself.
    this.slopes = stations.map((_, i) => [0, 1, 2, 3].map(k => { if (!k) return 0; const a = i ? rise(i - 1, k) : rise(0, k), b = i < n - 1 ? rise(i, k) : a; return a * b <= 0 ? 0 : 2 * a * b / (a + b); }));
  }
  get from(): number { return this.stations[0]![0]; }
  get to(): number { return this.stations.at(-1)![0]; }
  section(z: number): readonly [half: number, low: number, high: number] {
    const s = this.stations; let i = 0;
    while (i < s.length - 2 && z > s[i + 1]![0]) i++;
    const a = s[i]!, b = s[i + 1]!, h = b[0] - a[0], t = clamp((z - a[0]) / h, 0, 1), u = t * t, w = u * t;
    const f = (k: 1 | 2 | 3): number => (2 * w - 3 * u + 1) * a[k] + (w - 2 * u + t) * h * this.slopes[i]![k]! + (3 * u - 2 * w) * b[k] + (w - u) * h * this.slopes[i + 1]![k]!;
    return [f(1), f(2), f(3)];
  }
  private raw(z: number, a: number, out: T.Vector3): T.Vector3 {
    const [half, low, high] = this.section(z), [front, back] = this.caps, mid = (low + high) / 2, sin = Math.sin(a), c = this.corner[sin > 0 ? 0 : 1];
    const end = (d: number, size: number): number => d < size ? Math.sqrt(Math.max(0, 1 - (1 - d / size) ** 2)) : 1, r = end(z - this.from, front) * end(this.to - z, back) * (this.swell?.(z, a) ?? 1);
    return out.set(half * power(Math.cos(a), c) * r, mid + (high - low) / 2 * power(sin, c) * r, z);
  }
  /** A point on the skin, `lift` metres off it. Angle 0 is the right flank and a quarter turn is the top. */
  point(z: number, a: number, out: T.Vector3, lift = 0): T.Vector3 {
    this.raw(z, a, out);
    if (lift) {
      const e = .004, p = this.raw(z, a + e, new T.Vector3()).sub(this.raw(z, a - e, new T.Vector3())), q = this.raw(Math.min(this.to, z + e), a, new T.Vector3()).sub(this.raw(Math.max(this.from, z - e), a, new T.Vector3()));
      const n = p.cross(q), [, low, high] = this.section(z); if (n.lengthSq() < 1e-16) n.set(0, 0, z < 0 ? -1 : 1);
      if (n.dot(new T.Vector3(out.x, out.y - (low + high) / 2, 0)) < 0) n.negate();
      out.addScaledVector(n.normalize(), lift);
    }
    return out;
  }
  /** The angle on side `s` that sits at height y. */
  angle(z: number, y: number, s: number): number {
    const [, low, high] = this.section(z), f = clamp((y - (low + high) / 2) / ((high - low) / 2), -1, 1), a = Math.asin(power(f, 1 / this.corner[f > 0 ? 0 : 1]));
    return s > 0 ? a : Math.PI - a;
  }
  /** Skin between two angles and two z positions. */
  skin(clay: Clay, tint: T.Color | ((at: T.Vector3) => T.Color), finish: Finish, { from = this.from, to = this.to, a = [0, TAU] as readonly [number, number], around = 48, every = .06, lift = 0, floor = -Infinity } = {}): this {
    const zs: number[] = [], [front, back] = this.caps, start = from < this.from + front, stop = to > this.to - back;
    if (start) for (let i = 0; i < 6; i++) zs.push(this.from + front * (1 - Math.cos(i / 6 * Math.PI / 2)));
    const z0 = start ? this.from + front : from, z1 = stop ? this.to - back : to, n = Math.max(1, Math.round((z1 - z0) / every));
    for (let i = 0; i <= n; i++) zs.push(lerp(z0, z1, i / n));
    if (stop) for (let i = 5; i >= 0; i--) zs.push(this.to - back * (1 - Math.cos(i / 6 * Math.PI / 2)));
    const whole = Math.abs(a[1] - a[0] - TAU) < 1e-6, last = zs.length - 1;
    const colour = (at: T.Vector3): T.Color => lift === 0 && this.arches.some(([az, ay, r, inner]) => Math.hypot(at.z - az, at.y - ay) < r - .004 && Math.abs(at.x) <= inner + .001) && at.z > this.from + front + .02 && at.z < this.to - back - .02 ? this.lining : typeof tint === 'function' ? tint(at) : tint;
    const shape = (u: number, v: number, out: T.Vector3): void => {
      this.point(zs[Math.round(v * last)]!, lerp(a[0], a[1], u), out, lift);
      if (out.y < floor) out.y = floor;
      if (lift > 0) return;
      for (const [az, ay, r, inner] of this.arches) {
        const dz = out.z - az, dy = out.y - ay, d = Math.hypot(dz, dy); if (d >= r) continue;
        // Points just inside the arch move onto its edge, so the cut is a clean curve.
        if (!lift && d > r - every * .7 && Math.abs(out.x) > this.section(out.z)[0] * .9 && Math.abs(az + dz * r / d) < this.to - .1) { const z = az + dz * r / d, y = ay + dy * r / d, [, low, high] = this.section(z); if (y > low + .02 && y < high - .02) this.point(z, this.angle(z, y, out.x), out); }
        else out.x = Math.sign(out.x) * Math.min(Math.abs(out.x), inner + lift);
      }
    };
    if (whole) clay.surface(around, last, shape, (_u, _v, at) => colour(at), finish); else this.sheet(clay, around, last, shape, colour, finish);
    return this;
  }
  /** An open piece of skin. It faces away from the middle of the body, however flat or hollow it is. */
  private sheet(clay: Clay, around: number, down: number, shape: (u: number, v: number, out: T.Vector3) => void, tint: (at: T.Vector3) => T.Color, finish: Finish): void {
    const p: number[] = [], index: number[] = [], at = new T.Vector3(), way = new T.Vector3(), cols = around + 1;
    for (let j = 0; j <= down; j++) for (let i = 0; i < cols; i++) { shape(i / around, j / down, at); p.push(at.x, at.y, at.z); if (j < down && i < around) { const k = j * cols + i; index.push(k, k + 1, k + cols, k + 1, k + cols + 1, k + cols); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(index); g.computeVertexNormals();
    const n = g.getAttribute('normal'); let out = 0;
    for (let i = 0; i < n.count; i++) { at.fromArray(p, i * 3); way.fromBufferAttribute(n, i); const [, low, high] = this.section(at.z); out += way.x * at.x + way.y * (at.y - (low + high) / 2); }
    if (out < 0) { for (let i = 0; i < index.length; i += 3) { const keep = index[i + 1]!; index[i + 1] = index[i + 2]!; index[i + 2] = keep; } g.setIndex(index); g.computeVertexNormals(); }
    clay.mesh(g, p => tint(p), finish);
  }
  /** Paint, stickers and mud that follow the bodywork. `shape(across −1..1, along 0..1)` gives [z, height]. */
  decal(clay: Clay, side: number, shape: (across: number, along: number) => readonly [number, number], tint: T.Color, finish: Finish, lift = .004, across = 6, along = 18): this {
    clay.surface(across, along, (u, v, out) => { const [z, y] = shape(u * 2 - 1, v); this.point(z, this.angle(z, y, side), out, lift); }, () => tint, finish, true);
    return this;
  }
  /** A ragged splat of mud, flake or bare metal lying on the skin. */
  splat(clay: Clay, side: number, z: number, y: number, r: number, tint: T.Color, finish: Finish, lift = .006, stretch = 1): this {
    const seed = z * 13 + y * 7;
    clay.surface(24, 4, (u, v, out) => {
      const a = u * TAU, d = r * v * (.62 + .75 * noise(Math.cos(a) * 1.7 + seed, Math.sin(a) * 1.7, seed) + .35 * noise(Math.cos(a) * 5, Math.sin(a) * 5 + seed, 2) - .2);
      const pz = z + Math.cos(a) * d * stretch, [, low, high] = this.section(pz); this.point(pz, this.angle(pz, clamp(y + Math.sin(a) * d, low + .01, high - .01), side), out, lift * (1 - v ** 4) + .001);
    }, () => tint, finish);
    return this;
  }
  /** Points along the skin at one height, for trim. */
  line(side: number, height: (z: number) => number, from: number, to: number, steps: number, lift = 0): V3[] {
    return Array.from({ length: steps + 1 }, (_, i) => { const z = lerp(from, to, i / steps); return this.point(z, this.angle(z, height(z), side), new T.Vector3(), lift).toArray() as V3; });
  }
  /** A flared lip round each wheel arch. */
  lips(clay: Clay, tint: T.Color, finish: Finish, wire = .03): this {
    for (const [z, y, r] of this.arches) for (const s of [-1, 1]) {
      const path: V3[] = [];
      for (let i = 0; i <= 14; i++) { const t = lerp(-.12, Math.PI + .12, i / 14), pz = z - Math.cos(t) * r, py = y + Math.sin(t) * r, [, low, high] = this.section(pz); if (pz < this.from + this.caps[0] || pz > this.to - this.caps[1] || py < low - .03) continue; path.push(this.point(pz, this.angle(pz, clamp(py, low + .02, high - .02), s), new T.Vector3(), .004).setY(py).toArray() as V3); }
      clay.cord(path, wire, tint, finish, { rings: 42, sides: 10, side: [1, 0, 0] });
    }
    return this;
  }
}

/** Rounded rubber with real tread, printed walls and a rim to match. The outside faces +x. */
export function tyre(c: Clay, r: number, wide: number, bore: number, { lugs = 26, groove = .014, band, print, bulge = 1, soft = .55, times = 2 }: { lugs?: number; groove?: number; band?: T.Color; print?: string; bulge?: number; soft?: number; times?: number } = {}): void {
  const tall = (r - bore) / 2, mid = bore + tall, across = 20, around = lugs * 4;
  c.surface(across, around, (u, v, out) => {
    const b = u * TAU, t = v * TAU, side = power(Math.cos(b), soft), top = power(Math.sin(b), .62), x = side * wide / 2 * (top > .2 ? 1 : lerp(bulge, 1, clamp((top + 1) / 1.2, 0, 1)) * (.86 + .14 * (top + 1)));
    const chevron = (((v * lugs + Math.abs(side) * .55 + (side > 0 ? .5 : 0)) % 1) + 1) % 1, cut = smoothstep(Math.abs(chevron - .5), .13, .37) * smoothstep(top, .55, .8);
    const rib = 1 - smoothstep(Math.abs(side), .05, .11), d = mid + top * tall - groove * Math.max(cut, rib * smoothstep(top, .55, .8));
    out.set(x, Math.cos(t) * d, Math.sin(t) * d);
  }, (u, _v, at) => { const d = Math.hypot(at.y, at.z), f = (d - bore) / (r - bore); void u; return band && f > .3 && f < .62 ? band : TYRE; }, 'rubber');
  if (print) for (const s of [1, -1]) for (let word = 0; word < times; word++) {
    const px = (r - bore) * .058, letters = [...print];
    letters.forEach((letter, i) => { const t = word * TAU / times + (i - (letters.length - 1) / 2) * px * 4.4 / mid; letterAt(letter, (x, y) => {
      const g = new T.PlaneGeometry(px * 1.04, px * 1.04).rotateY(Math.PI / 2 * s).translate(0, mid + y * px + tall * .1, -s * x * px);
      c.place([s * wide / 2 * 1.012, 0, 0], [-s * t, 0, 0]).mesh(g, band ? DARK : IVORY, 'matte');
    }); });
  }
  c.place();
}
/** Lay the lathe on its side, facing out along +x. */
export const outward = (c: Clay, x = 0, y = 0, z = 0): Clay => c.place([x, y, z], [0, 0, -Math.PI / 2]);

const FONT: Record<string, string> = { A: '757 55', B: '656 56', C: '744 47', D: '655 56', E: '746 47', F: '746 44', G: '745 57', H: '557 55', I: '722 27', K: '556 55', L: '444 47', M: '577 55', N: '655 55', O: '755 57', P: '757 44', R: '756 55', S: '747 17', T: '722 22', U: '555 57', V: '555 52', Y: '557 22', X: '552 55', Z: '712 47', '1': '262 27', '0': '755 57', '2': '717 47', '!': '222 02', ' ': '000 00' };
/** Three by five printed letters, centred. */
export function letterAt(letter: string, dot: (x: number, y: number) => void): void {
  const rows = (FONT[letter] ?? '000 00').replace(' ', '');
  [...rows].forEach((row, j) => { for (let i = 0; i < 3; i++) if (Number(row) >> (2 - i) & 1) dot(i - 1, 2 - j); });
}
/** Flat lettering facing −z, turned and placed as asked. */
export function words(c: Clay, text: string, at: V3, turn: V3, size: number, tint: T.Color, finish: Finish = 'gloss'): void {
  [...text].forEach((letter, i) => letterAt(letter, (x, y) => {
    c.place(at, turn).mesh(new T.PlaneGeometry(size * 1.02, size * 1.02).rotateY(Math.PI).translate(-(i - (text.length - 1) / 2) * size * 4 - x * size, y * size, 0), tint, finish);
  }));
  c.place();
}

/** Upholstery: a plump block with buttons pulled into it and creases running between them. The padded side faces −z. */
export function padded(c: Clay, at: V3, turn: V3, [w, h, d]: V3, tint: T.Color, { cols = 5, rows = 3, deep = .024, finish = 'plastic' as Finish, button = tint, round = .06, piping = tint } = {}): void {
  const spots: [number, number][] = [], gx = w * .92 / cols, gy = h * .9 / rows, dark = tint.clone().multiplyScalar(.6);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols - j % 2; i++) spots.push([(i + (j % 2) * .5 + .5 - cols / 2) * gx, (j + .5 - rows / 2) * gy]);
  // Diamonds: the creases run corner to corner between the buttons.
  const near = (v: number): number => Math.abs(v - Math.round(v)), fold = (v: number): number => (1 - smoothstep(near(v), 0, .3)) ** 2;
  const crease = (x: number, y: number): number => { const X = x / gx + cols / 2 - .5, Y = y / gy + rows / 2 - .5; return Math.max(fold(X + Y / 2), fold(X - Y / 2)); };
  const inside = (x: number, y: number): number => (1 - smoothstep(Math.abs(x), w * .38, w * .47)) * (1 - smoothstep(Math.abs(y), h * .36, h * .46));
  const pull = (x: number, y: number): number => { let s = 0; for (const [bx, by] of spots) s = Math.max(s, Math.exp(-((x - bx) ** 2 + (y - by) ** 2) / (gx * .17) ** 2)); return s; };
  const plump = d * .24, front = (x: number, y: number): number => {
    const e = Math.min(1, Math.max(0, w / 2 - Math.abs(x)) / (round * 1.3)), f = Math.min(1, Math.max(0, h / 2 - Math.abs(y)) / (round * 1.3));
    const edge = Math.sqrt(1 - (1 - e) ** 2) * Math.sqrt(1 - (1 - f) ** 2), k = inside(x, y);
    return -d / 2 + round - (round + plump * Math.cos(x / w * Math.PI) ** .5 * Math.cos(y / h * Math.PI) ** .5) * edge + deep * k * (.55 * crease(x, y) + pull(x, y));
  };
  const spread = (t: number): number => (t - .5) + .045 * Math.sin((t - .5) * TAU);
  c.place(at, turn).block([0, 0, round * .175], [w - .004, h - .004, d - round * .35], round * .65, tint, finish, { steps: 3 })
    .surface(cols * 7, rows * 7, (u, v, out) => { const x = spread(u) * w * .998, y = spread(v) * h * .998; out.set(x, y, front(x, y)); }, (_u, _v, p) => { return mix(tint, dark, inside(p.x, p.y) * (.8 * pull(p.x, p.y) + .25 * crease(p.x, p.y))).clone(); }, finish, true);
  // Backrests are fluted on the side nobody sits on.
  if (Math.abs(turn[0]) < 1) { const n = Math.round(w / .11); c.surface(n * 6, 8, (u, v, out) => { const x = (u - .5) * w * .9, y = (v - .5) * h * .86, e = Math.min(1, Math.min(u, 1 - u) * 22) * Math.min(1, Math.min(v, 1 - v) * 9); out.set(x, y, d / 2 - .004 + (.004 + .02 * Math.abs(Math.sin(u * n * Math.PI)) ** .6) * Math.sqrt(e)); }, u => mix(tint, dark, .5 * (1 - Math.abs(Math.sin(u * n * Math.PI)) ** .4)).clone(), finish, true); }
  for (const [x, y] of spots) c.ball([x, y, front(x, y) - .003], [gx * .085, gx * .085, .009], button, 'plastic', 10);
  // A row of stitches just inside the seam.
  const thread = mix(tint, IVORY, .55).clone(), sx = w / 2 - round * 1.5, sy = h / 2 - round * 1.5;
  const stitch = (x: number, y: number, long: number, tall: number): void => { const g = new T.PlaneGeometry(long, tall).rotateY(Math.PI); g.translate(x, y, front(x, y) - .0022); c.mesh(g, thread, 'matte'); };
  for (let x = -sx; x <= sx; x += .03) for (const s of [-1, 1]) stitch(x, s * sy, .019, .0055);
  for (let y = -sy; y <= sy; y += .03) for (const s of [-1, 1]) stitch(s * sx, y, .0055, .019);
  // The bead follows the seam round four proper corners.
  const ring: V3[] = [], bend = round * .75, ex = w / 2 - round * .06 - bend, ey = h / 2 - round * .06 - bend;
  for (let q = 0; q < 4; q++) { const mx = q === 0 || q === 3 ? 1 : -1, my = q < 2 ? 1 : -1; for (let k = 0; k <= 3; k++) { const t = (q + k / 3) * Math.PI / 2; ring.push([mx * ex + Math.cos(t) * bend, my * ey + Math.sin(t) * bend, -d / 2 + round * .52]); } const n = (q + 1) % 4, nx = n === 0 || n === 3 ? 1 : -1, ny = n < 2 ? 1 : -1, t = (q + 1) * Math.PI / 2; for (const f of [.12, .5, .88]) ring.push([(mx + (nx - mx) * f) * ex + Math.cos(t) * bend, (my + (ny - my) * f) * ey + Math.sin(t) * bend, -d / 2 + round * .52]); }
  ring.push([...ring[0]!]);
  c.cord(ring, .0095, piping, 'plastic', { rings: 84, sides: 6, side: [0, 0, 1], caps: [0, 0] }).place();
}

/** The family horns: ridged, curling, and on every car. */
export function horns(c: Clay, x: number, y: number, z: number, size: number): void {
  const root = ink(0x9a6a3c), tip = ink(0xfff0cf);
  for (const s of [-1, 1]) {
    c.place([s * x, y, z], [0, 0, 0], [s * size, size, size]).loft([[0, -.04, 0], [.14, .22, .02], [.38, .31, .12], [.56, .18, .06], [.55, .0, -.1]], [.09, .085, .07, .046, .006], [.09, .085, .07, .046, .006],
      t => mix(root, tip, .15 + t * 1.1).clone(), 'shell', { rings: 44, sides: 16, side: [0, 0, 1], bump: t => 1 + .055 * Math.sin(t * 78) * (1 - t) });
    c.place([s * x, y, z], [0, 0, 0], size).turned([[.125, -.05], [.12, .02], [.09, .05]], CHROME, 'chrome', 24, 3);
  }
  c.place();
}
/** Chrome bucket, silver bowl, a lit bulb and a domed lens. Faces −z. */
export function lamp(car: CarBuild, x: number, y: number, z: number, r: number, { body = car.body, tint = CHROME, finish = 'chrome' as Finish, light = ink(0xffe9a8), lens = true } = {}): void {
  body.place([x, y, z], [-Math.PI / 2, 0, 0], r).turned([[0, -1.15], [.45, -1.05], [.85, -.55], [1, 0], [1, 0], [1.07, .02], [1.07, .12], [.95, .15]], tint, finish, 32, 4)
    .turned([[.95, .12], [.7, -.22], [.3, -.42], [0, -.45]], mix(CHROME, light, .35).clone(), 'chrome', 28, 3).ball([0, -.14, 0], [.24, .3, .24], light, 'glow', 14).place();
  car.lamps.push({ x, y, z, r, tint: light });
  if (lens) car.pane().place([x, y, z], [-Math.PI / 2, 0, 0], r).turned([[.96, .12], [.8, .28], [.45, .4], [0, .45]], CHROME, 'gloss', 28, 3).place();
}
/** A dial with a chrome rim, a cream face, ticks and a needle. Faces +z, toward the driver. */
export function gauge(c: Clay, at: V3, tilt: number, r: number, needle = .8, face = IVORY): void {
  c.place(at, [Math.PI / 2 + tilt, 0, 0], r).turned([[1.12, -.3], [1.14, .08], [1.02, .16], [.94, .08]], CHROME, 'chrome', 24, 3).turned([[.96, .04], [0, .045]], face, 'gloss', 24, 1);
  for (let i = 0; i < 9; i++) { const t = -2.2 + i * .55; c.place(at, [tilt, 0, 0], r).block([Math.sin(t) * .76, Math.cos(t) * .76, .06], [.05, .05, .012], .004, DARK, 'matte', { steps: 1 }); }
  c.cord([[0, 0, .1], [Math.sin(needle) * .66, Math.cos(needle) * .66, .1]], .035, ink(0xe0322c), 'gloss', { rings: 4, sides: 6, side: [0, 0, 1] }).ball([0, 0, .1], [.12, .12, .06], DARK, 'gloss', 10).place();
}
/** Rubber-faced pedals on steel arms, set under Roman's soles. */
export function pedals(c: Clay, x: number, y: number, z: number): void {
  for (const s of [-1, 1]) c.place([s * x, y, z], [-.6, 0, 0]).block([0, 0, 0], [.1, .16, .018], .008, STEEL, 'steel', { steps: 2 }).block([0, 0, .012], [.085, .145, .014], .006, TYRE, 'rubber', { steps: 2 }).place().cord([[s * x, y + .02, z - .01], [s * x, y + .1, z - .1], [s * x, y + .22, z - .13]], .012, STEEL, 'steel', { rings: 8, sides: 8 });
}
/** A glowing tongue of fire that points back along +z. Its layers add up to a white-hot middle, so draw it with 'light'. */
export function flameTongue(): Clay {
  const c = new Clay();
  for (const [hex, k, wide] of [[0xc02806, 1, 1], [0xb85208, .8, .74], [0x9a7418, .6, .5], [0x6a6a50, .4, .3]] as const) c.loft([[0, 0, 0], [0, .01, .2 * k], [.01, .03, .62 * k]], [.07, .125 * wide, .004], [.07, .125 * wide, .004], t => ink(hex).multiplyScalar(1 - t * .75), 'matte', { rings: 16, sides: 16, bump: (t, a) => 1 + .2 * Math.sin(a * 3 + t * 11) * t });
  return c;
}

/** A knobbly ball of ice cream with a ragged skirt where it was pressed down. */
export function scoop(c: Clay, at: V3, r: number, tint: T.Color, chips?: T.Color, fine = 1): void {
  const deep = tint.clone().multiplyScalar(.8), seed = at[0] * 7 + at[2] * 3;
  c.place(at).surface(32 * fine, 20 * fine, (u, v, out) => {
    const a = u * TAU, b = v * Math.PI, y = Math.cos(b), skirt = Math.exp(-((y + .62) ** 2) / .022), n = noise(Math.cos(a) * 3.2 + seed, y * 3.2, Math.sin(a) * 3.2);
    const q = 1 + .05 * (n - .5) + skirt * (.1 + .09 * noise(Math.cos(a) * 5 + seed, 1, Math.sin(a) * 5)) + .012 * Math.sin(y * 26 + n * 5);
    out.set(Math.sin(b) * Math.cos(a) * r * q, Math.max(-.72, y) * r * (y < -.6 ? 1 : .97), Math.sin(b) * Math.sin(a) * r * q);
  }, (_u, _v, p) => mix(tint, deep, .9 * noise(p.x * 9 + seed, p.y * 9, p.z * 9)).clone(), 'icing');
  if (chips) for (let i = 0; i < 26; i++) { const y = 1 - (i + .5) / 20, t = i * 2.4 + seed, d = Math.sqrt(Math.max(0, 1 - y * y)); if (y > -.4) c.ball([Math.cos(t) * d * r * 1.0, y * r * .97, Math.sin(t) * d * r * 1.0], [r * .05, r * .035, r * .06], chips, 'gloss', 6); }
  c.place();
}
/** Sauce poured over a scoop. It runs down in tongues of different lengths and is thick at the lip. */
export function sauce(c: Clay, at: V3, r: number, tint: T.Color, reach = .9, runs = 7): void {
  const edge = (a: number): number => reach * (.72 + .28 * Math.max(-.4, Math.sin(a * runs + at[0] * 9)) * (1 + .5 * Math.sin(a * 3 + 1)));
  c.place(at).surface(56, 10, (u, v, out) => {
    const a = u * TAU, b = v * edge(a), lip = Math.sin(Math.min(1, v * 1.02) * Math.PI) ** .35, d = r * (1.0 + .045 * lip + .035 * Math.max(0, v - .7) * 3 * lip);
    out.set(Math.sin(b) * Math.cos(a) * d, Math.cos(b) * d * .97, Math.sin(b) * Math.sin(a) * d);
  }, () => tint, 'icing').place();
}
/** Piped cream: a star nozzle, twisted to a point. */
export function piped(c: Clay, at: V3, r: number, tall: number, tint = ink(0xfff9ee)): void {
  c.place(at).surface(48, 24, (u, v, out) => { const a = u * TAU, w = r * (1 - v) ** .75 * (1 + .13 * Math.sin(v * 19)) + .002, d = w * (1 + .13 * Math.cos(a * 6 + v * 7)); out.set(Math.cos(a) * d, v * tall, Math.sin(a) * d); }, () => tint, 'icing').place();
}
export function cherry(c: Clay, at: V3, r: number): void {
  c.place(at, [0, 0, 0], r).ball([0, 0, 0], [1, .94, 1], ink(0xc3102a), 'fruit', 24, (_x, y) => 1 - .16 * Math.exp(-((1 - y) ** 2) / .02)).cord([[0, .8, 0], [.18, 1.5, .1], [.7, 2.3, .3]], .07, ink(0x5d8a2f), 'leaf', { rings: 12, sides: 8, side: [0, 0, 1] }).place();
}
/** Hundreds and thousands, stuck to the outside of a ball. */
export function sprinkles(c: Clay, at: V3, r: number, count: number, low = .1): void {
  const pots = [0xff4f7a, 0x6cc9f2, 0x9be23c, 0xffc62e, 0x7a4cff].map(ink);
  for (let i = 0; i < count; i++) { const y = 1 - (i + .5) / count * (1 - low), t = i * 2.39996, d = Math.sqrt(1 - y * y), n = new T.Vector3(Math.cos(t) * d, y, Math.sin(t) * d); c.placeOn(n.clone().multiplyScalar(r).add(new T.Vector3(...at)), n, i * 1.7).ball([0, 0, 0], [.013, .012, .036], pots[i % 5]!, 'gloss', 6); }
  c.place();
}
/** A pressed wheel for the smaller cars: domed cap, coloured dish and five nuts. */
export function roadWheel(r: number, wide: number, bore: number, dish: T.Color, options: Parameters<typeof tyre>[4] = {}, cap = CHROME, capFinish: Finish = 'chrome'): Clay {
  const w = new Clay(); tyre(w, r, wide, bore, options);
  outward(w).turned([[bore * 1.02, -wide * .42], [bore * .9, -wide * .28], [bore * .88, 0], [bore * .94, wide * .32], [bore * 1.05, wide * .44], [bore * 1.05, wide * .44], [bore * 1.02, wide * .48], [bore * .95, wide * .4]], CHROME, 'chrome', 32, 2)
    .turned([[bore * .92, wide * .05], [bore * .74, wide * .1], [bore * .6, wide * .3], [bore * .42, wide * .3]], dish, 'gloss', 32, 3).turned([[bore * .44, wide * .28], [bore * .43, wide * .4], [bore * .28, wide * .53], [0, wide * .57]], cap, capFinish, 28, 3).turned([[bore * .92, -wide * .2], [0, -wide * .2]], IRON, 'steel', 24, 1);
  for (let i = 0; i < 5; i++) { const t = i / 5 * TAU; outward(w, wide * .29, Math.cos(t) * bore * .52, Math.sin(t) * bore * .52).turned([[.013, 0], [.013, .014], [0, .017]], CHROME, 'chrome', 6, 1); }
  w.place(); return w;
}
/** The rolled edge of an open cockpit, as one closed run. */
export function rimOf(shell: Shell, from: number, to: number, a: number): V3[] {
  const out: V3[] = [], hop = (z: number, t: number): void => { out.push(shell.point(z, t, new T.Vector3()).toArray() as V3); }, n = Math.ceil((to - from) / .14), w = Math.PI - 2 * a;
  // Corners are cut, so the bead sweeps round them.
  for (let i = 0; i < n; i++) hop(lerp(from, to, (i + .5) / n), a);
  for (let i = 0; i < 7; i++) hop(to, a + w * (i + .5) / 7);
  for (let i = n - 1; i >= 0; i--) hop(lerp(from, to, (i + .5) / n), Math.PI - a);
  for (let i = 6; i >= 0; i--) hop(from, a + w * (i + .5) / 7);
  out.push([...out[0]!]);
  return out;
}
/** A plain hard block: fewer points than `Clay.block` spends by default. */
export const box = (c: Clay, at: V3, size: V3, round: number, tint: T.Color, finish: Finish): Clay => c.block(at, size, round, tint, finish, { steps: 2 });
/** Closes off the two ends of a cockpit lining. */
export function bulkheads(c: Clay, shell: Shell, from: number, to: number, floor: number, a: number, tint: T.Color, finish: Finish): void {
  for (const z of [from, to]) c.surface(12, 6, (u, v, out) => { const s = u * 2 - 1, p = shell.point(z, a, new T.Vector3()); out.set(s * (p.x - .02), lerp(floor - .02, p.y - .01, v), z + (z < 0 ? .03 : -.03)); }, () => tint, finish, true);
  const wide = shell.section((from + to) / 2)[0]; c.surface(10, 10, (u, v, out) => out.set((u * 2 - 1) * wide * .8, floor, lerp(from, to, v)), () => tint, finish, true);
}
/** A soft pool of light lying on the road, fading out toward its edge. */
export function roadGlow(wide: number, long: number, tint: T.Color, strength = .5): Clay {
  return new Clay().surface(28, 8, (u, v, out) => { const a = u * TAU; out.set(Math.cos(a) * v * wide / 2, 0, Math.sin(a) * v * long / 2); }, (_u, v) => tint.clone().multiplyScalar(strength * (1 - v) ** 1.5 * (v < .02 ? 1 : 1)), 'matte');
}

/** The part of a heavy tyre that spreads out where it meets the ground. */
export function squash(r: number, wide: number, bore: number, amount = .06): Clay {
  const c = new Clay(), mid = (r + bore) / 2, tall = (r - bore) / 2;
  for (const s of [-1, 1]) c.surface(18, 10, (u, v, out) => {
    const t = (u - .5) * 1.5, fade = Math.cos((u - .5) * Math.PI) ** 1.2, k = Math.sin(v * Math.PI) ** .8, d = mid + tall * .28 + v * tall * .68;
    out.set(s * (wide / 2 * .86 + (wide * .07 + amount) * 1.1 * k * fade), -Math.cos(t) * d, Math.sin(t) * d);
  }, () => TYRE, 'rubber', true);
  return c;
}
/** A steel coil one unit long, hanging from its top. */
export function coil(r: number, wire: number, turns: number, tint: T.Color, finish: Finish = 'gloss'): Clay {
  const c = new Clay(), path: V3[] = []; for (let i = 0; i <= turns * 8; i++) { const a = i / 8 * TAU; path.push([Math.cos(a) * r, -i / (turns * 8), Math.sin(a) * r]); }
  return c.cord(path, wire, tint, finish, { rings: turns * 13, sides: 7, side: [0, 1, 0] });
}
/** Puffs of smoke that leave one spout, swell and thin out. */
export function smoke(car: CarBuild, at: V3, tint: T.Color, working: (m: Moment) => number, count = 5): void {
  const puff = new Clay().ball([0, 0, 0], [1, .9, 1], tint, 'matte', 18, (x, y, z) => .8 + .45 * noise(x * 2.2 + 4, y * 2.2, z * 2.2));
  const paint = new T.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: .62, depthWrite: false }), geometry = puff.geometry(), puffs = Array.from({ length: count }, () => { const m = new T.Mesh(geometry, paint); m.visible = false; car.rig.add(m); return m; });
  // Thin at the rim, so a puff has no hard outline.
  paint.onBeforeCompile = shader => { shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', 'diffuseColor.a *= pow(abs(dot(normal, normalize(vViewPosition))), 2.0);\n#include <opaque_fragment>'); };
  car.every(m => { const power = working(m); puffs.forEach((p, i) => { const t = (m.time * 1.3 + i / count) % 1; p.visible = m.on && power > .05; if (!p.visible) return; const size = (.07 + t * .24) * (.5 + power * .5) * Math.min(1, (1 - t) * 3.2); p.position.set(at[0] + Math.sin(i * 5 + t * 3) * .1 * t, at[1] + t * .85, at[2] + t * t * (.35 + Math.abs(m.craft.speed) * .05)); p.scale.setScalar(size); p.rotation.set(t * 2 + i, i * 2, t); }); });
}
