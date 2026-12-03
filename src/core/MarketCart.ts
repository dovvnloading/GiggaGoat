import type { Collider, RigidBody } from '@dimforge/rapier3d-compat';
import {
  PhysicsWorld,
  RAPIER,
  V,
  add,
  clamp,
  distance,
  dot,
  forward,
  mul,
  rotate,
  sub,
  type Vec3,
} from '../physics';
import { inverseRotate, multiplyRotation, yawQuaternion } from '../physics/math';
import { heightAt, type IslandData } from '../world';
import { MARKET_CART_COURSE } from '../world/downtown-public-space';
import { axleFooting } from '../world/vehicle-footing';
import { terrainFaceHeight } from '../world/terrain';
import type { PlayerIntent } from './Game';

export const CART_YAW = -Math.PI / 2;
export const RAMP = { halfWidth: MARKET_CART_COURSE.rampHalfWidth, halfLength: 2.1, height: 1.38 };
const groceries = [
  // Stock sits beside the basket. At this heading the rider deck extends
  // east of the cart and previously spawned on top of the ball and melon.
  { name: 'bowling ball', radius: 0.3, mass: 10, x: -.75, z: -1.65 },
  { name: 'melon', radius: 0.34, mass: 3, x: .20, z: -1.75 },
  { name: 'rubber duck', radius: 0.31, mass: 0.55, x: -1.65, z: -1.52 },
] as const;

export interface CartCargo {
  name: string;
  body: RigidBody;
}

export class MarketCart {
  readonly body: RigidBody;
  readonly home: Vec3;
  readonly ramp: Vec3;
  private readonly rampCollider: Collider;
  available = true;
  readonly goods: Array<{ name: string; body: RigidBody; home: Vec3 }> = [];
  heading = CART_YAW;
  wheelAngle = 0;
  private pitch = 0;
  private bank = 0;
  private riderSize = 0.6;
  private readonly footplate: Collider;
  ridden = false;
  private lickHeld = false;
  private throwHeld = false;
  private jumpHeld = false;
  private lastLoadTime = -Infinity;
  private lastLoad?: RigidBody;
  private manifest = new Map<RigidBody, string>();
  private extras: CartCargo[] = [];
  private lipCooldown = 0;
  private retryHeld = false;
  private readonly tires: Collider[] = [];
  private readonly parkingPose: { y: number; pitch: number; roll: number };
  private jump?: { origin: Vec3; manifest: CartCargo[]; touchdown?: { time: number; metres: number } };
  result = '';
  bestFullLanding = 0;

  constructor(
    private physics: PhysicsWorld,
    island: IslandData,
    private sound: (cue: 'prize-grab' | 'prize-drop' | 'prize-sling') => void,
    private readonly looseProps: () => CartCargo[],
  ) {
    const center = island.pois.find((p) => p.id === 'downtown-bleatsville')!.center;
    const scale = island.size / 600;
    const floor = (x: number, z: number) => {
      x = center.x + x * scale;
      z = center.z + z * scale;
      return V(x, heightAt(island, x, z), z);
    };
    this.home = floor(MARKET_CART_COURSE.homeX, MARKET_CART_COURSE.z);
    this.parkingPose = axleFooting((x,z) => terrainFaceHeight(island,x,z), this.home.x, this.home.z, -CART_YAW, .64, -.81, .81);
    this.ramp = floor(MARKET_CART_COURSE.rampX, MARKET_CART_COURSE.z);
    const world = physics.raw;
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setSleeping(true)
        .setTranslation(this.home.x, this.parkingPose.y + .25, this.home.z)
        .setRotation(this.parkedRotation())
        .lockRotations()
        .setCcdEnabled(true)
        .setLinearDamping(0.17),
    );
    const part = (
      shape: ReturnType<typeof RAPIER.ColliderDesc.ball>,
      x: number,
      y: number,
      z: number,
      mass: number,
    ) => world.createCollider(shape.setTranslation(x, y, z).setMass(mass).setFriction(0.075), this.body);
    part(RAPIER.ColliderDesc.cuboid(0.69, 0.05, 0.86), 0, 0.36, -0.12, 15);
    for (const side of [-1, 1]) {
      part(RAPIER.ColliderDesc.cuboid(0.035, 0.27, 0.87), side * 0.69, 0.67, -0.12, 0.3);
      for (const end of [-1, 1])
        this.tires.push(part(
          RAPIER.ColliderDesc.roundCylinder(.069, .26, .028)
            .setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 })
            .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min),
          side * 0.64,
          0.038,
          end * 0.81,
          0.45,
        ));
    }
    for (const tire of this.tires) tire.setFriction(.95);
    for (const z of [-0.99, 0.75]) part(RAPIER.ColliderDesc.cuboid(0.69, 0.27, 0.035), 0, 0.67, z, 0.3);
    this.footplate = part(
      RAPIER.ColliderDesc.cuboid(0.63, 0.09, this.deckLength / 2),
      0,
      0.166,
      0.7 + this.deckLength / 2,
      1,
    );
    physics.registerBody(this.body, { kind: 'market-cart' });

    const { halfLength: l, halfWidth: w, height: h } = RAMP;
    const points = new Float32Array([-w, 0, l, w, 0, l, -w, 0, -l, w, 0, -l, -w, h, -l, w, h, -l]);
    this.rampCollider = world.createCollider(
      RAPIER.ColliderDesc.convexHull(points)!
        .setTranslation(this.ramp.x, this.ramp.y, this.ramp.z)
        .setRotation(yawQuaternion(-CART_YAW))
        .setFriction(0.35),
    );
    for (const item of groceries) {
      const home = add(this.home, V(item.x, item.radius + 0.06, item.z));
      home.y = heightAt(island, home.x, home.z) + item.radius;
      const body = world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setSleeping(true)
          .setTranslation(home.x, home.y, home.z)
          .setCcdEnabled(true)
          .setAngularDamping(0.65)
          .setLinearDamping(0.24),
      );
      if (item.name === 'rubber duck') {
        // A broad soft belly and a light head give the thrown duck a real resting orientation.
        const hull: number[] = [];
        for (const [y, r] of [
          [-0.3, 0.15],
          [-0.24, 0.25],
          [-0.085, 0.282],
          [0.04, 0.25],
          [0.105, 0.16],
        ] as const) {
          for (let i = 0; i < 12; i++) {
            const a = (i * Math.PI) / 6;
            hull.push(r * Math.cos(a), y, 0.023 + 1.14 * r * Math.sin(a));
          }
        }
        world.createCollider(
          RAPIER.ColliderDesc.convexHull(new Float32Array(hull))!
            .setMass(0.53)
            .setFriction(0.67)
            .setRestitution(0.48),
          body,
        );
        world.createCollider(
          RAPIER.ColliderDesc.ball(0.195).setTranslation(0, 0.2, -0.122).setMass(0.02).setRestitution(0.42),
          body,
        );
      } else
        world.createCollider(
          RAPIER.ColliderDesc.ball(item.radius).setMass(item.mass).setFriction(0.63).setRestitution(0.15),
          body,
        );
      physics.registerBody(body, { kind: 'prop', owner: 'market-cart-' + item.name });
      this.goods.push({ name: item.name, body, home });
    }
  }

  setAvailable(available: boolean): void {
    if (this.available === available) return;
    this.available = available;
    this.body.setEnabled(available);
    this.rampCollider.setEnabled(available);
    for (const item of this.goods) item.body.setEnabled(available);
  }

  get position(): Vec3 {
    return this.body.translation();
  }
  get speed(): number {
    const v = this.body.linvel();
    return Math.hypot(v.x, v.z);
  }
  get deckLength(): number {
    return 0.34 + 1.73 * this.riderSize;
  }
  get deckWidth(): number {
    return Math.max(1, this.riderSize * 0.59);
  }
  seat(): Vec3 {
    return add(this.position, rotate(this.body.rotation(), V(0, 0.261, 0.8 + 1.03 * this.riderSize)));
  }
  nearby(p: Vec3): boolean {
    return distance(p, this.position) < 3.5;
  }
  canRecall(p: Vec3): boolean {
    return distance(p, this.home) < 3.6 && distance(this.position, this.home) > 6;
  }
  private inBasket(body: RigidBody): boolean {
    const p = inverseRotate(this.body.rotation(), sub(body.translation(), this.position));
    return Math.abs(p.x) < 0.92 && p.z > -1.18 && p.z < 0.92 && p.y > 0.34 && p.y < 1.9;
  }
  get load(): CartCargo[] {
    return [...this.goods, ...this.extras].filter(
      (g) => g.body.isValid() && g.body.isEnabled() && this.inBasket(g.body),
    );
  }

  private parkedRotation() {
    const { pitch, roll } = this.parkingPose;
    return multiplyRotation(yawQuaternion(-CART_YAW), multiplyRotation(
      { x: Math.sin(pitch / 2), y: 0, z: 0, w: Math.cos(pitch / 2) },
      { x: 0, y: 0, z: Math.sin(roll / 2), w: Math.cos(roll / 2) },
    ));
  }

  recall(): void {
    this.heading = CART_YAW;
    this.wheelAngle = 0;
    const reset = (body: RigidBody, at: Vec3) => {
      body.setTranslation(at, true);
      body.setLinvel(V(), true);
      body.setAngvel(V(), true);
      this.physics.resetInterpolation(body);
    };
    this.pitch = this.parkingPose.pitch;
    this.bank = this.parkingPose.roll;
    this.body.setRotation(this.parkedRotation(), true);
    reset(this.body, V(this.home.x, this.parkingPose.y + .25, this.home.z));
    for (const tire of this.tires) tire.setFriction(this.ridden ? .075 : .95);
    for (const item of this.goods) {
      item.body.setRotation(yawQuaternion(0), true);
      reset(item.body, item.home);
    }
    this.lastLoad = undefined;
    this.manifest.clear();
    this.extras = [];
    this.lipCooldown = 0;
    this.abandonJump();
  }

  abandonJump(): void {
    this.jump = undefined;
    this.result = '';
  }

  dismount(bail: boolean): void {
    this.ridden = false;
    if (!bail) for (const tire of this.tires) tire.setFriction(.95);
    this.abandonJump();
  }

  mount(input: PlayerIntent, size = 0.6): void {
    this.riderSize = size;
    this.footplate.setHalfExtents(V(0.63 * this.deckWidth, 0.09, this.deckLength / 2));
    this.footplate.setTranslationWrtParent(V(0, 0.166, 0.7 + this.deckLength / 2));
    this.retryHeld = !!input.flop;
    this.manifest = new Map(this.load.map((g) => [g.body, g.name]));
    this.body.wakeUp();
    for (const tire of this.tires) tire.setFriction(.075);
    this.ridden = true;
    this.jumpHeld = !!input.jump;
    this.lickHeld = !!(input.tongue || input.reelTongue);
    this.throwHeld = !!input.flingTongue;
  }

  /** Keep cargo dynamic even inside the basket so it can bounce out or hit another prop. */
  private scoop(): void {
    const load = this.load;
    const candidates = [...this.goods, ...this.looseProps()];
    const pickupPoint = add(this.position, V(0, 0.95, 0));
    const reachable = candidates.filter((g) => {
      const delta = sub(g.body.translation(), pickupPoint),
        reach = Math.hypot(delta.x, delta.y, delta.z);
      if (reach > 4.5 || load.some((item) => item.body.handle === g.body.handle)) return false;
      return !this.physics.raycast(pickupPoint, delta, Math.max(0, reach - 0.15), {
        predicate: (c) => !c.parent() || !!c.parent()?.isFixed(),
      });
    });
    const next = reachable.sort(
      (a, b) => distance(a.body.translation(), pickupPoint) - distance(b.body.translation(), pickupPoint),
    )[0];
    if (!next) return;
    const sockets = [V(-0.34, 0.78, -0.57), V(0.34, 0.78, -0.57), V(0, 0.78, 0.27)];
    const targetLocal = sockets.sort((a, b) => {
      const space = (slot: Vec3) =>
        Math.min(
          3,
          ...load.map((g) =>
            distance(slot, inverseRotate(this.body.rotation(), sub(g.body.translation(), this.position))),
          ),
        );
      return space(b) - space(a);
    })[0]!;
    const target = rotate(this.body.rotation(), targetLocal);
    if (
      !this.goods.some((g) => g.body === next.body) &&
      !this.extras.some((g) => g.body.handle === next.body.handle)
    )
      this.extras.push(next);
    this.manifest.set(next.body, next.name);
    next.body.setTranslation(add(this.position, target), true);
    next.body.setLinvel(add(this.body.linvel(), V(0, 0.45, 0)), true);
    this.physics.resetInterpolation(next.body);
    this.lastLoadTime = this.physics.time;
    this.lastLoad = next.body;
    this.sound('prize-grab');
  }
  private dump(): void {
    const cargo = this.load,
      f = forward(this.heading);
    if (!cargo.length) return;
    for (const [i, item] of cargo.entries()) {
      if (!this.jump) this.manifest.delete(item.body);
      const side = rotate(this.body.rotation(), V((i - (cargo.length - 1) / 2) * 0.48, 0, 0));
      item.body.setTranslation(add(this.position, add(mul(f, 1.39), add(side, V(0, 1.32, 0)))), true);
      item.body.setLinvel(
        add(this.body.linvel(), add(mul(f, 5.6 + 1.4 / item.body.mass()), V(0, 4.8, 0))),
        true,
      );
      item.body.setAngvel(V(5, 1, -2), true);
      this.physics.resetInterpolation(item.body);
    }
    this.sound('prize-drop');
  }

  private checkLanding(p: Vec3, v: Vec3, supported: boolean, cargo: CartCargo[]): void {
    const jump = this.jump;
    if (!jump || (!jump.touchdown && (!supported || v.y >= 1 || this.lipCooldown > 0))) return;
    if (!jump.touchdown) {
      jump.touchdown = {
        time: this.physics.time,
        metres: Math.round(Math.hypot(p.x - jump.origin.x, p.z - jump.origin.z)),
      };
      // A sideways touchdown catches the casters. Loose cargo keeps travelling across the basket.
      const axle = rotate(this.body.rotation(), V(1, 0, 0));
      const slip = dot(v, axle);
      if (Math.abs(slip) > 2.8 && v.y < -1.6) {
        const kick = Math.min(6.3, Math.abs(slip) * 0.87);
        for (const item of cargo) {
          const bounce = kick / (1 + 0.13 * item.body.mass());
          const cv = item.body.linvel();
          item.body.setLinvel(
            add(V(cv.x, Math.max(0, cv.y) + bounce, cv.z), mul(axle, Math.sign(slip) * bounce * 0.78)),
            true,
          );
        }
        this.sound('prize-drop');
      }
    }
    if (this.physics.time - jump.touchdown.time > 0.48) {
      const carried = jump.manifest;
      const missing = carried.filter((item) => !cargo.some((g) => g.body === item.body));
      const metres = jump.touchdown.metres;
      const fullBasket = this.goods.every((g) => carried.some((item) => item.body === g.body));
      if (!missing.length && fullBasket) this.bestFullLanding = Math.max(metres, this.bestFullLanding);
      if (!carried.length) this.result = 'Empty-cart jump · ' + metres + ' m';
      else if (!missing.length)
        this.result = 'Clean landing! ' + carried.length + ' aboard · ' + metres + ' m';
      else if (missing.length === carried.length && missing.length > 1)
        this.result = 'Total spill! Empty basket';
      else this.result = 'Lost the ' + missing.map((g) => g.name).join(' and the ');
      this.jump = undefined;
    }
  }

  /** Returns true on the bail edge; the game restores the rider's rig and carries its momentum. */
  drive(dt: number, input: PlayerIntent): boolean {
    if (input.flop && !this.retryHeld) {
      this.recall();
      this.retryHeld = true;
      return false;
    }
    this.retryHeld = !!input.flop;
    const jump = !!input.jump && !this.jumpHeld;
    this.jumpHeld = !!input.jump;
    if (jump) return true;
    if ((input.tongue || input.reelTongue) && !this.lickHeld) this.scoop();
    if (input.flingTongue && !this.throwHeld) this.dump();
    this.lickHeld = !!(input.tongue || input.reelTongue);
    this.throwHeld = !!input.flingTongue;
    const v = this.body.linvel(),
      p = this.position;
    const cargo = this.load;
    const mass = cargo.reduce((sum, g) => sum + g.body.mass(), 0);
    const throttle = clamp(input.moveZ ?? 0, -1, 1),
      steer = clamp(input.moveX ?? 0, -1, 1);
    const signed = dot(v, forward(this.heading));
    const under = this.physics.raycast(add(p, V(0, 0.06, 0)), V(0, -1, 0), 0.65, { excludeBody: this.body });
    this.checkLanding(p, v, !!under, cargo);
    const grip = under ? 1 : 0.12;
    const drifting = !!input.sprint && Math.abs(signed) > 3;
    this.heading +=
      steer *
      dt *
      (drifting ? 2.65 : 1.65) *
      Math.min(1, Math.abs(signed) / 2 + 0.12) *
      Math.sign(signed || 1) *
      (under ? 1 : 0.83);
    const ease = 1 - Math.exp(-12 * dt);
    const face = forward(this.heading);
    const slope = under
      ? Math.atan2(-dot(under.normal, face), under.normal.y)
      : Math.atan2(v.y, Math.max(6, Math.abs(signed))) * 0.48;
    this.pitch += (clamp(slope, -0.26, 0.33) - this.pitch) * ease;
    const crossSlope = under ? Math.atan2(-dot(under.normal, V(Math.cos(this.heading), 0, Math.sin(this.heading))), under.normal.y) : 0;
    this.bank += (clamp(crossSlope + steer * signed * .01, -.28, .28) - this.bank) * ease;
    this.wheelAngle += (steer * 0.44 - this.wheelAngle) * ease;
    const axle = { x: Math.sin(this.pitch / 2), y: 0, z: 0, w: Math.cos(this.pitch / 2) };
    const roll = { x: 0, y: 0, z: Math.sin(this.bank / 2), w: Math.cos(this.bank / 2) };
    this.body.setRotation(multiplyRotation(yawQuaternion(-this.heading), multiplyRotation(axle, roll)), true);
    const f = forward(this.heading),
      along = dot(v, f),
      sideways = sub(V(v.x, 0, v.z), mul(f, along));
    const acceleration = (throttle * (throttle * along < 0 ? 25 : 18)) / (1 + mass / 27);
    const speed = clamp(along + acceleration * grip * dt, -6, 19);
    const vel = add(mul(f, speed), mul(sideways, Math.exp(-(drifting ? 1.1 : 7.5) * grip * dt)));
    this.body.setLinvel(V(vel.x, v.y, vel.z), true);
    const lip = inverseRotate(yawQuaternion(-CART_YAW), sub(p, this.ramp));
    this.lipCooldown = Math.max(0, this.lipCooldown - dt);
    if (
      !this.lipCooldown &&
      Math.abs(lip.x) < RAMP.halfWidth &&
      lip.z < -RAMP.halfLength + 0.65 &&
      lip.z > -RAMP.halfLength - 0.25 &&
      lip.y > RAMP.height - 0.22 &&
      lip.y < RAMP.height + 0.7 &&
      dot(v, forward(CART_YAW)) > 3
    ) {
      // Even a loaded cart clearing the lip at low speed needs enough upward
      // velocity to clear the far edge before its rear axle drops.
      const lift = Math.max(v.y, 5.3, 2.6 + speed * 0.34);
      this.body.setLinvel(V(vel.x, lift, vel.z), true);
      for (const item of cargo) {
        const cv = item.body.linvel();
        item.body.setLinvel(V(cv.x, lift + 0.24, cv.z), true);
      }
      const manifest = Array.from(this.manifest, ([body, name]) => ({ body, name }));
      this.jump = { origin: { ...p }, manifest };
      this.result = manifest.length ? 'Keep all ' + manifest.length + ' aboard!' : 'Cart airborne!';
      this.lipCooldown = 0.65;
      this.sound('prize-sling');
    }
    return false;
  }
  get cargoLabel(): string {
    if (this.lastLoad && this.physics.time - this.lastLoadTime < 1.15)
      return (this.manifest.get(this.lastLoad) ?? 'Cargo') + ' aboard';
    const manifest = this.load.map((g) => g.name).join(' + ') || 'Empty basket';
    return this.bestFullLanding ? manifest + ' · Full-load best ' + this.bestFullLanding + ' m' : manifest;
  }
}
