import * as T from 'three';
import type { GiverId, ThingModel } from '../catalogue';
import type { ThingFrame, ThingView } from '../things/kit';
import type { Vec3 } from '../../world/types';
import type { SetFrame, SetTools } from './set';
import { tend, untend } from './tended';

export type Stage = 'caught' | 'walking' | 'home';
export interface Homecomer { readonly index: number; readonly root: T.Group; readonly view: ThingView; at: T.Vector3; yaw: number; speed: number; stage: Stage; /** Seconds in this stage. */ since: number; shaded?: boolean }
interface Options {
  model: ThingModel; giver: GiverId; make: (index: number) => ThingView; pace: number;
  /** Metres from the giver, and how many places there are round them. */
  ring: number; places: number;
  /** Seconds of walking before a far-off one takes a short cut. */
  patience: number;
  /** While it returns true the creature is still with the player; it may move `c.at` and `c.yaw`. */
  held?(c: Homecomer, f: SetFrame): boolean;
  /** Runs every frame before drawing. `near` is what it should think of the player. */
  mood?(c: Homecomer, f: SetFrame): Partial<ThingFrame>;
  /** A short cut, or saying goodbye. */
  vanish?(c: Homecomer): void;
}
const damp = T.MathUtils.damp;
/** Creatures caught in a chase, making their own way back to whoever lost them and settling in a ring round them. */
export class Homecomers {
  readonly root = new T.Group(); readonly all: Homecomer[] = [];
  private things: { readonly model: ThingModel; readonly position: Vec3; readonly yaw: number; readonly state: string }[] = []; private readonly seen = new WeakSet<object>(); private readonly feet = new T.Vector3(); private readonly turn = new T.Quaternion();
  constructor(private readonly tools: SetTools, private readonly o: Options) { tend(tools.kit, o.model); }
  /** The place in the ring that belongs to one of them, right now. */
  spot(index: number, spin = 0): T.Vector3 | undefined {
    const g = this.tools.where(this.o.giver); if (!g) return undefined; const a = (index + .5) / this.o.places * Math.PI * 2 + spin, x = g.x + Math.sin(a) * this.o.ring * this.tools.k, z = g.z + Math.cos(a) * this.o.ring * this.tools.k; return new T.Vector3(x, this.tools.floor(x, z, g.y) ?? g.y, z);
  }
  update(f: SetFrame, { spin = 0, going = 0 }: { spin?: number; going?: number } = {}): void {
    if (f.step) this.things = f.step.things as typeof this.things;
    this.things.forEach((t, index) => { if (t.state !== 'done' || t.model !== this.o.model || this.seen.has(t)) return; this.seen.add(t); const view = this.o.make(index), root = new T.Group(); root.add(view.root); this.root.add(root); this.all.push({ index, root, view, at: new T.Vector3(t.position.x, t.position.y, t.position.z), yaw: t.yaw, speed: 0, stage: 'caught', since: 0 }); });
    for (const c of this.all) {
      c.since += f.dt; const g = this.tools.where(this.o.giver), to = this.spot(c.index, spin);
      if (c.stage === 'caught') { if (!this.o.held?.(c, f)) { c.stage = 'walking'; c.since = 0; } }
      else if (to && g) {
        const dx = to.x - c.at.x, dz = to.z - c.at.z, d = Math.hypot(dx, dz), step = Math.min(d, this.o.pace * f.k * f.dt);
        if (c.stage === 'walking') {
          if (d < .25 * f.k) { c.stage = 'home'; c.since = 0; } else if (c.since > this.o.patience && d > 2 * f.k) { this.o.vanish?.(c); c.at.copy(to); this.settle(c, f); this.o.vanish?.(c); c.stage = 'home'; c.since = 0; }
          else { this.face(c, Math.atan2(dx, -dz), f.dt, 8); c.at.x += dx / d * step; c.at.z += dz / d * step; c.at.y = damp(c.at.y, this.tools.floor(c.at.x, c.at.z, c.at.y) ?? to.y, 12, f.dt); c.speed = damp(c.speed, this.o.pace, 8, f.dt); }
        } else { c.speed = damp(c.speed, 0, 8, f.dt); if (d > .02 * f.k) c.at.lerp(to, 1 - Math.exp(-5 * f.dt)); this.face(c, Math.atan2(g.x - c.at.x, -(g.z - c.at.z)), f.dt, 5); }
      }
      // Far off, nobody can tell whether a hen has a shadow.
      const away = Math.hypot(c.at.x - f.camera.x, c.at.y - f.camera.y, c.at.z - f.camera.z) / f.k, shaded = away < 16; c.root.visible = away < 80;
      if (shaded !== c.shaded) { c.shaded = shaded; c.root.traverse(o => { if (o instanceof T.Mesh) { if (o.userData.casts === undefined) o.userData.casts = o.castShadow; o.castShadow = shaded && o.userData.casts; } }); }
      this.settle(c, f); c.root.scale.setScalar(Math.max(.001, f.k * (1 - going)));
      c.view.update({ time: f.time, dt: f.dt, age: f.age, state: 'idle', speed: c.speed, energy: 1, player: this.feet, over: false, calm: f.reducedMotion, done: 0, goal: 1, clock: 1, roman: f.isRoman, turn: 0, ...this.o.mood?.(c, f) });
    }
  }
  private face(c: Homecomer, to: number, dt: number, rate: number): void { c.yaw += Math.atan2(Math.sin(to - c.yaw), Math.cos(to - c.yaw)) * (1 - Math.exp(-rate * dt)); }
  private settle(c: Homecomer, f: SetFrame): void { c.root.position.copy(c.at); c.root.rotation.y = -c.yaw; this.feet.set(f.player.x, f.player.y, f.player.z).sub(c.at).applyQuaternion(this.turn.setFromAxisAngle(T.Object3D.DEFAULT_UP, c.yaw)).divideScalar(f.k); }
  dispose(): void { untend(this.tools.kit, this.o.model); for (const c of this.all) c.view.dispose?.(); this.all.length = 0; }
}
