import * as THREE from 'three';
import type { IslandData, RoadDescriptor } from './types';
import { groundUV, type ApplyGroundMap } from './district-ground';
import { gridSample } from './terrain';
import { downtownVergeData } from './downtown-verge';
import { makeLocalStreets } from './roads';
import { TOON_RAMP } from './visual-props';
import { paintHoofingtonVerge } from './surface-paint';
import { hoofingtonVergeData } from './hoofington-verge';

/**
 * Paint the far Hoofington zebra directly above the graded road slabs: 0.5 m bars
 * laid along the traffic direction, spaced 1 m across the carriageway in a 3 m band.
 * All bars share one BufferGeometry and one draw call.
 */
function buildHoofingtonZebraCrossing(
  road: RoadDescriptor, centre: { x: number; z: number }, scale: number,
): THREE.Mesh {
  const positions: number[] = [];
  const indices: number[] = [];
  const stripeWidth = 0.5 * scale;
  const stripePitch = 1.0 * scale;
  const crossingZ = centre.z - 18 * scale;
  const left = centre.x - road.width / 2;
  const right = centre.x + road.width / 2;

  // The asphalt in buildRoads sits 0.20 m above the graded centreline;
  // 0.02 m clearance and polygon offset avoid coplanar flicker.
  function surfaceY(z: number): number {
    for (let i = 1; i < road.points.length; i++) {
      const a = road.points[i - 1]!, b = road.points[i]!;
      if (z <= b.z || i === road.points.length - 1) {
        const t = THREE.MathUtils.clamp((z - a.z) / (b.z - a.z), 0, 1);
        return THREE.MathUtils.lerp(a.y, b.y, t) + 0.22;
      }
    }
    return road.points[road.points.length - 1]!.y + 0.22;
  }

  const near = crossingZ - 1.5 * scale, far = crossingZ + 1.5 * scale;
  const bars = Math.max(1, Math.floor((right - left - 0.4 * scale) / stripePitch));
  const first = (left + right) / 2 - (bars - 1) * stripePitch / 2;
  for (let i = 0; i < bars; i++) {
    const x = first + i * stripePitch;
    const west = x - stripeWidth / 2, east = x + stripeWidth / 2;
    const base = positions.length / 3;
    positions.push(
      west, surfaceY(near), near,
      east, surfaceY(near), near,
      west, surfaceY(far), far,
      east, surfaceY(far), far,
    );
    indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  const material = new THREE.MeshLambertMaterial({
    color: 0xffffff, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'hoofington-zebra-crossing';
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return mesh;
}

/** Shared vertices along each grade interval keep adjoining surfaces flush. */
function buildHoofingtonVerge(
  island: IslandData, road: RoadDescriptor, group: THREE.Group, scale: number,
): void {
  const { positions, indices, section } = hoofingtonVergeData(island, road);
  const palette = [0xf2e9cf, 0xdcd4ba, 0xf2e6ce].map(color => new THREE.Color(color));
  const colors: number[] = [];
  for (let i = 1; i < section.length; i += 2) {
    const { r, g, b } = palette[section[i]!]!;
    colors.push(r, g, b);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('hoofingtonVerge', new THREE.Float32BufferAttribute(section, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  const material = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: TOON_RAMP });
  paintHoofingtonVerge(material, scale);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'hoofington-street-verge';
  mesh.receiveShadow = true;
  group.add(mesh);
}

function downtownMaterial(color: number): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({ color, gradientMap: TOON_RAMP,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
}

/** Extend each grade through the adjoining curb, sidewalk, and pavement paint. */
function buildDowntownVerge(island: IslandData, road: RoadDescriptor, group: THREE.Group, scale: number,
  applyMap?: ApplyGroundMap): void {
  const { walk, kerb, lines } = downtownVergeData(island, road);
  for (const [surface, name, color] of [
    [walk, 'paved-village-sidewalks', 0xdcd4ba], [kerb, 'raised-stone-curbs', 0xf2e6ce],
    [lines, 'two-lane-edge-stripes', 0xf2e9cf],
  ] as const) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(surface.positions, 3));
    geometry.setIndex(surface.indices);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const material = downtownMaterial(color);
    if (surface === walk) {
      // Half-size pavers: at 3.7 m a tile the Main Street bricks read about a metre long.
      groundUV(geometry, 1.85 * scale);
      applyMap?.(material, 'downtown-bleatsville');
    }
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
}

export function buildStreetDetails(island: IslandData, applyMap?: ApplyGroundMap): THREE.Group {
  const group = new THREE.Group();
  group.name = 'two-lane-streets-and-sidewalks';
  const scale = island.size / 600;
  for (const road of makeLocalStreets(island)) {
    const centre = island.pois.find(p => p.id === road.from)!.center;
    if (road.from === 'hoofington') {
      buildHoofingtonVerge(island, road, group, scale);
      group.add(buildHoofingtonZebraCrossing(road, centre, scale));
      continue;
    }
    buildDowntownVerge(island, road, group, scale, applyMap);
    const crossings = new THREE.InstancedMesh(new THREE.BoxGeometry(), downtownMaterial(0xfaf3dc), 21);
    crossings.name = 'hoofington-and-city-crosswalks';
    crossings.receiveShadow = true;
    const transform = new THREE.Matrix4().makeScale(road.width / 10, .022 * scale, .47 * scale);
    let index = 0;
    for (const offset of [-27, 7, 29]) for (let lane = -3; lane <= 3; lane++) {
      const x = centre.x + lane * road.width / 8, z = centre.z + offset * scale;
      transform.setPosition(x, gridSample(island, x, z) + .224 * scale, z);
      crossings.setMatrixAt(index++, transform);
    }
    crossings.instanceMatrix.needsUpdate = true;
    crossings.computeBoundingSphere();
    group.add(crossings);
  }
  return group;
}
