import { RAPIER, V } from '../physics';
import { segmentProjection, terrainSurfaceHeight } from '../world/terrain';
import type { IslandData, Vec2, Vec3 } from '../world/types';
import type { Game } from '../core/Game';

/** A stretch of empty beach: a coconut tree on the sand and something very large asleep in the shallows. */
export interface CoveSite {
  tree: Vec3;
  /** Where King Clawd stands to talk, at the water's edge. */
  stand: Vec3;
  /** Where he sleeps, out in deeper water. */
  bed: Vec3;
  /** Compass heading from the tree out to sea. */
  heading: number;
  scale: number;
}

/** His shell is this wide, in metres on the full-size island. */
export const CLAWD = { radius: 2.1, height: 3.3 } as const;
const RISE = 2.6, SINK = 2.2, LEAVE = 46;
const SMALL = new Set(['grass-tuft', 'flower', 'mushroom']);

/** Reads the finished island for a level bit of sand with open sea just past it. Never moves anything. */
export function placeCove(island: IslandData): CoveSite | undefined {
  const k = island.size / 600, sea = island.seaLevel, floor = (x: number, z: number) => terrainSurfaceHeight(island, x, z);
  const pier = island.pois.find(p => p.id === 'baa-ardwalk')?.center;
  if (!pier) return;
  const near = (at: Vec2, reach: number): boolean => Math.hypot(at.x - pier.x, at.z - pier.z) < reach * k;
  const solids = [
    ...island.props.filter(p => !SMALL.has(p.kind)).map(p => ({ at: p.transform.position, r: Math.hypot(p.size.x, p.size.z) * .45 })),
    ...island.colliders.filter(p => p.shape !== 'heightfield').map(p => ({ at: p.transform.position, r: Math.hypot(p.size.x, p.size.z) * .45 })),
    ...island.spawns.map(p => ({ at: p.position, r: 5 * k })), ...island.relics.map(p => ({ at: p.position, r: 3 * k })),
    // Pinball Bandit and Quacktopus are already parked along this beach.
    ...[[-19, -21], [30, 22]].map(([x, z]) => ({ at: { x: pier.x + x! * k, z: pier.z + z! * k }, r: 8 * k })),
  ].filter(p => near(p.at, 260));
  const roads = [...island.roads, ...(island.localStreets ?? [])].flatMap(road => road.points.slice(1).map((b, i) =>
    ({ a: road.points[i]!, b, half: road.width / 2 }))).filter(s => near(s.a, 260) || near(s.b, 260));
  const clear = (at: Vec2, room: number): boolean => solids.every(p => Math.hypot(p.at.x - at.x, p.at.z - at.z) > p.r + room * k) &&
    roads.every(s => segmentProjection(at, s.a, s.b).distance > s.half + room * k);
  let best: CoveSite | undefined, bestScore = Infinity;
  for (let ring = 24; ring <= 210; ring += 6) for (let i = 0, n = Math.ceil(ring / 3); i < n; i++) {
    const a = i / n * Math.PI * 2, x = pier.x + Math.cos(a) * ring * k, z = pier.z + Math.sin(a) * ring * k;
    const y = floor(x, z), dry = (y - sea) / k;
    if (dry < .7 || dry > 3.4 || !clear({ x, z }, 2.4)) continue;
    for (let turn = 0; turn < 16; turn++) {
      const heading = turn * Math.PI / 8, dx = Math.sin(heading), dz = -Math.cos(heading);
      const at = (d: number): Vec3 => { const px = x + dx * d * k, pz = z + dz * d * k; return { x: px, y: floor(px, pz), z: pz }; };
      // Walk out from the tree to the first wet sand, then make sure it keeps getting deeper.
      let edge = 0;
      for (let d = 5; d <= 15 && !edge; d += .5) if (at(d).y < sea + .12 * k) edge = d;
      if (!edge) continue;
      const stand = at(edge), bed = at(edge + 9);
      if (bed.y > sea - 1.7 * k || !clear(stand, 3) || !clear(bed, 3.2) || !clear(at(edge / 2), 1.8)) continue;
      const slope = Math.abs(at(3).y - y) + Math.abs(floor(x + dz * 3 * k, z - dx * 3 * k) - floor(x - dz * 3 * k, z + dx * 3 * k));
      const score = ring * .12 + Math.abs(edge - 8) + slope / k * 3;
      if (score < bestScore) {
        bestScore = score;
        best = { tree: { x, y, z }, stand: { ...stand, y: Math.max(stand.y, sea - .25 * k) }, bed, heading, scale: k };
      }
    }
  }
  return best;
}

export type CoveCue = { type: 'bonk' | 'rise' | 'land' | 'sink'; position: Vec3 };

/** King Clawd, and the coconut tree that wakes him up. */
export class CrabCove {
  readonly listeners = new Set<(cue: CoveCue) => void>();
  /** 0 asleep on the sea bed, 1 standing at the water's edge. */
  rise = 0;
  awake = false;
  /** Physics time of the last thump on the trunk. */
  shaken = -Infinity;
  private readonly shell: InstanceType<typeof RAPIER.Collider>;

  constructor(private readonly game: Game, readonly site: CoveSite) {
    const { tree, stand, scale: k } = site, world = game.physics.raw;
    // The trunk leans inland a touch, so the solid part follows its lowest two metres.
    world.createCollider(RAPIER.ColliderDesc.cylinder(1.6 * k, .3 * k).setTranslation(tree.x, tree.y + 1.4 * k, tree.z).setFriction(.8));
    this.shell = world.createCollider(RAPIER.ColliderDesc.cylinder(CLAWD.height * .42 * k, CLAWD.radius * .86 * k)
      .setTranslation(stand.x, stand.y + CLAWD.height * .42 * k, stand.z).setFriction(.6));
    this.shell.setEnabled(false);
    game.travel.block({ x: tree.x, z: tree.z, hx: .35 * k, hz: .35 * k, base: tree.y, top: tree.y + 3 * k });
  }
  /** Up, settled, and in a mood to talk. */
  get up(): boolean { return this.awake && this.rise >= 1; }
  get position(): Vec3 { return this.site.stand; }
  /** Dry beach behind the tree. */
  get sand(): Vec3 {
    const { tree, heading, scale: k } = this.site, x = tree.x - Math.sin(heading) * 2.1 * k, z = tree.z + Math.cos(heading) * 2.1 * k;
    return { x, y: terrainSurfaceHeight(this.game.island, x, z), z };
  }

  private emit(type: CoveCue['type'], position: Vec3): void { for (const listener of this.listeners) listener({ type, position: { ...position } }); }

  /** One good headbutt to the trunk. Returns true when the tree was hit. */
  noteHeadbutt(feet: Vec3, facing: Vec2, reach: number): boolean {
    const { tree, scale: k } = this.site, dx = tree.x - feet.x, dz = tree.z - feet.z;
    const along = dx * facing.x + dz * facing.z, side = Math.abs(dx * facing.z - dz * facing.x);
    if (along < -.3 * k || along > reach + 1.1 * k || side > 1.1 * k + .3 * this.game.goat.size || Math.abs(tree.y - feet.y) > 2.4 * k) return false;
    this.shaken = this.game.physics.time;
    this.emit('bonk', tree);
    if (!this.awake) {
      this.awake = true;
      this.emit('rise', { ...this.site.bed, y: this.game.island.seaLevel });
    }
    return true;
  }

  /** `busy` keeps him ashore while the goat is out on his job. */
  tick(feet: Vec3, dt: number, busy: boolean): void {
    const { stand, scale: k } = this.site, away = Math.hypot(feet.x - stand.x, feet.z - stand.z) / k;
    if (busy) this.awake = true;
    else if (this.awake && this.rise >= 1 && away > LEAVE) {
      this.awake = false;
      this.emit('sink', stand);
    }
    const before = this.rise;
    this.rise = Math.max(0, Math.min(1, before + (this.awake ? dt / RISE : -dt / SINK)));
    if (before < 1 && this.rise >= 1) this.emit('land', stand);
    // His shell only turns solid once nobody is standing where it goes.
    const solid = this.up && (this.shell.isEnabled() || away > CLAWD.radius + .5 + .5 * this.game.goat.size);
    if (solid !== this.shell.isEnabled()) this.shell.setEnabled(solid);
  }
}

/** Pinchy, the royal baby. He sidles after the goat, fetches what a job needs, and rides on heads. */
export class PetCrab {
  readonly position: Vec3 = V();
  yaw = 0;
  speed = 0;
  /** Sitting on whoever is moving too fast, too high or too wet to follow. */
  carried = true;
  /** Physics time he last pinched something up, hopped on or hopped off. */
  snapAt = -Infinity;
  private lost = 0;
  private settled = 0;

  constructor(private readonly game: Game) {}

  private hop(carried: boolean): void {
    this.carried = carried;
    this.snapAt = this.game.physics.time;
    this.lost = this.settled = this.speed = 0;
  }
  tick(feet: Vec3, dt: number): void {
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
