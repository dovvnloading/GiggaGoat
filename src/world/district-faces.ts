import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';

function positionIds(position: THREE.BufferAttribute): Uint32Array {
  // createDistrictLod waits for the WASM module before building its cells.
  if (MeshoptSimplifier.supported) {
    return MeshoptSimplifier.generatePositionRemap(position.array as Float32Array, 3);
  }
  const ids = new Uint32Array(position.count);
  const vertices = new Map<string, number>();
  for (let i = 0; i < position.count; i++) {
    const key = [position.getX(i), position.getY(i), position.getZ(i)].join(',');
    let id = vertices.get(key);
    if (id === undefined) {
      id = i;
      vertices.set(key, id);
    }
    ids[i] = id;
  }
  return ids;
}

/** A painted district cell is one double-sided draw. Keep its first authored
 * triangle at each exact set of three positions, including separately indexed
 * back faces. Retain the winning triangle's original paint, normals and seams. */
export function removeCoincidentDistrictFaces(geometry: THREE.BufferGeometry): void {
  const position = geometry.getAttribute('position') as THREE.BufferAttribute;
  const index = geometry.index;
  const count = index?.count ?? position.count;
  const ids = positionIds(position);
  const output = position.count <= 65536 ? new Uint16Array(count) : new Uint32Array(count);
  // Faces incident to the lowest vertex form a short linked list. Attribute
  // seams don't affect identity, and no rounded coordinates or string keys
  // are allocated per face while preparing the skyline during play.
  const head = new Uint32Array(position.count);
  const next = new Uint32Array(count / 3);
  const middle = new Uint32Array(count / 3);
  const highest = new Uint32Array(count / 3);
  let kept = 0;
  for (let i = 0; i < count; i += 3) {
    const a = index?.getX(i) ?? i;
    const b = index?.getX(i + 1) ?? i + 1;
    const c = index?.getX(i + 2) ?? i + 2;
    const x = ids[a]!, y = ids[b]!, z = ids[c]!;
    const low = Math.min(x, y, z), high = Math.max(x, y, z), mid = x + y + z - low - high;
    let link = head[low]!;
    while (link && (middle[link - 1] !== mid || highest[link - 1] !== high)) link = next[link - 1]!;
    if (link) continue;
    middle[kept] = mid;
    highest[kept] = high;
    next[kept] = head[low]!;
    head[low] = kept + 1;
    output[kept * 3] = a;
    output[kept * 3 + 1] = b;
    output[kept * 3 + 2] = c;
    kept++;
  }
  if (kept * 3 !== count) geometry.setIndex(new THREE.BufferAttribute(output.slice(0, kept * 3), 1));
}
