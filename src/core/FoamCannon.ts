import type { Collider, RigidBody } from '@dimforge/rapier3d-compat';
import { CollisionLayer, RAPIER, V, collisionGroups, forward } from '../physics';
import type { RayHit, Vec3 } from '../physics';
import type { Game, PlayerIntent } from './Game';

/** A flying dollop of foam. Logic only: it never becomes a physics body. */
export interface FoamPuff { position: Vec3; velocity: Vec3; life: number; hue: number }
/** A landed blob: one fixed ball that swells to `radius` and bounces the goat. */
export interface FoamBlob {
  id: number; position: Vec3; radius: number; size: number; born: number; expires: number; hue: number;
  bouncedAt: number; body: RigidBody; collider: Collider;
}
/** A loose prop wearing a foam hat. It drifts upward until the bubbles give out. */
export interface FoamRider { handle: number; until: number; hue: number }
export interface FoamSplat { position: Vec3; hue: number }

export const FOAM_MAX_BLOBS = 16;
export const FOAM_MAX_PUFFS = 24;
export const FOAM_MAX_RIDERS = 8;
export const FOAM_HUES = 4;
const BLOB_SECONDS = 24;
const SPRAY_SECONDS = 1.6;
const PUFF_INTERVAL = .08;
const PUFF_SPEED = 15;
const PUFF_GRAVITY = 13;
const START_RADIUS = .5;
const FULL_RADIUS = .95;
const RIDER_SECONDS = 2.6;

const length = (v: Vec3) => Math.hypot(v.x, v.y, v.z);

/** The Rhino-Burp Foam-zooka. One use hoses a short stream; each dollop that lands on
 * solid ground swells into a bouncy blob, and loose props it hits float away under foam. */
export class FoamCannon {
  readonly puffs: FoamPuff[] = [];
  readonly blobs: FoamBlob[] = [];
  readonly riders: FoamRider[] = [];
  /** Landing and popping moments since the last `drainSplats`, for the view. */
  private readonly splats: FoamSplat[] = [];
  spray = 0;
  aim: Vec3 = V(0, 0, -1);
  private nextPuff = 0;
  private nextBounce = 0;
  private shots = 0;
  private nextId = 0;

  constructor(private readonly game: Game, private readonly cue: (position: Vec3, strength: number) => void) {}

  get active(): boolean { return this.spray > 0 || !!this.puffs.length || !!this.blobs.length || !!this.riders.length; }
  drainSplats(): FoamSplat[] { return this.splats.splice(0); }

  fire(): void {
    this.spray = SPRAY_SECONDS;
    this.nextPuff = this.game.physics.time;
  }

  tick(dt: number, intent: PlayerIntent): void {
    const g = this.game, goat = g.goat, now = g.physics.time;
    if (this.spray > 0) {
      this.spray = goat.isRagdoll ? 0 : Math.max(0, this.spray - dt);
      const facing = forward(intent.cameraYaw ?? goat.locomotion.heading), pitch = intent.cameraPitch ?? 0;
      const flat = Math.cos(pitch);
      while (this.spray > 0 && now >= this.nextPuff) {
        this.nextPuff += PUFF_INTERVAL;
        // A fixed wiggle makes the stream wave like a hose without any randomness in the simulation.
        const sway = Math.sin(this.shots * 2.4) * .07, lift = .17 + Math.cos(this.shots * 1.7) * .04;
        const dir = V(facing.x * flat - facing.z * sway, -Math.sin(pitch) + lift, facing.z * flat + facing.x * sway);
        const n = length(dir) || 1, drift = goat.torso.linvel();
        this.aim = V(dir.x / n, dir.y / n, dir.z / n);
        // The goat fires from beside its head. Roman carries the cannon at arm's length, higher up.
        const torso = goat.torso.translation(), roman = g.form === 'roman';
        const head = roman ? V(torso.x + this.aim.x * .55 * goat.size, torso.y + .5 * goat.size, torso.z + this.aim.z * .55 * goat.size)
          : goat.head.translation();
        if (this.puffs.length >= FOAM_MAX_PUFFS) this.puffs.shift();
        this.puffs.push({
          position: V(head.x + this.aim.x * .45 * goat.size, head.y + .1 * goat.size, head.z + this.aim.z * .45 * goat.size),
          velocity: V(this.aim.x * PUFF_SPEED + drift.x * .5, this.aim.y * PUFF_SPEED, this.aim.z * PUFF_SPEED + drift.z * .5),
          life: 2.2, hue: this.shots++ % FOAM_HUES,
        });
      }
    }
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const puff = this.puffs[i]!;
      puff.velocity.y -= PUFF_GRAVITY * dt;
      const step = length(puff.velocity) * dt;
      const hit = g.physics.raycast(puff.position, puff.velocity, step,
        { predicate: c => !goat.ownsBody(c.parent()) });
      if (hit) { this.puffs.splice(i, 1); this.land(hit, puff); continue; }
      puff.position = V(puff.position.x + puff.velocity.x * dt, puff.position.y + puff.velocity.y * dt,
        puff.position.z + puff.velocity.z * dt);
      puff.life -= dt;
      if (puff.life <= 0 || puff.position.y < g.water.seaLevel) {
        this.puffs.splice(i, 1);
        if (puff.life > 0) this.splats.push({ position: puff.position, hue: puff.hue });
      }
    }
    for (let i = this.blobs.length - 1; i >= 0; i--) {
      const blob = this.blobs[i]!;
      if (now >= blob.expires || !blob.body.isValid()) { this.pop(i); continue; }
      if (blob.size < blob.radius) {
        blob.size = Math.min(blob.radius, blob.size + dt * 2.2);
        blob.collider.setRadius(blob.size);
      }
    }
    const ground = goat.locomotion.groundHit?.body;
    if (ground && goat.locomotion.grounded && !goat.isRagdoll && now >= this.nextBounce) {
      const blob = this.blobs.find(b => b.body.handle === ground.handle);
      if (blob) {
        const rise = intent.jump ? 11.5 : 9;
        goat.applyVelocityChange(V(0, rise - goat.torso.linvel().y, 0));
        blob.bouncedAt = now;
        this.nextBounce = now + .35;
      }
    }
    const gravity = Math.abs(g.physics.raw.gravity.y);
    for (let i = this.riders.length - 1; i >= 0; i--) {
      const rider = this.riders[i]!, body = g.physics.raw.getRigidBody(rider.handle);
      if (now >= rider.until || !body?.isValid() || !body.isDynamic()) { this.riders.splice(i, 1); continue; }
      const v = body.linvel();
      // Cancel gravity and ease toward a slow climb, so a foamed crate bobs upward like a balloon.
      body.applyImpulse(V(-v.x * .6 * dt * body.mass(), (gravity + (1.7 - v.y) * 3) * dt * body.mass(),
        -v.z * .6 * dt * body.mass()), true);
    }
  }

  private land(hit: RayHit, puff: FoamPuff): void {
    const g = this.game, now = g.physics.time, body = hit.body;
    this.splats.push({ position: hit.point, hue: puff.hue });
    if (hit.point.y < g.water.seaLevel) return;
    // Residents and passing traffic get a harmless splat: foam never sticks to anything that walks or drives.
    if ((hit.collider.collisionGroups() >>> 16) & CollisionLayer.npc || body?.isKinematic()) return;
    if (body?.isDynamic()) {
      if (g.physics.bodyData(body.handle)?.kind === 'goat') return;
      const speed = Math.hypot(puff.velocity.x, puff.velocity.z) || 1, mass = body.mass();
      body.applyImpulse(V(puff.velocity.x / speed * 1.6 * mass, 2.4 * mass, puff.velocity.z / speed * 1.6 * mass), true);
      const rider = this.riders.find(r => r.handle === body.handle);
      if (rider) rider.until = now + RIDER_SECONDS;
      else {
        if (this.riders.length >= FOAM_MAX_RIDERS) this.riders.shift();
        this.riders.push({ handle: body.handle, until: now + RIDER_SECONDS, hue: puff.hue });
      }
      return;
    }
    const struck = body ? this.blobs.find(b => b.body.handle === body.handle) : undefined;
    const center = V(hit.point.x + hit.normal.x * START_RADIUS * .45, hit.point.y + hit.normal.y * START_RADIUS * .45,
      hit.point.z + hit.normal.z * START_RADIUS * .45);
    // Keep hosing one spot and its blob swells; once it is full the foam buds a new blob on top.
    const grow = struck && struck.radius < FULL_RADIUS ? struck : this.blobs.find(b => b.radius < FULL_RADIUS &&
      Math.hypot(b.position.x - center.x, b.position.y - center.y, b.position.z - center.z) < b.radius * .7);
    if (grow) {
      grow.radius = Math.min(FULL_RADIUS, grow.radius + .14);
      grow.expires = now + BLOB_SECONDS;
      return;
    }
    if (this.blobs.length >= FOAM_MAX_BLOBS) this.pop(0);
    const fixed = g.physics.raw.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(center.x, center.y, center.z));
    const collider = g.physics.raw.createCollider(RAPIER.ColliderDesc.ball(.15).setFriction(.5).setRestitution(.35)
      .setCollisionGroups(collisionGroups('prop')), fixed);
    const id = this.nextId++;
    g.physics.registerBody(fixed, { kind: 'foam', owner: 'foam-blob-' + id });
    this.blobs.push({ id, position: center, radius: START_RADIUS, size: .15, born: now, expires: now + BLOB_SECONDS,
      hue: puff.hue, bouncedAt: -1, body: fixed, collider });
  }

  private pop(index: number, quiet = false): void {
    const [blob] = this.blobs.splice(index, 1);
    if (!blob) return;
    if (blob.body.isValid()) this.game.physics.removeBody(blob.body);
    if (quiet) return;
    this.splats.push({ position: blob.position, hue: blob.hue });
    this.cue(blob.position, .55);
  }

  /** Remove every blob and dollop at once, for respawns and whenever toys are put away. */
  reset(): void {
    if (!this.active) return;
    while (this.blobs.length) this.pop(0, true);
    this.puffs.length = this.riders.length = this.splats.length = 0;
    this.spray = 0;
  }
}
