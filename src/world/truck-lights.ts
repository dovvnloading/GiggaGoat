import * as THREE from 'three';
import type { DeliveryPose } from './delivery-run';

/** A soft contact patch and two dipped headlamp pools follow the road triangles.
 * Their vertices live in the truck's frame along with its windscreen. */
export function truckGlassAndLights(night: { value: number }) {
  const points: number[] = [],
    rgba: number[] = [],
    lampVertices: number[] = [],
    indices: number[] = [];
  const groundVertices: { x: number; z: number }[] = [];
  function vertex(x: number, y: number, z: number, colour: THREE.Color, a: number, nightOnly: number) {
    points.push(x, y, z);
    rgba.push(colour.r, colour.g, colour.b, a);
    if (nightOnly) lampVertices.push(points.length / 3 - 1);
  }
  function pool(x: number, z: number, w: number, d: number, tint: number, alpha: number, nightOnly = 0) {
    const base = points.length / 3,
      color = new THREE.Color(tint),
      sides = 16;
    groundVertices.push({ x, z });
    vertex(x, 0, z, color, alpha, nightOnly);
    for (const r of [0.6, 1])
      for (let j = 0; j < sides; j++) {
        const angle = (j * 2 * Math.PI) / sides,
          px = x + w * r * Math.cos(angle),
          pz = z + d * r * Math.sin(angle);
        groundVertices.push({ x: px, z: pz });
        vertex(px, 0, pz, color, r === 1 ? 0 : alpha * 0.73, nightOnly);
      }
    for (let j = 0; j < sides; j++) {
      const k = (j + 1) % sides,
        a = base + 1 + j,
        b = base + 1 + k;
      indices.push(base, b, a, a, b, b + sides, a, b + sides, a + sides);
    }
  }
  pool(0, 0, 1.35, 2.62, 0x29282b, 0.41);
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) pool(side * 0.79, end * 1.22, 0.23, 0.38, 0x1a2427, 0.61);
    pool(side * 0.84, 4.27, 0.99, 2.76, 0xfad596, 0.35, 1);
  }
  // Windscreen has a slight rake and tint. The cream pillars support both ends.
  const start = points.length / 3,
    glass = new THREE.Color(0x92c4c7);
  for (const [x, y, z] of [
    [-0.79, 1.29, 1.857],
    [0.79, 1.29, 1.857],
    [0.73, 1.97, 1.71],
    [-0.73, 1.97, 1.71],
  ] as const)
    vertex(x, y, z, glass, y > 1.5 ? 0.26 : 0.12, 0);
  indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  const geo = new THREE.BufferGeometry(),
    positions = new THREE.Float32BufferAttribute(points, 3).setUsage(THREE.DynamicDrawUsage);
  const colors = new THREE.Float32BufferAttribute(rgba, 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', positions);
  geo.setAttribute('color', colors);
  geo.setIndex(indices);
  const mat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  mat.forceSinglePass = true;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'fish-truck-contact-and-glass';
  const local = new THREE.Vector3(),
    inverse = new THREE.Quaternion();
  let lastDistance = -1,
    lastNight = -1;
  return {
    mesh,
    seat(
      p: DeliveryPose,
      scale: number,
      rotation: THREE.Quaternion,
      ground: (x: number, z: number) => number,
    ) {
      if (lastNight !== night.value) {
        for (const i of lampVertices) colors.setW(i, rgba[i * 4 + 3]! * night.value);
        colors.needsUpdate = true;
        lastNight = night.value;
      }
      if (lastDistance === p.distance) return;
      lastDistance = p.distance;
      inverse.copy(rotation).invert();
      const c = Math.cos(p.yaw),
        s = Math.sin(p.yaw);
      groundVertices.forEach((v, i) => {
        const dx = scale * (c * v.x + s * v.z),
          dz = scale * (-s * v.x + c * v.z);
        local
          .set(dx, ground(p.x + dx, p.z + dz) - p.y + 0.019 * scale, dz)
          .multiplyScalar(1 / scale)
          .applyQuaternion(inverse);
        positions.setXYZ(i, local.x, local.y, local.z);
      });
      positions.needsUpdate = true;
    },
  };
}
