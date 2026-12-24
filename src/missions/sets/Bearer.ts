import { Vector3 } from 'three';
import type { Thing } from '../Missions';
import { Arms } from './Arms';
import type { SetFrame } from './set';
import { TRAY } from './tray';


/** Raises Roman's arms to whatever the job has him carrying. The goat carries things on its back and needs no help. */
export class Bearer {
  private arms: Arms | undefined; private of: object | undefined; private up = 0; private readonly at = new Vector3();
  constructor(private readonly style: 'both' | 'waiter') {}
  update(f: SetFrame, things: readonly Thing[] | undefined): void {
    const carrying = f.isRoman && !!things?.some(t => t.state === 'held'); this.up = Math.max(0, Math.min(1, this.up + (carrying ? f.dt : -f.dt) * 6));
    if (!f.isRoman || !f.goat) { this.up = 0; return; } if (this.up === 0) return;
    if (this.of !== f.goat || !this.arms?.ready) { this.arms = new Arms(f.goat, -1); this.of = f.goat; }
    const s = f.size * f.k, ease = this.up * this.up * (3 - 2 * this.up), hand = (side: number, x: number, y: number, z: number, out: number): void => { const c = Math.cos(f.heading), n = Math.sin(f.heading); this.at.set(f.player.x + (x * c - z * n) * s, f.player.y + y * s, f.player.z + (x * n + z * c) * s); this.arms!.reach(side, this.at, ease, { out, palm: 1 }); };
    if (this.style === 'waiter') hand(1, TRAY.waiter[0] - .02, TRAY.waiter[1] - .045, TRAY.waiter[2] + .02, .9);
    else for (const side of [-1, 1]) hand(side, side * .25, TRAY.both[1] - .01, TRAY.both[2] + .12, .55);
  }
}
