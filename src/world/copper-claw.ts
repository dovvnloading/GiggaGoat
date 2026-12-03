import { accessSlabs } from './access-path';
import { terrainSurfaceHeight } from './terrain';
import type { IslandData, PropColliderDescriptor, Vec3 } from './types';

export const LOBSTER_COOK_SECONDS = 13.2;
export type Dinner = 'lobster' | 'steak';
export const HOUSE_MENU = { lobster: 'Butter-poached lobster', steak: 'Lobster & grilled steak' } as const;

export interface DiningBox {
  name: string;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
}
export interface CopperClaw {
  origin: Vec3;
  scale: number;
  walk: { z: number; y: number }[];
  solids: DiningBox[];
}
export const DINING_TABLES = [
  [-3.9, 11.6],
  [3.7, 6.1],
  [3.7, 11.4],
  [9.4, 5.1],
  [9.4, 10.6],
  [-4.5, 16.35],
  [3, 16.35],
] as const;
export const SUPPER_TABLES = { window: 2, veranda: 4, parasol: 6 } as const;
const cache = new WeakMap<IslandData, CopperClaw>();

/** Local +Z points out to sea, with the deck surface at local Y=0. */
export function copperClaw(island: IslandData): CopperClaw {
  const saved = cache.get(island);
  if (saved) return saved;
  const scale = island.size / 600;
  const road = island.roads.find((r) => r.from === 'hoofington' && r.to === 'baa-ardwalk')!;
  const options = [-27, -31, -23, -35, -19, -39, -15];
  const candidates = options.map((offset) => {
    const x = offset * scale;
    const i = road.points.findIndex((b, i) => i > 0 && road.points[i - 1]!.x <= x && b.x >= x);
    const b = road.points[i]!,
      a = road.points[i - 1]!;
    const dx = b.x - a.x,
      dz = b.z - a.z;
    const roadZ = a.z + (dz * (x - a.x)) / dx;
    const start = roadZ + ((road.width / 2 - 0.22 * scale) * Math.hypot(dx, dz)) / dx;
    let shore = start;
    while (shore < island.size / 2 && terrainSurfaceHeight(island, x, shore) > island.seaLevel)
      shore += scale;
    const blocked = (qx: number, qz: number, r: number) =>
      Math.abs(qx - x) < 2.65 * scale + r && qz + r > start && qz - r < shore + 12 * scale;
    const conflicts =
      island.props.filter(
        (p) =>
          p.collidable &&
          blocked(p.transform.position.x, p.transform.position.z, Math.hypot(p.size.x, p.size.z) / 2),
      ).length + (island.vergeLamps ?? []).filter((l) => blocked(l.foot.x, l.foot.z, 0.7 * scale)).length;
    return { x, start, shore, conflicts };
  });
  const site = candidates.reduce((best, p) => (p.conflicts < best.conflicts ? p : best));
  const origin = { x: site.x, y: island.seaLevel + 3.7 * scale, z: site.shore + 12 * scale };
  const length = (origin.z - site.start) / scale,
    spans = Math.ceil(length / 3.5);
  const mouth =
    Math.max(
      ...[-2, 0, 2].map(
        (dx) => (terrainSurfaceHeight(island, site.x + dx * scale, site.start) - origin.y) / scale,
      ),
    ) + 0.105;
  const walk = Array.from({ length: spans + 1 }, (_, i) => {
    const z = -length * (1 - i / spans);
    const banks = [-1.9, 0, 1.9].map(
      (x) => (terrainSurfaceHeight(island, origin.x + x * scale, origin.z + z * scale) - origin.y) / scale,
    );
    return { z, y: i === 0 ? mouth : Math.max(Math.max(...banks) + 0.12, mouth * (1 - i / spans)) };
  });
  // The walk crests gently before crossing the surf. Match both sides of every seam.
  for (let i = walk.length - 2; i > 0; i--)
    walk[i]!.y = Math.max(walk[i]!.y, walk[i + 1]!.y - 0.16 * (walk[i + 1]!.z - walk[i]!.z));
  const solids: DiningBox[] = [];
  const box = (name: string, x: number, y: number, z: number, w: number, h: number, d: number) =>
    solids.push({ name, x, y, z, w, h, d });
  box('deck', 2, -0.21, 9.2, 21, 0.42, 18.4);
  for (const z of [3, 13.5]) {
    for (const side of [-1, 1]) {
      box('wainscot', side * 3.92, 0.54, z, 4.96, 1.08, 0.18);
      box('lintel', side * 3.92, 3.58, z, 4.96, 1.12, 0.2);
      box('jamb', side * 1.5, 2.04, z, 0.16, 4.08, 0.23);
      box('corner', side * 6.38, 2.04, z, 0.22, 4.08, 0.24);
    }
    box('door-head', 0, 3.77, z, 2.85, 0.62, 0.2);
  }
  for (const side of [-1, 1]) {
    // A second door opens directly from the dining room onto the covered terrace.
    const panels =
      side === 1
        ? [
            [5.0, 4],
            [11.9, 3.2],
          ]
        : [[8.25, 10.5]];
    for (const [z, d] of panels) box('wainscot', side * 6.38, 0.54, z!, 0.18, 1.08, d!);
    for (const z of [5.2, 7.0, 10.3, 12.0]) box('stud', side * 6.38, 2.04, z, 0.17, 4.08, 0.17);
    box('header', side * 6.38, 3.85, 8.25, 0.22, 0.48, 10.72);
  }
  box('counter', -4.35, 0.6, 6.15, 1.45, 1.2, 4.25);
  box('back-bar', -5.92, 0.58, 6.3, 0.55, 1.16, 5.6);
  for (const [x, z] of DINING_TABLES) {
    box('table', x, 0.91, z, 1.8, 0.13, 1.2);
    for (const side of [-1, 1]) box('seat', x, 0.46, z + side * 1.08, 1.65, 0.14, 0.43);
  }
  for (const z of [2.35, 7.9, 13.5]) box('veranda-post', 11.8, 1.77, z, 0.2, 3.54, 0.2);
  for (const x of [-8.34, 12.34]) box('rail', x, 0.58, 9.2, 0.14, 1.16, 18.45);
  box('rail', 2, 0.58, 18.26, 20.75, 1.16, 0.14);
  box('rail', -5.16, 0.58, 0.12, 6.3, 1.16, 0.14);
  box('rail', 7.15, 0.58, 0.12, 10.3, 1.16, 0.14);
  const result = { origin, scale, walk, solids };
  cache.set(island, result);
  return result;
}

/** The timber surface beneath this point, including the graded approach from shore. */
export function diningFloor(island: IslandData, p: Vec3): number | undefined {
  const { origin, scale, walk } = copperClaw(island);
  const x = (p.x - origin.x) / scale,
    z = (p.z - origin.z) / scale;
  if (z >= 0 && z <= 18.4 && x >= -8.5 && x <= 12.5) return origin.y;
  if (Math.abs(x) > 2 || z < walk[0]!.z || z >= 0) return;
  const i = walk.findIndex((w) => w.z >= z);
  if (i === 0) return origin.y + walk[0]!.y * scale;
  const a = walk[i - 1]!,
    b = walk[i]!;
  return origin.y + (a.y + ((b.y - a.y) * (z - a.z)) / (b.z - a.z)) * scale;
}

export function dinnerInReach(island: IslandData, p: Vec3): boolean {
  const { origin, scale } = copperClaw(island);
  const x = (p.x - origin.x) / scale,
    y = (p.y - origin.y) / scale,
    z = (p.z - origin.z) / scale;
  return x >= -3.85 && x <= -0.55 && z >= 4.6 && z <= 7.7 && y >= -0.15 && y < 3.1;
}

export function copperClawColliders(island: IslandData): PropColliderDescriptor[] {
  const { origin, scale, solids, walk } = copperClaw(island);
  const world = (x: number, y: number, z: number) => ({
    x: origin.x + x * scale,
    y: origin.y + y * scale,
    z: origin.z + z * scale,
  });
  const shape = (
    name: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ): PropColliderDescriptor => ({
    id: 'copper-claw-' + name,
    shape: 'cuboid',
    surface: 'wood',
    body: { type: 'static' },
    transform: { position: world(x, y, z), rotationY: 0 },
    size: { x: w * scale, y: h * scale, z: d * scale },
  });
  const colliders = solids.map((b, i) => shape(b.name + '-' + i, b.x, b.y, b.z, b.w, b.h, b.d));
  colliders.push(shape('fish-cart', -7.22, 0.4, 5.58, 1.07, 0.8, 1.49));
  const section = (x: number, width: number, lift: number) =>
    walk.map((p) => ({
      outer: world(x, p.y + lift, p.z),
      inner: world(x + width, p.y + lift, p.z),
    }));
  colliders.push(...accessSlabs('copper-claw-walk-', section(-2, 4, 0), 0.21 * scale));
  for (const side of [-1, 1])
    colliders.push(
      ...accessSlabs(
        'copper-claw-guard-' + side + '-',
        section(side * 1.97 - 0.06, 0.12, 1.12).slice(1),
        1.12 * scale,
      ),
    );
  // Pitched roof panels have a solid top while leaving the room open beneath the rafters.
  for (const side of [-1, 1]) {
    const x = side * 3.43;
    colliders.push(
      ...accessSlabs(
        'copper-claw-roof-' + side + '-',
        [2.5, 13.99].map((z) => ({
          outer: world(x - side * 3.43, 6.93, z),
          inner: world(x + side * 3.43, 4.06, z),
        })),
        0.15 * scale,
      ),
    );
  }
  colliders.push(
    ...accessSlabs(
      'copper-claw-veranda-roof-',
      [1.95, 13.92].map((z) => ({
        outer: world(6.42, 4.05, z),
        inner: world(12.14, 3.44, z),
      })),
      0.13 * scale,
    ),
  );
  return colliders;
}
