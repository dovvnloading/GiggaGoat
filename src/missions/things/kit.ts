import { Detail, sculptLevels, type Versions } from './Detail';
import * as T from 'three';
import { SparkPool, type SparkOptions } from '../../core/wonder-effects';
import { Clay, noise } from '../Clay';
import { glassMaterial, livingMaterial, type LivingMaterial } from '../finish';

export const { smoothstep, lerp, clamp, damp } = T.MathUtils;
export const { sin, cos, abs, PI, min, max, hypot, floor } = Math;
export const TAU = PI * 2;
export const ink = (hex: number): T.Color => new T.Color(hex);
/** A blend of two colours. Always a new colour, so it is safe to keep. */
export const mix = (a: T.Color, b: T.Color, t: number): T.Color => a.clone().lerp(b, clamp(t, 0, 1));
export const rough = (p: T.Vector3, scale: number, seed = 0): number => noise(p.x * scale + seed, p.y * scale + seed * 2, p.z * scale - seed);
/** The same number every time for the same thing. */
export const roll = (seed: number): number => { const n = sin(seed * 91.7 + 13.1) * 4375.85; return n - floor(n); };

/** What a thing gets to know each frame. Lengths are metres in its own space, whatever size the island is. */
export interface ThingFrame {
  time: number; dt: number;
  /** Seconds since it last changed state. */
  age: number;
  state: 'idle' | 'held' | 'done';
  speed: number; energy: number;
  /** The player's feet, seen from the thing. */
  player: T.Vector3;
  /** Its job has moved on, so anything that stayed behind should bow out. */
  over: boolean;
  calm: boolean;
  /** How far the job's step has got. */
  done: number; goal: number;
  /** What is left of the clock, 1 to 0. */
  clock: number;
  /** Rides on Roman, not the goat. */
  roman: boolean;
  /** How hard whoever carries it is turning, −1 to 1. */
  turn: number;
}
export interface ThingView {
  readonly root: T.Object3D;
  /** Hangs in the air and turns slowly until somebody collects it. */
  readonly floats?: boolean;
  /** Draw one frame. Returns false once there is nothing left to see. */
  update(f: ThingFrame): boolean;
  dispose?(): void;
}

/** Soft round puffs that always face the camera: dust, steam, powder and spray. */
class PuffPool {
  readonly points: T.Points;
  private readonly at: Float32Array; private readonly look: Float32Array; private readonly tint: Float32Array;
  private readonly live: Array<{ v: T.Vector3; age: number; life: number; from: number; to: number; alpha: number; drag: number }>;
  private cursor = 0;
  dim(day: number): void { (this.points.material as T.ShaderMaterial).uniforms['uDay']!.value = day; }
  constructor(private readonly capacity: number) {
    this.at = new Float32Array(capacity * 3); this.look = new Float32Array(capacity * 2); this.tint = new Float32Array(capacity * 3);
    this.live = Array.from({ length: capacity }, () => ({ v: new T.Vector3(), age: 1, life: 0, from: 0, to: 0, alpha: 0, drag: 0 }));
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(this.at, 3)); g.setAttribute('look', new T.BufferAttribute(this.look, 2)); g.setAttribute('tint', new T.BufferAttribute(this.tint, 3));
    this.points = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTall: { value: 900 }, uDay: { value: 1 } },
      vertexShader: 'attribute vec2 look; attribute vec3 tint; varying float vA; varying vec3 vT; uniform float uTall; void main(){ vA = look.y; vT = tint; vec4 e = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * e; gl_PointSize = look.x * uTall * projectionMatrix[1][1] / max(.1, -e.z) * .5; }',
      fragmentShader: 'varying float vA; varying vec3 vT; uniform float uDay; void main(){ vec2 q = gl_PointCoord * 2. - 1.; float r = dot(q, q); if (r > 1.) discard; float a = (1. - r) * (1. - r); gl_FragColor = vec4(vT * (.9 + .16 * -q.y) * uDay, a * vA);\n#include <colorspace_fragment>\n}' }));
    this.points.frustumCulled = false; this.points.name = 'mission puffs';
    const tall = (this.points.material as T.ShaderMaterial).uniforms['uTall']!, size = new T.Vector2();
    this.points.onBeforeRender = renderer => { tall.value = renderer.getDrawingBufferSize(size).y; };
  }
  emit(p: T.Vector3, v: T.Vector3, from: number, to: number, life: number, alpha: number, tint: T.Color, drag: number): void {
    const i = this.cursor++ % this.capacity, s = this.live[i]!; p.toArray(this.at, i * 3); tint.toArray(this.tint, i * 3);
    s.v.copy(v); Object.assign(s, { age: 0, life, from, to, alpha, drag });
  }
  update(dt: number): void {
    this.live.forEach((s, i) => {
      if (s.age >= s.life) { this.look[i * 2 + 1] = this.look[i * 2] = 0; return; }
      s.age += dt; s.v.multiplyScalar(Math.exp(-s.drag * dt)); const t = min(1, s.age / s.life);
      this.at[i * 3]! += s.v.x * dt; this.at[i * 3 + 1]! += s.v.y * dt; this.at[i * 3 + 2]! += s.v.z * dt;
      this.look[i * 2] = lerp(s.from, s.to, 1 - (1 - t) ** 2); this.look[i * 2 + 1] = s.alpha * min(1, t * 8) * (1 - t);
    });
    for (const name of ['position', 'look', 'tint']) (this.points.geometry.getAttribute(name) as T.BufferAttribute).needsUpdate = true;
  }
  dispose(): void { this.points.geometry.dispose(); (this.points.material as T.Material).dispose(); }
}

/** A small curved feather or petal. */
const flake = (): T.BufferGeometry => {
  const g = new T.PlaneGeometry(1, 1, 6, 10), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const t = p.getY(i) + .5, s = p.getX(i) * 2, w = .26 * sin(min(1, t * .96 + .05) * PI) ** .6; p.setXYZ(i, s * w, t - .5, .16 * (t - .5) ** 2 * 4 - .1 * s * s * w); }
  g.computeVertexNormals(); return g;
};

/** A small plump heart. */
const sweetheart = (): T.BufferGeometry => {
  const g = new T.SphereGeometry(1, 28, 16), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(x, y), r = Math.hypot(x, y);
    p.setXYZ(i, r * .5 * sin(a) ** 3, r * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 32, z * .2);
  }
  g.computeVertexNormals(); return g;
};

type Loose = Omit<SparkOptions, 'x' | 'y' | 'z' | 'vx' | 'vy' | 'vz'>;
/** Everything the things share: materials, shapes that are only ever built once, and loose bits flying about. */
export class Kit {
  readonly root = new T.Group();
  readonly paint: LivingMaterial;
  private readonly shapes = new Map<string, T.BufferGeometry>();
  private readonly glasses = new Map<string, T.MeshStandardMaterial>();
  private readonly puffs = new PuffPool(240);
  private readonly pools: { flake: SparkPool; crumb: SparkPool; glint: SparkPool; heart: SparkPool };
  private readonly p = new T.Vector3(); private readonly v = new T.Vector3(); private readonly q = new T.Quaternion(); private readonly s = new T.Vector3();

  constructor(paint = livingMaterial()) {
    this.paint = paint;
    this.pools = {
      flake: new SparkPool('mission feathers', flake(), new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: .75 }), 160),
      crumb: new SparkPool('mission crumbs', new T.IcosahedronGeometry(.5, 2), new T.MeshStandardMaterial({ roughness: .6 }), 200),
      glint: new SparkPool('mission sparkles', new T.SphereGeometry(.5, 12, 8).scale(.5, 1, .5), new T.MeshBasicMaterial(), 160),
      heart: new SparkPool('mission hearts', sweetheart(), new T.MeshStandardMaterial({ roughness: .3, side: T.DoubleSide }), 80),
    };
    this.root.add(this.puffs.points, ...Object.values(this.pools).map(p => p.mesh));
  }
  /** One shape, sculpted the first time anybody asks for it. Inside `Clay.at` it comes out that much lighter. */
  shape(key: string, build: (c: Clay) => unknown): T.BufferGeometry {
    let g = this.shapes.get(key);
    if (!g) { this.shapes.set(key, g = this.sculpt(key, build, 0)); }
    return g;
  }
  /** The lighter versions are only made when something is first seen from far enough away. */
  private sculpt(key: string, build: (c: Clay) => unknown, level: number, share = Clay.share): T.BufferGeometry {
    const g = Clay.at(sculptLevels[level]! * share, () => { const c = new Clay(); build(c); return c.geometry(); }); g.name = key;
    this.versions.set(g, { level, of: n => { const id = n ? key + '~' + n : key; let other = this.shapes.get(id); if (!other) this.shapes.set(id, other = this.sculpt(key, build, n, share)); return other; } });
    return g;
  }
  private readonly versions = new Map<T.BufferGeometry, { level: number; of: Versions }>();
  readonly detail = new Detail(shape => this.versions.get(shape));
  mesh(key: string, build: (c: Clay) => unknown, parent?: T.Object3D): T.Mesh {
    const m = new T.Mesh(this.shape(key, build), this.paint); m.name = key; m.castShadow = m.receiveShadow = true; parent?.add(m); return m;
  }
  glass(key: string, colour: number, body: number, build: (c: Clay) => unknown, parent?: T.Object3D): T.Mesh {
    const id = colour + ':' + body; let material = this.glasses.get(id); if (!material) this.glasses.set(id, material = glassMaterial(colour, body));
    const m = new T.Mesh(this.shape(key, build), material); m.name = key; m.renderOrder = 2; parent?.add(m); return m;
  }
  private place(from: T.Object3D, x: number, y: number, z: number, vx: number, vy: number, vz: number): number {
    from.updateWorldMatrix(true, false); this.p.set(x, y, z).applyMatrix4(from.matrixWorld); from.matrixWorld.decompose(this.s, this.q, this.s); const k = this.s.x;
    this.v.set(vx, vy, vz).applyQuaternion(this.q).multiplyScalar(k); return k;
  }
  /** Something small and loose, let go from a point on `from`. */
  loose(kind: 'flake' | 'crumb' | 'glint' | 'heart', from: T.Object3D, x: number, y: number, z: number, vx: number, vy: number, vz: number, { size, gravity = 0, ...rest }: Loose): void {
    const k = this.place(from, x, y, z, vx, vy, vz), { p, v } = this;
    this.pools[kind].emit({ x: p.x, y: p.y, z: p.z, vx: v.x, vy: v.y, vz: v.z, size: size * k, gravity: gravity * k, ...rest });
  }
  puff(from: T.Object3D, x: number, y: number, z: number, vx: number, vy: number, vz: number, { size, grow = 2, life = 1, alpha = .5, colour = 0xd8c3a0, drag = 1.6 }: { size: number; grow?: number; life?: number; alpha?: number; colour?: number; drag?: number }): void {
    const k = this.place(from, x, y, z, vx, vy, vz); this.puffs.emit(this.p, this.v, size * k, size * grow * k, life, alpha, ink(colour), drag);
  }
  /** A ring of dust thrown out along the ground. */
  dust(from: T.Object3D, count: number, power: number, colour = 0xcdb48c, size = .5): void {
    for (let i = 0; i < count; i++) { const a = i / count * TAU + Math.random(), r = .3 + .4 * Math.random(); this.puff(from, sin(a) * r, .12 + .3 * Math.random(), cos(a) * r, sin(a) * power, .5 + .7 * Math.random(), cos(a) * power, { size: size * (.6 + .7 * Math.random()), grow: 2.4, life: .9 + .7 * Math.random(), alpha: .55, colour, drag: 2.6 }); }
  }
  /** Dust and steam have no light of their own, so they darken with the evening. */
  set night(on: boolean) { this.puffs.dim(on ? .2 : 1); }
  update(dt: number, time: number): void { this.puffs.update(dt); for (const pool of Object.values(this.pools)) pool.update(dt, time); }
  dispose(): void {
    for (const g of this.shapes.values()) g.dispose(); for (const m of this.glasses.values()) m.dispose(); this.puffs.dispose();
    for (const { mesh } of Object.values(this.pools)) { mesh.geometry.dispose(); (mesh.material as T.Material).dispose(); mesh.dispose(); }
    this.shapes.clear(); this.versions.clear(); this.glasses.clear(); this.root.removeFromParent(); this.root.clear();
  }
}

interface Bit { node: T.Object3D; r: number; v: T.Vector3; spin: T.Vector3; rest: boolean }
/** Pieces of something that has just been hit: they fly, bounce, roll to a stop and sink away. */
export class Wreck {
  private readonly bits: Bit[] = []; private readonly turn = new T.Quaternion(); private readonly axis = new T.Vector3(); private started = false;
  /** `r` is how high the middle of a piece rests off the ground. */
  add(node: T.Object3D, r: number): void { this.bits.push({ node, r, v: new T.Vector3(), spin: new T.Vector3(), rest: false }); }
  /** Knock everything away from the player, who stands at `from` in the same space. */
  blow(from: T.Vector3, power = 1): void {
    if (this.started) return;
    this.started = true; const l = hypot(from.x, from.z) || 1, ax = -from.x / l, az = -from.z / l;
    this.bits.forEach(({ node, v, spin }, i) => {
      const n = node.position, push = (2.1 + 2.2 * roll(i + 3)) * power, wide = (roll(i * 7 + 1) - .5) * 3.4 * power;
      v.set(ax * push - az * wide + n.x * 1.6, (2.2 + 2.6 * roll(i * 3 + 5)) * power, az * push + ax * wide + n.z * 1.6); spin.set((roll(i + 11) - .5) * 14, (roll(i + 23) - .5) * 9, (roll(i + 37) - .5) * 14);
    });
  }
  /** `gone` above 0 makes the pieces sink and shrink away. */
  tick(dt: number, gone = 0): void {
    for (const b of this.bits) {
      if (gone > 0) { b.node.position.y -= dt * .35 * b.r * 4; b.node.scale.multiplyScalar(1 - min(.9, dt * 1.6 * gone)); continue; }
      if (b.rest) continue;
      const { node, v, spin } = b; v.y -= 11 * dt; node.position.addScaledVector(v, dt);
      const w = spin.length(); if (w > .01) node.quaternion.premultiply(this.turn.setFromAxisAngle(this.axis.copy(spin).divideScalar(w), w * dt));
      if (node.position.y < b.r) {
        node.position.y = b.r; if (v.y < -1) { v.y *= -.36; v.x *= .72; v.z *= .72; } else { v.y = 0; const drag = Math.exp(-3.4 * dt); v.x *= drag; v.z *= drag; }
        // Rolling: the spin follows the way it is sliding.
        spin.lerp(this.axis.set(v.z / max(.05, b.r), 0, -v.x / max(.05, b.r)), min(1, dt * 9)); if (hypot(v.x, v.z) < .06 && v.y === 0) b.rest = true;
      }
    }
  }
}
/** Stands a flat ring of copies round the y axis. */
export const around = (count: number, each: (angle: number, i: number) => void): void => { for (let i = 0; i < count; i++) each(i / count * TAU, i); };
/** Caught: it hops to the player and is tucked away. Returns false when it has arrived. */
export function hopHome(body: T.Object3D, f: ThingFrame, high = 1.25, seconds = .62): boolean {
  const t = clamp((f.age - .1) / seconds, 0, 1), e = t * t * (3 - 2 * t);
  body.position.set(f.player.x * e, high * e + 1.1 * sin(t * PI), f.player.z * e); body.scale.setScalar(max(.01, 1 - .85 * smoothstep(t, .55, 1))); return t < 1;
}
