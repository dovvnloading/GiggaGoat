import * as T from 'three';
import { Clay, noise } from '../Clay';
import { Heat } from '../claw/heat';
import { Flock, bloom, type Trail, type TrailFrame } from './flock';
import type { Step } from './steps';

const { PI, sin, cos, min, max, random } = Math, ink = (hex: number): T.Color => new T.Color(hex), jitter = (by: number): number => (random() - .5) * 2 * by, WHITE = ink(0xffffff);
const RED = ink(0xc8140a), DEEP = ink(0x7d0904), HOT = ink(0xff5a1c);

/** Hot Sauce: every step catches light. Little fires burn down to smoke, embers wink out, and drops of sauce sizzle where they land. */
export class HotSauce implements Trail {
  readonly root = new T.Group(); private readonly heat = new Heat(300); private readonly sauce: Flock; private readonly fires: Array<{ x: number; y: number; z: number; left: number; size: number }> = [];
  constructor(paint: T.Material) {
    const drop = new Clay().surface(20, 14, (u, v, p) => { const a = u * PI * 2, b = v * PI, r = sin(b) * (1 - .45 * max(0, cos(b)) ** .8); p.set(cos(a) * r * .5, cos(b) * .68 + .1, sin(a) * r * .5); }, (_, v) => RED.clone().lerp(HOT, .35 * (1 - v)), 'gloss').geometry();
    // A splat with fat fingers and a raised, wet rim.
    const splat = new Clay().surface(56, 12, (u, v, p) => { const a = u * PI * 2, reach = .72 + .2 * sin(a * 5 + 1) * sin(a * 3) + .16 * noise(cos(a) * 2 + 3, sin(a) * 2, 1), r = v < .8 ? v / .8 : 1 - (v - .8) * .1; p.set(cos(a) * r * reach, v < .8 ? .07 * (1 - r ** 4) * (.55 + .6 * r * r) + .004 : 0, sin(a) * r * reach); }, (_, v) => DEEP.clone().lerp(RED, .15 + .45 * min(1, v * 1.2)), 'gloss').geometry();
    this.sauce = new Flock([drop, splat], paint, 60, this.root); this.root.add(this.heat.mesh);
  }
  step(s: Step, { calm }: TrailFrame): void {
    const k = s.size, y = s.y + .015 * k, fast = min(1, s.speed / (7 * k)), ax = -sin(s.yaw), az = cos(s.yaw);
    if (s.wet) { // Wet feet only hiss.
      for (let i = 0; i < 4; i++) this.heat.emit('steam', s.x + jitter(.08) * k, s.y + .04 * k, s.z + jitter(.08) * k, jitter(.3), .7 + random() * .5, jitter(.3), { size: .07 * k, grow: 3.4, life: .9, alpha: .55, drag: 1.2 }); return;
    }
    for (let i = 0; i < (calm ? 1 : 3); i++) { const lean = (.1 + .35 * fast) * (.5 + random()); this.heat.emit('flame', s.x + jitter(.05) * k, y - .012 * k, s.z + jitter(.05) * k, 0, .02, 0, { size: (.068 + .034 * random()) * k, long: (.27 + .2 * random()) * k * (i ? .72 : 1), life: .9 + random() * .6, way: [ax * lean + jitter(.14), 1, az * lean + jitter(.14)] }); }
    this.fires.push({ x: s.x, y, z: s.z, left: 1.05, size: k });
    if (!calm) for (let i = 0; i < 2 + (fast > .5 ? 1 : 0); i++) this.heat.emit('ember', s.x + jitter(.07) * k, y + .1 * k, s.z + jitter(.07) * k, jitter(.45) * k, (.7 + random() * .9) * k, jitter(.45) * k, { size: (.011 + .009 * random()) * k, life: .8 + random() * .9, rise: .35, drag: .9 });
    if (s.count % 2 === 0) this.sauce.add({ x: s.x, y: y + .14 * k, z: s.z, vx: jitter(.75) * k, vy: (1.2 + random() * .9) * k, vz: jitter(.75) * k, life: 2.7, size: (.028 + random() * .016) * k, floor: y });
  }
  update({ dt, time }: TrailFrame): void {
    for (const f of this.fires) { f.left -= dt; if (f.left <= 0) this.heat.emit('smoke', f.x, f.y + .11 * f.size, f.z, jitter(.08), .42 * f.size, jitter(.08), { size: .045 * f.size, grow: 3, life: 1.2, alpha: .34, drag: .5 }); }
    for (let i = this.fires.length; i--;) if (this.fires[i]!.left <= 0) this.fires.splice(i, 1);
    this.sauce.update(dt, (b, d) => {
      if (b.hit) { if (random() < d * 7 && b.life - b.age > .7) this.heat.emit('steam', b.x + jitter(b.size), b.floor + .015, b.z + jitter(b.size), 0, .3, 0, { size: b.size * .55, grow: 2.6, life: .55, alpha: .5 }); return; }
      b.vy -= 9 * d; if (b.y + b.vy * d <= b.floor) { b.hit = 1; b.kind = b.age; b.y = b.floor; b.vx = b.vy = b.vz = 0; for (let i = 0; i < 3; i++) this.heat.emit('steam', b.x, b.floor + .02, b.z, jitter(.25), .5, jitter(.25), { size: b.size * .8, grow: 2.6, life: .6, alpha: .6 }); }
    }, (b, at, put) => {
      if (!b.hit) { const v = Math.hypot(b.vx, b.vy, b.vz); at.rotation.set(Math.atan2(b.vz, b.vy), 0, -Math.atan2(b.vx, b.vy)); at.scale.set(b.size, b.size * (1 + .16 * v), b.size); put(0, WHITE); return; }
      const since = b.age - b.kind, wide = b.size * 2.3 * min(1, .45 + since * 7) * bloom(b, .01, .6), boil = 1 + .25 * sin(time * 31 + b.seed); at.rotation.set(0, b.seed, 0); at.scale.set(wide, wide * boil, wide); put(1, WHITE);
    });
    this.heat.update(dt, time);
  }
  clear(): void { this.heat.clear(); this.sauce.clear(); this.fires.length = 0; }
  dispose(): void { this.heat.dispose(); this.sauce.dispose(); }
}
