import { clamp, multiplyRotation, Q, yawQuaternion } from '../physics/math';
import type { Vec3 } from '../world/types';
import type { PlayerIntent } from './Game';
import type { Craft } from './IslandTravel';
import type { StuntSound } from './StuntGear';
import { axleFooting } from '../world/vehicle-footing';
import { CAR_IDS, type CarId } from '../missions/catalogue';

// Half track, rear axle Z, front axle Z, front half track. The pizza has a single nose wheel.
const runningGear = {
  tub: [.71, 1.03, -1.03, .71], pizza: [1.05, .82, -1.26, 0],
  duck: [.65, .89, -.86, .65], sofa: [1.06, .89, -.78, 1.06], roller: [.83, .78, -1.27, .94],
  hotrod: [.86, 1.02, -1.3, .74], banana: [.74, 1.02, -1.08, .74], icecream: [.8, 1.04, -1.12, .8],
  monster: [1.12, 1.2, -1.2, 1.12], limo: [.82, 1.78, -1.86, .82],
 // No wheels, but its cushion leans with the hill the same way.
 saucer: [1.1, .9, -.9, 1.1],
} as const;

/** Half track and rear axle, so a trail comes from the wheels it says it comes from. */
export const rearWheels = (kind: string): readonly [half: number, back: number] =>
  kind in runningGear ? [runningGear[kind as keyof typeof runningGear][0], runningGear[kind as keyof typeof runningGear][1]] : [.7, 1];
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
  // The goat's own cars. They stay under a dust sheet at home until a mission hands over the keys.
  hotrod: {
    name: 'Flame Grilled',
    port: 'Your garage',
    hint: 'Aunt Gertrude’s hot rod. Hold the nitro and cook the road.',
    action: 'hold for flame nitro',
    poi: 'hoofington',
    dx: -58,
    dz: -36,
    seat: 0.74,
    speed: 17,
    radius: 1.25,
  },
  banana: {
    name: 'Banana Splitter',
    port: 'Your garage',
    hint: 'Peel through a corner, then let go for a slippery boost.',
    action: 'hold through a turn to peel out',
    poi: 'hoofington',
    dx: -62,
    dz: -36,
    seat: 0.78,
    speed: 16,
    radius: 1.2,
  },
  icecream: {
    name: 'Brain Freeze',
    port: 'Your garage',
    hint: 'Fire a scoop. Anything in front of the van gets dessert.',
    action: 'fire a scoop',
    poi: 'hoofington',
    dx: -66,
    dz: -36,
    seat: 0.92,
    speed: 14,
    radius: 1.3,
  },
  monster: {
    name: 'Hoof Crusher',
    port: 'Your garage',
    hint: 'Drives over things other cars drive round. Tap to leap.',
    action: 'monster leap',
    poi: 'hoofington',
    dx: -70,
    dz: -36,
    seat: 1.62,
    speed: 15,
    radius: 1.5,
  },
  saucer: {
    name: 'Grazing Saucer',
    port: 'Your garage',
    hint: 'Floats over grass, roads and the open sea. Hold to rise.',
    action: 'hold to rise',
    poi: 'hoofington',
    dx: -74,
    dz: -36,
    seat: 0.7,
    speed: 17,
    radius: 1.4,
  },
  limo: {
    name: 'Disco Limo',
    port: 'Your garage',
    hint: 'Too long, too shiny, too loud. Tap to change the lights.',
    action: 'hit the lights',
    poi: 'hoofington',
    dx: -78,
    dz: -36,
    seat: 0.72,
    speed: 16,
    radius: 1.35,
  },
} as const;
export type MidwayId = keyof typeof MIDWAY;
export const midwayIds = Object.keys(MIDWAY) as MidwayId[];
/** The six cars that live at the goat's house. */
export const isGarage = (id: string | null): id is CarId => (CAR_IDS as readonly (string | null)[]).includes(id);
/** Rides anybody can borrow from their stands around the island. */
export const fairIds = midwayIds.filter((id): id is Exclude<MidwayId, CarId> => !isGarage(id));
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
  /** −1 left to 1 right, eased exactly like Roman's hands on the wheel. */
  steer = 0;
  public trails: PaintStroke[] = [];
  private held = false;
  private sliding = 0;
  private boost = 0;
  private startStroke = true;
  private kick = false;

  /** A fresh hot rod starts with a full tank. */
  reset(id?: MidwayId) {
    this.steer = 0;
    this.charge = this.pulse = this.wheel = this.cooldown = this.sliding = this.boost = 0;
    this.held = this.kick = this.submerged = false;
    this.startStroke = true;
    if (id === 'hotrod') this.charge = 1;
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
    this.steer += (steer - this.steer) * (1 - Math.exp(-9 * dt));
    const action = !!(input.jump || input.glide),
      tap = action && !this.held,
      release = !action && this.held;
    const floorHere = ground(p.x, p.z);
    const radius = spec.radius * scale;
    const roadAt = (x: number, z: number) => top(x, z, radius, p.y + 1.5 * scale);
    // Monster tyres roll straight over crates, kerbs and garden walls.
    const stepHeight = Math.max(floorHere, p.y) + (id === 'monster' ? 1.2 : 0.38);
    const supportAt = (x: number, z: number, terrain: number, r: number) => {
      const roof = top(x, z, r, p.y + 1.5 * scale);
      return Math.max(terrain, roof <= stepHeight ? roof : -Infinity);
    };
    const supportHere = supportAt(p.x, p.z, floorHere, radius);
    const afloat = id === 'duck' && supportHere < sea, crossesWater = id === 'duck' || id === 'saucer';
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
      case 'banana':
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
      case 'hotrod':
        // The tank empties in about two seconds and refills while it coasts.
        if (tap && this.cooldown === 0 && this.charge > 0.2) sound('jet-burst', p);
        if (action && this.charge > 0 && this.cooldown === 0) {
          this.charge = Math.max(0, this.charge - dt * 0.45);
          if (!this.charge) this.cooldown = 1.4;
          target = 27;
          c.speed = Math.max(c.speed, Math.min(20, c.speed + dt * 22));
          this.pulse = 1;
          pitch = 0.075;
        } else this.charge = Math.min(1, this.charge + dt * 0.24);
        break;
      case 'icecream':
        if (tap && !this.cooldown) {
          this.pulse = 1;
          this.cooldown = 0.7;
          this.kick = true;
          this.color = (this.color + 1) % paintPot.length;
          sound('bubble-pop', p);
        }
        break;
      case 'monster':
        if (tap && grounded) {
          c.vertical = 10.5;
          this.pulse = 1;
          sound('jet-burst', p);
        }
        if (!grounded) target = Math.max(target, c.speed);
        pitch = clamp(c.vertical * 0.03, -0.26, 0.3);
        break;
      case 'saucer': {
        const height = p.y - Math.max(supportHere, sea);
        if (tap) sound('beacon-call', p);
        gravity = 6;
        if (action) {
          // It climbs gently to a hover about seven metres up.
          c.vertical = approach(c.vertical, clamp((7 - height) * 1.4, -2, 5.5), dt * 26);
          gravity = 0;
          this.pulse = Math.max(this.pulse, 0.7);
        } else c.vertical = Math.max(-4.5, c.vertical);
        lean = steer * 0.2;
        pitch = clamp(-c.speed * 0.006, -0.12, 0.08);
        break;
      }
      case 'limo':
        if (tap) {
          this.color = (this.color + 1) % paintPot.length;
          this.pulse = 1;
          sound('beacon-call', p);
        }
        break;
    }
    this.held = action;
    c.speed = approach(c.speed, target, dt * (input.sprint ? 18 : throttle || this.boost ? 8 : 10));
    if (input.sprint) c.speed = approach(c.speed, 0, dt * 25);
    const turning =
      (id === 'bumper' ? 2.6 : id === 'frog' ? 2.15 : id === 'limo' ? 1.32 : id === 'saucer' ? 1.9 : 1.55) *
      ((id === 'pizza' || id === 'banana') && action ? 1.32 : 1);
    c.heading += steer * dt * turning * Math.min(1, 0.43 + Math.abs(c.speed) / 4) * (c.speed < -0.2 ? -1 : 1);
    const yaw = c.heading - this.sliding,
      dx = Math.sin(yaw) * c.speed * dt,
      dz = -Math.cos(yaw) * c.speed * dt;
    const nx = clamp(p.x + dx, -limit, limit),
      nz = clamp(p.z + dz, -limit, limit),
      nextGround = ground(nx, nz);
    const nextRoof = roadAt(nx, nz);
    const nextSupport = Math.max(nextGround, nextRoof <= stepHeight ? nextRoof : -Infinity);
    // Traffic can roll into a car that is standing still. From inside another car, any way with open road a car's length off is allowed.
    const way = Math.hypot(dx, dz) || 1;
    const escaping = nextRoof > stepHeight && roadAt(p.x, p.z) > stepHeight &&
      [1.2, 2.2, 3.2, 4.2].some(far => top(p.x + (dx / way) * far * scale, p.z + (dz / way) * far * scale, radius * 0.35, p.y + 1.5 * scale) <= stepHeight);
    const blocked =
      (nextRoof > stepHeight && !escaping) ||
      nextGround > stepHeight ||
      (nextSupport < sea - 0.14 && !crossesWater && p.y < sea + 0.9);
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
    const falling = c.vertical;
    // A garage car standing on its wheels stays on them. Only a real drop or a jump lets gravity have it.
    // It is the axles that count: a car can straddle a ledge that has already gone from under its middle.
    const garage = isGarage(id), steepest = garage ? .72 : .32, give = (garage ? .45 : .16) * scale;
    const stance = () => midwayFooting(c, (x, z) => supportAt(x, z, ground(x, z), 0));
    const stood = garage && falling === 0 ? stance() : undefined;
    const planted = !!stood && p.y - clamp(stood.y, floor - give, floor + give) <= .17 * scale + Math.abs(c.speed) * dt * .75;
    if (!planted) c.vertical -= gravity * dt;
    p.y = planted ? floor : Math.max(floor, p.y + c.vertical * dt);
    if (id === 'monster' && falling < -4 && p.y <= floor + 0.001) {
      // A proper landing flattens whatever is loose nearby.
      this.pulse = 1;
      this.kick = true;
      sound('bubble-pop', p);
    }
    if (p.y <= floor + 0.001) c.vertical = 0;
    let slopePitch = 0;
    if (p.y <= floor + 0.12 && !this.submerged) {
      const fit = stood ?? stance();
      if (fit) {
        slopePitch = clamp(fit.pitch, -steepest, steepest);
        pitch += slopePitch;
        lean -= clamp(fit.roll, -steepest, steepest);
        if (c.vertical === 0) p.y = Math.max(sea, clamp(fit.y, floor - give, floor + give));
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
    if (id === 'pizza' || id === 'banana') lean -= steer * Math.min(1, Math.abs(c.speed) / 12) * 0.075;
    // Wheels have to keep up with the ground at 17 m/s, so garage cars tilt faster than the fairground rides.
    c.bank = approach(c.bank, lean, dt * (garage ? 4 : 1.4));
    c.pitch = approach(c.pitch, pitch, dt * (garage ? 5 : 1.8));
    c.lift =
      this.submerged
        ? -clamp((sea - support) / scale, 0, 0.35)
        : id === 'sofa'
          ? Math.max(0, Math.sin(Math.min(0.47, c.pitch - slopePitch)) * 0.89)
          // The saucer rides on a cushion of air and settles when it is parked.
          : id === 'saucer' ? approach(c.lift ?? 0, 0.34 + 0.05 * Math.sin(time * 2.3), dt * 0.9)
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
