import * as T from 'three';
import { SparkPool } from '../../core/wonder-effects';

/** Thick in the middle and nothing at the rim, with a churned edge, so the puffs melt into one cloud. */
function softCloud(): T.Material {
  const m = new T.MeshStandardMaterial({ roughness: 1, transparent: true, depthWrite: false, emissive: 0x7a6f66 });
  m.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPuff;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPuff = position * 2. + instanceMatrix[3].xyz * .37;\ntransformed *= 1. + .13 * sin(vPuff.x * 7. + vPuff.y * 5.) * sin(vPuff.y * 6. - vPuff.z * 8.);');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPuff;').replace('#include <opaque_fragment>', `float facing = abs(dot(normalize(vNormal), normalize(vViewPosition)));
      float churn = .5 + .25 * sin(vPuff.x * 9. + sin(vPuff.y * 11.)) + .25 * sin(vPuff.z * 10. + vPuff.y * 8.);
      diffuseColor.a = smoothstep(.12 + .3 * churn, 1., facing) * .62;
      #include <opaque_fragment>`);
  };
  return m;
}
/** The puff that covers the goat turning into Roman and back. */
export class SwapDust {
  private readonly cloud = new SparkPool('swap dust', new T.IcosahedronGeometry(.5, 4), softCloud(), 64);
  private readonly stars = new SparkPool('swap stars', new T.OctahedronGeometry(.5), new T.MeshBasicMaterial(), 24);
  readonly root = new T.Group();
  constructor() { this.root.name = 'Swap dust'; this.root.add(this.cloud.mesh, this.stars.mesh); }
  pop(x: number, y: number, z: number, size: number): void {
    const r = (): number => (Math.random() - .5) * 2;
    for (let i = 0; i < 34; i++) { const a = i / 34 * Math.PI * 2, out = 1.5 + Math.random() * 1.3; this.cloud.emit({ x: x + r() * .3 * size, y: y + r() * .4 * size, z: z + r() * .3 * size, vx: Math.cos(a) * out * size, vy: (.5 + Math.random() * 1.1) * size, vz: Math.sin(a) * out * size, life: .5 + Math.random() * .3, size: (.55 + Math.random() * .5) * size, colour: i % 3 ? 0xfff6e6 : 0xe9d8c4, drag: 4.5, grow: .6, spin: 2 }); }
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 + .2; this.stars.emit({ x, y, z, vx: Math.cos(a) * 4.2 * size, vy: (1.5 + Math.random() * 2.4) * size, vz: Math.sin(a) * 4.2 * size, life: .6, size: .11 * size, colour: i % 2 ? 0xffd34d : 0xb58cff, gravity: 6, drag: 1.6, spin: 9 }); }
  }
  update(dt: number, time: number): void { this.cloud.update(dt, time); this.stars.update(dt, time); }
  dispose(): void { for (const p of [this.cloud, this.stars]) { p.mesh.geometry.dispose(); (p.mesh.material as T.Material).dispose(); p.mesh.dispose(); } }
}
