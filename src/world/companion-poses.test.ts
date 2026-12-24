import * as THREE from 'three';
import { expect, it } from 'vitest';
import { loadSkinnedAsset } from '../test-utils/load-skinned-asset';
import { CREW } from '../core/IslandCrew';
import { COMPANION_CAR_SEATS } from './companion-car-model';
import { companionWheel, seatCompanionFigure } from './companion-poses';
import { PersonMotion } from './people-motion';

it.each(['beth', 'skyler'] as const)('keeps the actual %s skeleton seated on a tilted, moving car at every level of detail', async id => {
  const { scene } = await loadSkinnedAsset('assets/islanders/' + id + '.glb');
  const figure = new THREE.Group();
  figure.add(scene);
  const hips = scene.getObjectByName('hips')!;
  expect(hips).toBeDefined();
  const car = new THREE.Group(), seat = COMPANION_CAR_SEATS[id];
  for (const scale of [.8, 1, 1.6]) {
    car.scale.setScalar(1.22 * scale);
    car.position.set(37 * scale, 6 * scale, -24 * scale);
    car.rotation.set(.15, 2.6, -.09, 'YXZ');
    seatCompanionFigure(figure, id, CREW[id].height * scale, car);
    const motion = PersonMotion.of(id, scene)!;
    for (let time = 0; time < 1; time += 1 / 60) motion.sit({ time: 4 + time, driving: id === 'beth', steer: .2, answered: Infinity,
      wheel: companionWheel, reach: car.scale.x / figure.scale.x });
    car.updateMatrixWorld(true);
    figure.updateMatrixWorld(true);
    const expectedHip = car.localToWorld(new THREE.Vector3(seat.x, seat.y, seat.z));
    expect(hips.getWorldPosition(new THREE.Vector3()).distanceTo(expectedHip)).toBeLessThan(1e-6);
    expect(figure.quaternion.angleTo(car.quaternion)).toBeLessThan(1e-7);
    if (id === 'beth') for (const side of ['L', 'R']) {
      // Each hand is closed round the rim: palm and fingertips on opposite sides of it, close to it, and not sunk into it.
      const { at, tilt, radius, tube } = companionWheel, mesh = scene.getObjectByName('close') as THREE.SkinnedMesh, { skinIndex, skinWeight } = mesh.geometry.attributes, p = new THREE.Vector3();
      const gaps: Record<string, number[]> = { hand: [], fingers: [], tips: [] }, faces: Record<string, number[]> = { hand: [], fingers: [], tips: [] };
      for (const i of new Set(Array.from(mesh.geometry.getIndex()!.array))) {
        const part = mesh.skeleton.bones[skinIndex!.getX(i)]!.name.slice(0, -1); if (!mesh.skeleton.bones[skinIndex!.getX(i)]!.name.endsWith(side) || !gaps[part] || skinWeight!.getX(i) < .55) continue;
        car.worldToLocal(mesh.localToWorld(mesh.getVertexPosition(i, p))); p.sub(new THREE.Vector3(seat.x, seat.y, seat.z)).sub(at).applyAxisAngle(new THREE.Vector3(1, 0, 0), -tilt);
        gaps[part]!.push(Math.hypot(Math.hypot(p.x, p.y) - radius, p.z) - tube); faces[part]!.push(p.z);
      }
      const middle = (l: number[]): number => l.sort((a, b) => a - b)[l.length >> 1]!;
      for (const part of ['hand', 'fingers', 'tips']) { expect(Math.min(...gaps[part]!), side + ' ' + part + ' inside the rim').toBeGreaterThan(-.012); expect(Math.min(...gaps[part]!), side + ' ' + part + ' off the rim').toBeLessThan(.008); }
      expect(middle(gaps.tips!), side + ' fingertips').toBeLessThan(.012); expect(middle(faces.hand!), side + ' palm on the near side').toBeLessThan(0); expect(middle(faces.fingers!), side + ' fingers round the far side').toBeGreaterThan(0);
    }
    for (const detail of ['close', 'street', 'far']) {
      const mesh = scene.getObjectByName(detail) as THREE.SkinnedMesh;
      expect(mesh.isSkinnedMesh).toBe(true);
      const bounds = new THREE.Box3();
      for (let vertex = 0; vertex < mesh.geometry.getAttribute('position').count; vertex++) {
        const p = mesh.getVertexPosition(vertex, new THREE.Vector3());
        mesh.localToWorld(p);
        bounds.expandByPoint(car.worldToLocal(p));
      }
      // The actual skinned feet stay inside the .44 m footwell floor, and torso/head remain
      // visible above the door instead of sinking into the chassis.
      expect(bounds.min.y, detail + ' footwell clearance').toBeGreaterThan(.435);
      expect(bounds.max.y, detail + ' head visibility').toBeGreaterThan(1.15);
      expect(bounds.max.y, detail + ' seated height').toBeLessThan(1.55);
      expect(bounds.max.x, detail + ' right side').toBeLessThan(.91);
      expect(bounds.min.x, detail + ' left side').toBeGreaterThan(-.91);
      expect(bounds.max.z, detail + ' footwell').toBeLessThan(.9);
      expect(bounds.min.z, detail + ' backrest').toBeGreaterThan(-.65);
    }
  }
});
