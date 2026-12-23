import { V, add, mul, type Vec3 } from '../physics';
import type { Game, PlayerIntent } from '../core/Game';
import type { ToyId } from '../core/Toybox';

export interface FlyingChicken { position: Vec3; velocity: Vec3; age: number; returning: boolean; bonks: number }
const BEAT = 60 / 124, BEATS = 16, FLOAT_SECONDS = 8, CHICKEN_SPEED = 21;

/** Rules for the toys islanders give away. None of them adds a physics body. */
export class GiftToys {
  chicken?: FlyingChicken;
  /** The boombox sits where it was dropped while the beat plays. */
  boombox?: { position: Vec3; heading: number };
  beats = 0;
  /** Physics time of the last thump, for the speaker cones. */
  thumpAt = -Infinity;
  float = 0;
  /** The last confetti shot, for the view. */
  shot?: { at: number; from: Vec3; facing: Vec3 };
  private nextBeat = 0;
  private nextBonk = 0;

  constructor(private readonly game: Game, private readonly cue: (toy: ToyId, position: Vec3, strength: number) => void,
    private readonly shove: (centre: Vec3, radius: number, power: number) => number) {}

  get active(): boolean { return !!this.chicken || this.beats > 0 || this.float > 0; }
  status(id: ToyId): string | undefined {
    if (id === 'chicken' && this.chicken) return 'FLYING';
    if (id === 'boombox' && this.beats) return 'BEAT ' + this.beats;
    if (id === 'balloons' && this.float > 0) return 'FLOAT ' + Math.ceil(this.float) + 's';
    return undefined;
  }
  reset(): void { this.chicken = this.boombox = undefined; this.beats = this.float = 0; }

  throwChicken(facing: Vec3, pitch: number): void {
    const { goat } = this.game, flat = Math.cos(pitch);
    this.chicken = { position: add(goat.head.translation(), mul(facing, .6 * goat.size)), age: 0, returning: false, bonks: 0,
      velocity: V(facing.x * flat * CHICKEN_SPEED, -Math.sin(pitch) * CHICKEN_SPEED + 1.5, facing.z * flat * CHICKEN_SPEED) };
  }
  dropBeat(): void {
    const { goat } = this.game, p = goat.torso.translation(), a = goat.locomotion.heading + 1.15;
    const x = p.x + Math.sin(a) * 1.5 * goat.size, z = p.z - Math.cos(a) * 1.5 * goat.size;
    const floor = this.game.physics.raycast(V(x, p.y + .5, z), V(0, -1, 0), 6, { predicate: c => !goat.ownsBody(c.parent()) });
    this.boombox = { position: V(x, floor?.point.y ?? p.y - .92 * goat.size, z), heading: goat.locomotion.heading };
    this.beats = BEATS;
    this.nextBeat = this.game.physics.time;
  }
  inflate(): void { this.float = FLOAT_SECONDS; }
  blast(facing: Vec3): void {
    const { goat } = this.game;
    this.shot = { at: this.game.physics.time, from: add(goat.head.translation(), mul(facing, .7 * goat.size)), facing: { ...facing } };
  }

  tick(dt: number, input: PlayerIntent): void {
    const { goat, physics } = this.game, now = physics.time;
    if (this.chicken) this.fly(this.chicken, dt, now);
    if (this.beats && now >= this.nextBeat && this.boombox) {
      this.nextBeat += BEAT;
      this.thumpAt = now;
      const strong = this.beats % 4 === 0;
      this.beats--;
      this.shove(add(this.boombox.position, V(0, -.4, 0)), strong ? 9 : 6, strong ? .3 : .12);
      this.cue('boombox', this.boombox.position, strong ? 1.4 : .8);
      if (!this.beats) this.boombox = undefined;
    }
    if (this.float > 0) {
      this.float = Math.max(0, this.float - dt);
      if (!goat.isRagdoll) {
        const v = goat.torso.linvel(), climb = input.jump || input.glide ? 3.6 : -1.1;
        const lift = Math.max(-46 * dt, Math.min(46 * dt, climb - v.y));
        if (!goat.locomotion.grounded || climb > 0) goat.applyVelocityChange(V(0, lift, 0));
      }
      if (!this.float) this.cue('balloons', goat.torso.translation(), .6);
    }
  }

  private fly(chicken: FlyingChicken, dt: number, now: number): void {
    const { goat, physics } = this.game, home = goat.head.translation();
    chicken.age += dt;
    const p = chicken.position, v = chicken.velocity;
    if (!chicken.returning && chicken.age > .62) chicken.returning = true;
    if (chicken.returning) {
      const dx = home.x - p.x, dy = home.y - p.y, dz = home.z - p.z, d = Math.hypot(dx, dy, dz) || 1;
      if (d < 1.1 * goat.size || chicken.age > 4) { this.chicken = undefined; this.cue('chicken', home, .5); return; }
      const pull = Math.min(1, dt * 7), speed = CHICKEN_SPEED * 1.05;
      v.x += (dx / d * speed - v.x) * pull; v.y += (dy / d * speed - v.y) * pull; v.z += (dz / d * speed - v.z) * pull;
    } else v.y -= 3 * dt;
    const step = Math.hypot(v.x, v.y, v.z) * dt;
    // It bounces off solid things on the way out and flaps straight over them on the way home.
    const hit = chicken.returning ? null : physics.raycast(p, v, step + .25, { predicate: c => !goat.ownsBody(c.parent()) });
    if (hit) { chicken.returning = true; this.bonk(chicken, now); return; }
    p.x += v.x * dt; p.y += v.y * dt; p.z += v.z * dt;
    if (now >= this.nextBonk && this.shove(p, 1.7, .32)) this.bonk(chicken, now, false);
  }
  private bonk(chicken: FlyingChicken, now: number, shove = true): void {
    this.nextBonk = now + .22;
    chicken.bonks++;
    if (shove) this.shove(chicken.position, 2.2, .45);
    this.cue('chicken', chicken.position, 1);
  }
}
