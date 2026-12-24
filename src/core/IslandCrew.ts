import { RAPIER, collisionGroups, type PhysicsWorld } from '../physics';
import type { Collider } from '@dimforge/rapier3d-compat';
import { boardwalkPierDecks } from '../world/boardwalk';
import { makeLocalStreets } from '../world/roads';
import { segmentProjection } from '../world/terrain';
import type { IslandData, Vec3 } from '../world/types';
import type { HappeningId, IslandHappenings } from './IslandHappenings';
import type { IslandTravel } from './IslandTravel';
import type { IslandTraffic, TrafficVehicle } from './IslandTraffic';
import { isAmbientSegmentSafe, type AmbientNavigation } from '../world/ambient-navigation';

export const CREW = {
  pip: {
    name: 'Pip Hearth',
    height: 1.68,
    hello: 'Three rolls to a batch. Give the oven window a bleat!',
    working: 'Fresh out! Catch them before they cool.',
  },
  vesper: {
    name: 'Vesper',
    height: 1.83,
    hello: 'Hear the kick? Bleat on three downbeats and I’ll flip the record.',
    working: 'Here comes the downbeat.',
  },
  marlo: {
    name: 'Marlo Tide',
    height: 1.74,
    hello: 'Runabout’s alongside. Board at the end of the pier.',
    working: 'Watch the wake on your way out!',
  },
  lux: {
    name: 'Lux Wick',
    height: 1.55,
    hello: 'A bleat at the signal lantern tells the boats we’re here.',
    working: 'There! They saw us from the water.',
  },
  tavi: {
    name: 'Tavi Ridge',
    height: 1.93,
    hello: 'Cable car’s ready. Step aboard for the summit.',
    working: 'Car on the line. Keep the landing clear.',
  },
  beth: {
    name: 'Beth', height: 1.76, site: 'needle-drop',
    hello: 'Skyler picks the music. I pick the scenic route. Look out for our white convertible!',
    working: 'That one’s going on our driving playlist.',
  },
  erin: {
    name: 'Erin the Baker', height: 1.74, site: 'honey-rolls',
    hello: 'Pip’s got the dough. Give the oven window a bleat and I’ll call the batch.',
    working: 'Three honey rolls! First one’s yours if you can catch it.',
  },
  max: {
    name: 'Mad Max', height: 1.88, site: 'busker-break',
    hello: 'I brought the jacket. You bring the vocals. Bleat at the busking spot.',
    working: 'That’s the hook! Do it again on the encore.',
  },
  matt: {
    name: 'Matt the Mad Scientist', height: 1.83, site: 'pressure-check',
    hello: 'The needle jumps when you bleat at the gauge. Want to test my theory?',
    working: 'A repeatable result! That goes straight in the notebook.',
  },
  noni: {
    name: 'Noni', height: 1.72, site: 'needle-drop',
    hello: 'This is my shop. Vesper drops the needle. Give us three bleats on the beat.',
    working: 'There it is! Keep time with the kick drum.',
  },
  sailor: {
    name: 'Sailor', height: 1.67, site: 'needle-drop',
    hello: 'Noni saved me a spot by the speakers. Give us three bleats on the beat!',
    working: 'This is our song, Noni! Turn it up!',
  },
  skyler: {
    name: 'Skyler', height: 1.86, site: 'needle-drop',
    hello: 'Beth’s got the keys. I’m finding us a record for the long way home.',
    working: 'Perfect. Windows down, this track on repeat.',
  },
} as const;
export type CrewId = keyof typeof CREW;
interface Route {
  points: Vec3[];
  yaw: number;
}
export interface CrewMember extends Route {
  id: CrewId;
  position: Vec3;
  heading: number;
  ready: boolean;
  onDuty: boolean;
  walk: number;
  gait: number;
  progress: number;
  direction: number;
  wait: number;
  near: boolean;
  playerDistance: number;
  /** The way round to the player, in the world. */
  bearing: number;
  greetedAt: number;
  work: boolean;
  /** One character instance changes seats; no duplicate people remain at the shop. */
  riding?: TrafficVehicle;
  socialTarget?: CrewId;
  collider?: Collider;
}

function routes(
  island: IslandData,
  happenings: IslandHappenings,
  travel: IslandTravel,
  ground: (x: number, z: number) => number,
  supports: readonly Collider[],
  navigation: AmbientNavigation,
): Partial<Record<CrewId, Route>> {
  const result: Partial<Record<CrewId, Route>> = {},
    k = island.size / 600;
  const streets = [...island.roads, ...makeLocalStreets(island)].flatMap((r) =>
    r.points.slice(1).map((b, i) => ({ a: r.points[i]!, b, half: r.width / 2 })),
  );
  function nearProp(p: Vec3): boolean {
    return island.props.some(({ transform, size, collidable, kind }) => {
      if (!collidable || kind === 'pier' || kind === 'platform') return false;
      const { position: at, rotationY: a } = transform;
      if (at.y + size.y / 2 <= p.y + 0.2 * k || at.y - size.y / 2 > p.y + 1.9 * k) return false;
      const dx = p.x - at.x,
        dz = p.z - at.z,
        c = Math.cos(a),
        s = Math.sin(a);
      return (
        Math.abs(c * dx - s * dz) < size.x / 2 + 0.39 * k && Math.abs(s * dx + c * dz) < size.z / 2 + 0.39 * k
      );
    });
  }
  // Keep crew off every parked vehicle and the cable car platforms, which the cabins share.
  const parked = [...Object.values(travel.craft).flatMap((c) => [c.home, c.stop]), travel.summit];
  function nearRide(p: Vec3): boolean {
    return parked.some((at) => Math.hypot(p.x - at.x, p.z - at.z) < 3.6 * k);
  }
  function along(id: CrewId, at: Vec3, yaw: number): void {
    for (const offset of [1.8, -1.8, 2.9, -2.9, 4.0, -4.0, 5.4, -5.4, 7, -7, 8.5, -8.5])
      for (const depth of [0.55, 1.5, 2.5, 3.7]) {
        const points: Vec3[] = [];
        for (let i = 0; i <= 8; i++) {
          const lateral = (offset + Math.sign(offset) * i * 0.25) * k,
            front = depth * k;
          const x = at.x + Math.cos(yaw) * lateral + Math.sin(yaw) * front,
            z = at.z - Math.sin(yaw) * lateral + Math.cos(yaw) * front;
          const p = { x, y: ground(x, z), z };
          if (
            p.y < island.seaLevel + 0.18 * k ||
            Math.abs(p.y - at.y) > 1.4 * k ||
            (i && Math.abs(p.y - points[i - 1]!.y) > 0.15 * k) ||
            nearProp(p) ||
            nearRide(p) ||
            Object.values(result).some((route) =>
              route.points.some((other) => Math.hypot(other.x - p.x, other.z - p.z) < 4.8 * k),
            ) ||
            streets.some((r) => segmentProjection(p, r.a, r.b).distance < r.half + 0.34 * k)
          )
            break;
          points.push(p);
        }
        if (points.length === 9) {
          result[id] = { points, yaw };
          return;
        }
      }
  }
  for (const [id, activity] of [
    ['pip', 'honey-rolls'],
    ['vesper', 'needle-drop'],
    ['lux', 'signal-home'],
    ['erin', CREW.erin.site],
    ['max', CREW.max.site],
    ['matt', CREW.matt.site],
    ['noni', CREW.noni.site],
  ] as const) {
    const site = happenings.sites.find((s) => s.definition.id === activity);
    if (site) along(id, site.position, site.yaw);
  }
  const records = happenings.sites.find((s) => s.definition.id === 'needle-drop');
  if (records) {
    // Reserve complete, short strolling lanes on the actual paved frontage.
    // The pair stays a conversational distance apart even when either pauses.
    const clear = (points: Vec3[]): boolean => points.every((p, i) =>
      !nearProp(p) && !nearRide(p) &&
      streets.every((r) => segmentProjection(p, r.a, r.b).distance >= r.half + .4 * k) &&
      Object.values(result).every((route) =>
        route.points.every((other) => Math.hypot(other.x - p.x, other.z - p.z) >= 1.15 * k)) &&
      isAmbientSegmentSafe(navigation, i ? points[i - 1]! : p, p, .36 * k, 1.93 * k));
    const shortRoute = (at: Vec3, yaw: number, side = 0): Vec3[] =>
      Array.from({ length: 9 }, (_, i) => {
        const x = at.x + Math.cos(yaw) * side * k + Math.sin(yaw) * i * .1 * k;
        const z = at.z - Math.sin(yaw) * side * k + Math.cos(yaw) * i * .1 * k;
        return { x, y: ground(x, z), z };
      });
    const candidates = navigation.nodes
      .filter(({ position: p }) => Math.hypot(p.x - records.position.x, p.z - records.position.z) < 14 * k)
      .slice();
    const noni = result.noni;
    if (noni) {
      const friend = noni.points[4]!;
      candidates.sort((a, b) =>
        Math.hypot(a.position.x - friend.x, a.position.z - friend.z) -
        Math.hypot(b.position.x - friend.x, b.position.z - friend.z));
      for (const { position } of candidates) {
        // Keep Sailor beside Noni rather than wandering to another shop.
        if (Math.hypot(position.x - friend.x, position.z - friend.z) > 4.2 * k) break;
        const points = shortRoute(position, records.yaw);
        if (!clear(points)) continue;
        result.sailor = { points, yaw: Math.atan2(friend.x - position.x, friend.z - position.z) };
        break;
      }
    }
    candidates.sort((a, b) =>
      Math.hypot(a.position.x - records.position.x, a.position.z - records.position.z) -
      Math.hypot(b.position.x - records.position.x, b.position.z - records.position.z));
    pairSearch: for (const { position } of candidates) {
      for (const yaw of [records.yaw, records.yaw + Math.PI / 2]) {
        const beth = shortRoute(position, yaw, -1), skyler = shortRoute(position, yaw, 1);
        if (!clear(beth) || !clear(skyler)) continue;
        result.beth = { points: beth, yaw: yaw + Math.PI / 2 };
        result.skyler = { points: skyler, yaw: yaw - Math.PI / 2 };
        break pairSearch;
      }
    }
  }
  const tram = travel.craft.tram;
  // Find a broad tread beside the station. A path can be level along its length
  // while the conductor and the approaching passenger are both standing on a cross-slope.
  const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
  function trailHeight(x: number, z: number): number {
    ray.origin.x = x;
    ray.origin.y = ground(x, z) + 4 * k;
    ray.origin.z = z;
    let depth = 8 * k;
    for (const surface of supports) {
      const hit = surface.castRay(ray, depth, false);
      if (hit >= 0 && hit < depth) depth = hit;
    }
    return ray.origin.y - depth;
  }
  const footing = (x: number, z: number): Vec3 | undefined => {
    const y = trailHeight(x, z),
      span = 0.55 * k;
    if (Math.abs(y - tram.stop.y) > 4.5 * k || nearRide({ x, y, z })) return;
    const grade =
      Math.hypot(
        trailHeight(x + span, z) - trailHeight(x - span, z),
        trailHeight(x, z + span) - trailHeight(x, z - span),
      ) /
      (2 * span);
    if (grade > 0.24 || nearProp({ x, y, z })) return;
    return { x, y, z };
  };
  stationSearch: for (let radius = 3; radius <= 15; radius++) {
    for (let sector = 0; sector < 24; sector++) {
      const bearing = (sector * Math.PI) / 12,
        x = tram.stop.x + Math.sin(bearing) * radius * k,
        z = tram.stop.z + Math.cos(bearing) * radius * k;
      if (!footing(x, z)) continue;
      for (const turn of [0, 0.5, -0.5, 1, -1, 1.5, -1.5, Math.PI]) {
        const yaw = bearing + turn;
        const stand = footing(x + Math.sin(yaw + 0.2) * 2.6 * k, z + Math.cos(yaw + 0.2) * 2.6 * k);
        if (!stand) continue;
        const points: Vec3[] = [];
        for (let i = 0; i <= 8; i++) {
          const p = footing(x + i * 0.25 * k * Math.cos(yaw), z - i * 0.25 * k * Math.sin(yaw));
          if (!p || (i && Math.abs(p.y - points[i - 1]!.y) > 0.09 * k)) break;
          points.push(p);
        }
        if (points.length === 9) {
          result.tavi = { points, yaw };
          break stationSearch;
        }
      }
    }
  }
  const stop = travel.craft.boat.stop;
  const deck = boardwalkPierDecks(island).find(
    (p) =>
      p.kind === 'pier' &&
      Math.abs(p.transform.position.x - stop.x) <= p.size.x / 2 &&
      Math.abs(p.transform.position.z - stop.z) <= p.size.z / 2,
  );
  if (deck) {
    const center = deck.transform.position,
      side = Math.sign(center.x - stop.x) || 1;
    const deckEdge = Math.max(0, deck.size.z / 2 - 0.62 * k);
    for (const offset of [-2.9, 2.9, -1.2, 1.2, 3.7, -3.7, 0]) {
      const z = center.z + Math.sign(offset) * Math.min(Math.abs(offset) * k, deckEdge),
        y = center.y + deck.size.y / 2;
      const points = Array.from({ length: 9 }, (_, i) => ({ x: stop.x + side * (1.2 + i * 0.25) * k, y, z }));
      if (points.every((p) => Math.abs(p.x - center.x) < deck.size.x / 2 - 0.4 * k && !nearProp(p))) {
        result.marlo = { points, yaw: (side * Math.PI) / 2 };
        break;
      }
    }
  }
  return result;
}

export class IslandCrew {
  readonly members: CrewMember[];
  readonly scale: number;
  private traffic?: IslandTraffic;
  constructor(
    island: IslandData,
    private happenings: IslandHappenings,
    private travel: IslandTravel,
    ground: (x: number, z: number) => number,
    private physics: PhysicsWorld,
    supports: readonly Collider[],
    navigation: AmbientNavigation,
  ) {
    this.scale = island.size / 600;
    const paths = routes(island, happenings, travel, ground, supports, navigation);
    this.members = (Object.keys(CREW) as CrewId[]).flatMap((id, i) => {
      const route = paths[id];
      return route
        ? [
            {
              ...route,
              id,
              position: { ...route.points[0]! },
              heading: route.yaw,
              ready: false,
              onDuty: false,
              walk: 0,
              gait: 0,
              progress: 0,
              direction: 1,
              wait: id === 'beth' || id === 'skyler' ? 3 : 1.4 + (i % 5) * 0.43,
              near: false,
              playerDistance: Infinity,
              bearing: route.yaw,
              greetedAt: -Infinity,
              work: false,
              socialTarget: id === 'beth' ? 'skyler' : id === 'skyler' ? 'beth' :
                id === 'sailor' ? 'noni' : id === 'noni' ? 'sailor' : undefined,
            },
          ]
        : [];
    });
  }

  bindTraffic(traffic: IslandTraffic): void {
    this.traffic = traffic;
    const homes = ['beth', 'skyler'].flatMap(id => {
      const actor = this.members.find(a => a.id === id);
      return actor ? [actor.points[0]!] : [];
    });
    if (homes.length === 2) traffic.setCompanionHome(homes);
  }

  get companionsReady(): boolean {
    return ['beth', 'skyler'].every(id => this.members.some(a => a.id === id && a.ready));
  }

  step(dt: number, time: number, player: Vec3, sea: number, enabled: boolean): void {
    const k = this.scale;
    const pair = this.members.filter(a => a.id === 'beth' || a.id === 'skyler');
    const pairNear = pair.some(a => Math.abs(player.y - a.position.y) < 2.6 * k &&
      Math.hypot(player.x - a.position.x, player.z - a.position.z) < (a.near ? 5.2 : 3.8) * k);
    const pairDistance = Math.min(...pair.map(a => Math.hypot(player.x - a.position.x, player.z - a.position.z) / k));
    for (const a of this.members) {
      const companion = a.id === 'beth' || a.id === 'skyler';
      const car = companion ? this.traffic?.companionCar : undefined;
      if (car?.active) {
        a.riding = car;
        Object.assign(a.position, { x: car.pose.x, y: car.pose.y, z: car.pose.z });
        a.heading = car.pose.yaw;
        a.onDuty = enabled && a.ready && car.available && sea < car.pose.y + .055 * k;
        a.playerDistance = Math.hypot(player.x - car.pose.x, player.z - car.pose.z) / k;
        const near = a.onDuty && a.playerDistance < 6 && Math.abs(player.y - car.pose.y) < 3 * k;
        if (near && !a.near) a.greetedAt = time;
        a.near = near;
        a.walk = 0;
        a.work = false;
        a.collider?.setEnabled(false);
        continue;
      }
      if (a.riding) {
        a.riding = undefined;
        a.progress = 0;
        a.direction = 1;
        a.wait = 3;
        a.walk = 0;
        a.near = false;
        Object.assign(a.position, a.points[0]);
        a.heading = a.yaw;
      }
      a.onDuty = enabled && a.ready && sea < a.position.y + 0.055 * k;
      const dx = player.x - a.position.x,
        dz = player.z - a.position.z,
        distance = Math.hypot(dx, dz) / k;
      a.playerDistance = distance;
      a.bearing = Math.atan2(dx, dz);
      const sameLevel = Math.abs(player.y - a.position.y) < 2.6 * k;
      if (!a.onDuty || (companion ? pairDistance : distance) > 68) {
        a.near = false;
        a.collider?.setEnabled(false);
        continue;
      }
      const near = sameLevel && distance < (a.near ? 5.2 : 3.8);
      if (near && !a.near) a.greetedAt = time;
      a.near = near;
      switch (a.id) {
        case 'erin':
        case 'pip':
          a.work = !!this.happenings.bakery?.active(time);
          break;
        case 'noni':
        case 'vesper':
        case 'sailor':
        case 'beth':
        case 'skyler':
          a.work = this.happenings.records?.age(time) !== undefined;
          break;
        case 'lux':
        case 'matt':
        case 'max': {
          const activity: HappeningId = a.id === 'lux' ? 'signal-home' : CREW[a.id].site;
          const site = this.happenings.sites.find((s) => s.definition.id === activity);
          a.work = !!site && this.happenings.reaction(site, time) !== undefined;
          break;
        }
        case 'marlo':
          a.work = this.travel.active === 'boat';
          break;
        case 'tavi':
          a.work = this.travel.active === 'tram';
          break;
      }
      const walking = !(companion ? pairNear : near) && !a.work && a.wait <= 0;
      a.walk += (Number(walking) - a.walk) * Math.min(1, dt * 8);
      let heading = a.yaw;
      if (walking) {
        // An unhurried stroll at the same speed on every route. They turn round first, then set off, and ease up before they stop.
        const last = a.points[8]!, length = Math.hypot(last.x - a.points[0]!.x, last.z - a.points[0]!.z) / k || 1;
        const facing = Math.cos(a.heading - Math.atan2((last.x - a.points[0]!.x) * a.direction, (last.z - a.points[0]!.z) * a.direction));
        const remaining = (a.direction > 0 ? 1 - a.progress : a.progress) * length;
        a.progress += a.direction * dt * .66 / length * a.walk * Math.max(.04, facing) ** 2 * Math.min(1, .3 + remaining * 2.4);
        if (a.progress >= 1 || a.progress <= 0) {
          a.progress = Math.max(0, Math.min(1, a.progress));
          a.direction *= -1;
          a.wait = companion ? 8.5 : 3.2 + (a.id.length % 3) * 0.65;
        }
        const f = a.progress * 8,
          i = Math.min(7, Math.floor(f)),
          p = a.points[i]!,
          q = a.points[i + 1]!,
          u = f - i;
        a.position.x = p.x + (q.x - p.x) * u;
        a.position.y = p.y + (q.y - p.y) * u;
        a.position.z = p.z + (q.z - p.z) * u;
        heading = Math.atan2((q.x - p.x) * a.direction, (q.z - p.z) * a.direction);
        a.gait += dt * 6.6 * Math.max(0, facing);
      } else if (!(companion ? pairNear : near)) a.wait = Math.max(0, a.wait - dt);
      const friend = a.socialTarget && this.members.find(other => other.id === a.socialTarget);
      if (!walking && !near && friend && !friend.riding)
        heading = Math.atan2(friend.position.x - a.position.x, friend.position.z - a.position.z);
      if (near) heading = Math.atan2(dx, dz);
      const delta = heading - a.heading;
      a.heading += Math.atan2(Math.sin(delta), Math.cos(delta)) * Math.min(1, dt * 5);
      if (!a.collider?.isEnabled() && sameLevel && distance <= 1.2) {
        // Defer both the figure and its solid body if a player occupies the spawn.
        a.onDuty = false;
        continue;
      }
      const radius = .3 * k, halfHeight = CREW[a.id].height * k / 2;
      const center = { x: a.position.x, y: a.position.y + halfHeight, z: a.position.z };
      if (!a.collider) {
        a.collider = this.physics.raw.createCollider(
          RAPIER.ColliderDesc.capsule(halfHeight - radius, radius)
            .setTranslation(center.x, center.y, center.z)
            .setCollisionGroups(collisionGroups('terrain', 'goat')),
        );
      } else {
        a.collider.setTranslation(center);
        a.collider.setEnabled(true);
      }
    }
  }

  dispose(): void {
    for (const a of this.members) if (a.collider?.isValid()) this.physics.raw.removeCollider(a.collider, false);
  }
}
