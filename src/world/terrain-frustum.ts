import { Frustum, Sphere, Vector3 } from 'three';
import { gridSample } from './terrain';
import type { IslandData } from './types';

const SIGHTLINE_SAMPLES = [.36, .55, .72, .87] as const;

/** A ridge can hide whole streets. Cull only when every ray to the bounds is
 * below solid ground at the same fraction of the trip from the camera. */
export class TerrainFrustum extends Frustum {
  private readonly eye = new Vector3();
  private readonly levels: Array<{ heights: Float32Array; width: number }>;
  private readonly gridScale: number;
  private enabled = false;

  constructor(private readonly island: Pick<IslandData, 'heights' | 'resolution' | 'size'>) {
    super();
    this.gridScale = (island.resolution - 1) / island.size;
    let heights = island.heights, width = island.resolution;
    this.levels = [{ heights, width }];
    while (width > 1) {
      const size = Math.ceil(width / 2), low = new Float32Array(size * size);
      for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
        const a = 2 * z * width + 2 * x, right = Math.min(2 * x + 1, width - 1) - 2 * x;
        const b = Math.min(2 * z + 1, width - 1) * width + 2 * x;
        low[z * size + x] = Math.min(heights[a]!, heights[a + right]!, heights[b]!, heights[b + right]!);
      }
      this.levels.push({ heights: low, width: size });
      width = size; heights = low;
    }
  }

  setEye(position: Vector3, perspective = true): void {
    this.eye.copy(position);
    this.enabled = perspective && position.y > gridSample(this.island, position.x, position.z);
  }

  /** Extents and top are in world space. Include all terrain vertices that
   * could support a triangle here, even on the two-cell distant mesh. */
  occludes(x: number, z: number, halfX: number, halfZ: number, top: number): boolean {
    const dx = x - this.eye.x, dz = z - this.eye.z, size = this.island.size;
    if (!this.enabled || dx * dx + dz * dz < (.09 * size) ** 2) return false;
    const grid = this.gridScale, last = this.island.resolution - 1;
    for (const t of SIGHTLINE_SAMPLES) {
      const cx = (this.eye.x + dx * t + size / 2) * grid;
      const cz = (this.eye.z + dz * t + size / 2) * grid;
      const rx = halfX * t * grid + 2, rz = halfZ * t * grid + 2;
      if (cx - rx < 0 || cx + rx > last || cz - rz < 0 || cz + rz > last) continue;
      const level = Math.ceil(Math.log2(2 * Math.max(rx, rz) + 1));
      const floor = this.levels[level];
      if (!floor) continue;
      const span = 2 ** level, left = Math.floor((cx-rx)/span), right = Math.floor((cx+rx)/span);
      const back = Math.floor((cz-rz)/span) * floor.width, front = Math.floor((cz+rz)/span) * floor.width;
      const ridge = Math.min(floor.heights[back+left]!, floor.heights[back+right]!,
        floor.heights[front+left]!, floor.heights[front+right]!);
      if (ridge > this.eye.y + (top - this.eye.y) * t + .3) return true;
    }
    return false;
  }

  override intersectsSphere(sphere: Sphere): boolean {
    const { center, radius } = sphere;
    return super.intersectsSphere(sphere) &&
      !this.occludes(center.x, center.z, radius, radius, center.y + radius);
  }
}
