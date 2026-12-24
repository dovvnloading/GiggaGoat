import * as THREE from 'three';
import { expect, it } from 'vitest';
import { CREW } from '../core/IslandCrew';
import { loadSkinnedAsset } from '../test-utils/load-skinned-asset';
import { isPerson } from './people-motion';
import { RESIDENT_MODELS } from './visual-ambient-life';

// The real people have joints and a motion of their own: see people-motion.test.ts.
const cast = [...Object.keys(CREW).filter(id => !isPerson(id)).map(id => 'assets/islanders/' + id + '.glb'),
  ...Object.values(RESIDENT_MODELS), 'assets/island-post/marnie.glb'];

it.each(cast)('%s holds its silhouette through a left and right greeting at both detail levels', async path => {
  const { scene } = await loadSkinnedAsset(path);
  const bird = path.endsWith('/marnie.glb');
  for (const detail of ['close', 'street']) {
    const skin = scene.getObjectByName(bird ? 'Marnie-' + detail : detail) as THREE.SkinnedMesh;
    expect(skin.isSkinnedMesh).toBe(true);
    const geometry = skin.geometry, indices = geometry.getIndex()!;
    const rest = Array.from({ length: geometry.attributes.position!.count }, (_, i) =>
      new THREE.Vector3().fromBufferAttribute(geometry.attributes.position!, i));
    const { min, max } = new THREE.Box3().setFromPoints(rest);
    const height = max.y - min.y;
    for (const side of ['L', 'R']) {
      const sign = side === 'L' ? 1 : -1;
      for (const progress of [.5, 1]) {
        skin.skeleton.pose();
        const shoulder = skin.skeleton.getBoneByName((bird ? 'Postmaster-wing-' : 'arm') + side)!;
        if (bird) {
          shoulder.rotation.set(-.085 * progress, 0, -sign * .34 * progress);
        } else {
          shoulder.rotation.set(-.22 * progress, 0, sign * 1.18 * progress);
          const elbow = skin.skeleton.getBoneByName('forearm' + side)!;
          const hinge = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1),
            Math.atan2(elbow.position.x, -elbow.position.y));
          elbow.rotation.set(-.96 * progress, 0, sign * .30 * progress);
          elbow.quaternion.premultiply(hinge).multiply(hinge.invert());
        }
        scene.updateMatrixWorld(true);
        const posed = rest.map((_, i) => skin.getVertexPosition(i, new THREE.Vector3()));
        let excursion = 0, footMovement = 0, excess = 0;
        for (let i = 0; i < rest.length; i++) {
          const travel = rest[i]!.distanceTo(posed[i]!);
          excursion = Math.max(excursion, travel);
          if (rest[i]!.y < min.y + height * .12) footMovement = Math.max(footMovement, travel);
        }
        for (let i = 0; i < indices.count; i += 3) {
          for (let e = 0; e < 3; e++) {
            const a = indices.getX(i + e), b = indices.getX(i + (e + 1) % 3);
            // A sleeve can expand around a joint. A face bridging a wrist and hip grows by a limb length.
            excess = Math.max(excess, posed[a]!.distanceTo(posed[b]!) - 1.7 * rest[a]!.distanceTo(rest[b]!));
          }
        }
        const context = detail + ' ' + side + ' at ' + progress;
        expect(excursion / height, context).toBeGreaterThan((bird ? .09 : .22) * progress);
        expect(footMovement / height, context).toBeLessThan(.003);
        expect(excess / height, context).toBeLessThan(.035);
      }
    }
    skin.skeleton.pose();
  }
});
