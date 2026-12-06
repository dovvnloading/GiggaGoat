import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { COMPANION_CAR_SEATS, createCompanionCar } from './companion-car-model';

function complexity(root: THREE.Object3D) {
  let triangles = 0, draws = 0;
  root.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return;
    triangles += (node.geometry.index?.count ?? node.geometry.getAttribute('position').count) / 3;
    draws += Array.isArray(node.material) ? node.geometry.groups.length : 1;
  });
  return { triangles, draws };
}

describe('Beth and Skyler’s Pearl Regent', () => {
  it('fits the traffic envelope with all four tyres on the road and matching LOD silhouettes', () => {
    const car = createCompanionCar();
    const near = car.children.find(child => child.userData.detail)!;
    const far = car.children.find(child => child.userData.distant)!;
    expect(near).toBeDefined(); expect(far).toBeDefined();
    for (const lod of [near, far]) {
      const bounds = new THREE.Box3().setFromObject(lod);
      expect(bounds.min.y).toBeCloseTo(0, 4);
      expect(bounds.max.y).toBeLessThanOrEqual(1.30);
      expect(Math.max(Math.abs(bounds.min.x), Math.abs(bounds.max.x))).toBeLessThanOrEqual(.851);
      expect(Math.max(Math.abs(bounds.min.z), Math.abs(bounds.max.z))).toBeLessThanOrEqual(1.725);
    }
    const wheels: THREE.Object3D[] = [];
    near.traverse(node => {
      if (/^wheel-(front|back)-(left|right)$/.test(String(node.userData.part))) wheels.push(node);
    });
    expect(wheels).toHaveLength(4);
    for (const wheel of wheels) {
      const box = new THREE.Box3().setFromObject(wheel);
      expect(box.min.y).toBeCloseTo(0, 4);
      expect(box.max.y).toBeCloseTo(.61, 4);
    }
    far.traverse(node => expect(String(node.userData.part ?? '')).not.toMatch(/^wheel-/));
  });

  it('leaves both real occupants an open cabin and has no stock driver or roof', () => {
    const car = createCompanionCar();
    const near = car.children.find(child => child.userData.detail)!;
    near.updateMatrixWorld(true);
    const ray = new THREE.Raycaster();
    for (const seat of Object.values(COMPANION_CAR_SEATS)) {
      ray.set(new THREE.Vector3(seat.x, 2, seat.z), new THREE.Vector3(0, -1, 0));
      const hits = ray.intersectObject(near, true);
      expect(hits.length).toBeGreaterThan(0);
      // The downward sight line hits the seat at hip height, never a shell over the actor.
      expect(hits[0]!.point.y).toBeLessThanOrEqual(seat.y + .01);
      expect(hits[0]!.point.y).toBeGreaterThan(seat.y - .06);
    }
    car.traverse(node => expect(node.name).not.toMatch(/driver|roof/i));
  });

  it('batches polished coachwork and keeps the distant model within the existing traffic budget', () => {
    const car = createCompanionCar();
    const near = car.children.find(child => child.userData.detail)!;
    const far = car.children.find(child => child.userData.distant)!;
    const detail = complexity(near), distant = complexity(far);
    expect(detail.triangles).toBeLessThan(26000);
    expect(detail.draws).toBeLessThan(36);
    expect(distant.triangles).toBeLessThan(5000);
    expect(distant.triangles).toBeLessThan(detail.triangles * .35);
    expect(distant.draws).toBeLessThanOrEqual(14);
    const lamps = new Set<string>();
    near.traverse(node => {
      if (!(node instanceof THREE.Mesh)) return;
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      for (const material of materials) if (/^(front|rear)-/.test(material.name)) lamps.add(material.name);
    });
    expect([...lamps].sort()).toEqual(['front-left', 'front-right', 'rear-left', 'rear-right']);
  });
});
