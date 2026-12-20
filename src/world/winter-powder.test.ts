import { expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createWinterPowder } from './winter-powder';

function deferredTexture() {
  let resolve!: (texture: THREE.Texture) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<THREE.Texture>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

it('retries a failed winter request after cooldown and restores the shared shader uniforms', async () => {
  const fallback = new THREE.Texture(), texture = new THREE.Texture();
  const first = deferredTexture(), second = deferredTexture();
  let clock = 0;
  const load = vi.fn(() => second.promise).mockReturnValueOnce(first.promise);
  const powder = createWinterPowder(fallback, load, () => clock);
  try {
    powder.update(false);
    expect(load).not.toHaveBeenCalled();
    powder.update(true);
    powder.update(true);
    expect(load).toHaveBeenCalledTimes(1);
    expect(powder.grain.value).toBe(fallback);
    expect(powder.powderReady.value).toBe(0);

    first.reject(new Error('temporary outage'));
    await Promise.resolve();
    clock = 29_999;
    powder.update(true);
    powder.update(false);
    powder.update(true);
    expect(load).toHaveBeenCalledTimes(1);
    expect(powder.powderReady.value).toBe(0);

    clock = 30_000;
    powder.update(false);
    expect(load).toHaveBeenCalledTimes(1);
    powder.update(true);
    powder.update(true);
    expect(load).toHaveBeenCalledTimes(2);
    second.resolve(texture);
    await Promise.resolve();
    expect(powder.grain.value).toBe(texture);
    expect(powder.powderReady.value).toBe(1);
    expect(texture.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(texture.wrapS).toBe(THREE.MirroredRepeatWrapping);
    expect(texture.wrapT).toBe(THREE.MirroredRepeatWrapping);
    expect(texture.anisotropy).toBe(4);

    powder.update(false);
    expect(powder.grain.value).toBe(fallback);
    expect(powder.powderReady.value).toBe(0);
    powder.update(true);
    expect(powder.grain.value).toBe(texture);
    expect(powder.powderReady.value).toBe(1);
    expect(load).toHaveBeenCalledTimes(2);
  } finally { powder.dispose(); fallback.dispose(); }
});

it('retries during continuous winter and restarts the cooldown after another failure', async () => {
  const fallback = new THREE.Texture(), texture = new THREE.Texture();
  let clock = 0;
  const load = vi.fn(async () => texture)
    .mockRejectedValueOnce(new Error('offline'))
    .mockRejectedValueOnce(new Error('still offline'));
  const powder = createWinterPowder(fallback, load, () => clock);
  try {
    powder.update(true);
    await Promise.resolve();
    clock = 30_000;
    powder.update(true);
    await Promise.resolve();
    expect(load).toHaveBeenCalledTimes(2);
    clock = 59_999;
    powder.update(true);
    expect(load).toHaveBeenCalledTimes(2);
    expect(powder.grain.value).toBe(fallback);
    clock = 60_000;
    powder.update(true);
    await Promise.resolve();
    expect(load).toHaveBeenCalledTimes(3);
    expect(powder.grain.value).toBe(texture);
    expect(powder.powderReady.value).toBe(1);
  } finally { powder.dispose(); fallback.dispose(); }
});

it('keeps summer uniforms while a winter request resolves and disposes late textures safely', async () => {
  const fallback = new THREE.Texture(), texture = new THREE.Texture();
  const pending = deferredTexture(), load = vi.fn(() => pending.promise);
  const powder = createWinterPowder(fallback, load);
  const fallbackDispose = vi.fn(), textureDispose = vi.fn();
  fallback.addEventListener('dispose', fallbackDispose);
  texture.addEventListener('dispose', textureDispose);
  powder.update(true);
  powder.update(false);
  pending.resolve(texture);
  await Promise.resolve();
  expect(powder.grain.value).toBe(fallback);
  expect(powder.powderReady.value).toBe(0);
  powder.update(true);
  expect(powder.grain.value).toBe(texture);
  powder.dispose();
  powder.dispose();
  expect(textureDispose).toHaveBeenCalledTimes(1);
  expect(fallbackDispose).not.toHaveBeenCalled();

  const late = deferredTexture(), lateTexture = new THREE.Texture(), lateDispose = vi.fn();
  lateTexture.addEventListener('dispose', lateDispose);
  const second = createWinterPowder(fallback, () => late.promise);
  second.update(true);
  second.dispose();
  late.resolve(lateTexture);
  await Promise.resolve();
  expect(lateDispose).toHaveBeenCalledTimes(1);
  expect(second.grain.value).toBe(fallback);
  expect(second.powderReady.value).toBe(0);
  fallback.dispose();
});
