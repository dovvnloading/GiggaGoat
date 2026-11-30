import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';

export type GeometryDetail = 'full' | 'near' | 'far';
export interface SoftwareGeometry {
  sources: Uint32Array;
  positions: Float32Array;
  uvs?: Float32Array;
  corners: Uint32Array;
  normals: Float32Array;
  colours?: Float32Array;
  materials: Uint16Array;
}

const cache = new WeakMap<THREE.BufferGeometry, Map<GeometryDetail, SoftwareGeometry>>();
let canSimplify = false;
if (MeshoptSimplifier.supported) {
  void MeshoptSimplifier.ready.then(() => { canSimplify = true; }, () => {});
}

/** A post, a rail and a lamp fitting can all be separate parts of one mesh.
 * Collapse connected edges within a bounded error so thin parts keep their silhouettes. */
function simplify(geometry: THREE.BufferGeometry, indices: Uint32Array, detail: GeometryDetail): Uint32Array {
  if (detail === 'full' || indices.length < 360) return indices;
  const position = geometry.getAttribute('position');
  const colour = geometry.getAttribute('color'), uv = geometry.getAttribute('uv');
  const stride = (colour ? 3 : 0) + (uv ? 2 : 0);
  const positions = new Float32Array(position.count * 3);
  const attributes = new Float32Array(position.count * stride);
  let j = 0;
  for (let i = 0; i < position.count; i++) {
    positions[3 * i] = position.getX(i);
    positions[3 * i + 1] = position.getY(i);
    positions[3 * i + 2] = position.getZ(i);
    if (colour) {
      attributes[j++] = colour.getX(i);
      attributes[j++] = colour.getY(i);
      attributes[j++] = colour.getZ(i);
    }
    if (uv) { attributes[j++] = uv.getX(i); attributes[j++] = uv.getY(i); }
  }
  const target = 3 * Math.max(12, Math.floor(indices.length / 3 * (detail === 'near' ? .45 : .14)));
  const error = detail === 'near' ? .0035 : .018;
  if (!stride) return MeshoptSimplifier.simplify(indices, positions, 3, target, error)[0];
  const weights = [...(colour ? [.6, .6, .6] : []), ...(uv ? [1, 1] : [])];
  return MeshoptSimplifier.simplifyWithAttributes(indices, positions, 3, attributes, stride, weights,
    null, target, error, ['Permissive'])[0];
}

export function softwareGeometry(geometry: THREE.BufferGeometry, detail: GeometryDetail): SoftwareGeometry {
  if (!canSimplify) detail = 'full';
  let levels = cache.get(geometry);
  if (!levels) { levels = new Map(); cache.set(geometry, levels); }
  const existing = levels.get(detail);
  if (existing) return existing;
  const position = geometry.getAttribute('position'), colour = geometry.getAttribute('color');
  // Painted district cells maintain a GPU index of the current camera's
  // buildings. Cache the complete triangle list for the software rasterizer,
  // which performs its own projection and clipping on every frame.
  const viewDependent = geometry.userData.viewDependentIndex === true;
  const index = viewDependent ? geometry.userData.fullSurfaceIndex as THREE.BufferAttribute | undefined : geometry.index;
  const count = index?.count ?? position.count;
  const range = viewDependent ? { start: 0, count } : geometry.drawRange;
  const groups = geometry.groups.length ? geometry.groups : [{ start: 0, count, materialIndex: 0 }];
  const sources: number[] = [], corners: number[] = [], normals: number[] = [];
  const colours: number[] = [], materials: number[] = [];
  const remap = new Map<number, number>();
  const uv = geometry.getAttribute('uv');
  // Baked scenery commonly repeats all three positions for each flat-shaded
  // face. Transform coincident corners once while retaining every face's paint.
  const weld = !index && !geometry.getAttribute('skinIndex') &&
    !geometry.morphAttributes.position ? new Map<string, number>() : undefined;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (const group of groups) {
    const start = Math.max(group.start, range.start);
    const end = Math.min(group.start + group.count, range.start + range.count, count);
    if (start >= end) continue;
    const indices = Uint32Array.from({ length: end - start }, (_, i) => index?.getX(start + i) ?? start + i);
    const faces = simplify(geometry, indices, detail);
    for (let k = 0; k < faces.length; k++) {
      const i = faces[k]!;
      let mapped = remap.get(i);
      if (mapped === undefined) {
        const key = weld ? [position.getX(i), position.getY(i), position.getZ(i),
          uv?.getX(i), uv?.getY(i)].join(',') : undefined;
        mapped = key === undefined ? undefined : weld!.get(key);
        if (mapped === undefined) {
          mapped = sources.length;
          sources.push(i);
          if (key !== undefined) weld!.set(key, mapped);
        }
        remap.set(i, mapped);
      }
      corners.push(mapped);
    }
    for (let k = 0; k + 2 < faces.length; k += 3) {
      const i = faces[k]!, j = faces[k + 1]!, l = faces[k + 2]!;
      a.fromBufferAttribute(position, i);
      b.fromBufferAttribute(position, j).sub(a);
      c.fromBufferAttribute(position, l).sub(a);
      b.cross(c).normalize();
      normals.push(b.x, b.y, b.z);
      if (colour) colours.push((colour.getX(i) + colour.getX(j) + colour.getX(l)) / 3,
        (colour.getY(i) + colour.getY(j) + colour.getY(l)) / 3,
        (colour.getZ(i) + colour.getZ(j) + colour.getZ(l)) / 3);
      materials.push(group.materialIndex ?? 0);
    }
  }
  const positions = new Float32Array(sources.length * 3);
  const uvs = uv ? new Float32Array(sources.length * 2) : undefined;
  for (let i = 0; i < sources.length; i++) {
    const source = sources[i]!;
    positions[3 * i] = position.getX(source);
    positions[3 * i + 1] = position.getY(source);
    positions[3 * i + 2] = position.getZ(source);
    if (uvs) { uvs[2 * i] = uv.getX(source); uvs[2 * i + 1] = uv.getY(source); }
  }
  const result: SoftwareGeometry = { sources: Uint32Array.from(sources), positions, uvs,
    corners: Uint32Array.from(corners),
    normals: Float32Array.from(normals), colours: colour ? Float32Array.from(colours) : undefined,
    materials: Uint16Array.from(materials) };
  levels.set(detail, result);
  return result;
}
