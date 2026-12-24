import { Matrix4, Quaternion, Vector3, type Object3D } from 'three';
import type { Vec3 } from '../../world/types';
import type { SetTools } from './set';

/** Heights around a set, looked up a few at a time and kept, so lights and marks can follow the ground without asking it again. */
export class Ground {
  private readonly high: Float32Array; private next = 0; private readonly side: number;
  constructor(private readonly tools: SetTools, readonly at: Vec3, private readonly reach: number, private readonly step = .7) {
    this.side = Math.ceil(reach / step) * 2 + 1; this.high = new Float32Array(this.side * this.side).fill(at.y);
  }
  /** Looks up a few more points. */
  learn(count = 12): void {
    const { side, step, at, tools } = this, k = tools.k;
    for (let n = 0; n < count && this.next < side * side; n++, this.next++) {
      const i = this.next % side - (side - 1) / 2, j = Math.floor(this.next / side) - (side - 1) / 2; this.high[this.next] = tools.floor(at.x + i * step * k, at.z + j * step * k, at.y) ?? at.y - 50 * k;
    }
  }
  /** Height at a place in the world. Far below when there is nothing to stand on. */
  height(x: number, z: number): number {
    const { side, step, at, high } = this, k = this.tools.k, mid = (side - 1) / 2, u = Math.min(side - 1.001, Math.max(0, (x - at.x) / (step * k) + mid)), v = Math.min(side - 1.001, Math.max(0, (z - at.z) / (step * k) + mid));
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, h = (p: number, q: number): number => high[q * side + p]!;
    return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b;
  }
}
/** Lays something down flat on a gentle slope. `yaw` is the way its −z looks. */
export function lay(root: Object3D, tools: SetTools, at: Vec3, reach: number, yaw: number, k = tools.k): void {
  const r = reach * k * .8, h = (x: number, z: number): number => tools.floor(at.x + x, at.z + z, at.y) ?? at.y, up = new Vector3((h(-r, 0) - h(r, 0)) / (2 * r), 1, (h(0, -r) - h(0, r)) / (2 * r)).normalize();
  const mid = (h(r, 0) + h(-r, 0) + h(0, r) + h(0, -r) + at.y) / 5; root.position.set(at.x, Math.max(at.y, mid), at.z); root.scale.setScalar(k);
  root.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), up).multiply(new Quaternion().setFromRotationMatrix(new Matrix4().makeRotationY(-yaw)));
}
/** How far something tall must duck, 0 to 1, so the camera always sees the player past it. */
export function inTheWay(at: { x: number; z: number }, radius: number, camera: Vector3, player: Vec3): number {
  const dx = player.x - camera.x, dz = player.z - camera.z, l2 = dx * dx + dz * dz || 1, t = ((at.x - camera.x) * dx + (at.z - camera.z) * dz) / l2; if (t < -.05 || t > .97) return 0;
  const off = Math.hypot(camera.x + dx * t - at.x, camera.z + dz * t - at.z); return 1 - Math.min(1, Math.max(0, (off - radius) / (radius * .7)));
}
/** An open patch beneath something high enough to jump off: a roof, a wall, a stack of crates. Falls back to any open patch nearby. */
export function belowSomethingHigh(tools: SetTools, near: Vec3, reach: number): Vec3 | undefined {
  const { k } = tools;
  for (let far = 4; far <= 20; far += 2) for (let i = 0; i < 12; i++) {
    const a = i * .5236 + far, x = near.x + Math.cos(a) * far * k, z = near.z + Math.sin(a) * far * k, top = tools.floor(x, z, near.y + 6 * k); if (top === undefined || top - near.y < 2.4 * k || top - near.y > 7.6 * k) continue;
    // Room to stand up there, and a clear landing below.
    if (![0, 1, 2, 3].some(j => { const h = tools.floor(x + Math.cos(j * 1.571) * .8 * k, z + Math.sin(j * 1.571) * .8 * k, top); return h !== undefined && Math.abs(h - top) < .4 * k; })) continue;
    const spot = tools.room({ x, y: near.y, z }, reach, 2.4, 6.4, [near]); if (spot) return spot;
  }
  return tools.room(near, reach, 3, 11);
}
