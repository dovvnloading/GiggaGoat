import type { Vec3 } from '../../world/types';
import type { Gate } from '../ground';

const STEPS = 14;

/** The line a runner would take through a row of gates: smooth through every gate, and measured, so it can be followed at a steady pace. */
export class Course {
  readonly length: number; private readonly points: Vec3[] = []; private readonly run: number[] = [0];
  constructor(gates: readonly Gate[], floor: (x: number, z: number, near: number) => number | undefined) {
    const at = (i: number): Vec3 => gates[Math.max(0, Math.min(gates.length - 1, i))]!.position;
    for (let i = 0; i + 1 < gates.length; i++) for (let j = 0; j < STEPS; j++) this.points.push(bend(at(i - 1), at(i), at(i + 1), at(i + 2), j / STEPS)); this.points.push({ ...at(gates.length - 1) });
    this.points.forEach((p, i) => { const last = this.points[i - 1]; p.y = floor(p.x, p.z, p.y) ?? p.y; if (last) this.run.push(this.run[i - 1]! + Math.hypot(p.x - last.x, p.z - last.z)); }); this.length = this.run.at(-1)!;
  }
  /** The share of the way at which a gate is reached. 4.5 is halfway between the fifth and the sixth. */
  mark(gate: number): number { return this.run[Math.max(0, Math.min(this.run.length - 1, Math.round(gate * STEPS)))]! / this.length; }
  /** `share` of the way, 0 to 1, and `side` world units to the right of the line. */
  at(share: number, side = 0): Vec3 & { yaw: number } {
    const d = Math.max(0, Math.min(1, share)) * this.length; let i = 1; while (i < this.run.length - 1 && this.run[i]! < d) i++;
    const a = this.points[i - 1]!, b = this.points[i]!, span = this.run[i]! - this.run[i - 1]!, t = span ? (d - this.run[i - 1]!) / span : 0, way = (p: Vec3 | undefined, q: Vec3): number => p ? Math.atan2(q.x - p.x, p.z - q.z) : NaN;
    // Turn smoothly: blend this stretch's heading into the next one's.
    const here = way(a, b), next = this.points[i + 1] ? way(b, this.points[i + 1]!) : here, before = i > 1 ? way(this.points[i - 2], a) : here, gap = (p: number, q: number): number => Math.atan2(Math.sin(q - p), Math.cos(q - p));
    const yaw = t < .5 ? here - gap(before, here) * (.5 - t) : here + gap(here, next) * (t - .5);
    return { x: a.x + (b.x - a.x) * t + Math.cos(yaw) * side, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t + Math.sin(yaw) * side, yaw };
  }
}
/** Catmull-Rom with shorter tangents, so it never swings wide of the ground the gates were tested on. */
function bend(p: Vec3, a: Vec3, b: Vec3, q: Vec3, t: number): Vec3 {
  const s = .32, t2 = t * t, t3 = t2 * t, h = (w: number, x: number, y: number, z: number): number => (2 * t3 - 3 * t2 + 1) * x + (t3 - 2 * t2 + t) * s * (y - w) + (3 * t2 - 2 * t3) * y + (t3 - t2) * s * (z - x);
  return { x: h(p.x, a.x, b.x, q.x), y: h(p.y, a.y, b.y, q.y), z: h(p.z, a.z, b.z, q.z) };
}
