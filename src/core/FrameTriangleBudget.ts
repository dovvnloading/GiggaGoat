import * as THREE from 'three';
import { shadeFirst, type Shade } from '../missions/Lighter';

interface TriangleEstimate { colour: number; shadow: number; total: number }

/** Count the current scene's submitted triangles before its first draw. The
 * island has one directional shadow light; reserve its refresh on every frame
 * so the 10 Hz shadow pass does not make scenery detail pulse. */
export class FrameTriangleBudget {
  private readonly projection = new THREE.Matrix4();
  private readonly frustum = new THREE.Frustum();
  private readonly instance = new THREE.Matrix4();
  private readonly sphere = new THREE.Sphere();
  private readonly range = { vertexStart: 0, vertexCount: 0, reservedVertexCount: 0,
    indexStart: 0, indexCount: 0, reservedIndexCount: 0, start: 0, count: 0 };
  private readonly estimate: TriangleEstimate = { colour: 0, shadow: 0, total: 0 };
  private readonly forecastShadow = new THREE.DirectionalLight().shadow;
  private camera!: THREE.Camera;
  private shadow?: THREE.DirectionalLightShadow;

  /** The returned result is reused. No renderable list is allocated or sorted. */
  measure(scene: THREE.Scene, camera: THREE.Camera, sun?: THREE.DirectionalLight): Readonly<TriangleEstimate> {
    scene.updateMatrixWorld();
    if (!camera.parent) camera.updateMatrixWorld();
    this.camera = camera;
    this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.projection, camera.coordinateSystem, camera.reversedDepth);
    this.shadow = undefined;
    if (sun?.visible && sun.castShadow) {
      // The live shadow matrix belongs to the cached 10 Hz depth texture.
      // Moving it during a forecast would slide that texture across the world.
      const source = sun.shadow.camera, forecast = this.forecastShadow.camera;
      if (!forecast.projectionMatrix.equals(source.projectionMatrix) || !forecast.up.equals(source.up) ||
        forecast.coordinateSystem !== source.coordinateSystem || forecast.reversedDepth !== source.reversedDepth)
        forecast.copy(source, false);
      forecast.layers.mask = source.layers.mask;
      this.forecastShadow.updateMatrices(sun);
      this.shadow = this.forecastShadow;
    }
    this.estimate.colour = this.estimate.shadow = 0;
    scene.traverseVisible(this.visit);
    this.estimate.total = this.estimate.colour + this.estimate.shadow;
    return this.estimate;
  }

  private readonly visit = (node: THREE.Object3D): void => {
    if (node instanceof THREE.Sprite) {
      if (node.material.visible && node.layers.test(this.camera.layers) &&
        (!node.frustumCulled || node.intersectsFrustum(this.frustum)))
        this.estimate.colour += 2 * this.materialPasses(node.material, false);
      return;
    }
    if (!(node instanceof THREE.Mesh)) return;
    if (node.layers.test(this.camera.layers) && (!node.frustumCulled || node.intersectsFrustum(this.frustum)))
      this.estimate.colour += this.meshTriangles(node, this.frustum, false);
    const shadow = this.shadow;
    if (!shadow || !node.castShadow) return;
    const layers = shadow.camera.layers.mask & 0xfffffffe ? shadow.camera.layers : this.camera.layers;
    if (!node.layers.test(layers)) return;
    const frustum = shadow.getFrustum();
    if (!node.frustumCulled || node.intersectsFrustum(frustum))
      this.estimate.shadow += this.meshTriangles(node, frustum, true);
  };

  private materialPasses(material: THREE.Material, shadow: boolean): number {
    if (!material.visible || ('wireframe' in material && material.wireframe)) return 0;
    return !shadow && material.transparent && material.side === THREE.DoubleSide && !material.forceSinglePass ? 2 : 1;
  }

  private meshTriangles(mesh: THREE.Mesh, frustum: THREE.Frustum, shadow: boolean): number {
    if (mesh instanceof THREE.BatchedMesh) return this.batchedTriangles(mesh, frustum, shadow);
    const geometry = mesh.geometry, available = geometry.index?.count ?? geometry.getAttribute('position')?.count ?? 0;
    // The missions' shapes carry a coarser cut behind the drawn one, only for their shadow.
    const range = (shadow && mesh.onBeforeShadow === shadeFirst && geometry.userData['shade'] as Shade | undefined) || geometry.drawRange;
    const start = Math.max(0, range.start), end = Math.min(available, range.start + range.count);
    let corners = 0;
    if (Array.isArray(mesh.material)) {
      for (const group of geometry.groups) {
        const material = mesh.material[group.materialIndex ?? 0];
        if (material) corners += Math.max(0, Math.min(end, group.start + group.count) - Math.max(start, group.start)) *
          this.materialPasses(material, shadow);
      }
    } else corners = Math.max(0, end - start) * this.materialPasses(mesh.material, shadow);
    let instances = 1;
    if (mesh instanceof THREE.InstancedMesh) instances = mesh.count;
    else if (geometry instanceof THREE.InstancedBufferGeometry) {
      instances = geometry.instanceCount;
      for (const name in geometry.attributes) {
        const attribute = geometry.attributes[name]!;
        if (attribute instanceof THREE.InstancedBufferAttribute)
          instances = Math.min(instances, attribute.count * attribute.meshPerAttribute);
        else if (attribute instanceof THREE.InterleavedBufferAttribute && attribute.data instanceof THREE.InstancedInterleavedBuffer)
          instances = Math.min(instances, attribute.data.count * attribute.data.meshPerAttribute);
      }
    }
    return Number.isFinite(instances) ? corners / 3 * Math.max(0, instances) : 0;
  }

  private batchedTriangles(mesh: THREE.BatchedMesh, frustum: THREE.Frustum, shadow: boolean): number {
    const material = mesh.material as THREE.Material, passes = this.materialPasses(material, shadow);
    if (!passes) return 0;
    let triangles = 0, found = 0;
    // The island's cascade batch is dense. Deleted slots are also supported,
    // without reading Three's private multi-draw arrays from a previous frame.
    for (let id = 0; id < mesh.maxInstanceCount && found < mesh.instanceCount; id++) {
      let visible: boolean;
      try { visible = mesh.getVisibleAt(id); } catch { continue; }
      found++;
      if (!visible) continue;
      const geometry = mesh.getGeometryIdAt(id);
      if (mesh.perObjectFrustumCulled) {
        mesh.getBoundingSphereAt(geometry, this.sphere);
        mesh.getMatrixAt(id, this.instance);
        this.sphere.applyMatrix4(this.instance).applyMatrix4(mesh.matrixWorld);
        if (!frustum.intersectsSphere(this.sphere)) continue;
      }
      mesh.getGeometryRangeAt(geometry, this.range);
      triangles += this.range.count / 3 * passes;
    }
    return triangles;
  }
}
