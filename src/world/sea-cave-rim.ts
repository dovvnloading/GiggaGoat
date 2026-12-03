import * as THREE from 'three';
import type { Vec3 } from './types';

/** A faceted rock shell closes against the buried end of the cave. */
export function seaCaveRim(size: Vec3): THREE.BufferGeometry {
  const opening = [
    [-.31, -.02], [-.31, .24], [-.29, .45], [-.24, .57], [-.15, .66], [-.04, .69],
    [.10, .67], [.22, .61], [.28, .49], [.31, .27], [.31, -.02],
  ];
  const outcrop = [
    [-.62, -.13], [-.67, .21], [-.53, .53], [-.48, .79], [-.37, .90], [-.21, 1.04],
    [.04, .99], [.31, .91], [.45, .76], [.55, .38], [.54, -.15],
  ];
  const passage = opening.map(([x, y]) => new THREE.Vector3(x! * size.x, y! * size.y, -.49 * size.z));
  const rim = opening.map(([x, y], i) => new THREE.Vector3(x! * size.x, y! * size.y,
    (.48 - .04 * Math.sin(i * 1.63)) * size.z));
  const lip = outcrop.map(([x, y], i) => new THREE.Vector3(x! * size.x, y! * size.y,
    (.30 - .40 * Math.max(0, y!) + .065 * Math.sin(i * 2.32)) * size.z));
  const buried = outcrop.map(([x, y], i) => new THREE.Vector3((x! * 1.05 - .045) * size.x,
    (y! + .18 * Math.sin(Math.PI * i / (outcrop.length - 1))) * size.y, -.75 * size.z));
  const shoulder = lip.map((point, i) => point.clone().lerp(rim[i]!, .54)
    .add(new THREE.Vector3(Math.sin(i * 1.88) * .17, Math.cos(i * 2.12) * .18, .15).multiplyScalar(size.z / 5)));
  const rings = [passage, rim, shoulder, lip, buried];
  const positions: number[] = [], colours: number[] = [];
  const stone = [0x555956, 0x6e7771, 0x79827c, 0x68736e].map(colour => new THREE.Color(colour));
  function face(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, band: number, joint: number): void {
    const tone = stone[band]!.clone().multiplyScalar(.94 + .12 * Math.sin(joint * 1.84 + band));
    for (const p of [a, b, c]) {
      positions.push(p.x, p.y, p.z);
      const lamina = .95 + .07 * Math.sin(p.y * 5.3 + p.z * .69 + p.x * 1.1);
      colours.push(tone.r * lamina, tone.g * lamina, tone.b * lamina);
    }
  }
  for (let i = 1; i < rings.length; i++) {
    const from = rings[i - 1]!, to = rings[i]!;
    for (let j = 1; j < from.length; j++) {
      const a = from[j - 1]!, b = from[j]!, c = to[j - 1]!, d = to[j]!;
      face(a, c, b, i - 1, j);
      face(b, c, d, i - 1, j + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.computeVertexNormals();
  return geometry;
}
