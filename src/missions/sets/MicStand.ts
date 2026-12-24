import * as T from 'three';
import { PI, clamp, cos, damp, hypot, ink, max, min, mix, sin, type Kit } from '../things/kit';

const UP = new T.Vector3(0, 1, 0);
/** A stage microphone on a stand that leans in to whoever is singing. It works in the space its root is put in, in metres. */
export class MicStand {
  readonly root = new T.Group(); readonly mic: T.Mesh; private readonly pole: T.Mesh; private readonly arm: T.Mesh; private readonly joint: T.Mesh; private readonly cable: T.Mesh<T.BufferGeometry, T.Material>;
  private readonly tip = new T.Vector3(0, 1.3, .25); private readonly way = new T.Vector3(0, .35, 1).normalize(); private readonly a = new T.Vector3(); private readonly b = new T.Vector3(); private high = 1.15; private readonly q = new T.Quaternion();
  constructor(kit: Kit) {
    this.root.name = 'microphone stand'; const black = ink(0x17141d), chrome = ink(0xd4d7e0), gold = ink(0xf0b43a);
    kit.mesh('microphone base', c => { c.turned([[0, .035], [.05, .035], [.09, .03], [.15, .022], [.165, .012], [.165, 0], [.165, 0], [0, 0]], black, 'gloss', 56); c.turned([[.024, .03], [.024, .09], [.018, .1], [0, .1]], chrome, 'chrome', 24); }, this.root);
    this.pole = kit.mesh('microphone pole', c => c.turned([[.0125, 0], [.0125, 1]], chrome, 'chrome', 20), this.root); this.arm = kit.mesh('microphone arm', c => c.turned([[.009, 0], [.009, 1]], chrome, 'chrome', 18), this.root);
    this.joint = kit.mesh('microphone joint', c => { c.ball([0, 0, 0], [.026, .026, .026], black, 'plastic', 24); c.turned([[0, .05], [.013, .05], [.018, .045], [.018, .02]], gold, 'brass', 20); }, this.root);
    this.mic = kit.mesh('microphone', c => {
      c.turned([[0, -.19], [.013, -.19], [.016, -.18], [.0165, -.1], [.021, -.02], [.0265, .012], [.0265, .012], [.031, .016], [.031, .034], [.0265, .038]], (_, __, p) => p.y > .012 ? gold : black, 'gloss', 40);
      c.ball([0, .066, 0], [.0355, .037, .0355], p => mix(chrome, ink(0x3c3a48), (.5 + .5 * sin(p.y * 1500)) * (.5 + .5 * sin(Math.atan2(p.x, p.z) * 48)) * .9), 'steel', 48); c.turned([[.034, .061], [.0375, .063], [.0375, .069], [.034, .071]], chrome, 'chrome', 48); c.block([0, -.05, -.0195], [.009, .026, .006], .003, gold, 'brass', { steps: 2 });
    }, this.root);
    const g = new T.BufferGeometry(), n = 26, m = 8, index: number[] = []; for (const [k, s] of [['position', 3], ['normal', 3], ['color', 3], ['finish', 1]] as const) g.setAttribute(k, new T.BufferAttribute(new Float32Array(n * m * s).fill(k === 'color' ? .02 : 0), s)); for (let i = 0; i + 1 < n; i++) for (let j = 0; j < m; j++) { const p = i * m + j, q = i * m + (j + 1) % m; index.push(p, p + m, q, q, p + m, q + m); } g.setIndex(index);
    this.cable = new T.Mesh(g, kit.paint); this.cable.frustumCulled = false; this.cable.castShadow = true; this.root.add(this.cable);
  }
  /** `mouth` is where the singer's mouth is, in this root's space, or nothing when they are too far off. `fist` is a hand that has taken the microphone. */
  update(dt: number, time: number, mouth: T.Vector3 | undefined, fist: T.Vector3 | undefined, bow: number, loud: number): void {
    const { a, b, tip, way } = this, near = mouth && hypot(mouth.x, mouth.z) < 1.35 && !fist; let speed = 5;
    if (fist) { a.copy(fist).addScaledVector(UP, .06); b.set(0, 1, 0).lerp(mouth ?? UP, 0); if (mouth) b.copy(mouth).sub(fist).normalize().lerp(UP, .35).normalize(); speed = 14; }
    else if (near) { b.set(mouth.x, 0, mouth.z).normalize(); a.set(mouth.x, mouth.y - .06, mouth.z).addScaledVector(b, -.17); b.set(mouth.x - a.x, .12, mouth.z - a.z).normalize(); }
    else { a.set(0, 1.28 - .3 * bow, .24 + .12 * bow); b.set(0, .45 - .7 * bow, 1).normalize(); }
    tip.lerp(a, 1 - Math.exp(-dt * speed)); way.lerp(b, 1 - Math.exp(-dt * speed)).normalize(); const shake = .006 * loud * sin(time * 70);
    this.mic.position.set(tip.x + shake, tip.y, tip.z); this.mic.quaternion.setFromUnitVectors(UP, way);
    // The stand reaches for the end of the microphone, or waits with an empty clip while somebody is holding it.
    a.copy(fist ? b.set(0, 1.2, .2) : tip).addScaledVector(way, fist ? 0 : -.1); const goal = clamp(a.y - .02, .62, 1.62); this.high = damp(this.high, goal, 7, dt); this.pole.position.y = .08; this.pole.scale.set(1, this.high - .08, 1); this.joint.position.set(0, this.high, 0);
    b.copy(a).sub(this.joint.position); const long = max(.05, b.length()); this.arm.position.copy(this.joint.position); this.arm.scale.set(1, long, 1); this.arm.quaternion.setFromUnitVectors(UP, b.normalize()); this.joint.quaternion.copy(this.arm.quaternion);
    this.wire(tip, way);
  }
  /** A black lead from the end of the microphone down to the base, sagging onto the boards. */
  private wire(tip: T.Vector3, way: T.Vector3): void {
    const g = this.cable.geometry, p = g.getAttribute('position') as T.BufferAttribute, n = g.getAttribute('normal') as T.BufferAttribute, from = this.a.copy(tip).addScaledVector(way, -.19), rows = 26, m = 8, out = this.b, d = hypot(from.x, from.z), sx = d > .02 ? from.z / d : 1, sz = d > .02 ? -from.x / d : 0;
    for (let i = 0; i < rows; i++) { const t = i / (rows - 1), e = 1 - t; out.set(e * e * e * from.x + 3 * e * e * t * (from.x - way.x * .16) + 3 * e * t * t * (from.x * .45 + sx * .22) + t * t * t * .15 * sx, e * e * e * from.y + 3 * e * e * t * max(.05, from.y - .45 - way.y * .2), e * e * e * from.z + 3 * e * e * t * (from.z - way.z * .16) + 3 * e * t * t * (from.z * .45 + sz * .22) + t * t * t * .15 * sz); out.y = max(.022, out.y);
      for (let j = 0; j < m; j++) { const s = j / m * PI * 2, x = cos(s), y = sin(s), flat = min(1, max(0, out.y / .4)), nx = x * sx, nz = x * sz, ny = y * (1 - .4 * flat), fx = y * .4 * flat; n.setXYZ(i * m + j, nx - fx * sz, ny, nz + fx * sx); p.setXYZ(i * m + j, out.x + (nx - fx * sz) * .0065, out.y + ny * .0065, out.z + (nz + fx * sx) * .0065); } }
    p.needsUpdate = n.needsUpdate = true;
  }
  dispose(): void { this.cable.geometry.dispose(); }
}
