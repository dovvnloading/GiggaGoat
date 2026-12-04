import * as THREE from 'three';
import { paintNatureKit } from './plant-palette';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadGroundedKitGeometry } from './library-props';
import { SeededRandom } from './random';
import { makeLocalStreets } from './roads';
import { plantingPaving } from './planting-paving';
import { gridSample, riverAt, segmentProjection, terrainFaceHeight, terrainSurfaceHeight } from './terrain';
import type { IslandData, PropDescriptor } from './types';

interface Planting { x: number; y: number; z: number; height: number; yaw: number; harvested?: boolean; normal?: THREE.Vector3 }
type BedModel = 'crops_dirtSingle' | 'crops_cornStageD' | 'crops_leafsStageB' |
  'crop_turnip' | 'mushroom_tanGroup' | 'mushroom_redGroup' | 'grass_leafsLarge' | 'rock_smallFlatC' | 'flower_yellowA'
  | 'tree_pineGroundA' | 'plant_bushSmall' | 'flower_purpleA';
type Beds = Map<BedModel, Planting[]>;
const UP = new THREE.Vector3(0, 1, 0);

function outsideProp(x: number, z: number, radius: number, prop: PropDescriptor): boolean {
  const p = prop.transform.position, yaw = prop.transform.rotationY;
  const dx = x - p.x, dz = z - p.z;
  const reach = (prop.size.x + prop.size.z) * .5 + radius;
  if (Math.abs(dx) > reach || Math.abs(dz) > reach) return true;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const tree = prop.kind === 'tree-pine' || prop.kind === 'tree-oak';
  const width = tree ? Math.min(1.8, prop.size.x * .4) : prop.size.x;
  const depth = tree ? width : prop.size.z;
  return Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - width * .5),
    Math.max(0, Math.abs(dx * s + dz * c) - depth * .5)) > radius;
}

export function planHabitatBeds(island: IslandData): Beds {
  const beds: Beds = new Map();
  const scale = island.size / 600;
  const rng = new SeededRandom(String(island.seed) + ':island-plantings');
  const plant = (model: BedModel, x: number, z: number, height: number, yaw: number, lift = 0, harvested = false): void => {
    const mountain = Math.hypot(x, z) < 108 * scale;
    const ground = mountain ? terrainSurfaceHeight(island, x, z) : gridSample(island, x, z);
    let y = ground + lift * scale;
    let normal: THREE.Vector3 | undefined;
    if (mountain && model === 'rock_smallFlatC') {
      // The source slab is over seven times wider than it is tall. Lay its
      // base along the local grade, then measure the rotated rim for contact.
      const h = height * scale;
      const gx = terrainSurfaceHeight(island, x + h, z) - terrainSurfaceHeight(island, x - h, z);
      const gz = terrainSurfaceHeight(island, x, z + h) - terrainSurfaceHeight(island, x, z - h);
      normal = new THREE.Vector3(-gx, 2 * h, -gz).normalize();
      if (normal.y < .76) return;
      const tilt = new THREE.Quaternion().setFromUnitVectors(UP, normal);
      const c = Math.cos(yaw), s = Math.sin(yaw), point = new THREE.Vector3();
      let low = ground, high = ground;
      for (let i = 0; i < 8; i++) {
        const u = Math.cos(i * Math.PI / 4) * h * 3.62;
        const v = Math.sin(i * Math.PI / 4) * h * 2.78;
        point.set(u * c + v * s, 0, -u * s + v * c).applyQuaternion(tilt);
        const contact = terrainSurfaceHeight(island, x + point.x, z + point.z) - point.y;
        low = Math.min(low, contact);
        high = Math.max(high, contact);
      }
      if (high - low > h * .65) return;
      y = low - h * .05;
    }
    const batch = beds.get(model) ?? [];
    batch.push({ x, z, height: height * scale, y, yaw, normal, harvested });
    beds.set(model, batch);
  };
  const kit = (island.districtSets ?? []).flatMap(set => set.pieces);
  const lines = [...island.roads, ...makeLocalStreets(island)].flatMap(road => {
    const margin = road.width * .5 + (road.type === 'road' ? 2.1 : .7) * scale;
    return road.points.slice(1).map((end, i) => {
      const start = road.points[i]!;
      return { start, end, margin, left: Math.min(start.x, end.x) - margin, right: Math.max(start.x, end.x) + margin,
        back: Math.min(start.z, end.z) - margin, front: Math.max(start.z, end.z) + margin };
    });
  });
  const approaches = (island.districtSets ?? []).map(set => set.approach);
  const solid = island.props.filter(p => p.collidable && !['grass-tuft', 'flower'].includes(p.kind));
  const safe = (x: number, z: number, r: number): boolean => {
    const y = gridSample(island, x, z);
    if (y < island.seaLevel + .32 * scale) return false;
    const river = riverAt({ x, z }, island.river);
    if (river.distance < river.width * .52 + r && y < river.level + .5 * scale) return false;
    return !lines.some(l => x >= l.left - r && x <= l.right + r && z >= l.back - r && z <= l.front + r &&
      segmentProjection({ x, z }, l.start, l.end).distance < l.margin + r) &&
      approaches.every(a => segmentProjection({ x, z }, a.from, a.to).distance > 1.05 * scale + r) &&
      solid.every(p => outsideProp(x, z, r, p)) &&
      kit.every(p => Math.hypot(p.bottom.x - x, p.bottom.z - z) > p.length * .72 + r) &&
      island.spawns.every(p => Math.hypot(x - p.position.x, z - p.position.z) > 2.5 * scale + r);
  };

  // Vegetable plots follow the street and barn yards. Keep each small bed
  // intact and move it as a unit on seeds with a different obstacle layout.
  const farm = island.pois.find(p => p.id === 'hoofington')!.center;
  const used: { x: number; z: number }[] = [];
  const onPaving = plantingPaving(island);
  const plots: [number, number, BedModel][] = [
    [-13, 13, 'crop_turnip'], [14, 5, 'crops_leafsStageB'], [-25, -12, 'crops_cornStageD'],
    [25, 19, 'crop_turnip'], [-32, 22, 'crops_leafsStageB'], [30, -22, 'crops_cornStageD'],
    [17, 36, 'crops_leafsStageB'], [-22, 37, 'crops_cornStageD'],
  ];
  for (const [dx, dz, crop] of plots) {
    const radius = 3.25 * scale;
    for (let attempt = 0; attempt < 200; attempt++) {
      const ring = attempt === 0 ? 0 : 1 + Math.floor((attempt - 1) / 16);
      const reach = ring * 3.2 * scale;
      const angle = attempt * Math.PI / 8 + ring * .23;
      const x = farm.x + dx * scale + Math.cos(angle) * reach, z = farm.z + dz * scale + Math.sin(angle) * reach;
      if (onPaving({ x, z }, radius) || used.some(p => Math.hypot(x - p.x, z - p.z) < radius * 2) ||
          !safe(x, z, radius)) continue;
      const h = gridSample(island, x, z);
      if ([[-1, -1], [1, -1], [-1, 1], [1, 1]].some(([a, b]) =>
        Math.abs(gridSample(island, x + a! * 2.8 * scale, z + b! * 2.8 * scale) - h) > .34 * scale)) continue;
      used.push({ x, z });
      for (let row = -1; row <= 1; row++) for (let col = -2; col <= 2; col++) {
        const px = x + row * 1.45 * scale, pz = z + col * 1.14 * scale;
        plant('crops_dirtSingle', px, pz, .14, 0, -.055);
        // Leafy greens, not bare wheat stalks: a grid of thin pale stems read
        // as a bed of nails from the street.
        const height = crop === 'crops_cornStageD' ? 1.27 : crop === 'crop_turnip' ? .47 : .62;
        plant(crop, px, pz, height * rng.range(.84, 1.08), rng.range(-.35, .35), .035,
          used.length % 2 === 1 && row === -1 && col <= 1);
      }
      break;
    }
  }

  // Colonies sit at the damp woodland edge and in the heath behind the cape.
  const pines = island.pois.find(p => p.id === 'whispering-pines')!;
  const cape = island.pois.find(p => p.id === 'old-lighthouse')!;
  for (const poi of [pines, cape]) {
    for (let bed = 0; bed < 36; bed++) {
      const angle = rng.range(0, Math.PI * 2), reach = poi.radius * rng.range(.32, 1.22);
      const x = poi.center.x + Math.cos(angle) * reach, z = poi.center.z + Math.sin(angle) * reach;
      if (!safe(x, z, 1.55 * scale)) continue;
      for (let stem = 0; stem < 4; stem++) {
        const px = x + rng.range(-.9, .9) * scale, pz = z + rng.range(-.9, .9) * scale;
        // Upright tufts on a cliff wall read as plants stuck flat on the rock.
        const step = .8 * scale;
        if (Math.hypot(gridSample(island, px + step, pz) - gridSample(island, px - step, pz),
          gridSample(island, px, pz + step) - gridSample(island, px, pz - step)) > 1.1 * step) continue;
        const coastal = poi === cape;
        plant(coastal ? 'grass_leafsLarge' : bed % 3 ? 'mushroom_tanGroup' : 'mushroom_redGroup',
          px, pz, rng.range(.27, coastal ? .70 : .46), rng.range(0, Math.PI * 2), -.025);
      }
    }
  }
  // Low kit plants and loose stone follow specific shoulders, leaving the travel side open.
  const verges: [string, number, number, number, number, BedModel, number][] = [
    ['hoofington', 44, 18, 14, 1.28, 'flower_yellowA', .34],
    ['hoofington', -24, 12, 19, 1.29, 'grass_leafsLarge', .39],
    ['baa-ardwalk', -17, -16, 21, .12, 'grass_leafsLarge', .49],
    ['baa-ardwalk', 6, -20, 24, -.26, 'grass_leafsLarge', .42],
    ['baa-ardwalk', 17, 7, 15, .56, 'rock_smallFlatC', .23],
    ['mt-gigga', 6, 6, 21, -.38, 'rock_smallFlatC', .27],
    ['mt-gigga', -57, 34, 25, -1.15, 'rock_smallFlatC', .33],
    ['whispering-pines', -9, 25, 20, 1.22, 'grass_leafsLarge', .41],
    ['whispering-pines', -14, -3, 24, -.88, 'mushroom_tanGroup', .28],
    ['the-dam', 23, -20, 16, 1.32, 'rock_smallFlatC', .24],
    ['old-lighthouse', -9, 8, 12, -.92, 'grass_leafsLarge', .39],
    ['old-lighthouse', 7, 11, 14, .3, 'rock_smallFlatC', .2],
  ];
  for (const [zone, dx, dz, length, angle, model, height] of verges) {
    const center = island.pois.find(p => p.id === zone)!.center;
    for (let j = -length / 2; j <= length / 2; j += 1.35) {
      const t = j + rng.range(-.5, .5), side = rng.range(-1.65, 1.65);
      const x = center.x + (dx + t * Math.cos(angle) - side * Math.sin(angle)) * scale;
      const z = center.z + (dz + t * Math.sin(angle) + side * Math.cos(angle)) * scale;
      if (safe(x, z, .68 * scale)) {
        plant(model, x, z, height * rng.range(.66, 1.15), rng.range(0, Math.PI * 2), -.035);
      }
    }
  }
  // Loose fans widen at the foot of each bluff. Small colonies grow between slabs.
  const scree = [[30, 10, .8], [-38, 35, -.4], [39, 54, -.8], [-24, -60, .3],
    [14, 83, -.2], [-73, 45, .65], [72, -43, 1.2]] as const;
  for (const [cx, cz, bearing] of scree) {
    for (let j = 0; j < 40; j++) {
      const run = rng.range(-8, 8), cross = rng.range(-1, 1) * (2.1 + .18 * run);
      const x = (cx + Math.cos(bearing) * run - Math.sin(bearing) * cross) * scale;
      const z = (cz + Math.sin(bearing) * run + Math.cos(bearing) * cross) * scale;
      const height = rng.range(.18, .52);
      const model = j % 5 === 0 ? 'flower_yellowA' : j % 5 === 1 ? 'grass_leafsLarge' : 'rock_smallFlatC';
      if (safe(x, z, height * (model === 'rock_smallFlatC' ? 3.62 : 1) * scale)) {
        plant(model, x, z, height, rng.range(0, Math.PI * 2), -.035);
      }
    }
  }
  // Low evergreen colonies follow the contour around sheltered benches.
  // Leave the summit crown exposed and taper each colony into flowering heath.
  const benches = [[87, .74], [86, 2.25], [85, -1.8], [84, -.25], [68, 1.3],
    [68, -.85], [68, 2.84], [51, .68], [50, -2.7], [32, -.2]] as const;
  for (const [radius, bearing] of benches) {
    for (let j = 0; j < 65; j++) {
      const along = rng.range(-14, 14);
      const angle = bearing + along / radius;
      const width = 4 * (1 - Math.abs(along) / 16);
      const r = (radius + rng.range(-width, width)) * scale;
      const x = Math.cos(angle) * r, z = Math.sin(angle) * r;
      const model = Math.abs(along) > 10 ? 'flower_purpleA' : j % 3 ? 'tree_pineGroundA' : 'plant_bushSmall';
      const height = model === 'flower_purpleA' ? rng.range(.23, .43) : rng.range(.52, 1.24);
      const foot = height * scale * (model === 'plant_bushSmall' ? .85 : .27);
      if (!safe(x, z, foot + .18 * scale)) continue;
      const ground = terrainSurfaceHeight(island, x, z);
      if ([[-foot, 0], [foot, 0], [0, -foot], [0, foot]].some(([dx, dz]) =>
        Math.abs(terrainSurfaceHeight(island, x + dx!, z + dz!) - ground) > .22 * height * scale)) continue;
      const batch = beds.get(model);
      if (batch?.some(p => Math.hypot(p.x - x, p.z - z) < (p.height + height * scale) * .48)) continue;
      plant(model, x, z, height, rng.range(0, Math.PI * 2), -.05);
    }
  }
  return beds;
}

/** The two-sided planting material renders each painted face from either direction. */
function removeCoincidentFaces(geometry: THREE.BufferGeometry): void {
  const positions = geometry.getAttribute('position');
  const colours = geometry.getAttribute('color');
  const seen = new Set<string>();
  const indices: number[] = [];
  for (let start = 0; start < positions.count; start += 3) {
    const key = [start, start + 1, start + 2].map(i => [
      positions.getX(i), positions.getY(i), positions.getZ(i),
      colours.getX(i), colours.getY(i), colours.getZ(i),
    ].join(',')).sort().join(';');
    if (seen.has(key)) continue;
    seen.add(key);
    indices.push(start, start + 1, start + 2);
  }
  if (indices.length < positions.count) geometry.setIndex(indices);
}

/** Five plantings share each ridge. Bury the tapered ends and sides in the
 * terrain so the rows read as worked earth at grazing height. */
function plantedFurrows(island: IslandData, sites: Planting[]) {
  const positions: number[] = [], colors: number[] = [], indices: number[] = [], groundWeights: number[] = [];
  const scale = island.size / 600, tint = new THREE.Color();
  const earth = new THREE.Color(0x63503b), ridge = new THREE.Color(0x997654);
  for (let i = 0; i < sites.length; i += 5) {
    const first = sites[i]!, last = sites[i + 4]!, start = positions.length / 3;
    for (let section = 0; section <= 16; section++) {
      const t = section / 16, tip = Math.min(1, (section + .15) / 1.6, (16 - section + .15) / 1.6);
      const z = first.z - .48 * scale + (last.z - first.z + .96 * scale) * t;
      const drift = .048 * Math.sin(section * 1.3 + i);
      for (let edge = 0; edge < 5; edge++) {
        const u = (edge - 2) / 2;
        const x = first.x + (drift + u * (.49 + .05 * Math.sin(i + section)) * tip) * scale;
        const height = (1 - u * u) * tip * (.11 + .03 * Math.sin(section * .8 + i));
        positions.push(x, terrainFaceHeight(island, x, z) + (height - .012) * scale, z);
        tint.copy(earth).lerp(ridge, (.24 + .60 * (1 - u * u) + .09 * Math.sin(section * 2 + edge + i)) * tip);
        colors.push(tint.r, tint.g, tint.b);
        groundWeights.push(0, 1, 0, 0);
        if (section && edge) {
          const d = start + section * 5 + edge;
          indices.push(d - 6, d - 1, d, d - 6, d, d - 5);
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setAttribute('kitGroundWeights', new THREE.Float32BufferAttribute(groundWeights, 4));
  g.setIndex(indices); g.computeVertexNormals();
  return g;
}

export function buildHabitatBeds(island: IslandData, terrainMaterial: THREE.Mesh['material']) {
  const group = new THREE.Group();
  group.name = 'district-plantings';
  const summer = new THREE.Group();
  summer.name = 'summer-plantings';
  group.add(summer);
  if (typeof document === 'undefined') return { group, summer, dispose() { } };
  const loader = new GLTFLoader(), beds = planHabitatBeds(island);
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  let disposed = false;
  const soil = beds.get('crops_dirtSingle') ?? [];
  // Sample rain, snow and soil grain in the same world coordinates as the ground underneath.
  const furrows = new THREE.Mesh(plantedFurrows(island, soil), terrainMaterial);
  furrows.name = 'tilled-furrows';
  furrows.receiveShadow = true;
  group.add(furrows);

  async function load(): Promise<void> {
    for (const [model, planted] of beds) {
      if (disposed) return;
      if (model === 'crops_dirtSingle') continue;
      const sites = planted.filter(p=>!p.harvested);
      try {
        const geometry = await loadGroundedKitGeometry('assets/library/kenney/nature-kit/' + model + '.glb', loader);
        if (disposed) { geometry.dispose(); return; }
        if (model === 'rock_smallFlatC') {
          const colours = geometry.getAttribute('color');
          const slate = new THREE.Color(0x858780), lichen = new THREE.Color(0xa5a88c);
          for (let i = 0; i < colours.count; i++) {
            const tint = colours.getY(i) > colours.getX(i) ? lichen : slate;
            colours.setXYZ(i, tint.r, tint.g, tint.b);
          }
        } else paintNatureKit(geometry, model === 'tree_pineGroundA' ? 'tree-pine' : undefined);
        removeCoincidentFaces(geometry);
        const span = geometry.boundingBox!.getSize(new THREE.Vector3());
        const mesh = new THREE.InstancedMesh(geometry, material, sites.length);
        const transform = new THREE.Object3D(), tilt = new THREE.Quaternion();
        for (const [i, p] of sites.entries()) {
          transform.position.set(p.x, p.y, p.z);
          transform.quaternion.setFromAxisAngle(UP, p.yaw);
          if (p.normal) transform.quaternion.premultiply(tilt.setFromUnitVectors(UP, p.normal));
          transform.scale.setScalar(p.height / Math.max(.001, span.y));
          transform.updateMatrix(); mesh.setMatrixAt(i, transform.matrix);
        }
        mesh.name = 'planted-' + model; mesh.receiveShadow = true;
        mesh.computeBoundingSphere();
        // Rocks remain after harvest. Seasonal foliage and
        // its streamed LOD copies inherit the current season from this parent.
        (model === 'rock_smallFlatC' ? group : summer).add(mesh);
      } catch (error) { console.warn('Could not load planted kit ' + model, error); }
    }
  }
  void load();
  return {
    group, summer, dispose() {
      disposed = true;
      group.traverse(mesh => { if (mesh instanceof THREE.InstancedMesh) mesh.dispose(); });
      material.dispose();
    }
  };
}
