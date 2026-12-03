import * as THREE from 'three';
import type { IslandData } from './types';

export function timberDeckGeometry(island: IslandData, prefix: string | readonly string[]): THREE.BufferGeometry | undefined {
  const positions: number[] = [], colors: number[] = [];
  const timber = new THREE.Color(0x996841), alternate = new THREE.Color(0xa6744c);
  const seams = new THREE.Color(0x765135);
  function quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3,
    color: THREE.Color): void {
    for (const v of [a, b, c, a, c, d]) {
      positions.push(v.x, v.y, v.z);
      colors.push(color.r, color.g, color.b);
    }
  }
  const prefixes = typeof prefix === 'string' ? [prefix] : prefix;
  for (const deck of island.colliders) {
    if (deck.shape !== 'convex' || !deck.vertices || !prefixes.some(prefix => deck.id.startsWith(prefix))) continue;
    const origin = new THREE.Vector3().copy(deck.transform.position);
    // Lift the timber skin slightly over the dirt ribbon that reaches the abutments.
    origin.y += .018 * island.size / 600;
    const vertex = (i: number) => new THREE.Vector3().fromArray(deck.vertices!, i * 3).add(origin);
    const [left, leftBase, right, rightBase] = [vertex(0), vertex(1), vertex(2), vertex(3)];
    const [farLeft, farLeftBase, farRight, farRightBase] = [vertex(4), vertex(5), vertex(6), vertex(7)];
    quad(left, farLeft, farLeftBase, leftBase, seams);
    quad(right, rightBase, farRightBase, farRight, seams);
    quad(left, leftBase, rightBase, right, seams);
    quad(farLeft, farRight, farRightBase, farLeftBase, seams);
    quad(leftBase, farLeftBase, farRightBase, rightBase, seams);
    const boards = Math.ceil(deck.size.z / (.52 * island.size / 600));
    for (let i = 0; i < boards; i++) {
      const a = i / boards, b = (i + .95) / boards, end = (i + 1) / boards;
      const span = (from: number, to: number, color: THREE.Color) =>
        quad(left.clone().lerp(farLeft, from), right.clone().lerp(farRight, from),
          right.clone().lerp(farRight, to), left.clone().lerp(farLeft, to), color);
      span(a, b, i % 2 ? alternate : timber);
      span(b, end, seams);
    }
  }
  if (!positions.length) return;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}
