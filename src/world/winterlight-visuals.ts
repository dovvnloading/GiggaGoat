import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { workshop } from './copper-claw-art';
import { terrainFaceHeight } from './terrain';
import { FIXTURES } from './verge-lamps';
import { LANTERN_HEIGHT } from './lantern';
import { hashString } from './random';
import { visibleGeometryParts } from './visible-geometry';
import type { IslandData, PoiId, PropDescriptor, Vec3 } from './types';
import type { WinterlightSnapshot } from '../gameplay/winterlight';
import type { WinterlightLayout, WinterlightStationSite } from './winterlight-layout';
import { WINTERLIGHT_SNOWGOAT_BALLS } from './winterlight-layout';
export { WINTERLIGHT_SNOWGOAT_BALLS, WINTERLIGHT_TREE_TRUNK } from './winterlight-layout';

export interface WinterlightVisuals {
  group: THREE.Group;
  update(time: number, state: WinterlightSnapshot, view: Vec3, active?: boolean, reducedMotion?: boolean): void;
  /** Share the game's current scenery allowance before its first render forecast. */
  updateCulling(view: Vec3, detailScale?: number, camera?: THREE.Camera): void;
  celebrate(id: string, time: number): void;
  dispose(): void;
}

type Kit = ReturnType<typeof workshop>;
type P = [number, number, number];
const PALETTE = {
  pine: 0x215d49, pineLight: 0x367b5a, pineDark: 0x173e38,
  red: 0xbd394c, redLight: 0xe65c63, gold: 0xf4c870, ivory: 0xffeed1,
  snow: 0xeaf6ff, snowShade: 0xb2d4e7, blue: 0x6acbe4, purple: 0x63458d,
  timber: 0x7f5343, dark: 0x354354,
};
const BULBS = [0xffcf81, 0xff6978, 0x76e0c1, 0xc7a2ff, 0xffdd88] as const;

function tube(kit: Kit, points: P[], radius: number, color: number, glow = 0): void {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  kit.part(new THREE.TubeGeometry(curve, Math.max(3, points.length * 2), radius, radius < .06 ? 4 : 5, false), color, 0, 0, 0, glow);
}
function orb(kit: Kit, x: number, y: number, z: number, radius: number, color: number, glow = 0): void {
  kit.part(new THREE.SphereGeometry(radius, radius > .25 ? 10 : 6, radius > .25 ? 7 : radius > .12 ? 4 : 3), color, x, y, z, glow);
}
function ring(kit: Kit, x: number, y: number, z: number, radius: number, tubeRadius: number,
  color: number, horizontal = false): void {
  const geometry = new THREE.TorusGeometry(radius, tubeRadius, 4, 16);
  if (horizontal) geometry.rotateX(Math.PI / 2);
  kit.part(geometry, color, x, y, z);
}
function starGeometry(radius: number, depth = .12): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const angle = i * Math.PI / 5 + Math.PI / 2, r = radius * (i % 2 ? .44 : 1);
    if (!i) shape.moveTo(Math.cos(angle) * r, Math.sin(angle) * r);
    else shape.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
  }
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: .025,
    bevelSize: .025, bevelSegments: 1, steps: 1 }).translate(0, 0, -depth / 2);
}
function star(kit: Kit, x: number, y: number, z: number, radius: number, glow = 0): void {
  kit.part(starGeometry(radius), PALETTE.gold, x, y, z, glow);
}
function bow(kit: Kit, x: number, y: number, z: number, size: number, color = PALETTE.red): void {
  for (const side of [-1, 1]) {
    const loop = new THREE.TorusGeometry(size * .31, size * .095, 4, 10)
      .scale(1.25, .78, .55).rotateZ(side * .42);
    kit.part(loop, color, x + side * size * .30, y + .06 * size, z);
    kit.box(x + side * size * .19, y - size * .33, z - size * .025,
      size * .22, size * .62, size * .07, color, 0, 0, side * .27);
  }
  orb(kit, x, y, z + size * .03, size * .14, color);
}
function wreath(kit: Kit, x: number, y: number, z: number, radius: number): void {
  ring(kit, x, y, z, radius, radius * .23, PALETTE.pine);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    kit.part(new THREE.SphereGeometry(1, 6, 4).scale(radius * .24, radius * .24, radius * .23),
      i % 2 ? PALETTE.pineLight : PALETTE.pine, x + Math.sin(a) * radius, y + Math.cos(a) * radius, z);
    if (i % 3 === 1) for (const dx of [-.08, .08]) orb(kit, x + Math.sin(a) * radius + dx,
      y + Math.cos(a) * radius, z + radius * .23, radius * .10, PALETTE.redLight);
  }
  bow(kit, x, y - radius * .78, z + radius * .27, radius * .9);
}
function garland(kit: Kit, width: number, y: number, z: number, sag: number, variant = 0): void {
  const points: P[] = [];
  for (let j = 0; j <= 12; j++) {
    const f = j / 12, x = (f - .5) * width, yy = y - Math.sin(f * Math.PI) * sag;
    points.push([x, yy, z]);
    if (j > 0 && j < 12) {
      orb(kit, x, yy - .15, z + .08, .105, BULBS[(j + variant) % BULBS.length]!, .75);
      kit.cone(x, yy + .01, z, .12, .20, .26, j % 2 ? PALETTE.pine : PALETTE.pineLight, 6);
    }
  }
  tube(kit, points, .095, PALETTE.pineDark);
  for (const side of [-1, 1]) bow(kit, side * width * .49, y - .02, z + .06, .55);
}
function candyCane(kit: Kit, x: number, y: number, z: number, height = 2.1, yaw = 0): void {
  const points: P[] = [], r = height * .19, stem = height - r;
  for (let i = 0; i <= 10; i++) points.push([x, y + stem * i / 10, z]);
  for (let i = 1; i <= 12; i++) {
    const a = i / 12 * Math.PI;
    const dx = r - r * Math.cos(a);
    points.push([x + Math.cos(yaw) * dx, y + stem + Math.sin(a) * r, z - Math.sin(yaw) * dx]);
  }
  tube(kit, points, height * .047, PALETTE.ivory);
  for (let i = 1; i < points.length; i += 2) {
    tube(kit, [points[i - 1]!, points[i]!], height * .049, PALETTE.redLight);
  }
}
function gift(kit: Kit, x: number, y: number, z: number, size: number, color: number, yaw = 0): void {
  kit.box(x, y + size * .4, z, size, size * .8, size * .86, color, 0, yaw);
  kit.box(x, y + size * .82, z, size * 1.055, size * .13, size * .91, color, 0, yaw);
  kit.box(x, y + size * .48, z, size * .17, size * .88, size * .94, PALETTE.gold, 0, yaw);
  kit.box(x, y + size * .48, z, size * 1.07, size * .88, size * .15, PALETTE.gold, 0, yaw);
  // Low, looped ribbons sit on the lid instead of hovering like a second box.
  for (const side of [-1, 1]) {
    const loop = new THREE.TorusGeometry(size * .16, size * .035, 4, 12)
      .scale(1.3, .75, .6).rotateY(yaw).rotateZ(side * .38);
    kit.part(loop, PALETTE.ivory, x + side * size * .16, y + size * .98, z);
  }
  orb(kit, x, y + size * .94, z, size * .07, PALETTE.gold);
}
function lantern(kit: Kit, x: number, y: number, z: number, size = 1): void {
  kit.cone(x, y + .06 * size, z, .27 * size, .31 * size, .12 * size, PALETTE.dark, 6);
  kit.cone(x, y + .38 * size, z, .22 * size, .24 * size, .54 * size, 0xffd58b, 6, .72);
  for (let j = 0; j < 4; j++) {
    const a = j * Math.PI / 2 + Math.PI / 4;
    kit.beam([x + Math.sin(a) * .23 * size, y + .1 * size, z + Math.cos(a) * .23 * size],
      [x + Math.sin(a) * .21 * size, y + .65 * size, z + Math.cos(a) * .21 * size], .035 * size, .035 * size, PALETTE.dark);
  }
  kit.cone(x, y + .72 * size, z, .06 * size, .31 * size, .19 * size, PALETTE.dark, 6);
  ring(kit, x, y + .9 * size, z, .12 * size, .025 * size, PALETTE.gold);
  kit.oval(x, y + .81 * size, z, .4 * size, .075 * size, .35 * size, PALETTE.snow);
}

/** A branch skirt with a softly scalloped hem and uneven packed snow on its boughs. */
function bough(kit: Kit, y: number, radius: number, height: number, row: number): void {
  const points: number[] = [], indices: number[] = [], sides = 24, rows = 5;
  for (let r = 0; r <= rows; r++) for (let j = 0; j <= sides; j++) {
    const f = r / rows, a = j / sides * Math.PI * 2;
    const rr = radius * (.06 + .94 * (1 - f)) * (1 + Math.sin(a * 8 + row) * .055 * (1 - f));
    points.push(Math.sin(a) * rr, y + f * height + Math.sin(a * 8 + row) * .12 * (1 - f), Math.cos(a) * rr);
    if (r && j) { const k = r * (sides + 1) + j; indices.push(k, k - 1, k - sides - 2, k, k - sides - 2, k - sides - 1); }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3)); geometry.setIndex(indices); geometry.computeVertexNormals();
  kit.part(geometry, row % 2 ? PALETTE.pineLight : PALETTE.pine, 0, 0, 0);
  for (let j = 0; j < 8; j++) {
    const a = j / 8 * Math.PI * 2 + row * .35;
    const snow = new THREE.SphereGeometry(1, 8, 5).scale(radius * .27, height * .055, radius * .13).rotateY(a);
    kit.part(snow, PALETTE.snow, Math.sin(a) * radius * .71, y + height * .28, Math.cos(a) * radius * .71);
  }
}
function christmasTree(kit: Kit, height: number, width: number, glow = .7): void {
  kit.cone(0, height * .15, 0, width * .065, width * .085, height * .3, PALETTE.timber, 8);
  for (let tier = 0; tier < 4; tier++) {
    bough(kit, height * (.17 + tier * .18), width * (.5 - tier * .105), height * .34, tier);
  }
  const wire: P[] = [];
  for (let j = 0; j <= 70; j++) {
    const f = j / 70, a = f * Math.PI * 9, y = height * (.22 + .70 * f);
    const r = width * (.47 - f * .40);
    wire.push([Math.sin(a) * r, y, Math.cos(a) * r]);
    if (j % 2 === 0) orb(kit, Math.sin(a) * r, y, Math.cos(a) * r,
      Math.min(.12, height * .028), BULBS[j % BULBS.length]!, glow);
    if (j % 5 === 2) {
      const aa = a + 1.2, rr = r * 1.02;
      orb(kit, Math.sin(aa) * rr, y - .14, Math.cos(aa) * rr, Math.min(.21, height * .045),
        j % 3 ? PALETTE.redLight : PALETTE.gold);
      kit.cone(Math.sin(aa) * rr, y + .025, Math.cos(aa) * rr, .04, .04, .10, PALETTE.gold, 6);
    }
  }
  tube(kit, wire, Math.min(.045, height * .009), PALETTE.gold);
  star(kit, 0, height * 1.07, 0, height * .09, glow * 1.3);
}

function paintedMaterial(clock: { value: number }, light: { value: number }): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  material.customProgramCacheKey = () => 'winterlight-painted-lanterns-v1';
  material.onBeforeCompile = shader => {
    shader.uniforms.uWinterlightClock = clock; shader.uniforms.uWinterlightGlow = light;
    shader.vertexShader = 'attribute float lampGlass; varying float vFestivalGlow; varying float vFestivalPhase;\n' +
      shader.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nvFestivalGlow=lampGlass; vFestivalPhase=position.x*.61+position.z*.37;');
    shader.fragmentShader = 'uniform float uWinterlightClock,uWinterlightGlow; varying float vFestivalGlow,vFestivalPhase;\n' +
      shader.fragmentShader.replace('#include <opaque_fragment>',
        'outgoingLight += diffuseColor.rgb * vFestivalGlow * uWinterlightGlow * (1.35 + .08*sin(uWinterlightClock*.72+vFestivalPhase));\n#include <opaque_fragment>');
  };
  return material;
}

function snowBall(kit: Kit, x: number, y: number, z: number, radius: number, squash = 1): void {
  const geometry = new THREE.SphereGeometry(radius, 24, 16), p = geometry.getAttribute('position');
  for (let j = 0; j < p.count; j++) {
    const px = p.getX(j), py = p.getY(j), pz = p.getZ(j);
    const rough = 1 + .016 * Math.sin(px * 6.4 + py * 4.2) * Math.cos(pz * 5.9 - py * 2.3);
    p.setXYZ(j, px * rough, py * rough * squash, pz * rough);
  }
  geometry.computeVertexNormals(); kit.part(geometry, PALETTE.snow, x, y, z);
}
function snowGoatPart(stage: number, material: THREE.Material): THREE.Mesh {
  const kit = workshop(), ball = WINTERLIGHT_SNOWGOAT_BALLS[stage - 1]!;
  snowBall(kit, 0, ball.y, 0, ball.radius, ball.scaleY);
  if (stage === 1) {
    for (const side of [-1, 1]) {
      snowBall(kit, side * .9, .30, 1.85, .62, .50);
      kit.box(side * .9, .30, 2.37, .055, .27, .12, PALETTE.snowShade);
    }
  } else if (stage === 2) {
    for (const y of [3.6, 4.45, 5.25]) orb(kit, 0, y, Math.sqrt(Math.max(.5, 1.75 ** 2 - ((y - 4.7) / .95) ** 2)), .16, PALETTE.dark);
    for (const side of [-1, 1]) {
      // The outer mitten stays inside the worksite's reserved 3.2 m radius.
      const arm = side * .74;
      tube(kit, [[arm * 1.40, 5.05, 0], [arm * 2.2, 5.4, .08], [arm * 3.25, 5.7, .12], [arm * 3.8, 6.1, .15]], .10, PALETTE.timber);
      tube(kit, [[arm * 3.0, 5.65, .1], [arm * 3.25, 6.3, .12]], .065, PALETTE.timber);
      kit.oval(arm * 3.83, 6.12, .15, .68, .83, .46, PALETTE.red);
      kit.oval(arm * 3.50, 5.99, .30, .33, .40, .34, PALETTE.redLight);
      ring(kit, arm * 3.69, 5.86, .15, .26, .09, PALETTE.ivory, true);
    }
    ring(kit, 0, 5.95, 0, 1.18, .26, PALETTE.red, true);
    ring(kit, 0, 6.03, 0, 1.18, .055, PALETTE.gold, true);
  } else {
    for (const side of [-1, 1]) {
      orb(kit, side * .40, 7.13, 1.13, .115, PALETTE.dark);
      orb(kit, side * .38, 7.17, 1.22, .035, PALETTE.ivory);
      kit.oval(side * .74, 6.80, 1.02, .37, .22, .075, 0xeeb3b0);
      const horn: P[] = [];
      for (let i = 0; i <= 15; i++) {
        const a = -.7 + i / 15 * 4.15, r = .58 - i / 15 * .15;
        horn.push([side * (1.04 + Math.sin(a) * r), 7.9 + Math.cos(a) * r, -.08 + i / 15 * .13]);
      }
      tube(kit, horn, .16, PALETTE.gold);
      for (let i = 2; i < horn.length; i += 3) orb(kit, ...horn[i]!, .172, 0xe3b96c);
    }
    const carrot = new THREE.ConeGeometry(.19, 1.0, 10).rotateX(Math.PI / 2);
    kit.part(carrot, 0xee9148, 0, 6.88, 1.5);
    for (let i = 0; i < 7; i++) {
      const a = -.9 + i / 6 * 1.8;
      orb(kit, Math.sin(a) * .58, 6.64 - Math.cos(a) * .23, 1.14, .064, PALETTE.dark);
    }
    // A proper oversized velvet top hat, with a curled gold buckle and a holly sprig.
    kit.cone(0, 8.0, 0, 1.45, 1.45, .18, PALETTE.purple, 28);
    kit.cone(0, 8.55, 0, .92, 1.0, 1.12, PALETTE.purple, 24);
    kit.cone(0, 8.24, 0, 1.01, 1.02, .27, PALETTE.red, 24);
    kit.oval(0, 9.13, 0, 1.92, .12, 1.90, PALETTE.snow);
    kit.box(0, 8.25, 1.025, .36, .32, .055, PALETTE.gold);
    kit.box(0, 8.25, 1.060, .22, .19, .025, PALETTE.red);
    for (const side of [-1, 1]) kit.oval(.66 + side * .16, 8.40 + side * .06, .80, .43, .19, .08, PALETTE.pineLight, side * .6);
    for (const x of [.55, .72, .85]) orb(kit, x, 8.35, .88, .095, PALETTE.redLight);
  }
  return kit.finish('winterlight-snowgoat-stage-' + stage, material);
}

function signBoard(kit: Kit, width: number, y: number): void {
  for (const x of [-width * .38, width * .38]) kit.box(x, y / 2, -.035, .13, y, .16, PALETTE.timber);
  kit.box(0, y, 0, width + .16, .74, .15, PALETTE.gold);
  kit.box(0, y, .085, width, .60, .05, PALETTE.purple);
  kit.oval(0, y + .43, 0, width + .26, .15, .28, PALETTE.snow);
}
function signText(title: string, width: number, y: number, resources: Set<THREE.Texture | THREE.Material>): THREE.Mesh | undefined {
  if (typeof document === 'undefined') return;
  const canvas = document.createElement('canvas'); canvas.width = 768; canvas.height = 192;
  const context = canvas.getContext('2d'); if (!context) return;
  context.fillStyle = '#63458d'; context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#ffedbd'; context.textAlign = 'center'; context.textBaseline = 'middle';
  context.font = 'bold 54px Georgia, serif';
  const size = Math.min(54, 675 / context.measureText(title).width * 54);
  context.font = 'bold ' + size + 'px Georgia, serif'; context.fillText(title, 384, 96);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
  const material = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }); resources.add(texture); resources.add(material);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width * .95, .53), material);
  mesh.name = 'winterlight-handpainted-sign'; mesh.position.set(0, y, .116); return mesh;
}

/** Village and shop decorations fit each building's actual facing and extent.
 * Nothing is scattered into the carriageway or put on an imaginary facade. */
function dressBuilding(prop: PropDescriptor, scale: number, material: THREE.Material): THREE.Mesh {
  const kit = workshop(), w = prop.size.x / scale, h = prop.size.y / scale, d = prop.size.z / scale;
  const eave = Math.min(h * .72, h - .7), front = d / 2 + .16;
  for (const side of [-1, 1]) {
    const points: P[] = [];
    for (let j = 0; j <= 8; j++) points.push([side * w / 2, eave - .26 * Math.sin(j / 8 * Math.PI), -d / 2 + j / 8 * d]);
    tube(kit, points, .055, PALETTE.pine);
    for (let j = 0; j < 7; j++) {
      const z = -d * .40 + j / 6 * d * .80;
      orb(kit, side * w * .504, eave - .25, z, .10, BULBS[j % BULBS.length]!, .5);
    }
  }
  const sag = Math.min(.7, w * .07), wreathY = Math.min(3.15, h * .40), wreathRadius = Math.min(.63, w * .09);
  garland(kit, w * .96, eave, front, sag, hashString(prop.id) % 5);
  wreath(kit, 0, wreathY, front + .04, wreathRadius);
  if (prop.kind === 'booth' && eave - sag > wreathY + wreathRadius) {
    kit.beam([0, eave - sag, front + .04], [0, wreathY + wreathRadius, front + .04], .035, .035, PALETTE.gold);
  }
  // Short uneven icicles trace the eave; roof snow is supplied by the existing winter shader.
  for (let j = 0; j < Math.floor(w * 1.2); j++) {
    const x = -w * .45 + j / Math.max(1, Math.floor(w * 1.2) - 1) * w * .9;
    const length = .16 + (j * 7 % 5) * .065;
    kit.cone(x, eave - length / 2 + .04, front + .03, .055, .004, length, PALETTE.snow, 5);
  }
  return kit.finish('winterlight-house-trimmings', material);
}

interface SceneBatch {
  mesh: THREE.Mesh; centre: THREE.Vector3; radius: number; town?: PoiId;
  cull: (inView: (bounds: { sphere: THREE.Sphere; box: THREE.Box3 }) => boolean) => boolean;
}

/** Shared geometry and per-district batches keep hundreds of tiny festive details
 * out of the draw-call hot path. Existing winter shaders own snow and weather. */
export function buildWinterlightVisuals(island: IslandData, layout: WinterlightLayout): WinterlightVisuals {
  const group = new THREE.Group(); group.name = 'winterlight-festival'; group.visible = false;
  const scale = island.size / 600, clock = { value: 0 }, glow = { value: .9 }, treeGlow = { value: .12 };
  const paint = paintedMaterial(clock, glow), treePaint = paintedMaterial(clock, treeGlow);
  const resources = new Set<THREE.Texture | THREE.Material>([paint, treePaint]);
  const geometries = new Set<THREE.BufferGeometry>(), batches: SceneBatch[] = [];
  const staticParts = new Map<string, { parts: THREE.BufferGeometry[]; town?: PoiId }>();
  const capture = (mesh: THREE.Mesh, position: Vec3, yaw = 0, town?: PoiId) => {
    mesh.position.set(position.x, position.y, position.z); mesh.rotation.y = yaw; mesh.scale.setScalar(scale); mesh.updateMatrix();
    mesh.geometry.applyMatrix4(mesh.matrix);
    const key = Math.floor(position.x / (56 * scale)) + ',' + Math.floor(position.z / (56 * scale)) + ':' + (town ?? 'base');
    let batch = staticParts.get(key); if (!batch) { batch = { parts: [], town }; staticParts.set(key, batch); }
    batch.parts.push(mesh.geometry);
  };
  const trees = new Set(['house', 'shop', 'barn', 'cottage', 'booth', 'control-house']);
  let buildingCount = 0;
  for (const prop of island.props) {
    if (!trees.has(prop.kind) || prop.size.x < 3 * scale || prop.size.y < 3.5 * scale || prop.size.x > 25 * scale) continue;
    const foot = { ...prop.transform.position, y: prop.transform.position.y - prop.size.y / 2 };
    capture(dressBuilding(prop, scale, paint), foot, prop.transform.rotationY);
    buildingCount++;
    // Finished districts gain a second, clearly readable layer: illuminated gold stars.
    const district = prop.poiId ?? prop.streetDistrict;
    if (district && ['hoofington', 'downtown-bleatsville', 'baa-ardwalk'].includes(district)) {
      const kit = workshop(), width = prop.size.x / scale;
      for (const side of [-1, 1]) {
        const y = Math.min(prop.size.y / scale * .60, 6.8);
        kit.beam([side * width * .33, y + .68, prop.size.z / scale / 2 + .2],
          [side * width * .33, y, prop.size.z / scale / 2 + .2], .022, .022, PALETTE.gold);
        star(kit, side * width * .33, y - .27, prop.size.z / scale / 2 + .22, .42, 1);
      }
      capture(kit.finish('winterlight-restored-stars', paint), foot, prop.transform.rotationY, district);
    }
  }
  // Dress the real street lanterns, including the neighborhoods beyond the POI centres.
  for (const lamp of island.vergeLamps ?? []) {
    if (lamp.style === 'trail') continue;
    const kit = workshop(), top = FIXTURES[lamp.style].top;
    wreath(kit, 0, top * .66, .22, .34);
    const spiral: P[] = [];
    for (let i = 0; i <= 26; i++) {
      const f = i / 26, a = f * Math.PI * 8;
      spiral.push([Math.sin(a) * .16, .45 + f * (top * .64 - .45), Math.cos(a) * .16]);
    }
    tube(kit, spiral, .035, PALETTE.redLight);
    capture(kit.finish('winterlight-lamppost-bows', paint), lamp.foot, lamp.yaw - Math.PI / 2);
  }
  for (const prop of island.props) {
    if (prop.kind !== 'lamp') continue;
    // Town lanterns render at native height; their collider/export marker is taller.
    const kit = workshop(), height = LANTERN_HEIGHT / scale;
    wreath(kit, 0, height * .67, .22, .38);
    bow(kit, 0, height * .46, .18, .52);
    capture(kit.finish('winterlight-town-lantern-wreath', paint),
      { ...prop.transform.position, y: prop.transform.position.y - prop.size.y / 2 }, prop.transform.rotationY);
  }
  // Long overhead swags connect the town houses. Only use the actual local street
  // widths, and hang the lowest bulb well above traffic and player headroom.
  for (const street of island.streets ?? []) {
    if (!['hoofington', 'downtown-bleatsville', 'baa-ardwalk'].includes(street.district)) continue;
    const indices = [Math.floor(street.points.length * .3), Math.floor(street.points.length * .67)];
    for (const index of indices) {
      const a = street.points[Math.max(0, index - 1)], b = street.points[index]; if (!a || !b) continue;
      const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz); if (length < .1) continue;
      const width = (street.width + 2 * street.sidewalk) / scale + .8;
      const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2;
      const y = terrainFaceHeight(island, x, z), kit = workshop();
      garland(kit, width, 7.8, 0, 1.05, 2);
      for (const side of [-1, 1]) {
        const px = x + side * dz / length * width * scale / 2, pz = z - side * dx / length * width * scale / 2;
        const bottom = (terrainFaceHeight(island, px, pz) - y) / scale;
        kit.box(side * width / 2, (7.8 + bottom) / 2, 0, .15, 7.8 - bottom, .15, PALETTE.pineDark);
        bow(kit, side * width / 2, 4.2, .1, .62);
      }
      capture(kit.finish('winterlight-street-swag', paint), { x, y, z }, Math.atan2(dx, dz));
    }
  }
  for (const [key, batch] of staticParts) {
    let endVertex = 0;
    const placements = batch.parts.map(geometry => {
      geometry.computeBoundingSphere(); geometry.computeBoundingBox(); endVertex += geometry.getAttribute('position').count;
      return { endVertex, bounds: { sphere: geometry.boundingSphere!.clone(), box: geometry.boundingBox!.clone() } };
    });
    const geometry = mergeGeometries(batch.parts)!; batch.parts.forEach(g => g.dispose());
    geometry.computeBoundingSphere(); geometries.add(geometry);
    const mesh = new THREE.Mesh(geometry, paint); mesh.name = 'winterlight-town-dressing-' + key; mesh.receiveShadow = true;
    group.add(mesh); batches.push({ mesh, centre: geometry.boundingSphere!.center.clone(), radius: geometry.boundingSphere!.radius,
      town: batch.town, cull: visibleGeometryParts(geometry, placements) });
  }
  group.userData.decoratedBuildings = buildingCount;

  const stationRigs: Array<{ site: WinterlightStationSite; root: THREE.Group; gifts?: THREE.Mesh; tree?: THREE.Mesh }> = [];
  const snowmanParts: THREE.Mesh[] = [];
  let snowScarf: THREE.Mesh | undefined, snowWorkshop: THREE.Mesh | undefined;
  for (const site of layout.stations) {
    const root = new THREE.Group(); root.name = 'winterlight-station-' + site.id;
    root.position.set(site.position.x, site.position.y, site.position.z); root.rotation.y = site.yaw; root.scale.setScalar(scale); group.add(root);
    const kit = workshop();
    let gifts: THREE.Mesh | undefined, tree: THREE.Mesh | undefined;
    if (site.kind === 'snowman') {
      // The empty workshop tells the story before the first four snowballs arrive.
      for (let i = 0; i < 16; i++) {
        const a = i / 16 * Math.PI * 2;
        kit.oval(Math.sin(a) * 2.75, .07, Math.cos(a) * 2.75, .65, .20, .60, i % 2 ? PALETTE.snow : PALETTE.snowShade);
      }
      for (const side of [-1, 1]) lantern(kit, side * 2.55, .06, 1.6, .8);
      for (let i = 0; i < 3; i++) {
        const part = snowGoatPart(i + 1, paint); root.add(part); geometries.add(part.geometry); part.visible = false; part.castShadow = true; snowmanParts.push(part);
      }
      const scarfKit = workshop();
      scarfKit.box(.74, -.73, 1.16, .53, 1.65, .13, PALETTE.red, -.10, 0, -.13);
      for (const y of [-.21, -.61, -1.01, -1.41]) scarfKit.box(.74 - y * .1, y, 1.26, .54, .09, .025, PALETTE.gold, 0, 0, -.13);
      for (let j = 0; j < 5; j++) scarfKit.box(.66 + j * .10, -1.62, 1.26, .055, .24, .06, PALETTE.red);
      snowScarf = scarfKit.finish('winterlight-snowgoat-knitted-scarf', paint); snowScarf.position.y = 5.95; root.add(snowScarf); geometries.add(snowScarf.geometry);
      const work = workshop();
      for (const [x, y, z, r] of [[-.6, .6, .2, .7], [.5, .45, -.2, .5], [.2, 1.14, .1, .4]] as const) snowBall(work, x, y, z, r);
      work.beam([1.3, .05, .2], [1.5, 2.2, .2], .07, .07, PALETTE.timber);
      work.box(1.28, .13, .3, .5, .5, .09, PALETTE.blue, 0, 0, .15);
      snowWorkshop = work.finish('winterlight-empty-snow-workshop', paint); root.add(snowWorkshop); geometries.add(snowWorkshop.geometry);
      const signRoot = new THREE.Group(); signRoot.position.set(0, 0, 2.9);
      const signKit = workshop(); signBoard(signKit, 2.6, 1.45); const sign = signKit.finish('winterlight-snowman-sign', paint); geometries.add(sign.geometry); signRoot.add(sign);
      const label = signText('THE GREAT SNOWGOAT', 2.6, 1.45, resources); if (label) { signRoot.add(label); geometries.add(label.geometry); }
      root.add(signRoot);
    } else if (site.kind === 'finale') {
      const treeKit = workshop(); christmasTree(treeKit, 10.2, 6.2, 1); tree = treeKit.finish('winterlight-grand-christmas-tree', treePaint);
      root.add(tree); geometries.add(tree.geometry); tree.castShadow = true;
      for (let i = 0; i < 16; i++) {
        const a = i / 16 * Math.PI * 2; kit.oval(Math.sin(a) * 3.1, .04, Math.cos(a) * 3.1, .8, .20, .68, PALETTE.snow);
      }
      for (const side of [-1, 1]) candyCane(kit, side * 2.8, 0, .6, 2.2, side < 0 ? 0 : Math.PI);
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2; lantern(kit, Math.sin(a) * 3.25, .06, Math.cos(a) * 3.25, .8);
      }
      const presents = workshop();
      for (let i = 0; i < 11; i++) {
        const a = i * 2.399; gift(presents, Math.sin(a) * (1.45 + i % 3 * .48), .05, Math.cos(a) * (1.45 + i % 3 * .48), .65 + i % 3 * .21,
          [PALETTE.red, PALETTE.purple, PALETTE.pineLight][i % 3]!, a);
      }
      gifts = presents.finish('winterlight-finale-presents', paint); root.add(gifts); geometries.add(gifts.geometry);
      const signRoot = new THREE.Group(); signRoot.position.set(0, 0, 3.4);
      const signs = workshop(); signBoard(signs, 2.8, 1.45); const sign = signs.finish('winterlight-tree-sign', paint); geometries.add(sign.geometry); signRoot.add(sign);
      const label = signText('WINTERLIGHT FESTIVAL', 2.8, 1.45, resources); if (label) { signRoot.add(label); geometries.add(label.geometry); }
      root.add(signRoot);
    } else {
      // Each district gets a compact, recognizable giving tree or repair stand.
      christmasTree(kit, site.kind === 'delivery' ? 4.1 : 3.7, 2.1);
      kit.box(0, .22, 0, 1.1, .45, 1.0, PALETTE.timber);
      for (const side of [-1, 1]) {
        kit.box(side * .53, .28, 0, .055, .55, 1.04, PALETTE.gold);
        lantern(kit, side * 1.23, 0, .25, .58);
      }
      candyCane(kit, -1.3, 0, -.6, 1.7);
      const signRoot = new THREE.Group(); signRoot.position.set(0, 0, 1.3);
      const signs = workshop(); signBoard(signs, 2.0, .96); const sign = signs.finish('winterlight-town-station-sign', paint); geometries.add(sign.geometry); signRoot.add(sign);
      const label = signText(site.kind === 'delivery' ? 'GIFTS FOR THE TOWN' : 'MISSING: CHRISTMAS MAGIC', 2.0, .96, resources);
      if (label) { signRoot.add(label); geometries.add(label.geometry); } root.add(signRoot);
      const presents = workshop();
      gift(presents, -.80, 0, .3, .65, PALETTE.red, -.15);
      gift(presents, .76, 0, .3, .72, PALETTE.purple, .14);
      gift(presents, -.30, 0, .78, .48, PALETTE.pineLight, -.25);
      if (site.kind === 'decorations') {
        wreath(presents, 0, 2.10, 1.02, .42); star(presents, 0, 3.0, .80, .30, 1);
      }
      gifts = presents.finish('winterlight-town-restored-gifts', paint); root.add(gifts); geometries.add(gifts.geometry);
    }
    const body = kit.finish('winterlight-station-scenery-' + site.id, paint); root.add(body); geometries.add(body.geometry);
    stationRigs.push({ site, root, gifts, tree });
  }

  // Three shared pickup shapes, with a contrasting snowflake seal on packed snow.
  const pickupShapes = new Map<string, THREE.BufferGeometry>();
  for (const kind of ['snowball', 'ornament', 'present']) {
    const kit = workshop();
    if (kind === 'snowball') {
      snowBall(kit, 0, 0, 0, .46); ring(kit, 0, 0, 0, .54, .028, PALETTE.blue, true);
      for (let j = 0; j < 6; j++) {
        const a = j / 6 * Math.PI * 2;
        kit.beam([0, 0, .452], [Math.sin(a) * .27, Math.cos(a) * .27, .452], .042, .025, PALETTE.blue);
      }
    } else if (kind === 'ornament') {
      orb(kit, 0, 0, 0, .44, PALETTE.gold, .23); ring(kit, 0, 0, 0, .435, .045, PALETTE.red, true);
      kit.cone(0, .44, 0, .10, .13, .17, PALETTE.ivory, 8);
      ring(kit, 0, .64, 0, .13, .033, PALETTE.gold); star(kit, 0, 0, .43, .24, .2);
    } else gift(kit, 0, -.40, 0, .90, PALETTE.red, .14);
    const mesh = kit.finish('winterlight-pickup-' + kind, paint); pickupShapes.set(kind, mesh.geometry); geometries.add(mesh.geometry);
  }
  const pickupRing = new THREE.TorusGeometry(.70, .024, 5, 24).rotateX(Math.PI / 2); geometries.add(pickupRing);
  const ringMaterial = new THREE.MeshBasicMaterial({ color: 0x9cddf0, transparent: true, opacity: .72, depthWrite: false }); resources.add(ringMaterial);
  const pickups = layout.items.map((item, index) => {
    const root = new THREE.Group(); root.name = 'winterlight-pickup-' + item.id;
    root.position.set(item.position.x, item.position.y, item.position.z); root.scale.setScalar(scale);
    const mesh = new THREE.Mesh(pickupShapes.get(item.kind)!, paint); mesh.position.y = .80; root.add(mesh);
    const ring = new THREE.Mesh(pickupRing, ringMaterial); ring.position.y = .10; root.add(ring); group.add(root);
    return { item, root, mesh, ring, phase: index * 2.399 };
  });

  // One fixed-size instancing pool celebrates turn-ins without adding lights or
  // keeping an ever-growing list of particles in a long free-roam session.
  const confettiGeometry = starGeometry(.12, .03); geometries.add(confettiGeometry);
  const confettiMaterial = new THREE.MeshBasicMaterial({ color: PALETTE.gold, transparent: true, opacity: 0, depthWrite: false }); resources.add(confettiMaterial);
  const confetti = new THREE.InstancedMesh(confettiGeometry, confettiMaterial, 80); confetti.count = 0;
  confetti.name = 'winterlight-celebration-stars'; confetti.frustumCulled = false; confetti.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(confetti);
  const pose = new THREE.Object3D(), centre = new THREE.Vector3(); let burstAt = -Infinity, burstSize = 1;
  let lastSnapshot: WinterlightSnapshot | undefined;
  let collected = new Set<string>(), restored = new Set<PoiId>(), delivered = new Set<PoiId>();
  let sceneryAllowance = 1;
  let sceneryCamera: THREE.Camera | undefined;
  const sceneryFrustum = new THREE.Frustum(), sceneryProjection = new THREE.Matrix4();

  function updateCulling(view: Vec3, detailScale = 1, camera?: THREE.Camera): void {
    sceneryCamera = camera;
    sceneryAllowance = Number.isFinite(detailScale) ? THREE.MathUtils.clamp(detailScale, .5, 1) : 1;
    if (camera) {
      camera.updateMatrixWorld();
      sceneryProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      sceneryFrustum.setFromProjectionMatrix(sceneryProjection, camera.coordinateSystem, camera.reversedDepth);
    }
    // The skyline budget changes decorative reach, never quest visibility or
    // the geometry beside the player. At its tightest setting every decoration
    // within 20 m remains detailed. Compact individual placements within each
    // draw instead of pulling an entire distant block into view with one lamp.
    const reach = (sceneryAllowance >= .8 ? 125 - 300 * (1 - sceneryAllowance) :
      65 - 150 * (.8 - sceneryAllowance)) * scale;
    for (const batch of batches) {
      const distance = Math.hypot(view.x - batch.centre.x, view.z - batch.centre.z);
      batch.mesh.visible = distance < batch.radius + reach && (!batch.town || restored.has(batch.town));
      if (!batch.mesh.visible) continue;
      // Every bound encloses a whole transformed dressing, including its high
      // eaves or crossing swag. A visible corner keeps that entire placement.
      batch.cull(({ sphere, box }) => Math.hypot(view.x - sphere.center.x, view.z - sphere.center.z) < reach + sphere.radius &&
        (!camera || sceneryFrustum.intersectsBox(box)));
      batch.mesh.visible = batch.mesh.geometry.drawRange.count > 0;
    }
  }

  function update(time: number, state: WinterlightSnapshot, view: Vec3, active = true, reducedMotion = false): void {
    group.visible = active; if (!active) return;
    clock.value = reducedMotion ? 0 : time;
    if (state !== lastSnapshot) {
      lastSnapshot = state; collected = new Set(state.collectedIds); restored = new Set(state.restoredTowns); delivered = new Set(state.deliveredTowns);
      snowmanParts.forEach((part, index) => { part.visible = state.snowmanStage > index; });
      if (snowScarf) snowScarf.visible = state.snowmanStage >= 2;
      if (snowWorkshop) snowWorkshop.visible = state.snowmanStage === 0;
      treeGlow.value = state.complete ? 2.2 : .12 + state.restoredTowns.length * .16;
    }
    updateCulling(view, sceneryAllowance, sceneryCamera);
    for (const rig of stationRigs) {
      const distance = Math.hypot(view.x - rig.site.position.x, view.z - rig.site.position.z);
      rig.root.visible = distance < (rig.site.kind === 'snowman' || rig.site.kind === 'finale' ? 230 : 105) * scale;
      if (rig.gifts) rig.gifts.visible = rig.site.kind === 'finale' ? state.complete :
        rig.site.kind === 'delivery' ? delivered.has(rig.site.district) : restored.has(rig.site.district);
    }
    if (snowScarf) snowScarf.rotation.z = reducedMotion ? 0 : Math.sin(time * 1.1) * .035;
    for (const pickup of pickups) {
      pickup.root.visible = !collected.has(pickup.item.id) && Math.hypot(view.x - pickup.item.position.x, view.z - pickup.item.position.z) < 82 * scale;
      if (!pickup.root.visible) continue;
      pickup.mesh.position.y = .83 + (reducedMotion ? 0 : Math.sin(time * 1.6 + pickup.phase) * .12);
      pickup.mesh.rotation.y = reducedMotion ? pickup.phase : time * .55 + pickup.phase;
      const pulse = reducedMotion ? 1 : 1 + Math.sin(time * 1.8 + pickup.phase) * .07;
      pickup.ring.scale.setScalar(pulse);
    }
    const age = time - burstAt, duration = 4.5;
    confetti.count = !reducedMotion && age >= 0 && age < duration ? 80 : 0;
    if (confetti.count) {
      confettiMaterial.opacity = Math.min(1, (duration - age) / 1.4);
      for (let i = 0; i < 80; i++) {
        const a = i * 2.399, speed = 1.4 + i % 7 * .23, lift = 4.8 + i % 5 * .42;
        pose.position.set(centre.x + Math.sin(a) * speed * age * scale * burstSize,
          centre.y + (1.5 + lift * age - 1.35 * age * age) * scale,
          centre.z + Math.cos(a) * speed * age * scale * burstSize);
        pose.rotation.set(age * (1 + i % 3), a + age, age * .6);
        pose.scale.setScalar(scale * (1 - age / duration * .4)); pose.updateMatrix(); confetti.setMatrixAt(i, pose.matrix);
      }
      confetti.instanceMatrix.needsUpdate = true;
    }
  }
  function celebrate(id: string, time: number): void {
    const site = layout.stations.find(s => s.id === id) ?? layout.items.find(s => s.id === id); if (!site) return;
    centre.set(site.position.x, site.position.y, site.position.z); burstAt = time; burstSize = site.kind === 'finale' ? 1.6 : .7;
  }
  function dispose(): void {
    group.removeFromParent(); confetti.dispose(); geometries.forEach(g => g.dispose()); resources.forEach(r => r.dispose()); group.clear();
  }
  return { group, update, updateCulling, celebrate, dispose };
}
