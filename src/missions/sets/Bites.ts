import * as T from 'three';

/** A copy of a shape with round bites taken out of it. Points inside a bite are pressed onto the bite's own surface and turned the colour of the middle. */
export function bitten(whole: T.BufferGeometry, bites: readonly (readonly [x: number, y: number, z: number, r: number])[], inside: T.Color): T.BufferGeometry {
  const g = whole.clone(), at = g.getAttribute('position') as T.BufferAttribute, up = g.getAttribute('normal') as T.BufferAttribute, hue = g.getAttribute('color') as T.BufferAttribute, p = new T.Vector3(), n = new T.Vector3();
  for (let i = 0; i < at.count; i++) { p.fromBufferAttribute(at, i); for (const [x, y, z, r] of bites) {
    n.set(p.x - x, p.y - y, p.z - z); const d = n.length(); if (d >= r) continue; n.divideScalar(d || 1); const teeth = r * (1 + .05 * Math.sin(Math.atan2(n.y, n.x + n.z) * 9)); p.set(x + n.x * teeth, Math.max(0, y + n.y * teeth), z + n.z * teeth); at.setXYZ(i, p.x, p.y, p.z); up.setXYZ(i, -n.x, -n.y, -n.z); hue?.setXYZ(i, inside.r, inside.g, inside.b);
  } }
  g.computeBoundingSphere(); return g;
}
