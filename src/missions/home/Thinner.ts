import * as T from 'three';
import { fullOf } from '../Lighter';
import { canThin, thin } from '../thin';

const SMALLEST = 1500;
interface Item { mesh: T.Mesh; near: T.BufferGeometry }

/** Shows the full model of a thing only to somebody close enough to see the difference. */
export class Thinner {
  private readonly items: Item[] = []; private readonly made = new Map<T.BufferGeometry, T.BufferGeometry>(); private readonly seen = new WeakSet<T.Object3D>();
  private readonly spot = new T.Vector3(); private turn = 0;
  /** `reach` is how far from its edge a thing keeps its full model, in metres. */
  constructor(private readonly reach: number) {}
  /** Looks for new meshes below `root`. */
  watch(root: T.Object3D): void {
    root.traverse(mesh => {
      if (!(mesh instanceof T.Mesh) || mesh instanceof T.InstancedMesh || mesh instanceof T.SkinnedMesh || this.seen.has(mesh)) return;
      this.seen.add(mesh); const near = fullOf(mesh.geometry as T.BufferGeometry);
      if ((near.index?.count ?? 0) / 3 >= SMALLEST) this.items.push({ mesh, near });
    });
  }
  /** At most one new light model a frame, so nothing stutters. */
  update(camera: { x: number; y: number; z: number }, k: number): void {
    const { items, made, spot } = this; if (!items.length || !canThin()) return;
    for (let i = items.length; i--;) if (!items[i]!.mesh.parent) items.splice(i, 1);
    const next = items.find(i => !made.has(i.near)); if (next) made.set(next.near, thin(next.near, .12, .03, .12, true));
    for (let i = this.turn = (this.turn + 1) % 3; i < items.length; i += 3) {
      const { mesh, near } = items[i]!, far = made.get(near); if (!far || far === near) continue;
      if (!near.boundingSphere) near.computeBoundingSphere();
      const ball = near.boundingSphere!, gap = mesh.localToWorld(spot.copy(ball.center)).distanceTo(camera as T.Vector3) - ball.radius * k, edge = this.reach * k;
      // A little slack, so standing on the line does not flicker.
      // Close by, `Detail` picks the version of the full model.
      if (gap > edge * 1.08) mesh.geometry = far; else if (gap < edge && mesh.geometry === far) mesh.geometry = near;
    }
  }
  dispose(): void { for (const far of this.made.values()) far.dispose(); for (const { near } of this.items) near.dispose(); this.items.length = 0; this.made.clear(); }
}
