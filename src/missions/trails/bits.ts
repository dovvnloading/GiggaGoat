import * as T from 'three';
import { Clay, noise, type V3 } from '../Clay';
import { Flock, bloom, bounce, type Trail, type TrailFrame } from './flock';
import type { Step } from './steps';

const { PI, sin, cos, abs, max, min, random, floor, hypot } = Math, ink = (hex: number): T.Color => new T.Color(hex), WHITE = ink(0xffffff);
const jitter = (by: number): number => (random() - .5) * 2 * by;

abstract class Bits implements Trail {
  readonly root = new T.Group(); protected abstract readonly flock: Flock;
  abstract step(step: Step, frame: TrailFrame): void; abstract update(frame: TrailFrame): void;
  clear(): void { this.flock.clear(); }
  dispose(): void { this.flock.dispose(); }
}

/** One butterfly wing, flat on the ground plane, hinged on x = 0: a big front wing and a scalloped back one, veined and spotted. */
function wing(side: number): T.BufferGeometry {
  const c = new Clay(), black = ink(0x1a1218), draw = (from: number, to: number, reach: (t: number) => number, z: number): void => {
    c.surface(18, 9, (u, v, p) => { const a = from + (to - from) * u, r = reach(u) * v; p.set(side * cos(a) * r, .06 * v * sin(u * PI) + .02 * v, z - sin(a) * r); }, (u, v) => {
      const rib = abs(sin(u * PI * 6)), margin = v > .84 || u < .05 || u > .95, dot = v > .84 && v < .97 && abs(sin(u * PI * 7)) > .8;
      return dot ? WHITE : margin ? black : WHITE.clone().multiplyScalar(rib < .16 && v > .35 ? .28 : .55 + .5 * sin(v * PI * .8) - .25 * (1 - v));
    }, 'petal', true);
  };
  draw(1.2, -.18, t => .74 + .26 * sin(t * PI * .7 + .5) - .14 * t, -.02); draw(-.1, -1.35, t => .62 + .1 * sin(t * PI) + .04 * sin(t * 19), .06);
  return c.geometry();
}
export class Butterflies extends Bits {
  private readonly colours = [0xff8a1f, 0x3fa7ff, 0xffd23c, 0xc86bff].map(ink);
  protected readonly flock: Flock;
  constructor(paint: T.Material) {
    super(); const c = new Clay(); c.loft([[0, .02, -.38], [0, .04, -.16], [0, .02, .12], [0, 0, .46]], [.045, .075, .05, .02], [.045, .075, .05, .02], ink(0x2a1d22), 'felt', { rings: 14, sides: 10 }); for (const s of [-1, 1]) c.cord([[s * .02, .05, -.38], [s * .1, .14, -.56], [s * .16, .16, -.7]], .009, ink(0x2a1d22), 'matte', { rings: 8, sides: 5 }).ball([s * .165, .165, -.71], [.022, .022, .022], ink(0x2a1d22), 'matte', 8);
    this.flock = new Flock([c.geometry(), wing(-1), wing(1)], paint, 46, this.root);
  }
  step(s: Step): void {
    // One or two at a walk, a flurry at a sprint.
    const many = s.speed > 5.5 * s.size ? 2 : s.count % (s.speed > 3.5 * s.size ? 1 : 4) === 0 ? 1 : 0;
    for (let i = 0; i < many; i++) this.flock.add({ x: s.x + jitter(.1), y: s.y + .08, z: s.z + jitter(.1), vx: jitter(.5), vy: .7 + random() * .5, vz: jitter(.5), life: 2.4 + random() * 1.4, size: (.13 + random() * .08) * s.size, kind: floor(random() * 4) });
  }
  update({ dt, time }: TrailFrame): void {
    this.flock.update(dt, (b, d) => { const w = time * 1.7 + b.seed; b.vx += (sin(w) * 1.1 - b.vx) * 2 * d; b.vz += (cos(w * 1.3) * 1.1 - b.vz) * 2 * d; b.vy += (.45 + .5 * sin(w * 2.1) - b.vy) * 3 * d; }, (b, at, put) => {
      const flap = sin(time * 21 + b.seed * 9) * .95 + .3, size = b.size * bloom(b, .25, .5), yaw = Math.atan2(-b.vx, -b.vz); at.scale.setScalar(size); at.rotation.set(.35, yaw, .2 * sin(time * 3 + b.seed), 'YXZ'); put(0, WHITE);
      const lean = at.rotation.z; for (const s of [-1, 1]) { at.rotation.set(.35, yaw, lean + s * flap, 'YXZ'); put(s < 0 ? 1 : 2, this.colours[b.kind]); }
    });
  }
}

/** Popped corn: three different puffs, buttery in the folds, and the hard kernel it starts as. */
function kernel(seed: number): T.BufferGeometry {
  const c = new Clay(), at = (i: number): V3 => { const a = i * 2.4 + seed, y = 1 - 2 * (i + .5) / 11, r = Math.sqrt(1 - y * y); return [cos(a) * r * .42, y * .36, sin(a) * r * .42]; };
  for (let i = 0; i < 11; i++) { const p = at(i), s = .22 + .2 * noise(i * 3.7, seed, 1); c.ball(p, [s, s * .92, s], q => ink(0xfff6d2).lerp(ink(0xf5b322), min(1, 2.6 * max(0, 1 - hypot(q.x, q.y, q.z) / .74)) + .2 * noise(q.x * 5, q.y * 5, seed)), 'icing', 13, (x, y, z) => 1 + .34 * (noise(x * 2.6 + i, y * 2.6 + seed, z * 2.6) - .5)); }
  c.ball([.05, -.34, .02], [.17, .13, .16], ink(0xa8590f), 'gloss', 10); return c.geometry();
}
export class Popcorn extends Bits {
  protected readonly flock: Flock;
  constructor(paint: T.Material) { super(); const hard = new Clay().loft([[0, -.5, 0], [0, .1, 0], [0, .5, 0]], [.1, .4, .26], [.08, .3, .2], t => ink(0xf4a71d).lerp(ink(0xffe08a), t), 'gloss', { rings: 10, sides: 10 }).geometry(); this.flock = new Flock([kernel(1), kernel(4.7), kernel(9.2), hard], paint, 80, this.root, true); }
  step(s: Step): void { for (let i = s.speed > 5 * s.size ? 2 : 1; i--;) this.flock.add({ x: s.x, y: s.y + .04, z: s.z, vx: jitter(1), vy: 2.7 + random() * 1.7, vz: jitter(1), life: 1.5 + random() * .4, size: (.09 + random() * .045) * s.size, floor: s.y + .05 * s.size, kind: floor(random() * 3) }); }
  update({ dt }: TrailFrame): void {
    this.flock.update(dt, (b, d) => { bounce(b, d, 9.5, .42); }, (b, at, put) => { const spin = b.hit > 1 ? b.hit : b.age * 9; at.rotation.set(spin + b.seed, b.seed * 3, spin * .7);
      const pop = (b.age - .16) / .1; if (pop < 0) { at.scale.setScalar(b.size * .5); put(3, WHITE); } else { at.scale.setScalar(b.size * (pop < 1 ? .5 + .9 * pop : 1 + .4 * max(0, 2 - pop)) * min(1, (b.life - b.age) / .3)); put(b.kind, WHITE); } });
  }
}

function heart(): T.BufferGeometry {
  return new Clay().surface(40, 22, (u, v, p) => { const a = u * PI * 2, l = cos(v * PI), r = sin(v * PI) ** .72, x = 16 * sin(a) ** 3, y = 13 * cos(a) - 5 * cos(2 * a) - 2 * cos(3 * a) - cos(4 * a); p.set(x / 17 * r, (y + 2) / 17 * r + .02, l * .42 * (.75 + .25 * r)); }, (_, v, p) => WHITE.clone().lerp(ink(0xffd0dc), .5 * max(0, p.y) * sin(v * PI)), 'gloss').geometry();
}
export class Hearts extends Bits {
  private readonly colours = [0xff3b6b, 0xff6fa5, 0xff9cc4, 0xe5143c].map(ink); protected readonly flock: Flock;
  constructor(paint: T.Material) { super(); this.flock = new Flock([heart()], paint, 90, this.root); }
  step(s: Step): void { if (s.speed < 3.5 * s.size && s.count % 2) return; this.flock.add({ x: s.x, y: s.y + .1, z: s.z, vx: jitter(.25), vy: .9 + random() * .5, vz: jitter(.25), life: 1.3 + random() * .5, size: (.1 + random() * .07) * s.size, kind: floor(random() * 4) }); }
  update({ dt, time }: TrailFrame): void {
    const burst: Array<{ x: number; y: number; z: number; size: number; kind: number }> = [];
    this.flock.update(dt, (b, d) => { if (b.hit < 9) { b.vx += sin(time * 5 + b.seed) * 1.4 * d; b.vz += cos(time * 4 + b.seed) * 1.4 * d; if (b.life - b.age < .06) { b.hit = 9; b.age = b.life; burst.push(b); } } else b.vy -= 3 * d; },
      (b, at, put) => { const beat = 1 + .1 * sin(time * 9 + b.seed); at.rotation.set(.12 * sin(time * 4 + b.seed), time * 1.1 + b.seed, .28 * sin(time * 3.3 + b.seed)); at.scale.set(b.size * beat * bloom(b), b.size / beat * bloom(b), b.size * beat * bloom(b)); put(0, this.colours[b.kind]); });
    for (const b of burst) for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; this.flock.add({ x: b.x, y: b.y, z: b.z, vx: cos(a) * 1.1, vy: 1.1 + random() * .5, vz: sin(a) * 1.1, life: .45, size: b.size * .3, kind: b.kind, hit: 9 }); }
  }
}

/** A chocolate coin in gold foil. `bitten` has had a mouthful taken out of it, down to the chocolate. */
function coin(bitten: boolean): T.BufferGeometry {
  const c = new Clay(), gold = ink(0xffc02a), brown = ink(0x5a2d14), mouth = (a: number): number => bitten ? min(1, .52 + .85 * abs(sin((a - .8) / 2)) + .035 * sin(a * 14)) : 1;
  c.surface(56, 18, (u, v, p) => { const a = u * PI * 2, l = cos(v * PI), r = min(1, sin(v * PI) ** .28), k = mouth(a), crimp = r > .9 ? 1 + .02 * sin(a * 36) : 1, face = r < .72 ? .012 * ((abs(cos(a)) * r < .3 && sin(a) * r > -.5) ? 1 : 0) : r < .82 ? .03 : 0; p.set(cos(a) * r * k * crimp, sin(a) * r * k * crimp, l * .13 + Math.sign(l) * face); },
    (u, v, p) => mouth(u * PI * 2) < .9 && sin(v * PI) > .86 ? brown : gold.clone().lerp(ink(0xfff1a8), .4 * noise(p.x * 9, p.y * 9, 3)), (u, v) => mouth(u * PI * 2) < .9 && sin(v * PI) > .86 ? 'gloss' : 'gold');
  for (const f of [-1, 1]) { const z = f * .148; c.ball([0, .06, z], [.2, .2, .075], gold, 'gold', 18).ball([0, -.2, z], [.125, .2, .085], gold, 'gold', 18).ball([0, -.46, z], [.05, .1, .04], gold, 'gold', 10); for (const s of [-1, 1]) c.cord([[s * .1, .2, z], [s * .26, .46, z], [s * .5, .4, z], [s * .56, .16, z], [s * .4, .06, z]], .062, gold, 'gold', { rings: 20, sides: 9 }).ball([s * .27, .02, z], [.13, .055, .04], gold, 'gold', 10).ball([s * .09, .04, z + f * .062], [.026, .04, .02], brown, 'matte', 8).ball([s * .045, -.27, z + f * .078], [.018, .026, .012], brown, 'matte', 6); }
  return c.geometry();
}
export class Coins extends Bits {
  protected readonly flock: Flock;
  constructor(paint: T.Material) { super(); this.flock = new Flock([coin(false), coin(true)], paint, 56, this.root, true); }
  step(s: Step): void { if (s.count % 2 && s.speed < 5 * s.size) return; this.flock.add({ x: s.x, y: s.y + .06, z: s.z, vx: jitter(.7), vy: 3.1 + random(), vz: jitter(.7), life: 1.9, size: (.11 + random() * .03) * s.size, floor: s.y + .06 * s.size, kind: random() < .1 ? 1 : 0 }); }
  update({ dt, pluck }: TrailFrame): void { this.flock.update(dt, (b, d) => { if (bounce(b, d, 10, .5)) pluck(b, .16); }, (b, at, put) => { const lie = min(1, max(0, b.age - 1.15) * 4); at.rotation.set(lie * PI / 2, b.age * 11 * (1 - lie * .8) + b.seed, 0, 'YXZ'); at.scale.setScalar(b.size * min(1, (b.life - b.age) / .25)); put(b.kind, WHITE); }); }
}

const NOTES = (() => { const head = (c: Clay, x: number, y: number): Clay => c.place([x, y, 0], [0, 0, .42]).ball([0, 0, 0], [.27, .19, .15], WHITE, 'paint', 20).place(); return [
  () => head(new Clay(), -.12, -.5).block([.11, .06, 0], [.075, 1.1, .1], .03, WHITE, 'paint', { steps: 2 }).loft([[.12, .6, 0], [.3, .38, 0], [.42, .18, 0], [.34, -.06, 0]], [.05, .09, .07, .015], [.12, .1, .06, .015], WHITE, 'paint', { rings: 18, sides: 10 }).geometry(),
  () => head(head(new Clay(), -.5, -.5), .28, -.4).block([-.27, .06, 0], [.075, 1.1, .1], .03, WHITE, 'paint', { steps: 2 }).block([.51, .16, 0], [.075, 1.1, .1], .03, WHITE, 'paint', { steps: 2 }).place([.12, .63, 0], [0, 0, .127]).block([0, 0, 0], [.86, .2, .12], .04, WHITE, 'paint', { steps: 2 }).place().geometry()]; })();
/** Notes hop along behind in a curling line, each on its own beat. */
export class Notes extends Bits {
  private readonly colours = [0xff4f7b, 0xffb62e, 0x39c98a, 0x38a4ff, 0xa862ff].map(ink); protected readonly flock: Flock;
  constructor(paint: T.Material) { super(); this.flock = new Flock(NOTES.map(make => make()), paint, 40, this.root, true); }
  step(s: Step, { pluck }: TrailFrame): void { if (s.count % 2 && s.kind === 'hoof') return; const swing = sin(s.count * .45) * .5 * s.size; pluck(s, .22 + min(.25, s.speed * .02)); this.flock.add({ x: s.x + cos(s.yaw) * swing, y: s.y + .2 * s.size, z: s.z + sin(s.yaw) * swing, life: 2.1, size: (.17 + .03 * sin(s.count)) * s.size, kind: s.count, floor: s.y }); }
  update({ dt, time }: TrailFrame): void { this.flock.update(dt, b => { b.y = b.floor + b.size * (1 + 1.5 * abs(sin(b.age * 5 + b.kind * .5)) + b.age * .9); }, (b, at, put) => { const squash = 1 - .25 * max(0, 1 - abs(sin(b.age * 5 + b.kind * .5)) * 4), k = b.size * bloom(b, .12, .35); at.rotation.set(0, .7 * sin(time * 2 + b.seed), .22 * sin(b.age * 5 + b.seed)); at.scale.set(k / Math.sqrt(squash), k * squash, k); put(floor(b.kind / 3) % 2, this.colours[b.kind % 5]); }); }
}
