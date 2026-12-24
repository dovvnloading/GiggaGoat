import * as T from 'three';
import { bell, noise, type Clay } from '../Clay';
import { PI, TAU, abs, cos, damp, ink, max, min, mix, roll, sin, smoothstep, type Kit } from '../things/kit';

const olive = ink(0x7a6a3f), dusk = ink(0x4c4433), russet = ink(0xe0672a), belly = ink(0xf3ead6), slate = ink(0x8d99a8), beak = ink(0x2e2720), leg = ink(0x9a6148);
function body(c: Clay): void {
  // A plump little robin, facing −z, standing at the origin.
  const tint = (p: T.Vector3): T.Color => {
    const feather = .55 * noise(p.x * 260, p.y * 90, p.z * 260) + .25 * noise(p.x * 60, p.y * 60, p.z * 60), front = smoothstep(-p.z + (p.y - .08) * .55, .012, .045), low = 1 - smoothstep(p.y, .035, .07), back = mix(olive, dusk, .35 + feather); const breast = front * smoothstep(p.y, .05, .075) * (1 - smoothstep(p.y, .135, .15)), rim = bell(front - .45, .22) * smoothstep(p.y, .06, .09);
    return mix(mix(mix(back, slate, .7 * rim), belly, low * smoothstep(-p.z, -.05, .02)), russet, breast);
  };
  c.surface(56, 44, (u, v, out) => { const a = u * TAU, b = v * PI, r = sin(b) ** .86, y = -cos(b), head = smoothstep(y, .1, .75), tail = smoothstep(-y, .2, 1); const w = .053 - .012 * head - .005 * bell(y - .42, .18), x = cos(a) * r * w, z = sin(a) * r * (w + .012 * (1 - head)) - .03 * head + .035 * tail * (1 - r * .4); out.set(x * (1 + .025 * noise(a * 3, y * 9, 1)), .092 + y * .07, z); }, (_, __, p) => tint(p), 'matte');
  c.loft([[0, .131, -.05], [0, .13, -.066], [0, .1265, -.082]], [.0085, .005, .001], [.008, .0045, .001], beak, 'gloss', { rings: 8, sides: 10 });
  for (const s of [-1, 1]) { c.ball([s * .0265, .139, -.044], [.0062, .0072, .0062], ink(0x0d0a0a), 'eye', 14); c.ball([s * .0285, .1415, -.0485], [.0016, .0016, .0016], ink(0xffffff), 'glow', 8); c.cord([[s * .018, .03, .004], [s * .02, .012, -.002], [s * .02, .002, .004]], .0032, leg, 'gloss', { sides: 7 }); for (const t of [-.6, 0, .6]) c.cord([[s * .02, .003, .004], [s * .02 + sin(t) * .02, .002, .004 - cos(t) * .02]], .0024, leg, 'gloss', { sides: 6, rings: 5 }); c.cord([[s * .02, .003, .004], [s * .02, .002, .02]], .0024, leg, 'gloss', { sides: 6, rings: 5 }); }
}
function wing(c: Clay): void {
  // Folded back along the body from the shoulder at the origin.
  for (let i = 0; i < 7; i++) { const t = i / 6, long = .06 + .045 * t; c.place([.002 * i, -.004 * t, .004 * i], [.12 + .16 * t, -.12 + .06 * t, 0]).surface(8, 12, (u, v, out) => { const s = u * 2 - 1; out.set(.004 * (1 - s * s) + .003 * v, s * .017 * sin(min(1, v * .93 + .07) * PI) ** .5 - v * .012, v * long); }, (u, v) => mix(mix(olive, dusk, .35 + .5 * v + .5 * bell(u - .5, .06)), belly, .45 * bell(u - .96, .06)), 'matte', true); } c.place().ball([.003, -.002, .014], [.009, .022, .024], p => mix(olive, dusk, noise(p.x * 200, p.y * 200, p.z * 90)), 'matte', 20);
}
const tail = (c: Clay): void => { for (let i = 0; i < 5; i++) c.place([0, .001 * abs(i - 2), 0], [.22, (i - 2) * .11, 0]).surface(8, 8, (u, v, out) => { const s = u * 2 - 1; out.set(s * .0085, .002 * (1 - s * s), v * .068); }, (u, v) => mix(olive, dusk, .3 + .5 * v + .4 * bell(u - .5, .08)), 'matte', true); c.place(); };

/** A robin that comes down, looks about and sings, and is off the moment its perch moves. */
export class Songbird {
  readonly root = new T.Group(); state: 'away' | 'coming' | 'perched' | 'leaving' = 'away';
  private readonly bird = new T.Group(); private readonly wings: T.Group[]; private readonly tail: T.Object3D; private since = 0; private readonly from = new T.Vector3(); private yaw = 0; private open = 0; private beat = 0; private gaze = 0; private side = 1;
  constructor(kit: Kit) {
    kit.mesh('robin', body, this.bird); this.wings = [-1, 1].map(s => { const g = new T.Group(); g.position.set(s * .044, .105, -.005); g.scale.x = s; this.bird.add(g); kit.mesh('robin wing', wing, g); return g; }); this.tail = kit.mesh('robin tail', tail, this.bird); this.tail.position.set(0, .062, .062); this.root.add(this.bird); this.root.visible = false; this.root.name = 'robin';
  }
  come(perch: T.Vector3, k: number): void { if (this.state !== 'away') return; this.state = 'coming'; this.since = 0; this.side = roll(perch.x + perch.z) < .5 ? -1 : 1; this.from.set(perch.x + this.side * 3.5 * k, perch.y + 2.6 * k, perch.z + 2.5 * k); }
  leave(k: number): void { if (this.state !== 'perched' && this.state !== 'coming') return; this.state = 'leaving'; this.since = 0; this.from.set(-this.side * 5 * k, 5 * k, -3 * k); }
  /** `perch` is where its feet go. Returns true on the frame it sings. */
  update(dt: number, time: number, perch: T.Vector3, k: number, calm: boolean): boolean {
    const { root, bird, state } = this, was = this.since; root.visible = state !== 'away'; if (!root.visible) return false; this.since += dt; root.scale.setScalar(k * 1.35); let flap = 0, sang = false; const at = root.position;
    if (state === 'coming') {
      const t = min(1, this.since / 1.15), e = 1 - (1 - t) ** 2.2; at.lerpVectors(this.from, perch, e); at.y += sin(e * PI) * -.35 * k * (1 - e) + .18 * k * sin(t * PI); this.yaw = Math.atan2(perch.x - this.from.x, -(perch.z - this.from.z)); flap = 1; bird.rotation.x = -.5 * smoothstep(t, .6, .95); if (t >= 1) { this.state = 'perched'; this.since = 0; }
    } else if (state === 'leaving') { const t = this.since; if (t === dt) at.copy(perch); at.addScaledVector(this.from, dt * min(1.1, .4 + t)); at.y += .8 * k * dt; this.yaw = Math.atan2(this.from.x, -this.from.z); flap = 1; bird.rotation.x = -.35; if (t > 1.8) { this.state = 'away'; root.visible = false; } }
    else {
      at.copy(perch); const hop = max(0, sin(this.since * 1.9) - .93) / .07; at.y += .02 * k * hop; if (hop > .2) this.gaze = sin(this.since * 3.7) * .9; bird.rotation.x = damp(bird.rotation.x, 0, 8, dt); const sing = (this.since % 1.9) < .55 && this.since > .5; bird.rotation.x -= sing ? .1 * dt * 8 : 0; sang = sing && was % 1.9 > this.since % 1.9 || (was < .5 && this.since >= .5); this.yaw += Math.atan2(sin(this.gaze - this.yaw), cos(this.gaze - this.yaw)) * min(1, dt * 14);
    }
    this.open = damp(this.open, flap, 14, dt); this.beat += dt * (calm ? 18 : 44); root.rotation.y = -this.yaw; const sweep = sin(this.beat);
    // Shut, a wing lies along the back. Open, it swings straight out from the shoulder and beats.
    this.wings.forEach((w, i) => { const s = i ? 1 : -1; w.rotation.set(0, s * 1.45 * this.open, s * this.open * (.25 + .85 * sweep), 'ZYX'); w.scale.set(s, 1 + .5 * this.open, 1 + .35 * this.open); if (this.open > .1) w.rotation.x = -this.open * 1.35; else w.rotation.x = 0; });
    this.tail.rotation.x = -.15 + .25 * max(0, sin(time * 3.1) - .8) * 5 * (1 - this.open); return sang;
  }
}
