import * as T from 'three';
import type { GiverId } from '../catalogue';
import type { Puppet } from './Puppet';
import type { SetFrame, SetTools } from './set';
import { Arms } from './Arms';

/** What the diner is given. The set places nothing: the diner's hands do. `root` rests on the origin, about 30 cm across. */
export interface Meal {
  readonly root: T.Object3D;
  /** One hand to the mouth, a plate in one hand and food in the other, or both hands round a bowl. */
  readonly style: 'hand' | 'plate' | 'bowl';
  readonly bites: number;
  /** Called every frame with bites taken so far and how long ago the last one was. */
  show(bites: number, since: number): void;
}
export interface Mind { /** A card or anything else held up when the food is gone. */ sign?: T.Object3D; /** Colour of the crumbs. */ crumbs: number; /** How far in front of the head bone the mouth is. */ snout?: number }
const ease = (x: number): number => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); }, up = new T.Vector3(0, 1, 0);
const GRAB = .55, BITE = .85;

/** One customer: turns to the player, takes the food, eats it bite by bite, hops, and holds up a score if there is one. */
export class Diner {
  readonly root = new T.Group();
  private arms: Arms | undefined; private t = -1; private eaten = 0; private last = 9; private back = 0; private readonly from = new T.Vector3(); private readonly at = new T.Vector3(); private readonly lip = new T.Vector3(); private readonly q = new T.Quaternion(); private readonly v = new T.Vector3();
  constructor(private readonly tools: SetTools, readonly id: GiverId, private readonly meal: Meal, private readonly mind: Mind) { this.root.visible = false; this.root.add(meal.root); if (mind.sign) { this.root.add(mind.sign); mind.sign.visible = false; } }
  get served(): boolean { return this.t >= 0; }
  /** Seconds from being served to being completely finished. */
  get length(): number { return GRAB + this.meal.bites * BITE + (this.mind.sign ? 5.6 : 1.8); }
  get finished(): boolean { return this.t > this.length; }
  /** Food leaves the player's plate at `from`, in the world. */
  serve(from: T.Vector3): void { if (this.t >= 0) return; this.t = 0; this.from.copy(from); this.root.visible = true; }
  /** Returns false once there is nothing left to do. */
  update(f: SetFrame): boolean {
    if (this.t < 0 || this.finished) { const p = this.back > 0 ? this.tools.puppet(this.id) : undefined; if (p) { this.back -= f.dt; p.relax(f.dt); } this.root.visible = this.t >= 0 && !this.finished; return this.t >= 0 && !this.finished; }
    this.t += f.dt; this.last += f.dt; const p = this.tools.puppet(this.id), here = this.tools.where(this.id); if (!p || !here) { if (this.finished) this.root.visible = false; return true; }
    this.arms ??= new Arms(p.pivot, 1); this.back = 1.5; const { t, meal, mind, arms, at, lip } = this, { k } = f, eating = t - GRAB, over = eating - meal.bites * BITE, chewing = this.last < .5;
    p.face(f.player, f.dt, 5); const joy = over > 0 && over < 1.4 ? Math.abs(Math.sin(over * 6.5)) * (1 - over / 1.6) : 0; p.pivot.position.y = joy * .16 / Math.max(.2, p.root.scale.y / k); const gulp = chewing ? Math.sin(this.last * 26) * .018 * (1 - this.last * 2) : 0; p.pivot.scale.set(1 - gulp, 1 + gulp, 1 - gulp);
    p.pivot.getWorldQuaternion(this.q); const ahead = this.v.set(0, 0, 1).applyQuaternion(this.q).clone(), right = this.v.set(-1, 0, 0).applyQuaternion(this.q).clone(); arms.mouth(lip, (mind.snout ?? .2) * k);
    const tall = Math.max(.35 * k, lip.y - here.y), rest = (out: T.Vector3, side: number, low: number, far: number): T.Vector3 => out.copy(lip).addScaledVector(up, -low * tall).addScaledVector(ahead, far * k).addScaledVector(right, side * k), fade = ease(-over / .25 + 1), lift = ease(t / .4) * fade;
    // Every bite: up to the mouth, a nip at the top, and down again.
    const beat = eating > 0 && over < 0 ? (eating % BITE) / BITE : 0, near = eating > 0 && over < 0 ? ease(beat / .4) * (1 - ease((beat - .55) / .45)) : 0, count = eating <= 0 ? 0 : Math.min(meal.bites, Math.floor(eating / BITE + .55));
    if (count > this.eaten) { this.eaten = count; this.last = 0; this.crumbs(lip, k, f); this.tools.sound('roman-bite', here, .5); }
    meal.show(this.eaten, this.last); const flying = 1 - ease(t / GRAB);
    if (meal.style === 'plate') { rest(at, -.13, .3, .17); const fork = rest(new T.Vector3(), .12, .22, .2); fork.lerp(lip, near * .92); arms.reach(1, fork, lift, { out: .8 }); }
    else rest(at, meal.style === 'hand' ? .06 : 0, .26, .2).lerp(this.v.copy(lip).addScaledVector(ahead, .07 * k).addScaledVector(up, meal.style === 'bowl' ? -.13 * k : -.07 * k), near);
    const held = this.v.copy(at).lerp(this.from, flying); held.y += Math.sin(flying * Math.PI) * .45 * k; meal.root.position.copy(held); meal.root.quaternion.copy(this.q); meal.root.scale.setScalar(k * Math.max(.001, fade * (over > .1 && meal.style === 'hand' ? 0 : 1))); if (meal.style === 'bowl') meal.root.rotateX(-near * .95); else if (meal.style === 'hand') meal.root.rotateX(-.35 * near);
    const grip = (side: number, out: number): void => arms.reach(side, at.clone().addScaledVector(right, side * out * k).addScaledVector(up, -.01 * k), lift, { out: .7, palm: meal.style === 'plate' ? 1 : 0 });
    if (meal.style === 'plate') grip(-1, 0); else if (meal.style === 'bowl') { grip(-1, .16); grip(1, .16); } else grip(1, .05);
    if (mind.sign) { const s = ease((over - 1.1) / .4) * (1 - ease((over - 4.9) / .5)); mind.sign.visible = s > .01; if (s > .01) { const hold = rest(new T.Vector3(), .42, .16, .36); hold.addScaledVector(up, (s - 1) * .3 * k); arms.reach(1, hold, s, { out: .9 }); arms.hand(1, this.v); mind.sign.position.copy(this.v); mind.sign.quaternion.copy(this.q); mind.sign.rotateZ(.07 * Math.sin(f.time * 5) * s); mind.sign.scale.setScalar(k * (s + .18 * Math.sin(s * Math.PI))); } }
    return true;
  }
  private crumbs(at: T.Vector3, k: number, f: SetFrame): void { if (f.reducedMotion) return; for (let i = 0; i < 7; i++) this.tools.glints.emit({ x: at.x, y: at.y, z: at.z, vx: (Math.random() - .5) * 1.3 * k, vy: (.4 + Math.random()) * k, vz: (Math.random() - .5) * 1.3 * k, life: .6, size: .028 * k, colour: this.mind.crumbs, gravity: 6 * k }); }
}
