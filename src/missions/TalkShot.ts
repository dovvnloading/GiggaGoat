import { Matrix4, Quaternion, Vector3, type PerspectiveCamera } from 'three';
import type { Vec3 } from '../physics';

export interface Pair { player: Vec3; playerHeight: number; speaker: Vec3; speakerHeight: number; /** Which way somebody who stays in their seat is looking. */ face?: number; /** True when something solid stands between two points. */ blocked?(from: Vec3, to: Vec3): boolean }
const UP = new Vector3(0, 1, 0), ease = (x: number): number => x * x * (3 - 2 * x);
/**
 * Frames a chat: both people from the side, in the clear part of the picture above the speech panel.
 * It only moves the picture. The player's own camera angle is untouched, so closing the chat eases straight back to it.
 */
export class TalkShot {
  private blend = 0; private id?: string;
  private readonly place = new Vector3(); private readonly turn = new Quaternion();
  private readonly a = new Vector3(); private readonly b = new Vector3(); private readonly middle = new Vector3(); private readonly side = new Vector3(); private readonly look = new Matrix4();

  /** True while the picture is still travelling, so a paused game keeps drawing smoothly. */
  get moving(): boolean { return this.blend > 0 && this.blend < 1; }
  get settled(): boolean { return this.blend === 1; }
  /** How far into the chat the picture is, from 0 to 1. */
  get amount(): number { return ease(this.blend); }
  /** Call after the usual camera has been placed. `clear` is the share of the picture above the panel. Returns what both people stand around while the shot is on. */
  update(camera: PerspectiveCamera, pair: Pair | undefined, id: string | undefined, clear: number, dt: number, ground: (x: number, z: number) => number, still: boolean): Vector3 | undefined {
    if (pair && id) { if (id !== this.id) { this.id = id; this.aim(camera, pair, clear, ground); } this.blend = still ? 1 : Math.min(1, this.blend + dt / .55); }
    else { this.blend = still ? 0 : Math.max(0, this.blend - dt / .4); if (!this.blend) this.id = undefined; }
    if (!this.blend) return undefined;
    const t = ease(this.blend); camera.position.lerp(this.place, t); camera.quaternion.slerp(this.turn, t); return this.middle;
  }
  private aim(camera: PerspectiveCamera, { player, playerHeight, speaker, speakerHeight, face, blocked }: Pair, clear: number, ground: (x: number, z: number) => number): void {
    const a = this.a.set(player.x, player.y, player.z), b = this.b.set(speaker.x, speaker.y, speaker.z), tall = Math.max(playerHeight, speakerHeight);
    const apart = Math.hypot(b.x - a.x, b.z - a.z), wide = apart + .55 * (playerHeight + speakerHeight) + .4 * tall, half = Math.tan(camera.fov * Math.PI / 360);
    this.side.set(-(b.z - a.z), 0, b.x - a.x); if (apart < .01) this.side.set(0, 0, 1); this.side.normalize();
    // Stay on the side the player is already looking from, turned a little towards the person talking so their face shows.
    if (this.side.dot(this.middle.copy(camera.position).sub(a)) < 0) this.side.negate();
    const feet = Math.min(a.y, b.y), top = Math.max(a.y + playerHeight, b.y + speakerHeight), far = Math.max((top - feet) * 1.52 / (2 * half * clear), wide / (2 * half * camera.aspect * .82));
    this.middle.copy(a).add(b).multiplyScalar(.5).setY((top + feet) / 2);
    // From the other side instead, when that is where the face is or when a wall or a post stands in front of them here.
    const near = this.side.clone(), lean = apart > .01 ? a.clone().sub(b).setY(0).normalize() : new Vector3(), at = this.place; let best = -Infinity;
    // Somebody in their seat with their back to the player is seen from the side, clear of whoever sits opposite.
    for (const sign of [1, -1]) for (const share of face === undefined ? [.42] : [.42, -.5]) {
      const side = near.clone().multiplyScalar(sign).addScaledVector(lean, share).normalize(), spot = this.middle.clone().addScaledVector(side, far);
      spot.y = Math.max(this.middle.y + .16 * far, ground(spot.x, spot.z) + .35 * tall);
      const hidden = !blocked ? 0 : Number(blocked(spot, { x: b.x, y: b.y + speakerHeight * .8, z: b.z })) * 1.2 + Number(blocked(spot, { x: a.x, y: a.y + playerHeight * .7, z: a.z })) * .6;
      const score = (sign > 0 ? .5 : 0) - hidden + (face === undefined ? 0 : 1.5 * (side.x * Math.sin(face) + side.z * Math.cos(face)));
      if (score > best) { best = score; at.copy(spot); }
    }
    // The middle of the clear part sits this far above the middle of the whole picture.
    const drop = Math.atan(half * (1 - clear)); this.look.lookAt(at, this.middle, UP); this.turn.setFromRotationMatrix(this.look).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -drop));
  }
}
