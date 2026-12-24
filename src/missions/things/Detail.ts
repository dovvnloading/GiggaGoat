import * as T from 'three';
import type { Vec3 } from '../../world/types';
import { CUTS, familyOf, shadeAfter, shadeFirst } from '../Lighter';

/** Triangles a thing may have for the square of its radius over its distance: about four pixels to a triangle's side at 1080p. */
const SHARP = 1_200_000 / 1.6;
/** How far that may be tightened when the whole island is over its budget. */
const MEANEST = 4;
/** A little give, so nothing flickers between two versions. */
const GIVE = 1.3;
/** Frames taken to look at everything once. */
const ROUND = 6;
/** The shadow of something that looks smaller than this costs as much as the thing itself and cannot be seen. */
const SPECK = .022;

/** Gives everything sculpted no more triangles than its size on screen can show, a few things on every frame. */
export class Detail {
  private frame = 0; private mean = 1; private readonly at = new T.Vector3();

  /** `load` is what the whole picture took last time, against what it may take. */
  update(root: T.Object3D, camera: Vec3, load = 0): void {
    this.frame = (this.frame + 1) % ROUND; let i = 0;
    if (!this.frame) this.mean = load > 1 ? Math.min(MEANEST, this.mean * 1.25) : load < .7 ? Math.max(1, this.mean / 1.1) : this.mean;
    root.traverseVisible(o => {
      if (!(o instanceof T.Mesh) || o instanceof T.InstancedMesh) return;
      const shape = o.geometry as T.BufferGeometry, family = familyOf(shape), turn = i++ % ROUND === this.frame; if (!family) return;
      const fresh = !family.has(shape); if (!fresh && !turn) return;
      if (fresh) { o.updateWorldMatrix(true, false); o.onBeforeShadow = shadeFirst; o.onAfterShadow = shadeAfter; }
      if (!shape.boundingSphere) shape.computeBoundingSphere();
      const ball = shape.boundingSphere!, far = this.at.copy(ball.center).applyMatrix4(o.matrixWorld).distanceTo(camera as T.Vector3);
      const looks = ball.radius * o.matrixWorld.getMaxScaleOnAxis() / Math.max(.01, far - ball.radius * .5), room = SHARP * looks * looks / this.mean, now = family.cutOf(shape);
      let cut = family.weight.findIndex(n => n <= room); if (cut < 0) cut = CUTS - 1;
      // Only change once it is clearly the wrong one.
      if (!fresh && cut > now && family.weight[now]! <= room * GIVE) cut = now;
      if (fresh || cut !== now) o.geometry = family.of(cut);
      if (looks < SPECK && o.castShadow) { o.castShadow = false; o.userData['shades'] = true; }
      else if (looks > SPECK * GIVE && o.userData['shades']) { o.castShadow = true; o.userData['shades'] = false; }
    });
  }
}
