import * as THREE from 'three';

// A welded LOD has its own vertex numbering. Keep the uncropped index tied
// to its exact geometry: Three copies userData when it builds derived meshes.
export const fullSurfaceIndices = new WeakMap<THREE.BufferGeometry, THREE.BufferAttribute>();

/** Keep one GPU draw while hiding whole placements. Each placement owns a
 * contiguous vertex range and emits all of its faces before the next one. */
export function visibleGeometryParts<T>(geometry: THREE.BufferGeometry,
  placements: { endVertex: number; bounds: T }[]): (inView: (bounds: T) => boolean) => boolean {
  const vertices = geometry.getAttribute('position').count;
  const ArrayType = vertices <= 65536 ? Uint16Array : Uint32Array;
  const faces = geometry.index ? new ArrayType(geometry.index.array) : new ArrayType(vertices);
  if (!geometry.index) for (let i = 0; i < vertices; i++) faces[i] = i;
  let end = 0;
  const ranges = placements.map(({ endVertex, bounds }) => {
    while (end < faces.length && faces[end]! < endVertex) end += 3;
    return { end, bounds };
  });
  return visibleIndexParts(geometry, faces, ranges);
}

/** Compact contiguous index ranges, including tiles sharing vertices at their boundaries. */
export function visibleIndexParts<T>(geometry: THREE.BufferGeometry, faces: Uint16Array | Uint32Array,
  parts: { end: number; bounds: T }[]): (inView: (bounds: T) => boolean) => boolean {
  const index = new THREE.BufferAttribute(faces.slice(), 1).setUsage(THREE.DynamicDrawUsage);
  geometry.setIndex(index);
  fullSurfaceIndices.set(geometry, new THREE.BufferAttribute(faces, 1));
  const ranges = parts.map(({ end, bounds }, i) => ({ start: i > 0 ? parts[i-1]!.end : 0, end, bounds, visible: true }));
  return inView => {
    let changed = false;
    for (const range of ranges) {
      const visible = inView(range.bounds);
      if (range.visible !== visible) { range.visible = visible; changed = true; }
    }
    if (!changed) return false;
    let count = 0;
    for (const range of ranges) {
      if (!range.visible) continue;
      index.array.set(faces.subarray(range.start, range.end), count);
      count += range.end - range.start;
    }
    geometry.setDrawRange(0, count);
    index.clearUpdateRanges();
    if (count) index.addUpdateRange(0, count);
    index.needsUpdate = true;
    return true;
  };
}
