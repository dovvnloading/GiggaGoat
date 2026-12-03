import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { generateIsland } from './island';
import { segmentProjection, terrainSurfaceHeight } from './terrain';
import { createWorldScene } from './render';
import { roadLampFields } from './visual-road-lighting';
import type { IslandData } from './types';

describe('island road lights', () => {
  let island: IslandData;
  beforeAll(() => {
    island = generateIsland({ seed: 'billy-isle' });
  });

  it('serves each neighborhood and seats solid footings outside paths and front walks', () => {
    const lamps = island.vergeLamps!;
    expect(new Set(lamps.map((l) => l.style)).size).toBe(5);
    for (const street of island.streets!)
      expect(
        lamps.some((l) => l.route === street.id),
        street.name,
      ).toBe(true);
    const paths = [
      ...island.streets!.flatMap((s) => s.walks),
      ...[...island.roads, ...island.streets!].flatMap((r) =>
        r.points
          .slice(1)
          .map((b, i) => ({
            from: r.points[i]!,
            to: b,
            width: r.width + ('sidewalk' in r ? 2 * r.sidewalk : 0),
          })),
      ),
    ];
    const colliders = new Map(
      island.colliders.filter((c) => c.shape !== 'heightfield').map((c) => [c.id, c]),
    );
    for (const l of lamps) {
      expect(l.foot.y).toBeCloseTo(terrainSurfaceHeight(island, l.foot.x, l.foot.z), 5);
      const c = colliders.get(l.id)!;
      expect(c.shape).toBe('cylinder');
      expect(c.transform.position.y - c.size.y / 2).toBeCloseTo(l.foot.y, 5);
      expect(
        paths.some((p) => segmentProjection(l.foot, p.from, p.to).distance < p.width / 2 + 0.34),
        l.id,
      ).toBe(false);
    }
  });

  it('switches the road field, bridge caps and nearby character lights through the gameplay scene', () => {
    const view = createWorldScene(island, { gameplaySelectsCasters: true });
    try {
      const group = view.group.getObjectByName('island-road-lighting')!;
      const halos = group.getObjectByName('road-lantern-halos')!;
      const lamp = island.vergeLamps!.find((l) => l.style === 'village')!;
      const street = view.group.getObjectByName('neighborhood-streets')!.children[0] as THREE.Mesh<
        THREE.BufferGeometry,
        THREE.Material
      >;
      const field = roadLampFields.get(street.material)!;
      const sun = new THREE.PerspectiveCamera(70, 1, 0.1, 500);
      sun.position.set(lamp.foot.x, lamp.foot.y + 2, lamp.foot.z + 4);
      sun.lookAt(lamp.foot.x, lamp.foot.y + 2, lamp.foot.z);
      view.setLightingPreset('night');
      view.updateCulling(sun);
      expect(halos.visible).toBe(true);
      expect(field.night.value).toBe(1);
      const x = Math.floor((lamp.foot.x / island.size + 0.5) * field.samples);
      const z = Math.floor((lamp.foot.z / island.size + 0.5) * field.samples);
      expect(field.data[(z * field.samples + x) * 4]).toBeGreaterThan(180);
      const caps = group.getObjectByName('cape-bridge-lantern-caps') as THREE.InstancedMesh;
      expect(caps.count).toBeGreaterThanOrEqual(4);
      const sources = group.children.filter((o) => o instanceof THREE.PointLight);
      expect(sources).toHaveLength(2);
      expect(sources.some((p) => p.intensity > 0)).toBe(true);
      view.setLightingPreset('day');
      view.updateCulling(sun);
      expect(field.night.value).toBe(0);
      expect(halos.visible).toBe(false);
      expect(sources.every((p) => p.intensity === 0)).toBe(true);
    } finally {
      view.dispose();
    }
  });
});
