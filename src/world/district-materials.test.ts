import { afterEach, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { generateIsland } from './island';
import { buildDistrictGround } from './district-ground';
import { districtMaterials, groundLayers } from './district-materials';
import { blendFieldIndex, blendPeriod, blendSize, groundBlendField } from './ground-blend';
import { groundBlock, mipCache, type SoftwareGroundLayers } from '../core/software-ground';
import { SoftwareFrame, pixel, type SoftwareTexture } from '../core/SoftwareFrame';

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it('ships a distinct base, three alternatives and a shoulder for each district', () => {
  const hashes = new Set<string>();
  for (const name of ['hoofington', 'baa-ardwalk', 'crane-yard', 'downtown-bleatsville',
    'mt-gigga', 'whispering-pines', 'the-dam', 'old-lighthouse']) {
    for (const suffix of ['', '-a', '-b', '-c', '-edge']) {
      const file = readFileSync('public/assets/terrain/' + name + suffix + '.webp');
      expect(file.toString('ascii', 8, 12)).toBe('WEBP');
      hashes.add(createHash('sha256').update(file).digest('hex'));
    }
  }
  expect(hashes.size).toBe(40);
});

it('decodes WebGL tiles in the original orientation and releases each bitmap on departure', async () => {
  vi.stubGlobal('document', { createElementNS: () => ({}) });
  const tile = () => new THREE.Texture({ width: 768, height: 768 } as HTMLImageElement);
  vi.spyOn(THREE.TextureLoader.prototype, 'load').mockReturnValue(tile());
  vi.spyOn(THREE.TextureLoader.prototype, 'loadAsync').mockImplementation(async () => tile());
  const bitmaps: Array<{ close: ReturnType<typeof vi.fn> }> = [];
  const decode = vi.fn(async () => {
    const bitmap = { close: vi.fn() };
    bitmaps.push(bitmap);
    return bitmap;
  });
  vi.stubGlobal('createImageBitmap', decode);
  const library = districtMaterials(true), material = new THREE.MeshBasicMaterial();
  try {
    library.applyMap(material, 'the-dam');
    const layers = groundLayers.get(material.map!)!;
    library.distance('the-dam', 20); library.update();
    await vi.waitFor(() => expect(layers.maps).toHaveLength(4));
    expect(decode).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ imageOrientation: 'flipY' }));
    expect(layers.maps!.map(texture => texture.image)).toEqual(bitmaps);
    expect(layers.maps!.every(texture => !texture.flipY)).toBe(true);
    library.distance('the-dam', 160);
    expect(bitmaps.every(bitmap => bitmap.close.mock.calls.length === 1)).toBe(true);
  } finally { library.dispose(); material.dispose(); }
});

it('publishes a complete set together, fades it in, and releases it outside the district', async () => {
  vi.stubGlobal('document', { createElementNS: () => ({}) });
  vi.spyOn(THREE.TextureLoader.prototype, 'load').mockImplementation(() => new THREE.Texture({ width: 1 } as HTMLImageElement));
  const loader = vi.spyOn(THREE.TextureLoader.prototype, 'loadAsync').mockImplementation(async () => new THREE.Texture());
  const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
  const library = districtMaterials(), material = new THREE.MeshBasicMaterial();
  try {
    library.applyMap(material, 'the-dam');
    const layers = groundLayers.get(material.map!)!;
    expect(loader).not.toHaveBeenCalled();
    library.distance('the-dam', 42); library.update();
    expect(layers.maps).toBeUndefined();
    await vi.waitFor(() => expect(layers.maps).toHaveLength(4));
    expect(layers.mix.value).toBe(0);
    expect(loader.mock.calls.map(([url]) => url.split('/').pop())).toEqual(
      ['the-dam-a.webp', 'the-dam-b.webp', 'the-dam-c.webp', 'the-dam-edge.webp']);
    now.mockReturnValue(1620);
    library.distance('the-dam', 42);
    expect(layers.mix.value).toBe(1);
    const disposals = layers.maps!.map(t => vi.spyOn(t, 'dispose'));
    library.distance('the-dam', 180);
    expect(layers.maps).toBeUndefined();
    expect(disposals.every(spy => spy.mock.calls.length === 1)).toBe(true);
  } finally { library.dispose(); }
});

it.each([true, false])('keeps all four layers when a generated swatch loads or falls back (%s)', async (available) => {
  const ctx = { save: vi.fn(), restore: vi.fn(), translate: vi.fn(), scale: vi.fn(), drawImage: vi.fn() };
  const canvas = { width: 1, height: 1, getContext: () => ctx };
  vi.stubGlobal('document', { createElementNS: () => ({}), createElement: () => canvas });
  const tile = (size: number) => new THREE.Texture({ width: size, height: size } as HTMLImageElement);
  vi.spyOn(THREE.TextureLoader.prototype, 'load').mockReturnValue(tile(768));
  const paint = tile(512);
  const loader = vi.spyOn(THREE.TextureLoader.prototype, 'loadAsync').mockImplementation(async (url) => {
    if (url.endsWith('pine-needle-duff.webp')) {
      if (!available) throw new Error('swatch unavailable');
      return paint;
    }
    return tile(768);
  });
  const library = districtMaterials(), material = new THREE.MeshBasicMaterial();
  try {
    library.applyMap(material, 'whispering-pines');
    library.distance('whispering-pines', 40);
    library.update();
    const layers = groundLayers.get(material.map!)!;
    await vi.waitFor(() => expect(layers.maps).toHaveLength(4));
    expect(loader.mock.calls.some(([url]) => url.endsWith('whispering-pines-b.webp'))).toBe(!available);
    if (available) {
      expect(layers.maps?.[1]).toBe(paint);
      expect(paint.image).toBe(canvas);
      expect(canvas.width).toBe(768);
      expect(ctx.drawImage).toHaveBeenCalledTimes(4);
      expect(ctx.scale.mock.calls).toEqual([[1, 1], [-1, 1], [1, -1], [-1, -1]]);
    }
  } finally { library.dispose(); }
});

it('selects all four interiors and tapers into the fifth material at the shoulder', () => {
  const rgba = (n: number) => Uint8ClampedArray.of(n, n, n, 255);
  const surface: SoftwareTexture = { width: 1, height: 1, flipY: false, repeatU: true, repeatV: true,
    pixels: rgba(20), finish: { a: rgba(68), b: rgba(121), c: rgba(165), edge: rgba(225), mix: { value: 1 } } };
  const frame = new SoftwareFrame({ data: new Uint8ClampedArray(36), width: 3, height: 3 } as ImageData);
  function draw(i: number, opacity: number) {
    const u = ((i / 4) % blendSize + .5) * blendPeriod / blendSize;
    const v = (Math.floor(i / (4 * blendSize)) + .5) * blendPeriod / blendSize;
    expect(blendFieldIndex(u - blendPeriod, v + blendPeriod)).toBe(i);
    const point = (x: number, y: number) => ({ x, y, w: 1, u, v, opacity });
    frame.clear(0, 0);
    frame.triangle(point(-1, -1), point(1, -1), point(-1, 1), .1, pixel(255, 255, 255), surface, 2, 1);
    return frame.pixels[6]! & 255;
  }
  for (const [s, t, intensity] of [[0, 0, 20], [255, 0, 68], [0, 255, 121], [255, 255, 165]]) {
    const i = groundBlendField.findIndex((value, k) => k % 4 === 0 && value === s && groundBlendField[k + 1] === t);
    expect(i).toBeGreaterThanOrEqual(0);
    expect(draw(i, 1)).toBe(intensity);
    expect(draw(i, .1)).toBe(27);
  }
});

it('keeps cached colours and verge weights aligned across material repeats and mip levels', () => {
  for (const width of [1, 48, 192]) for (const flip of [true, false]) {
    const fill = (n: number) => new Uint8ClampedArray(width * width * 4).fill(n);
    const base = fill(20);
    const layers: SoftwareGroundLayers = { a: fill(68), b: fill(121), c: fill(165), edge: fill(225), mix: { value: 1 } };
    const cache = mipCache(layers, width);
    for (const tile of [0, 13, 41, 63, 0]) for (let y = 0; y < cache.side; y += 7) {
      const x = (3 * y + 1) % cache.side, v = (y + .5) / cache.side;
      const field = blendFieldIndex((tile & 7) + (x + .5) / cache.side, (tile >>> 3) + (flip ? 1 - v : v));
      const s = groundBlendField[field]! / 255, t = groundBlendField[field+1]! / 255;
      const value = Math.round((20 * (1 - s) + 68 * s) * (1 - t) + (121 * (1 - s) + 165 * s) * t);
      const key = (tile * cache.blocksAcross + (y >> 4)) * cache.blocksAcross + (x >> 4);
      const block = groundBlock(cache, key, layers, base, width, flip, tile, x, y);
      const rgba = block[((y & 15) << 4) | (x & 15)]!;
      expect(rgba & 0xffffff).toBe(value * 0x010101);
      expect(rgba >>> 24).toBe(groundBlendField[field + 2]);
    }
  }
});

it('continues the stone setting bed through the joints on both downtown frontages', () => {
  const island = generateIsland({ seed: 'billy-isle', resolution: 193 });
  const surface = buildDistrictGround(island);
  try {
    const mesh = surface.group.getObjectByName('ground-finish-downtown-bleatsville') as THREE.Mesh;
    surface.group.updateMatrixWorld(true);
    const position = mesh.geometry.getAttribute('position'), colour = mesh.geometry.getAttribute('color');
    const ray = new THREE.Raycaster(), normal = new THREE.Vector3(0, -1, 0), weights = new THREE.Vector3();
    for (const side of [-1, 1]) for (let slab = 0; slab < 14; slab++) {
      ray.set(new THREE.Vector3(mesh.position.x + side * 8.4, 200, mesh.position.z - 34.3 + slab * 5.8), normal);
      const hit = ray.intersectObject(mesh)[0]!;
      const { a, b, c } = hit.face!;
      const triangle = new THREE.Triangle().setFromAttributeAndIndices(position, a, b, c);
      triangle.getBarycoord(mesh.worldToLocal(hit.point), weights);
      const coverage = weights.x * colour.getW(a) + weights.y * colour.getW(b) + weights.z * colour.getW(c);
      expect(coverage).toBeGreaterThan(.72);
    }
  } finally { surface.dispose(); }
});
