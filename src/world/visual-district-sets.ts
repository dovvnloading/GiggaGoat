import { finishVehicleKit } from './vehicle-kit';
import { districtTrim } from './district-trim';
import { shadeRelief } from './painted-relief';
import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';
import { skylineGeometry } from './district-lod';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import reserveShapes from './reserve-shapes.json';
import { decodeKitShape, kitShape } from './kit-preview';
import { capeSurface } from './lighthouse-access';
import { groundGrain } from './ground-kit-grain';
import type { IslandData } from './types';
import { collision as hulls, isReserveModel } from './district-kit';
import type { DistrictModel, DistrictSet, SetPiece } from './district-sets';
import type { TerrainFrustum } from './terrain-frustum';
import { visitTerrainFaces } from './route-terrain';

function fitPiece(geometry: THREE.BufferGeometry, piece: SetPiece, anchor: THREE.Vector3, scale: number) {
  geometry.scale(scale, scale, scale);
  if (piece.roll) geometry.rotateZ(piece.roll);
  if (piece.pitch) geometry.rotateX(piece.pitch);
  return geometry.rotateY(piece.yaw).translate(
    piece.bottom.x - anchor.x, piece.bottom.y - anchor.y, piece.bottom.z - anchor.z);
}

// Tile the occupied work area in its local orientation. Project the kit tops onto
// the actual terrain triangles, keeping the finished surface at ground level.
function siteFloor(set: DistrictSet, island: IslandData, anchor: THREE.Vector3): THREE.BufferGeometry[] {
  const timber = set.district === 'baa-ardwalk';
  if (!timber && set.district !== 'downtown-bleatsville' && set.district !== 'the-dam') return [];
  const first = set.pieces[0]!, yaw = first.yaw;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const scale = island.size / 600;
  const bounds = new THREE.Box2();
  for (const p of set.pieces) {
    const span = hulls[p.model].span;
    const pc = Math.cos(p.yaw), ps = Math.sin(p.yaw);
    for (const u of [-.5, .5]) for (const v of [-.5, .5]) {
      const a = u * p.length * span[0]!, b = v * p.length * span[2]!;
      const x = p.bottom.x - anchor.x + a * pc + b * ps, z = p.bottom.z - anchor.z - a * ps + b * pc;
      bounds.expandByPoint(new THREE.Vector2(c * x - s * z, s * x + c * z));
    }
  }
  bounds.expandByScalar(.48 * scale);
  const size = bounds.getSize(new THREE.Vector2());
  const nx = Math.ceil(size.x / (1.6 * scale)), nz = Math.ceil(size.y / (1.6 * scale));
  const dx = size.x / nx, dz = size.y / nz;
  const source = kitShape(timber ? 'boardwalkPlanks' : 'pavingTile');
  const top = source.boundingBox!.max.y;
  const tint = new THREE.Color(set.district === 'the-dam' ? 0x9b9c91 : 0xc1b297);
  const parts: THREE.BufferGeometry[] = [];
  if (timber) {
    const positions: number[] = [], colors: number[] = [];
    const tint = new THREE.Color(0x8e6e51);
    const corners = [bounds.min, new THREE.Vector2(bounds.max.x, bounds.min.y), bounds.max,
      new THREE.Vector2(bounds.min.x, bounds.max.y)].map(p => ({
      x: anchor.x + c * p.x + s * p.y, z: anchor.z - s * p.x + c * p.y,
    }));
    visitTerrainFaces(island, corners, polygon => {
      for (let i = 2; i < polygon.length; i++) for (const { x, z } of [polygon[0]!, polygon[i]!, polygon[i - 1]!]) {
        positions.push(x - anchor.x, capeSurface(island, x, z) - anchor.y + .025 * scale, z - anchor.z);
        colors.push(tint.r, tint.g, tint.b);
      }
    });
    const backing = new THREE.BufferGeometry();
    backing.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    backing.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    backing.computeVertexNormals();
    parts.push(backing);
  }
  for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++) {
    const tile = source.clone();
    const pos = tile.getAttribute('position'), colors = tile.getAttribute('color');
    for (let i = 0; i < pos.count; i++) {
      const u = bounds.min.x + dx * (ix + .5) + pos.getX(i) * (dx - .019 * scale);
      const v = bounds.min.y + dz * (iz + .5) + pos.getZ(i) * (dz - .019 * scale);
      const x = c * u + s * v, z = -s * u + c * v;
      const h = capeSurface(island, anchor.x + x, anchor.z + z);
      pos.setXYZ(i, x, h - anchor.y + .037 * scale + (pos.getY(i) - top) * scale, z);
      if (timber) {
        // Sun-bleached boards retain the kit's knots and end-grain colours.
        const r = colors.getX(i), g = colors.getY(i), b = colors.getZ(i);
        const luma = .21 * r + .72 * g + .07 * b;
        colors.setXYZ(i, .65 * r + .35 * luma, .65 * g + .35 * luma, .65 * b + .35 * luma);
      } else {
        const grain = .87 + .12 * groundGrain(ix + .34, iz + .67, 3);
        colors.setXYZ(i, tint.r * grain, tint.g * grain, tint.b * grain);
      }
    }
    tile.computeVertexNormals();
    parts.push(tile);
  }
  source.dispose();
  return parts;
}

/** One draw per workshop, market or landing, including on the software renderer. */
export function districtSetVisuals(sets: DistrictSet[], gameplaySelectsCasters = false, island?: IslandData, streetYards = false,
  strikerLift?: (piece: SetPiece) => number) {
  const group = new THREE.Group();
  group.name = streetYards ? 'neighborhood-yards' : 'island-kit-districts';
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const sources = new Map<DistrictModel, THREE.BufferGeometry>();
  const weights: { mesh: THREE.Mesh; piece: SetPiece; rail: THREE.Vector3 }[] = [];
  const entries = sets.map(set => {
    const anchor = new THREE.Vector3().copy(set.pieces[0]!.bottom);
    const parts = set.pieces.map(piece => {
      let geometry = sources.get(piece.model);
      if (!geometry) {
        geometry = isReserveModel(piece.model) ? decodeKitShape(reserveShapes[piece.model]) : kitShape(`district-${piece.model}`);
        geometry=districtTrim(piece.model,geometry);
        if (/^(tractor|loader|truck|delivery|canoe|skiff|harvestCart|farmWagon)$/.test(piece.model))
          geometry = finishVehicleKit(piece.model, geometry);
        else if (/^(chickenCoop|farm-hen-house|farm-birdhouse|produceStall|drinks|snack|market|shoreOffice|expedition|openTent|sandShelter|mill|pump|town-bus-shelter|fishStand|fair-candyfloss-cart|town-espresso-cart|town-hand-truck|works-hose-cart)$/.test(piece.model))
          shadeRelief(geometry);
        sources.set(piece.model, geometry);
      }
      return fitPiece(geometry.clone(), piece, anchor, piece.length);
    });
    if (island) parts.push(...siteFloor(set, island, anchor));
    const geometry = mergeGeometries(parts)!;
    geometry.userData.preserveSilhouette = true;
    for (const part of parts) part.dispose();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'kit-set-' + set.district + '-' + set.name;
    mesh.position.copy(anchor);
    for (const piece of set.pieces) {
      if (piece.model !== 'fair-strength-tester') continue;
      const shape = fitPiece(decodeKitShape(reserveShapes.strikerWeight), piece, anchor, piece.length);
      const weight = new THREE.Mesh(shape, material);
      weight.name = 'high-striker-sliding-weight';
      mesh.add(weight);
      const rail = new THREE.Vector3(0, 1, 0).applyEuler(
        new THREE.Euler(piece.pitch ?? 0, piece.yaw, piece.roll ?? 0, 'YXZ'));
      weights.push({ mesh: weight, piece, rail });
    }
    // A yard with a tractor or a tent merits a silhouette. Low display tables and
    // roadside produce receive the sun shadow without costing a depth pass.
    const casts = set.pieces.some(piece => piece.length * hulls[piece.model].span[1]! >= 1.8);
    mesh.castShadow = gameplaySelectsCasters && casts;
    mesh.receiveShadow = true;
    mesh.userData.district = set.district;
    mesh.userData.kitDetail = 'full';
    group.add(mesh);
    geometry.computeBoundingBox();
    const bounds = geometry.boundingBox!.clone().translate(anchor);
    const centre = bounds.getCenter(new THREE.Vector3()), size = bounds.getSize(new THREE.Vector3());
    const range = streetYards ? Math.max(65, 18 * Math.max(...set.pieces.map(p => p.length))) : 210;
    return { mesh, geometry, distant: geometry, bounds, casts, range, centre, size, top: bounds.max.y };
  });
  for (const source of sources.values()) source.dispose();
  let disposed = false;
  const scale = (island?.size ?? 600) / 600;
  if (MeshoptSimplifier.supported) void MeshoptSimplifier.ready.then(() => {
    if (disposed) return;
    for (const entry of entries) {
      if (entry.geometry.getAttribute('position').count < 900) continue;
      // Small market wares and yard furniture retain their paint, footprint
      // and silhouette. Collapse details below a few centimetres across the street.
      entry.distant = skylineGeometry(entry.geometry, .20, .055 * scale);
    }
  });

  return {
    group,
    update(camera: THREE.Vector3, frustum?: TerrainFrustum) {
      if (disposed) return false;
      for (const { mesh, piece, rail } of weights) mesh.position.copy(rail).multiplyScalar(strikerLift?.(piece) ?? 0);
      let shadowChanged = false;
      for (const entry of entries) {
        const distance = entry.mesh.position.distanceToSquared(camera);
        const previouslyCasting = entry.mesh.visible && entry.mesh.castShadow;
        if (!gameplaySelectsCasters) entry.mesh.castShadow = entry.casts && distance < (streetYards ? 15 : 32) ** 2;
        // From a rooftop or the World Lab overview, markets and fishing sheds
        // still read as destinations at the ends of the nearby paths.
        const aerial = streetYards ? Math.max(0, camera.y - entry.top - 32 * (island?.size ?? 600) / 600) : 0;
        entry.mesh.visible = distance < (entry.range + 1.45 * aerial) ** 2 &&
          !frustum?.occludes(entry.centre.x, entry.centre.z, entry.size.x / 2, entry.size.z / 2, entry.top);
        if (entry.mesh.visible) {
          const far = entry.bounds.distanceToPoint(camera) > (entry.mesh.geometry === entry.geometry ? 37 : 32) * scale;
          const geometry = far ? entry.distant : entry.geometry;
          if (entry.mesh.geometry !== geometry && entry.mesh.castShadow) shadowChanged = true;
          entry.mesh.geometry = geometry;
          entry.mesh.userData.kitDetail = geometry === entry.geometry ? 'full' : 'distant';
        }
        if (previouslyCasting !== (entry.mesh.visible && entry.mesh.castShadow)) shadowChanged = true;
      }
      return shadowChanged;
    },
    dispose() {
      disposed = true;
      for (const { geometry, distant } of entries) {
        geometry.dispose();
        if (distant !== geometry) distant.dispose();
      }
      for (const weight of weights) weight.mesh.geometry.dispose();
      group.removeFromParent();
      material.dispose();
    },
  };
}
