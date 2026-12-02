import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { SPECIALTY_VEHICLES } from '../core/specialty-vehicles';
import { createSpecialtyVehicle } from './specialty-vehicle-models';

let fleet: GLTF;
const originals = new Map<string, THREE.Object3D>();
beforeAll(async () => {
  const bytes = readFileSync('public/assets/island-traffic/fleet.glb');
  const loader = new GLTFLoader().register(() => ({
    name: 'EXT_texture_webp', loadTexture: () => Promise.resolve(new THREE.Texture()),
  }));
  fleet = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  await Promise.all(SPECIALTY_VEHICLES.map(async definition => {
    const original = readFileSync('public/assets/library/kenney/car-kit/' + definition.model + '.glb');
    const parsed = await loader.parseAsync(original.buffer.slice(original.byteOffset, original.byteOffset + original.byteLength), '');
    originals.set(definition.id, parsed.scene);
  }));
});

describe('specialty coachwork on the shipped fleet', () => {
  for (const definition of SPECIALTY_VEHICLES) {
    it(`${definition.id} also customizes the original-model fallback without duplicate axles`, () => {
      const donor = originals.get(definition.id)!;
      const originalBounds = new THREE.Box3().setFromObject(donor);
      const model = createSpecialtyVehicle(donor, definition.id);
      const near = model.children.find(node => node.userData.detail)!;
      const far = model.children.find(node => node.userData.distant)!;
      const wheels: THREE.Object3D[] = [];
      model.traverse(node => { if (/^wheel-(front|middle|back)-(left|right)$/.test(String(node.userData.part ?? node.name))) wheels.push(node); });
      expect(wheels).toHaveLength(definition.id === 'lawnmageddon' ? 6 : 4);
      const bounds = new THREE.Box3().setFromObject(model);
      expect(bounds.max.x).toBeLessThanOrEqual(0.901);
      expect(bounds.min.x).toBeGreaterThanOrEqual(-0.901);
      expect(bounds.min.y).toBeGreaterThan(-0.025);
      expect(bounds.min.y).toBeLessThan(0.025);
      expect(new THREE.Box3().setFromObject(donor)).toEqual(originalBounds);
      let paintedDonor = false;
      near.traverse(node => {
        if (node instanceof THREE.Mesh && Array.isArray(node.material) &&
          node.material.some(m => m.name === 'colormap') && node.material.some(m => m.name === 'specialty-enamel')) paintedDonor = true;
      });
      expect(paintedDonor).toBe(true);
      expect(new THREE.Box3().setFromObject(far).getSize(new THREE.Vector3()).z)
        .toBeCloseTo(new THREE.Box3().setFromObject(near).getSize(new THREE.Vector3()).z, 1);
    });
    it(`${definition.id} preserves the donor, contact plane and bounded LODs`, () => {
      const donor = fleet.scene.children.find(node => node.userData.fleetModel === definition.model)!;
      const originalBounds = new THREE.Box3().setFromObject(donor);
      const model = createSpecialtyVehicle(donor, definition.id);
      const near = model.children.find(node => node.userData.detail)!;
      const far = model.children.find(node => node.userData.distant)!;
      expect(near).toBeDefined(); expect(far).toBeDefined();
      const bounds = new THREE.Box3().setFromObject(model);
      expect(bounds.min.y).toBeGreaterThan(-0.025);
      expect(bounds.min.y).toBeLessThan(0.025);
      expect(bounds.max.x).toBeLessThanOrEqual(0.901);
      expect(bounds.min.x).toBeGreaterThanOrEqual(-0.901);
      expect(bounds.max.y).toBeLessThanOrEqual(definition.dimensions[1] + 0.015);
      expect(bounds.max.z - bounds.min.z).toBeLessThanOrEqual(definition.dimensions[2] + 0.015);
      expect(Math.max(Math.abs(bounds.min.z), Math.abs(bounds.max.z)))
        .toBeLessThanOrEqual(definition.dimensions[2] * 0.5 + 0.01);
      expect(new THREE.Box3().setFromObject(donor)).toEqual(originalBounds);
      const wheels: THREE.Object3D[] = [];
      near.traverse(node => { if (/^wheel-(front|middle|back)-(left|right)$/.test(String(node.userData.part))) wheels.push(node); });
      expect(wheels).toHaveLength(definition.id === 'lawnmageddon' ? 6 : 4);
      if (definition.id === 'lawnmageddon') for (const side of ['left', 'right']) {
        const tyres = wheels.filter(wheel => String(wheel.userData.part).endsWith(side))
          .map(wheel => new THREE.Box3().setFromObject(wheel)).sort((a, b) => a.min.z - b.min.z);
        for (let i = 1; i < tyres.length; i++) expect(tyres[i]!.min.z - tyres[i - 1]!.max.z).toBeGreaterThan(0.02);
      }
      const drivers: THREE.Object3D[] = [];
      near.traverse(node => { if (node.name.endsWith('-driver')) drivers.push(node); });
      expect(drivers).toHaveLength(1);
      const farWheels: THREE.Object3D[] = [];
      far.traverse(node => { if (/^wheel-(front|middle|back)-(left|right)$/.test(String(node.userData.part))) farWheels.push(node); });
      expect(farWheels).toHaveLength(0);
      const count = (root: THREE.Object3D) => {
        let triangles = 0, draws = 0;
        root.traverse(node => {
          if (!(node instanceof THREE.Mesh)) return;
          triangles += (node.geometry.index?.count ?? node.geometry.getAttribute('position').count) / 3;
          draws += Array.isArray(node.material) ? node.geometry.groups.length : 1;
          for (const mat of Array.isArray(node.material) ? node.material : [node.material]) {
            if (mat.name.startsWith('specialty-')) expect(mat.metalness).toBeLessThanOrEqual(0.55);
          }
        });
        return { triangles, draws };
      };
      const detailed = count(near), distant = count(far);
      expect(detailed.triangles).toBeLessThan(45000);
      expect(distant.triangles).toBeLessThan(detailed.triangles * 0.45);
      expect(detailed.draws).toBeLessThan(60);
      expect(distant.draws).toBeLessThanOrEqual(20);
    });
  }
});
