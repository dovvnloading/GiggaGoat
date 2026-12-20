import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { disposeLoadedModel } from '../world/library-props';
import { publicAssetUrl } from '../world/public-assets';
import type { RescuedRhino } from './RhinoRescue';

/** A little rhino stands this tall next to the big foreman. */
const LITTLE = .46;
const LEAP_SECONDS = .7;

interface Kid { root: THREE.Group; mixer: THREE.AnimationMixer }

/** Draws the small rhinos the goat has let out of the Crane Yard crates.
 * They are small copies of the big rhino foreman: each leaps out of its crate, then hops and
 * wriggles on the spot, facing the goat. The model is fetched the first time one is needed. */
export class RescueRhinos {
  readonly group = new THREE.Group();
  private readonly kids = new Map<number, Kid>();
  private source?: { scene: THREE.Object3D; clip?: THREE.AnimationClip };
  private loading = false;
  private retryAt = 0;
  private disposed = false;

  /** `height` is the big rhino's height in world units. */
  constructor(private readonly height: number) { this.group.name = 'Rescued little rhinos'; }

  private async load(): Promise<void> {
    this.loading = true;
    try {
      const gltf = await new GLTFLoader().loadAsync(publicAssetUrl('assets/characters/guests/port-foreman.glb'));
      if (this.disposed) { disposeLoadedModel(gltf.scene); return; }
      gltf.scene.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return;
        object.castShadow = object.receiveShadow = true;
        // A leaping, scaled skinned mesh leaves its rest-pose bounds.
        object.frustumCulled = false;
      });
      this.source = { scene: gltf.scene, clip: gltf.animations.find(clip => clip.name !== 'Walk') };
    } catch (error) {
      this.retryAt = performance.now() + 5000;
      console.warn('Could not load the little rhinos', error);
    } finally { this.loading = false; }
  }

  private release(kid: Kid): void {
    kid.mixer.stopAllAction();
    kid.root.traverse(object => { if (object instanceof THREE.SkinnedMesh) object.skeleton.dispose(); });
    kid.root.removeFromParent();
  }

  update(rhinos: readonly RescuedRhino[], goat: { x: number; z: number }, time: number, dt: number): void {
    for (const [index, kid] of this.kids) {
      if (rhinos.some(rhino => rhino.index === index)) continue;
      this.release(kid); this.kids.delete(index);
    }
    if (!rhinos.length) return;
    if (!this.source) {
      if (!this.loading && performance.now() >= this.retryAt) void this.load();
      return;
    }
    const tall = this.height * LITTLE;
    for (const rhino of rhinos) {
      let kid = this.kids.get(rhino.index);
      if (!kid) {
        const root = new THREE.Group();
        root.name = 'little-rhino-' + rhino.index;
        const body = cloneSkeleton(this.source.scene);
        root.add(body);
        const mixer = new THREE.AnimationMixer(body);
        if (this.source.clip) {
          const action = mixer.clipAction(this.source.clip).play();
          action.time = (rhino.index * 1.37) % this.source.clip.duration;
        }
        kid = { root, mixer };
        this.kids.set(rhino.index, kid);
        this.group.add(root);
      }
      const age = Math.max(0, time - rhino.freedAt), home = rhino.home;
      // One big leap out of the crate, then happy hops on the spot.
      const lift = age < LEAP_SECONDS ? Math.sin(age / LEAP_SECONDS * Math.PI) * 1.25 * tall :
        Math.abs(Math.sin((age - LEAP_SECONDS) * 5.4 + rhino.index)) * .24 * tall;
      const grow = Math.min(1, age / .28), pop = 1 + .22 * Math.sin(grow * Math.PI);
      kid.root.position.set(home.x, home.y + lift, home.z);
      kid.root.rotation.set(0, Math.atan2(goat.x - home.x, goat.z - home.z), Math.sin(time * 8.5 + rhino.index * 2) * .09);
      kid.root.scale.setScalar(tall * grow * pop);
      kid.mixer.update(dt);
    }
  }

  dispose(): void {
    this.disposed = true;
    for (const kid of this.kids.values()) this.release(kid);
    this.kids.clear();
    if (this.source) disposeLoadedModel(this.source.scene);
    this.source = undefined;
    this.group.removeFromParent();
  }
}
