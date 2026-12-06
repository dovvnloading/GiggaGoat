import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FrameTriangleBudget } from './FrameTriangleBudget';

const camera = () => {
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, .1, 100);
  camera.position.set(0, 0, 8); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  return camera;
};
const triangle = () => new THREE.BufferGeometry().setAttribute('position',
  new THREE.Float32BufferAttribute([-.3, -.3, 0, .3, -.3, 0, 0, .3, 0], 3));

describe('current-frame geometry reservation', () => {
  it('intersects indexed draw ranges and material groups, including hidden and double-pass finishes', () => {
    const scene = new THREE.Scene(), meter = new FrameTriangleBudget(), view = camera();
    const solid = new THREE.MeshBasicMaterial(), hidden = new THREE.MeshBasicMaterial({ visible: false });
    const glass = new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide });
    const geometry = new THREE.BoxGeometry(); // 36 indices, six 6-index face groups.
    geometry.setDrawRange(3, 18);
    const mesh: THREE.Mesh = new THREE.Mesh(geometry, [solid, hidden, glass, solid, solid, solid]);
    scene.add(mesh);
    // Half face 0 + hidden face 1 + double face 2 + half face 3.
    expect(meter.measure(scene, view).colour).toBe(6);
    glass.forceSinglePass = true;
    expect(meter.measure(scene, view).colour).toBe(4);
    mesh.material = solid;
    expect(meter.measure(scene, view).colour).toBe(6); // A single finish ignores face groups.
    geometry.setDrawRange(-3, 9);
    expect(meter.measure(scene, view).colour).toBe(2);
    solid.wireframe = true;
    expect(meter.measure(scene, view).colour).toBe(0);
    geometry.dispose(); solid.dispose(); hidden.dispose(); glass.dispose();
  });

  it('uses the new camera and arriving geometry immediately, while respecting hidden parents and child layers', () => {
    const scene = new THREE.Scene(), meter = new FrameTriangleBudget(), view = camera();
    const geometry = new THREE.BoxGeometry(), material = new THREE.MeshBasicMaterial();
    const group = new THREE.Group(); group.layers.set(1); // Parent layer mismatch must not prune its children.
    const near = new THREE.Mesh(geometry, material); group.add(near); scene.add(group);
    const far = new THREE.InstancedMesh(geometry, material, 3); far.position.x = 100; scene.add(far);
    expect(meter.measure(scene, view).colour).toBe(12);
    group.visible = false;
    expect(meter.measure(scene, view).colour).toBe(0);
    view.position.x = 100; view.lookAt(100, 0, 0);
    expect(meter.measure(scene, view).colour).toBe(36);
    const arrival = new THREE.Mesh(geometry, material); arrival.position.x = 100; scene.add(arrival);
    expect(meter.measure(scene, view).colour).toBe(48);
    far.count = 1;
    expect(meter.measure(scene, view).colour).toBe(24);
    geometry.dispose(); material.dispose(); far.dispose();
  });

  it('counts instanced attributes with divisor capacity and respects InstancedMesh precedence', () => {
    const scene = new THREE.Scene(), meter = new FrameTriangleBudget(), view = camera();
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute('position', triangle().getAttribute('position'));
    geometry.setAttribute('offset', new THREE.InstancedBufferAttribute(new Float32Array(6), 3, false, 2));
    geometry.instanceCount = 9; // Two offset values each repeated twice: four submitted instances.
    const material = new THREE.MeshBasicMaterial();
    const mesh = new THREE.Mesh(geometry, material); scene.add(mesh);
    expect(meter.measure(scene, view).colour).toBe(4);
    const instanced = new THREE.InstancedMesh(geometry, material, 2); scene.add(instanced);
    expect(meter.measure(scene, view).colour).toBe(6);
    geometry.instanceCount = 1;
    expect(meter.measure(scene, view).colour).toBe(3);
    geometry.dispose(); material.dispose(); instanced.dispose();
  });

  it('counts currently visible batched instances without relying on last frame’s multi-draw list', () => {
    const scene = new THREE.Scene(), meter = new FrameTriangleBudget(), view = camera();
    const geometry = triangle(), material = new THREE.MeshBasicMaterial();
    const batch = new THREE.BatchedMesh(4, 3, 3, material);
    batch.frustumCulled = false;
    const shape = batch.addGeometry(geometry);
    const deleted = batch.addInstance(shape), shown = batch.addInstance(shape), hidden = batch.addInstance(shape), distant = batch.addInstance(shape);
    batch.deleteInstance(deleted); batch.setVisibleAt(hidden, false);
    batch.setMatrixAt(distant, new THREE.Matrix4().makeTranslation(200, 0, 0));
    scene.add(batch);
    expect(meter.measure(scene, view).colour).toBe(1);
    batch.setVisibleAt(hidden, true);
    expect(meter.measure(scene, view).colour).toBe(2);
    batch.perObjectFrustumCulled = false;
    expect(meter.measure(scene, view).colour).toBe(3);
    batch.setVisibleAt(shown, false);
    expect(meter.measure(scene, view).colour).toBe(2);
    geometry.dispose(); material.dispose(); batch.dispose();
  });

  it('reserves the sun refresh with shadow-only layers and single-pass transparent depth draws', () => {
    const scene = new THREE.Scene(), meter = new FrameTriangleBudget(), view = camera();
    const sun = new THREE.DirectionalLight(); sun.castShadow = true;
    sun.position.set(3, 8, 4); sun.shadow.camera.left = sun.shadow.camera.bottom = -10;
    sun.shadow.camera.right = sun.shadow.camera.top = 10; sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.camera.layers.enable(1); scene.add(sun, sun.target);
    const geometry = new THREE.BoxGeometry(), material = new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide });
    const figure = new THREE.Mesh(geometry, material); figure.castShadow = true; scene.add(figure);
    const proxy = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial()); proxy.layers.set(1); proxy.castShadow = true;
    scene.add(proxy);
    const cost = meter.measure(scene, view, sun);
    expect(cost).toEqual({ colour: 24, shadow: 24, total: 48 });
    // A cached shadow still needs this reserve on its next 10 Hz refresh.
    sun.shadow.needsUpdate = false;
    expect(meter.measure(scene, view, sun)).toBe(cost);
    expect(cost.total).toBe(48);
    sun.shadow.camera.layers.set(0); // Default shadow layers fall back to the render camera.
    expect(meter.measure(scene, view, sun).shadow).toBe(12);
    sun.castShadow = false;
    expect(meter.measure(scene, view, sun).shadow).toBe(0);
    geometry.dispose(); material.dispose(); (proxy.material as THREE.Material).dispose(); sun.dispose();
  });

  it('includes sprites and excludes lines from the triangle count', () => {
    const scene = new THREE.Scene(), meter = new FrameTriangleBudget(), view = camera();
    const sprite = new THREE.Sprite(); scene.add(sprite);
    const geometry = triangle(), line = new THREE.Line(geometry); scene.add(line);
    expect(meter.measure(scene, view).colour).toBe(2);
    sprite.material.visible = false;
    expect(meter.measure(scene, view).colour).toBe(0);
    geometry.dispose(); sprite.material.dispose(); (line.material as THREE.Material).dispose();
  });

  it('forecasts a moved sun without reprojecting its cached shadow texture', () => {
    const scene = new THREE.Scene(), meter = new FrameTriangleBudget(), view = camera();
    const sun = new THREE.DirectionalLight(); sun.castShadow = true; sun.position.set(3, 8, 4);
    scene.add(sun, sun.target); scene.updateMatrixWorld(); sun.shadow.updateMatrices(sun);
    sun.shadow.needsUpdate = false;
    const geometry = new THREE.BoxGeometry(), material = new THREE.MeshBasicMaterial();
    const mesh = new THREE.Mesh(geometry, material); mesh.castShadow = true; mesh.position.x = 50; scene.add(mesh);
    const matrix = sun.shadow.matrix.clone(), cameraWorld = sun.shadow.camera.matrixWorld.clone();
    const cameraLocal = sun.shadow.camera.matrix.clone(), cameraInverse = sun.shadow.camera.matrixWorldInverse.clone();
    const position = sun.shadow.camera.position.clone(), rotation = sun.shadow.camera.quaternion.clone();
    const planes = sun.shadow.getFrustum().planes.map(plane => plane.clone());
    sun.position.x += 50; sun.target.position.x = 50;
    view.position.x = 50; view.lookAt(50, 0, 0);
    // The next refresh will include this caster at the new location.
    expect(meter.measure(scene, view, sun)).toEqual({ colour: 12, shadow: 12, total: 24 });
    expect(sun.shadow.matrix.equals(matrix)).toBe(true);
    expect(sun.shadow.camera.matrixWorld.equals(cameraWorld)).toBe(true);
    expect(sun.shadow.camera.matrix.equals(cameraLocal)).toBe(true);
    expect(sun.shadow.camera.matrixWorldInverse.equals(cameraInverse)).toBe(true);
    expect(sun.shadow.camera.position.equals(position)).toBe(true);
    expect(sun.shadow.camera.quaternion.equals(rotation)).toBe(true);
    expect(sun.shadow.getFrustum().planes.every((plane, i) => plane.equals(planes[i]!))).toBe(true);
    expect(sun.shadow.needsUpdate).toBe(false);
    geometry.dispose(); material.dispose(); sun.dispose();
  });
});
