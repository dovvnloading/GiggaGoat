import * as THREE from 'three';
import type { IslandData, PoiId, Vec2 } from './types';
import { groundUV, type ApplyGroundMap } from './district-ground';
import { makeLocalStreets } from './roads';
import { hoofingtonFrontWalkPaths } from './hoofington-entrances';
import { HOOFINGTON_SIDEWALK_LIFT } from './hoofington-verge';
import { CRANE_YARD_PLAN } from './crane-yard';
import { capeSurface } from './lighthouse-access';
import { gridCoordinate, gridSample, terrainFaceHeight } from './terrain';
import { boardwalkShoreEntry } from './boardwalk';
import { visitTerrainFaces } from './route-terrain';
import { TOON_RAMP } from './visual-props';
import { downtownFrontageData } from './downtown-verge';

interface ChunkBuffer {
  positions: number[];
  colors: number[];
  indices: number[];
}

/** Hoofington front gardens (painting 08): dark soil beds and pale stone paths. */
const SOIL = new THREE.Color(0x7b5a3a);
const STONE_PATH = new THREE.Color('#DDD3C2');
const STONE = new THREE.Color('#D8C7A7');
const TILE = new THREE.Color('#C2B6A2');
const GRAVEL = new THREE.Color('#E1C18B');
const YARD_CONCRETE = new THREE.Color('#A7A3A0');
const YARD_PUDDLE = new THREE.Color(0x53686e);
const YARD_WET_EDGE = new THREE.Color(0x656663);
const YARD_MARKING = new THREE.Color('#EDC350');

/**
 * Static decals are tessellated against the ACTUAL stamped terrain and merged
 * by spatial chunk. One draw per visible chunk, rather than one mesh per
 * flower bed, sidewalk slab or individual fountain-square stone.
 */
export function buildGroundDetails(island: IslandData, chunkSize = 96,
  applyMap?: ApplyGroundMap): THREE.Group {
  const group = new THREE.Group();
  group.name = 'merged-ground-details';
  const buckets = new Map<string, ChunkBuffer>();
  const apron: ChunkBuffer = { positions: [], colors: [], indices: [] };
  const storefronts: ChunkBuffer = { positions: [], colors: [], indices: [] };
  const beds: ChunkBuffer = { positions: [], colors: [], indices: [] };
  const gardenWalks: ChunkBuffer = { positions: [], colors: [], indices: [] };
  const stripes: ChunkBuffer = { positions: [], colors: [], indices: [] };
  const pierWalk: ChunkBuffer = { positions: [], colors: [], indices: [] };
  const water: ChunkBuffer = { positions: [], colors: [], indices: [] };
  const scale = island.size / 600;
  const streets = makeLocalStreets(island);
  const site = (id: PoiId): { x: number; z: number } =>
    island.pois.find(p => p.id === id)!.center;
  const colour = (color: THREE.Color, factor: number): [number, number, number] =>
    [color.r * factor, color.g * factor, color.b * factor];

  function verticesAt(x: number, z: number): ChunkBuffer {
    const key = Math.floor(x / (chunkSize * scale)) + ':' +
      Math.floor(z / (chunkSize * scale));
    let result = buckets.get(key);
    if (!result) {
      result = { positions: [], colors: [], indices: [] };
      buckets.set(key, result);
    }
    return result;
  }
  function addVertex(bucket: ChunkBuffer, x: number, z: number,
    color: THREE.Color, shade = 1, lift = 0): number {
    const index = bucket.positions.length / 3;
    bucket.positions.push(x, gridSample(island, x, z) + (0.075 + lift) * scale, z);
    bucket.colors.push(...colour(color, shade));
    return index;
  }
  function flowerBed(x: number, z: number, width: number, length: number, color: THREE.Color, yaw = 0) {
    const first = beds.positions.length / 3, c = Math.cos(yaw), s = Math.sin(yaw), sides = 12;
    const soil = color.clone().lerp(new THREE.Color(0xe5d4ab), .58);
    // The small dug beds have a planted core and broken turf around the spade line.
    const add = (px: number, pz: number, opacity: number) => {
      beds.positions.push(px, gridSample(island, px, pz) + .075 * scale, pz);
      beds.colors.push(soil.r, soil.g, soil.b, opacity);
    };
    add(x, z, .72);
    for (let i = 0; i < sides; i++) {
      const angle = -2 * Math.PI * i / sides;
      const radius = .49 + .045 * Math.cos(3 * angle + x) + .026 * Math.sin(5 * angle + z);
      const dx = Math.cos(angle) * width * radius, dz = Math.sin(angle) * length * radius;
      const vx = c * dx + s * dz, vz = c * dz - s * dx;
      add(x + vx * .62, z + vz * .62, .59);
      add(x + vx, z + vz, 0);
      const inner = first + 1 + 2 * i, next = first + 1 + 2 * ((i + 1) % sides);
      beds.indices.push(first, inner, next, inner, inner + 1, next, next, inner + 1, next + 1);
    }
  }

  function quad(x: number, z: number, width: number, length: number,
    color: THREE.Color, yaw = 0, shade?: number, lift = 0,
    bucket = verticesAt(x, z)): void {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const corners: [number, number][] = [
      [-width / 2, -length / 2], [width / 2, -length / 2],
      [-width / 2, length / 2], [width / 2, length / 2],
    ];
    const v = corners.map(([dx, dz], i) => addVertex(
      bucket, x + c * dx + s * dz, z - s * dx + c * dz,
      color, shade ?? (0.965 + (i % 3) * 0.015), lift,
    ));
    bucket.indices.push(v[0]!, v[2]!, v[1]!, v[1]!, v[2]!, v[3]!);
  }
  function puddle(x: number, z: number, radius: number, aspect: number, phase: number): void {
    const sides = 32;
    const center = addVertex(water, x, z, YARD_PUDDLE, 1.02, .019);
    const waterline: number[] = [], wetEdge: number[] = [];
    for (let i = 0; i < sides; i++) {
      const angle = i * Math.PI * 2 / sides;
      const reach = radius * (1 + .13 * Math.sin(3 * angle + phase) + .07 * Math.cos(5 * angle - phase));
      const dx = Math.cos(angle) * reach;
      const dz = Math.sin(angle) * reach * aspect;
      waterline.push(addVertex(water, x + .87 * dx, z + .87 * dz,
        YARD_PUDDLE, .87 + .11 * Math.max(0, Math.cos(angle - phase)), .018));
      wetEdge.push(addVertex(water, x + dx, z + dz, YARD_WET_EDGE, 1, .012));
    }
    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % sides;
      water.indices.push(center, waterline[next]!, waterline[i]!,
        waterline[i]!, waterline[next]!, wetEdge[i]!,
        waterline[next]!, wetEdge[next]!, wetEdge[i]!);
    }
  }
  // Concrete panels meet on identical terrain samples without dirt gaps.
  const yard = site('crane-yard');
  const yardQuad = (x: number, z: number, width: number, length: number,
    color: THREE.Color, yaw = 0, shade?: number, lift = .009): void => quad(
    yard.x + x * scale, yard.z + z * scale, width * scale, length * scale,
    color, yaw, shade, lift, color === YARD_MARKING ? stripes : apron);
  const n = island.resolution, cell = island.size / (n - 1);
  // Clip each slab to the two actual terrain faces in every cell it covers.
  // Large corner-fitted quads used to sink through the gravel near the gates.
  const toCell = (m: number) => Math.max(0, Math.min(n - 2, Math.floor((m + island.size / 2) / cell)));
  const { halfWidth, halfDepth } = CRANE_YARD_PLAN;
  for (let sx = 0; sx < halfWidth / 4; sx++) for (let sz = 0; sz < halfDepth / 4; sz++) {
    const x0 = yard.x + (8 * sx - halfWidth) * scale, z0 = yard.z + (8 * sz - halfDepth) * scale;
    const x1 = x0 + 8 * scale, z1 = z0 + 8 * scale;
    const shade = .988 + .012 * ((sx * 7 + sz * 3) % 3) / 2;
    for (let ix = toCell(x0); ix <= toCell(x1); ix++) for (let iz = toCell(z0); iz <= toCell(z1); iz++) {
      const gx = gridCoordinate(island.size, n, ix), gz = gridCoordinate(island.size, n, iz);
      const left = Math.max(gx, x0), right = Math.min(gx + cell, x1);
      const back = Math.max(gz, z0), front = Math.min(gz + cell, z1);
      if (right - left < .00001 || front - back < .00001) continue;
      const corners = [[left, back], [left, front], [right, front], [right, back]] as const;
      for (const sign of [1, -1]) {
        const face: number[] = [];
        for (let k = 0; k < 4; k++) {
          const [x, z] = corners[k]!, [nx, nz] = corners[(k + 1) % 4]!;
          const a = sign * (x - gx + z - gz - cell), b = sign * (nx - gx + nz - gz - cell);
          const add = (px: number, pz: number) => {
            face.push(apron.positions.length / 3);
            apron.positions.push(px, capeSurface(island, px, pz) + .075 * scale, pz);
            apron.colors.push(...colour(YARD_CONCRETE, shade));
          };
          if (a >= 0) add(x, z);
          if (a * b < 0) {
            const t = a / (a - b);
            add(x + t * (nx - x), z + t * (nz - z));
          }
        }
        for (let k = 2; k < face.length; k++) apron.indices.push(face[0]!, face[k - 1]!, face[k]!);
      }
    }
  }
  for (const [dx, dz, radius, aspect, phase] of [
    [-8, 14, 1.6, .64, .2], [15, -4, 1.1, .81, 1.7], [-24, -2, 2.0, .69, 2.8],
  ] as const) {
    puddle(yard.x + dx * scale, yard.z + dz * scale, radius * scale, aspect, phase);
  }
  // Loading-bay striping, crane clearance and worn yellow pedestrian marks.
  // The bay edge is one continuous line of touching segments; loose short dashes
  // read as debris across the lot. Each segment only meets the slab at its
  // corners, so they stay about one terrain cell long.
  for (let i = 0; i < 25; i++) {
    yardQuad(-29.1 + 53.8 / 25 * (i + .5), 18.5, 53.8 / 25, .2, YARD_MARKING);
  }
  for (const x of [-36, 36]) {
    for (let i = 0; i < 8; i++) {
      yardQuad(x, -28 + i * 7.5, .23, 3.1, YARD_MARKING);
    }
  }
  for (const z of [-2.5, 2.5]) {
    yardQuad(21, -12 + z, 8.4, .34, YARD_MARKING);
  }
  // Diagonal caution stripes near the fenced south entrance and crate pile,
  // framed so they read as a hatched keep-clear box.
  for (let i = 0; i < 6; i++) {
    yardQuad(12 + i * 2.2, 29, 1.2, .28, YARD_MARKING, -.62);
  }
  for (let i = 0; i < 6; i++) for (const edge of [-.62, .62]) {
    yardQuad(11 + 13 / 6 * (i + .5), 29 + edge, 13 / 6, .12, YARD_MARKING);
  }
  for (const x of [11, 24]) yardQuad(x, 29, .12, 1.36, YARD_MARKING);

  // Front gardens follow the painting (QA pass 2, G1): open lawn, a few
  // dark-soil flower beds along the fence and pale stone paths to the doors.
  // The old alternating dirt strips read as brown stripes from the street.
  const farm = site('hoofington');
  const village = streets.find(road => road.from === 'hoofington')!;
  for (const { side, halfWidth: walkHalfWidth, points } of hoofingtonFrontWalkPaths(island, village)) {
    const row = ({ x, z: centreZ }: Vec2, shade: number, edge: boolean) => {
      for (const sign of [-1, 1]) {
        const z = centreZ + sign * walkHalfWidth;
        let y = gridSample(island, x, z) + .075 * scale;
        if (edge) {
          const next = village.points.findIndex(point => point.z >= z);
          const a = village.points[next - 1]!, b = village.points[next]!;
          y = THREE.MathUtils.lerp(gridSample(island, x, a.z),
            gridSample(island, x, b.z), (z - a.z) / (b.z - a.z)) +
            HOOFINGTON_SIDEWALK_LIFT * scale;
        }
        gardenWalks.positions.push(x, y, z);
        gardenWalks.colors.push(...colour(STONE_PATH, shade));
      }
    };
    for (let i = 1; i < points.length; i++) {
      const from = points[i - 1]!, to = points[i]!;
      const span = Math.abs(to.x - from.x);
      const slabs = Math.ceil(span / (1.15 * scale));
      const at = (t: number) => ({ x: THREE.MathUtils.lerp(from.x, to.x, t), z: THREE.MathUtils.lerp(from.z, to.z, t) });
      const segment = (start: number, end: number, shade: number, edge = false) => {
        const a = gardenWalks.positions.length / 3;
        row(at(start), shade, edge);
        row(at(end), shade, false);
        if (side > 0) gardenWalks.indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        else gardenWalks.indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      };
      for (let j = 0; j < slabs; j++) {
        const end = (j + 1) / slabs;
        const seam = end - .035 * scale / span;
        segment(j / slabs, seam, .93 + ((i + j * 3) % 5) * .022, i === 1 && j === 0);
        segment(seam, end, .75);
      }
    }
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 13; i += 3) {
      const z = farm.z + (-34 + i * 5.5) * scale;
      flowerBed(farm.x + side * 15.2 * scale, z,
        3.2 * scale, 2.0 * scale, SOIL);
    }
  }
  // Storefront slabs meet the exact sidewalk edge without overlapping it.
  const city = site('downtown-bleatsville');
  const street = streets.find(road => road.from === 'downtown-bleatsville')!;
  const frontage = downtownFrontageData(island, street, (stone, t) => {
    const color = stone ? STONE : TILE;
    storefronts.colors.push(...colour(color, .965 + .03 * t), ...colour(color, .98 - .015 * t));
  });
  storefronts.positions = frontage.positions;
  storefronts.indices = frontage.indices;
  for (const side of [-1, 1] as const) {
    for (const z of [-29, -1, 27]) {
      quad(city.x + side * 12.7 * scale, city.z + z * scale,
        2.4 * scale, 8 * scale, GRAVEL);
    }
  }
  // Gravel patches behind the shops keep distant lawns from reading as empty
  // single-colour carpet. The farmyard's matching 12 m tan blots read as mud
  // smears across the west yards, so the village lawn keeps its own grass.
  for (const z of [-32, -18, 4, 22, 34]) {
    quad(city.x + 37 * scale, city.z + z * scale,
      6 * scale, 5 * scale, GRAVEL, -0.09);
  }
  const shoreEntry = boardwalkShoreEntry(island);
  const ring = island.roads.find(road => road.id === 'baa-ardwalk--downtown-bleatsville');
  if (shoreEntry && ring) {
    const toe = shoreEntry.sections[0];
    const x = (toe.inner.x + toe.outer.x) / 2;
    const street = ring.points.reduce((a, b) => Math.abs(a.x - x) < Math.abs(b.x - x) ? a : b);
    const z0 = street.z + 1.8 * scale, z1 = toe.outer.z + .75 * scale;
    const walkHalf = 2.15 * scale;
    const bands = [
      [-walkHalf, -walkHalf + .18 * scale, 0xb6a086],
      [-walkHalf + .18 * scale, walkHalf - .18 * scale, 0xcfbc9b],
      [walkHalf - .18 * scale, walkHalf, 0xb6a086],
    ] as const;
    for (const [left, right, tone] of bands) {
      visitTerrainFaces(island, [{ x: x + left, z: z0 }, { x: x + right, z: z0 },
        { x: x + right, z: z1 }, { x: x + left, z: z1 }], polygon => {
        const start = pierWalk.positions.length / 3;
        const tint = new THREE.Color(tone);
        for (const { x, z } of polygon) {
          pierWalk.positions.push(x, terrainFaceHeight(island, x, z) + .052 * scale, z);
          pierWalk.colors.push(...colour(tint, .96 + .05 * Math.cos(z / scale * 1.56)));
        }
        for (let i = 2; i < polygon.length; i++) pierWalk.indices.push(start, start + i, start + i - 1);
      });
    }
  }

  const material = new THREE.MeshToonMaterial({
    vertexColors: true, gradientMap: TOON_RAMP,
    depthWrite: true, polygonOffset: true, polygonOffsetFactor: -1,
    polygonOffsetUnits: -1, side: THREE.DoubleSide,
  });
  function draw(bucket: ChunkBuffer, name: string, coat: THREE.Material): void {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(bucket.positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(bucket.colors, bucket === beds ? 4 : 3));
    if (bucket === beds) groundUV(geometry, 5.1 * scale);
    if (bucket === apron) groundUV(geometry, 5.8 * scale);
    if (bucket === storefronts) groundUV(geometry, 3.7 * scale);
    geometry.setIndex(bucket.indices);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, coat);
    mesh.name = name;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    group.add(mesh);
  }
  for (const [key, bucket] of buckets) draw(bucket, 'ground-detail-chunk-' + key, material);
  const bedMaterial = material.clone();
  bedMaterial.transparent = true; bedMaterial.depthWrite = false; bedMaterial.side = THREE.FrontSide;
  applyMap?.(bedMaterial, 'hoofington');
  draw(beds, 'ground-detail-orchard-beds', bedMaterial);
  draw(gardenWalks, 'ground-detail-village-walks', material);
  if (pierWalk.indices.length) draw(pierWalk, 'ground-detail-pier-arrival-walk', material);
  const plazaMaterial = material.clone();
  applyMap?.(plazaMaterial, 'downtown-bleatsville');
  draw(storefronts, 'ground-detail-city-frontages', plazaMaterial);
  const slabMaterial = material.clone();
  applyMap?.(slabMaterial, 'crane-yard');
  draw(apron, 'ground-detail-crane-apron', slabMaterial);
  draw(stripes, 'crane-yard-bay-markings', material);
  draw(water, 'ground-detail-crane-puddles', new THREE.MeshPhongMaterial({
    vertexColors: true, side: THREE.DoubleSide, shininess: 48, specular: 0x666860,
    transparent: true, opacity: .89, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  }));
  return group;
}
