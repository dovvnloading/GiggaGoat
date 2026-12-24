import { copperClaw, diningFloor } from '../../world/copper-claw';
import { deliveryRun } from '../../world/delivery-run';
import type { IslandData, Vec3 } from '../../world/types';
import type { StaffId } from '../catalogue';
import type { Gate } from '../ground';

/** Where the Copper Claw's two members of staff are, and the hot run along its pier. Local +z is out to sea. */
const CHEF = { x: -5.38, z: 6.22 } as const;
/** The chef drops them all the way from the kitchen to the shore. `z` below 0 is a share of the walkway. */
const PEPPERS: readonly (readonly [x: number, z: number])[] = [[-1.7, 5.6], [.9, 8.6], [4.6, 1.5], [.5, -.3], [-.7, -.62], [.4, -.9]];
/** From the shore, straight through the dining room, to the milk. The last is the finish. */
const RUN: readonly (readonly [x: number, z: number])[] = [[0, -.8], [0, -.45], [0, -.1], [0, 1.45], [-.1, 8.7], [-.6, 16.3]];
/** The gate posts stand between the walkway's railings. */
export const PIER_GATE = .86;

/** Where one of them is right now. The courier may be on foot or at the wheel; undefined while the pier is closed. */
export function staffAt(id: StaffId, island: IslandData, time: number | null): Vec3 | undefined {
  const { origin, scale: k } = copperClaw(island);
  if (id === 'chef-otter') return { x: origin.x + CHEF.x * k, y: origin.y, z: origin.z + CHEF.z * k };
  if (time === null) return;
  const run = deliveryRun(island), t = ((time % run.period) + run.period) % run.period, market = t >= run.marketArrival;
  const shift = market ? run.dropoff : run.pickup, seconds = market ? t - run.marketArrival : t, now = seconds <= shift.duration ? shift.at(seconds) : undefined;
  if (now && now.stand > 0) return { x: now.foot.x, y: now.foot.y, z: now.foot.z };
  // In the cab. He talks through his window.
  const truck = run.at(t), s = Math.sin(truck.yaw), c = Math.cos(truck.yaw);
  return { x: truck.x + (-.39 * c + 1.08 * s) * k, y: truck.y, z: truck.z + (.39 * s + 1.08 * c) * k };
}
/** True while he is sitting in the truck. */
export function atTheWheel(island: IslandData, time: number): boolean {
  const run = deliveryRun(island), t = ((time % run.period) + run.period) % run.period, market = t >= run.marketArrival, shift = market ? run.dropoff : run.pickup, seconds = market ? t - run.marketArrival : t;
  return seconds > shift.duration || shift.at(seconds).stand === 0;
}
export function truckYaw(island: IslandData, time: number): number {
  const run = deliveryRun(island); return run.at(((time % run.period) + run.period) % run.period).yaw;
}
export const STAFF_HEIGHT: Record<StaffId, number> = { 'chef-otter': 2.26, 'courier-tabby': 1.6 };

const spot = (island: IslandData, [x, z]: readonly [number, number]): Vec3 => {
  const { origin, scale: k, walk } = copperClaw(island), at = { x: origin.x + x * k, y: origin.y, z: origin.z + (z < 0 ? -z * walk[0]!.z : z) * k };
  at.y = diningFloor(island, at) ?? origin.y; return at;
};
export const pepperSpots = (island: IslandData): Vec3[] => PEPPERS.map(p => spot(island, p));
export const hotRun = (island: IslandData): Gate[] => RUN.map((p, i) => {
  const position = spot(island, p), a = spot(island, RUN[Math.max(0, i - 1)]!), b = spot(island, RUN[Math.min(RUN.length - 1, i + 1)]!);
  return { position, yaw: Math.atan2(b.x - a.x, a.z - b.z), size: PIER_GATE };
});
/** The barrel of milk against the end railing, just past the finish. */
export const milkAt = (island: IslandData): Vec3 => spot(island, [-.6, 17.55]);
