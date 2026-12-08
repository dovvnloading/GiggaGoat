import { readFile } from 'node:fs/promises';
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { softwareGeometry } from './software-geometry';
import { visibleGeometryParts } from '../world/visible-geometry';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { islandWeather } from '../world/island-weather';
import { SoftwareAtmosphere } from './SoftwareAtmosphere';
import { softwareSea } from './software-sea';
import { SoftwareFrame, pixel } from './SoftwareFrame';
import { SoftwareGameRenderer } from './SoftwareGameRenderer';
import { SoftwareRaster } from './SoftwareRaster';

function imageData(width: number, height: number): ImageData {
  return { width, height, data: new Uint8ClampedArray(width * height * 4) } as ImageData;
}

describe('software 3D rendering', () => {
  it('retains interpolated wearable pigment and lighting across a textured wardrobe triangle', () => {
    const frame = new SoftwareFrame(imageData(32, 32));
    const texel = { width: 1, height: 1, pixels: new Uint8ClampedArray([128, 255, 192, 255]),
      repeatU: false, repeatV: false, flipY: false, vertexTint: true };
    const vertex = (x: number, y: number, tint: number) => ({ x, y, w: 1, u: .5, v: .5, tint });
    frame.triangle(vertex(-1, -1, pixel(255, 0, 0)), vertex(1, -1, pixel(0, 0, 255)),
      vertex(-1, 1, pixel(255, 0, 0)), .01, 0xffffffff, texel, THREE.FrontSide, 1);
    const left = frame.pixels[28 * 32 + 4]!, right = frame.pixels[28 * 32 + 23]!;
    expect(left & 255).toBeGreaterThan(right & 255);
    expect(left & 255).toBeLessThanOrEqual(128);
    expect(right >>> 16 & 255).toBeGreaterThan(left >>> 16 & 255);
    expect(right >>> 8 & 255).toBe(0);
  });
  it('moves an unskinned mesh on screen when its work pose changes', () => {
    let frame!: ImageData;
    const renderer = new SoftwareGameRenderer({} as HTMLCanvasElement, {
      createImageData: imageData, putImageData(image) { frame = image; },
    });
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, .1, 20);
    const quad = new THREE.PlaneGeometry(.48, .48);
    quad.morphTargetsRelative = true;
    quad.morphAttributes.position = [new THREE.Float32BufferAttribute([1,0,0, 1,0,0, 1,0,0, 1,0,0], 3)];
    const material = new THREE.MeshBasicMaterial({ color: 0xff0000 });
    const mesh = new THREE.Mesh(quad, material);
    mesh.position.set(-.5, 0, -2.2);
    scene.add(mesh);
    scene.background = new THREE.Color(0);
    renderer.setClearColor(scene.background);
    const red = (x: number) => frame.data[4 * (32 * 64 + x)]!;
    try {
      renderer.setSize(64, 64, false);
      renderer.render(scene, camera);
      expect(red(17)).toBeGreaterThan(100);
      expect(red(47)).toBe(0);
      mesh.morphTargetInfluences![0] = 1;
      renderer.render(scene, camera);
      expect(red(17)).toBe(0);
      expect(red(47)).toBeGreaterThan(100);
    } finally { quad.dispose(); material.dispose(); renderer.dispose(); }
  });
  it('blends sky colours inside each coarse cloud sample', () => {
    const frame = new SoftwareFrame(imageData(157, 73));
    const camera = new THREE.PerspectiveCamera(58, 157 / 73, .1, 600);
    camera.lookAt(0, .6, -1);
    camera.updateMatrixWorld();
    new SoftwareAtmosphere().sky(frame, camera, islandWeather(130), 0xa4d6ed);
    let blended = 0;
    for (let y = 1; y < 73; y += 3) {
      for (let x = 1; x < 157; x += 5) {
        const i = y * 157 + x;
        if (frame.pixels[i] !== frame.pixels[i - 1] && frame.pixels[i] !== frame.pixels[i - 157]) blended++;
      }
    }
    expect(blended).toBeGreaterThan(20);
  });

  function gradePixel(air: SoftwareAtmosphere, time: number, horizon: number, density: number): number {
    const frame = new SoftwareFrame(imageData(1, 1));
    frame.pixels[0] = pixel(60, 110, 45);
    frame.depth[0] = 1 / 160;
    air.grade(frame, islandWeather(time), horizon, density);
    return frame.pixels[0]!;
  }

  it('refreshes fog density and horizon at unchanged weather time', () => {
    const air = new SoftwareAtmosphere(), time = 100, horizon = 0xa4d6ed;
    const high = gradePixel(air, time, horizon, .0016);
    const low = gradePixel(air, time, horizon, .0032);
    expect(low).not.toBe(high);
    expect(low).toBe(gradePixel(new SoftwareAtmosphere(), time, horizon, .0032));
    const newHorizon = 0xd9a079;
    const changed = gradePixel(air, time, newHorizon, .0032);
    expect(changed).not.toBe(low);
    expect(changed).toBe(gradePixel(new SoftwareAtmosphere(), time, newHorizon, .0032));
  });

  it('throttles advancing weather but refreshes when the scene freezes', () => {
    const air = new SoftwareAtmosphere(), horizon = 0xa4d6ed;
    const initial = gradePixel(air, 100, horizon, .0016);
    expect(gradePixel(air, 100.1, horizon, .0032)).toBe(initial);
    expect(gradePixel(air, 100.1, horizon, .0032))
      .toBe(gradePixel(new SoftwareAtmosphere(), 100.1, horizon, .0032));
  });

  it('invalidates the fog palette immediately for a graphics preset change', () => {
    const air = new SoftwareAtmosphere(), horizon = 0xa4d6ed;
    const initial = gradePixel(air, 100, horizon, .0016);
    air.invalidateGrade();
    const changed = gradePixel(air, 100.1, horizon, .0032);
    expect(changed).not.toBe(initial);
    expect(changed).toBe(gradePixel(new SoftwareAtmosphere(), 100.1, horizon, .0032));
  });

  it('uses tide and shelf depth to shade the sea without rebuilding its mesh', () => {
    const atlas = new THREE.DataTexture(new Float32Array(9).fill(-1), 3, 3, THREE.RedFormat, THREE.FloatType);
    const level = { value: 0 };
    const material = new THREE.ShaderMaterial({ uniforms: {
      uTerrain: { value: atlas }, uLevel: level, uSize: { value: 600 }, uSeaDatum: { value: 0 },
      uShallow: { value: new THREE.Color(0x48c9c9) }, uDeep: { value: new THREE.Color(0x2a8fc0) },
    } });
    const shore = softwareSea(material)!;
    expect(new Set(shore.colours).size).toBeGreaterThan(1);
    level.value = 60;
    const flooded = softwareSea(material)!;
    expect(flooded.geometry).toBe(shore.geometry);
    expect(new Set(flooded.colours)).toEqual(new Set([pixel(42, 143, 192) >>> 0]));
    atlas.dispose();
    material.dispose();
  });

  it('renders High at display resolution and applies a lower preset only once', () => {
    const canvas = { width: 0, height: 0 } as HTMLCanvasElement;
    const renderer = new SoftwareGameRenderer(canvas, { createImageData: imageData, putImageData() {} });
    for (const [w, h] of [[1454, 883], [1024, 576], [540, 360], [1920, 1080]] as const) {
      renderer.setSize(w, h, false);
      expect([canvas.width, canvas.height]).toEqual([w, h]);
    }
    renderer.setPixelRatio(.8);
    renderer.setSize(1280, 720, false);
    expect([canvas.width, canvas.height]).toEqual([1024, 576]);
    renderer.dispose();
  });

  it('draws the terrain horizon beyond the ordinary scenery range', () => {
    const renderer = new SoftwareGameRenderer({} as HTMLCanvasElement, { createImageData: imageData, putImageData() {} });
    const geometry = new THREE.PlaneGeometry(80, 45);
    const material = new THREE.MeshBasicMaterial({ color: 0x719d62 });
    try {
      renderer.setSize(160, 90, false);
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(60, 16 / 9, .1, 2200);
      camera.position.z = 405;
      const slope = new THREE.Mesh(geometry, material);
      scene.add(slope);
      renderer.render(scene, camera);
      expect(renderer.info.render.triangles).toBe(0);
      slope.userData.terrainChunk = true;
      renderer.render(scene, camera);
      expect(renderer.info.render.triangles).toBe(2);
    } finally {
      renderer.dispose();
      geometry.dispose();
      material.dispose();
    }
  });

  it('uses each welded LOD’s own indices after culling part of the source mesh', async () => {
    await MeshoptSimplifier.ready;
    const source = new THREE.SphereGeometry(2, 24, 16).toNonIndexed();
    const count = source.getAttribute('position').count;
    const select = visibleGeometryParts(source, [{ endVertex: count / 2, bounds: 0 }, { endVertex: count, bounds: 1 }]);
    const welded = mergeVertices(source);
    try {
      select(part => part === 1);
      expect(softwareGeometry(source, 'full').corners.length).toBe(count);
      const far = softwareGeometry(welded, 'far');
      expect(far.corners.length).toBeGreaterThan(0);
      expect(Math.max(...far.sources)).toBeLessThan(welded.getAttribute('position').count);
    } finally {
      source.dispose();
      welded.dispose();
    }
  });

  it('keeps the shaft of a tall thin prop connected in its distant mesh', async () => {
    await MeshoptSimplifier.ready;
    const geometry = new THREE.CylinderGeometry(.045, .045, 6, 32, 8);
    const position = geometry.getAttribute('position');
    const data = softwareGeometry(geometry, 'far');
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    let crossingArea = 0;
    for (let k = 0; k < data.corners.length; k += 3) {
      a.fromBufferAttribute(position, data.sources[data.corners[k]!]!);
      b.fromBufferAttribute(position, data.sources[data.corners[k + 1]!]!);
      c.fromBufferAttribute(position, data.sources[data.corners[k + 2]!]!);
      if (Math.min(a.y, b.y, c.y) < .17 && Math.max(a.y, b.y, c.y) > .17) {
        crossingArea += b.sub(a).cross(c.sub(a)).length() / 2;
      }
    }
    expect(crossingArea).toBeGreaterThan(.02);
    geometry.dispose();
  });

  it('interpolates painted ground colours between vertices', () => {
    const frame = new SoftwareFrame(imageData(64, 64));
    const vertex = (x: number, y: number, tint: number) => ({ x, y, w: 1, u: 0, v: 0, tint });
    frame.clear(0, 0);
    frame.triangle(vertex(-1, -1, pixel(30, 160, 45)), vertex(1, -1, pixel(180, 140, 70)),
      vertex(0, 1, pixel(60, 180, 90)), .1, 0, undefined, THREE.DoubleSide, 1);
    expect(new Set(frame.pixels.subarray(48 * 64 + 16, 48 * 64 + 48)).size).toBeGreaterThan(20);
  });

  it('leaves holes in both colour and depth on a faded foreground mesh', () => {
    const frame = new SoftwareFrame(imageData(16, 16));
    const vertex = (x: number, y: number, depth: number) => ({ x: x * depth, y: y * depth, w: depth, u: 0, v: 0 });
    const fill = (depth: number, color: number, opacity = 1) => {
      const a = vertex(-1, -1, depth), b = vertex(1, -1, depth), c = vertex(1, 1, depth), d = vertex(-1, 1, depth);
      frame.triangle(a, b, c, .1, color, undefined, THREE.DoubleSide, 1, opacity);
      frame.triangle(a, c, d, .1, color, undefined, THREE.DoubleSide, 1, opacity);
    };
    frame.clear(0, 0);
    const near = pixel(255, 0, 0) >>> 0, far = pixel(0, 255, 0) >>> 0;
    fill(1, near, .5);
    fill(2, far);
    expect(frame.pixels.filter(color => color === near)).toHaveLength(128);
    expect(frame.pixels.filter(color => color === far)).toHaveLength(128);
  });

  it('blends vertex and material opacity over solid scenery when the software SIMD raster is active', async () => {
    const bytes = await readFile(new URL('./software-raster.wasm', import.meta.url));
    const memory = new WebAssembly.Memory({ initial: 1 });
    const { instance } = await WebAssembly.instantiate(new Uint8Array(bytes), { env: { memory } });
    const raster = new SoftwareRaster(memory, instance.exports.drawBatch as ConstructorParameters<typeof SoftwareRaster>[1],
      instance.exports.projectBatch as ConstructorParameters<typeof SoftwareRaster>[2]);
    vi.stubGlobal('ImageData', class {
      constructor(readonly data: Uint8ClampedArray, readonly width: number, readonly height: number) {}
    });
    let captured!: ImageData;
    const renderer = new SoftwareGameRenderer({} as HTMLCanvasElement, {
      createImageData: imageData, putImageData(image) { captured = image; },
    }, raster);
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, .1, 20);
    const geometry = new THREE.PlaneGeometry(2, 2);
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from(
      { length: 4 }, () => [1, 1, 1, .5]).flat(), 4));
    const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false });
    const wake = new THREE.Mesh(geometry, material);
    wake.position.z = -3;
    scene.background = new THREE.Color(0x0000ff);
    renderer.setClearColor(scene.background);
    scene.add(wake);
    try {
      renderer.setSize(64, 64, false);
      renderer.render(scene, camera);
      const center = (25 * 64 + 30) * 4;
      const [r, g, b] = captured.data.subarray(center, center + 3);
      expect(r).toBeCloseTo(127, -1);
      expect(g).toBeCloseTo(127, -1);
      expect(b).toBe(255);
      geometry.deleteAttribute('color');
      material.vertexColors = false;
      material.opacity = .25;
      const backing = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: 0xff0000 }));
      backing.position.z = -4;
      scene.add(backing); // Collected after the translucent preview in traversal order.
      renderer.render(scene, camera);
      expect([...captured.data.subarray(center, center + 3)]).toEqual([255, 63, 63]);
      backing.material.dispose();
    } finally {
      vi.unstubAllGlobals();
      renderer.dispose();
      geometry.dispose();
      material.dispose();
    }
  });

  it('clips preview wires to the viewport and respects the occupied cell depth', () => {
    const frame = new SoftwareFrame(imageData(24, 16));
    frame.clear(0, 0);
    const a = new THREE.Vector4(-10, 0, 0, 1), b = new THREE.Vector4(10, 0, 0, 1);
    frame.depth[8 * 24 + 10] = 2;
    frame.line(a, b, .1, pixel(0, 255, 0), 1, true, false);
    expect(frame.pixels[8 * 24]! >>> 8 & 255).toBe(255);
    expect(frame.pixels[8 * 24 + 23]! >>> 8 & 255).toBe(255);
    expect(frame.pixels[8 * 24 + 10]! >>> 8 & 255).toBe(0);
    frame.line(a, b, .1, pixel(255, 0, 0), 1, false, false);
    expect(frame.pixels[8 * 24 + 10]! & 255).toBe(255);
    expect(frame.depth[8 * 24 + 10]).toBe(2);
  });

  it('keeps soft procedural sprite alpha in the fallback frame', () => {
    let result!: ImageData;
    const renderer = new SoftwareGameRenderer({} as HTMLCanvasElement, {
      createImageData: imageData, putImageData(image) { result = image; },
    });
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, .1, 20);
    const map = new THREE.DataTexture(new Uint8Array([255, 0, 0, 255, 255, 0, 0, 64]), 2, 1);
    const material = new THREE.SpriteMaterial({ map, depthWrite: false, opacity: .5 });
    const sprite = new THREE.Sprite(material);
    sprite.position.z = -2;
    scene.add(sprite);
    scene.background = new THREE.Color(0x0000ff);
    renderer.setClearColor(scene.background);
    try {
      renderer.setSize(64, 64, false);
      renderer.render(scene, camera);
      const reds = new Set(Array.from(result.data).filter((_, i) => i % 4 === 0));
      const levels = [...reds].sort((a, b) => a - b);
      expect(levels).toHaveLength(3);
      expect(levels[0]).toBe(0);
      expect(Math.abs(levels[1]! - 32)).toBeLessThanOrEqual(1);
      expect(levels[2]).toBe(127);
    } finally { map.dispose(); material.dispose(); renderer.dispose(); }
  });

  it('clips triangles at the camera and resolves crossing surfaces by pixel depth', () => {
    const frame = new SoftwareFrame(imageData(32, 32));
    const vertex = (x: number, y: number, w: number) => ({ x, y, w, u: 0, v: 0 });
    const red = pixel(230, 10, 5), green = pixel(10, 200, 30);
    const foreground = () => frame.triangle(vertex(-.8, -.8, 1), vertex(.8, -.8, 1),
      vertex(0, .9, -.01), .1, red, undefined, THREE.DoubleSide, 1);
    const background = () => frame.triangle(vertex(-2, -2, 2), vertex(2, -2, 2),
      vertex(0, 2, 2), .1, green, undefined, THREE.DoubleSide, 1);
    for (const draws of [[foreground, background], [background, foreground]]) {
      frame.clear(0, 0);
      for (const draw of draws) draw!();
      expect(frame.pixels[16 * 32 + 16]).toBe(red >>> 0);
      expect(frame.pixels).toContain(green >>> 0);
    }
  });

  it('projects instanced scene geometry through the moving game camera', () => {
    const canvas = { width: 0, height: 0 } as HTMLCanvasElement;
    let captured: ImageData;
    const ctx = { createImageData: imageData, putImageData: (image: ImageData) => { captured = image; } };
    const renderer = new SoftwareGameRenderer(canvas, ctx);
    renderer.setSize(96, 64, false);
    const scene = new THREE.Scene();
    const boxes = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 2);
    boxes.setMatrixAt(0, new THREE.Matrix4().makeTranslation(-1, 0, -4));
    boxes.setMatrixAt(1, new THREE.Matrix4().makeTranslation(1, 0, -4));
    boxes.setColorAt(0, new THREE.Color(0xff0000));
    boxes.setColorAt(1, new THREE.Color(0x00ff00));
    scene.add(boxes);
    const camera = new THREE.PerspectiveCamera(55, 1.5, .1, 100);
    renderer.render(scene, camera);
    const first = Uint32Array.from(new Uint32Array(captured!.data.buffer));
    expect(first).toContain(pixel(255, 0, 0) >>> 0);
    expect(first).toContain(pixel(0, 255, 0) >>> 0);
    camera.position.x = .8;
    renderer.render(scene, camera);
    expect(new Uint32Array(captured!.data.buffer)).not.toEqual(first);
    renderer.dispose();
  });

  it('renders weighted bone motion at the same position as the equivalent rigid mesh', () => {
    let captured!: ImageData;
    const renderer = new SoftwareGameRenderer({} as HTMLCanvasElement, {
      createImageData: imageData, putImageData(image) { captured = image; },
    });
    renderer.setSize(96, 64, false);
    const geometry = new THREE.BoxGeometry(), material = new THREE.MeshBasicMaterial({ color: 0xff9944 });
    const count = geometry.getAttribute('position').count;
    const indices = new Uint16Array(count * 4), weights = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      indices[i * 4 + 1] = 1;
      weights[i * 4] = .25; weights[i * 4 + 1] = .75;
    }
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(indices, 4));
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
    const skin = new THREE.SkinnedMesh(geometry, material);
    const root = new THREE.Bone(), child = new THREE.Bone();
    root.add(child); skin.add(root);
    skin.bind(new THREE.Skeleton([root, child]));
    child.position.x = 1;
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 1.5, .1, 100);
    camera.position.z = 4;
    scene.add(skin);
    renderer.render(scene, camera);
    const animated = Uint32Array.from(new Uint32Array(captured.data.buffer));
    const rigid = new THREE.Mesh(geometry, material);
    rigid.position.x = .75;
    scene.remove(skin); scene.add(rigid);
    renderer.render(scene, camera);
    expect(animated).toEqual(new Uint32Array(captured.data.buffer));
    expect(animated).toContain(pixel(255, 153, 68) >>> 0);
    renderer.dispose(); geometry.dispose(); material.dispose();
  });
});
