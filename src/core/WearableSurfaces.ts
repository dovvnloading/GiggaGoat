import * as T from 'three';

export type Point = [number, number, number];
/** Centre, half-width and half-thickness of a cross section, in metres. */
export type Section = [number, number, number, number, number];

/** A closed sweep with an oval cross-section. The width axis follows the bend
 * without twisting, so a fin can keep its thin edge and a strap its broad face. */
export function shapedSweep(sections: Section[], widthAxis: Point): T.BufferGeometry {
  const sides = 12;
  const centres = sections.map(([x, y, z]) => new T.Vector3(x, y, z));
  const guide = new T.Vector3(...widthAxis).normalize();
  const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
  for (const [row, section] of sections.entries()) {
    const centre = centres[row]!;
    const tangent = centres[Math.min(row + 1, centres.length - 1)]!.clone()
      .sub(centres[Math.max(row - 1, 0)]!).normalize();
    const depth = new T.Vector3().crossVectors(tangent, guide).normalize();
    const width = new T.Vector3().crossVectors(depth, tangent);
    for (let j = 0; j < sides; j++) {
      const angle = j * Math.PI * 2 / sides;
      const point = centre.clone().addScaledVector(width, section[3] * Math.cos(angle))
        .addScaledVector(depth, section[4] * Math.sin(angle));
      positions.push(point.x, point.y, point.z);
      // Fold the unwrap along the thin edges. Both halves meet without a UV seam.
      uvs.push(.5 + .5 * Math.cos(angle), row / (sections.length - 1));
      if (row === 0) continue;
      const a = (row - 1) * sides + j, b = (row - 1) * sides + (j + 1) % sides;
      indices.push(a, b, b + sides, a, b + sides, a + sides);
    }
  }
  const last = (sections.length - 1) * sides;
  for (let j = 1; j < sides - 1; j++) indices.push(0, j + 1, j, last, last + j, last + j + 1);
  const result = new T.BufferGeometry();
  result.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  result.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  result.setIndex(indices);
  result.computeVertexNormals();
  return result;
}

/** Round the normal across the duplicated UV meridian after deforming a lathe. */
export function smoothMeridian(g: T.LatheGeometry, rows: number, segments: number): void {
  g.computeVertexNormals();
  const normals = g.getAttribute('normal');
  const first = new T.Vector3(), last = new T.Vector3();
  for (let row = 0; row < rows; row++) {
    const end = segments * rows + row;
    first.fromBufferAttribute(normals, row).add(last.fromBufferAttribute(normals, end)).normalize();
    normals.setXYZ(row, first.x, first.y, first.z);
    normals.setXYZ(end, first.x, first.y, first.z);
  }
}

/** The pigment atlas already partitions metal, enamel, cloth and leather into
 * quadrants. The same UVs select a surface response in a single opaque draw. */
export function keepsakeFinishMap(): T.DataTexture {
  // DataTexture starts at lower left. StandardMaterial reads G roughness and B metalness.
  const map = new T.DataTexture(new Uint8Array([
    0, 103, 150, 255,  0, 86, 13, 255,
    0, 234, 0, 255,    0, 175, 3, 255,
  ]), 2, 2, T.RGBAFormat);
  map.needsUpdate = true;
  return map;
}
