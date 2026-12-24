import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { FrameTriangleBudget } from '../core/FrameTriangleBudget';
import { Clay } from './Clay';
import { CUTS, familyOf, fullOf } from './Lighter';
import { Detail } from './things/Detail';

const red = new T.Color(0xff0000);
const shapes: Record<string, () => T.BufferGeometry> = {
  ball: () => new Clay().ball([0, 1, 0], [1, .8, 1.2], red, 'matte', 40).geometry(),
  limb: () => new Clay().loft([[0, 0, 0], [.2, .6, 0], [0, 1.4, .3]], [.2, .3, .1], [.2, .25, .1], red, 'matte', { rings: 31, sides: 21 }).geometry(),
  'things put together': () => new Clay().block([0, 0, 0], [1, 1, 1], .1, red, 'wood').ball([0, 1.4, 0], [.7, .7, .7], red, 'matte', 30).block([3, 0, 0], [1, 1, 1], .1, red, 'wood').geometry(),
};
/** The room inside a closed shape. It is negative when the triangles face inwards. */
function inside(g: T.BufferGeometry): number {
  const p = g.getAttribute('position'), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(); let sum = 0;
  for (let i = 0; i < g.drawRange.count; i += 3) sum += a.fromBufferAttribute(p, g.index!.getX(i)).dot(b.fromBufferAttribute(p, g.index!.getX(i + 1)).cross(c.fromBufferAttribute(p, g.index!.getX(i + 2)))) / 6;
  return sum;
}

describe('lighter versions of a sculpted shape', () => {
  for (const [name, make] of Object.entries(shapes)) it('keep the outline of a ' + name, () => {
    const full = make(), family = familyOf(full)!, room = inside(family.of(0)); expect(room).toBeGreaterThan(0); expect(family.of(0).drawRange.count).toBe(full.index!.count);
    for (let cut = 0; cut < CUTS; cut++) {
      const g = family.of(cut); expect(g.drawRange.count / 3).toBe(family.weight[cut]); expect(inside(g) / room).toBeGreaterThan(.8); expect(inside(g) / room).toBeLessThan(1.01);
      if (cut) expect(family.weight[cut]!).toBeLessThan(family.weight[cut - 1]!);
      expect(g.getAttribute('position')).toBe(full.getAttribute('position'));
    }
  });
  it('keep the flat sides and the rounding of a block, and its poses', () => {
    const full = new Clay().block([0, 0, 0], [2, 1, .4], .1, red, 'wood', { fill: [6, 3, 1] }).geometry(), family = familyOf(full)!, bend = new T.Float32BufferAttribute(new Float32Array(full.getAttribute('position').count * 3), 3);
    full.morphAttributes['position'] = [bend]; full.morphTargetsRelative = true; expect(family.weight[CUTS - 1]!).toBeLessThan(family.weight[0]! / 3); const room = inside(family.of(0));
    for (let cut = 0; cut < CUTS; cut++) { const g = family.of(cut); g.computeBoundingBox(); expect(g.drawRange.count / 3).toBe(family.weight[cut]); expect(inside(g) / room).toBeGreaterThan(.95); expect(inside(g) / room).toBeLessThan(1.01); expect(g.morphAttributes['position']).toEqual([bend]); expect(g.morphTargetsRelative).toBe(true); expect(fullOf(g)).toBe(full); }
  });
  it('are picked for a crowd by the one that looks biggest', () => {
    const root = new T.Group(), crowd = new T.InstancedMesh(shapes['ball']!(), new T.MeshStandardMaterial(), 3), detail = new Detail(), family = familyOf(crowd.geometry)!; root.add(crowd);
    for (let i = 0; i < 3; i++) crowd.setMatrixAt(i, new T.Matrix4().makeTranslation(i * 60, 0, 0));
    const seen = (x: number): number => { for (let i = 0; i < 20; i++) detail.update(root, { x, y: 1, z: 3 }); return family.cutOf(crowd.geometry); };
    expect(seen(0)).toBe(0); expect(seen(120)).toBe(0); expect(seen(-120)).toBe(CUTS - 1);
  });
  it('are not offered for a shape that was cut up another way afterwards', () => { const g = shapes['ball']!(); g.setIndex([0, 1, 2]); expect(familyOf(g)).toBeUndefined(); });
  it('are thrown away together', () => {
    const full = shapes['ball']!(), family = familyOf(full)!, gone: string[] = []; full.addEventListener('dispose', () => gone.push('full')); family.of(1).addEventListener('dispose', () => gone.push('1')); family.of(3).addEventListener('dispose', () => gone.push('3'));
    family.of(1).dispose(); expect(gone.sort()).toEqual(['1', '3', 'full']);
  });
  it('are picked by size on screen, and the shadow is always the coarsest', () => {
    const scene = new T.Scene(), root = new T.Group(), mesh = new T.Mesh(shapes['ball']!(), new T.MeshStandardMaterial()), detail = new Detail(), family = familyOf(mesh.geometry)!; mesh.castShadow = true; root.add(mesh); scene.add(root);
    const seen = (z: number, load = 0): number => { for (let i = 0; i < 90; i++) detail.update(root, { x: 0, y: 1, z }, load); return family.cutOf(mesh.geometry); };
    expect(seen(3)).toBe(0); const far = seen(40); expect(far).toBeGreaterThan(0); expect(mesh.castShadow).toBe(true); expect(seen(120)).toBe(CUTS - 1); expect(mesh.castShadow).toBe(false); expect(seen(3)).toBe(0); expect(mesh.castShadow).toBe(true);
    expect(seen(20, 2)).toBeGreaterThanOrEqual(seen(20, 0));
    seen(3); const sun = new T.DirectionalLight(); sun.castShadow = true; sun.position.set(0, 10, 0); sun.shadow.camera.far = 50; sun.shadow.camera.updateProjectionMatrix(); scene.add(sun, sun.target); const camera = new T.PerspectiveCamera(50, 1.6, .1, 100); camera.position.set(0, 1, 5);
    const cost = new FrameTriangleBudget().measure(scene, camera, sun); expect(cost.colour).toBe(family.weight[0]); expect(cost.shadow).toBe(family.weight[CUTS - 1]);
  });
});
