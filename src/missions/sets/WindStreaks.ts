import * as T from 'three';
import type { Vec3 } from '../../world/types';
import { max, min, sin } from '../things/kit';

const STEPS = 20;
/** Long thin wisps of wind that trail behind points on a body in the air. World space. */
export class WindStreaks {
  readonly root: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; private readonly path: T.Vector3[][]; private seen = 0; private fresh = true; private readonly a = new T.Vector3(); private readonly b = new T.Vector3(); private gap = 0;
  constructor(private readonly count: number) {
    const g = new T.BufferGeometry(), index: number[] = [], edge = new Float32Array(count * STEPS * 4); for (let i = 0; i < count; i++) for (let j = 0; j < STEPS; j++) { const p = (i * STEPS + j) * 2; edge.set([-1, j / (STEPS - 1), 1, j / (STEPS - 1)], p * 2); if (j + 1 < STEPS) index.push(p, p + 1, p + 2, p + 1, p + 3, p + 2); }
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(count * STEPS * 6), 3)); g.setAttribute('edge', new T.BufferAttribute(edge, 2)); g.setIndex(index); this.path = Array.from({ length: count }, () => Array.from({ length: STEPS }, () => new T.Vector3()));
    this.root = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { uShow: { value: 0 }, uNight: { value: 0 } }, vertexShader: 'attribute vec2 edge; varying vec2 vEdge; void main() { vEdge = edge; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float uShow, uNight; varying vec2 vEdge; void main() { float across = 1. - vEdge.x * vEdge.x, along = smoothstep(0., .12, vEdge.y) * pow(1. - vEdge.y, 1.3); gl_FragColor = vec4(mix(vec3(.94, .98, 1.), vec3(.5, .62, .85), uNight), across * along * .72 * uShow);
        #include <colorspace_fragment>
      }` })); this.root.name = 'wind streaks'; this.root.frustumCulled = false; this.root.renderOrder = 4;
  }
  /** `points` are the places it trails from; `size` is how big the body is. */
  update(dt: number, time: number, flying: boolean, points: readonly T.Vector3[], camera: Vec3, size: number, night: boolean): void {
    this.seen += ((flying ? 1 : 0) - this.seen) * min(1, dt * (flying ? 5 : 4)); this.root.visible = this.seen > .01; if (!this.root.visible) { this.fresh = true; return; } const { a, b } = this, p = this.root.geometry.getAttribute('position') as T.BufferAttribute; this.root.material.uniforms.uShow!.value = this.seen; this.root.material.uniforms.uNight!.value = night ? 1 : 0;
    const push = this.fresh || (this.gap += dt) > .02; if (push) this.gap = 0;
    for (let i = 0; i < this.count; i++) { const row = this.path[i]!, from = points[i % points.length]!; if (this.fresh) for (const v of row) v.copy(from); if (push) { row.unshift(row.pop()!); row[0]!.copy(from); } else row[0]!.copy(from);
      // Each wisp wavers a little, more the older it gets.
      for (let j = 0; j < STEPS; j++) { const v = row[j]!; a.copy(row[max(0, j - 1)]!).sub(row[min(STEPS - 1, j + 1)]!); if (a.lengthSq() < 1e-8) a.set(0, 1, 0); b.copy(camera).sub(v).cross(a).normalize().multiplyScalar(size * (.012 + .016 * (1 - j / STEPS))); const w = sin(time * 9 - j * .5 + i * 2) * .03 * size * j / STEPS, k = (i * STEPS + j) * 2; p.setXYZ(k, v.x + b.x + w, v.y + b.y, v.z + b.z - w); p.setXYZ(k + 1, v.x - b.x + w, v.y - b.y, v.z - b.z - w); } }
    this.fresh = false; p.needsUpdate = true;
  }
  dispose(): void { this.root.removeFromParent(); this.root.geometry.dispose(); this.root.material.dispose(); }
}
