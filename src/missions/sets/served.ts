import { Vector3 } from 'three';
import type { Objective } from '../catalogue';
import type { SetFrame } from './set';
import type { Diner } from './Diner';

/** Tells each customer their food has come, in the order the job lists them, and keeps them all going until the last one is done. */
export class Service {
  private to: readonly string[] = []; private done = 0; private names?: readonly string[]; private readonly from = new Vector3();
  constructor(private readonly diners: readonly Diner[]) {}
  /** How many customers have been served so far. */
  item(done: number): void { this.done = Math.max(this.done, done); }
  update(f: SetFrame): boolean {
    const o: Objective | undefined = f.step?.objective; if (o?.kind === 'deliver') { this.to = o.to; this.done = f.step!.done; this.names = f.step!.served; } if (f.ready) this.done = this.to.length;
    const out = (f.isRoman ? .4 : -.4) * f.size * f.k; this.from.set(f.player.x + Math.sin(f.heading) * out, f.player.y + 1.2 * f.size * f.k, f.player.z - Math.cos(f.heading) * out);
    let busy = false; for (const d of this.diners) { const turn = this.to.indexOf(d.id); if (!d.served && turn >= 0 && (f.ready || !this.names ? turn < this.done : this.names.includes(d.id)) && f.over < 0) d.serve(this.from); if (d.update(f)) busy = true; } return busy;
  }
}
