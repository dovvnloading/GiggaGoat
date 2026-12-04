import * as T from 'three';
import { paintPot, type MidwayDrive, type PaintStroke } from './MidwayRides';

const STROKES = 300;
// Five bands like the roller's drum, led by the current pot, plus a feathered strip at each edge.
const BANDS = paintPot.length;
const FEATHER = 0.14;
const VERTS_PER_SEGMENT = (BANDS + 2) * 6;

/** One bounded, fading rainbow strip on the ground. A fresh pot or a remount starts a new ribbon. */
export class RollerPaint {
  private readonly geometry = new T.BufferGeometry();
  // Lit like the ground it lies on, with a soft wet-paint sheen.
  private readonly material = new T.MeshStandardMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    roughness: 0.38,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    side: T.DoubleSide,
  });
  readonly mesh = new T.Mesh(this.geometry, this.material);
  private readonly positions = new T.BufferAttribute(new Float32Array(STROKES * VERTS_PER_SEGMENT * 3), 3).setUsage(
    T.DynamicDrawUsage,
  );
  private readonly colors = new T.BufferAttribute(new Float32Array(STROKES * VERTS_PER_SEGMENT * 4), 4).setUsage(
    T.DynamicDrawUsage,
  );
  private readonly rgb = new T.Color();
  private lastTime = -Infinity;
  constructor() {
    const normals = new Float32Array(STROKES * VERTS_PER_SEGMENT * 3);
    for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
    this.geometry.setAttribute('position', this.positions);
    this.geometry.setAttribute('normal', new T.BufferAttribute(normals, 3));
    this.geometry.setAttribute('color', this.colors);
    this.geometry.setDrawRange(0, 0);
    this.mesh.name = 'Road roller paint';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }
  update(d: MidwayDrive, time: number, camera: T.Vector3) {
    d.expirePaint(time);
    const last = d.trails.at(-1);
    this.mesh.visible = !!last && Math.hypot(camera.x - last.x, camera.z - last.z) < 220;
    if (!this.mesh.visible || (time >= this.lastTime && time - this.lastTime < 1 / 24)) return;
    this.lastTime = time;
    let index = 0;
    // u runs from -1 (left edge) to 1 (right edge) across the stroke.
    const vertex = (p: PaintStroke, u: number, color: number, edge: boolean) => {
      const side = u * p.width / 2;
      this.positions.setXYZ(
        index,
        p.x + Math.cos(p.yaw) * side,
        p.leftY + (p.rightY - p.leftY) * (u + 1) / 2,
        p.z + Math.sin(p.yaw) * side,
      );
      this.rgb.setHex(color);
      const fade = Math.min(0.94, (10 - time + p.at) * 0.45);
      this.colors.setXYZW(index++, this.rgb.r, this.rgb.g, this.rgb.b, edge ? 0 : fade);
    };
    const quad = (a: PaintStroke, b: PaintStroke, u0: number, u1: number, color: number, fade0: boolean, fade1: boolean) => {
      vertex(a, u0, color, fade0);
      vertex(a, u1, color, fade1);
      vertex(b, u0, color, fade0);
      vertex(b, u0, color, fade0);
      vertex(a, u1, color, fade1);
      vertex(b, u1, color, fade1);
    };
    const inner = 1 - FEATHER;
    for (let i = 1; i < d.trails.length; i++) {
      const a = d.trails[i - 1]!,
        b = d.trails[i]!;
      if (b.start) continue;
      const lead = Math.max(0, paintPot.indexOf(b.color as (typeof paintPot)[number]));
      const band = (k: number) => paintPot[(lead + k) % BANDS]!;
      quad(a, b, -1, -inner, band(0), true, false);
      for (let k = 0; k < BANDS; k++) {
        const u0 = -inner + (2 * inner * k) / BANDS,
          u1 = -inner + (2 * inner * (k + 1)) / BANDS;
        quad(a, b, u0, u1, band(k), false, false);
      }
      quad(a, b, inner, 1, band(BANDS - 1), false, true);
    }
    this.positions.needsUpdate = this.colors.needsUpdate = true;
    this.geometry.setDrawRange(0, index);
  }
  dispose() {
    this.geometry.dispose();
    this.material.dispose();
  }
}
