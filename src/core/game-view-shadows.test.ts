import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { GameView } from './GameView';
import { FrameTriangleBudget } from './FrameTriangleBudget';
import { createWorldScene, generateIsland } from '../world';

function selectCasters(group: THREE.Group, graphics: 'medium' | 'high' = 'high'): () => void {
  // Exercise the real selection method without constructing a WebGL renderer or DOM.
  const view = Object.create(GameView.prototype) as GameView;
  Object.assign(view, {
    world: { group },
    shadowSilhouettes: new THREE.Group(),
    currentSettings: { graphics },
    cameraTarget: new THREE.Vector3(),
    shadowDefaults: new WeakMap<THREE.Mesh, boolean>(),
    selectedSceneryShadows: [], sceneryShadowLimit: Infinity,
  });
  const refresh = () =>
    (view as unknown as { refreshShadowCasters(): void }).refreshShadowCasters();
  refresh();
  return refresh;
}

describe('GameView shadow caster selection', () => {
  it('keeps the painted facade in the color pass and reuses its silhouette in the depth pass', () => {
    const group = new THREE.Group();
    const building = new THREE.Mesh(new THREE.BoxGeometry(3,5,3,6,6,6), new THREE.MeshBasicMaterial());
    const silhouette = new THREE.BoxGeometry(3,5,3);
    building.userData.shadowSilhouette = silhouette;
    building.castShadow = true;
    group.add(building);
    const proxies = new THREE.Group();
    const view = Object.assign(Object.create(GameView.prototype), {
      world: { group }, currentSettings: {graphics:'high'}, cameraTarget:new THREE.Vector3(),
      shadowDefaults:new WeakMap(), shadowSilhouettes:proxies,
      selectedSceneryShadows:[], sceneryShadowLimit:Infinity,
    });
    view.refreshShadowCasters();
    expect(building.castShadow).toBe(false);
    expect(building.geometry).not.toBe(silhouette);
    expect((proxies.children[0] as THREE.Mesh).geometry).toBe(silhouette);
    expect(proxies.children[0]!.layers.isEnabled(0)).toBe(false);
    expect(proxies.children[0]!.layers.isEnabled(1)).toBe(true);
    delete building.userData.shadowSilhouette;
    view.refreshShadowCasters();
    expect(building.castShadow).toBe(true);
    expect(proxies.children[0]!.visible).toBe(false);
    building.geometry.dispose(); silhouette.dispose(); building.material.dispose();
  });

  it('selects a merged district cell whose distant centre still overlaps the player', () => {
    const group = new THREE.Group();
    group.position.x = 100; // both mesh origins are too distant under the old check

    // The merged cell's geometry lives away from its mesh origin, as in district LOD.
    const overlapping = new THREE.Mesh(new THREE.BoxGeometry(340, 10, 10));
    overlapping.name = 'hoofington-library-batched-cell-2';
    overlapping.geometry.translate(100, 0, 0); // world-space sphere centre ~200, radius ~170
    overlapping.castShadow = true;

    const outside = new THREE.Mesh(new THREE.BoxGeometry(20, 10, 10));
    outside.name = 'downtown-library-batched-cell-3';
    outside.geometry.translate(100, 0, 80);
    outside.castShadow = true;

    group.add(overlapping, outside);
    selectCasters(group);

    expect(overlapping.geometry.boundingSphere).not.toBeNull();
    expect(overlapping.castShadow).toBe(true);
    expect(outside.castShadow).toBe(false);
  });

  it('uses active instance bounds and excludes batches wholly outside the shadow area', () => {
    const group = new THREE.Group();
    const makeBatch = (x: number): THREE.InstancedMesh => {
      const mesh = new THREE.InstancedMesh(
        new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial(), 1);
      mesh.castShadow = true;
      mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(x, 0, 0));
      group.add(mesh);
      return mesh;
    };
    const overlapping = makeBatch(35);
    const outside = makeBatch(200);
    const empty = makeBatch(0);
    empty.count = 0;

    const refresh = selectCasters(group);

    expect(overlapping.castShadow).toBe(true);
    expect(outside.castShadow).toBe(false);
    expect(empty.castShadow).toBe(false);

    // Recompaction must not reuse the previous instance bounding sphere.
    overlapping.setMatrixAt(0, new THREE.Matrix4().makeTranslation(200, 0, 0));
    outside.setMatrixAt(0, new THREE.Matrix4().makeTranslation(2, 0, 0));
    refresh();
    expect(overlapping.castShadow).toBe(false);
    expect(outside.castShadow).toBe(true);
  });

  it('keeps the medium preset caster cap and favours closer bounds', () => {
    const group = new THREE.Group();
    const meshes = Array.from({ length: 8 }, (_, index) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
      mesh.position.x = 2 + index * 3;
      mesh.castShadow = true;
      group.add(mesh);
      return mesh;
    });
    selectCasters(group, 'medium');
    expect(meshes.map(mesh => mesh.castShadow)).toEqual([
      true, true, true, true, true, true, false, false,
    ]);
  });

  it('fits seasonal shadows farthest first without changing colour geometry or moving-character shadows', () => {
    const scene = new THREE.Scene(), world = new THREE.Group(), proxies = new THREE.Group();
    const camera = new THREE.PerspectiveCamera(60, 16 / 9, .1, 100);
    camera.position.set(0, 0, 8); camera.lookAt(0, 0, 0);
    const sun = new THREE.DirectionalLight(); sun.castShadow = true;
    sun.position.set(3, 8, 4); sun.shadow.camera.left = sun.shadow.camera.bottom = -15;
    sun.shadow.camera.right = sun.shadow.camera.top = 15; sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.camera.layers.enable(1);
    scene.add(world, proxies, sun, sun.target);
    const geometry = new THREE.BoxGeometry(), detailed = new THREE.BoxGeometry(1, 1, 1, 6, 6, 6);
    const material = new THREE.MeshBasicMaterial();
    const near = new THREE.Mesh(geometry, material); near.castShadow = true;
    const instances = new THREE.InstancedMesh(geometry, material, 4); instances.castShadow = true;
    for (let i = 0; i < 4; i++) instances.setMatrixAt(i, new THREE.Matrix4().makeTranslation(3, 0, 0));
    const building = new THREE.Mesh(detailed, material); building.castShadow = true; building.position.x = 5;
    building.userData.shadowSilhouette = geometry;
    world.add(near, instances, building);
    const protectedMeshes: THREE.Mesh[] = [];
    for (const name of ['Island guests', 'copper-claw-delivery-truck', 'harbor-life', 'everyday-town-scenes']) {
      const root = new THREE.Group(); root.name = name;
      const moving = new THREE.Mesh(geometry, material); moving.castShadow = true;
      root.add(moving); world.add(root); protectedMeshes.push(moving);
    }
    const player = new THREE.SkinnedMesh(geometry, material);
    player.castShadow = true; player.frustumCulled = false; scene.add(player); protectedMeshes.push(player);
    const vehicle = new THREE.Mesh(geometry, material); vehicle.castShadow = true;
    scene.add(vehicle); protectedMeshes.push(vehicle);
    const landmark = new THREE.Mesh(detailed, material); scene.add(landmark);
    const meter = new FrameTriangleBudget();
    const view = Object.assign(Object.create(GameView.prototype), {
      world: { group: world }, scene, camera, currentSettings: { graphics: 'high' }, cameraTarget: new THREE.Vector3(),
      shadowDefaults: new WeakMap(), shadowSilhouettes: proxies, selectedSceneryShadows: [], sceneryShadowLimit: Infinity,
      frameTriangleBudget: meter, renderer: { shadowMap: { needsUpdate: false } },
    });
    try {
      view.refreshShadowCasters();
      const full = { ...meter.measure(scene, camera, sun) };
      // Remove the far proxy (12 triangles) and then the instanced batch (48),
      // while keeping the nearest scenery caster and every moving actor.
      view.fitSceneryShadows(sun, full.total - 50);
      const fitted = { ...meter.measure(scene, camera, sun) };
      expect(fitted.total).toBeLessThanOrEqual(full.total - 50);
      expect(fitted.colour).toBe(full.colour);
      expect(fitted.shadow).toBe(full.shadow - 60);
      expect(view.sceneryShadowLimit).toBe(1);
      expect(near.castShadow).toBe(true);
      expect(instances.castShadow).toBe(false);
      expect(protectedMeshes.every(mesh => mesh.castShadow && mesh.visible)).toBe(true);
      expect([near, instances, building, landmark].every(mesh => mesh.visible)).toBe(true);
      expect(building.geometry).toBe(detailed); expect(landmark.geometry).toBe(detailed);
      expect(view.renderer.shadowMap.needsUpdate).toBe(true);
      // A normal refresh retains the cap, including detached shadow proxies.
      view.refreshShadowCasters();
      expect(meter.measure(scene, camera, sun)).toEqual(fitted);
      // Event/match changes and pressure recovery clear the same cap.
      view.sceneryShadowLimit = Infinity;
      view.refreshShadowCasters();
      expect(meter.measure(scene, camera, sun)).toEqual(full);
      expect(protectedMeshes.every(mesh => mesh.castShadow)).toBe(true);
      view.renderer.shadowMap.needsUpdate = false;
      view.fitSceneryShadows(sun, full.total);
      expect(view.renderer.shadowMap.needsUpdate).toBe(false);
      // An impossible budget must preserve actors and stop dirtying the cached
      // map after all removable scenery shadows have already been exhausted.
      view.fitSceneryShadows(sun, 0);
      expect(view.sceneryShadowLimit).toBe(0);
      expect(protectedMeshes.every(mesh => mesh.castShadow)).toBe(true);
      view.renderer.shadowMap.needsUpdate = false;
      view.fitSceneryShadows(sun, 0);
      expect(view.renderer.shadowMap.needsUpdate).toBe(false);
    } finally {
      instances.dispose(); geometry.dispose(); detailed.dispose(); material.dispose(); sun.dispose();
    }
  });
});

it('keeps fence art in the standalone world scene', () => {
  const world = createWorldScene(generateIsland({ resolution: 65 }));
  try {
    const fences = world.group.getObjectByName('props-fence') as THREE.InstancedMesh;
    expect(fences).toBeInstanceOf(THREE.InstancedMesh);
    expect(fences.count).toBeGreaterThan(0);
    expect(fences.layers.isEnabled(0)).toBe(true);
  } finally {
    world.dispose();
  }
});
