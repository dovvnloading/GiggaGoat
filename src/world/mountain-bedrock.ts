import { terrainSurfaceHeight } from './terrain';
import type { IslandData, PropColliderDescriptor } from './types';

// Outline of the lower stone in the grass-topped climbing shelf, in fractions
// of the prop envelope. The shoulder meets it just inside the exposed rim.
const RIM = [[.35, .02], [.31, .15], [.16, .33], [-.05, .40], [-.26, .25], [-.38, .10],
  [-.32, -.13], [-.21, -.30], [-.01, -.38], [.15, -.33], [.28, -.20]] as const;

export function mountainShelfRoots(island: IslandData): PropColliderDescriptor[] {
  const scale = island.size / 600;
  const roots: PropColliderDescriptor[] = [];
  for (const ledge of island.props) {
    if (ledge.kind !== 'ledge' || ledge.poiId !== 'mt-gigga') continue;
    const { position, rotationY } = ledge.transform;
    const c = Math.cos(rotationY), s = Math.sin(rotationY);
    const top = -ledge.size.y * .30;
    const ground = (x: number, z: number) => terrainSurfaceHeight(island,
      position.x + x * c + z * s, position.z - x * s + z * c) - position.y;
    const rim = RIM.map(([u, v]) => ({ x: u * ledge.size.x, z: v * ledge.size.z }));
    if (rim.every(({ x, z }) => ground(x, z) >= -ledge.size.y / 2 + .03 * scale)) continue;
    const vertices: number[] = [], indices: number[] = [];
    const gx = ground(scale, 0) - ground(-scale, 0);
    const gz = ground(0, scale) - ground(0, -scale);
    const slope = Math.hypot(gx, gz) || 1;
    const gap = Math.max(0, ...rim.map(({ x, z }) => top - ground(x, z)));
    const inset = Math.min(gap * .8, 3.8 * scale);
    for (const { x, z } of rim) {
      const toeX = x * 1.42 + inset * gx / slope, toeZ = z * 1.42 + inset * gz / slope;
      const foot = Math.min(top - .35 * scale, ground(toeX, toeZ) - .85 * scale);
      vertices.push(x, top, z, x + .42 * (toeX - x), top + (foot - top) * .38, z + .42 * (toeZ - z),
        toeX, foot, toeZ);
    }
    for (let i = 0; i < rim.length; i++) {
      const a = 3 * i, b = 3 * ((i + 1) % rim.length);
      indices.push(a, b, a + 1, b, b + 1, a + 1, a + 1, b + 1, a + 2, b + 1, b + 2, a + 2);
      if (i > 0 && i < rim.length - 1) indices.push(0, b, a, 2, a + 2, b + 2);
    }
    const depth = top - Math.min(...vertices.filter((_, i) => i % 3 === 1));
    roots.push({ id: ledge.id + '-bedrock', shape: 'trimesh', surface: 'stone', body: ledge.body,
      transform: ledge.transform, size: { x: ledge.size.x, y: depth, z: ledge.size.z },
      vertices: Float32Array.from(vertices), indices: Uint32Array.from(indices) });
  }
  return roots;
}
