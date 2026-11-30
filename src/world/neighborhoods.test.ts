import RAPIER from '@dimforge/rapier3d-compat';
import { BufferGeometry, Float32BufferAttribute, Frustum, Group, Mesh, Plane, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { buildRapierColliders } from './colliders';
import { generateIsland } from './island';
import { capeSurface } from './lighthouse-access';
import { STREET_PLANS } from './neighborhood-plans';
import { segmentProjection } from './terrain';
import { TerrainFrustum } from './terrain-frustum';
import { createDistrictLod } from './district-lod';
import { softwareGeometry } from '../core/software-geometry';
import { makeDowntownPlacements } from './visual-downtown';
import { makeHoofingtonPlacements } from './visual-hoofington';

describe('the outer neighborhoods', () => {
  it('switches visible facade ranges without losing buildings from the software renderer', async () => {
    const island = generateIsland({ resolution: 33 });
    const group = new Group(), geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute([5,120,0, 6,120,0, 5,121,0,
      30,120,0, 31,120,0, 30,121,0], 3));
    const ranges = [5,30].map((x,i) => ({ start: i*3, count: 3, placement: {
      model: 'creamHome', position: { x, y: 120, z: 0 }, size: { x: 1, y: 1, z: 1 }, yaw: 0,
    } }));
    const lod = await createDistrictLod(island, geometry, ranges, group, 'test-facades');
    try {
      const view = new Frustum(...Array.from({ length: 6 }, () => new Plane(new Vector3(), 1)));
      const facade = (group.children[0] as Mesh).geometry;
      for (const side of [-1, 1]) {
        view.planes[0]!.setComponents(side, 0, 0, -15 * side);
        lod.updateCulling(new Vector3(15, 120, 5), view);
        expect(facade.drawRange.count).toBe(3);
        expect(facade.index!.getX(0)).toBe(side < 0 ? 0 : 3);
        expect(softwareGeometry(facade, 'full').corners).toHaveLength(6);
      }
    } finally { lod.dispose(); }
  });

  it('hides buildings completely behind a ridge while retaining skylines and visible street ends', () => {
    const heights = new Float32Array(65 * 65);
    for (let z = 20; z <= 44; z++) for (let x = 0; x <= 44; x++) heights[z * 65 + x] = 40;
    const view = new TerrainFrustum({ heights, resolution: 65, size: 192 });
    view.setEye(new Vector3(0, 4, 80));
    expect(view.occludes(0, -70, 3, 4, 9)).toBe(true);
    expect(view.occludes(0, -70, 3, 4, 150)).toBe(false);
    expect(view.occludes(60, -70, 30, 4, 9)).toBe(false);
    expect(view.occludes(0, 70, 3, 4, 9)).toBe(false);
  });

  it('keeps both ends on their host roads on a large, coarsely sampled island', () => {
    const island = generateIsland({ seed: 'long-route', size: 2000, resolution: 97 });
    for (const [i, street] of island.streets!.entries()) {
      for (const [end, point] of [street.points[0]!, street.points.at(-1)!].entries()) {
        const host = [...island.roads, ...island.streets!].find(r => r.id === STREET_PLANS[i]!.joins[end])!;
        expect(Math.min(...host.points.slice(1).map((b, j) => segmentProjection(point, host.points[j]!, b).distance)))
          .toBeLessThan(.001);
      }
    }
  });

  it.each([
    ['billy-isle', 600, 193], ['alternate-district', 600, 193], ['little-coast', 400, 97],
  ] as const)('links occupied streets to the island with a clear playable lane on %s', async (seed, size, resolution) => {
    const island = generateIsland({ seed, size, resolution });
    const streets = island.streets!, scale = size / 600;
    expect(streets.map(s => s.id)).toEqual(STREET_PLANS.map(p => p.id));
    const homes = island.props.filter(p => p.homeStyle), shops = island.props.filter(p => p.shopStyle);
    // The compact coast keeps its original grove and has less buildable frontage.
    expect(homes.length).toBeGreaterThanOrEqual(size === 400 ? 12 : seed === 'billy-isle' ? 20 : 16);
    expect(shops.length).toBeGreaterThanOrEqual(8);
    expect(new Set(homes.map(p => p.homeStyle)).size).toBe(5);
    expect(new Set(shops.map(p => p.shopStyle)).size).toBeGreaterThanOrEqual(5);
    const models = [...makeHoofingtonPlacements(island), ...makeDowntownPlacements(island)];
    for (const p of [...homes, ...shops]) {
      expect(models.find(m => m.source === p)?.model).toBe(p.homeStyle ?? p.shopStyle);
      expect(island.colliders.some(c => c.shape === 'cuboid' && c.id === p.id)).toBe(true);
    }
    const newIds = island.props.filter(p => p.id.startsWith('street-')).map(p => p.id);
    expect(new Set(newIds).size).toBe(newIds.length);
    await RAPIER.init();
    const physics = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    try {
      const colliders = buildRapierColliders(physics, island);
      physics.step();
      const ids = new Map([...colliders.props].map(([id,c]) => [c.handle,id]));
      const ball = new RAPIER.Ball(.45 * scale);
      for (const [i, street] of streets.entries()) {
        const plan = STREET_PLANS[i]!;
        expect(street.walks.length, street.name).toBeGreaterThan(0);
        for (const [end, point] of [street.points[0]!,street.points.at(-1)!].entries()) {
          const host = [...island.roads, ...streets].find(r => r.id === plan.joins[end])!;
          expect(Math.min(...host.points.slice(1).map((b,j) => segmentProjection(point, host.points[j]!, b).distance)))
            .toBeLessThan(.001 * scale);
        }
        for (const [j, b] of street.points.entries()) {
          if (!j) continue;
          const a = street.points[j-1]!, ay = capeSurface(island,a.x,a.z), by = capeSurface(island,b.x,b.z);
          const hit = physics.castShape({ ...a, y: ay + 1.15 * scale }, { x: 0,y: 0,z: 0,w: 1 },
            { x: b.x-a.x,y: by-ay,z: b.z-a.z }, ball, 0, 1, true);
          const obstacle = hit && (ids.get(hit.collider.handle) ??
            (hit.collider.handle === colliders.terrain.handle ? 'terrain' : 'raised road'));
          expect(obstacle, street.name + ' at ' + j + ' (' + b.x.toFixed(1) + ', ' + b.z.toFixed(1) + ')').toBeNull();
        }
      }
    } finally { physics.free(); }
  });
});
