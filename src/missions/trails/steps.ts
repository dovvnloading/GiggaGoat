import type { Vec3 } from '../../world/types';

/** One foot, paw or wheel touching down. `side` is −1 for left, 1 for right. */
export interface Step extends Vec3 { yaw: number; side: number; speed: number; kind: 'hoof' | 'boot' | 'wheel'; size: number; count: number; /** Laid on water, where nothing leaves a mark. */ wet?: boolean }
/** How the player is moving this frame, whatever they are riding. */
export interface Motion { feet: Vec3; vx: number; vy: number; vz: number; speed: number; yaw: number; size: number; grounded: boolean; kind: Step['kind']; /** Half the width of the back axle and how far behind the middle it is, when on wheels. */ axle?: readonly [half: number, back: number] }

/** Sideways and forward, in metres for a goat of size one, in the order the feet land. */
const FEET: Record<Step['kind'], readonly (readonly [side: number, ahead: number])[]> = {
  hoof: [[-.17, .42], [.17, -.4], [.17, .42], [-.17, -.4]],
  boot: [[-.11, .04], [.11, .04]],
  wheel: [[-.85, -1.15], [.85, -1.15]],
};
/** Turns a moving player into footfalls, spaced by distance so they are right at every speed. */
export class Stepper {
  private gone = 0; private next = 0; private count = 0; private last?: Vec3;
  readonly motion: Motion = { feet: { x: 0, y: 0, z: 0 }, vx: 0, vy: 0, vz: 0, speed: 0, yaw: 0, size: 1, grounded: true, kind: 'hoof' };

  update(feet: Vec3, yaw: number, size: number, grounded: boolean, kind: Step['kind'], dt: number, land: (step: Step) => void, gear?: readonly [half: number, back: number]): void {
    const m = this.motion, { last } = this; m.feet = feet; m.yaw = yaw; m.size = size; m.grounded = grounded; m.kind = kind; m.axle = gear; this.last = { ...feet };
    const dx = last ? feet.x - last.x : 0, dy = last ? feet.y - last.y : 0, dz = last ? feet.z - last.z : 0, moved = Math.hypot(dx, dz);
    // A teleport is not a stride.
    if (!last || dt <= 0 || moved > 6 * size + 3) { m.vx = m.vy = m.vz = m.speed = 0; return; }
    const k = 1 - Math.exp(-14 * dt); m.vx += (dx / dt - m.vx) * k; m.vy += (dy / dt - m.vy) * k; m.vz += (dz / dt - m.vz) * k; m.speed = Math.hypot(m.vx, m.vz);
    if (!grounded || m.speed < .35 * size) return;
    const pattern = FEET[kind], stride = (kind === 'hoof' ? .3 + .035 * m.speed : kind === 'boot' ? .62 + .05 * m.speed : .65) * size;
    this.gone += moved; if (this.gone < stride) return;
    this.gone = Math.min(this.gone - stride, stride * .5);
    const foot = this.next++, [side, ahead] = gear ? [foot % 2 ? gear[0] : -gear[0], -gear[1]] : pattern[foot % pattern.length]!, s = Math.sin(yaw), c = Math.cos(yaw);
    land({ x: feet.x + (c * side + s * ahead) * size, y: feet.y + (gear ? Math.max(-.7, Math.min(.7, m.vy / m.speed)) * ahead * size : 0), z: feet.z + (s * side - c * ahead) * size, yaw, side: Math.sign(side), speed: m.speed, kind, size, count: this.count++ });
  }
}
