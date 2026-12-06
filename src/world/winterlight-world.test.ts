import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { generateIsland, hashIsland } from './island';
import { WINTERLIGHT_ITEMS, WINTERLIGHT_STATIONS, type WinterlightSnapshot } from '../gameplay/winterlight';
import { placeWinterlightSites, winterlightGround } from './winterlight-layout';
import { buildWinterlightVisuals } from './winterlight-visuals';
import { placeIslandHappenings } from '../core/IslandHappenings';
import { gigBoardPosition } from './gig-board-sites';
import { placeTownSecrets } from '../core/TownSites';
import { FrameTriangleBudget } from '../core/FrameTriangleBudget';

const empty: WinterlightSnapshot = { quests: [], selectedQuest: 'snowman', snowmanStage: 0,
  restoredTowns: [], deliveredTowns: [], collectedIds: [], complete: false };

describe('Winterlight shared world placement', () => {
  it('reserves first-frame traffic headroom while preserving nearby holiday art and quest landmarks', () => {
    const island = generateIsland({ seed: 'billy-isle', resolution: 193 });
    const layout = placeWinterlightSites(island), visuals = buildWinterlightVisuals(island, layout);
    const scene = new THREE.Scene(); scene.add(visuals.group);
    const camera = new THREE.PerspectiveCamera(67, 1152 / 680, .07, 2200);
    camera.position.set(6.952042534885744, 8.113425506496093, 220.83345607584354);
    camera.quaternion.set(-.05929067532404367, -.1491692245220539, -.008960909143922826, .9869918238680714);
    visuals.update(5.2, empty, camera.position);
    visuals.updateCulling(camera.position, 1, camera);
    const budget = new FrameTriangleBudget();
    const full = budget.measure(scene, camera).total;
    const landmarks = layout.stations.map(site => visuals.group.getObjectByName('winterlight-station-' + site.id)!);
    const landmarkVisibility = landmarks.map(node => node.visible);
    const pickups = layout.items.map(item => visuals.group.getObjectByName('winterlight-pickup-' + item.id)!);
    const pickupVisibility = pickups.map(node => node.visible);
    visuals.updateCulling(camera.position, .8, camera);
    const constrained = budget.measure(scene, camera).total;
    // This camera previously submitted 186,104 festival triangles and pushed
    // the full traffic frame 18,090 above its 650,000 budget. Keep at least 40k
    // extra headroom instead of relying on a single lucky frame.
    expect(constrained).toBeLessThan(186104 - 40000);
    expect(constrained).toBeLessThan(full);
    expect(constrained).toBeGreaterThan(20000);
    expect(landmarks.map(node => node.visible)).toEqual(landmarkVisibility);
    expect(pickups.map(node => node.visible)).toEqual(pickupVisibility);
    visuals.updateCulling(camera.position, 1, camera);
    expect(budget.measure(scene, camera).total).toBe(full);
    console.info('WINTERLIGHT_TRAFFIC_BUDGET', { previous:186104, full, constrained });
    visuals.dispose();
  }, 90000);
  it('cooperates with the deeper scenery budget at the crowded Skyler street view', () => {
    const island = generateIsland({ seed: 'billy-isle', resolution: 193 });
    const layout = placeWinterlightSites(island), visuals = buildWinterlightVisuals(island, layout);
    const scene = new THREE.Scene(); scene.add(visuals.group);
    const camera = new THREE.PerspectiveCamera(67, 1152 / 680, .07, 2200);
    camera.position.set(159.53569097589207, 7.771082539973596, 133.79989307491445);
    camera.quaternion.set(-.034885858107082834, .3660150238925434, .01373200087491839, .9298534354085296);
    const budget = new FrameTriangleBudget();
    const landmarks = layout.stations.map(site => visuals.group.getObjectByName('winterlight-station-' + site.id)!);
    const pickups = layout.items.map(item => visuals.group.getObjectByName('winterlight-pickup-' + item.id)!);
    const dressing = visuals.group.children.filter(node => node.name.startsWith('winterlight-town-dressing-')) as THREE.Mesh[];
    const versions = () => dressing.map(mesh => mesh.geometry.index!.version);
    const measure = (boost: number, withFrustum = true): number => {
      visuals.updateCulling(camera.position, boost, withFrustum ? camera : undefined);
      return budget.measure(scene, camera).total;
    };
    const completed: WinterlightSnapshot = { ...empty, snowmanStage: 3, complete: true,
      collectedIds: layout.items.map(item => item.id),
      restoredTowns: ['hoofington', 'downtown-bleatsville', 'baa-ardwalk'],
      deliveredTowns: ['hoofington', 'downtown-bleatsville', 'baa-ardwalk'] };
    for (const snapshot of [empty, completed]) {
      visuals.update(9.4167, snapshot, camera.position);
      const landmarkVisibility = landmarks.map(node => node.visible), pickupVisibility = pickups.map(node => node.visible);
      const distanceOnly = measure(.6, false), full = measure(1), previousFloor = measure(.8);
      const intermediate = measure(.6), penultimate = measure(.55), constrained = measure(.5);
      // The live view reserved about 606.5k for its base colour and protected
      // shadows. Fit both fresh and completed holiday scenes below 36k, leaving
      // at least several thousand triangles of the unchanged 650k budget.
      expect(intermediate).toBeLessThan(previousFloor);
      expect(penultimate).toBeLessThan(intermediate);
      expect(constrained).toBeLessThan(penultimate);
      expect(distanceOnly - constrained).toBeGreaterThan(12000);
      expect(constrained).toBeLessThan(36000);
      expect(landmarks.map(node => node.visible)).toEqual(landmarkVisibility);
      expect(pickups.map(node => node.visible)).toEqual(pickupVisibility);
      expect(visuals.group.getObjectByName('winterlight-station-winterlight-tree')!.visible).toBe(true);
      expect(visuals.group.getObjectByName('winterlight-station-downtown-lights')!.visible).toBe(true);
      // Routine animation keeps the last live camera, avoiding an offscreen
      // index restore/upload before the same frame's forecast culls it again.
      const compacted = versions();
      visuals.update(9.4167, snapshot, camera.position);
      expect(versions()).toEqual(compacted);
      expect(budget.measure(scene, camera).total).toBe(constrained);
      expect(measure(1)).toBe(full);
      console.info('WINTERLIGHT_SKYLER_BUDGET', { complete: snapshot.complete, distanceOnly, full, previousFloor,
        intermediate, penultimate, constrained });
    }
    visuals.dispose();
  }, 90000);
  it.each([
    { seed: 'billy-isle', resolution: 65, size: 600 },
    { seed: 'billy-isle', resolution: 193, size: 600 },
    { seed: 'winterlight-small', resolution: 97, size: 400 },
    { seed: 'winterlight-large', resolution: 97, size: 900 },
  ])('places every required pickup and station safely on $seed at $resolution / $size', options => {
    const island = generateIsland(options), before = hashIsland(island), scale = options.size / 600;
    const boards = island.pois.map(p => gigBoardPosition(island, p));
    const happenings = placeIslandHappenings(island, boards);
    const excluded = [...boards, ...happenings.map(h => h.position)];
    const secrets = placeTownSecrets(island, happenings, excluded);
    const layout = placeWinterlightSites(island, [...excluded, ...secrets.map(s => s.at)]);
    expect(layout.items.map(i => i.id)).toEqual(WINTERLIGHT_ITEMS.map(i => i.id));
    expect(layout.stations.map(s => s.id)).toEqual(WINTERLIGHT_STATIONS.map(s => s.id));
    for (const item of layout.items) expect(winterlightGround(island, item.position, .85 * scale), item.id).toBe(item.position.y);
    for (const site of layout.stations) expect(winterlightGround(island, site.position, site.radius), site.id).toBe(site.position.y);
    const all = [...layout.items, ...layout.stations];
    for (const [index, a] of all.entries()) for (const b of all.slice(index + 1)) {
      expect(Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z), a.id + ' / ' + b.id).toBeGreaterThan(3 * scale);
    }
    expect(hashIsland(island)).toBe(before);
  }, 90000);

  it('keeps geometry bounded, reacts to saved progression, and releases every owned geometry', () => {
    const island = generateIsland({ seed: 'billy-isle', resolution: 65 });
    const layout = placeWinterlightSites(island), before = hashIsland(island);
    const visuals = buildWinterlightVisuals(island, layout), scene = new THREE.Scene(); scene.add(visuals.group);
    const snow = layout.stations.find(s => s.kind === 'snowman')!;
    visuals.update(0, empty, snow.position, true);
    expect(visuals.group.visible).toBe(true);
    expect(visuals.group.userData.decoratedBuildings).toBeGreaterThan(30);
    expect(visuals.group.getObjectByName('winterlight-empty-snow-workshop')!.visible).toBe(true);
    expect(visuals.group.getObjectByName('winterlight-snowgoat-stage-1')!.visible).toBe(false);
    for (const district of ['hoofington', 'downtown-bleatsville', 'baa-ardwalk']) {
      visuals.update(0, empty, island.pois.find(p => p.id === district)!.center);
      let visibleTriangles = 0, visibleDraws = 0;
      visuals.group.traverseVisible(object => {
        if (!(object instanceof THREE.Mesh)) return;
        visibleDraws++; visibleTriangles += (object.geometry.index?.count ?? object.geometry.getAttribute('position').count) / 3;
      });
      expect(visibleTriangles, district + ' festival triangle budget').toBeLessThan(230000);
      expect(visibleDraws, district + ' festival draw budget').toBeLessThan(90);
    }
    const completed = { ...empty, snowmanStage: 3 as const, complete: true,
      collectedIds: layout.items.map(i => i.id), restoredTowns: ['hoofington' as const], deliveredTowns: ['hoofington' as const] };
    visuals.update(1, completed, snow.position);
    expect(visuals.group.getObjectByName('winterlight-empty-snow-workshop')!.visible).toBe(false);
    expect(visuals.group.getObjectByName('winterlight-snowgoat-stage-3')!.visible).toBe(true);
    for (const item of layout.items) expect(visuals.group.getObjectByName('winterlight-pickup-' + item.id)!.visible).toBe(false);
    visuals.celebrate('snowman', 1); visuals.update(2, completed, snow.position);
    const stars = visuals.group.getObjectByName('winterlight-celebration-stars') as THREE.InstancedMesh;
    expect(stars.count).toBe(80);
    visuals.update(2, completed, snow.position, true, true); expect(stars.count).toBe(0);
    visuals.update(10, completed, snow.position, false); expect(visuals.group.visible).toBe(false);
    const owned = new Set<THREE.BufferGeometry>();
    let triangles = 0;
    visuals.group.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return;
      expect(object.geometry.getAttribute('position').array.every(Number.isFinite), object.name).toBe(true);
      owned.add(object.geometry); triangles += (object.geometry.index?.count ?? object.geometry.getAttribute('position').count) / 3;
    });
    expect(triangles).toBeLessThan(500000);
    let disposed = 0; owned.forEach(g => g.addEventListener('dispose', () => disposed++)); visuals.dispose();
    expect(disposed).toBe(owned.size); expect(scene.children).toHaveLength(0); expect(hashIsland(island)).toBe(before);
  }, 90000);
});
