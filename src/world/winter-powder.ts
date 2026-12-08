import * as THREE from 'three';

const RETRY_DELAY_MS = 30_000;

/** The terrain and trail shaders share these stable uniform objects. */
export function createWinterPowder(fallback: THREE.Texture,
  load?: () => Promise<THREE.Texture>, now: () => number = () => performance.now()) {
  const grain = { value: fallback };
  const powderReady = { value: 0 };
  let powder: THREE.Texture | undefined;
  let winter = false, pending = false, disposed = false;
  let retryAfter = -Infinity;

  function selectTexture(): void {
    grain.value = winter && powder ? powder : fallback;
    powderReady.value = winter && powder ? 1 : 0;
  }

  async function request(loader: () => Promise<THREE.Texture>): Promise<void> {
    pending = true;
    try {
      const texture = await loader();
      if (disposed) { texture.dispose(); return; }
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.wrapS = texture.wrapT = THREE.MirroredRepeatWrapping;
      texture.anisotropy = 4;
      powder = texture;
      selectTexture();
    } catch {
      // Keep procedural snow visible and avoid a request on every frame.
      if (!disposed) retryAfter = now() + RETRY_DELAY_MS;
    } finally {
      pending = false;
    }
  }

  return {
    grain,
    powderReady,
    update(active: boolean): void {
      if (disposed) return;
      winter = active;
      selectTexture();
      if (winter && load && !powder && !pending && now() >= retryAfter) void request(load);
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      winter = false;
      selectTexture();
      powder?.dispose();
      powder = undefined;
      // The scene owns the fallback, which is shared with summer terrain.
    },
  };
}
