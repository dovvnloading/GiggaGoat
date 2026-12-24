import { V, type GoatRagdoll } from '../physics';
import type { Vec3 } from '../world/types';

/** Throws whoever drops onto a springy bed back up. `lift` turns the speed of the fall into the speed of the throw. */
export function rebound(goat: GoatRagdoll, feet: Vec3, bed: number, k: number, lift: (fall: number) => number): boolean {
  const down = goat.torso.linvel().y;
  if (goat.isRagdoll || feet.y > bed + .14 * k || down >= 1) return false;
  goat.applyVelocityChange(V(0, lift(-down) * Math.sqrt(k) - down, 0));
  return true;
}

/** The bouncy awning beside people who want to see somebody stay up in the air. It works without any flying gear. */
export class Springboard {
  static readonly HALF = 1.35;
  static readonly BED = .62;
  /** When it last threw somebody. */
  at = -Infinity;
  private run = 0;
  constructor(readonly position: Vec3, private readonly k: number) {}
  /** On a bounce: how long the hop before it lasted, or 0 for the first one. */
  tick(goat: GoatRagdoll, feet: Vec3, now: number): number | undefined {
    const { position: p, k, at } = this, reach = (Springboard.HALF + .15) * k, hop = now - at;
    if (hop < .3 || Math.abs(feet.x - p.x) > reach || Math.abs(feet.z - p.z) > reach || feet.y < p.y - .6 * k) return;
    // Every bounce in a row goes higher, up to the fifth.
    const run = hop < 4 ? Math.min(4, this.run + 1) : 0;
    if (!rebound(goat, feet, p.y + Springboard.BED * k, k, () => 11 + 2.75 * run)) return;
    this.run = run; this.at = now;
    return hop < 4 ? hop : 0;
  }
}
