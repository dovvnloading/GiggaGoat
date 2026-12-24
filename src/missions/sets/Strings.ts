import * as T from 'three';
import type { Vec3 } from '../../world/types';
import type { Clay, V3 } from '../Clay';
import { FINISH_ID } from '../finish';
import { PI, TAU, clamp, cos, ink, max, min, mix, sin, smoothstep, type Kit } from '../things/kit';
import { Halos } from './Halos';
import type { SetTools } from './set';

export interface StringLook {
  /** Shape of one bulb, hanging down from the origin, and its name. */
  bulb: (c: Clay) => unknown; name: string;
  hues: readonly number[];
  /** Metres between bulbs, and how far the middle hangs down. */
  gap?: number; sag?: number;
}
const RUBBER = FINISH_ID.rubber;
const line = (a: Vec3, b: Vec3, sag: number, lift: number): T.CatmullRomCurve3 => new T.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => {
  const t = i / 8, up = 4 * t * (1 - t); return new T.Vector3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t + up * (lift - sag), a.z + (b.z - a.z) * t);
}));
/** A line through the air between two points. It is thrown over whatever stands in the way. */
export function overhead({ game, floor, k }: SetTools, a: Vec3, b: Vec3, sag: number): T.CatmullRomCurve3 {
  let best = line(a, b, sag * k, 0);
  for (const lift of [0, 1.5, 3, 5, 8, 12]) {
    best = line(a, b, sag * k, lift * k); const p = best.getPoints(8);
    try {
      const clear = p.every((q, i) => {
        const next = p[i + 1]; if (i && next) { const ground = floor(q.x, q.z, q.y - 2 * k); if (ground !== undefined && q.y < ground + 1.55 * k) return false; }
        if (!next) return true; const way = { x: next.x - q.x, y: next.y - q.y, z: next.z - q.z }, far = Math.hypot(way.x, way.y, way.z); return !game.physics.raycast(q, { x: way.x / far, y: way.y / far, z: way.z / far }, far, { predicate: c => c.parent()?.isFixed() ?? true });
      });
      if (clear) return best;
    } catch { return best; }
  }
  return best;
}

/** A twisted cable hung with little lamps. It runs out from one end, and the light runs along it towards the other. */
export class LightString {
  readonly root = new T.Group();
  readonly long: number;
  private readonly cable: T.Mesh; private readonly bulbs: T.InstancedMesh; private readonly caps: T.InstancedMesh; private readonly halos: Halos;
  private readonly spots: Array<{ p: T.Vector3; t: number; yaw: number; hue: T.Color }>; private readonly pose = new T.Object3D(); private readonly tint = new T.Color();
  constructor(private readonly kit: Kit, curve: T.CatmullRomCurve3, private readonly k: number, { bulb, name, hues, gap = .85 }: StringLook) {
    this.long = curve.getLength(); const count = max(3, Math.round(this.long / (gap * k))), dark = ink(0x23322a), pale = ink(0x40564a), path = curve.getSpacedPoints(48).map(p => [p.x / k, p.y / k, p.z / k] as V3);
    this.cable = new T.Mesh(cable(path, dark, pale), kit.paint); this.cable.scale.setScalar(k); this.cable.frustumCulled = false;
    const colours = hues.map(ink); this.spots = Array.from({ length: count }, (_, i) => { const t = (i + .5) / count, p = curve.getPointAt(t), way = curve.getTangentAt(t); return { p, t, yaw: Math.atan2(way.x, way.z), hue: colours[i % colours.length]! }; });
    this.bulbs = new T.InstancedMesh(kit.shape(name, bulb), kit.paint, count);
    this.caps = new T.InstancedMesh(kit.shape('string cap', c => c.turned([[0, .012], [.014, .012], [.02, .004], [.021, -.03], [.017, -.036], [0, -.036]], ink(0x2f4438), 'rubber', 10, 2)), kit.paint, count);
    this.halos = new Halos(count); for (const m of [this.bulbs, this.caps]) { m.frustumCulled = false; m.count = 0; } this.bulbs.setColorAt(0, this.tint); this.root.add(this.cable, this.bulbs, this.caps, this.halos.points); this.root.name = 'string of lights';
  }
  /** `out` is how much of it has run out and `power` how brightly it burns, both 0 to 1. */
  update(time: number, out: number, power: number, calm: boolean): void {
    const g = this.cable.geometry, v = Math.acos(1 - 2 * clamp(out, 0, 1)) / PI, row = (g.userData['row'] ??= 6 * 7) as number; g.setDrawRange(0, Math.floor(v * g.index!.count / row) * row); this.root.visible = out > 0 && power > .001; if (!this.root.visible) return;
    const { k, pose } = this; let n = 0;
    this.spots.forEach(({ p, t, yaw, hue }, i) => {
      const born = smoothstep(out, t, min(1, t + .06)), run = calm ? .8 : .55 + .45 * max(0, sin(time * 5 - i * .75)) ** 3, light = born * power; if (light < .01) { this.halos.set(i, p.x, p.y, p.z, 0, hue, 0); return; }
      pose.position.copy(p); pose.rotation.set(calm ? 0 : .1 * sin(time * 1.7 + i), yaw, calm ? 0 : .13 * sin(time * 2.1 + i * 1.3)); pose.scale.setScalar(k * born * (.75 + .25 * power)); pose.updateMatrix(); this.bulbs.setMatrixAt(n, pose.matrix); this.caps.setMatrixAt(n, pose.matrix);
      this.bulbs.setColorAt(n, this.tint.copy(hue).multiplyScalar(.35 + .85 * run * power)); n++; this.halos.set(i, p.x, p.y - .09 * k, p.z, .4 * k, hue, .3 * light * run);
    });
    this.bulbs.count = this.caps.count = n; this.bulbs.instanceMatrix.needsUpdate = this.caps.instanceMatrix.needsUpdate = true; if (this.bulbs.instanceColor) this.bulbs.instanceColor.needsUpdate = true;
  }
  dispose(): void { this.cable.geometry.dispose(); this.bulbs.dispose(); this.caps.dispose(); this.halos.dispose(); this.root.removeFromParent(); }
}
/** Two strands wound round each other. Every string has its own, so it is not kept in the kit. */
function cable(path: readonly V3[], dark: T.Color, pale: T.Color): T.BufferGeometry {
  const curve = new T.CatmullRomCurve3(path.map(p => new T.Vector3(...p))), long = curve.getLength(), rings = Math.min(420, Math.round(long * 14)), sides = 7, p: number[] = [], n: number[] = [], c: number[] = [], f: number[] = [], index: number[] = [], up = new T.Vector3(0, 1, 0), way = new T.Vector3(), side = new T.Vector3(), over = new T.Vector3(), at = new T.Vector3(), out = new T.Vector3();
  for (let j = 0; j <= rings; j++) {
    // Rings gather at the ends the way the reveal expects.
    const t = .5 - .5 * cos(j / rings * PI); curve.getPoint(t, at); curve.getTangent(t, way); side.crossVectors(way, up).normalize(); over.crossVectors(side, way).normalize();
    for (let i = 0; i < sides; i++) { const a = i / sides * TAU, wind = .5 + .5 * cos(a * 2 + t * long * 42), r = .0085 * (.8 + .35 * wind); out.copy(side).multiplyScalar(cos(a)).addScaledVector(over, sin(a)); p.push(at.x + out.x * r, at.y + out.y * r, at.z + out.z * r); n.push(out.x, out.y, out.z); const q = mix(dark, pale, wind); c.push(q.r, q.g, q.b); f.push(RUBBER); }
    if (j < rings) for (let i = 0; i < sides; i++) { const a = j * sides + i, b = j * sides + (i + 1) % sides; index.push(a, a + sides, b, b, a + sides, b + sides); }
  }
  const g = new T.BufferGeometry(); for (const [name, data, size] of [['position', p, 3], ['normal', n, 3], ['color', c, 3], ['finish', f, 1]] as const) g.setAttribute(name, new T.Float32BufferAttribute(data, size)); g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(f.length * 2), 2)); g.setIndex(index); return g;
}
