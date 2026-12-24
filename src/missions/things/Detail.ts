import * as T from 'three';
import type { Vec3 } from '../../world/types';

/** How finely each step is sculpted, and how large on screen (radius over distance) something has to look to earn it. */
const LEVELS = [{ fine: 1, from: .075 }, { fine: .5, from: .022 }, { fine: .27, from: 0 }] as const;
/** A little give, so nothing flickers between two versions. */
const GIVE = 1.18;
/** Frames taken to look at everything once. */
const ROUND = 6;

/** The same thing sculpted three times, from close up to far away. */
export type Versions = (level: number) => T.BufferGeometry;
export const sculptLevels = LEVELS.map(l => l.fine);

/** Swaps small or distant things for lighter versions of themselves, a few on every frame. */
export class Detail {
  private frame = 0; private readonly at = new T.Vector3();
  /** `versions` gives the lighter versions of a shape, or nothing for shapes that are not shared. */
  constructor(private readonly versions: (shape: T.BufferGeometry) => { level: number; of: Versions } | undefined) {}

  update(root: T.Object3D, camera: Vec3): void {
    this.frame = (this.frame + 1) % ROUND; let i = 0;
    root.traverseVisible(o => {
      if (!(o instanceof T.Mesh) || o instanceof T.InstancedMesh || i++ % ROUND !== this.frame) return;
      const shape = o.geometry as T.BufferGeometry, known = this.versions(shape); if (!known) return;
      // Brand new: it has no place in the world until it has been drawn once.
      const e = o.matrixWorld.elements; if (!e[12] && !e[13] && !e[14]) return;
      if (!shape.boundingSphere) shape.computeBoundingSphere();
      const ball = shape.boundingSphere!, far = this.at.copy(ball.center).applyMatrix4(o.matrixWorld).distanceTo(camera as T.Vector3);
      const looks = ball.radius * o.matrixWorld.getMaxScaleOnAxis() / Math.max(.01, far - ball.radius * .5);
      let level = LEVELS.findIndex(l => looks >= l.from); if (level < 0) level = LEVELS.length - 1;
      // Only step down once it is clearly smaller than the size that earned this version.
      if (level > known.level && looks * GIVE >= LEVELS[known.level]!.from) level = known.level;
      if (level !== known.level) o.geometry = known.of(level);
      // The shadow of a speck costs as much as the speck and cannot be seen.
      if (level === 2 && o.castShadow) { o.castShadow = false; o.userData['shades'] = true; }
      else if (level < 2 && o.userData['shades']) { o.castShadow = true; o.userData['shades'] = false; }
    });
  }
}
