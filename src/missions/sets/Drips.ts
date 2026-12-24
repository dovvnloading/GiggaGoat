import * as T from 'three';
import { noise } from '../Clay';

const { PI, sin, cos, max, min, floor } = Math, TAU = PI * 2, DROPS = 9, roll = (n: number): number => { const s = sin(n * 91.7 + 3.1) * 43758.5; return s - floor(s); };
/** Sea water running down the sides of something round and soaked, falling off it and spreading into a puddle. */
export class Drips {
  readonly root = new T.Group(); private readonly beads: T.InstancedMesh; private readonly pool: T.Mesh<T.BufferGeometry, T.MeshPhysicalMaterial>; private readonly rings: T.Mesh<T.TorusGeometry, T.MeshPhysicalMaterial>[] = [];
  private readonly m = new T.Matrix4(); private readonly q = new T.Quaternion(); private readonly at = new T.Vector3(); private readonly size = new T.Vector3(); private readonly e = new T.Euler();
  private readonly water = new T.MeshPhysicalMaterial({ color: 0xbfeaf4, roughness: .03, metalness: 0, transparent: true, opacity: .78, clearcoat: 1, clearcoatRoughness: .02 });
  /** `long` is half its length along x, `r` how thick it is and `high` where its middle sits. */
  constructor(private readonly long: number, private readonly r: number, private readonly high: number) {
    // A drop: round below, drawn out to a point above.
    const outline = Array.from({ length: 25 }, (_, i) => { const a = i / 24 * PI, y = -cos(a); return new T.Vector2(max(0, sin(a) * (y > 0 ? (1 - y * .62) : 1)), y > 0 ? y * 1.7 : y); }), drop = new T.LatheGeometry(outline, 20); this.beads = new T.InstancedMesh(drop, this.water, DROPS); this.beads.frustumCulled = false; this.beads.name = 'sea drops';
    // The puddle bulges a little at its edge, as water does.
    const N = 96, M = 14, p: number[] = [], index: number[] = []; for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { const a = i / N * TAU, v = j / M, edge = 1 + .2 * (noise(cos(a) * 1.4 + 5, sin(a) * 1.4, 2) - .5) + .1 * sin(a * 3 + 1); p.push(cos(a) * v * edge * (long + r * .75), .006 * Math.sqrt(max(0, 1 - v ** 6)), sin(a) * v * edge * r * 2.1); if (i < N && j < M) { const o = j * (N + 1) + i; index.push(o, o + 1, o + N + 1, o + 1, o + N + 2, o + N + 1); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(index); g.computeVertexNormals(); this.pool = new T.Mesh(g, new T.MeshPhysicalMaterial({ color: 0x2c4a50, roughness: .05, transparent: true, opacity: .42, clearcoat: 1, clearcoatRoughness: .02, depthWrite: false })); this.pool.receiveShadow = true; this.pool.name = 'sea puddle'; this.root.add(this.pool, this.beads);
    for (let i = 0; i < 3; i++) { const ring = new T.Mesh(new T.TorusGeometry(1, .05, 8, 48).rotateX(PI / 2), this.pool.material.clone()); ring.material.color.set(0xe6fbff); ring.material.opacity = 0; ring.name = 'puddle ring'; this.rings.push(ring); this.root.add(ring); }
  }
  update(time: number, calm: boolean): void {
    const { long, r, high } = this, pace = calm ? .35 : .62;
    for (let i = 0; i < DROPS; i++) {
      const run = time * pace + i / DROPS * 3 + roll(i) * .4, turn = floor(run), t = run - turn, side = i % 2 ? 1 : -1, x = (roll(i * 7 + turn * 3) * 2 - 1) * long * .86, slide = min(1, t / .72), a = .5 + slide * slide * (PI / 2 + .25 - .5), fall = max(0, (t - .72) / .28), lip = high + cos(a) * r, y = lip - fall * fall * (lip - .01), grow = min(1, t * 5), s = .011 + .005 * roll(i + turn);
      this.at.set(x, y, side * (sin(a) * r + .006)); this.q.setFromEuler(this.e.set(fall > 0 ? 0 : side * (a - PI / 2), 0, 0)); this.size.set(s, s * (1 + .5 * slide + .7 * fall), s).multiplyScalar(fall >= 1 ? .001 : grow); this.beads.setMatrixAt(i, this.m.compose(this.at, this.q, this.size));
      if (i < 3) { const ring = this.rings[i]!, was = run - .02, back = t < .5 ? floor(was) - 1 : turn, age = t < .5 ? t + .0 : -1, rx = (roll(i * 7 + back * 3) * 2 - 1) * long * .86; ring.visible = age >= 0; if (age >= 0) { ring.position.set(rx, .008, side * (r + .02)); ring.scale.set(.015 + age * .2, .06, .015 + age * .2); ring.material.opacity = .5 * (1 - age * 2) ** 2; } }
    }
    this.beads.instanceMatrix.needsUpdate = true;
  }
  dispose(): void { this.beads.geometry.dispose(); this.beads.dispose(); this.water.dispose(); this.pool.geometry.dispose(); this.pool.material.dispose(); for (const r of this.rings) { r.geometry.dispose(); r.material.dispose(); } this.root.removeFromParent(); }
}
