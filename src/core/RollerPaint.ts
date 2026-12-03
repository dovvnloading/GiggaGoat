import * as T from 'three';
import type { MidwayDrive, PaintStroke } from './MidwayRides';

/** One bounded, fading strip on the ground. A fresh pot or a remount starts a new ribbon. */
export class RollerPaint {
  private readonly geometry = new T.BufferGeometry();
  private readonly material = new T.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    side: T.DoubleSide,
  });
  readonly mesh = new T.Mesh(this.geometry, this.material);
  private readonly positions = new T.BufferAttribute(new Float32Array(300 * 6 * 3), 3).setUsage(
    T.DynamicDrawUsage,
  );
  private readonly colors = new T.BufferAttribute(new Float32Array(300 * 6 * 4), 4).setUsage(
    T.DynamicDrawUsage,
  );
  private readonly rgb = new T.Color();
  private lastTime = -Infinity;
  constructor() {
    this.geometry.setAttribute('position', this.positions);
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
    const vertex = (p: PaintStroke, side: number) => {
      const x = p.x + (side * Math.cos(p.yaw) * p.width) / 2,
        z = p.z + (side * Math.sin(p.yaw) * p.width) / 2;
      this.positions.setXYZ(index, x, side < 0 ? p.leftY : p.rightY, z);
      this.rgb.setHex(p.color);
      this.colors.setXYZW(
        index++,
        this.rgb.r,
        this.rgb.g,
        this.rgb.b,
        Math.min(0.9, (10 - time + p.at) * 0.45),
      );
    };
    for (let i = 1; i < d.trails.length; i++) {
      const a = d.trails[i - 1]!,
        b = d.trails[i]!;
      if (b.start) continue;
      vertex(a, -1);
      vertex(a, 1);
      vertex(b, -1);
      vertex(b, -1);
      vertex(a, 1);
      vertex(b, 1);
    }
    this.positions.needsUpdate = this.colors.needsUpdate = true;
    this.geometry.setDrawRange(0, index);
  }
  dispose() {
    this.material.dispose();
  }
}
