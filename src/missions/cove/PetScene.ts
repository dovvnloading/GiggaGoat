import * as T from 'three';
import type { Game } from '../../core/Game';
import { CrabRig } from '../Crab';
import type { MissionFrame, MissionSound } from '../MissionScene';

const { clamp } = T.MathUtils, { sin, PI } = Math;
/** Pinchy out and about: trotting beside the player, or riding between the goat's horns or on Roman's shoulder. */
export class PetScene {
  readonly root = new T.Group();
  private rig?: CrabRig;
  private snapped = -Infinity; private seat = 1;
  private readonly at = new T.Vector3(); private readonly turn = new T.Quaternion(); private readonly shift = new T.Vector3(); private readonly level = new T.Quaternion();
  constructor(private readonly game: Game, private readonly material: T.Material, private readonly sound: MissionSound) { this.root.name = 'Pinchy'; }

  /** `hugging` is true while he is still being caught: the runaway is on screen, so this one waits. */
  update(frame: MissionFrame, hugging: boolean): void {
    const pet = this.game.missions.pet, k = this.game.missions.scale, { time, dt, mounts, size } = frame; this.root.visible = !!pet && frame.active && !hugging;
    if (!pet || !this.root.visible) return;
    if (!this.rig) { this.rig = new CrabRig(this.material, false); this.root.add(this.rig.root); }
    const { root } = this.rig, age = time - pet.snapAt, hop = age >= 0 && age < .45 ? sin(age / .45 * PI) : 0;
    if (pet.snapAt !== this.snapped) { if (this.snapped > -Infinity) this.sound('crab-snap', pet.carried ? frame.player : pet.position, .5, .5); this.snapped = pet.snapAt; }
    this.seat += ((pet.carried ? 1 : 0) - this.seat) * Math.min(1, dt * 9);
    if (pet.carried) {
      // He rides the bone itself, so he tips and bobs with whoever is carrying him.
      const roman = frame.isRoman, bone = roman ? mounts.back : mounts.head; bone.getWorldPosition(this.at); bone.getWorldQuaternion(this.turn);
      this.shift.set(...((roman ? [.158, .287, -.13] : [0, -.085, .57]) as [number, number, number])).multiplyScalar(size * k).applyQuaternion(this.turn);
      root.position.copy(this.at).add(this.shift); root.position.y += hop * .25 * k;
      root.quaternion.copy(this.turn).multiply(this.level.setFromAxisAngle(this.shift.set(0, 1, 0), PI)); root.scale.setScalar((roman ? .078 : .17) * k * size);
    } else {
      const p = pet.position; root.position.set(p.x, p.y + (.45 * hop + pet.leap - .06 * pet.nap) * k, p.z); root.rotation.set(0, PI - pet.yaw, 0); root.scale.setScalar(.3 * k);
    }
    this.rig.pose(time, dt, { walk: pet.carried ? 0 : -clamp(pet.speed / (5 * k), 0, 1), open: hop, cheer: Math.max(hop * .8, clamp(pet.leap, 0, 1)), blink: pet.nap, crouch: pet.carried ? .55 : pet.nap, look: pet.carried ? sin(time * .8) * .7 : .5 * sin(time * .6), lookUp: pet.carried ? 0 : .5 * (1 - pet.nap) });
  }
  dispose(): void { this.rig?.dispose(); this.root.clear(); }
}
