import * as T from 'three';
import type { Vec3 } from '../../world/types';
import { PI, cos, ink, max, roll, sin, smoothstep, type Kit } from '../things/kit';

const HUES = [0xff5d9e, 0xffc83a, 0x5fd8ff, 0xa57bff];
interface Note { mesh: T.Mesh; age: number; life: number; from: T.Vector3; a: number; r: number; seed: number; quick: boolean }
/** Music notes that drift round somebody floating, and scatter when they land. World space. */
export class Notes {
  readonly root = new T.Group(); private readonly notes: Note[] = []; private next = 0; private count = 0; private readonly q = new T.Quaternion(); private readonly tip = new T.Quaternion();
  constructor(kit: Kit, count = 14) {
    this.root.name = 'music notes';
    for (let i = 0; i < count; i++) {
      const pair = i % 3 === 1, hue = ink(HUES[i % 4]!), mesh = kit.mesh('music note ' + (pair ? 'pair ' : '') + i % 4, c => {
        const lit = (_: number, __: number, p: T.Vector3): T.Color => hue.clone().lerp(ink(0xffffff), .28 * smoothstep(p.y, -.1, .5)), head = (x: number): void => { c.place([x, -.02, 0], [0, 0, .42]).ball([0, 0, 0], [.092, .068, .05], p => lit(0, 0, p), 'paint', 26).place(); };
        const stem = (x: number, h: number): void => { c.cord([[x, 0, 0], [x, h * .5, 0], [x, h, 0]], .0155, lit, 'paint', { rings: 8, sides: 12 }); };
        if (pair) { head(-.13); head(.13); stem(-.05, .36); stem(.21, .40); for (const y of [0, .075]) c.loft([[-.056, .35 - y, 0], [.08, .372 - y, 0], [.216, .395 - y, 0]], [.026, .026], [.018, .018], lit, 'paint', { rings: 12, sides: 14, side: [0, 0, 1], caps: [.08, .08] }); }
        else { head(-.04); stem(.04, .42); c.loft([[.04, .415, 0], [.09, .33, 0], [.155, .26, 0], [.15, .17, 0], [.115, .115, 0]], [.02, .03, .026, .016, .004], [.03, .034, .026, .016, .004], lit, 'paint', { rings: 28, sides: 14, side: [0, 0, 1] }); }
      }, this.root); mesh.castShadow = false; mesh.visible = false; this.notes.push({ mesh, age: 9, life: 1, from: new T.Vector3(), a: 0, r: 1, seed: i, quick: false });
    }
  }
  private go(at: T.Vector3, quick: boolean, k: number): void { const n = this.notes[this.count++ % this.notes.length]!; n.age = 0; n.life = quick ? .8 : 1.7; n.quick = quick; n.from.copy(at); n.a = this.count * 2.4; n.r = (quick ? .5 : .85 + .4 * roll(this.count)) * k; }
  scatter(at: T.Vector3, k: number): void { for (let i = 0; i < 9; i++) this.go(at, true, k); }
  /** `drift`: somebody is floating at `at`. */
  update(dt: number, time: number, drift: boolean, at: T.Vector3, camera: Vec3, k: number): void {
    if (drift && (this.next -= dt) < 0) { this.next = .15; this.go(at, false, k); }
    for (const n of this.notes) {
      n.age += dt; const t = n.age / n.life, m = n.mesh; m.visible = t < 1; if (t >= 1) continue; const size = k * (n.quick ? .75 : .62) * smoothstep(t, 0, .16) * (1 - smoothstep(t, .66, 1)), r = n.quick ? n.r + 1.9 * k * (1 - (1 - t) ** 2) : n.r + .35 * k * t, a = n.a + (n.quick ? 0 : t * 1.5);
      m.position.set(n.from.x + cos(a) * r, n.from.y + (n.quick ? 1.6 * t - 1.5 * t * t : -.45 + 1.5 * t) * k + .07 * k * sin(time * 5 + n.seed), n.from.z + sin(a) * r); m.scale.setScalar(max(1e-4, size)); this.q.setFromAxisAngle(T.Object3D.DEFAULT_UP, Math.atan2(camera.x - m.position.x, camera.z - m.position.z) + .5 * sin(time * 2 + n.seed)); m.quaternion.copy(this.q).multiply(this.tip.setFromAxisAngle(AXIS, .26 * sin(time * 4 + n.seed * PI)));
    }
  }
}
const AXIS = new T.Vector3(0, 0, 1);
