import { clamp, multiplyRotation, Q, yawQuaternion } from '../physics/math';
import type { Vec3 } from '../world/types';
import type { PlayerIntent } from './Game';
import type { Craft } from './IslandTravel';
import type { StuntSound } from './StuntGear';
import { axleFooting } from '../world/vehicle-footing';

// Half track, rear axle Z, front axle Z, front half track. The pizza has a single nose wheel.
const runningGear = {
  tub: [.71, 1.03, -1.03, .71], pizza: [1.05, .82, -1.26, 0],
  duck: [.65, .89, -.86, .65], sofa: [1.06, .89, -.78, 1.06], roller: [.83, .78, -1.27, .94],
} as const;

export function midwayFooting(c: Craft, surface: (x: number, z: number) => number) {
  if (!(c.kind in runningGear)) return;
  const [track, rear, front, nose] = runningGear[c.kind as keyof typeof runningGear];
  const scale = c.scale ?? 1;
  return axleFooting(surface, c.position.x, c.position.z, -c.heading, track * scale, rear * scale, front * scale, nose * scale);
}

export const MIDWAY = {
  tub: {
    name: 'Rocket Bathtub',
    port: 'Dam service road',
    hint: 'Open the taps and ride a burst of bubbles.',
    action: 'fire taps',
    poi: 'the-dam',
    dx: 32,
    dz: -9,
    seat: 0.72,
    speed: 12,
    radius: 1.13,
  },
  frog: {
    name: 'Wind-Up Bullfrog',
    port: 'Hoofington green',
    hint: 'Wind the spring. Release for a running broad jump.',
    action: 'hold to wind / release to leap',
    poi: 'hoofington',
    dx: -28,
    dz: 19,
    seat: 0.96,
    speed: 6.5,
    radius: 1.15,
  },
  pizza: {
    name: 'Deep-Dish Drifter',
    port: 'Downtown pizza run',
    hint: 'Slide through a turn, then release to cash in the boost.',
    action: 'hold through a turn to drift',
    poi: 'downtown-bleatsville',
    dx: -4,
    dz: -32,
    seat: 0.65,
    speed: 17,
    radius: 1.25,
  },
  bumper: {
    name: 'Pinball Bandit',
    port: 'Baa-ardwalk midway',
    hint: 'Ricochet off walls and pop loose props with the plunger.',
    action: 'fire plunger',
    poi: 'baa-ardwalk',
    dx: -19,
    dz: -21,
    seat: 0.53,
    speed: 14,
    radius: 1.05,
  },
  manta: {
    name: 'Moon Manta',
    port: 'Mt. Gigga kite field',
    hint: 'Catch an updraft, then spread the wings to glide.',
    action: 'launch / hold to glide',
    poi: 'mt-gigga',
    dx: 40,
    dz: -28,
    seat: 0.72,
    speed: 15,
    radius: 1.45,
  },
  duck: {
    name: 'Quacktopus Paddle Duck',
    port: 'Baa-ardwalk beach',
    hint: 'Drive off the beach. Paddle faster on the water.',
    action: 'paddle sprint',
    poi: 'baa-ardwalk',
    dx: 30,
    dz: 22,
    seat: 0.72,
    speed: 11,
    radius: 1.2,
  },
  sofa: {
    name: 'Monster Couch',
    port: 'Hoofington moving day',
    hint: 'Floor the recliner and ride on the rear tires.',
    action: 'hold for a wheelie',
    poi: 'hoofington',
    dx: 23,
    dz: -31,
    seat: 0.98,
    speed: 14,
    radius: 1.35,
  },
  roller: {
    name: 'Rainbow Road Roller',
    port: 'Crane Yard paint shed',
    hint: 'Unroll a ribbon of colour. Tap to change the paint.',
    action: 'change paint',
    poi: 'crane-yard',
    dx: -19,
    dz: 31,
    seat: 0.97,
    speed: 10,
    radius: 1.19,
  },
} as const;
export type MidwayId = keyof typeof MIDWAY;
export const midwayIds = Object.keys(MIDWAY) as MidwayId[];
export const isMidway = (id: string | null): id is MidwayId => id !== null && Object.hasOwn(MIDWAY, id);
export const paintPot = [0xf36367, 0xffbc46, 0x58cbbb, 0x72abeb, 0xda83db] as const;
const approach = (a: number, b: number, d: number) => a + clamp(b - a, -d, d);
type Surface = (x: number, z: number) => number;
type Obstacle = (x: number, z: number, r: number, ceiling: number) => number;
export interface PaintStroke {
  x: number;
  leftY: number;
  rightY: number;
  z: number;
  yaw: number;
  at: number;
  color: number;
  width: number;
  start: boolean;
}
export function rideRotation(c: Pick<Craft, 'heading' | 'pitch' | 'bank'>) {
  return multiplyRotation(
    yawQuaternion(-c.heading),
    multiplyRotation(
      Q(Math.sin(c.pitch / 2), 0, 0, Math.cos(c.pitch / 2)),
      Q(0, 0, -Math.sin(c.bank / 2), Math.cos(c.bank / 2)),
    ),
  );
}

/** Fixed-step state of the occupied ride. Paint persists briefly when its driver gets off. */
export class MidwayDrive {
  charge = 0;
  pulse = 0;
  wheel = 0;
  color = 0;
  cooldown = 0;
  submerged = false;
  public trails: PaintStroke[] = [];
  private held = false;
  private sliding = 0;
  private boost = 0;
  private startStroke = true;
  private kick = false;

  reset() {
    this.charge = this.pulse = this.wheel = this.cooldown = this.sliding = this.boost = 0;
    this.held = this.kick = this.submerged = false;
    this.startStroke = true;
  }
  takeKick() {
    const k = this.kick;
    this.kick = false;
    return k;
  }
  expirePaint(time: number) {
    while (this.trails.length && time - this.trails[0]!.at > 10) this.trails.shift();
  }

  tick(
    id: MidwayId,
    c: Craft,
    dt: number,
    input: PlayerIntent,
    sea: number,
    time: number,
    limit: number,
    ground: Surface,
    top: Obstacle,
    sound: (sound: StuntSound, p: Vec3) => void,
  ) {
    const spec = MIDWAY[id],
      p = c.position,
      scale = c.scale ?? 1;
    const steer = clamp(input.moveX ?? 0, -1, 1),
      throttle = clamp(input.moveZ ?? 0, -1, 1);
    const action = !!(input.jump || input.glide),
      tap = action && !this.held,
      release = !action && this.held;
    const floorHere = ground(p.x, p.z);
    const radius = spec.radius * scale;
    const roadAt = (x: number, z: number) => top(x, z, radius, p.y + 1.5 * scale);
    const stepHeight = Math.max(floorHere, p.y) + 0.38;
    const supportAt = (x: number, z: number, terrain: number, r: number) => {
      const roof = top(x, z, r, p.y + 1.5 * scale);
      return Math.max(terrain, roof <= stepHeight ? roof : -Infinity);
    };
    const supportHere = supportAt(p.x, p.z, floorHere, radius);
    const afloat = id === 'duck' && supportHere < sea;
    const grounded = p.y <= Math.max(supportHere, sea) + 0.085 && c.vertical <= 0;
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.boost = Math.max(0, this.boost - dt);
    this.pulse = Math.max(0, this.pulse - dt * 1.65);
    this.expirePaint(time);
    let target = throttle < 0 ? throttle * 5 : throttle * spec.speed;
    let lean = 0,
      pitch = 0,
      gravity = 20;
    switch (id) {
      case 'tub':
        if (tap && !this.cooldown) {
          this.boost = 0.85;
          this.cooldown = 2.4;
          c.speed = Math.max(c.speed, 17);
          c.vertical = Math.max(c.vertical, 4.5);
          sound('bubble-blow', p);
        }
        if (this.boost) {
          target = 25;
          this.pulse = this.boost / 0.85;
          pitch = 0.14;
        }
        break;
      case 'frog':
        if (grounded && action) {
          this.charge = Math.min(1, this.charge + dt * 1.1);
          target *= 0.25;
        }
        if (grounded && release && this.charge) {
          c.vertical = 5 + this.charge * 9;
          c.speed = 5 + this.charge * 8;
          this.boost = 0.6;
          this.pulse = 1;
          sound('winch-zip', p);
        }
        if (!action) this.charge = 0;
        if (!grounded || this.boost) target = Math.max(target, c.speed);
        pitch = clamp(c.vertical * 0.022, -0.19, 0.24);
        break;
      case 'pizza':
        if (action && Math.abs(steer) > 0.16 && Math.abs(c.speed) > 4) {
          this.charge = Math.min(1, this.charge + dt * Math.abs(steer));
          this.sliding = approach(this.sliding, steer * 0.75, dt * 2.1);
        } else this.sliding = approach(this.sliding, 0, dt * 2.8);
        if (release && this.charge > 0.18) {
          this.boost = this.charge * 1.1;
          c.speed += 5 * this.charge;
          sound('jet-burst', p);
        }
        if (!action) this.charge = 0;
        if (this.boost) {
          target = 23;
          this.pulse = this.boost;
        }
        lean = -this.sliding * 0.2;
        break;
      case 'bumper':
        if (tap && !this.cooldown) {
          this.pulse = 1;
          this.cooldown = 0.85;
          this.kick = true;
          c.speed = Math.max(10, c.speed + 3);
          sound('bubble-pop', p);
        }
        break;
      case 'manta':
        if (tap && grounded) {
          c.vertical = 12;
          c.speed = Math.max(9, c.speed);
          this.pulse = 1;
          sound('beacon-call', p);
        }
        if (!grounded && action) {
          gravity = 7;
          c.vertical = Math.max(-2, c.vertical);
          target = Math.max(9, target);
          lean = steer * 0.29;
        }
        pitch = clamp(c.vertical * 0.021, -0.17, 0.23);
        break;
      case 'duck':
        if (action && throttle > 0 && afloat) {
          target = 19;
          this.pulse = 1;
        }
        if (tap) sound('beacon-call', p);
        lean = steer * (afloat ? 0.12 : 0.045);
        break;
      case 'sofa':
        if (action && c.speed > 3) {
          pitch = 0.47;
          target = throttle > 0 ? 19 : target;
          this.pulse = 1;
        }
        if (tap && c.speed > 3) sound('jet-burst', p);
        break;
      case 'roller':
        if (tap) {
          this.color = (this.color + 1) % paintPot.length;
          this.startStroke = true;
          sound('bubble-pop', p);
        }
        break;
    }
    this.held = action;
    c.speed = approach(c.speed, target, dt * (input.sprint ? 18 : throttle || this.boost ? 8 : 10));
    if (input.sprint) c.speed = approach(c.speed, 0, dt * 25);
    const turning =
      (id === 'bumper' ? 2.6 : id === 'frog' ? 2.15 : 1.55) * (id === 'pizza' && action ? 1.32 : 1);
    c.heading += steer * dt * turning * Math.min(1, 0.43 + Math.abs(c.speed) / 4) * (c.speed < -0.2 ? -1 : 1);
    const yaw = c.heading - this.sliding,
      dx = Math.sin(yaw) * c.speed * dt,
      dz = -Math.cos(yaw) * c.speed * dt;
    const nx = clamp(p.x + dx, -limit, limit),
      nz = clamp(p.z + dz, -limit, limit),
      nextGround = ground(nx, nz);
    const nextRoof = roadAt(nx, nz);
    const nextSupport = Math.max(nextGround, nextRoof <= stepHeight ? nextRoof : -Infinity);
    const blocked =
      nextRoof > stepHeight ||
      nextGround > stepHeight ||
      (nextSupport < sea - 0.14 && id !== 'duck' && p.y < sea + 0.9);
    if (blocked) {
      if (id === 'bumper' && Math.abs(c.speed) > 3) {
        const hitX = roadAt(nx, p.z) > stepHeight || ground(nx, p.z) > stepHeight;
        const hitZ = roadAt(p.x, nz) > stepHeight || ground(p.x, nz) > stepHeight;
        c.heading = hitX === hitZ ? c.heading + Math.PI : hitX ? -c.heading : Math.PI - c.heading;
        c.speed *= 0.8;
        this.pulse = 1;
        this.kick = true;
        sound('bubble-pop', p);
      } else c.speed = 0;
    } else {
      p.x = nx;
      p.z = nz;
    }
    const support = blocked ? supportHere : nextSupport;
    const floor = Math.max(support, sea);
    this.submerged = id === 'duck' && support < sea;
    c.vertical -= gravity * dt;
    p.y = Math.max(floor, p.y + c.vertical * dt);
    if (p.y <= floor + 0.001) c.vertical = 0;
    let slopePitch = 0;
    if (p.y <= floor + 0.12 && !this.submerged) {
      const fit = midwayFooting(c, (x, z) => supportAt(x, z, ground(x, z), 0));
      if (fit) {
        slopePitch = clamp(fit.pitch, -.32, .32);
        pitch += slopePitch;
        lean -= clamp(fit.roll, -.32, .32);
        if (c.vertical === 0) p.y = Math.max(sea, clamp(fit.y, floor - .16 * scale, floor + .16 * scale));
      } else {
        const span = 1.1 * scale,
          fx = Math.sin(c.heading) * span,
          fz = -Math.cos(c.heading) * span;
        pitch += clamp(
          Math.atan2(ground(p.x + fx, p.z + fz) - ground(p.x - fx, p.z - fz), 2 * span),
          -0.32,
          0.32,
        );
      }
    }
    if (id === 'pizza') lean -= steer * Math.min(1, Math.abs(c.speed) / 12) * 0.075;
    c.bank = approach(c.bank, lean, dt * 1.4);
    c.pitch = approach(c.pitch, pitch, dt * 1.8);
    c.lift =
      this.submerged
        ? -clamp((sea - support) / scale, 0, 0.35)
        : id === 'sofa'
          ? Math.max(0, Math.sin(Math.min(0.47, c.pitch - slopePitch)) * 0.89)
          : 0;
    this.wheel += (c.speed * dt) / scale;
    if (id === 'roller' && Math.abs(c.speed) > 0.35 && p.y <= support + 0.085) {
      const x = p.x + Math.sin(c.heading) * 1.28 * scale,
        z = p.z - Math.cos(c.heading) * 1.28 * scale;
      const last = this.trails.at(-1);
      if (!last || this.startStroke || Math.hypot(last.x - x, last.z - z) > 0.45) {
        const wx = Math.cos(c.heading) * 0.92 * scale,
          wz = Math.sin(c.heading) * 0.92 * scale;
        this.trails.push({
          x,
          leftY: supportAt(x - wx, z - wz, ground(x - wx, z - wz), 0) + 0.024,
          rightY: supportAt(x + wx, z + wz, ground(x + wx, z + wz), 0) + 0.024,
          z,
          yaw: c.heading,
          at: time,
          color: paintPot[this.color]!,
          width: 1.84 * scale,
          start: this.startStroke || !last || time - last.at > 1,
        });
        this.startStroke = false;
        if (this.trails.length > 300) this.trails.shift();
      }
    }
  }
}
