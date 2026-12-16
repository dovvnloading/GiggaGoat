import * as THREE from 'three';

// Remember lens vertices, not world positions. A lantern may be rotated, placed
// in a sleigh and then merged into a town block before it reaches the scene.
interface Lens { first: number; end: number }
const lenses = new WeakMap<THREE.BufferGeometry, Lens[]>();

export function markLens(geometry: THREE.BufferGeometry): void {
  lenses.set(geometry, [{ first: 0, end: geometry.getAttribute('position').count }]);
}

export function mergeLenses(target: THREE.BufferGeometry, parts: THREE.BufferGeometry[]): void {
  const ranges: Lens[] = [];
  let offset = 0;
  for (const part of parts) {
    for (const range of lenses.get(part) ?? []) ranges.push({ first: range.first + offset, end: range.end + offset });
    offset += part.getAttribute('position').count;
  }
  if (ranges.length) lenses.set(target, ranges);
}

type Uniform = { value: number };

/** Depth-tested, soft glints from the actual bulb positions. No bloom pass or
 * point lights. Each batch shares the visibility and dimmer of its parent. */
export function festivalGlow(clock: Uniform, night: Uniform, geometries: Set<THREE.BufferGeometry>,
  resources: Set<THREE.Texture | THREE.Material>) {
  const height = { value: 720 }, drawingSize = new THREE.Vector2();
  const materials = new Map<Uniform, THREE.ShaderMaterial>();
  function glass(level: Uniform): THREE.ShaderMaterial {
    const cached = materials.get(level);
    if (cached) return cached;
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      uniforms: { clock, night, height, level },
      vertexShader: `
        uniform float clock, height, level, night;
        attribute vec3 tint;
        attribute float radius;
        varying vec3 hue;
        void main() {
          vec4 eye = modelViewMatrix * vec4(position, 1.);
          float r = radius * length(modelViewMatrix[0].xyz);
          float pulse = .92 + .08 * sin(clock * 1.7 + position.x * 4. + position.z);
          float reach = 1. - smoothstep(48., 110., -eye.z);
          hue = tint * pulse * reach * (.14 + .86 * night) * min(1.5, level);
          // Bring the veil just ahead of its own glass, still behind nearer branches.
          eye.z += 1.46 * r;
          gl_Position = projectionMatrix * eye;
          gl_PointSize = clamp(5.8 * r * height * projectionMatrix[1][1] / max(.1, -eye.z), 1., 160.);
        }`,
      fragmentShader: `
        varying vec3 hue;
        void main() {
          vec2 p = gl_PointCoord * 2. - 1.;
          float d = dot(p,p);
          float veil = exp(-5. * d) * .32 + exp(-26. * d) * .64;
          float rays = exp(-47. * min(abs(p.x),abs(p.y))) * .32;
          gl_FragColor = vec4(hue, (veil + rays) * max(0., 1. - d));
        }`,
    });
    resources.add(material); materials.set(level, material);
    return material;
  }
  return (mesh: THREE.Mesh, level: Uniform) => {
    const ranges = lenses.get(mesh.geometry);
    if (!ranges?.length) return;
    const source = mesh.geometry.getAttribute('position'), colours = mesh.geometry.getAttribute('color');
    const p: number[] = [], tint: number[] = [], radii: number[] = [];
    const box = new THREE.Box3(), v = new THREE.Vector3();
    for (const { first, end } of ranges) {
      box.makeEmpty();
      for (let i = first; i < end; i++) box.expandByPoint(v.fromBufferAttribute(source, i));
      box.getCenter(v); p.push(v.x, v.y, v.z);
      box.getSize(v); radii.push(Math.max(v.x, v.z, v.y * .78) * .48);
      v.fromBufferAttribute(colours, first);
      tint.push(Math.sqrt(v.x), Math.sqrt(v.y), Math.sqrt(v.z));
    }
    const dots = new THREE.BufferGeometry();
    dots.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    dots.setAttribute('tint', new THREE.Float32BufferAttribute(tint, 3));
    dots.setAttribute('radius', new THREE.Float32BufferAttribute(radii, 1));
    geometries.add(dots);
    const points = new THREE.Points(dots, glass(level));
    points.name = mesh.name + '-glints';
    points.onBeforeRender = renderer => { height.value = renderer.getDrawingBufferSize(drawingSize).y; };
    mesh.add(points);
    return { dots, ranges };
  };
}
