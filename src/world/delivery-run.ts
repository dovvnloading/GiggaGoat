import { courierShift, type CourierShift } from './courier-shift';
import { copperClaw } from './copper-claw';
import { segmentProjection, terrainSurfaceHeight } from './terrain';
import type { IslandData, Vec2, Vec3 } from './types';

type LanePoint = Vec2 & { width: number };
export interface DeliveryPose extends Vec3 {
  yaw: number;
  pitch: number;
  roll: number;
  curvature: number;
  distance: number;
}
interface DeliveryRun {
  period: number;
  marketArrival: number;
  pickup: CourierShift;
  dropoff: CourierShift;
  ground(x: number, z: number): number;
  at(time: number): DeliveryPose;
}
const cache = new WeakMap<IslandData, DeliveryRun>();
const gap = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);
const closest = (points: readonly Vec2[], target: Vec2) =>
  points.reduce((best, p, i) => (gap(p, target) < gap(points[best]!, target) ? i : best), 0);

/** A physical lap from the pier to the market and back through the village streets. */
export function deliveryRun(island: IslandData): DeliveryRun {
  const existing = cache.get(island);
  if (existing) return existing;
  const { origin, scale, walk } = copperClaw(island);
  const coast = island.roads.find((r) => r.id === 'hoofington--baa-ardwalk')!;
  const bay = island.roads.find((r) => r.id === 'baa-ardwalk--downtown-bleatsville')!;
  const street = (id: string) => island.streets?.find((s) => s.id === id);
  const market = street('market'),
    arcade = street('arcade'),
    mews = street('mews'),
    clover = street('clover');
  const knots: LanePoint[] = [];
  const leg = (r: { points: Vec2[]; width: number }, start: number, end: number) => {
    const step = start <= end ? 1 : -1;
    for (let i = start; i !== end + step; i += step) {
      const p = r.points[i]!;
      if (i === start && knots.length && gap(knots.at(-1)!, p) < 3.4 * scale) {
        const join = knots.at(-1)!;
        join.x = (join.x + p.x) / 2;
        join.z = (join.z + p.z) / 2;
        continue;
      }
      if (i !== start && i !== end && Math.min(gap(p, r.points[start]!), gap(p, r.points[end]!)) < 5 * scale)
        continue;
      if (!knots.length || gap(knots.at(-1)!, p) > 0.55 * scale) knots.push({ ...p, width: r.width });
    }
  };
  let marketStop = bay.points.at(-1)! as Vec2;
  let pavedRoads = [coast, bay];
  if (market && arcade && mews && clover) {
    leg(coast, closest(coast.points, clover.points.at(-1)!), coast.points.length - 1);
    leg(bay, 0, closest(bay.points, market.points[0]!));
    leg(market, 0, closest(market.points, arcade.points[0]!));
    leg(arcade, 0, closest(arcade.points, mews.points.at(-1)!));
    leg(mews, mews.points.length - 1, 0);
    leg(clover, closest(clover.points, mews.points[0]!), clover.points.length - 2);
    marketStop = market.points[Math.floor(market.points.length * 0.28)]!;
  } else {
    // Island snapshots from before the neighborhood expansion still have the coastal ring.
    pavedRoads = island.roads.filter((r) => r.type === 'road' && r.id.includes('--'));
    for (const r of pavedRoads) leg(r, 0, r.points.length - 1);
    if (gap(knots[0]!, knots.at(-1)!) < 0.55 * scale) knots.pop();
  }
  // Establish the lane on the wide bends first. A large lateral offset on an
  // already tight inside curve would make a tiny backward loop at a junction.
  const lane = knots.map((p, i) => {
    const a = knots[(i + knots.length - 1) % knots.length]!,
      b = knots[(i + 1) % knots.length]!;
    const inset = (p.width * 0.235) / gap(a, b);
    return { x: p.x - (b.z - a.z) * inset, z: p.z + (b.x - a.x) * inset, width: p.width };
  });
  let loop = lane;
  for (let pass = 0; pass < 2; pass++) {
    loop = loop.flatMap((a, i) => {
      const b = loop[(i + 1) % loop.length]!;
      return [0.25, 0.75].map((t) => ({
        x: a.x + (b.x - a.x) * t,
        z: a.z + (b.z - a.z) * t,
        width: a.width + (b.width - a.width) * t,
      }));
    });
  }
  const curb = { x: origin.x + 7 * scale, z: origin.z + walk[0]!.z * scale };
  const start = closest(loop, curb);
  const road = loop.slice(start).concat(loop.slice(0, start));
  road.push(road[0]!);
  const lengths = [0];
  for (let i = 1; i < road.length; i++) lengths.push(lengths[i - 1]! + gap(road[i]!, road[i - 1]!));
  const total = lengths.at(-1)!;
  const marketDistance = lengths[closest(road, marketStop)]!;
  function pointAt(distance: number) {
    const d = ((distance % total) + total) % total;
    let lo = 0,
      hi = road.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (lengths[mid]! <= d) lo = mid;
      else hi = mid;
    }
    const a = road[lo]!,
      b = road[hi]!,
      f = (d - lengths[lo]!) / (lengths[hi]! - lengths[lo]!);
    return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f };
  }
  // Ring asphalt has its own surveyed grade. Residential streets follow the terrain.
  const asphalt = pavedRoads.flatMap((r) =>
    r.points.slice(1).map((b, i) => ({ a: r.points[i]!, b, half: r.width / 2 })),
  );
  const cell = 12 * scale,
    stride = 64;
  const paving = new Map<number, typeof asphalt>();
  for (const segment of asphalt) {
    const { a, b, half } = segment;
    for (
      let iz = Math.floor((Math.min(a.z, b.z) - half) / cell);
      iz <= Math.floor((Math.max(a.z, b.z) + half) / cell);
      iz++
    ) {
      for (
        let ix = Math.floor((Math.min(a.x, b.x) - half) / cell);
        ix <= Math.floor((Math.max(a.x, b.x) + half) / cell);
        ix++
      ) {
        const key = iz * stride + ix;
        if (!paving.has(key)) paving.set(key, []);
        paving.get(key)!.push(segment);
      }
    }
  }
  const ground = (x: number, z: number) => {
    let y = terrainSurfaceHeight(island, x, z) + 0.096 * scale;
    const nearby = paving.get(Math.floor(z / cell) * stride + Math.floor(x / cell));
    if (!nearby) return y;
    for (const { a, b, half } of nearby) {
      if (
        x < Math.min(a.x, b.x) - half ||
        x > Math.max(a.x, b.x) + half ||
        z < Math.min(a.z, b.z) - half ||
        z > Math.max(a.z, b.z) + half
      )
        continue;
      const hit = segmentProjection({ x, z }, a, b);
      if (hit.distance <= half) y = Math.max(y, a.y + (b.y - a.y) * hit.t + 0.2);
    }
    return y;
  };
  // Cache contact under all four tyres. Runtime sampling is constant-time.
  const count = Math.ceil(total / (0.36 * scale));
  const poses = Array.from({ length: count }, (_, i) => {
    const d = (i * total) / count,
      p = pointAt(d),
      a = pointAt(d - 1.22 * scale),
      b = pointAt(d + 1.22 * scale);
    const yaw = Math.atan2(b.x - a.x, b.z - a.z),
      c = Math.cos(yaw),
      s = Math.sin(yaw);
    const axle = (side: number, end: number) =>
      ground(
        p.x + scale * (side * 0.79 * c + end * 1.22 * s),
        p.z + scale * (-side * 0.79 * s + end * 1.22 * c),
      );
    const fl = axle(-1, 1),
      fr = axle(1, 1),
      bl = axle(-1, -1),
      br = axle(1, -1);
    return {
      ...p,
      y: (fl + fr + bl + br) / 4,
      yaw,
      pitch: -Math.atan2(fl + fr - bl - br, 4.88 * scale),
      roll: Math.atan2(fr + br - fl - bl, 3.16 * scale),
    };
  });
  const speed = 5 * scale,
    ramp = 2.2;
  // Spend longer in sharp turns. Looking a wheelbase ahead brings the truck
  // down to cornering speed before its front wheels enter the intersection.
  const travel = [0],
    look = Math.ceil((2.45 * scale * count) / total),
    step = total / count;
  for (let i = 0; i < count; i++) {
    const delta = poses[(i + look) % count]!.yaw - poses[(i + count - look) % count]!.yaw;
    const angle = Math.atan2(Math.sin(delta), Math.cos(delta));
    travel.push(travel[i]! + step * (1 + Math.min(3, 1.7 * angle * angle)));
  }
  const station = marketDistance / step,
    si = Math.floor(station);
  const marketTravel = travel[si]! + (station - si) * (travel[si + 1]! - travel[si]!);
  const lapTravel = travel[count]!;
  const duration = (metres: number) => metres / speed + ramp;
  const pickup = courierShift(island, poses[0]!, true, ground);
  const fraction = station - si,
    before = poses[si]!,
    after = poses[(si + 1) % count]!;
  const dropoff = courierShift(
    island,
    {
      ...pointAt(marketDistance),
      y: before.y + (after.y - before.y) * fraction,
      yaw:
        before.yaw +
        Math.atan2(Math.sin(after.yaw - before.yaw), Math.cos(after.yaw - before.yaw)) * fraction,
    },
    false,
    ground,
  );
  const pierWait = pickup.duration,
    marketWait = dropoff.duration;
  const marketArrival = pierWait + duration(marketTravel);
  const period = marketArrival + marketWait + duration(lapTravel - marketTravel);
  function drive(seconds: number, metres: number) {
    const t = Math.max(0, seconds),
      end = duration(metres);
    if (t < ramp) return (0.5 * speed * t * t) / ramp;
    if (t <= end - ramp) return speed * (t - ramp / 2);
    return metres - (0.5 * speed * Math.max(0, end - t) ** 2) / ramp;
  }
  const run = {
    period,
    marketArrival,
    pickup,
    dropoff,
    ground,
    at(time: number): DeliveryPose {
      const t = ((time % period) + period) % period;
      const station =
        t < marketArrival
          ? drive(t - pierWait, marketTravel)
          : marketTravel + drive(t - marketArrival - marketWait, lapTravel - marketTravel);
      let i = 0,
        hi = count;
      while (hi - i > 1) {
        const mid = (i + hi) >> 1;
        if (travel[mid]! <= station) i = mid;
        else hi = mid;
      }
      const u = (station - travel[i]!) / (travel[i + 1]! - travel[i]!);
      const distance = (i + u) * step,
        a = poses[i]!,
        b = poses[(i + 1) % count]!;
      const turn = b.yaw - a.yaw;
      return {
        x: a.x + (b.x - a.x) * u,
        y: a.y + (b.y - a.y) * u,
        z: a.z + (b.z - a.z) * u,
        yaw: a.yaw + Math.atan2(Math.sin(turn), Math.cos(turn)) * u,
        curvature: Math.atan2(Math.sin(turn), Math.cos(turn)) / step,
        pitch: a.pitch + (b.pitch - a.pitch) * u,
        roll: a.roll + (b.roll - a.roll) * u,
        distance,
      };
    },
  };
  cache.set(island, run);
  return run;
}
