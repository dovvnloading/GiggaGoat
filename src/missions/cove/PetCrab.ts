import { V } from '../../physics';
import type { Vec3 } from '../../world/types';
import type { Game } from '../../core/Game';

/** Pinchy, the royal baby. He sidles after the goat, fetches what a job needs, and rides on heads. */
export class PetCrab {
  readonly position: Vec3 = V();
  yaw = 0;
  speed = 0;
  /** Sitting on whoever is moving too fast, too high or too wet to follow. */
  carried = true;
  /** Physics time he last pinched something up, hopped on or hopped off. */
  snapAt = -Infinity;
  /** 0 awake, 1 fast asleep. He nods off when nothing happens for a while. */
  nap = 0;
  /** How high his own jump has him right now. */
  leap = 0;
  private leapSpeed = 0;
  private bored = 0;
  private airborne = false;
  private lost = 0;
  private settled = 0;

  constructor(private readonly game: Game) {}

  private hop(carried: boolean): void {
    this.carried = carried;
    this.snapAt = this.game.physics.time;
    this.lost = this.settled = this.speed = 0;
  }
  /** He answers a bleat with a snap. */
  noteBleat(): void { this.snapAt = this.game.physics.time; this.bored = 0; }
  /** Whatever the player does, he has a go at too. */
  private copy(dt: number): void {
    const { goat, missions } = this.game, up = !goat.locomotion.grounded, v = goat.torso.linvel(), busy = up || goat.isRagdoll || Math.hypot(v.x, v.z) > .4 * missions.scale || !!this.game.driver;
    if (up && !this.airborne && !this.carried && v.y > 1 && this.leap === 0) this.leapSpeed = 4.6;
    this.airborne = up;
    if (this.leapSpeed || this.leap) { this.leap = Math.max(0, this.leap + this.leapSpeed * dt); this.leapSpeed = this.leap ? this.leapSpeed - 14 * dt : 0; }
    this.bored = busy ? 0 : this.bored + dt;
    this.nap += ((this.bored > 9 ? 1 : 0) - this.nap) * Math.min(1, dt * (this.bored > 9 ? 1.2 : 6));
  }
  tick(feet: Vec3, dt: number): void {
    this.copy(dt);
    const { game } = this, { goat, missions } = game, k = missions.scale, p = this.position;
    const still = !game.driver && !goat.isRagdoll && goat.locomotion.grounded && !goat.locomotion.isClinging;
    if (this.carried) {
      this.settled = still ? this.settled + dt : 0;
      const side = goat.locomotion.heading + 1.9;
      if (this.settled < .7) return;
      const x = feet.x + Math.sin(side) * 1.3 * k, z = feet.z - Math.cos(side) * 1.3 * k, y = missions.ground.surface(x, z, feet.y);
      if (y === undefined || Math.abs(y - feet.y) > .8 * k) { this.settled = .3; return; }
      Object.assign(p, { x, y, z });
      this.yaw = goat.locomotion.heading;
      this.hop(false);
      return;
    }
    const away = Math.hypot(feet.x - p.x, feet.z - p.z);
    if (game.driver || away > 16 * k || Math.abs(feet.y - p.y) > 5 * k) { this.hop(true); return; }
    // Anything lying about that a job wants gets fetched first.
    const step = missions.step, prize = step?.objective.kind === 'gather' ? missions.nearest(p) : undefined;
    const fetch = prize && Math.hypot(prize.position.x - feet.x, prize.position.z - feet.z) < 7.5 * k ? prize : undefined;
    const heel = goat.locomotion.heading + Math.PI * .72;
    const goal = fetch?.position ?? { x: feet.x + Math.sin(heel) * (1.1 + .4 * goat.size) * k, z: feet.z - Math.cos(heel) * (1.1 + .4 * goat.size) * k };
    const dx = goal.x - p.x, dz = goal.z - p.z, d = Math.hypot(dx, dz);
    if (fetch && d < .6 * k) { this.snapAt = game.physics.time; missions.fetch(fetch); return; }
    const want = d < .25 * k ? 0 : Math.min(10.5, 2 + d / k * 2.6) * k;
    this.speed += (want - this.speed) * Math.min(1, dt * 9);
    if (d > .01 && this.speed > .05) {
      const go = Math.min(d, this.speed * dt), ahead = Math.max(go, .3 * k), ux = dx / d, uz = dz / d;
      const y = missions.ground.surface(p.x + ux * ahead, p.z + uz * ahead, p.y);
      if (y === undefined || Math.abs(y - p.y) > .9 * k) this.lost += dt;
      else {
        p.x += ux * go; p.z += uz * go; p.y += (y - p.y) * Math.min(1, dt * 14);
        this.lost = Math.max(0, this.lost - dt * 2);
      }
      // Crabs walk sideways. He keeps one claw pointing where he is going.
      const face = Math.atan2(ux, -uz) + Math.PI / 2, turn = Math.atan2(Math.sin(face - this.yaw), Math.cos(face - this.yaw));
      this.yaw += turn * Math.min(1, dt * 8);
    }
    if (this.lost > .6) this.hop(true);
  }
}
