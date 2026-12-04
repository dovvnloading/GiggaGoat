import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { aimSightCutout, installSightCutout, keepSolid, sightCutoutState } from './SightCutout';

describe('see-through sight line instead of camera collision', () => {
  it('reaches every built-in colour material through shared uniforms and skips shadow passes', () => {
    installSightCutout();
    installSightCutout();
    expect(THREE.ShaderChunk.clipping_planes_fragment.match(/GG_SIGHT_CUTOUT/g)).toHaveLength(1);
    expect(THREE.ShaderChunk.clipping_planes_pars_fragment).toContain('!defined( DEPTH_PACKING )');
    expect(THREE.ShaderChunk.clipping_planes_pars_fragment).toContain('!defined( GG_KEEP_SOLID )');
    for (const id of ['basic', 'lambert', 'phong', 'standard', 'physical', 'toon', 'matcap']) {
      // Each material program gets a clone of its library uniforms; the typed arrays must be shared.
      const clone = THREE.UniformsUtils.clone(THREE.ShaderLib[id]!.uniforms);
      expect(clone['ggSight']!.value, id).toBe(sightCutoutState.sight);
      expect(clone['ggSightShape']!.value, id).toBe(sightCutoutState.shape);
      expect(clone['ggSightLens']!.value, id).toBe(sightCutoutState.lens);
      expect(clone['ggSightProjection']!.value, id).toBe(sightCutoutState.inverseProjection);
    }
    expect(THREE.ShaderLib.depth.uniforms['ggSight']).toBeUndefined();
    expect(THREE.ShaderLib.distance.uniforms['ggSight']).toBeUndefined();
  });

  it('aims at the goat in view space and turns off without a sight line', () => {
    const camera = new THREE.PerspectiveCamera(67, 16 / 9, .07, 2200);
    camera.position.set(0, 1.6, 4.3);
    camera.lookAt(0, 0, 0);
    camera.setViewOffset(1920, 1080, 0, 40, 1920, 1080);
    const goat = new THREE.Vector3();
    aimSightCutout(camera, 1920, 1080, { target: goat, radius: .95, margin: .1, lens: .7 });
    const { sight, shape, lens, inverseProjection } = sightCutoutState;
    expect(sight[3]).toBe(1);
    expect(sight[2]!).toBeLessThan(0);
    expect(Math.hypot(sight[0]!, sight[1]!, sight[2]!)).toBeCloseTo(camera.position.length(), 4);
    expect(shape[0]).toBe(1920);
    expect(shape[1]).toBe(1080);
    expect(shape[2]!).toBeCloseTo(.95, 5);
    expect(shape[3]!).toBeCloseTo(.1, 5);
    expect(lens[1]!).toBeGreaterThan(.9);
    expect(lens[3]!).toBeCloseTo(.7, 5);
    // The shader rebuilds each pixel's view position from its depth, as here for the goat's pixel.
    const ndc = goat.clone().project(camera);
    const view = new THREE.Vector4(ndc.x, ndc.y, ndc.z, 1)
      .applyMatrix4(new THREE.Matrix4().fromArray(inverseProjection));
    view.divideScalar(view.w);
    expect(view.x).toBeCloseTo(sight[0]!, 2);
    expect(view.y).toBeCloseTo(sight[1]!, 2);
    expect(view.z).toBeCloseTo(sight[2]!, 2);

    aimSightCutout(camera, 1920, 1080, null);
    expect(sight[3]).toBe(0);
  });

  it('keeps marked materials solid', () => {
    const material = new THREE.MeshToonMaterial();
    const version = material.version;
    keepSolid(material);
    expect(material.defines).toHaveProperty('GG_KEEP_SOLID');
    expect(material.version).toBeGreaterThan(version);
    material.dispose();
  });
});
