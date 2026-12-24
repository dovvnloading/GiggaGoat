import * as T from 'three';

type P = readonly [x: number, y: number, z: number];
export type DriverKind = 'tub'|'frog'|'pizza'|'bumper'|'manta'|'duck'|'sofa'|'roller'|'hotrod'|'banana'|'icecream'|
  'monster'|'saucer'|'limo'|'boat'|'plane'|'balloon'|'tram'|'cart'|'sleigh';

/** What the simulation knows about the vehicle under Roman, in the vehicle's own frame (forward −Z). */
export interface DriverSeat {
  kind: DriverKind;
  /** World size of one model unit of the vehicle. */
  scale: number;
  /** Height in model units of the point that carries the rider above the vehicle's origin. */
  seat: number;
  /** How far behind the origin that point sits. */
  aft?: number;
  /** −1 hard left to 1 hard right. */
  steer: number;
  speed: number;
}

interface Posture {
  /** Midpoint of the hip joints. */
  hips: P;
  /** Forward tilt of the back, in radians. */
  lean: number;
  /** A rim both hands hold and turn. `tilt` is the wheel's pitch, as its torus was built. */
  wheel?: { at: P; r: number; tilt: number };
  /** Palms, left then right, when there is no wheel. */
  hands?: readonly [P, P];
  /** Ankles, left then right. */
  feet: readonly [P, P];
  /** How far the knees and elbows fall outward. */
  splay?: number;
  /** Straight-legged on a deck. */
  standing?: boolean;
}
const pair = (x: number, y: number, z: number): readonly [P, P] => [[-x, y, z], [x, y, z]];

/** Roman is always drawn to fit the vehicle, whatever size the goat has grown to. */
export const DRIVER_SIZE = 1.15;

/** Steering wheels that both the models and Roman's hands use. */
export const WHEELS = {
  tub: { at: [0, 1.32, -.36], r: .19, tilt: -.7 },
  bumper: { at: [0, 1.12, -.42], r: .226, tilt: -.645 },
  duck: { at: [0, 1.3, -.34], r: .2, tilt: -.55 },
  boat: { at: [0, 1.13, -.44], r: .185, tilt: -.4 },
  plane: { at: [0, 2.13, -.4], r: .15, tilt: -.25 },
  hotrod: { at: [0, 1.25, -.12], r: .2, tilt: -.65 },
  banana: { at: [0, 1.27, -.3], r: .2, tilt: -.65 },
  icecream: { at: [0, 1.37, -.32], r: .2, tilt: -.65 },
  monster: { at: [0, 2.11, -.26], r: .2, tilt: -.65 },
  saucer: { at: [0, 1.23, -.28], r: .2, tilt: -.65 },
  limo: { at: [0, 1.22, -.77], r: .2, tilt: -.65 },
} as const satisfies Record<string, { at: P; r: number; tilt: number }>;

export const POSTURES: Readonly<Record<DriverKind, Posture>> = {
  tub: { hips: [0, .85, .16], lean: .1, wheel: WHEELS.tub, feet: pair(.2, .87, -.6), splay: .5 },
  frog: { hips: [0, 1.1, .2], lean: .16, hands: pair(.2, 1.42, -.2), feet: pair(.3, 1.1, -.46), splay: .7 },
  pizza: { hips: [0, .84, .2], lean: .2, hands: pair(.26, 1.16, -.3), feet: pair(.24, .78, -.52), splay: .6 },
  bumper: { hips: [0, .66, .14], lean: .1, wheel: WHEELS.bumper, feet: pair(.3, .67, -.56), splay: .55 },
  manta: { hips: [0, 1, .04], lean: 1, hands: pair(.4, .95, -.4), feet: pair(.15, .86, .2), splay: .3 },
  duck: { hips: [0, .84, .2], lean: .1, wheel: WHEELS.duck, feet: pair(.24, .87, -.5), splay: .6 },
  sofa: { hips: [0, 1.12, .3], lean: -.1, hands: pair(.13, 1.5, -.12), feet: pair(.2, .98, -.52), splay: .3 },
  roller: { hips: [0, 1.22, -.12], lean: .72, hands: pair(.5, 1.37, -.7), feet: pair(.15, 1.09, .06), splay: .4 },
  hotrod: { hips: [0, .9, .32], lean: .08, wheel: WHEELS.hotrod, feet: pair(.18, .55, -.36) },
  banana: { hips: [0, .96, .16], lean: .1, wheel: WHEELS.banana, feet: pair(.19, .64, -.5) },
  icecream: { hips: [0, 1.05, .12], lean: .1, wheel: WHEELS.icecream, feet: pair(.2, .72, -.56) },
  monster: { hips: [0, 1.8, .18], lean: .1, wheel: WHEELS.monster, feet: pair(.2, 1.42, -.5) },
  saucer: { hips: [0, .86, .2], lean: .1, wheel: WHEELS.saucer, feet: pair(.18, .61, -.44) },
  limo: { hips: [0, .9, -.34], lean: .08, wheel: WHEELS.limo, feet: pair(.2, .58, -1.02) },
  boat: { hips: [0, .79, 0], lean: .12, wheel: WHEELS.boat, feet: pair(.24, .54, -.56), splay: .45 },
  plane: { hips: [0, 1.55, .12], lean: .06, wheel: WHEELS.plane, feet: pair(.14, 1.3, -.56) },
  balloon: { hips: [-.18, 1.27, -.2], lean: 0, hands: [[-.72, 1.9, -.58], [.14, 2.1, -.3]], feet: [[-.34, .41, -.14], [0, .41, -.2]], standing: true },
  tram: { hips: [-.42, 1.27, -.5], lean: 0, hands: [[-.72, 1.79, -.8], [-.1, 1.5, -.72]], feet: [[-.58, .41, -.44], [-.24, .41, -.52]], standing: true },
  cart: { hips: [0, 1.19, 1.42], lean: .45, hands: pair(.33, 1.35, 1.0), feet: [[-.19, .4, 1.3], [.19, .4, 1.58]], standing: true },
  sleigh: { hips: [0, 1.28, .34], lean: .12, hands: pair(.22, 1.66, -.14), feet: pair(.2, 1.27, -.36), splay: .3 },
};

interface Limb { root: T.Bone; mid: T.Bone; end: T.Bone; upper: number; lower: number; side: number }
const FORWARD = new T.Vector3(0, 0, -1), OUT = new T.Vector3(1, 0, 0);

/**
 * Sits the rig in a vehicle after its clip has played: hips on the cushion, back leaning into the
 * corner, eyes on the road, both feet planted, and two hands that really hold the controls.
 */
export class RomanDriver {
  private readonly rest = new Map<T.Bone, { position: T.Vector3; quaternion: T.Quaternion }>();
  private readonly arms: Limb[] = [];
  private readonly legs: Limb[] = [];
  private steer = 0;
  private sway = 0;
  private readonly a = new T.Vector3();
  private readonly b = new T.Vector3();
  private readonly c = new T.Vector3();
  private readonly d = new T.Vector3();
  private readonly target = new T.Vector3();
  private readonly pole = new T.Vector3();
  private readonly q = new T.Quaternion();
  private readonly r = new T.Quaternion();
  private readonly parent = new T.Quaternion();
  private readonly frame = new T.Quaternion();
  private readonly inverse = new T.Matrix4();
  private readonly euler = new T.Euler();

  constructor(private readonly model: T.Object3D, private readonly bones: ReadonlyMap<string, T.Bone>) {
    model.updateMatrixWorld(true);
    for (const bone of bones.values()) this.rest.set(bone, { position: bone.position.clone(), quaternion: bone.quaternion.clone() });
    for (const [side, name] of [[-1, 'L'], [1, 'R']] as const) {
      this.arms.push(this.limb('Arm', 'Elbow', 'Wrist', name, side));
      this.legs.push(this.limb('Thigh', 'Knee', 'Ankle', name, side));
    }
  }
  private limb(root: string, mid: string, end: string, name: string, side: number): Limb {
    const [a, b, c] = [root, mid, end].map(part => this.bones.get(part + name)!) as [T.Bone, T.Bone, T.Bone];
    return { root: a, mid: b, end: c, upper: b.position.length(), lower: c.position.length(), side };
  }
  settle(): void { this.steer = this.sway = 0; }
  /** Back to the bind pose, for the clips to take over. */
  release(): void {
    for (const [bone, { position, quaternion }] of this.rest) { bone.position.copy(position); bone.quaternion.copy(quaternion); }
  }

  /** Model space, where the sockets and joints are measured. */
  private at(bone: T.Object3D, out: T.Vector3): T.Vector3 {
    return out.setFromMatrixPosition(bone.matrixWorld).applyMatrix4(this.inverse);
  }
  /** Set a bone's orientation in model space. */
  private orient(bone: T.Bone, rotation: T.Quaternion): void {
    bone.parent!.getWorldQuaternion(this.parent).premultiply(this.frame);
    bone.quaternion.copy(this.parent.invert()).multiply(rotation);
    bone.updateMatrixWorld(true);
  }
  /** Turn a bone from its bind pose, about the model's own axes. */
  private pitch(name: string, x: number, y: number, z: number): void {
    const bone = this.bones.get(name)!;
    bone.quaternion.copy(this.rest.get(bone)!.quaternion).premultiply(this.q.setFromEuler(this.euler.set(x, y, z, 'YXZ')));
    bone.updateMatrixWorld(true);
  }
  /** Swing one bone so the joint after it points along `direction` (model space). */
  private aim(bone: T.Bone, child: T.Bone, direction: T.Vector3): void {
    bone.quaternion.copy(this.rest.get(bone)!.quaternion);
    bone.updateMatrixWorld(true);
    bone.getWorldQuaternion(this.r).premultiply(this.frame);
    this.d.copy(child.position).applyQuaternion(this.r).normalize();
    this.orient(bone, this.q.setFromUnitVectors(this.d, direction).multiply(this.r));
  }
  private reach(limb: Limb, target: T.Vector3, pole: T.Vector3): void {
    const { upper, lower } = limb;
    const from = this.at(limb.root, this.a), along = this.b.copy(target).sub(from);
    const span = T.MathUtils.clamp(along.length(), Math.abs(upper - lower) + .02, (upper + lower) * .995);
    along.normalize();
    const forward = (upper * upper + span * span - lower * lower) / (2 * span);
    const height = Math.sqrt(Math.max(0, upper * upper - forward * forward));
    pole.addScaledVector(along, -pole.dot(along)).normalize();
    const elbow = this.c.copy(along).multiplyScalar(forward).addScaledVector(pole, height);
    const end = along.multiplyScalar(span).sub(elbow).normalize();
    const first = elbow.normalize();
    this.aim(limb.root, limb.mid, first);
    this.aim(limb.mid, limb.end, end);
  }

  /** Call after the mixer. `origin` is the seat point the physics carries, in world space. */
  apply(seat: DriverSeat, origin: T.Vector3, rotation: T.Quaternion, dt: number, time: number): void {
    const { model } = this, pose = POSTURES[seat.kind], unit = seat.scale, size = unit * DRIVER_SIZE;
    const ease = dt ? 1 - Math.exp(-9 * dt) : 1;
    this.steer += (T.MathUtils.clamp(seat.steer, -1, 1) - this.steer) * ease;
    // The body follows the hands a beat later, so a flick of the wheel has some weight in it.
    this.sway += (this.steer * Math.min(1, .35 + Math.abs(seat.speed) / 14) - this.sway) * (dt ? 1 - Math.exp(-5 * dt) : 1);
    const steer = this.steer, sway = this.sway, hum = Math.min(1, Math.abs(seat.speed) / 12);
    model.quaternion.copy(rotation);
    model.scale.setScalar(size);
    model.position.set(0, -seat.seat * unit, -(seat.aft ?? 0) * unit).applyQuaternion(rotation).add(origin);
    model.updateMatrixWorld(true);
    this.inverse.copy(model.matrixWorld).invert();
    model.getWorldQuaternion(this.frame).invert();
    const k = 1 / DRIVER_SIZE, buzz = Math.sin(time * 31) * .0035 * hum, breath = Math.sin(time * 1.9);

    this.release();
    const hips = this.bones.get('Hips')!;
    hips.position.set(pose.hips[0] * k, pose.hips[1] * k + buzz, pose.hips[2] * k);
    this.pitch('Hips', -pose.lean * .45, 0, pose.standing ? 0 : -sway * .05);
    this.pitch('Spine', -pose.lean * .35 - .012 * breath, -steer * .05, -sway * .12);
    this.pitch('Chest', -pose.lean * .35, -steer * .09, -sway * .13);
    // He keeps his eyes level and looks through the corner.
    this.pitch('Neck', pose.lean * .4, -steer * .16, sway * .08);
    this.pitch('Head', pose.lean * .55 + .02 * breath, -steer * .32, sway * .14);
    const splay = pose.splay ?? .3;
    for (const [i, leg] of this.legs.entries()) {
      const [x, y, z] = pose.feet[i]!;
      this.target.set(x * k, y * k, z * k);
      // Soles stay flat on the pedals, deck or cushion. A kneeling driver has his knees on the pad in front of him and his toes back.
      const kneeling = z > pose.hips[2] - .1 && !pose.standing;
      if (kneeling) this.pole.set(leg.side * splay * .5, -.4, -1); else this.pole.set(leg.side * splay, pose.standing ? .1 : 1, pose.standing ? -1 : -.55);
      this.reach(leg, this.target, this.pole);
      this.q.setFromEuler(this.euler.set(kneeling ? -2.75 : pose.standing ? 0 : .42, -leg.side * .14, 0, 'YXZ'));
      const rest = this.rest.get(leg.end)!.quaternion;
      this.orient(leg.end, this.q.multiply(rest));
    }
    for (const [i, arm] of this.arms.entries()) {
      const side = arm.side;
      if (pose.wheel) {
        const { at, r, tilt } = pose.wheel;
        // Ten to two at rest. The hands carry the rim round and never cross.
        const grip = (side > 0 ? .32 : Math.PI - .32) - steer * .62;
        this.target.set(at[0] + r * Math.cos(grip), at[1] + r * Math.sin(grip) * Math.cos(tilt), at[2] + r * Math.sin(grip) * Math.sin(tilt));
      } else {
        const [x, y, z] = pose.hands![i]!;
        this.target.set(x, y, z);
        if (seat.kind === 'sofa') { this.target.y += Math.sin(time * 9 + i * 2) * .008 * hum; this.target.x += steer * .1; }
      }
      this.target.multiplyScalar(k);
      const shoulder = this.at(arm.root, this.a);
      // Close the wrist short of the control so that the palm, not the wrist, lands on it.
      const reach = this.b.copy(this.target).sub(shoulder).normalize();
      const over = pose.wheel || !pose.standing;
      this.target.addScaledVector(reach, -.062);
      if (over) this.target.y += .018;
      this.pole.set(side * (.55 + splay * .3), -1, .25);
      this.reach(arm, this.target, this.pole);
      // Fingers run on from the forearm, eased toward straight ahead, palms down over the rim.
      const wrist = this.at(arm.end, this.a), elbow = this.at(arm.mid, this.b);
      const ahead = wrist.sub(elbow).normalize().lerp(FORWARD, .35).normalize();
      this.d.copy(OUT).multiplyScalar(side);
      this.q.setFromUnitVectors(this.d, ahead);
      // Roll about the finger line until the back of the hand faces up (the bind pose has it up already).
      const up = this.c.set(0, 1, 0).applyQuaternion(this.q), want = this.d.set(side * .22, 1, .3);
      want.addScaledVector(ahead, -want.dot(ahead)).normalize();
      const roll = Math.atan2(this.pole.crossVectors(up, want).dot(ahead), up.dot(want));
      this.r.setFromAxisAngle(ahead, roll);
      const rest = this.rest.get(arm.end)!.quaternion;
      this.orient(arm.end, this.r.multiply(this.q).multiply(rest));
      this.curl(side > 0 ? 'R' : 'L', side);
    }
    model.updateMatrixWorld(true);
  }
  /** Wrap the fingers down over the rim. */
  private curl(name: string, side: number): void {
    for (const [finger, bend] of [['Index', .95], ['Middle', 1.05], ['Ring', 1.1], ['Little', 1.1]] as const) {
      for (const [joint, share] of [['', 1], ['Tip', 1.1]] as const) {
        const bone = this.bones.get(finger + joint + name)!;
        bone.quaternion.copy(this.rest.get(bone)!.quaternion).multiply(this.q.setFromAxisAngle(FORWARD, side * bend * share));
      }
    }
    const thumb = this.bones.get('Thumb' + name)!;
    thumb.quaternion.copy(this.rest.get(thumb)!.quaternion).multiply(this.q.setFromAxisAngle(FORWARD, side * .7));
  }
}
