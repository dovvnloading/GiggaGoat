import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptSimplifier } from 'meshoptimizer';
import { workshop } from './copper-claw-art';
import { islandGuests, type IslandGuest, type SyncNpcCapsule } from './island-guests';
import { disposeLoadedModel } from './library-props';
import { publicAssetUrl } from './public-assets';
import { terrainSurfaceHeight } from './terrain';
import type { IslandData } from './types';

/** The watercolor faces the painter. Its frame, easel and painted shapes share a single draw. */
function fieldEasel(): THREE.Mesh {
  const kit = workshop(), wood = 0x97592e;
  kit.beam([-.17, 0, -.055], [-.035, .62, .025], .019, .019, wood);
  kit.beam([.17, 0, -.055], [.035, .62, .025], .019, .019, wood);
  kit.beam([0, 0, .20], [0, .57, .025], .022, .022, wood);
  kit.box(0, .332, -.024, .37, .022, .055, 0xa37448);
  kit.box(0, .461, 0, .34, .242, .014, 0xf2e4c9);
  const wash = (points: number[][], z: number, color: number) => {
    const outline = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
    kit.part(new THREE.ShapeGeometry(outline), color, 0, 0, z);
  };
  wash([[-.154,.357],[.154,.357],[.154,.565],[-.154,.565]], -.008, 0xaccdd1);
  wash([[-.154,.357],[.154,.357],[.154,.449],[.05,.452],[-.06,.438],[-.154,.445]], -.009, 0x528b96);
  wash([[-.154,.373],[.07,.430],[-.018,.451],[-.095,.49],[-.154,.487]], -.010, 0x64794e);
  wash([[-.103,.478],[-.069,.473],[-.076,.532],[-.097,.532]], -.011, 0xf2dbb9);
  wash([[-.105,.53],[-.068,.53],[-.086,.549]], -.012, 0xb4533b);
  const easel = kit.finish('Harbor watercolor', new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  // The fox carries its own brush. Its animated tip crosses this face on the downstroke.
  easel.position.set(.097, 0, .226);
  easel.scale.y = .92;
  easel.castShadow = easel.receiveShadow = true;
  return easel;
}

function equipDinnerFork(scene: THREE.Object3D) {
  const wrist = scene.getObjectByName('RightHand');
  if (!wrist) return;
  const kit = workshop();
  kit.cone(0, .077, 0, .005, .0065, .12, 0xb6c5bb, 6);
  kit.box(0, .143, 0, .025, .018, .005, 0xb6c5bb);
  for (const x of [-.009, 0, .009]) kit.box(x, .164, 0, .004, .03, .004, 0xc6d0c8);
  const item = kit.finish('Dinner fork', new THREE.MeshLambertMaterial({ vertexColors: true }));
  item.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), wrist.position.clone().normalize());
  wrist.add(item);
}

interface GuestSurface {
  mesh: THREE.SkinnedMesh;
  close: THREE.BufferGeometry;
  distant: THREE.BufferGeometry;
}

function guestSurface(mesh: THREE.SkinnedMesh): GuestSurface | undefined {
  const close = mesh.geometry;
  if (!MeshoptSimplifier.supported || !close.index) return;
  const position = close.getAttribute('position'), uv = close.getAttribute('uv');
  const joints = close.getAttribute('skinIndex'), weights = close.getAttribute('skinWeight');
  const jointCount = mesh.skeleton.bones.length, stride = 2 + jointCount;
  if (!uv || !joints || !weights || stride > 32) return;
  const positions = new Float32Array(position.count * 3);
  const attributes = new Float32Array(position.count * stride);
  for (let i = 0; i < position.count; i++) {
    positions[i*3] = position.getX(i);
    positions[i*3+1] = position.getY(i);
    positions[i*3+2] = position.getZ(i);
    const base = i*stride;
    attributes[base] = uv.getX(i);
    attributes[base+1] = uv.getY(i);
    // Compare weights on the same joints even when vertices store their slots in different orders.
    for (let j = 0; j < 4; j++) {
      attributes[base+2+joints.getComponent(i, j)]! += weights.getComponent(i, j);
    }
  }
  const importance = [.17, .17, ...new Array<number>(jointCount).fill(.2)];
  const target = Math.max(420, Math.round(close.index.count / 3 * .18)) * 3;
  const [reduced] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(close.index.array),
    positions, 3, attributes, stride, importance, null, target, .035, ['Permissive']);
  if (reduced.length >= close.index.count) return;
  const distant = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(close.attributes)) distant.setAttribute(name, attribute);
  distant.setIndex(new THREE.BufferAttribute(reduced, 1));
  distant.boundingBox = close.boundingBox;
  distant.boundingSphere = close.boundingSphere;
  return { mesh, close, distant };
}

interface Performance {
  mixer: THREE.AnimationMixer;
  rest: THREE.AnimationAction;
  walk?: THREE.AnimationAction;
  stride: number;
  surfaces: GuestSurface[];
}
interface Actor {
  guest: IslandGuest;
  root: THREE.Group;
  sphere: THREE.Sphere;
  phase: number;
  distance: number;
  pace: number;
  weight: number;
  performance?: Performance;
  loading: boolean;
  attempts: number;
  retryAt: number;
}

function contactShadows(count: number) {
  const side = 40, rgba = new Uint8Array(side * side * 4);
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const r = Math.hypot((x+.5)/side*2-1, (y+.5)/side*2-1);
    const opacity = .36 * (1 - THREE.MathUtils.smoothstep(r, .12, 1));
    rgba.set([43, 35, 34, Math.round(255 * opacity)], (y*side+x)*4);
  }
  const map = new THREE.DataTexture(rgba, side, side);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;
  const batch = new THREE.InstancedMesh(new THREE.PlaneGeometry().rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true,
      polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), count);
  batch.name = 'Guest foot shadows';
  batch.frustumCulled = false;
  batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  batch.count = 0;
  return batch;
}

export function buildIslandGuests(island: IslandData, pavedHeight: (x: number, z: number) => number,
  illuminate: (root: THREE.Object3D) => void) {
  const group = new THREE.Group();
  group.name = 'Island guests';
  const loader = new GLTFLoader();
  const actors: Actor[] = islandGuests(island, pavedHeight).map((guest, i) => {
    const root = new THREE.Group();
    root.name = guest.id;
    root.userData = { role: guest.role, location: guest.location };
    root.position.copy(guest.position);
    root.rotation.y = guest.yaw;
    root.scale.setScalar(guest.height);
    root.visible = false;
    group.add(root);
    const distance = guest.walkTo ?
      Math.hypot(guest.walkTo.x - guest.position.x, guest.walkTo.z - guest.position.z) : 0;
    return { guest, root, phase: i * 2.731, distance, pace: 0, weight: 0, loading: false,
      attempts: 0, retryAt: 0, sphere: new THREE.Sphere(new THREE.Vector3(), guest.height * .85) };
  });
  const shadows = contactShadows(actors.length);
  const root = new THREE.Group();
  root.add(group, shadows);
  let elapsed = 0, water = island.seaLevel, pending = 0, disposed = false, shadowChanged = false;
  const floor = (x: number, z: number) => Math.max(terrainSurfaceHeight(island, x, z), pavedHeight(x, z));
  const shadowPose = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0);
  const slope = new THREE.Vector3(), tilt = new THREE.Quaternion();

  function placeShadow(a: Actor) {
    const { x, y, z } = a.root.position, h = a.guest.height, step = .14 * h;
    shadowPose.position.set(x, y + h * .012, z);
    shadowPose.rotation.set(0, a.root.rotation.y, 0);
    if (a.guest.location !== 'The Copper Claw') {
      slope.set(floor(x-step,z)-floor(x+step,z), 2*step, floor(x,z-step)-floor(x,z+step)).normalize();
      shadowPose.quaternion.premultiply(tilt.setFromUnitVectors(up, slope));
    }
    shadowPose.scale.set(.67*h, 1, .45*h);
    shadowPose.updateMatrix();
    shadows.setMatrixAt(shadows.count++, shadowPose.matrix);
  }

  function move(a: Actor) {
    const end = a.guest.walkTo;
    if (!end || !a.distance) return;
    const start = a.guest.position, height = a.guest.height;
    const movingTime = a.distance / (height * (a.guest.id === 'seafront-jogger' ? .88 : .49));
    const pause = 2.2 + a.phase % 2.1;
    const leg = movingTime + pause;
    const clock = (elapsed + a.phase) % (2 * leg);
    const back = clock >= leg, t = clock % leg;
    const u = Math.min(t / movingTime, 1);
    // Ease only at the ends so most of the stride runs at a steady speed.
    const ease = .12, r = u < ease ? u*u/(2*ease) : u > 1-ease ?
      1-ease - (1-u)*(1-u)/(2*ease) : u - ease/2;
    const progress = r / (1-ease);
    const blend = back ? 1-progress : progress;
    const x = THREE.MathUtils.lerp(start.x, end.x, blend), z = THREE.MathUtils.lerp(start.z, end.z, blend);
    a.root.position.set(x, floor(x, z), z);
    const turn = THREE.MathUtils.smoothstep((t-movingTime)/pause, .23, .88);
    a.root.rotation.y = a.guest.yaw + (Number(back) + turn) * Math.PI;
    a.pace = a.distance * (Number(back) + progress) / height;
    a.weight = Math.min(1, u/ease, (1-u)/ease);
  }

  function pose(a: Actor) {
    const perf = a.performance;
    if (!perf) return;
    perf.rest.time = (elapsed + a.phase) % perf.rest.getClip().duration;
    perf.rest.setEffectiveWeight(1 - a.weight);
    if (perf.walk) {
      perf.walk.setEffectiveWeight(a.weight);
      perf.walk.time = ((a.pace / perf.stride) % 1) * perf.walk.getClip().duration;
    }
    perf.mixer.update(0);
  }

  function release(root: THREE.Object3D) {
    root.traverse(o => { if (o instanceof THREE.SkinnedMesh) o.skeleton.dispose(); });
    disposeLoadedModel(root);
  }

  async function load(a: Actor) {
    a.loading = true;
    pending++;
    try {
      const gltf = await loader.loadAsync(publicAssetUrl('assets/characters/guests/' + a.guest.id + '.glb'));
      if (MeshoptSimplifier.supported) await MeshoptSimplifier.ready;
      if (disposed) { release(gltf.scene); return; }
      const mixer = new THREE.AnimationMixer(gltf.scene);
      const rest = gltf.animations.find(clip => clip.name !== 'Walk')!;
      const walk = THREE.AnimationClip.findByName(gltf.animations, 'Walk');
      const stride: number = gltf.parser.json.asset.extras.stride ?? 1;
      const surfaces: GuestSurface[] = [];
      a.performance = { mixer, rest: mixer.clipAction(rest).play(), walk: walk ? mixer.clipAction(walk).play() : undefined, stride, surfaces };
      gltf.scene.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return;
        if (object instanceof THREE.SkinnedMesh) {
          const surface = guestSurface(object);
          if (surface) surfaces.push(surface);
        }
        object.castShadow = object.receiveShadow = true;
        // The actor sphere includes hats, the seated pose, and both extremes of the walk.
        object.frustumCulled = false;
      });
      if (a.guest.id === 'pier-painter') {
        gltf.scene.add(fieldEasel());
      } else if (a.guest.id === 'striped-deckhand' || a.guest.id === 'ferry-passenger') {
        equipDinnerFork(gltf.scene);
      }
      illuminate(gltf.scene);
      a.root.add(gltf.scene);
      pose(a);
      shadowChanged = true;
    } catch (error) {
      a.attempts++;
      a.retryAt = performance.now() + Math.min(60000, 3000 * 2 ** (a.attempts - 1));
      if (!disposed && a.attempts === 1) console.warn('Could not load island guest', a.guest.id, error);
    } finally {
      pending--;
      a.loading = false;
    }
  }

  return {
    group: root,
    update(time: number, tide: number, sync?: SyncNpcCapsule) {
      elapsed = time;
      water = tide;
      for (const a of actors) {
        move(a);
        const { id, height, seatedHeight } = a.guest;
        sync?.(id, a.root.position, seatedHeight ?? height, height * .21,
          water < a.root.position.y + .12 * height);
        if (a.root.visible) pose(a);
      }
    },
    updateCulling(eye: THREE.Vector3, frustum: THREE.Frustum) {
      let changed = shadowChanged;
      shadowChanged = false;
      const candidates: Actor[] = [];
      const radius = island.size * .135;
      shadows.count = 0;
      for (const a of actors) {
        a.sphere.center.copy(a.root.position);
        a.sphere.center.y += a.guest.height * .47;
        const d2 = eye.distanceToSquared(a.sphere.center);
        const visible = d2 < radius*radius && water < a.root.position.y + .12*a.guest.height &&
          frustum.intersectsSphere(a.sphere);
        if (visible !== a.root.visible && a.performance) {
          changed = true;
          if (visible) pose(a);
        }
        a.root.visible = visible;
        if (visible && a.performance) for (const surface of a.performance.surfaces) {
          const geometry = d2 > (a.guest.height * 15) ** 2 ? surface.distant : surface.close;
          if (surface.mesh.geometry !== geometry) {
            surface.mesh.geometry = geometry;
            changed = true;
          }
        }
        if (visible && a.performance && !a.guest.seated) placeShadow(a);
        if (visible && !a.performance && !a.loading && typeof document !== 'undefined' &&
          performance.now() >= a.retryAt) candidates.push(a);
      }
      shadows.visible = shadows.count > 0;
      if (shadows.visible) shadows.instanceMatrix.needsUpdate = true;
      candidates.sort((a, b) => eye.distanceToSquared(a.sphere.center) - eye.distanceToSquared(b.sphere.center));
      for (const candidate of candidates) {
        if (pending >= 3) break;
        void load(candidate);
      }
      return changed;
    },
    dispose() {
      disposed = true;
      for (const a of actors) if (a.performance) {
        a.performance.mixer.stopAllAction();
        for (const surface of a.performance.surfaces) {
          surface.mesh.geometry = surface.close;
          surface.distant.dispose();
        }
      }
      shadows.dispose();
      release(root);
      root.removeFromParent();
      root.clear();
    },
  };
}
