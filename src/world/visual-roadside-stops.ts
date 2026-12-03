import * as THREE from 'three';
import type { IslandData } from './types';
import { MEADOW_FOOTPATH, MEADOW_WAGON_PATH, ROADSIDE_GRAVEL, roadsideStops } from './roadside-stops';

/** Tint the real ground so the small turnouts remain seated at every terrain LOD. */
export function paintRoadsideGravel(shader: THREE.WebGLProgramParametersWithUniforms, island: IslandData): void {
  const stops = roadsideStops(island);
  if (!stops.length) return;
  shader.uniforms['uRoadsideFrames'] = { value: stops.map(stop =>
    new THREE.Vector4(stop.origin.x, stop.origin.z, stop.tangent.x, stop.tangent.z)) };
  shader.uniforms['uRoadsideSides'] = { value: stops.map(stop => stop.plan.side) };
  shader.uniforms['uRoadsideGravel'] = { value: stops.map(stop => new THREE.Color(stop.plan.gravel)) };
  const { laneHalfWidth, laneStart, laneEnd, padAlongRadius, padAcrossCentre, padAcrossRadius } = ROADSIDE_GRAVEL;
  const segmentDistances = (path: readonly (readonly [number, number])[], shift: number) => path.slice(1).map(([bx,bz], i) => {
    const [ax,az] = path[i]!;
    return 'wearDistance(p,vec2('+(ax+shift).toFixed(2)+','+az.toFixed(2)+'),vec2('+
      (bx+shift).toFixed(2)+','+bz.toFixed(2)+'))';
  }).reduce((a,b) => 'min('+a+','+b+')');
  const meadow = stops.findIndex(s => s.plan.id === 'meadow-picnic');
  const yard = stops.findIndex(s => s.plan.id === 'yard-layby');
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
uniform vec4 uRoadsideFrames[${stops.length}];
uniform float uRoadsideSides[${stops.length}];
uniform vec3 uRoadsideGravel[${stops.length}];
float wearDistance(vec2 p,vec2 a,vec2 b) {
  vec2 ab=b-a;
  return length(p-a-ab*clamp(dot(p-a,ab)/dot(ab,ab),0.0,1.0));
}

vec3 roadsideGravel(vec3 ground, vec2 world, float scale) {
  for (int i = 0; i < ${stops.length}; i++) {
    vec4 frame = uRoadsideFrames[i];
    vec2 delta = (world - frame.xy) / scale;
    if (dot(delta, delta) > 660.0) continue;
    float along = dot(delta, frame.zw);
    float across = dot(delta, vec2(-frame.w, frame.z)) * uRoadsideSides[i];
    float flare = i == ${yard} ? 1.5 * (1.0 - smoothstep(3.2, 8.5, across)) : 0.0;
    float lane = min(${laneHalfWidth.toFixed(2)} + flare - abs(along), min(across - ${laneStart.toFixed(2)}, ${laneEnd.toFixed(2)} - across));
    float pad = 1.0 - length(vec2(along / ${padAlongRadius.toFixed(2)}, (across - ${padAcrossCentre.toFixed(2)}) / ${padAcrossRadius.toFixed(2)}));
    float edge = max(lane, pad * ${padAcrossRadius.toFixed(2)});
    float mask = smoothstep(-0.35, 0.52, edge);
    if (i == ${meadow}) {
      vec2 p = vec2(along,across);
      float fray = .11*sin(across*3.4+along*5.6)*sin(across*.81);
      float path = 1.0-smoothstep(.26,.93,${segmentDistances(MEADOW_FOOTPATH,0)}+fray);
      float ruts = min(${segmentDistances(MEADOW_WAGON_PATH,-.60)},${segmentDistances(MEADOW_WAGON_PATH,.60)});
      mask = max(.16*mask,max(path,.82*(1.0-smoothstep(.10,.41,ruts+fray*.55))));
    }
    if (mask < 0.01) continue;
    float grain = 0.97 + 0.025 * sin(along * 3.9 + across * 2.1) * sin(across * 4.2);
    return mix(ground, uRoadsideGravel[i] * grain, mask * 0.91);
  }
  return ground;
}`).replace('#include <alphamap_fragment>',
    `diffuseColor.rgb = roadsideGravel(diffuseColor.rgb, vWorld.xz, uTerrainScale);
#include <alphamap_fragment>`);
}

function drawArrow(ctx: CanvasRenderingContext2D, x: number, y: number, direction: number): void {
  ctx.lineWidth = 10;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 23 * direction, y);
  ctx.lineTo(x + 22 * direction, y);
  ctx.moveTo(x + 3 * direction, y - 20);
  ctx.lineTo(x + 23 * direction, y);
  ctx.lineTo(x + 3 * direction, y + 20);
  ctx.stroke();
}

/** One atlas labels both readable faces of each ordinary, collidable signpost. */
export function buildRoadsideSigns(island: IslandData): THREE.Mesh | null {
  if (typeof document === 'undefined') return null;
  const signs = roadsideStops(island).map(stop => ({
    sign: island.props.find(p => p.id === 'roadside-' + stop.plan.id + '-sign')!,
    title: stop.plan.title, colour: stop.plan.sign, side: Number(stop.plan.side),
  }));
  for (const street of island.streets ?? []) {
    const sign = island.props.find(p => p.id === 'street-' + street.id + '-sign');
    if (sign) signs.push({ sign, title: street.name.toUpperCase(), colour: '#32564e', side: 0 });
  }
  const plaza = island.props.find(prop => prop.id === 'downtown-fountain-square-wayfinder');
  if (plaza) signs.push({ sign: plaza, title: 'FOUNTAIN SQUARE', colour: '#315860', side: 1 });
  if (!signs.length) return null;
  const canvas = document.createElement('canvas');
  const width = 512, height = 128;
  canvas.width = width * 2;
  canvas.height = height * signs.length;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const positions: number[] = [], uv: number[] = [], indices: number[] = [];
  for (const [row, { sign, title, colour, side }] of signs.entries()) {
    const { position, rotationY } = sign.transform;
    const forward = { x: Math.sin(rotationY), z: Math.cos(rotationY) };
    for (const col of [0, 1]) {
      const face = col === 0 ? 1 : -1;
      const arrow = -side * face;
      const startX = col * width, startY = row * height;
      ctx.fillStyle = colour;
      ctx.fillRect(startX, startY, width, height);
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#fae8bd';
      ctx.strokeRect(startX + 9, startY + 9, width - 18, height - 18);
      ctx.fillStyle = '#fff4da';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 56px sans-serif';
      ctx.fillText(title, startX + width / 2 - arrow * 31, startY + 67, width - (arrow ? 118 : 36));
      if (arrow) drawArrow(ctx, startX + width / 2 + arrow * 199, startY + 65, arrow);

      // The signpost GLB's inset panel reaches 0.23 of its fitted depth.
      const forwardOffset = .24 * sign.size.z * face;
      const centerX = position.x + forward.x * forwardOffset;
      const centerZ = position.z + forward.z * forwardOffset;
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
        const horizontal = sign.size.x * .34 * x * face;
        positions.push(centerX + forward.z * horizontal,
          position.y + sign.size.y * (.19 + y * .18),
          centerZ - forward.x * horizontal);
        uv.push((col + (x + 1) / 2) / 2, 1 - (row + (1 - y) / 2) / signs.length);
      }
      const corner = positions.length / 3 - 4;
      indices.push(corner, corner + 1, corner + 2, corner, corner + 2, corner + 3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const material = new THREE.MeshBasicMaterial({ map: texture });
  material.addEventListener('dispose', () => texture.dispose());
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'roadside-stop-signs';
  return mesh;
}
