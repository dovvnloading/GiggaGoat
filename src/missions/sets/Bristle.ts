import * as T from 'three';
import { max, min, mix, roll, sin, smoothstep } from '../things/kit';
import { bodyOf, fresh, reader } from './Skin';

/** Fair or brown hair, not skin or stubble. */
const hair = ({ h, s, l }: T.HSL): boolean => h > .035 && h < .19 && s > .08 && l < .3;
/** Pale fleece: not horn, hoof, scarf or eye. */
const fleece = ({ h, s, l }: T.HSL): boolean => l > .24 && s < .85 && !(s > .6 && h < .045);

/** One lock: where it grows in the resting pose, which way, and the bones that carry it. */
interface Lock { at: T.Vector3; out: T.Vector3; long: number; bones: number[]; pull: number[] }
/** Hair standing on end: hundreds of locks that spring straight out of whoever is out, in the colour of the coat they grow from. */
export class Bristle {
  readonly mesh: T.InstancedMesh; private since = Infinity; private wide = .03; private body?: T.SkinnedMesh; private locks: Lock[] = [];
  private readonly at = new T.Vector3(); private readonly tip = new T.Vector3(); private readonly up = new T.Vector3(0, 1, 0); private readonly turn = new T.Quaternion(); private readonly size = new T.Vector3(); private readonly place = new T.Matrix4(); private readonly skin = new T.Matrix4();
  constructor(private readonly count = 1700) {
    // A curling tapered lock, pale at the tip.
    const g = new T.ConeGeometry(.5, 1, 4, 5, true).translate(0, .5, 0), p = g.getAttribute('position'), shade = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const t = p.getY(i), thick = sin(min(1, t * .82 + .2) * Math.PI) ** .7 / max(.12, 1 - t) * .8; p.setXYZ(i, p.getX(i) * thick + 1.1 * t * t, t, p.getZ(i) * thick * .6); shade.fill(.8 + .3 * t, i * 3, i * 3 + 3); } g.setAttribute('color', new T.BufferAttribute(shade, 3)); g.computeVertexNormals();
    this.mesh = new T.InstancedMesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: .85, side: T.DoubleSide }), count); this.mesh.setColorAt(0, new T.Color()); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.name = 'hair on end';
  }
  /** A jolt. Roman's stands up on his head, the goat's all over but its face. */
  jolt(hero: T.Object3D | undefined, roman: boolean): void { const body = bodyOf(hero); if (!body) return; this.since = 0; if (body !== this.body) { this.body = body; this.plant(body, roman); } }
  private plant(body: T.SkinnedMesh, roman: boolean): void {
    this.wide = roman ? .008 : .034; this.locks = [];
    const { geometry: g, skeleton } = body, p = g.getAttribute('position'), n = g.getAttribute('normal'), uv = g.getAttribute('uv'), skin = g.getAttribute('skinIndex'), weight = g.getAttribute('skinWeight'), read = reader(Array.isArray(body.material) ? body.material[0]! : body.material), tint = new T.Color(), hsl: T.HSL = { h: 0, s: 0, l: 0 }, pale = new T.Color(0xfff3dd);
    // Every bone from the skull outwards.
    const skull = new Set<number>(); skeleton.bones.find(b => b.name === (roman ? 'Head' : 'joint_30'))?.traverse(b => skull.add(skeleton.bones.indexOf(b as T.Bone)));
    const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), count = (g.index?.count ?? p.count) / 3, corner = (t: number, j: number): number => g.index ? g.index.getX(t * 3 + j) : t * 3 + j, reach: number[] = [], faces: number[] = []; let area = 0;
    for (let t = 0; t < count; t++) {
      const [i, j, k] = [corner(t, 0), corner(t, 1), corner(t, 2)]; let on = 0; for (let q = 0; q < 4; q++) if (skull.has(skin.getComponent(i, q))) on += weight.getComponent(i, q);
      if (roman ? on < .7 : on > .4) continue; read((uv.getX(i) + uv.getX(j) + uv.getX(k)) / 3, (uv.getY(i) + uv.getY(j) + uv.getY(k)) / 3, tint); tint.getHSL(hsl); if (!(roman ? hair(hsl) : fleece(hsl))) continue;
      a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, j).sub(a); c.fromBufferAttribute(p, k).sub(a); area += b.cross(c).length(); reach.push(area); faces.push(t);
    }
    if (!faces.length) return;
    for (let l = 0; l < this.count; l++) {
      const want = (l + roll(l)) / this.count * area; let low = 0, high = reach.length - 1; while (low < high) { const mid = (low + high) >> 1; if (reach[mid]! < want) low = mid + 1; else high = mid; }
      const t = faces[low]!, r = Math.sqrt(roll(l * 3 + 1)), s = roll(l * 7 + 2), share = [1 - r, r * (1 - s), r * s], at = new T.Vector3(), out = new T.Vector3(), pulls = new Map<number, number>(); let u = 0, v = 0;
      share.forEach((w, j) => { const i = corner(t, j); at.addScaledVector(a.fromBufferAttribute(p, i), w); out.addScaledVector(a.fromBufferAttribute(n, i), w); u += uv.getX(i) * w; v += uv.getY(i) * w; for (let q = 0; q < 4; q++) { const bone = skin.getComponent(i, q), pull = weight.getComponent(i, q) * w; if (pull > .01) pulls.set(bone, (pulls.get(bone) ?? 0) + pull); } });
      const total = [...pulls.values()].reduce((x, y) => x + y, 0) || 1; read(u, v, tint); this.mesh.setColorAt(l, roman ? tint.multiplyScalar(1.25) : mix(tint, pale, .12));
      this.locks.push({ at: at.applyMatrix4(body.bindMatrix), out: out.transformDirection(body.bindMatrix), long: (roman ? .075 : .085) * (.65 + .7 * roll(l + 9)), bones: [...pulls.keys()], pull: [...pulls.values()].map(x => x / total) });
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  update(dt: number, time: number, k: number, calm: boolean): void {
    this.since += dt; const t = this.since, { body, mesh } = this, stand = smoothstep(t, 0, .09) * (1 - smoothstep(t, .75, 1.35)); mesh.visible = stand > .01 && !!body; if (!mesh.visible || !body) { mesh.count = 0; return; }
    const { at, tip, turn, up, size, place, locks, skin } = this, e = skin.elements, wide = this.wide * k * max(.4, stand); fresh(body); body.skeleton.update(); const bones = body.skeleton.boneMatrices!;
    // Bones to the world, once. Then each lock blends its own few bones.
    const world = place.copy(body.matrixWorld).multiply(body.bindMatrixInverse).clone();
    locks.forEach((lock, j) => {
      e.fill(0); lock.bones.forEach((bone, q) => { const w = lock.pull[q]!; for (let i = 0; i < 16; i++) e[i]! += bones[bone * 16 + i]! * w; }); skin.premultiply(world);
      at.copy(lock.at).applyMatrix4(skin); tip.copy(lock.out).transformDirection(skin); tip.y += .35; const buzz = calm ? 0 : .16 * sin(time * 71 + j * 2.4); tip.x += buzz; tip.z += buzz * sin(j); tip.normalize();
      place.compose(at.addScaledVector(tip, -.008 * k), turn.setFromUnitVectors(up, tip), size.set(wide, lock.long * k * stand, wide)); mesh.setMatrixAt(j, place);
    });
    mesh.count = locks.length; mesh.instanceMatrix.needsUpdate = true;
  }
  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as T.Material).dispose(); this.mesh.dispose(); this.mesh.removeFromParent(); }
}
