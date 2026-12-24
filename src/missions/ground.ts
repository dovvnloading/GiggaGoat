import { CollisionLayer, V } from '../physics';
import type { Vec2, Vec3 } from '../world/types';
import type { Game } from '../core/Game';
import { mulberry32 } from '../gameplay/winterlight-wonders';
import { hashString } from '../world/random';

/** Islanders and traffic: solid only to the player, and never part of the ground. */
const passing = (collider: import('@dimforge/rapier3d-compat').Collider): boolean =>
  (collider.collisionGroups() & 0xffff) === CollisionLayer.goat;

export interface Gate { position: Vec3; yaw: number; /** Smaller where there is less room. */ size?: number }

/** A job lays itself out the same way every time it restarts. */
export const seeded = (text: string): (() => number) => mulberry32(hashString(text));

/** Finds places a goat can really walk to, by feeling along the live collision world.
 * Every search is best effort: a crowded spot gives fewer or closer places, never an error. */
export class MissionGround {
  readonly k: number;
  constructor(private readonly game: Game) { this.k = game.island.size / 600; }

  private readonly solid = (collider: import('@dimforge/rapier3d-compat').Collider): boolean => {
    const body = collider.parent();
    return !body?.isDynamic() && !this.game.goat.ownsBody(body);
  };
  /** The same without islanders and cars. The top of somebody's head is not the ground, and nobody blocks the way they are standing in. */
  private readonly land = (collider: import('@dimforge/rapier3d-compat').Collider): boolean =>
    !passing(collider) && this.solid(collider);

  /** Height of the walkable surface near a known floor height, or undefined over water, walls and drops. */
  surface(x: number, z: number, from: number): number | undefined {
    const { k, game } = this;
    const limit = game.island.size * .5 - 4 * k;
    if (Math.abs(x) > limit && !game.isAbovePierDeck(V(x, from + 1, z))) return;
    const hit = game.physics.raycast(V(x, from + 1.9 * k, z), V(0, -1, 0), 5 * k, { predicate: this.land });
    if (!hit || hit.normal.y < .72) return;
    const y = hit.point.y;
    if (y < game.water.seaLevel + .3 * k) return;
    for (const volume of game.water.listVolumes()) {
      if (Math.abs(x - volume.center.x) <= volume.halfExtents.x && Math.abs(z - volume.center.z) <= volume.halfExtents.z &&
        (volume.containsXZ?.(x, z) ?? true) && volume.center.y + volume.halfExtents.y > y) return;
    }
    return y;
  }

  /** Walk a straight line a metre at a time. Returns the far end only when nothing blocks the way. */
  walk(from: Vec3, to: Vec2): Vec3 | undefined {
    const distance = Math.hypot(to.x - from.x, to.z - from.z), steps = Math.max(1, Math.ceil(distance / this.k));
    let at = from;
    for (let i = 1; i <= steps; i++) {
      const x = from.x + (to.x - from.x) * i / steps, z = from.z + (to.z - from.z) * i / steps, y = this.surface(x, z, at.y);
      // A thin wall can stand between two footsteps, so each stride is looked along as well.
      if (y === undefined || Math.abs(y - at.y) > .85 * this.k || this.blocked(at, { x, y, z }, .75)) return;
      at = { x, y, z };
    }
    return at;
  }

  /** Something solid between two footsteps, `height` above the floor and `side` to the right of the line. */
  blocked(a: Vec3, b: Vec3, height: number, side = 0): boolean {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, flat = Math.hypot(dx, dz) || 1, length = Math.hypot(flat, dy);
    const origin = V(a.x - dz / flat * side * this.k, a.y + height * this.k, a.z + dx / flat * side * this.k);
    return !!this.game.physics.raycast(origin, V(dx / length, dy / length, dz / length), length, { predicate: this.land });
  }

  /** Like `walk`, for running: a gentle slope all the way, and nothing solid across a lane as wide as the player. */
  private lane(from: Vec3, to: Vec2): Vec3 | undefined {
    const { k } = this, steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / k));
    let at = from;
    for (let i = 1; i <= steps; i++) {
      const x = from.x + (to.x - from.x) * i / steps, z = from.z + (to.z - from.z) * i / steps, y = this.surface(x, z, at.y);
      if (y === undefined || Math.abs(y - at.y) > .5 * k) return;
      const next = { x, y, z };
      if (this.blocked(at, next, .55, -.45) || this.blocked(at, next, .55, .45)) return;
      at = next;
    }
    return at;
  }

  /** Elbow room at chest height, away from walls and people. */
  open(at: Vec3, reach = .95): boolean {
    const origin = V(at.x, at.y + .6 * this.k, at.z);
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      if (this.game.physics.raycast(origin, V(Math.cos(a), 0, Math.sin(a)), reach * this.k, { predicate: this.solid })) return false;
    }
    return true;
  }

  /** True on top of a bench, crate or low wall: the floor drops away on both sides. A plain slope does not count. */
  raised(at: Vec3): boolean {
    const r = 1.1 * this.k;
    for (let i = 0; i < 3; i++) {
      const dx = Math.cos(i * Math.PI / 3) * r, dz = Math.sin(i * Math.PI / 3) * r;
      const one = this.surface(at.x + dx, at.z + dz, at.y), two = this.surface(at.x - dx, at.z - dz, at.y);
      if (one !== undefined && two !== undefined && at.y - (one + two) / 2 > .2 * this.k) return true;
    }
    return false;
  }

  /** The floor under an anchor that may be a little off the ground, such as an islander's feet. */
  stand(at: Vec3): Vec3 {
    return { x: at.x, y: this.surface(at.x, at.z, at.y) ?? at.y, z: at.z };
  }

  /** `count` spread-out places within `reach` metres. */
  scatter(anchor: Vec3, count: number, reach: number, random: () => number, avoid: readonly Vec2[] = []): Vec3[] {
    const { k } = this, start = this.stand(anchor), found: Vec3[] = [];
    const apart = Math.min(4.2, reach * .3) * k;
    const clear = (x: number, z: number, gap: number) =>
      found.every(p => Math.hypot(p.x - x, p.z - z) > gap) && avoid.every(p => Math.hypot(p.x - x, p.z - z) > 2.4 * k);
    const turn = random() * Math.PI * 2;
    for (let i = 0; i < 90 && found.length < count; i++) {
      const a = turn + i * 2.399963, r = (4 + (reach - 4) * Math.sqrt((i % 18 + random()) / 18)) * k;
      const x = start.x + Math.cos(a) * r, z = start.z + Math.sin(a) * r;
      if (!clear(x, z, apart)) continue;
      const spot = this.walk(start, { x, z });
      if (spot && this.open(spot) && !this.raised(spot)) found.push(spot);
    }
    // Then anywhere level nearby, reached from a place already known to be good.
    for (let i = 0; i < 60 && found.length < count; i++) {
      const from = found.length ? found[i % found.length]! : start;
      const a = random() * Math.PI * 2, r = (2.4 + random() * 5) * k;
      const x = from.x + Math.cos(a) * r, z = from.z + Math.sin(a) * r;
      if (!clear(x, z, 1.8 * k)) continue;
      const spot = this.walk(from, { x, z });
      if (spot && (i > 40 || this.open(spot, .6) && !this.raised(spot))) found.push(spot);
    }
    for (let i = 0; found.length < count; i++) {
      const a = i * 2.399963, r = (1.4 + i * .12) * k;
      found.push({ x: start.x + Math.cos(a) * r, y: start.y, z: start.z + Math.sin(a) * r });
    }
    return found;
  }

  /** A winding line of gates that can be run on foot. */
  course(anchor: Vec3, count: number, random: () => number): Gate[] {
    // A few goes at a course that is easy to run, then the longest one that can be walked at all.
    let best: Gate[] = [];
    for (let i = 0; i < 6 && best.length < count; i++) {
      const gates = this.route(anchor, count, random, i < 5 ? (a, b) => this.lane(a, b) : (a, b) => this.walk(a, b));
      if (gates.length > best.length && (i < 5 || best.length < Math.min(3, count))) best = gates;
    }
    if (best.length >= Math.min(3, count)) return best;
    return this.scatter(anchor, count, 16, random).map((position, i, all) => {
      const to = all[(i + 1) % all.length]!;
      return { position, yaw: Math.atan2(to.x - position.x, position.z - to.z) };
    });
  }
  private route(anchor: Vec3, count: number, random: () => number, way: (from: Vec3, to: Vec2) => Vec3 | undefined): Gate[] {
    const { k } = this, gates: Gate[] = [];
    let at = this.stand(anchor), yaw = random() * Math.PI * 2;
    while (gates.length < count) {
      let next: Vec3 | undefined, heading = yaw;
      for (let i = 0; i < 26 && !next; i++) {
        const spread = i === 0 && !gates.length ? 0 : .35 + i * .12;
        heading = yaw + (random() - .5) * 2 * Math.min(Math.PI, spread);
        const r = (i > 18 ? 6 : 10 + random() * 5) * k;
        const x = at.x + Math.sin(heading) * r, z = at.z - Math.cos(heading) * r;
        if (gates.some(g => Math.hypot(g.position.x - x, g.position.z - z) < 6 * k)) continue;
        const spot = way(at, { x, z });
        if (spot && this.open(spot, 1.3)) next = spot;
      }
      if (!next) break;
      yaw = heading;
      gates.push({ position: next, yaw });
      at = next;
    }
    return gates;
  }

  /** Gates spaced along the roads that start nearest to a point. */
  drive(anchor: Vec3, count: number, spacing = 34): Gate[] {
    const { game, k } = this, gates: Gate[] = [], roads = game.island.roads.filter(r => r.type === 'road' && r.points.length > 2);
    let road = roads[0], index = 0, best = Infinity;
    for (const r of roads) r.points.forEach((p, i) => {
      const d = Math.hypot(p.x - anchor.x, p.z - anchor.z);
      if (d < best) { best = d; road = r; index = i; }
    });
    if (!road) return this.course(anchor, count, seeded('drive'));
    const used = new Set([road.id]);
    let step = index < road.points.length / 2 ? 1 : -1, travelled = spacing * k * .55;
    let last: Vec2 = road.points[index]!;
    for (let guard = 0; guard < 4000 && gates.length < count; guard++) {
      index += step;
      const point = road.points[index];
      if (!point) {
        // Carry on along whichever road leaves this junction.
        const end = last;
        const next = roads.filter(r => !used.has(r.id)).map(r => {
          const a = r.points[0]!, b = r.points[r.points.length - 1]!;
          const da = Math.hypot(a.x - end.x, a.z - end.z), db = Math.hypot(b.x - end.x, b.z - end.z);
          return { r, forward: da <= db, d: Math.min(da, db) };
        }).sort((a, b) => a.d - b.d)[0];
        if (!next || next.d > 60 * k) break;
        road = next.r; used.add(road.id);
        step = next.forward ? 1 : -1;
        index = next.forward ? -1 : road.points.length;
        continue;
      }
      const run = Math.hypot(point.x - last.x, point.z - last.z);
      travelled += run;
      if (travelled >= spacing * k && run > 0) {
        travelled = 0;
        gates.push({ position: { x: point.x, y: game.travel.terrain(point.x, point.z), z: point.z },
          yaw: Math.atan2(point.x - last.x, last.z - point.z) });
      }
      last = point;
    }
    return gates.length ? gates : this.course(anchor, count, seeded('drive'));
  }
}
