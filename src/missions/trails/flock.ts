import * as T from 'three';
import type { Motion, Step } from './steps';

export interface TrailFrame { time: number; dt: number; motion: Motion; night: boolean; calm: boolean; camera: { x: number; y: number; z: number }; pluck(at: { x: number; y: number; z: number }, power: number): void }
export interface Trail { readonly root: T.Group; step?(step: Step, frame: TrailFrame): void; update(frame: TrailFrame): void; clear(): void; dispose(): void }

export interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; size: number; seed: number; floor: number; kind: number; hit: number }
/** A handful of small solid things that live for a second or two. `pose` says where each one is and how it is turned. */
export class Flock {
  readonly meshes: T.InstancedMesh[];
  private readonly bits: Bit[] = []; private cursor = 0;
  private readonly at = new T.Object3D(); private readonly counts: number[];
  constructor(shapes: readonly T.BufferGeometry[], material: T.Material, private readonly most: number, root: T.Object3D, shadows = false) {
    this.meshes = shapes.map(g => { const m = new T.InstancedMesh(g, material, most); m.count = 0; m.frustumCulled = false; m.castShadow = shadows; m.setColorAt(0, new T.Color(1, 1, 1)); root.add(m); return m; });
    this.counts = shapes.map(() => 0);
  }
  add(bit: Partial<Bit> & { x: number; y: number; z: number; life: number; size: number }): Bit {
    const made = { vx: 0, vy: 0, vz: 0, seed: Math.random() * 100, floor: -Infinity, kind: 0, hit: 0, ...bit, age: 0 };
    this.bits[this.cursor] = made; this.cursor = (this.cursor + 1) % this.most; return made;
  }
  /** `move` advances a bit; `pose` places it in one or more meshes. */
  update(dt: number, move: (bit: Bit, dt: number) => void, pose: (bit: Bit, at: T.Object3D, put: (mesh: number, colour?: T.Color) => void) => void): void {
    this.counts.fill(0);
    for (const bit of this.bits) {
      if (bit.age >= bit.life) continue;
      bit.age += dt; if (bit.age >= bit.life) continue;
      move(bit, dt); bit.x += bit.vx * dt; bit.y += bit.vy * dt; bit.z += bit.vz * dt;
      this.at.position.set(bit.x, bit.y, bit.z); this.at.rotation.set(0, 0, 0); this.at.scale.setScalar(bit.size);
      pose(bit, this.at, (mesh, colour) => { const m = this.meshes[mesh]!, n = this.counts[mesh]!++; this.at.updateMatrix(); m.setMatrixAt(n, this.at.matrix); if (colour) m.setColorAt(n, colour); });
    }
    this.meshes.forEach((m, i) => { m.count = this.counts[i]!; if (m.count) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } });
  }
  clear(): void { this.bits.length = 0; this.cursor = 0; this.meshes.forEach(m => { m.count = 0; }); }
  dispose(): void { for (const m of this.meshes) { m.geometry.dispose(); m.dispose(); m.removeFromParent(); } }
}
/** Swells in, holds, and shrinks away. */
export const bloom = (bit: Bit, grow = .15, fade = .3): number => Math.min(1, bit.age / grow, (bit.life - bit.age) / fade);
/** Falls, and bounces off the ground it started from. True on the frame it lands. */
export function bounce(bit: Bit, dt: number, gravity: number, spring: number): boolean {
  bit.vy -= gravity * dt; if (bit.y + bit.vy * dt > bit.floor || bit.vy >= 0) return false;
  bit.y = bit.floor; bit.vy *= -spring; bit.vx *= .6; bit.vz *= .6; bit.hit++; return bit.hit === 1;
}
