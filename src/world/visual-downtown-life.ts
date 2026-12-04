import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { IslandData, Vec3 } from './types';
import { DOWNTOWN_MODELS, makeDowntownPlacements } from './visual-downtown';
import { bakeLibraryGeometry } from './visual-hoofington';
import { fitLibraryModel } from './library-fit';
import { publicAssetUrl } from './public-assets';
import { sampleEnvironmentWind } from './environment-wind';

const CUP = 'assets/library/kenney/food-kit/cup-coffee.glb';
// Measured from the shipped fountain GLB, including its two water surfaces.
const FOUNTAIN_NATIVE = new THREE.Vector3(2, .480000019, 2);
const TABLE_NATIVE = new THREE.Vector3(.6928203, .366733961, .8);

export interface DowntownLifeAnchors {
  fountain: { position: Vec3; scale: number; basinY: number; nozzleY: number; radius: number } | null;
  tables: { position: Vec3; scale: number }[];
}

/** Derive supports from the same fitted library art, not its larger descriptor envelope. */
export function downtownLifeAnchors(island: IslandData): DowntownLifeAnchors {
  const plan = makeDowntownPlacements(island);
  const source = plan.find(p => p.model === 'fountain');
  let fountain: DowntownLifeAnchors['fountain'] = null;
  if (source) {
    const scale = fitLibraryModel(FOUNTAIN_NATIVE, new THREE.Vector3().copy(source.size), DOWNTOWN_MODELS.fountain).scale.x;
    const floor = source.position.y - source.size.y / 2;
    fountain = { position: { x: source.position.x, y: floor, z: source.position.z }, scale,
      basinY: floor + .143 * scale, nozzleY: floor + .465 * scale, radius: .69 * scale };
  }
  const tables = plan.filter(p => p.model === 'table').map(p => {
    const fit = fitLibraryModel(TABLE_NATIVE, new THREE.Vector3().copy(p.size), DOWNTOWN_MODELS.table);
    return { position: { x: p.position.x, y: p.position.y - p.size.y / 2 + TABLE_NATIVE.y * fit.scale.y,
      z: p.position.z }, scale: island.size / 600 };
  });
  return { fountain, tables };
}

// The kit fountain is a low basin (radius 1, rim .28) with a plain cup (radius .385, top .48).
// A carved two-bowl column, overflow sheets and moving water make it read as a working square
// fountain. Authored in the GLB's native units and scaled with the fitted art.
const COLUMN_PROFILE: readonly (readonly [number, number])[] = [
  [0, .37], [.135, .37], [.14, .41], [.105, .45], [.08, .5], [.07, .56], [.085, .6], [.065, .63],
  [.085, .645], [.17, .672], [.245, .7], [.262, .72], [.25, .732], [.226, .724], [.17, .702], [.09, .692],
  [.055, .7], [.05, .77], [.06, .8], [.045, .825],
  [.06, .835], [.13, .858], [.152, .874], [.142, .883], [.1, .866], [.05, .862],
  [.03, .88], [.045, .905], [.04, .93], [.018, .95], [0, .958],
];
const FINIAL_TOP = .958, TOP_POOL = .877;
const JET_COUNT = 112, PLUME_COUNT = 48;

type Uniform = { value: number };
const WATER_VERTEX = `attribute float edge;
varying vec2 vXZ; varying float vEdge;
void main() {
  vXZ = position.xz; vEdge = edge;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const WATER_FRAGMENT = `uniform float time; uniform float brightness;
varying vec2 vXZ; varying float vEdge;
void main() {
  float r = length(vXZ);
  float rings = .5 + .5 * sin(r * 90.0 - time * 3.2);
  float weave = (.5 + .5 * sin(vXZ.x * 61.0 + time * 1.3)) * (.5 + .5 * sin(vXZ.y * 57.0 - time * 1.1));
  vec3 colour = mix(vec3(.16, .47, .56), vec3(.42, .78, .82), .35 * rings + .3 * smoothstep(vEdge * .7, vEdge, r));
  colour += vec3(.85, .97, 1.0) * pow(weave, 5.0) * .6;
  gl_FragColor = vec4(colour * brightness, .84);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const SHEET_VERTEX = `varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const SHEET_FRAGMENT = `uniform float time; uniform float brightness;
varying vec2 vUv;
void main() {
  float a = vUv.x * 6.2831853;
  float streak = .5 + .5 * sin(a * 36.0 + sin(a * 5.0) * 2.0);
  float flow = .5 + .5 * sin(vUv.y * 28.0 + time * 9.0 + sin(a * 9.0) * 1.5);
  float foam = smoothstep(.22, .0, vUv.y), lip = smoothstep(.88, 1.0, vUv.y);
  float alpha = .2 + .32 * streak * flow + .36 * foam + .18 * lip;
  vec3 colour = mix(vec3(.5, .82, .88), vec3(.94, .99, 1.0), .3 * streak + .6 * foam);
  gl_FragColor = vec4(colour * brightness, clamp(alpha, 0.0, .86));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function fountainCentrepiece(fountain: NonNullable<DowntownLifeAnchors['fountain']>, time: Uniform,
  brightness: Uniform, geometries: Set<THREE.BufferGeometry>, materials: Set<THREE.Material>): THREE.Group {
  const root = new THREE.Group();
  root.name = 'downtown-fountain-centrepiece';
  root.position.set(fountain.position.x, fountain.position.y, fountain.position.z);
  root.scale.setScalar(fountain.scale);
  // One draw each for stone, still water and falling sheets keeps the street draw budget.
  const add = (parts: THREE.BufferGeometry[], material: THREE.Material, name: string, order = 0) => {
    const geometry = mergeGeometries(parts)!;
    for (const part of parts) part.dispose();
    geometries.add(geometry); materials.add(material);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name; mesh.renderOrder = order;
    root.add(mesh);
    return mesh;
  };
  const stone = add([
    new THREE.LatheGeometry(COLUMN_PROFILE.map(([r, y]) => new THREE.Vector2(r, y)), 48),
    // Rounded lips soften the kit's square-cut basin rim and cup edge.
    new THREE.TorusGeometry(.9625, .042, 10, 96).rotateX(Math.PI / 2).translate(0, .28, 0),
    new THREE.TorusGeometry(.335, .052, 10, 48).rotateX(Math.PI / 2).translate(0, .48, 0),
  ], new THREE.MeshStandardMaterial({ color: 0xd8cebd, roughness: .86, metalness: 0 }), 'fountain-carved-column');
  // Receives the square's shadows; casting would add a pass draw at every street camera.
  stone.receiveShadow = true;
  const pool = (inner: number, outer: number, y: number) => {
    const geometry = new THREE.RingGeometry(inner, outer, 64, 1).rotateX(-Math.PI / 2).translate(0, y, 0);
    const count = geometry.getAttribute('position').count;
    geometry.setAttribute('edge', new THREE.BufferAttribute(new Float32Array(count).fill(outer), 1));
    return geometry;
  };
  add([pool(.385, .93, .146), pool(.13, .284, .383), pool(.055, .232, .722), pool(.03, .132, TOP_POOL)],
    new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time, brightness },
      vertexShader: WATER_VERTEX, fragmentShader: WATER_FRAGMENT }), 'fountain-pool-water', 1);
  // Each bowl overflows as a thin moving sheet into the water below it.
  const sheet = (top: number, bottom: number, from: number, to: number) =>
    new THREE.CylinderGeometry(top, bottom, from - to, 48, 1, true).translate(0, (from + to) / 2, 0);
  add([sheet(.153, .17, .874, .722), sheet(.264, .278, .72, .383), sheet(.39, .45, .48, .146)],
    new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { time, brightness }, vertexShader: SHEET_VERTEX, fragmentShader: SHEET_FRAGMENT }),
    'fountain-overflow-sheets', 2);
  return root;
}

function disposeSource(asset: GLTF): void {
  const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  asset.scene.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return;
    geometries.add(node.geometry);
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
      materials.add(material);
      for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value);
    }
  });
  for (const item of geometries) item.dispose();
  for (const item of materials) item.dispose();
  for (const item of textures) item.dispose();
}

export function buildDowntownLifeVisuals(island: IslandData) {
  const group = new THREE.Group();
  group.name = 'downtown-fountain-and-service';
  group.userData['ready'] = typeof document === 'undefined';
  const anchors = downtownLifeAnchors(island);
  const centre = island.pois.find(p => p.id === 'downtown-bleatsville')!.center;
  const scale = island.size / 600;
  let disposed = false, cupsReady = false;
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const fountainCount = anchors.fountain ? JET_COUNT + PLUME_COUNT : 0;
  const servings = anchors.tables.flatMap(table => [-1, 1].map(side =>
    ({ ...table.position, z: table.position.z + side * .37 * scale })));
  const steamCount = servings.length * 6;
  const count = fountainCount + steamCount;
  const positions = new Float32Array(count * 3), colours = new Float32Array(count * 3);
  const sizes = new Float32Array(count), opacity = new Float32Array(count);
  const particlesGeometry = new THREE.BufferGeometry();
  particlesGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  particlesGeometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  particlesGeometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
  particlesGeometry.setAttribute('alpha', new THREE.BufferAttribute(opacity, 1).setUsage(THREE.DynamicDrawUsage));
  geometries.add(particlesGeometry);
  const particlesMaterial = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, vertexColors: true,
    uniforms: { brightness: { value: 1 }, viewportScale: { value: 480 } },
    vertexShader: `attribute float size; attribute float alpha;
varying vec3 vColor; varying float vAlpha;
uniform float viewportScale;
void main() {
  vec4 at = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * at;
  gl_PointSize = clamp(size * viewportScale / max(1.0, -at.z), 1.0, 18.0);
  vColor = color; vAlpha = alpha;
}`,
    fragmentShader: `uniform float brightness;
varying vec3 vColor; varying float vAlpha;
void main() {
  float radius = length(gl_PointCoord - .5) * 2.0;
  float alpha = (1.0 - smoothstep(.25, 1.0, radius)) * vAlpha;
  if (alpha < .005) discard;
  gl_FragColor = vec4(vColor * brightness, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
  materials.add(particlesMaterial);
  const particles = new THREE.Points(particlesGeometry, particlesMaterial);
  particles.name = 'fountain-droplets-and-cafe-steam';
  particles.frustumCulled = false;
  group.add(particles);
  for (let i = 0; i < count; i++) {
    const steam = i >= fountainCount;
    colours.set(steam ? [.88, .91, .87] : [.62, .9, .96], i * 3);
    sizes[i] = (steam ? .15 : i < JET_COUNT ? .1 : .085) * scale;
  }
  const rippleGeometry = new THREE.RingGeometry(.93, 1, 24).rotateX(-Math.PI / 2);
  const rippleMaterial = new THREE.MeshBasicMaterial({ color: 0xb9eff2, transparent: true,
    opacity: .34, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  geometries.add(rippleGeometry); materials.add(rippleMaterial);
  const ripples = new THREE.InstancedMesh(rippleGeometry, rippleMaterial, anchors.fountain ? 8 : 1);
  ripples.name = 'fountain-impact-ripples';
  ripples.count = anchors.fountain ? 8 : 0;
  ripples.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  ripples.frustumCulled = false;
  group.add(ripples);
  const ripple = new THREE.Object3D(), rippleColour = new THREE.Color();
  const wind = sampleEnvironmentWind(0, island.seed);
  const waterTime = { value: 0 }, waterBrightness = { value: 1 };
  if (anchors.fountain) group.add(fountainCentrepiece(anchors.fountain, waterTime, waterBrightness, geometries, materials));

  if (typeof document !== 'undefined') {
    const loader = new GLTFLoader();
    void loader.loadAsync(publicAssetUrl(CUP)).then(asset => {
      try {
        if (disposed) return;
        const coffeePlan = servings.map(point => ({ model: 'coffee', yaw: .3,
          size: { x: .24 * scale, y: .17 * scale, z: .24 * scale },
          position: { ...point, y: point.y + .085 * scale } }));
        const geometry = bakeLibraryGeometry(coffeePlan, new Map([['coffee', asset.scene]]), undefined, { coffee: CUP });
        if (!geometry) return;
        const material = new THREE.MeshToonMaterial({ vertexColors: true });
        geometries.add(geometry); materials.add(material);
        const cups = new THREE.Mesh(geometry, material);
        cups.name = 'cafe-coffee-service';
        cups.receiveShadow = true;
        group.add(cups);
        cupsReady = true;
      } finally { disposeSource(asset); }
    }).catch(error => {
      if (!disposed) console.warn('Cafe service art unavailable:', error);
    }).finally(() => {
      group.userData['ready'] = true;
    });
  }

  return {
    group,
    anchors,
    update(time: number, daylight: number, rain: number, camera: THREE.Vector3): void {
      if (disposed || !Number.isFinite(time)) return;
      const distance = Math.hypot(camera.x - centre.x, camera.z - centre.z);
      group.visible = distance < (group.visible ? 235 : 215) * scale;
      if (!group.visible) return;
      particlesMaterial.uniforms['brightness']!.value = .34 + .66 * daylight;
      waterTime.value = time % 600;
      waterBrightness.value = .34 + .66 * daylight;
      sampleEnvironmentWind(time, island.seed, rain, centre.x, centre.z, wind);
      if (anchors.fountain) {
        const f = anchors.fountain;
        // Four spouts at the column foot arc over the cup lip into the basin.
        for (let i = 0; i < JET_COUNT; i++) {
          const nozzle = i % 4, angle = nozzle * Math.PI / 2 + Math.PI / 4;
          const phase = (time * .76 + Math.floor(i / 4) / (JET_COUNT / 4) + nozzle * .071) % 1;
          const radius = (.12 + .45 * phase) * f.scale;
          positions[i * 3] = f.position.x + Math.cos(angle) * radius + wind.x * .007 * phase;
          positions[i * 3 + 1] = f.nozzleY + Math.sin(Math.PI * phase) * .24 * f.scale + (f.basinY - f.nozzleY) * phase;
          positions[i * 3 + 2] = f.position.z + Math.sin(angle) * radius + wind.z * .007 * phase;
          opacity[i] = .82;
        }
        // A crown plume bubbles up from the finial and falls back into the top bowl.
        for (let j = 0; j < PLUME_COUNT; j++) {
          const i = JET_COUNT + j, angle = j * 2.39996;
          const phase = (time * .9 + j / PLUME_COUNT) % 1;
          const radius = (.015 + .1 * phase) * f.scale;
          positions[i * 3] = f.position.x + Math.cos(angle) * radius;
          positions[i * 3 + 1] = f.position.y + (FINIAL_TOP + .14 * Math.sin(Math.PI * phase) -
            (FINIAL_TOP - TOP_POOL) * phase) * f.scale;
          positions[i * 3 + 2] = f.position.z + Math.sin(angle) * radius;
          opacity[i] = .7;
        }
        for (let i = 0; i < 8; i++) {
          const angle = (i % 4) * Math.PI / 2 + Math.PI / 4;
          const phase = (time * .76 + Math.floor(i / 4) * .5) % 1;
          ripple.position.set(f.position.x + Math.cos(angle) * .57 * f.scale, f.basinY + .008,
            f.position.z + Math.sin(angle) * .57 * f.scale);
          const radius = (.025 + phase * .085) * f.scale;
          ripple.scale.set(radius, 1, radius);
          ripple.updateMatrix();
          ripples.setMatrixAt(i, ripple.matrix);
          rippleColour.setScalar((1 - phase) * (.4 + .6 * daylight));
          ripples.setColorAt(i, rippleColour);
        }
        ripples.instanceMatrix.needsUpdate = true;
        if (ripples.instanceColor) ripples.instanceColor.needsUpdate = true;
      }
      for (let t = 0; t < servings.length; t++) {
        const cup = servings[t]!;
        for (let j = 0; j < 6; j++) {
          const i = fountainCount + t * 6 + j;
          const phase = (time * .32 + j / 6 + t * .37) % 1;
          const curl = Math.sin(phase * 5 + t * 2.7) * .035 * scale;
          positions[i * 3] = cup.x + curl + wind.x * phase * .025;
          positions[i * 3 + 1] = cup.y + (.13 + phase * .65) * scale;
          positions[i * 3 + 2] = cup.z + wind.z * phase * .025;
          opacity[i] = cupsReady ? Math.sin(phase * Math.PI) * .19 * (.35 + .65 * daylight) : 0;
        }
      }
      particlesGeometry.getAttribute('position').needsUpdate = true;
      particlesGeometry.getAttribute('alpha').needsUpdate = true;
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      ripples.dispose();
      group.removeFromParent();
      group.clear();
    },
  };
}
