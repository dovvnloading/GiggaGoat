import * as T from 'three';
import type { Craft } from '../../core/IslandTravel';
import type { Kit } from '../things/kit';

const { random, min, max, hypot, abs, sin, cos } = Math;
/** What a hard-driven ride throws up behind it: rolling dust from both back wheels, grit, and sparks where metal meets road. */
export class RoadDust {
  readonly root = new T.Object3D(); private owed = 0; private spark = 0; private x = NaN; private z = 0; private yaw = 0; private speed = 0; private turn = 0;
  constructor(private readonly kit: Kit) {}
  /** `gear` is half the width between the wheels and how far back the rear ones are, in metres. `hurry` 0 to 1 makes more sparks. */
  update(dt: number, ride: Craft | undefined, gear: readonly [half: number, back: number], k: number, hurry: number, calm: boolean, night: boolean): void {
    if (!ride || dt <= 0) { this.x = NaN; return; } const p = ride.position, s = ride.scale ?? k, moved = hypot(p.x - this.x, p.z - this.z), going = moved / dt / k; if (!Number.isFinite(moved) || moved > 8 * k) { this.x = p.x; this.z = p.z; this.yaw = ride.heading; this.speed = 0; return; }
    const swing = Math.atan2(sin(ride.heading - this.yaw), cos(ride.heading - this.yaw)) / dt; this.speed += (going - this.speed) * min(1, dt * 8); this.turn += (swing - this.turn) * min(1, dt * 8); this.x = p.x; this.z = p.z; this.yaw = ride.heading;
    if (abs(ride.vertical) > 1.5 || this.speed < 2) return; const { root, kit } = this, hard = min(1, (this.speed - 2) / 12), slide = min(1, abs(this.turn) * hard * .7), [half, back] = gear; root.position.set(p.x, p.y, p.z); root.rotation.y = -ride.heading; root.scale.setScalar(s);
    this.owed += dt * (14 + 44 * hard + 30 * slide); while (this.owed > 1) {
      this.owed--; const side = random() < .5 ? -1 : 1, x = side * (half + .12 * (random() - .5)), big = .32 + .3 * hard;
      kit.puff(root, x, .16, back + .25 * random(), side * (.3 + random() * .9) - this.turn * .9, .35 + random() * (.7 + hard), 1 + random() * 2.4 * hard, { size: big * 1.25, grow: 3.4, life: 1 + .8 * random(), alpha: .5 + .25 * hard, colour: night ? 0x5f584f : random() < .35 ? 0xb39566 : 0xe3cfa4, drag: 1.7 });
      if (random() < .35) kit.loose('crumb', root, x, .08, back, side * random() * 1.4 - this.turn, 1.2 + random() * 2.4 * hard, 1.5 + 3 * random() * hard, { size: .03 + .045 * random(), colour: random() < .5 ? 0x6f5a3e : 0x9a8260, life: .8, gravity: 9.5, spin: 9 });
    }
    this.spark += dt * (calm ? 10 : 34) * hard * (.35 + .65 * max(hurry, slide)); while (this.spark > 1) { this.spark--; const side = random() < .5 ? -1 : 1; for (let i = 0; i < (calm ? 1 : 3); i++) kit.loose('glint', root, side * half * .8, .07, back - .2, (random() - .5) * 2.6 - this.turn, .7 + 2.6 * random(), 3 + 5 * random() * hard, { size: .07 + .08 * random(), colour: [0xfff2b0, 0xffb63a, 0xff7a1f][i]!, life: .35 + .4 * random(), gravity: 8, drag: .8, twinkle: calm ? 0 : 16 }); }
  }
}
