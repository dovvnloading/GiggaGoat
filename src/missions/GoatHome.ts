import { RAPIER, V, add, type PhysicsWorld } from '../physics';
import { yawQuaternion } from '../physics/math';
import { segmentProjection, terrainSurfaceHeight } from '../world/terrain';
import type { IslandData, Vec2, Vec3 } from '../world/types';
import type { Game } from '../core/Game';
import { CAR_IDS, YARD_IDS, type CarId, type YardId } from './catalogue';
import { rebound } from './Springboard';
import { BAY_X, BAY_Z, CHIMNEY, DOOR_Z, HOUSE, LAMPS, LETTERBOX, PLOT, POOL, PORCH, POSTS, stairs, TOWER } from './home/plan';

/** Where the house stands. Local −Z is the front, where the drive runs out to the road. */
export interface HomeSite { x: number; y: number; z: number; yaw: number; scale: number }
export interface Bay { x: number; z: number; heading: number }

export const YARD_SPOTS: Record<YardId, readonly [x: number, z: number, radius: number]> = {
  'hot-tub': [-10, 5.4, 1.75], trampoline: [10.2, 6, 2.1], fountain: [0, -9.8, 1.5], gnomes: [2.7, -3.6, 0], fireworks: [12.8, 11.2, .8],
  lanterns: [0, -6.4, 0], flamingos: [-12.8, .4, 0], 'giant-duck': [-10.4, 10.4, 1.35], 'disco-floor': [9, .3, 2.2], statue: [-7.4, .1, .85],
};

export const homePoint = (site: HomeSite, x: number, z: number): Vec2 => {
  const c = Math.cos(site.yaw), s = Math.sin(site.yaw), k = site.scale;
  return { x: site.x + (c * x + s * z) * k, z: site.z + (-s * x + c * z) * k };
};
export const homeLocal = (site: HomeSite, at: Vec2): Vec2 => {
  const c = Math.cos(site.yaw), s = Math.sin(site.yaw), dx = at.x - site.x, dz = at.z - site.z;
  return { x: (c * dx - s * dz) / site.scale, z: (s * dx + c * dz) / site.scale };
};
export const homeBays = (site: HomeSite): Record<CarId, Bay> => Object.fromEntries(CAR_IDS.map((id, i) =>
  [id, { ...homePoint(site, BAY_X[i]!, BAY_Z), heading: -site.yaw }])) as Record<CarId, Bay>;

const SMALL = new Set(['grass-tuft', 'flower', 'mushroom']);

/** Look for a level, empty meadow a short trot from Hoofington with a clear run out to a road.
 * It only reads the finished island, so nothing already placed has to move. */
export function placeHome(island: IslandData): HomeSite | undefined {
  const village = island.pois.find(p => p.id === 'hoofington')?.center;
  if (!village) return;
  const k = island.size / 600, half = PLOT.half * k, depth = PLOT.depth * k;
  const near = (at: Vec2, reach: number): boolean => Math.hypot(at.x - village.x, at.z - village.z) < reach * k;
  const solids = [
    ...island.props.filter(p => !SMALL.has(p.kind)).map(p => ({ at: p.transform.position, r: Math.hypot(p.size.x, p.size.z) * .42 })),
    ...island.colliders.filter(p => p.shape !== 'heightfield').map(p => ({ at: p.transform.position, r: Math.hypot(p.size.x, p.size.z) * .42 })),
    ...island.spawns.map(p => ({ at: p.position, r: 4 * k })), ...island.relics.map(p => ({ at: p.position, r: 2 * k })),
    // The balloon meadow, the bullfrog and the couch already park round the village.
    ...[[-15, 40], [-28, 19], [23, -31]].map(([x, z]) => ({ at: { x: village.x + x! * k, z: village.z + z! * k }, r: 9 * k })),
  ].filter(p => near(p.at, 170));
  const roads = [...island.roads, ...(island.localStreets ?? [])].flatMap(road => road.points.slice(1).map((b, i) =>
    ({ a: road.points[i]!, b, half: road.width / 2 }))).filter(s => near(s.a, 190) || near(s.b, 190));
  const roadGap = (at: Vec2): number => roads.reduce((best, s) => Math.min(best, segmentProjection(at, s.a, s.b).distance - s.half), Infinity);
  let best: HomeSite | undefined, bestScore = Infinity;
  for (let gx = -30; gx <= 30; gx++) for (let gz = -30; gz <= 30; gz++) {
    const x = village.x + gx * 4 * k, z = village.z + gz * 4 * k, away = Math.hypot(gx, gz) * 4;
    if (away < 38 || away > 118) continue;
    const y = terrainSurfaceHeight(island, x, z);
    if (y < island.seaLevel + 1.6 * k) continue;
    const local = solids.filter(p => Math.hypot(p.at.x - x, p.at.z - z) < Math.hypot(half, depth) + p.r);
    if (local.some(p => Math.hypot(p.at.x - x, p.at.z - z) < depth * .8 + p.r)) continue;
    const gap = roadGap({ x, z });
    if (gap < depth || gap > 60 * k) continue;
    for (let turn = 0; turn < 12; turn++) {
      const site: HomeSite = { x, y, z, yaw: turn * Math.PI / 6, scale: k };
      if (local.some(p => {
        const at = homeLocal(site, p.at);
        return Math.abs(at.x) * k < half + p.r && Math.abs(at.z) * k < depth + p.r;
      })) continue;
      let low = Infinity, high = -Infinity, wet = false;
      for (let u = -1; u <= 1; u += .25) for (let v = -1; v <= 1; v += .25) {
        const at = homePoint(site, u * PLOT.half, v * PLOT.depth), h = terrainSurfaceHeight(island, at.x, at.z);
        low = Math.min(low, h); high = Math.max(high, h);
        if (h < island.seaLevel + 1.2 * k) wet = true;
      }
      if (wet || high - low > 2.6 * k) continue;
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => homePoint(site, u! * PLOT.half, v! * PLOT.depth));
      if (corners.some(at => roadGap(at) < k)) continue;
      // The drive should lead somewhere: prefer a front that meets a road.
      let exit = 45;
      for (let run = 2; run < 45; run += 3) {
        const at = homePoint(site, 0, -PLOT.depth - run);
        if (local.some(p => Math.hypot(p.at.x - at.x, p.at.z - at.z) < p.r + 1.6 * k)) { exit = 70; break; }
        if (roadGap(at) < 0) { exit = run; break; }
      }
      const score = (high - low) / k * 7 + away * .1 + exit * .3;
      if (score < bestScore) { bestScore = score; best = site; }
    }
  }
  return best;
}

export type HomeCue = { type: 'bounce' | 'fireworks' | 'squeak' | 'soak' | 'disco' | 'gnome'; position: Vec3 };

/** The goat's own house: solid walls, six parking bays, and a garden full of things to mess about with. */
export class GoatHome {
  /** Just outside the front door. */
  readonly position: Vec3;
  /** The middle of the drive. */
  readonly yard: Vec3;
  /** Floor height of the house, level with the highest ground beneath it. */
  readonly floor: number;
  readonly listeners = new Set<(cue: HomeCue) => void>();
  /** Physics time of the last firework launch, wobble and bounce, for the view. */
  readonly last: Partial<Record<HomeCue['type'], number>> = {};
  private readonly placed = new Set<YardId>();
  private grown = 0;
  private pooled = false;

  constructor(private readonly game: Game, readonly site: HomeSite) {
    this.position = this.at(0, -1.4);
    this.yard = this.at(0, -7);
    let floor = -Infinity;
    for (const x of [-1, 0, 1]) for (const z of [-1, 0, 1]) floor = Math.max(floor, this.at(x * HOUSE.hx, HOUSE.z + z * HOUSE.hz).y);
    this.floor = floor + .06 * site.scale;
    this.build(game.physics);
  }
  at(x: number, z: number): Vec3 {
    const p = homePoint(this.site, x, z);
    return { x: p.x, y: terrainSurfaceHeight(this.game.island, p.x, p.z), z: p.z };
  }
  spot(id: YardId): Vec3 {
    const [x, z] = YARD_SPOTS[id], p = this.at(x, z);
    // A dance floor has to be flat, so it sits on its highest corner.
    if (id === 'disco-floor') for (const a of [-2, 2]) for (const b of [-2, 2]) p.y = Math.max(p.y, this.at(x + a, z + b).y);
    return p;
  }

  private solid(x: number, y: number, z: number, hx: number, hy: number, hz: number, turn = 0): void {
    const { site } = this, k = site.scale, p = homePoint(site, x, z);
    this.game.physics.raw.createCollider(RAPIER.ColliderDesc.cuboid(hx * k, hy * k, hz * k).setTranslation(p.x, y, p.z)
      .setRotation(yawQuaternion(site.yaw + turn)).setFriction(.9));
  }
  /** A round wall with room to stand inside. */
  private ring(x: number, y: number, z: number, r: number, hy: number, thick: number): void {
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2;
      this.solid(x + Math.sin(a) * r, y, z + Math.cos(a) * r, r * Math.tan(Math.PI / 12), hy, thick, a);
    }
  }
  private build(physics: PhysicsWorld): void {
    const { site, floor } = this, k = site.scale;
    this.solid(0, floor + (HOUSE.wall / 2 - .6) * k, HOUSE.z, HOUSE.hx, HOUSE.wall / 2 + .6, HOUSE.hz);
    // A gabled roof the goat can climb about on.
    const { hx, hz, wall, ridge } = HOUSE, points: number[] = [];
    for (const side of [-1, 1]) {
      for (const x of [-1, 1]) points.push(x * (hx + .5) * k, 0, side * (hz + .45) * k);
      points.push(0, (ridge - wall) * k, side * (hz + .45) * k);
    }
    const roof = RAPIER.ColliderDesc.convexHull(new Float32Array(points)), at = homePoint(site, 0, HOUSE.z);
    if (roof) physics.raw.createCollider(roof.setTranslation(at.x, floor + wall * k, at.z).setRotation(yawQuaternion(site.yaw)).setFriction(.9));
    // The goat-face porch: snout either side of the open mouth, and the lip above it.
    for (const side of [-1, 1]) this.solid(side * 1.75, floor + .45 * k, 1.75, .45, 1.85, .85);
    // The porch floor, and one smooth slope where the stairs are so nobody trips on them.
    this.solid(0, floor + (PORCH.top - .8) * k, (PORCH.front + 2.6) / 2, PORCH.half, .8, (2.6 - PORCH.front) / 2);
    const steps = stairs((x, z) => (this.at(x, z).y - floor) / k);
    if (steps) {
      const { front, half, rise, run, top } = PORCH, pitch = Math.atan2(rise, run), long = Math.hypot(rise, run) * (steps + .5) / 2;
      const z = front - Math.cos(pitch) * long - Math.sin(pitch) * -.1, p = homePoint(site, 0, z), turn = yawQuaternion(site.yaw), s = Math.sin(-pitch / 2), c = Math.cos(pitch / 2);
      physics.raw.createCollider(RAPIER.ColliderDesc.cuboid(half * k, .1 * k, long * k).setTranslation(p.x, floor + (top - Math.sin(pitch) * long - Math.cos(pitch) * .1) * k, p.z)
        .setRotation({ x: turn.w * s, y: turn.y * c, z: -turn.y * s, w: turn.w * c }).setFriction(.9));
    }
    this.solid(0, floor + 2.75 * k, 1.75, 2.2, .5, .85);
    this.solid(CHIMNEY.x, floor + (CHIMNEY.top - 1.6) * k, CHIMNEY.z, .46, 1.6, .4);
    for (const [x, z] of POSTS) this.solid(x, this.at(x, z).y + 1.8 * k, z, .12, 1.8, .12);
    this.solid(LETTERBOX.x, this.at(LETTERBOX.x, LETTERBOX.z).y + .7 * k, LETTERBOX.z, .22, .7, .3);
    // Cars steer round boxes rather than bodies, so give them the same walls.
    for (let i = -2; i <= 2; i++) for (let j = -1; j <= 1; j++) {
      const cell = homePoint(site, i * hx * .4, HOUSE.z + j * hz * .66);
      this.game.travel.block({ x: cell.x, z: cell.z, hx: 1.3 * k, hz: 1.3 * k, base: floor - k, top: floor + wall * k });
    }
  }
  /** The lookout and the searchlights only get in the way once they are there to see. */
  private grow(): void {
    const { floor, game } = this, k = this.site.scale, { level } = game.missions;
    if (level >= 2 && this.grown < 2) {
      this.grown = 2;
      this.solid(TOWER.x, floor + (TOWER.from + TOWER.floor) / 2 * k, TOWER.z, TOWER.r * .86, (TOWER.floor - TOWER.from) / 2, TOWER.r * .86);
    }
    if (game.missions.ownsPet && !this.pooled) { this.pooled = true; this.ring(POOL.x, this.at(POOL.x, POOL.z).y + .08 * k, POOL.z, .92, .22, .16); }
    if (level >= 3 && this.grown < 3) { this.grown = 3; for (const [x, z] of LAMPS) this.solid(x, this.at(x, z).y + .6 * k, z, .36, .7, .36); }
  }
  /** Garden pieces become solid when they arrive. */
  private settle(): void {
    for (const id of YARD_IDS) {
      if (this.placed.has(id) || !this.game.missions.ownsYard(id)) continue;
      const [x, z, radius] = YARD_SPOTS[id], at = this.spot(id), k = this.site.scale;
      // Never drop a statue on somebody's head.
      const goat = this.game.goat.torso.translation();
      if (radius && Math.hypot(goat.x - at.x, goat.z - at.z) < (radius + 1.2) * k) continue;
      this.placed.add(id);
      if (id === 'statue') { this.solid(x, at.y + .4 * k, z, .8, .78, .8); this.solid(x, at.y + 2.6 * k, z, .5, 1.45, 1.1); }
      if (id === 'fountain') { this.ring(x, at.y + .2 * k, z, 1.44, .5, .12); this.solid(x, at.y + 1.2 * k, z, .38, 1.35, .5); this.solid(x, at.y, z, 1.3, .24, 1.3); }
      if (id === 'hot-tub') { this.ring(x, at.y + .35 * k, z, 1.62, .62, .1); this.solid(x, at.y - .1 * k, z, 1.4, .24, 1.4); this.solid(x, at.y + .1 * k, z - 2.32, .55, .11, .18); this.solid(x, at.y + .23 * k, z - 2, .55, .24, .18); }
      if (id === 'fireworks') { this.solid(x, at.y + .7 * k, z, .95, .75, .32); this.solid(x + 1.02, at.y + .2 * k, z - .12, .2, .2, .2); }
      if (id === 'disco-floor') { this.solid(x, at.y, z, 2.03, .16, 2.03); for (const s of [-1, 1]) this.solid(x + s * 2.02, at.y + 1.2 * k, z + 2.02, .06, 1.2, .06); }
      if (id === 'giant-duck') this.game.physics.raw.createCollider(RAPIER.ColliderDesc.ball(1.25 * k).setTranslation(at.x, at.y + 1.05 * k, at.z).setRestitution(.7));
      if (id === 'statue' || id === 'fountain' || id === 'giant-duck' || id === 'hot-tub')
        this.game.travel.block({ x: at.x, z: at.z, hx: k, hz: k, base: at.y - k, top: at.y + 2 * k });
    }
  }

  inYard(at: Vec3): boolean {
    const p = homeLocal(this.site, at);
    return Math.abs(p.x) < PLOT.half && Math.abs(p.z) < PLOT.depth && Math.abs(at.y - this.site.y) < 9 * this.site.scale;
  }
  atDoor(at: Vec3): boolean {
    const p = homeLocal(this.site, at);
    return Math.hypot(p.x, p.z - DOOR_Z) < 3.4 && Math.abs(at.y - this.floor) < 2.4 * this.site.scale;
  }
  private near(id: YardId, at: Vec3, reach: number): boolean {
    const p = this.spot(id);
    return this.game.missions.ownsYard(id) && Math.hypot(at.x - p.x, at.z - p.z) < reach * this.site.scale && Math.abs(at.y - p.y) < 4 * this.site.scale;
  }
  private emit(type: HomeCue['type'], position: Vec3): void {
    this.last[type] = this.game.physics.time;
    for (const listener of this.listeners) listener({ type, position: { ...position } });
  }
  private since(type: HomeCue['type']): number { return this.game.physics.time - (this.last[type] ?? -Infinity); }

  /** A bleat beside the rack lights every rocket. */
  noteBleat(feet: Vec3): boolean {
    if (!this.near('fireworks', feet, 5) || this.since('fireworks') < 7) return false;
    this.emit('fireworks', this.spot('fireworks'));
    return true;
  }
  noteHeadbutt(feet: Vec3, reach: number): void {
    if (this.near('giant-duck', feet, 1.6 + reach / this.site.scale)) this.emit('squeak', this.spot('giant-duck'));
    if (this.near('gnomes', feet, 2.6 + reach / this.site.scale)) this.emit('gnome', feet);
  }
  tick(feet: Vec3, enabled: boolean): void {
    if (!this.inYard(feet)) return;
    this.grow();
    this.settle();
    if (!enabled) return;
    const { goat } = this.game, k = this.site.scale;
    if (this.near('trampoline', feet, 2) && this.since('bounce') > .3 && rebound(goat, feet, this.spot('trampoline').y + .62 * k, k,
      // Each good landing goes a little higher, up to a proper launch.
      fall => Math.min(15, Math.max(9.2, fall * .82 + 3.4))))
      this.emit('bounce', add(feet, V(0, .4 * k, 0)));
    if (this.near('hot-tub', feet, 1.5) && this.since('soak') > 1.1) this.emit('soak', this.spot('hot-tub'));
    if (this.near('disco-floor', feet, 2.4) && this.since('disco') > 2) this.emit('disco', this.spot('disco-floor'));
  }
}
