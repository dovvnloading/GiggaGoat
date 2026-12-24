import { Vector3, type Object3D } from 'three';
import { min } from '../things/kit';
import { Arm, Limb } from './Limb';

const FINGERS = ['Index', 'Middle', 'Ring', 'Little'] as const, UP = new Vector3(0, 1, 0);
/** Roman holding something thin in his right hand, fingers closed round it: `sing` brings it to his mouth, `up` lifts it over his head. */
export class Fist {
  private readonly arm?: Arm; private readonly near: Limb[] = []; private readonly tips: Limb[] = []; private readonly thumb: Limb[] = []; private weight = 0; private readonly u = new Vector3(); private readonly f = new Vector3(); private readonly a = new Vector3(); private readonly r = new Vector3();
  constructor(body: Object3D) {
    const bone = (name: RegExp): Object3D | undefined => { let found: Object3D | undefined; body.traverse(o => { if (!found && name.test(o.name)) found = o; }); return found; }, limb = (name: string, list: Limb[]): void => { const b = bone(new RegExp('^' + name + '$')), end = b?.children.find(c => /Tip/.test(c.name)); if (b) list.push(new Limb(b, end ? end.position.clone() : b.position.clone())); };
    this.arm = Arm.of({ bone }, 'right'); for (const n of FINGERS) { limb(n + 'R', this.near); limb(n + 'TipR', this.tips); } limb('ThumbR', this.thumb); limb('ThumbTipR', this.thumb);
  }
  /** Raises the hand while `on`. Gives where the fist is, in the world, or nothing when the hand is down. */
  update(dt: number, on: boolean, heading: number, size: number, sway: number, out: Vector3, pose: 'sing' | 'up' = 'sing'): boolean {
    this.weight += ((on ? 1 : 0) - this.weight) * min(1, dt * 7); const w = this.weight > .01 ? this.weight : 0, { u, f, a, r } = this; a.set(Math.sin(heading), 0, -Math.cos(heading)); r.set(-a.z, 0, a.x);
    u.copy(UP).multiplyScalar(-.62).addScaledVector(a, .62).addScaledVector(r, .42 + .05 * sway).normalize(); f.copy(UP).multiplyScalar(.86).addScaledVector(a, .12).addScaledVector(r, -.62).normalize(); if (pose === 'up') { u.copy(UP).multiplyScalar(.72).addScaledVector(a, .3).addScaledVector(r, .5 + .05 * sway).normalize(); f.copy(UP).addScaledVector(a, .08).addScaledVector(r, -.06 + .06 * sway).normalize(); } this.arm?.aim(u, f, w);
    // Fingers go round the front of the microphone and back towards the chest; the thumb closes behind it.
    for (const l of this.near) { l.to.copy(r).multiplyScalar(-.8).addScaledVector(a, .5).addScaledVector(UP, .1); l.weight = w * .9; } for (const l of this.tips) { l.to.copy(a).multiplyScalar(-1).addScaledVector(r, -.35); l.weight = w * .85; } this.thumb.forEach((l, i) => { l.to.copy(r).multiplyScalar(-.7).addScaledVector(UP, .5).addScaledVector(a, i ? .5 : -.1); l.weight = w * .8; });
    if (!this.arm || w < .5) return false; this.arm.fore.end(out); if (this.near[1]) out.lerp(this.near[1].end(this.u), .65); out.addScaledVector(a, -.012 * size).addScaledVector(UP, .01 * size); return true;
  }
  release(): void { this.arm?.release(); for (const l of [...this.near, ...this.tips, ...this.thumb]) l.release(); }
}
