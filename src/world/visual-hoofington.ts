import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { IslandData, PropDescriptor, PropKind, Vec3 } from './types';
import { gridSample } from './terrain';
import { hoofingtonFieldStacks } from './hoofington-entrances';
import { roundOakArtCenterY, treeArtCenterY } from './visual-tree-grounding';
import { decorativeTreeSeat } from './tree-paving';
import { smoothstep } from './random';
import { publicAssetUrl } from './public-assets';
import { fitLibraryModel, isAuthoredLibraryAsset, libraryPlacementBounds } from './library-fit';
import { createDistrictLod, skylineGeometry, type BakedPlacement, type DistrictLod } from './district-lod';
import { WORLD_LOD, simplifiedWorldGeometry } from './lod';
import { downtownFinish } from './material-detail';
import { BUILDING_RAMP } from './visual-props';
import { shopDisplay } from './shop-displays';
import { villageTrim } from './village-trim';
import { fitWindowJoinery } from './window-joinery';
import { shadeRelief } from './painted-relief';
import { paintHoofingtonFacades } from './surface-paint';
import { winterSurface } from './winter-surfaces';

/**
 * CC0 authored models are resolved by publicAssetUrl, including World Lab.
 * The Baa-ardwalk trampoline is shared with the farm play pad.
 */
export const HOOFINGTON_MODELS = {
  // One building family (Kenney suburban), recoloured per part in Blender
  // from the Hoofington painting. See docs/art/WORLD_ART_PLAN.md.
  pinkHome: 'assets/library/custom/hoofington-houses/house-f-pink.glb',
  creamHome: 'assets/library/custom/hoofington-houses/house-t-cream.glb',
  yellowHome: 'assets/library/custom/hoofington-houses/house-e-yellow.glb',
  farmhouse: 'assets/library/custom/hoofington-houses/house-c-white.glb',
  cottage: 'assets/library/custom/hoofington-houses/house-r-sky.glb',
  barn: 'assets/library/polypizza/barn/barn_A6UkPq33aZ.glb',
  silo: 'assets/library/custom/hoofington-props/climbable-silo.glb',
  windmill: 'assets/library/custom/hoofington-props/windmill.glb',
  fence: 'assets/library/custom/hoofington-props/picket-fence.glb',
  mailbox: 'assets/library/custom/hoofington-props/mailbox.glb',
  bench: 'assets/library/custom/town/park-bench.glb',
  gnome: 'assets/library/custom/town/gnome.glb',
  playPad: 'assets/library/custom/baaardwalk/trampoline.glb',
  lamp: 'assets/library/usdcraft/street-lamp-lantern.glb',
  planter: 'assets/library/custom/town/planter.glb',
  flowerPink: 'assets/library/custom/hoofington-props/flowers-pink.glb',
  flowerPurple: 'assets/library/custom/hoofington-props/flowers-purple.glb',
  flowerSunny: 'assets/library/custom/hoofington-props/flowers-sunny.glb',
  bushA: 'assets/library/custom/hoofington-props/bush-round-a.glb',
  bushB: 'assets/library/custom/hoofington-props/bush-round-b.glb',
  oakA: 'assets/library/custom/hoofington-props/tree-round-a.glb',
  oakB: 'assets/library/custom/hoofington-props/tree-round-b.glb',
  oakC: 'assets/library/custom/hoofington-props/tree-round-c.glb',
  pine: 'assets/library/kenney/nature-kit/tree_pineTallA.glb',
  hay: 'assets/library/custom/hoofington-props/hay-bale.glb',
} as const;
export type HoofModel = keyof typeof HOOFINGTON_MODELS;

const FLOWER_VARIANTS = ['flowerPink', 'flowerPurple', 'flowerSunny'] as const;
const BUSH_VARIANTS = ['bushA', 'bushB'] as const;
const OAK_VARIANTS = ['oakA', 'oakB', 'oakC'] as const;

// Blender already authored these colours. Guard the generic baker against
// accidental wall/roof overrides even if a caller supplies legacy paint.
const UNPAINTED_HOOF_MODELS = new Set<string>([
  'barn', 'silo', 'windmill', 'fence', 'mailbox',
  'bench', 'gnome', 'planter', 'playPad', 'hay', 'lights',
  ...FLOWER_VARIANTS, ...BUSH_VARIANTS, ...OAK_VARIANTS,
]);

export interface HoofPlacement<Model extends string = HoofModel> {
  model: Model;
  position: Vec3;
  size: Vec3;
  yaw: number;
  /** Selects the active shop interior when one shell serves multiple addresses. */
  storefront?: string;
  /** Original metre dimensions for fitting the counter before scaling the whole shop. */
  storefrontSize?: Vec3;
  /** Wall and trim swatches for a repainted commercial shell. */
  upperPaint?: readonly [wall: number, trim: number];
  /** Optional legacy overrides; Blender-painted Hoofington props never use these. */
  wall?: number;
  roof?: number;
  /** Optional visual soil fit, separate from the source collider position. */
  treeCenterY?: number;
  /** Original descriptor/collider is retained; only its old art is hidden. */
  source?: PropDescriptor;
}

/** GLTFLoader attaches a multi-material node's extras to its parent group. */
export function matchesStorefront(node: THREE.Object3D, title?: string): boolean {
  const use = node.userData.storefrontUse ?? node.parent?.userData.storefrontUse;
  return use === undefined || use === (title ?? 'residence');
}

export interface HoofingtonVisuals {
  group: THREE.Group;
  /** The old whole-kind draws are suppressed even when culling is updated. */
  isFallbackHidden(mesh: THREE.InstancedMesh): boolean;
  consumeShadowChange(): boolean;
  updateCulling(position: THREE.Vector3, frustum: THREE.Frustum, sightseeing?: boolean, detailScale?: number, nearBoost?: number): boolean;
  dispose(): void;
}

/** A deterministic village art plan that does not touch RNG or physics. */
export function makeHoofingtonPlacements(island: IslandData): HoofPlacement[] {
  const farm = island.pois.find(p => p.id === 'hoofington')!.center;
  const scale = island.size / 600;
  const plan: HoofPlacement[] = [];
  const seatTree = decorativeTreeSeat(island);
  let flowerIndex = 0, bushIndex = 0, oakIndex = 0;
  const treeCenterY = (model: HoofModel, position: Vec3, size: Vec3): number | undefined => {
    // The native pine uses a uniform fit with its full floor at -0.50.
    if (model === 'pine') return treeArtCenterY(island, position, size.y, -.50);
    if (OAK_VARIANTS.some(variant => variant === model)) return roundOakArtCenterY(island, position, size);
    return undefined;
  };


  const HOUSE_PAINTS = ['creamHome', 'pinkHome', 'yellowHome'] as const;
  const houses: { x: number; z: number; model: HoofModel }[] = island.props
    .filter(p => p.kind === 'house' && p.homeStyle)
    .map(p => ({ x: p.transform.position.x, z: p.transform.position.z, model: p.homeStyle! }));
  for (const prop of island.props) {
    if ((prop.poiId ?? prop.streetDistrict) !== 'hoofington' || prop.kind === 'hay-bale') continue;
    const dx = (prop.transform.position.x - farm.x) / scale;
    const dz = (prop.transform.position.z - farm.z) / scale;
    let model: HoofModel | null = null;
    switch (prop.kind) {
      // Houses are pre-painted per part (walls, roof, trim, glass, door,
      // shutters, window boxes) in their GLBs; never repaint them here.
      case 'house':
        if (prop.homeStyle) model = prop.homeStyle;
        else {
          if (dx < 0 && dz > 0) model = 'pinkHome';
          else if (dx > 0 && dz > 0) model = 'creamHome';
          else if (dx > 0) model = 'yellowHome';
          else model = 'farmhouse';
          // A quadrant paints all its authored houses alike; vary a painted home
          // whose neighbour already wears the same model and colours.
          const { x, z } = prop.transform.position;
          const near = new Set(houses.filter(h => Math.hypot(h.x - x, h.z - z) < 24 * scale).map(h => h.model));
          if (near.has(model) && (HOUSE_PAINTS as readonly HoofModel[]).includes(model))
            model = HOUSE_PAINTS.find(paint => !near.has(paint)) ?? model;
          houses.push({ x, z, model });
        }
        break;
      case 'cottage': model = 'cottage'; break;
      case 'barn': model = 'barn'; break;
      case 'silo': model = 'silo'; break;
      case 'windmill': model = 'windmill'; break;
      case 'fence': model = 'fence'; break;
      case 'mailbox': model = 'mailbox'; break;
      case 'bench': model = 'bench'; break;
      case 'gnome': model = 'gnome'; break;
      case 'trampoline': model = 'playPad'; break;
      case 'lamp': model = 'lamp'; break;
      case 'planter': model = 'planter'; break;
      case 'flower': model = FLOWER_VARIANTS[flowerIndex++ % FLOWER_VARIANTS.length]!; break;
      case 'bush': model = BUSH_VARIANTS[bushIndex++ % BUSH_VARIANTS.length]!; break;
      case 'tree-oak': model = OAK_VARIANTS[oakIndex++ % OAK_VARIANTS.length]!; break;
      case 'tree-pine': model = 'pine'; break;
      default: break;
    }
    if (model) plan.push({
      model, source: prop, position: prop.transform.position,
      treeCenterY: treeCenterY(model, prop.transform.position, prop.size),
      size: prop.size,
      // The blue cottage's low door is on the model's -Z side.
      yaw: prop.transform.rotationY + (prop.kind === 'bench' || model === 'cottage' ? Math.PI : 0),
    });
  }

  function scatter(model: HoofModel, dx: number, dz: number,
    width: number, height: number, depth: number,
    yaw = 0): void {
    const origin = { x: farm.x + dx * scale, z: farm.z + dz * scale };
    const seat = OAK_VARIANTS.some(variant => variant === model)
      ? seatTree(origin, width * scale, depth * scale, yaw) : origin;
    if (!seat) return;
    const { x, z } = seat;
    const h = height * scale;
    const position = { x, y: gridSample(island, x, z) + h / 2, z };
    const size = { x: width * scale, y: h, z: depth * scale };
    plan.push({
      model, position, size, yaw, treeCenterY: treeCenterY(model, position, size),
    });
  }

  // The painting reads from +Z along the street toward the mountain:
  // large shady trees at the edges, flowers against front windows,
  // and hay behind the white fence.
  scatter(OAK_VARIANTS[oakIndex++ % OAK_VARIANTS.length]!, -52, 35, 12, 17, 12);
  scatter(OAK_VARIANTS[oakIndex++ % OAK_VARIANTS.length]!, 53, -10, 12, 18, 12);
  scatter(OAK_VARIANTS[oakIndex++ % OAK_VARIANTS.length]!, 49, 42, 11, 15, 11);
  scatter(BUSH_VARIANTS[bushIndex++ % BUSH_VARIANTS.length]!, -16, 30, 3, 2, 3);
  scatter(BUSH_VARIANTS[bushIndex++ % BUSH_VARIANTS.length]!, 15.45, 30, 3, 2, 3);
  for (const side of [-1, 1]) {
    for (const dz of [7.9, 23.8]) {
      scatter('planter', side * 16 + (side < 0 && dz === 7.9 ? 1.4 : 0),
        dz, 1.5, 0.85, 1.05, Math.PI / 2);
      for (const colorOffset of [-0.48, 0.48]) {
        // The west garden borders, not the pink house's collider, own this bed.
        const flowerX = side * 15.3 + colorOffset +
          (side < 0 && dz === 7.9 ? 0.85 : 0);
        scatter(FLOWER_VARIANTS[flowerIndex++ % FLOWER_VARIANTS.length]!,
          flowerX, dz, 0.65, 0.72, 0.65);
      }
    }
  }
  for (const stack of hoofingtonFieldStacks(island)) plan.push({ model: 'hay', ...stack });
  return plan;
}

type ModelScene = THREE.Group;
interface PixelMap { data: Uint8ClampedArray; width: number; height: number }
const white = new THREE.Color(0xffffff);
const texel = new THREE.Color();
const sampleUv = new THREE.Vector2();

type FacadeSource = 'house' | 'barn' | 'windmill' | 'silo' | 'downtown' | 'downtown-brick';
function facadeSource(path: string): FacadeSource | null {
  if (path.startsWith('assets/library/custom/hoofington-houses/')) return 'house';
  if (path.endsWith('/water-tower-timber.glb')) return 'downtown';
  if (path === HOOFINGTON_MODELS.barn) return 'barn';
  if (path === HOOFINGTON_MODELS.windmill) return 'windmill';
  if (path === HOOFINGTON_MODELS.silo) return 'silo';
  if (path.endsWith('/downtown-shops/shop-m-pink.glb')) return 'downtown-brick';
  if (path.startsWith('assets/library/custom/downtown-shops/') ||
      path === 'assets/library/custom/town/downtown-tower.glb') return 'downtown';
  return null;
}

/** Only the sourced exterior shells of these existing models receive detail. */
function facadeStyle(source: FacadeSource, mesh: string, material: string): number {
  if (source === 'downtown' || source === 'downtown-brick')
    return downtownFinish(mesh, material, source === 'downtown-brick');
  if (source === 'house') return mesh.startsWith('building-type-') && material.endsWith('_paint') ? 1 : 0;
  if (source === 'barn') return material === 'Diffuse_color' ? 2 : 0;
  if (source === 'windmill') {
    return mesh.startsWith('TowerWindmill_Cylinder') && /^(?:Dark)?Grey$/.test(material) ? 3 : 0;
  }
  return /^(?:Light|Dark)Red$/.test(material) ? 3 : 0;
}

/**
 * Bake all GLB submeshes, material colours and sampled atlas texels into the
 * same position/normal/vertex-colour layout. One merged draw replaces several
 * procedural kind draws; no separate draw is created per source material.
 * Textured roofs/windows keep their broad colours without needing N materials.
 */
export function bakeLibraryGeometry<Model extends string>(
  placements: readonly HoofPlacement<Model>[],
  models: ReadonlyMap<Model, ModelScene>,
  onPlacement?: (placement: HoofPlacement<Model>, start: number, count: number) => void,
  modelPaths?: Readonly<Partial<Record<Model, string>>>,
  markWindowGlass = false,
): THREE.BufferGeometry | null {
  const windowGlass: number[] = [];
  const shells: [number, number, number][] = [];
  const coordinates: number[] = [], colours: number[] = [];
  const pathFor = (model: Model): string => modelPaths?.[model] ??
    HOOFINGTON_MODELS[model as HoofModel] ?? '';
  const facade: number[] | null = placements.some(placement =>
    facadeSource(pathFor(placement.model))) ? [] : null;
  const imageCache = new WeakMap<THREE.Texture, PixelMap | null>();
  const vertex = new THREE.Vector3();
  const tint = new THREE.Color();
  const body = new THREE.Color(), roof = new THREE.Color();
  const quat = new THREE.Quaternion(), local = new THREE.Vector3();

  function pixels(map: THREE.Texture): PixelMap | null {
    if (imageCache.has(map)) return imageCache.get(map)!;
    let result: PixelMap | null = null;
    if (typeof document !== 'undefined') {
      try {
        const image = map.image as CanvasImageSource & { width?: number; height?: number };
        if (image && image.width && image.height) {
          const canvas = document.createElement('canvas');
          canvas.width = Math.min(512, image.width);
          canvas.height = Math.min(512, image.height);
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
            result = { data: ctx.getImageData(0, 0, canvas.width, canvas.height).data,
              width: canvas.width, height: canvas.height };
          }
        }
      } catch { /* Cross-origin or unsupported texture: retain vertex/material paint. */ }
    }
    imageCache.set(map, result);
    return result;
  }

  for (const placement of placements) {
    const start = coordinates.length / 3;
    const root = models.get(placement.model);
    if (!root) continue;
    root.updateMatrixWorld(true);
    const bounds = libraryPlacementBounds(root);
    if (bounds.isEmpty()) continue;
    const span = bounds.getSize(new THREE.Vector3());
    if (Math.min(span.x, span.y, span.z) <= 0.00001) continue;
    const drawY = placement.treeCenterY ?? placement.position.y;
    const path = pathFor(placement.model);
    const surface = facadeSource(path);
    const authored = isAuthoredLibraryAsset(path);
    const paintedVillageHouse = path.startsWith('assets/library/custom/hoofington-houses/');
    const fit = fitLibraryModel(span,
      new THREE.Vector3(placement.size.x, placement.size.y, placement.size.z), path);
    const centre = bounds.getCenter(new THREE.Vector3());
    const modelHeight = authored ? placement.size.y * 0.98 : span.y * fit.scale.y;
    // Only the legacy alpha-cutout pine needs height-based paint. The new
    // round trees, bushes and flower clumps retain their authored materials.
    const foliageModel = placement.model === 'pine';
    const allowPaint = !UNPAINTED_HOOF_MODELS.has(placement.model);
    const wallColor = !allowPaint || placement.wall === undefined
      ? null : body.setHex(placement.wall).clone();
    const roofColor = !allowPaint || placement.roof === undefined
      ? null : roof.setHex(placement.roof).clone();
    const upperPaint = placement.upperPaint?.map(colour => new THREE.Color(colour));
    const roll = placement.model === 'fence' ? placement.source?.transform.rotationZ ?? 0 : 0;
    quat.setFromEuler(new THREE.Euler(0, placement.yaw + fit.yaw, roll, 'YXZ'));
    root.traverse(object => {
      if (!(object instanceof THREE.Mesh) || !matchesStorefront(object, placement.storefront)) return;
      const mesh = object;
      const plasterShell = paintedVillageHouse && mesh.name.startsWith('building-type-');
      const positions = mesh.geometry.getAttribute('position');
      if (!positions || positions.itemSize < 3) return;
      const indices = mesh.geometry.index;
      const uvs = mesh.geometry.getAttribute('uv');
      const painted = mesh.geometry.getAttribute('color');
      const groups = mesh.geometry.groups;
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const facadeStyles = surface
        ? materials.map(material => facadeStyle(surface, mesh.name, material.name)) : null;
      let groupIndex = 0;
      const count = indices ? indices.count : positions.count;
      // GLTF primitives are triangles. Trim an incomplete primitive safely.
      for (let k = 0; k + 2 < count; k += 3) {
        for (let corner = 0; corner < 3; corner++) {
          const order = k + corner;
          while (groupIndex < groups.length - 1 &&
            order >= groups[groupIndex]!.start + groups[groupIndex]!.count) groupIndex++;
          const materialIndex = groups[groupIndex]?.materialIndex ?? 0;
          const material = materials[materialIndex] ?? materials[0]!;
          const idx = indices ? indices.getX(order) : order;
          // Both authored building atlases reserve this swatch for window panes.
          if (markWindowGlass) {
            const u = uvs?.getX(idx) ?? 0, v = uvs?.getY(idx) ?? 0;
            const atlas = material.name.endsWith('_paint') && u > .69 && u < .75 && v > .24 && v < .49;
            const joinery = /^(?:Paint_709097|Paint_77929b|Paint_91a5a7|glass)$/.test(material.name);
            windowGlass.push(Number(atlas || joinery));
          }
          vertex.fromBufferAttribute(positions as THREE.BufferAttribute, idx);
          if (mesh instanceof THREE.SkinnedMesh) mesh.applyBoneTransform(idx, vertex);
          vertex.applyMatrix4(mesh.matrixWorld);
          const height = (vertex.y - bounds.min.y) / span.y;
          const normalizedX = (vertex.x - bounds.min.x) / span.x - 0.5;
          const normalizedZ = (vertex.z - bounds.min.z) / span.z - 0.5;
          if (authored) {
            // Preserve the anchor frame's existing axis-by-axis fit.
            local.set(normalizedX * placement.size.x * 0.96,
              (height - 0.5) * placement.size.y * 0.98,
              normalizedZ * placement.size.z * 0.96);
          } else {
            // Native X/Z centre and source floor become box centre and floor.
            local.set((vertex.x - centre.x) * fit.scale.x,
              (vertex.y - bounds.min.y) * fit.scale.y - placement.size.y / 2,
              (vertex.z - centre.z) * fit.scale.z);
          }
          facade?.push(local.x, height * modelHeight, local.z, facadeStyles?.[materialIndex] ?? 0);
          local.applyQuaternion(quat);
          coordinates.push(placement.position.x + local.x,
            drawY + local.y, placement.position.z + local.z);

          const base = (material as THREE.MeshStandardMaterial).color;
          tint.copy(base instanceof THREE.Color ? base : white);
          if (painted && painted.itemSize >= 3) {
            tint.r *= painted.getX(idx);
            tint.g *= painted.getY(idx);
            tint.b *= painted.getZ(idx);
          }
          const map = (material as THREE.MeshStandardMaterial).map;
          if (!foliageModel && map && uvs && uvs.itemSize >= 2) {
            const data = pixels(map);
            if (data) {
              sampleUv.set(uvs.getX(idx), uvs.getY(idx));
              map.transformUv(sampleUv);
              // Sample the nearest texel centre to avoid adjacent palette swatches.
              const x = Math.min(data.width - 1,
                Math.max(0, Math.floor(sampleUv.x * data.width)));
              // GLTFLoader textures have flipY=false: transformed v is top-down.
              const v = map.flipY ? 1 - sampleUv.y : sampleUv.y;
              const y = Math.min(data.height - 1,
                Math.max(0, Math.floor(v * data.height)));
              const index = (y * data.width + x) * 4;
              // Transparent atlas padding is black; it is not surface paint.
              if (data.data[index + 3]! > 24) {
                texel.setRGB(data.data[index]! / 255,
                  data.data[index + 1]! / 255, data.data[index + 2]! / 255,
                  THREE.SRGBColorSpace);
                tint.multiply(texel);
              }
            }
            // Only these two columns of the commercial kit palette contain painted masonry.
            // The ivory column holds trim. Blue glass, joinery and shop displays keep their paint.
            if (upperPaint && material.name.endsWith('_paint')) {
              const u = uvs.getX(idx), v = uvs.getY(idx);
              if (v >= .50 && v <= .75) {
                const wall = Math.abs(u - .21875) < .001 || Math.abs(u - .46875) < .001;
                const swatch = wall ? upperPaint[0] : Math.abs(u - .09375) < .001 ? upperPaint[1] : undefined;
                if (swatch) {
                  const shade = .24 + .76 * Math.max(tint.r, tint.g, tint.b);
                  tint.copy(swatch).multiplyScalar(shade);
                }
              }
            }
          }
          const hint = (mesh.name + ' ' + material.name).toLowerCase();
          if (placement.model === 'pine') {
            tint.setHex(height > 0.23 ? 0x478f62 : 0x8d694b);
          } else if (placement.model === 'planter' && !authored) {
            // Sourced planters use an alpha atlas with black padding at the
            // leaf tips; keep the pot terracotta and the leaves lively green.
            tint.setHex(height > 0.58 ? 0x73b65c : 0xbd8865);
          } else if (placement.model === 'retroWindow') {
            // Decorative upper windows should read as reflective blue glass,
            // not as black alpha-atlas voids in the sunny concept painting.
            tint.lerp(new THREE.Color(0x9bc8e5), 0.86);
          } else if (placement.model === 'lights' && !authored) {
            // Holiday-kit bulbs are tiny on the atlas; UV vertex samples can
            // otherwise read the transparent black padding instead of bulbs.
            const bulbPalette = [0xffdf70, 0xf5a1c9, 0x8fd2ef, 0x95d675];
            const bulb = Math.floor((normalizedX + 0.5) * 16) & 3;
            tint.setHex(height > 0.7 ? 0xffe6aa : bulbPalette[bulb]!);
          }
          const detail = /window|glass|door|shutter|trim|metal|flower/.test(hint);
          const roofVertex = /roof|tile|shingle|thatch/.test(hint) || height > 0.71;
          if (roofColor && roofVertex) tint.lerp(roofColor, 0.82);
          else if (wallColor && !detail) tint.lerp(wallColor, 0.68);
          if (plasterShell && material.name.endsWith('_paint')) {
            // Retain the atlas and use the authored plinth's existing vertices.
            // A broad warmer fade connects the footing to the lawn contact.
            const baseCourse = 1 - smoothstep(0.012, 0.08, height);
            const weathering = 0.93 + 0.07 * Math.sin(
              normalizedX * 5.1 + normalizedZ * 4.3 + placement.position.x * 0.13);
            tint.r *= 1 - 0.17 * baseCourse * weathering;
            tint.g *= 1 - 0.24 * baseCourse * weathering;
            tint.b *= 1 - 0.31 * baseCourse * weathering;
          }
          // Keep the source's lit windows and decorative contrast, even on
          // otherwise pastel/cream buildings.
          colours.push(tint.r, tint.g, tint.b);
        }
      }
    });
    if (markWindowGlass && facade && (surface==='house' || surface==='downtown' || surface==='downtown-brick'))
      fitWindowJoinery(start,coordinates,colours,facade,windowGlass,surface==='house');
    if (markWindowGlass && facade && surface) {
      const trim = placement.storefront ? shopDisplay(placement.storefront, placement.storefrontSize ?? placement.size) : villageTrim(placement.model);
      const sx = authored ? placement.size.x*.096 : span.x*fit.scale.x*.1;
      const sz = authored ? placement.size.z*.096 : span.z*fit.scale.z*.1;
      for (let i=0;i<trim.xyz.length;i+=3) {
        const h = trim.xyz[i+1]!*modelHeight*.1;
        local.set(trim.xyz[i]!*sx,h-(authored ? modelHeight : placement.size.y)*.5,trim.xyz[i+2]!*sz);
        local.applyQuaternion(quat);
        coordinates.push(placement.position.x+local.x,drawY+local.y,placement.position.z+local.z);
        colours.push(trim.rgb[i]!,trim.rgb[i+1]!,trim.rgb[i+2]!);
        facade.push(0,0,0,0);
        windowGlass.push(0);
      }
    }
    if (markWindowGlass && surface) shells.push([start, coordinates.length / 3,
      placement.position.x * .1351 + placement.position.z * .2837]);
    onPlacement?.(placement, start, coordinates.length / 3 - start);
  }
  if (!coordinates.length) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(coordinates, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));

  if (facade) geometry.setAttribute('hoofingtonFacade', new THREE.Float32BufferAttribute(facade, 4));
  geometry.computeVertexNormals();
  if (markWindowGlass && facade) {
    // Each rectangular pane is a pair of triangles sharing a diagonal.
    // Both halves therefore have the same local bounds, even on a rotated lot.
    const panes = new Float32Array(coordinates.length);
    for (const [start, end, address] of shells) {
      const shell = new THREE.BufferGeometry();
      for (const name of ['position', 'normal', 'color']) {
        const array = geometry.getAttribute(name).array.subarray(start * 3, end * 3);
        shell.setAttribute(name, new THREE.BufferAttribute(array, 3));
      }
      shadeRelief(shell);
      shell.dispose();
      for (let i = start; i < end; i += 3) {
        if (!(windowGlass[i] && windowGlass[i+1] && windowGlass[i+2])) continue;
        const j = i * 4;
        const a = facade[j]! + facade[j+2]!, b = facade[j+4]! + facade[j+6]!, c = facade[j+8]! + facade[j+10]!;
        const left = Math.min(a,b,c), width = Math.max(a,b,c) - left;
        const sill = Math.min(facade[j+1]!, facade[j+5]!, facade[j+9]!);
        const height = Math.max(facade[j+1]!, facade[j+5]!, facade[j+9]!) - sill;
        if (width < .01 || height < .01) continue;
        const seed = 1 + Math.abs(Math.sin((left + width/2)*5.13 + sill*2.97 + address));
        for (let k = i; k < i+3; k++) {
          panes[k*3] = (facade[k*4]! + facade[k*4+2]! - left) / width;
          panes[k*3+1] = (facade[k*4+1]! - sill) / height;
          panes[k*3+2] = seed;
        }
      }
    }
    geometry.setAttribute('windowGlass', new THREE.BufferAttribute(panes, 3));
  }
  geometry.computeBoundingSphere();
  return geometry;
}

/** The original Hoofington API remains available to existing consumers. */
export const bakeHoofingtonGeometry = bakeLibraryGeometry;

interface StreetFacades<Model extends string> {
  drawn: ReadonlySet<HoofPlacement<Model>>;
  updateCulling(position: THREE.Vector3, frustum: THREE.Frustum, detailScale?: number, nearBoost?: number): boolean;
}

/** Share full-detail façades at street level and painted silhouettes beyond
 * the block. Both use the same authored colours and night windows. */
export function instanceStreetFacades<Model extends string>(
  plan: readonly HoofPlacement<Model>[], models: ReadonlyMap<Model, ModelScene>,
  group: THREE.Group, scale: number, paths?: Readonly<Partial<Record<Model, string>>>,
  night?: { value: number }, winter?: { value: number },
): StreetFacades<Model> {
  const families = new Map<string, HoofPlacement<Model>[]>();
  const drawn = new Set<HoofPlacement<Model>>();
  const batches: Array<{ mesh: THREE.InstancedMesh; far?: THREE.InstancedMesh; horizon?: THREE.InstancedMesh;
    instances: Array<{ matrix: THREE.Matrix4; bounds: THREE.Sphere; level: number }> }> = [];
  for (const p of plan) {
    if (!p.source?.homeStyle && !p.source?.shopStyle) continue;
    const key = [p.model, p.size.x, p.size.y, p.size.z].join('/');
    const family = families.get(key);
    if (family) family.push(p);
    else families.set(key, [p]);
  }
  for (const family of families.values()) {
    const first = family[0]!;
    const geometry = bakeLibraryGeometry([{ ...first, position: { x: 0, y: 0, z: 0 }, yaw: 0 }],
      models, undefined, paths, true);
    if (!geometry) continue;
    const material = new THREE.MeshToonMaterial({
      vertexColors: true, gradientMap: BUILDING_RAMP, side: THREE.DoubleSide, shadowSide: THREE.BackSide,
    });
    if (geometry.hasAttribute('hoofingtonFacade')) paintHoofingtonFacades(material, scale, night);
    // Roofs and sills take the same winter powder as the batched district; walls stay clear.
    if (winter) winterSurface(material, winter, 'scenery');
    const mesh = new THREE.InstancedMesh(geometry, material, family.length);
    mesh.name = 'street-facade-' + first.model;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    const silhouette = skylineGeometry(geometry, .09, .14 * scale, false, true);
    const far = silhouette === geometry ? undefined : new THREE.InstancedMesh(silhouette, material, family.length);
    let horizon: THREE.InstancedMesh | undefined;
    if (far) {
      far.name = mesh.name + '-distant';
      far.receiveShadow = true;
      far.frustumCulled = false;
      far.count = 0;
      far.visible = false;
      group.add(far);
      const outline = skylineGeometry(silhouette, .18, .34 * scale, true, true);
      if (outline !== silhouette) {
        horizon = new THREE.InstancedMesh(outline, material, family.length);
        horizon.name = mesh.name + '-horizon';
        horizon.receiveShadow = true;
        horizon.frustumCulled = horizon.visible = false;
        horizon.count = 0;
        group.add(horizon);
      }
    }
    const instances = family.map((p, i) => {
      const matrix = new THREE.Matrix4().makeRotationY(p.yaw).setPosition(p.position.x, p.position.y, p.position.z);
      mesh.setMatrixAt(i, matrix);
      drawn.add(p);
      return { matrix, bounds: geometry.boundingSphere!.clone().applyMatrix4(matrix), level: 1 };
    });
    group.add(mesh);
    batches.push({ mesh, far, horizon, instances });
  }
  return { drawn, updateCulling(position, frustum, detailScale = 1, nearBoost = 1) {
    let shadowChanged = false;
    for (const { mesh, far, horizon, instances } of batches) {
      let changed = false;
      for (const item of instances) {
        const nearRange = 40 * scale * detailScale * nearBoost + item.bounds.radius;
        const horizonRange = 96 * scale * detailScale + item.bounds.radius;
        const d2 = position.distanceToSquared(item.bounds.center);
        const level = !frustum.intersectsSphere(item.bounds) ? 0 :
          horizon && d2 > horizonRange * horizonRange ? 3 : far && d2 > nearRange * nearRange ? 2 : 1;
        if (level === item.level) continue;
        if (level === 1 || item.level === 1) shadowChanged = true;
        item.level = level;
        changed = true;
      }
      if (!changed) continue;
      let count = 0, farCount = 0, horizonCount = 0;
      for (const item of instances) {
        if (item.level === 1) mesh.setMatrixAt(count++, item.matrix);
        else if (item.level === 2) far!.setMatrixAt(farCount++, item.matrix);
        else if (item.level === 3) horizon!.setMatrixAt(horizonCount++, item.matrix);
      }
      mesh.count = count;
      mesh.visible = count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (far) {
        far.count = farCount;
        far.visible = farCount > 0;
        far.instanceMatrix.needsUpdate = true;
      }
      if (horizon) {
        horizon.count = horizonCount;
        horizon.visible = horizonCount > 0;
        horizon.instanceMatrix.needsUpdate = true;
      }
    }
    return shadowChanged;
  } };
}

function disposeModel(root: THREE.Object3D): void {
  const skeletons = new Set<THREE.Skeleton>();
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  root.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    if (object instanceof THREE.SkinnedMesh) skeletons.add(object.skeleton);
    geometries.add(object.geometry);
    for (const material of (Array.isArray(object.material) ? object.material : [object.material])) {
      materials.add(material);
      for (const value of Object.values(material))
        if (value instanceof THREE.Texture) textures.add(value);
    }
  });
  skeletons.forEach(skeleton => skeleton.dispose());
  geometries.forEach(geometry => geometry.dispose());
  materials.forEach(material => material.dispose());
  textures.forEach(texture => texture.dispose());
}

/**
 * Preserve the native materials and authored geometry of every USDCraft lamp.
 * Compact visible instances into shared near/far meshes per GLB primitive,
 * avoiding a separate material draw for every street cell. Far meshes use the
 * existing geometric LOD simplifier, never vertex-colour baking or paint.
 */
export interface LanternLampBatch {
  group: THREE.Group;
  updateCulling(position: THREE.Vector3, frustum: THREE.Frustum): boolean;
  dispose(): void;
}

export async function createLanternLampInstances<Model extends string>(
  placements: readonly HoofPlacement<Model>[], model: THREE.Group, islandSize: number,
  destroyedProps?: ReadonlySet<string>,
): Promise<LanternLampBatch | null> {
  if (!placements.length) return null;
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model);
  if (bounds.isEmpty()) return null;
  const span = bounds.getSize(new THREE.Vector3());
  const parts: Array<{
    high: THREE.BufferGeometry; low: THREE.BufferGeometry;
    material: THREE.Material | THREE.Material[];
  }> = [];
  const meshes: THREE.Mesh[] = [];
  model.traverse(object => {
    if (object instanceof THREE.Mesh) meshes.push(object);
  });
  for (const source of meshes) {
    const high = source.geometry.clone();
    high.applyMatrix4(source.matrixWorld);
    // A GLTF primitive normally has one material. Keep grouped multi-material
    // geometry at full detail if simplifying would discard its group indices.
    const low = Array.isArray(source.material) && source.material.length > 1
      ? high : await simplifiedWorldGeometry(await simplifiedWorldGeometry(high));
    const material = Array.isArray(source.material)
      ? source.material.map(m => m.clone()) : source.material.clone();
    parts.push({ high, low, material });
  }
  if (!parts.length) return null;

  const group = new THREE.Group();
  group.name = 'usdcraft-lantern-lamps';
  const nearMeshes: THREE.InstancedMesh[] = [], farMeshes: THREE.InstancedMesh[] = [];
  for (const { high, low, material } of parts) {
    const near = new THREE.InstancedMesh(high, material, placements.length);
    const far = new THREE.InstancedMesh(low, material, placements.length);
    near.name = 'usdcraft-lantern-near';
    far.name = 'usdcraft-lantern-far';
    for (const batch of [near, far]) {
      batch.count = 0;
      batch.visible = false; // do not draw zero-instance batches
      batch.castShadow = true;
      batch.receiveShadow = true;
      batch.frustumCulled = false; // visible instances are compacted below
      group.add(batch);
    }
    nearMeshes.push(near);
    farMeshes.push(far);
  }

  const matrices: THREE.Matrix4[] = [], spheres: THREE.Sphere[] = [];
  const dummy = new THREE.Object3D();
  const radius = Math.hypot(span.x, span.y, span.z) / 2;
  for (const placement of placements) {
    const baseY = placement.position.y - placement.size.y / 2;
    dummy.position.set(placement.position.x, baseY - bounds.min.y, placement.position.z);
    dummy.rotation.set(0, placement.yaw, 0);
    dummy.scale.set(1, 1, 1); // native asset scale, not collider dimensions
    dummy.updateMatrix();
    matrices.push(dummy.matrix.clone());
    spheres.push(new THREE.Sphere(new THREE.Vector3(
      placement.position.x, baseY - bounds.min.y + bounds.getCenter(new THREE.Vector3()).y,
      placement.position.z), radius));
  }
  let previousNear: number[] = [], previousFar: number[] = [], disposed = false;
  function same(a: readonly number[], b: readonly number[]): boolean {
    return a.length === b.length && a.every((value, index) => value === b[index]);
  }
  function compact(batches: readonly THREE.InstancedMesh[], indices: readonly number[]): void {
    for (const batch of batches) {
      for (let i = 0; i < indices.length; i++)
        batch.setMatrixAt(i, matrices[indices[i]!]!);
      batch.count = indices.length;
      batch.visible = indices.length > 0;
      batch.instanceMatrix.needsUpdate = true;
      if (indices.length) batch.computeBoundingSphere();
    }
  }
  return {
    group,
    updateCulling(position, frustum): boolean {
      if (disposed) return false;
      const near: number[] = [], far: number[] = [];
      for (let i = 0; i < placements.length; i++) {
        const source = placements[i]!.source;
        if (source && destroyedProps?.has(source.id)) continue;
        const sphere = spheres[i]!;
        const distance = position.distanceTo(sphere.center);
        if (distance - sphere.radius > Math.min(WORLD_LOD.smallPropDistance, islandSize * 1.4) ||
          !frustum.intersectsSphere(sphere)) continue;
        (distance > WORLD_LOD.detailedDistance ? far : near).push(i);
      }
      // Keep a single active native-material LOD for the currently visible
      // lamp cluster. Nearby lamps select high detail; if all are distant use
      // the simplified geometry. This avoids drawing two material sets while
      // retaining the source meshes, all materials and per-lamp frustum tests.
      const visible = [...near, ...far];
      const activeNear = near.length ? visible : [];
      const activeFar = near.length ? [] : visible;
      const nearChanged = !same(previousNear, activeNear);
      const farChanged = !same(previousFar, activeFar);
      const previouslyVisible = [...previousNear, ...previousFar].sort((a, b) => a - b);
      const visibleNow = [...visible].sort((a, b) => a - b);
      const castersChanged = !same(previouslyVisible, visibleNow);
      if (nearChanged) { compact(nearMeshes, activeNear); previousNear = activeNear; }
      if (farChanged) { compact(farMeshes, activeFar); previousFar = activeFar; }
      return castersChanged;
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      group.clear();
      group.removeFromParent();
      for (const { high, low, material } of parts) {
        high.dispose();
        if (low !== high) low.dispose();
        for (const m of Array.isArray(material) ? material : [material]) m.dispose();
      }
    },
  };
}

/** Keep the exact original descriptor order, physics and dynamic hay updates. */
function suppressOldArt(
  island: IslandData, oldProps: THREE.Group,
  loaded: ReadonlySet<HoofModel>, plan: readonly HoofPlacement[],
  fullyHidden: Set<PropKind>,
): void {
  const byKind = new Map<PropKind, Set<string>>();
  for (const placement of plan) {
    if (!placement.source || !loaded.has(placement.model)) continue;
    const kind = placement.source.kind;
    const set = byKind.get(kind) ?? new Set<string>();
    set.add(placement.source.id);
    byKind.set(kind, set);
  }
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (const [kind, ids] of byKind) {
    const entries = island.props.filter(p => p.kind === kind &&
      !p.id.startsWith('the-dam-compat-'));
    if (entries.length === ids.size) {
      // Suppress entire old draw, including the roof-detail and outline draw.
      fullyHidden.add(kind);
      continue;
    }
    const mesh = oldProps.getObjectByName('props-' + kind) as THREE.InstancedMesh | undefined;
    const ornaments = oldProps.getObjectByName('architecture-details-' + kind) as
      THREE.InstancedMesh | undefined;
    if (!mesh) continue;
    for (let i = 0; i < entries.length; i++) {
      if (!ids.has(entries[i]!.id)) continue;
      mesh.setMatrixAt(i, zero);
      ornaments?.setMatrixAt(i, zero);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    if (ornaments) {
      ornaments.instanceMatrix.needsUpdate = true;
      ornaments.computeBoundingSphere();
    }
  }
}

/** Runtime-only loading; node tests never initiate browser/GLTF requests. */
export function buildHoofingtonVisuals(
  island: IslandData, oldProps: THREE.Group, destroyedProps?: ReadonlySet<string>, winter?: { value: number }, night?: { value: number },
): HoofingtonVisuals {
  const group = new THREE.Group();
  group.name = 'hoofington-library-models';
  group.userData['ready'] = typeof document === 'undefined';
  group.userData['loadedModels'] = 0;
  const fullyHidden = new Set<PropKind>();
  let shadowChanged = false, disposed = false;
  let districtLod: DistrictLod | undefined;
  let streetFacades: StreetFacades<HoofModel> | undefined;
  let lanterns: LanternLampBatch | null = null;
  if (typeof document !== 'undefined') {
    // Hoofington owns lamps on roads and the Baa-ardwalk too. Downtown owns
    // its own district lamps; all positions and collider descriptors stay put.
    const roadLamps: HoofPlacement[] = island.props.filter(p =>
      p.kind === 'lamp' && (p.poiId ?? p.streetDistrict) !== 'hoofington' &&
      (p.poiId ?? p.streetDistrict) !== 'downtown-bleatsville').map(source => ({
        model: 'lamp', source, position: source.transform.position,
        size: source.size, yaw: source.transform.rotationY,
      }));
    const plan = [...makeHoofingtonPlacements(island), ...roadLamps];
    // Dynamic hay bales must remain on their existing instanced mesh so the
    // game integrator can continue moving them after Rapier collisions.
    const required = new Set(plan.map(p => p.model));
    required.add('hay');
    const loader = new GLTFLoader();
    const load = (id: HoofModel): Promise<[HoofModel, ModelScene]> =>
      new Promise((resolve, reject) => {
        loader.load(publicAssetUrl(HOOFINGTON_MODELS[id]),
          gltf => {
            if (disposed) {
              disposeModel(gltf.scene);
              reject(new Error('Village disposed'));
              return;
            }
            resolve([id, gltf.scene]);
          }, undefined, reject);
      });
    void Promise.allSettled([...required].map(load)).then(async results => {
      const models = new Map<HoofModel, ModelScene>();
      for (const result of results) {
        if (result.status === 'fulfilled') models.set(...result.value);
        else if (!disposed) console.warn('Hoofington library model unavailable:', result.reason);
      }
      try {
        if (MeshoptSimplifier.supported) await MeshoptSimplifier.ready;
        if (disposed) return;
        // The flat-colour gnome now joins the normal vertex-colour batch.
        // Only material-authored lamps need a separate native-material draw.
        streetFacades = instanceStreetFacades(plan, models, group, island.size / 600, undefined, night, winter);
        const facades = streetFacades.drawn;
        const staticPlan = plan.filter(p => p.model !== 'lamp' && models.has(p.model) && !facades.has(p));
        const ranges: BakedPlacement<HoofModel>[] = [];
        const geometry = bakeLibraryGeometry(staticPlan, models,
          (placement, start, count) => ranges.push({ placement, start, count }), undefined, true);
        if (geometry) {
          const lod = await createDistrictLod(island, geometry, ranges, group,
            'hoofington-library-batched', winter, night);
          if (disposed) { lod.dispose(); return; }
          districtLod = lod;
        }
        const lampPlan = plan.filter(p => p.model === 'lamp');
        const lampModel = models.get('lamp');
        lanterns = lampModel ? await createLanternLampInstances(lampPlan, lampModel, island.size, destroyedProps) : null;
        if (disposed) { lanterns?.dispose(); return; }
        if (lanterns) group.add(lanterns.group);
        if (geometry || lanterns || facades.size) {
          const drawn = [...facades, ...(geometry ? staticPlan : []), ...(lanterns ? lampPlan : [])];
          suppressOldArt(island, oldProps, new Set(drawn.map(p => p.model)),
            drawn, fullyHidden);
          shadowChanged = true;
        }
        // The one dynamic category stays a single draw and keeps the original
        // InstancedMesh reference expected by external physics bindings.
        if (models.has('hay')) {
          const hay = oldProps.getObjectByName('props-hay-bale');
          const entries = island.props.filter(p => p.kind === 'hay-bale');
          if (hay instanceof THREE.InstancedMesh &&
              entries.every(p => p.poiId === 'hoofington')) {
            const unit: HoofPlacement = { model: 'hay',
              position: { x: 0, y: 0, z: 0 },
              size: { x: 1, y: 1, z: 1 }, yaw: 0 };
            const replacement = bakeHoofingtonGeometry([unit], models);
            if (replacement) {
              const old = hay.geometry;
              hay.geometry = replacement;
              old.dispose();
              for (let i = 0; i < entries.length; i++)
                hay.setColorAt(i, white);
              if (hay.instanceColor) hay.instanceColor.needsUpdate = true;
              hay.computeBoundingSphere();
            }
          }
        }
      } catch (error) {
        if (!disposed) console.error('Could not assemble Hoofington model batch:', error);
      } finally {
        group.userData['loadedModels'] = models.size;
        group.userData['ready'] = true;
        for (const root of models.values()) disposeModel(root);
      }
    });
  }
  return {
    group,
    isFallbackHidden(mesh: THREE.InstancedMesh): boolean {
      const name = mesh.name.replace(/^(?:props-|architecture-details-|outline-)/, '');
      return fullyHidden.has(name as PropKind);
    },
    consumeShadowChange(): boolean {
      const changed = shadowChanged;
      shadowChanged = false;
      return changed;
    },
    updateCulling(position, frustum, sightseeing, detailScale, nearBoost = 1): boolean {
      const facadesChanged = streetFacades?.updateCulling(position, frustum, detailScale, nearBoost) ?? false;
      const districtChanged = districtLod?.updateCulling(position, frustum, sightseeing, detailScale, nearBoost) ?? false;
      return (lanterns?.updateCulling(position, frustum) ?? false) || districtChanged || facadesChanged;
    },
    dispose(): void {
      disposed = true;
      districtLod?.dispose();
      lanterns?.dispose();
      group.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return;
        if (object instanceof THREE.InstancedMesh) object.dispose();
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach(material => material.dispose());
      });
      group.clear();
      group.removeFromParent();
    },
  };
}
