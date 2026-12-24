import * as T from 'three';
import { Clay } from '../Clay';
import { PI, TAU, cos, ink, max, mix, roll, sin, smoothstep, type Kit } from '../things/kit';

interface Throw { kind: 0 | 1; slot: number; from: T.Vector3; to: T.Vector3; at: number; long: number; high: number; spin: T.Vector3; rest: T.Quaternion }
/** Roses and paper cups thrown by a crowd. They sail in, bounce once and lie where they land. */
export class Bouquet {
  readonly root = new T.Group(); private readonly roses: T.InstancedMesh; private readonly cups: T.InstancedMesh; private readonly throws: Throw[] = []; private readonly o = new T.Object3D(); private readonly q = new T.Quaternion(); private readonly e = new T.Euler(); private time = -1;
  constructor(kit: Kit, private readonly count = 22) {
    const petal = ink(0xc8102e), deep = ink(0x5c0314), leaf = ink(0x2f7a35), white = ink(0xf8f2e6), pink = ink(0xff4f86);
    this.roses = this.many(kit.shape('thrown rose', c => { Clay.at(.7, () => {
      for (let i = 0; i < 13; i++) { const a = i * 2.4, out = i / 12, r = .012 + .036 * out, open = .1 + .95 * out ** 1.4, w = .5 + .85 * (1 - out * .4); c.place([0, .2, 0], [0, a, 0]).surface(12, 8, (u, v, p) => { const s = (u - .5) * 2, b = s * w, lift = .068 * v * cos(open * v * .9), wide = r + .028 * sin(open) * v + .012 * out * max(0, v - .7) * 3, round = 1 - .22 * s * s * v; p.set(sin(b) * wide, lift * round - .012 * out, cos(b) * wide); }, (u, v) => mix(deep, petal, .25 + .75 * v - .2 * (1 - out) + .1 * sin(u * 9)), 'petal', true); }
      c.place().cord([[0, .19, 0], [.006, .06, .004], [-.004, -.08, 0], [.004, -.2, .004]], .0045, leaf, 'leaf', { rings: 18, sides: 8 }); c.turned([[.002, .165], [.012, .175], [.02, .192], [.017, .2]], leaf, 'leaf', 18, 3);
      for (const s of [-1, 1]) c.place([0, s * .03, 0], [0, s * 1.4, s * -.7]).surface(8, 10, (u, v, p) => { const w = .021 * sin(v * PI) ** .8 * (u - .5) * 2; p.set(w, v * .085, .012 * sin(v * PI) - abs2(w) * 9); }, (u, v) => mix(leaf, ink(0x8fc25a), .35 * Math.abs(u - .5) * 2 + .1 * v), 'leaf', true);
    }); }), kit, 15);
    this.cups = this.many(kit.shape('thrown cup', c => c.turned([[0, -.045], [.03, -.045], [.03, -.045], [.031, -.05], [.033, -.046], [.045, .046], [.045, .046], [.0485, .049], [.047, .053], [.044, .049], [.03, -.04], [0, -.04]], (_, a, p) => p.y > .044 || Math.hypot(p.x, p.z) < .029 ? white : (Math.floor(a / TAU * 14) % 2 ? pink : white), 'matte', 42, 1)), kit, 7);
  }
  private many(g: T.BufferGeometry, kit: Kit, count: number): T.InstancedMesh { const m = new T.InstancedMesh(g, kit.paint, count); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; this.root.add(m); return m; }
  /** Everything in the root's own metres: `from` gives a thrower's hand, `onto` a place to land. */
  go(from: (i: number) => T.Vector3, onto: (i: number) => T.Vector3): void {
    this.time = 0; this.throws.length = 0; let roses = 0, cups = 0;
    for (let i = 0; i < this.count; i++) { const cup = i % 3 === 2 && cups < 7, slot = cup ? cups++ : roses++; if (!cup && slot >= 15) continue; const e = new T.Euler(PI / 2, roll(i + 4) * TAU, cup ? roll(i + 5) * .4 : 0, 'YXZ'); this.throws.push({ kind: cup ? 1 : 0, slot, from: from(i), to: onto(i), at: i * .13 + .2 * roll(i), long: .85 + .3 * roll(i + 9), high: 1 + .8 * roll(i + 7), spin: new T.Vector3(6 * roll(i + 1), 3 - 6 * roll(i + 2), 6 * roll(i + 3)), rest: new T.Quaternion().setFromEuler(e) }); }
    this.roses.count = roses; this.cups.count = cups;
  }
  /** `gone` 0 to 1 clears them away. */
  update(dt: number, gone: number): void {
    this.root.visible = this.time >= 0 && gone < 1; if (!this.root.visible) return; this.time += dt; const { o } = this;
    for (const t of this.throws) {
      const s = (this.time - t.at) / t.long, size = s < 0 ? 0 : (t.kind ? 1.35 : 1.3) * (1 - smoothstep(gone, 0, 1)), low = t.kind ? .06 : .035; if (s < 1) { const u = max(0, s); o.position.lerpVectors(t.from, t.to, u * .86); o.position.y += 4 * u * (1 - u) * t.high + low * u; }
      else { const b = Math.min(1, (s - 1) / .5); o.position.lerpVectors(t.from, t.to, .86 + .14 * b); o.position.y = t.to.y + low + 4 * b * (1 - b) * .16; }
      this.e.set(t.spin.x * s, t.spin.y * s, t.spin.z * s); o.quaternion.setFromEuler(this.e); if (s > .8) o.quaternion.slerp(this.q.copy(t.rest), smoothstep(s, .8, 1.5)); o.scale.setScalar(max(1e-4, size)); o.updateMatrix(); (t.kind ? this.cups : this.roses).setMatrixAt(t.slot, o.matrix);
    }
    this.roses.instanceMatrix.needsUpdate = this.cups.instanceMatrix.needsUpdate = true;
  }
  dispose(): void { this.roses.dispose(); this.cups.dispose(); }
}
const abs2 = (x: number): number => x * x;
