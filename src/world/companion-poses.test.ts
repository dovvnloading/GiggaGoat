import * as THREE from 'three';
import { expect, it } from 'vitest';
import { loadSkinnedAsset } from '../test-utils/load-skinned-asset';
import { CREW } from '../core/IslandCrew';
import { COMPANION_CAR_SEATS } from './companion-car-model';
import { poseCompanionRig, seatCompanionFigure, type CompanionRig } from './companion-poses';

const joints = ['chest', 'head', 'armL', 'armR', 'forearmL', 'forearmR',
  'thighL', 'thighR', 'shinL', 'shinR'] as const;

it.each(['beth', 'skyler'] as const)('keeps the actual %s skeleton seated on a tilted, moving car at both LODs', async id => {
  const { scene } = await loadSkinnedAsset('assets/islanders/' + id + '.glb');
  const figure = new THREE.Group();
  figure.add(scene);
  const rig = Object.fromEntries(joints.map(name => [name, scene.getObjectByName(name)!])) as unknown as CompanionRig;
  const hips = scene.getObjectByName('hips')!;
  expect(hips).toBeDefined();
  const car = new THREE.Group(), seat = COMPANION_CAR_SEATS[id];
  for (const scale of [.8, 1, 1.6]) {
    car.scale.setScalar(1.22 * scale);
    car.position.set(37 * scale, 6 * scale, -24 * scale);
    car.rotation.set(.15, 2.6, -.09, 'YXZ');
    seatCompanionFigure(figure, id, CREW[id].height * scale, car);
    poseCompanionRig(rig, id, 4.7, .045, Infinity);
    for (const elbow of [rig.forearmL, rig.forearmR]) {
      const frame = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1),
        Math.atan2(elbow.position.x, -elbow.position.y));
      elbow.quaternion.premultiply(frame).multiply(frame.clone().invert());
    }
    car.updateMatrixWorld(true);
    figure.updateMatrixWorld(true);
    const expectedHip = car.localToWorld(new THREE.Vector3(seat.x, seat.y, seat.z));
    expect(hips.getWorldPosition(new THREE.Vector3()).distanceTo(expectedHip)).toBeLessThan(1e-6);
    expect(figure.quaternion.angleTo(car.quaternion)).toBeLessThan(1e-7);
    for (const detail of ['close', 'street']) {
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
