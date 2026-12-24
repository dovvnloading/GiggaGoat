import * as T from 'three';
import type { Vec3 } from '../../world/types';

const { sin, max, min, random, hypot, floor } = Math, LINKS = 22, FORK = 7;
/** Home-made lightning that leaps between points in the air. Each bolt is a bright core in a soft blue sheath, drawn afresh many times a second.
 * In calm mode it is one steady, slowly wandering thread and never flashes. */
export class Bolts {
  readonly mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  private readonly from: number; private next = 0; private used = 0; private readonly path: number[] = [];
  constructor(private readonly most: number) {
    this.from = LINKS + FORK * 2; const n = most * this.from * 4, g = new T.BufferGeometry(), index: number[] = [];
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('look', new T.BufferAttribute(new Float32Array(n * 2), 2).setUsage(T.DynamicDrawUsage));
    for (let i = 0; i < n; i += 4) index.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); g.setIndex(index); g.setDrawRange(0, 0);
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
      vertexShader: 'attribute vec2 look; varying vec2 vL; void main(){ vL = look; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec2 vL; void main(){ float a = abs(vL.x), core = 1. - smoothstep(.05, .17, a), sheath = pow(1. - a, 3.); gl_FragColor = vec4(mix(vec3(.16, .5, 1.), vec3(.94, .98, 1.), core) * (core * 1.3 + sheath * .55) * vL.y, 1.);\n#include <colorspace_fragment>\n}' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.mesh.name = 'lightning between things';
  }
  private links = 0; private fresh = false;
  /** Call before the bolts of a frame. Returns whether they are being redrawn this time. */
  begin(time: number, calm: boolean): boolean { this.fresh = calm || time >= this.next || time < this.next - 1; if (this.fresh) { this.next = time + .05; this.links = 0; } this.used = 0; return this.fresh; }
  /** One bolt. `wide` is the width of its glow in world units and `power` its brightness. */
  add(a: Vec3, b: Vec3, wide: number, power: number, camera: Vec3, time: number, calm: boolean): void {
    if (!this.fresh || this.used >= this.most || power < .01) return; const seed = this.used++ * 17.3, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, long = hypot(dx, dy, dz), swing = min(long * .09, 1.4), { path } = this; path.length = 0; let ox = 0, oy = 0, oz = 0;
    for (let i = 0; i <= LINKS; i++) {
      const t = i / LINKS, hold = min(1, 5 * min(t, 1 - t)); if (calm) { ox = sin(time * .9 + t * 9 + seed) * swing * .5; oy = sin(time * .7 + t * 7 + seed * 2) * swing * .5; oz = sin(time * .8 + t * 8 + seed * 3) * swing * .5; } else { ox = ox * .72 + (random() - .5) * swing; oy = oy * .72 + (random() - .5) * swing; oz = oz * .72 + (random() - .5) * swing; }
      path.push(a.x + dx * t + ox * hold, a.y + dy * t + oy * hold + sin(t * Math.PI) * long * .05, a.z + dz * t + oz * hold);
    }
    this.ribbon(path, wide, power, camera); if (calm) return;
    for (let f = 0; f < 2; f++) { const at = floor(3 + random() * (LINKS - 8)) * 3, twig = [path[at]!, path[at + 1]!, path[at + 2]!]; let ux = dx / long * .5 + random() - .5, uy = dy / long * .5 + random() - .6, uz = dz / long * .5 + random() - .5; const step = long * .035; for (let i = 0; i < FORK; i++) { ux += (random() - .5) * 1.3; uy += (random() - .5) * 1.3; uz += (random() - .5) * 1.3; const l = hypot(ux, uy, uz) || 1, n = twig.length; twig.push(twig[n - 3]! + ux / l * step, twig[n - 2]! + uy / l * step, twig[n - 1]! + uz / l * step); } this.ribbon(twig, wide * .55, power * .7, camera, true); }
  }
  private ribbon(path: readonly number[], wide: number, power: number, eye: Vec3, taper = false): void {
    const p = this.mesh.geometry.getAttribute('position') as T.BufferAttribute, look = this.mesh.geometry.getAttribute('look') as T.BufferAttribute, count = path.length / 3 - 1; let wasX = 0, wasY = 0, wasZ = 0;
    const across = (i: number): [number, number, number] => { const j = max(0, i - 1) * 3, l = min(count, i + 1) * 3, o = i * 3, x = path[l]! - path[j]!, y = path[l + 1]! - path[j + 1]!, z = path[l + 2]! - path[j + 2]!, vx = eye.x - path[o]!, vy = eye.y - path[o + 1]!, vz = eye.z - path[o + 2]!; let sx = y * vz - z * vy, sy = z * vx - x * vz, sz = x * vy - y * vx; const s = hypot(sx, sy, sz) || 1, w = wide / 2 * (taper ? 1 - i / count * .8 : 1) / s; sx *= w; sy *= w; sz *= w; return [sx, sy, sz]; };
    [wasX, wasY, wasZ] = across(0);
    for (let i = 0; i < count && this.links < this.most * this.from; i++) {
      const [sx, sy, sz] = across(i + 1), o = i * 3, v = this.links++ * 4, fade = taper ? 1 - i / count : 1, then = taper ? 1 - (i + 1) / count : 1;
      p.setXYZ(v, path[o]! - wasX, path[o + 1]! - wasY, path[o + 2]! - wasZ); p.setXYZ(v + 1, path[o]! + wasX, path[o + 1]! + wasY, path[o + 2]! + wasZ); p.setXYZ(v + 2, path[o + 3]! - sx, path[o + 4]! - sy, path[o + 5]! - sz); p.setXYZ(v + 3, path[o + 3]! + sx, path[o + 4]! + sy, path[o + 5]! + sz);
      look.setXY(v, -1, power * fade); look.setXY(v + 1, 1, power * fade); look.setXY(v + 2, -1, power * then); look.setXY(v + 3, 1, power * then); wasX = sx; wasY = sy; wasZ = sz;
    }
  }
  end(): void { if (!this.fresh) return; const g = this.mesh.geometry; g.setDrawRange(0, this.links * 6); g.getAttribute('position').needsUpdate = g.getAttribute('look').needsUpdate = true; }
  dispose(): void { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.removeFromParent(); }
}
