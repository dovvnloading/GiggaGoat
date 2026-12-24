import * as T from 'three';
import { gull } from '../things/birds';
import type { ThingView } from '../things/kit';
import type { SetFrame, SetTools } from './set';

/** A gull with somewhere to be. It flies from place to place in an arc and does as it likes in between. */
export class Gull {
  readonly root = new T.Group(); readonly at = new T.Vector3(); yaw = 0;
  private readonly view: ThingView; private from = new T.Vector3(); private to = new T.Vector3(); private t = 1; private length = 1; private high = 1; private readonly feet = new T.Vector3(); private readonly turn = new T.Quaternion();
  constructor(tools: SetTools, id: number) { this.view = gull(tools.kit, id, 'guest'); this.root.add(this.view.root); }
  get flying(): boolean { return this.t < 1; }
  fly(to: T.Vector3, k: number, { pace = 6, high = 1.4 } = {}): void { this.from.copy(this.at); this.to.copy(to); this.t = 0; this.length = Math.max(.5, this.from.distanceTo(to) / (pace * k)); this.high = high * k; }
  /** `mood` 'idle' struts and thinks about chips; 'held' sulks. `look` is where it faces once it has landed. */
  update(f: SetFrame, mood: 'idle' | 'held', look?: { x: number; z: number }): void {
    if (this.t < 1) { this.t = Math.min(1, this.t + f.dt / this.length); const e = this.t * this.t * (3 - 2 * this.t); this.at.lerpVectors(this.from, this.to, e); this.at.y += Math.sin(e * Math.PI) * this.high; this.face(Math.atan2(this.to.x - this.from.x, -(this.to.z - this.from.z)), f.dt, 9); }
    else if (look) this.face(Math.atan2(look.x - this.at.x, -(look.z - this.at.z)), f.dt, 4);
    this.root.position.copy(this.at); this.root.rotation.y = -this.yaw; this.root.scale.setScalar(f.k); this.feet.set(f.player.x, f.player.y, f.player.z).sub(this.at).applyQuaternion(this.turn.setFromAxisAngle(T.Object3D.DEFAULT_UP, this.yaw)).divideScalar(f.k);
    this.view.update({ time: f.time, dt: f.dt, age: f.age, state: this.flying ? 'held' : mood, speed: this.flying ? 5 : 0, energy: 1, player: this.feet, over: false, calm: f.reducedMotion, done: 0, goal: 1, clock: 1, roman: f.isRoman, turn: 0 });
  }
  private face(to: number, dt: number, rate: number): void { this.yaw += Math.atan2(Math.sin(to - this.yaw), Math.cos(to - this.yaw)) * (1 - Math.exp(-rate * dt)); }
}
