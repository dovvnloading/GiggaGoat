import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
type P = [number, number, number];

/** Paint and merge the small carpentry and place settings once per landmark. */
export function workshop() {
  const parts: THREE.BufferGeometry[] = [];
  function part(g: THREE.BufferGeometry, c: number, x: number, y: number, z: number, glow = 0) {
    g.translate(x, y, z);
    g.deleteAttribute('uv');
    if (!g.index) g.setIndex(Array.from({ length: g.getAttribute('position').count }, (_, i) => i));
    const n = g.getAttribute('position').count,
      color = new THREE.Color(c),
      rgb = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) color.toArray(rgb, 3 * i);
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    g.setAttribute('lampGlass', new THREE.Float32BufferAttribute(new Float32Array(n).fill(glow), 1));
    parts.push(g);
  }
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    const g = new THREE.BoxGeometry(w, h, d);
    g.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')));
    part(g, c, x, y, z);
  }
  function oval(x: number, y: number, z: number, w: number, h: number, d: number, c: number, yaw = 0) {
    const g = new THREE.SphereGeometry(1, 10, 7).scale(w / 2, h / 2, d / 2).rotateY(yaw);
    part(g, c, x, y, z);
  }
  function cone(
    x: number,
    y: number,
    z: number,
    rt: number,
    rb: number,
    h: number,
    c: number,
    n = 10,
    glow = 0,
  ) {
    part(new THREE.CylinderGeometry(rt, rb, h, n), c, x, y, z, glow);
  }
  function beam(a: P, b: P, w: number, d: number, c: number, round = false) {
    const v = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const g = round
      ? new THREE.CylinderGeometry(w / 2, w / 2, v.length(), 6)
      : new THREE.BoxGeometry(w, v.length(), d);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()));
    part(g, c, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  }
  function finish(name: string, material: THREE.Material) {
    const geometry = mergeGeometries(parts)!;
    parts.forEach((g) => g.dispose());
    parts.length = 0;
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.receiveShadow = true;
    return mesh;
  }
  return { box, oval, cone, beam, part, finish };
}

export function paintedFinish(night: { value: number }) {
  const paint = new THREE.MeshLambertMaterial({ vertexColors: true });
  paint.onBeforeCompile = (shader) => {
    shader.uniforms.uDinnerNight = night;
    shader.vertexShader =
      'attribute float lampGlass; varying float vDinnerGlass;\n' +
      shader.vertexShader.replace(
        '#include <color_vertex>',
        '#include <color_vertex>\nvDinnerGlass=lampGlass;',
      );
    shader.fragmentShader =
      'uniform float uDinnerNight; varying float vDinnerGlass;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        'outgoingLight+=vDinnerGlass*uDinnerNight*vec3(1.65,1.00,.43);\n#include <opaque_fragment>',
      );
  };
  return paint;
}

/** Keep the painted signs in CPU memory so the renderer can upload them again after a context reset. */
export function signTexture(context: CanvasRenderingContext2D) {
  const { width, height } = context.canvas;
  const pixels = context.getImageData(0, 0, width, height).data;
  const map = new THREE.DataTexture(
    new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.byteLength),
    width,
    height,
  );
  map.flipY = true;
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}
