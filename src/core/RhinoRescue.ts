import { RAPIER, collisionGroups, type Vec3 } from '../physics';
import { terrainFaceHeight } from '../world/terrain';
import type { PlaygroundBests, PlaygroundSite, PlaygroundTarget } from './FreeRoamPlaygrounds';
import type { Game } from './Game';
import type { HappeningMessage } from './IslandHappenings';

/** The goat must be this close to the yard for the crates to be set out (site scale units). */
const ARRIVE = 46;
/** Walking this far away packs the mission up, ready for a fresh round. */
const LEAVE = 62;
/** Charging into a crate at this ground speed busts it without a headbutt (site scale units a second). */
const RAM_SPEED = 3;
/** Seconds the "all free" card stays up before the big rhino's own card takes over. */
const CHEER_SECONDS = 9;

/** A small rhino that has been let out of its crate. The view draws and animates it. */
export interface RescuedRhino { index: number; home: Vec3; freedAt: number }
export type RescueCue =
  /** A crate burst open and a small rhino hopped out. */
  | { type: 'bust'; position: Vec3; index: number }
  /** The last small rhino is out and the big rhino bellows across the yard. */
  | { type: 'complete'; position: Vec3 }
  /** The big rhino hands over his reward. */
  | { type: 'reward'; position: Vec3 };

const groundDistance = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z);

/** Crane Yard Rhino Rescue.
 *
 * Six crates stand around the yard sign, each with a small rhino stuck inside. The goat busts a crate
 * by headbutting it or by charging into it, and the rhino hops out. When all six are out the big rhino
 * foreman bellows, and `ForemanReward` has him hand over his gift.
 *
 * The mission needs no start button, has no timer and cannot be failed. The crates are set out when
 * the goat walks into the yard and packed away when it leaves, so every visit is a fresh round. */
export class RhinoRescue {
  /** Standing crates by body handle. The view draws one prop for each. */
  readonly crates = new Map<number, PlaygroundTarget>();
  /** Small rhinos freed this round, in the order they came out. */
  readonly rhinos: RescuedRhino[] = [];
  readonly listeners = new Set<(cue: RescueCue) => void>();
  /** Where each crate stands, on the ground. Empty on an island with no Crane Yard site. */
  readonly slots: Vec3[];
  private readonly centre: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly scale: number;
  private readonly size: Vec3;
  /** Slot index for each standing crate's body handle. */
  private readonly standing = new Map<number, number>();
  /** Slots whose crate has not been set out yet because the goat is standing there. */
  private readonly waiting = new Set<number>();
  /** Crates a headbutt has landed on, busted on the next tick. The game is still using the struck
   * body while it reports a headbutt, so a crate is never removed from inside that report. */
  private readonly struckCrates = new Set<number>();
  private open = false;
  private completedAt?: number;

  constructor(private readonly game: Game, site: PlaygroundSite | undefined, private readonly best: PlaygroundBests) {
    const k = this.scale = site?.scale ?? game.island.size / 600;
    this.size = { x: 1.15 * k, y: 1.15 * k, z: 1.15 * k };
    // The site's row was checked for clear ground with a shoulder on both sides. The crates stand
    // on alternate shoulders, so they read as a loose cluster around the sign and not as a line.
    this.slots = (site?.targets ?? []).map((p, i) => {
      const side = (i % 2 ? 1 : -1) * 1.15 * k;
      const x = p.x - site!.direction.z * side, z = p.z + site!.direction.x * side;
      return { x, y: terrainFaceHeight(game.island, x, z), z };
    });
    for (const p of this.slots) {
      this.centre.x += p.x / this.slots.length; this.centre.y += p.y / this.slots.length; this.centre.z += p.z / this.slots.length;
    }
  }

  get total(): number { return this.slots.length; }
  get freed(): number { return this.rhinos.length; }
  /** True from the moment the last rhino is out until the goat leaves the yard. */
  get complete(): boolean { return this.completedAt !== undefined; }
  owns(handle: number): boolean { return this.crates.has(handle); }
  emit(cue: RescueCue): void { for (const listener of this.listeners) listener(cue); }

  private crateCentre(index: number): Vec3 {
    const p = this.slots[index]!;
    return { x: p.x, y: p.y + this.size.y / 2 + .035 * this.scale, z: p.z };
  }

  /** Stand one crate up. Returns false while the goat itself is in the way. */
  private setOut(index: number): boolean {
    const g = this.game, p = this.crateCentre(index), size = this.size;
    const blocked = g.physics.raw.intersectionWithShape(p, { x: 0, y: 0, z: 0, w: 1 },
      new RAPIER.Cuboid(size.x * .5, size.y * .5, size.z * .5), RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
      undefined, undefined, undefined, collider => g.goat.ownsBody(collider.parent()));
    if (blocked) return false;
    const yaw = index * .7;
    // Held in place so nothing but a bust moves it: a crate cannot be shoved off or lost.
    const body = g.physics.raw.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(p.x, p.y, p.z).setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
      .lockTranslations().lockRotations());
    g.physics.raw.createCollider(RAPIER.ColliderDesc.cuboid(size.x / 2, size.y / 2, size.z / 2)
      .setMass(6).setFriction(.75).setCollisionGroups(collisionGroups('prop')), body);
    const id = 'rescue-crate-' + index;
    g.physics.registerBody(body, { kind: 'prop', owner: id, data: 'rescue-crate' });
    g.budget.admit(body, { cleanupWhenSleeping: false });
    this.crates.set(body.handle, { body, id, kind: 'crate', size, color: index % 2 ? 0xe6b04c : 0xae8251, unregister: [] });
    this.standing.set(body.handle, index);
    return true;
  }

  private begin(): void {
    this.open = true;
    for (let i = 0; i < this.slots.length; i++) if (!this.setOut(i)) this.waiting.add(i);
    this.game.physics.raw.propagateModifiedBodyPositionsToColliders();
  }

  /** Pack the round away: crates, rhinos and progress. The saved record is kept. */
  clear(): void {
    const g = this.game;
    const held = g.goat.interactions.tongueBody;
    if (held && this.owns(held.handle)) g.goat.interactions.detachTongue('replaced', false);
    for (const { body } of this.crates.values()) {
      g.budget.release(body);
      if (body.isValid()) g.physics.removeBody(body);
    }
    this.crates.clear(); this.standing.clear(); this.waiting.clear(); this.struckCrates.clear();
    this.rhinos.length = 0;
    this.open = false; this.completedAt = undefined;
  }
  dispose(): void { this.clear(); this.listeners.clear(); }

  private bust(handle: number): void {
    const g = this.game, index = this.standing.get(handle), crate = this.crates.get(handle);
    if (index === undefined || !crate) return;
    const now = g.physics.time, at = this.crateCentre(index);
    const held = g.goat.interactions.tongueBody;
    if (held?.handle === handle) g.goat.interactions.detachTongue('replaced', false);
    g.budget.release(crate.body);
    if (crate.body.isValid()) g.physics.removeBody(crate.body);
    this.crates.delete(handle); this.standing.delete(handle);
    this.rhinos.push({ index, home: { ...this.slots[index]! }, freedAt: now });
    const goat = g.goat.torso.translation(), away = Math.hypot(at.x - goat.x, at.z - goat.z) || 1;
    g.sendVfxCue({ type: 'crate-break', position: { ...this.slots[index]! },
      direction: { x: (at.x - goat.x) / away, y: 0, z: (at.z - goat.z) / away }, size: this.size.x });
    this.emit({ type: 'bust', position: at, index });
    if (this.crates.size || this.waiting.size) return;
    this.completedAt = now;
    this.best.chain = this.total;
    // Heard from wherever the goat is standing: the big rhino is across the yard.
    this.emit({ type: 'complete', position: { ...goat } });
  }

  /** Which standing crate a headbutt counts against: the one the head hit, or else the nearest crate
   * the goat stands beside and faces. A grown goat's head passes over a crate and a small goat can
   * stop just short of one, so the head's own hit test is never required. */
  private struck(handle: number | undefined, facing: { x: number; z: number } | undefined): number | undefined {
    if (handle !== undefined && this.crates.has(handle)) return handle;
    const goat = this.game.goat, at = goat.torso.translation(), k = this.scale;
    const reach = goat.interactions.tuning.headbuttRange * goat.size + 1.4 * goat.size + 1.1 * k;
    let found: number | undefined, nearest = Infinity;
    for (const [candidate, index] of this.standing) {
      const p = this.crateCentre(index), dx = p.x - at.x, dz = p.z - at.z, d = Math.hypot(dx, dz);
      if (d > reach || d >= nearest || Math.abs(p.y - at.y) > 3 * k + 2 * goat.size) continue;
      // Shoulder to shoulder with a crate counts whichever way the goat faces.
      if (facing && d > 1.3 * k + .6 * goat.size && (dx * facing.x + dz * facing.z) / d < .2) continue;
      nearest = d; found = candidate;
    }
    return found;
  }

  /** Every player headbutt is offered here. `push` is the headbutt's impulse, used for its heading.
   * The crate it counts against is only marked; `tick` busts it once the headbutt has been handled. */
  noteHeadbutt(handle?: number, push?: Vec3): void {
    if (!this.open || this.complete) return;
    const along = push ? Math.hypot(push.x, push.z) : 0;
    const target = this.struck(handle, push && along > 1e-6 ? { x: push.x / along, z: push.z / along } : undefined);
    if (target !== undefined) this.struckCrates.add(target);
  }

  tick(feet: Vec3): void {
    if (!this.slots.length) return;
    const g = this.game, k = this.scale, away = groundDistance(feet, this.centre);
    if (!g.ambientLifeEnabled || away > LEAVE * k) { if (this.open) this.clear(); return; }
    if (!this.open) { if (away <= ARRIVE * k) this.begin(); return; }
    for (const handle of this.struckCrates) this.bust(handle);
    this.struckCrates.clear();
    if (this.complete) return;
    if (this.waiting.size) {
      for (const index of [...this.waiting]) if (this.setOut(index)) this.waiting.delete(index);
      g.physics.raw.propagateModifiedBodyPositionsToColliders();
    }
    // A goat that charges into a crate busts it, so the mission never depends on the headbutt landing.
    const goat = g.goat, at = goat.torso.translation(), v = goat.torso.linvel(), speed = Math.hypot(v.x, v.z);
    if (speed < RAM_SPEED * k) return;
    for (const [handle, index] of this.standing) {
      const p = this.crateCentre(index), dx = p.x - at.x, dz = p.z - at.z, d = Math.hypot(dx, dz);
      if (d > this.size.x * .72 + .75 * goat.size || Math.abs(p.y - at.y) > this.size.y + 1.5 * goat.size) continue;
      if (d > 1e-6 && (dx * v.x + dz * v.z) / (d * speed) < .3) continue;
      this.bust(handle);
      return;
    }
  }

  message(feet: Vec3): HappeningMessage | undefined {
    if (!this.open || !this.game.ambientLifeEnabled) return;
    const title = 'Crane Yard Rhino Rescue', total = this.total, now = this.game.physics.time;
    if (this.completedAt !== undefined) {
      if (now - this.completedAt > CHEER_SECONDS) return;
      return { title, task: 'All ' + total + ' little rhinos are free!',
        detail: 'THE BIG RHINO IS TRUMPETING WITH JOY', source: 'playground' };
    }
    let target: Vec3 | undefined, nearest = Infinity;
    for (const index of this.standing.values()) {
      const p = this.slots[index]!, d = groundDistance(feet, p);
      if (d < nearest) { nearest = d; target = p; }
    }
    const left = total - this.freed;
    return { title,
      task: this.freed ? this.freed + '/' + total + ' little rhinos freed' : 'Little rhinos are stuck in the crates!',
      detail: 'HEADBUTT OR CHARGE INTO A CRATE · ' + left + ' TO GO', source: 'playground', target };
  }
}
