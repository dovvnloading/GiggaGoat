import { copperClaw, diningFloor, LOBSTER_COOK_SECONDS } from './copper-claw';
import type { IslandData, Vec3 } from './types';

type Place = 'pass' | 'cargo' | 'market' | 'paws';
interface Mark extends Vec3 {
  yaw: number;
}
interface Beat {
  at: number;
  foot: Mark;
  distance: number;
  stand: number;
  cab: number;
  hatch: number;
  carry: number;
  parcel: Place;
}

export interface CourierShift {
  duration: number;
  cargo: Vec3;
  pass: Vec3;
  market: Vec3;
  at(seconds: number): {
    foot: Mark;
    distance: number;
    stand: number;
    cab: number;
    hatch: number;
    carry: number;
    from: Place;
    to: Place;
    mix: number;
    walking: number;
  };
}

const ease = (x: number) => x * x * (3 - 2 * x);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const turn = (a: number, b: number, t: number) => a + t * Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** All distances and dwell times come from the actual stop and pedestrian route on this island. */
export function courierShift(
  island: IslandData,
  parked: Mark,
  pickup: boolean,
  ground: (x: number, z: number) => number,
): CourierShift {
  const { origin, scale, walk } = copperClaw(island);
  const { yaw } = parked,
    cs = Math.cos(yaw),
    sn = Math.sin(yaw);
  function atTruck(x: number, z: number, height?: number): Mark {
    const wx = parked.x + (x * cs + z * sn) * scale,
      wz = parked.z + (-x * sn + z * cs) * scale;
    return { x: wx, z: wz, y: height === undefined ? ground(wx, wz) : parked.y + height * scale, yaw };
  }
  function atPier(x: number, z: number): Mark {
    const at = { x: origin.x + x * scale, y: origin.y, z: origin.z + z * scale, yaw: 0 };
    at.y = diningFloor(island, at) ?? ground(at.x, at.z);
    return at;
  }
  const seat = atTruck(-0.39, 1.08, 0.66),
    step = atTruck(-1.02, 1.1, 0.38);
  const outside = atTruck(-1.65, 1.08),
    flank = atTruck(-1.65, -2.65),
    rear = atTruck(-0.25, -2.91);
  const pass = atPier(-3.82, 7.46);
  pass.y += 1.3 * scale;
  const market = atTruck(-4.35, 1.08);
  market.y += 0.87 * scale;
  const cargo = atTruck(-0.25, -2.1, 0.85);
  const end = pickup ? atPier(-3.23, 7.46) : atTruck(-3.76, 1.08);
  const entrance = walk[0]!.z;
  const path = pickup
    ? [atPier(0.1, entrance - 0.45), atPier(0.1, entrance + 2), atPier(0.1, 4.0), atPier(-3.07, 5.0), end]
    : [end];
  const beats: Beat[] = [];
  let foot = seat,
    distance = 0,
    stand = 0,
    cab = 0,
    hatch = 0,
    carry = 0;
  let parcel: Place = pickup ? 'pass' : 'cargo';
  const mark = (dt: number) =>
    beats.push({ at: (beats.at(-1)?.at ?? 0) + dt, foot, distance, stand, cab, hatch, carry, parcel });
  function face(angle: number) {
    if (Math.abs(Math.atan2(Math.sin(angle - foot.yaw), Math.cos(angle - foot.yaw))) < 0.012) return;
    foot = { ...foot, yaw: angle };
    mark(0.3);
  }
  function walkTo(p: Mark) {
    const metres = Math.hypot(p.x - foot.x, p.z - foot.z) / scale;
    if (metres < 0.01) return;
    const heading = Math.atan2(p.x - foot.x, p.z - foot.z);
    face(heading);
    foot = { ...p, yaw: heading };
    distance += metres;
    mark(metres / (carry ? 2.15 : 2.55));
  }
  function loadBay(collect: boolean) {
    walkTo(flank);
    walkTo(rear);
    face(yaw);
    hatch = 1;
    mark(0.66);
    carry = collect ? 1 : 0;
    parcel = collect ? 'paws' : 'cargo';
    mark(0.7);
    hatch = 0;
    mark(0.58);
    walkTo(flank);
    walkTo(outside);
  }
  mark(0);
  mark(0.35);
  cab = 1;
  mark(0.52);
  foot = { ...step, yaw: yaw - Math.PI / 2 };
  stand = 0.42;
  mark(0.49);
  foot = { ...outside, yaw: yaw - Math.PI / 2 };
  stand = 1;
  mark(0.62);
  cab = 0;
  mark(0.46);
  if (!pickup) loadBay(true);
  for (const p of path) walkTo(p);
  face(pickup ? -Math.PI / 2 : yaw - Math.PI / 2);
  // A customer ticket may already be on the stove when this round starts.
  // At short piers allow time for both dishes before lifting the box.
  mark(pickup ? Math.max(0.35, 2 * LOBSTER_COOK_SECONDS + 0.35 - beats.at(-1)!.at) : 0.35);
  carry = pickup ? 1 : 0;
  parcel = pickup ? 'paws' : 'market';
  mark(0.81);
  mark(0.32);
  for (const p of path.slice(0, -1).reverse()) walkTo(p);
  walkTo(outside);
  if (pickup) loadBay(false);
  face(yaw + Math.PI / 2);
  cab = 1;
  mark(0.53);
  foot = { ...step, yaw: yaw + Math.PI / 2 };
  stand = 0.42;
  mark(0.62);
  foot = seat;
  stand = 0;
  mark(0.51);
  cab = 0;
  mark(0.53);
  mark(0.32);
  const duration = beats.at(-1)!.at;
  return {
    duration,
    pass,
    cargo,
    market,
    at(seconds) {
      let i = 1;
      while (i < beats.length - 1 && beats[i]!.at < seconds) i++;
      const a = beats[i - 1]!,
        b = beats[i]!;
      const t = Math.max(0, Math.min(1, (seconds - a.at) / (b.at - a.at)));
      const f = ease(t),
        moving = b.distance > a.distance;
      const u = moving ? t : f;
      const x = lerp(a.foot.x, b.foot.x, u),
        z = lerp(a.foot.z, b.foot.z, u);
      let y = lerp(a.foot.y, b.foot.y, u);
      if (moving) y = (pickup ? diningFloor(island, { x, y, z }) : undefined) ?? ground(x, z);
      return {
        foot: { x, y, z, yaw: turn(a.foot.yaw, b.foot.yaw, f) },
        distance: lerp(a.distance, b.distance, u),
        stand: lerp(a.stand, b.stand, f),
        cab: lerp(a.cab, b.cab, f),
        hatch: lerp(a.hatch, b.hatch, f),
        carry: lerp(a.carry, b.carry, f),
        walking: moving ? Math.min(1, (seconds - a.at) * 8, (b.at - seconds) * 8) : 0,
        from: a.parcel,
        to: b.parcel,
        mix: f,
      };
    },
  };
}
