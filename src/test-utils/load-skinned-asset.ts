import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/** Load the shipping geometry and animation tracks without a browser image decoder. */
export function loadSkinnedAsset(path: string) {
  const loader = new GLTFLoader().register(() => ({ name: 'EXT_texture_webp',
    loadTexture: () => Promise.resolve(new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)),
  }));
  return loader.parseAsync(Uint8Array.from(readFileSync('public/' + path)).buffer, '');
}
