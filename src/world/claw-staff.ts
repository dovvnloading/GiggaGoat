import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { disposeLoadedModel } from './library-props';
import { publicAssetUrl } from './public-assets';

export function loadClawStaff(
  role: 'chef-otter' | 'courier-tabby',
  illuminate: (model: THREE.Object3D) => void,
) {
  const group = new THREE.Group();
  group.name = 'copper-claw-' + role;
  let disposed = false;
  let character: THREE.Mesh | undefined;
  const weights: Record<string, number> = {};
  const palms = [0, 0];
  const soles = [0, 0, 0, 0];
  const point = new THREE.Vector3();

  function pose(name: string, amount: number) {
    weights[name] = amount;
    const index = character?.morphTargetDictionary?.[name];
    if (index !== undefined && character?.morphTargetInfluences)
      character.morphTargetInfluences[index] = amount;
  }

  if (typeof document !== 'undefined') {
    new GLTFLoader().load(
      publicAssetUrl('assets/characters/copper-claw/' + role + '.glb'),
      ({ scene }) => {
        if (disposed) {
          disposeLoadedModel(scene);
          return;
        }
        scene.traverse((object) => {
          if (!(object instanceof THREE.Mesh)) return;
          character = object;
          object.receiveShadow = object.castShadow = true;
          object.geometry.userData.preserveSilhouette = true;
          // Locate the palms on the original T-pose, then follow the same vertices in every work pose.
          pose('T-pose', 1);
          const best = [Infinity, Infinity];
          const lowest = soles.map(() => Infinity);
          for (let i = 0; i < object.geometry.attributes.position!.count; i++) {
            object.getVertexPosition(i, point);
            const side = Number(point.x > 0);
            const sole = 2 * side + Number(point.z > 0.04);
            if (point.y < lowest[sole]!) {
              lowest[sole] = point.y;
              soles[sole] = i;
            }
            const dist =
              (Math.abs(point.x) - 0.448) ** 2 +
              (point.y - (role === 'chef-otter' ? 0.637 : 0.68)) ** 2 +
              point.z ** 2;
            if (dist < best[side]!) {
              best[side] = dist;
              palms[side] = i;
            }
          }
          pose('T-pose', 0);
          for (const [key, amount] of Object.entries(weights)) pose(key, amount);
        });
        illuminate(scene);
        group.add(scene);
      },
      undefined,
      (error) => console.warn('Could not load Copper Claw staff:', role, error),
    );
  }
  return {
    group,
    pose,
    soleHeight() {
      if (!character) return 0;
      let y = Infinity;
      for (const index of soles) y = Math.min(y, character.getVertexPosition(index, point).y);
      return y * group.scale.y;
    },
    paw(side: -1 | 1, target: THREE.Vector3) {
      if (character) character.getVertexPosition(palms[Number(side > 0)]!, target);
      else target.set(side * 0.23, 0.6, 0.24);
      group.updateMatrix();
      return target.applyMatrix4(group.matrix);
    },
    dispose() {
      disposed = true;
      group.removeFromParent();
      disposeLoadedModel(group);
      group.clear();
    },
  };
}
