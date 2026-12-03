import { terrainFaceHeight } from './terrain';
import type { IslandData, PropColliderDescriptor, PropDescriptor } from './types';

interface LookoutPiece extends PropColliderDescriptor {
  color: number;
  footing: boolean;
}

/** Extend the four model pads and the exposed bottom of its ladder to the real hillside. */
export function lookoutFootings(island: IslandData, lookout: PropDescriptor): LookoutPiece[] {
  const { size, transform: { position, rotationY: yaw } } = lookout;
  const c = Math.cos(yaw), s = Math.sin(yaw), scale = island.size / 600;
  const xz = (x: number, z: number) => ({ x: position.x + c * x + s * z, z: position.z - s * x + c * z });
  const surface = (x: number, z: number) => {
    const point = xz(x, z);
    return terrainFaceHeight(island, point.x, point.z);
  };
  const floor = position.y + (.022 / 24.022 - .5) * size.y * .98;
  const pieces: LookoutPiece[] = [];
  function box(id: string, x: number, z: number, width: number, depth: number,
    bottom: number, top: number, color: number, footing = false): void {
    if (top <= bottom) return;
    pieces.push({ id: lookout.id + '-' + id, color, footing, shape: 'cuboid', body: { type: 'static' },
      transform: { position: { ...xz(x, z), y: (top + bottom) / 2 }, rotationY: yaw },
      size: { x: width, y: top - bottom, z: depth } });
  }
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    const x = a * 4.10 * size.x * .98 / 9.10;
    const z = b * 4.10 * size.z * .98 / 9.10;
    const width = .9 * size.x * .98 / 9.10, depth = .9 * size.z * .98 / 9.10;
    const bottom = Math.min(...[-.5, .5].flatMap(u => [-.5, .5].map(v => surface(x + width * u, z + depth * v)))) - .23 * scale;
    box('stone-pier-' + a + '-' + b, x, z, width, depth, bottom, floor + .035 * scale, 0x777572, true);
  }
  const z = 4.31 * size.z * .98 / 9.10;
  const railX = .49 * size.x * .98 / 9.10;
  for (const side of [-1, 1]) box('ladder-rail-' + side, side * railX, z,
    .115 * scale, .135 * scale, surface(side * railX, z) - .08 * scale, floor + .31 * scale, 0x7b5137);
  const rungFloor = Math.max(surface(railX, z), surface(-railX, z));
  for (let y = floor - .178 * scale; y > rungFloor + .12 * scale; y -= .36 * scale) {
    box('lower-rung-' + pieces.length, 0, z, railX * 2, .12 * scale, y - .055 * scale, y + .055 * scale, 0xa77a52);
  }
  return pieces;
}
