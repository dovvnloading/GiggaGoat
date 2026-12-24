import * as T from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';

let ready = false;
if (MeshoptSimplifier.supported) void MeshoptSimplifier.ready.then(() => { ready = true; }, () => {});
export const canThin = (): boolean => ready;

/** The same surface with far fewer triangles. It shares the painted vertices, so nothing changes colour.
 * `keep` is the share of triangles to aim for, `slack` how far the surface may move in metres, `paint` how much a painted edge matters.
 * Gives the shape itself back when there is nothing worth saving. */
export function thin(near: T.BufferGeometry, keep: number, slack: number, paint: number, tiny = false): T.BufferGeometry {
  const at = near.getAttribute('position'), colour = near.getAttribute('color'), index = near.index;
  if (!ready || !index || !(at instanceof T.BufferAttribute) || !(colour instanceof T.BufferAttribute) || colour.itemSize !== 3 || !(colour.array instanceof Float32Array)) return near;
  const [kept] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(index.array), at.array as Float32Array, 3, colour.array, 3, [paint, paint, paint], null,
    Math.floor(index.count * keep / 3) * 3, slack, tiny ? ['ErrorAbsolute', 'Permissive', 'Prune'] : ['ErrorAbsolute', 'Permissive']);
  if (!kept.length || kept.length > index.count * .7) return near;
  const far = new T.BufferGeometry();
  for (const [name, attribute] of Object.entries(near.attributes)) far.setAttribute(name, attribute);
  far.setIndex(new T.BufferAttribute(kept, 1)); far.boundingSphere = near.boundingSphere;
  return far;
}
