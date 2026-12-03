import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ROOFTOP_DECK_PREFIX, ROOFTOP_SPAN_PREFIX } from './rooftop-course';
import type { IslandData } from './types';

/** The public balconies and their warehouse gangways follow the authored courier collision surfaces. */
export function rooftopCatwalk(island: IslandData) {
  const props = island.props.filter(
    (p) => p.id.startsWith(ROOFTOP_DECK_PREFIX) || p.id.startsWith(ROOFTOP_SPAN_PREFIX),
  );
  if (!props.length) return;
  const pieces: T.BufferGeometry[] = [];
  const scale = island.size / 600,
    anchor = props[0]!.transform.position;
  const steel = 0x51696a,
    dark = 0x3a5055,
    cap = 0xb1b7a1,
    wood = 0xae8965;
  function beam(x: number, y: number, z: number, w: number, h: number, d: number, color: number, angle = 0) {
    const g = new T.BoxGeometry(w, h, d);
    g.rotateX(angle);
    g.translate(x - anchor.x, y - anchor.y, z - anchor.z);
    const col = new T.Color(color),
      n = g.attributes.position!.count,
      data = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.toArray(data, i * 3);
    g.setAttribute('color', new T.BufferAttribute(data, 3));
    pieces.push(g);
  }
  for (const p of props) {
    const at = p.transform.position,
      w = p.size.x,
      l = p.size.z;
    const span = p.id.startsWith(ROOFTOP_SPAN_PREFIX);
    const slope = span ? (p.size.y / l) * Math.cos(p.transform.rotationY) : 0;
    const angle = -Math.atan(slope),
      length = l / Math.cos(angle);
    const top = at.y + (span ? 0 : p.size.y / 2);
    const surface = (z: number) => top + slope * (z - at.z);
    // The walkable surface stays at the old collider; the underside reveals its structure.
    // A continuous inset timber bed carries the parcel across the narrow plank seams.
    const topOffsetY = 0.06 * scale * Math.cos(angle);
    const topOffsetZ = 0.06 * scale * Math.sin(angle);
    beam(at.x, top - topOffsetY - 0.007 * scale, at.z - topOffsetZ, w, 0.12 * scale, length, dark, angle);
    const planks = Math.max(2, Math.ceil(length / (0.57 * scale)));
    for (let i = 0; i < planks; i++) {
      const z = at.z + ((i + 0.5) / planks - 0.5) * l;
      beam(
        at.x,
        surface(z) - topOffsetY,
        z - topOffsetZ,
        w,
        0.12 * scale,
        length / planks - 0.016 * scale,
        i % 3 === 0 ? 0xbd9b73 : wood,
        angle,
      );
    }
    for (const side of [-1, 1]) {
      const x = at.x + side * (w / 2 - 0.15 * scale);
      beam(x, top - 0.23 * scale, at.z, 0.185 * scale, 0.29 * scale, length, dark, angle);
      beam(x, top - 0.36 * scale, at.z, 0.28 * scale, 0.064 * scale, length, steel, angle);
      if (!span)
        for (const t of [-0.38, 0.38]) {
          // Posts disappear into the actual roof behind its parapet, including roofs with inset terraces.
          const z = at.z + t * l;
          const seat = x + (at.x <= anchor.x ? -1 : 1) * .42 * scale;
          beam(seat, top - 1.17 * scale, z, .19 * scale, 2.05 * scale, .19 * scale, steel);
          beam((x + seat) / 2, top - .37 * scale, z, .63 * scale, .20 * scale, .28 * scale, dark);
          beam(x, top - 0.28 * scale, z, 0.31 * scale, 0.37 * scale, 0.47 * scale, cap);
          beam(
            x,
            top - 0.88 * scale,
            z + Math.sign(t) * 0.45 * scale,
            0.12 * scale,
            0.13 * scale,
            1.46 * scale,
            steel,
            -Math.sign(t) * 0.72,
          );
        }
    }
    // Crossmembers sit underneath the playable lane, clear of parcel and horns.
    for (const t of [-0.38, 0, 0.38]) {
      const z = at.z + l * t;
      beam(at.x, surface(z) - 0.235 * scale, z, w - 0.18 * scale, 0.19 * scale, 0.135 * scale, steel, angle);
    }
  }
  const geo = mergeGeometries(pieces)!;
  pieces.forEach((g) => g.dispose());
  geo.userData.preserveSilhouette = true;
  const mesh = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }));
  mesh.name = 'downtown-rooftop-catwalk';
  mesh.position.copy(anchor);
  mesh.castShadow = mesh.receiveShadow = true;
  return { mesh, ids: props.map((p) => p.id) };
}
