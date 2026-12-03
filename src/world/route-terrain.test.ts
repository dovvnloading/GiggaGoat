import { expect, it } from 'vitest';
import * as THREE from 'three';
import { generateIsland } from './island';
import { createWorldScene } from './render';
import { roadRibbonData } from './road-ribbons';
import { meshSurfaceHeight } from './visual-tide-routes';

it.each([{ seed: 'billy-isle', size: 600, resolution: 193 }, { seed: 'route-grade', size: 450, resolution: 97 }])(
  'keeps both terrain LODs below the road and trail across the riding width on $seed', options => {
    const island = generateIsland(options);
    const view = createWorldScene(island);
    const scale = options.size / 600;
    const camera = new THREE.PerspectiveCamera(95, 1.6, .1, 2000);
    const routes = (['road', 'trail'] as const).map(type => {
      const surface = view.group.getObjectByName('paths-' + type) as THREE.Mesh;
      return { ...roadRibbonData(island, type),
        drawn: meshSurfaceHeight([{ geometry: surface.geometry, x: 0, z: 0 }], scale) };
    });
    try {
      for (const distant of [false, true]) {
        if (distant) {
          camera.position.set(0, island.size, 0);
          camera.up.set(0, 0, -1);
          camera.lookAt(0, 0, 0);
          view.updateCulling(camera);
        }
        const terrain = meshSurfaceHeight(view.chunks.map(chunk => ({
          geometry: chunk.geometry, x: chunk.position.x, z: chunk.position.z,
        })), scale);
        for (const { positions, supportIndices, drawn } of routes) {
          let minimum = Infinity;
          for (let t = 0; t < supportIndices.length; t += 3) {
            const [a, b, c] = supportIndices.slice(t, t + 3).map(i => new THREE.Vector3().fromArray(positions, 3 * i));
            for (let j = 0; j <= 4; j++) for (let k = 0; k <= 4 - j; k++) {
              const u = .0002 + .9994 * j / 4, v = .0002 + .9994 * k / 4, w = 1 - u - v;
              const x = a!.x * u + b!.x * v + c!.x * w;
              const z = a!.z * u + b!.z * v + c!.z * w;
              minimum = Math.min(minimum, drawn(x, z) - terrain(x, z));
            }
          }
          expect(minimum, 'terrain clearance at distant LOD=' + distant).toBeGreaterThan(.018 * scale);
        }
      }
    } finally {
      view.dispose();
    }
  });
