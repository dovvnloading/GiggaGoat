import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { terrainFaceHeight } from './terrain';
import { FIXTURES } from './verge-lamps';
import { hashString } from './random';
import { visibleGeometryParts } from './visible-geometry';
import { fitLibraryModel } from './library-fit';
import { HOOFINGTON_MODELS, makeHoofingtonPlacements } from './visual-hoofington';
import { DOWNTOWN_MODELS, makeDowntownPlacements } from './visual-downtown';
import { boardwalkRailPostTops } from './visual-boardwalk-rails';
import type { IslandData, PoiId, PropDescriptor, Vec3 } from './types';
import type { WinterlightSnapshot } from '../gameplay/winterlight';
import type { WinterlightItemSite, WinterlightLayout, WinterlightStationSite } from './winterlight-layout';
import { WINTERLIGHT_SNOWGOAT_BALLS, WINTERLIGHT_TREE_TRUNK } from './winterlight-layout';
export { WINTERLIGHT_SNOWGOAT_BALLS, WINTERLIGHT_TREE_TRUNK } from './winterlight-layout';

export interface WinterlightVisuals {
  group: THREE.Group;
  update(time: number, state: WinterlightSnapshot, view: Vec3, active?: boolean, reducedMotion?: boolean): void;
  /** Share the game's current scenery allowance before its first render forecast. */
  updateCulling(view: Vec3, detailScale?: number, camera?: THREE.Camera): void;
  celebrate(id: string, time: number): void;
  dispose(): void;
}

type P = readonly [number, number, number];
export const PALETTE = {
  pine: 0x1f5b43, pineLight: 0x3f8b5d, pineDark: 0x163b2f, wire: 0x1b3326,
  red: 0xc0303f, redLight: 0xe8505b, gold: 0xf4c55c, goldDeep: 0xc58e2e, ivory: 0xfff1d8,
  snow: 0xf3f9ff, snowShade: 0xc2d8ea, ice: 0xe2f4ff, purple: 0x684394,
  timber: 0x7b4f37, bark: 0x5a3a29, iron: 0x2e3b40, coal: 0x2a2e35,
  horn: 0xeadbbb, hornRidge: 0xd3bd94, earPink: 0xf0b6ba,
} as const;
export const WARM_BULBS = [0xffd38a, 0xffe6b8, 0xffc46e] as const;
export const MERRY_BULBS = [0xff5a64, 0xffd166, 0x63dd8f, 0x74c0ff, 0xff9f45, 0xc9a0ff] as const;
export const BAUBLES = [0xd8344a, 0xf2c14e, 0xa9d3f0, 0x8d5cc6, 0xf4f1ea] as const;
const TOWNS = new Set<PoiId>(['hoofington', 'downtown-bleatsville', 'baa-ardwalk']);

export const hash01 = (n: number): number => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const mixFrom = new THREE.Color(), mixTo = new THREE.Color();
export function mix(a: number, b: number, t: number): number {
  return mixFrom.setHex(a).lerp(mixTo.setHex(b), THREE.MathUtils.clamp(t, 0, 1)).getHex();
}

export type Shade = number | ((point: THREE.Vector3, index: number) => number);

/** One merged, vertex-painted draw. Each primitive may carry night glow for bulbs and glass. */
export function kit() {
  const parts: THREE.BufferGeometry[] = [];
  const point = new THREE.Vector3(), colour = new THREE.Color();
  function paint(geometry: THREE.BufferGeometry, shade: Shade, glow = 0): void {
    for (const name of Object.keys(geometry.attributes)) {
      if (name !== 'position' && name !== 'normal') geometry.deleteAttribute(name);
    }
    if (!geometry.hasAttribute('normal')) geometry.computeVertexNormals();
    const position = geometry.getAttribute('position'), count = position.count;
    if (!geometry.index) geometry.setIndex(Array.from({ length: count }, (_, i) => i));
    const rgb = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      colour.setHex(typeof shade === 'number' ? shade : shade(point.fromBufferAttribute(position, i), i));
      colour.toArray(rgb, i * 3);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    geometry.setAttribute('lampGlass', new THREE.BufferAttribute(new Float32Array(count).fill(glow), 1));
    parts.push(geometry);
  }
  const add = (geometry: THREE.BufferGeometry, shade: Shade, x = 0, y = 0, z = 0, glow = 0): void =>
    paint(geometry.translate(x, y, z), shade, glow);
  function box(x: number, y: number, z: number, w: number, h: number, d: number, shade: Shade,
    yaw = 0, pitch = 0, roll = 0): void {
    const geometry = new THREE.BoxGeometry(w, h, d);
    geometry.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')));
    add(geometry, shade, x, y, z);
  }
  function oval(x: number, y: number, z: number, w: number, h: number, d: number, shade: Shade,
    yaw = 0, fine = false): void {
    add(new THREE.SphereGeometry(.5, fine ? 14 : 9, fine ? 9 : 6).scale(w, h, d).rotateY(yaw), shade, x, y, z);
  }
  function cylinder(x: number, y: number, z: number, top: number, bottom: number, height: number,
    shade: Shade, sides = 8, glow = 0, open = false): void {
    add(new THREE.CylinderGeometry(top, bottom, height, sides, 1, open), shade, x, y, z, glow);
  }
  function rod(a: P, b: P, radius: number, shade: Shade, sides = 5): void {
    const from = new THREE.Vector3(...a), axis = new THREE.Vector3(...b).sub(from), length = axis.length();
    if (length < 1e-4) return;
    const geometry = new THREE.CylinderGeometry(radius, radius, length, sides, 1, true)
      .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.clone().normalize()));
    add(geometry, shade, from.x + axis.x / 2, from.y + axis.y / 2, from.z + axis.z / 2);
  }
  function tube(points: readonly THREE.Vector3[], radius: number | ((t: number) => number), shade: Shade,
    sides = 4, glow = 0): void {
    const geometry = tubeGeometry(points, radius, sides);
    if (geometry) paint(geometry, shade, glow);
  }
  /** Keep an already painted sub-assembly, usually one turned or moved as a whole. */
  function adopt(geometry: THREE.BufferGeometry): void { parts.push(geometry); }
  function merged(name: string): THREE.BufferGeometry {
    if (!parts.length) throw new Error('Winterlight has nothing to merge for ' + name);
    const geometry = mergeGeometries(parts);
    parts.forEach(part => part.dispose());
    parts.length = 0;
    if (!geometry) throw new Error('Winterlight could not merge ' + name);
    return geometry;
  }
  function finish(name: string, material: THREE.Material): THREE.Mesh {
    const geometry = merged(name);
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.receiveShadow = true;
    return mesh;
  }
  return { paint, add, box, oval, cylinder, rod, tube, adopt, merged, finish, count: () => parts.length };
}
export type Kit = ReturnType<typeof kit>;

/** A polyline tube with parallel-transport frames, so wires never twist or pinch at corners. */
export function tubeGeometry(points: readonly THREE.Vector3[], radius: number | ((t: number) => number),
  sides: number): THREE.BufferGeometry | null {
  const count = points.length;
  if (count < 2) return null;
  const size = typeof radius === 'number' ? () => radius : radius;
  const positions = new Float32Array(count * sides * 3), index: number[] = [];
  const tangent = new THREE.Vector3(), previous = new THREE.Vector3(), normal = new THREE.Vector3();
  const binormal = new THREE.Vector3(), axis = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const point = points[i]!;
    tangent.subVectors(points[Math.min(count - 1, i + 1)]!, points[Math.max(0, i - 1)]!);
    if (tangent.lengthSq() < 1e-12) tangent.copy(previous.lengthSq() ? previous : axis.set(0, 1, 0));
    tangent.normalize();
    if (i === 0) {
      normal.set(Math.abs(tangent.y) > .9 ? 1 : 0, Math.abs(tangent.y) > .9 ? 0 : 1, 0);
    } else {
      axis.crossVectors(previous, tangent);
      const sine = axis.length();
      if (sine > 1e-6) normal.applyAxisAngle(axis.divideScalar(sine), Math.atan2(sine, previous.dot(tangent)));
    }
    normal.addScaledVector(tangent, -normal.dot(tangent)).normalize();
    binormal.crossVectors(tangent, normal);
    previous.copy(tangent);
    const r = size(i / (count - 1));
    for (let j = 0; j < sides; j++) {
      const angle = j / sides * Math.PI * 2, c = Math.cos(angle) * r, s = Math.sin(angle) * r;
      const k = (i * sides + j) * 3;
      positions[k] = point.x + normal.x * c + binormal.x * s;
      positions[k + 1] = point.y + normal.y * c + binormal.y * s;
      positions[k + 2] = point.z + normal.z * c + binormal.z * s;
      if (i) {
        const a0 = (i - 1) * sides + j, a1 = (i - 1) * sides + (j + 1) % sides;
        const b0 = i * sides + j, b1 = i * sides + (j + 1) % sides;
        index.push(a0, a1, b0, a1, b1, b0);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** A small, slightly elongated festoon bulb. */
export const bulbGeometry = (radius: number, fine = false): THREE.BufferGeometry =>
  new THREE.SphereGeometry(radius, fine ? 7 : 5, fine ? 5 : 4).scale(1, 1.3, 1);

/** A faceted, double-pyramid star: crisp from the front and still solid edge-on. */
export function starGeometry(radius: number, depth: number, inner = .46): THREE.BufferGeometry {
  const rim: THREE.Vector3[] = [];
  for (let i = 0; i < 10; i++) {
    const angle = Math.PI / 2 + i * Math.PI / 5, r = radius * (i % 2 ? inner : 1);
    rim.push(new THREE.Vector3(Math.cos(angle) * r, Math.sin(angle) * r, 0));
  }
  const positions: number[] = [];
  for (let i = 0; i < 10; i++) {
    const a = rim[i]!, b = rim[(i + 1) % 10]!;
    positions.push(0, 0, depth, a.x, a.y, 0, b.x, b.y, 0, 0, 0, -depth, b.x, b.y, 0, a.x, a.y, 0);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function bowParts(k: Kit, x: number, y: number, z: number, size: number, colour: number): void {
  for (const side of [-1, 1]) {
    k.add(new THREE.TorusGeometry(size * .27, size * .08, 3, 8).scale(1.35, .8, .6).rotateZ(side * .45),
      colour, x + side * size * .29, y + size * .06, z);
    k.add(new THREE.BoxGeometry(size * .15, size * .5, size * .05).rotateZ(side * .3),
      colour, x + side * size * .15, y - size * .29, z - size * .02);
  }
  k.add(new THREE.SphereGeometry(size * .12, 5, 4), colour, x, y, z + size * .03);
}

/** An evergreen door wreath facing +Z, with berries and a ribbon bow, centred on its ring. */
export function wreathGeometry(radius: number, seed: number): THREE.BufferGeometry {
  const k = kit(), body = new THREE.TorusGeometry(radius, radius * .3, 5, 16), p = body.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(y, x);
    const cx = Math.cos(a) * radius, cy = Math.sin(a) * radius;
    const fluff = 1 + .16 * Math.sin(a * 13 + seed) * Math.sin(Math.atan2(z, Math.hypot(x, y) - radius) * 3 + a * 5);
    p.setXYZ(i, cx + (x - cx) * fluff, cy + (y - cy) * fluff, z * fluff);
  }
  body.computeVertexNormals();
  k.paint(body, (q, i) => Math.sin(Math.atan2(q.y, q.x) * 9 + seed + i % 4) > .2 ? PALETTE.pineLight : PALETTE.pine);
  for (const angle of [.9, 2.9, 4.9]) for (const offset of [-.13, .13]) {
    const a = angle + offset, r = radius * (1 + offset * .6);
    k.add(new THREE.SphereGeometry(radius * .1, 5, 4), PALETTE.redLight, Math.cos(a) * r, Math.sin(a) * r, radius * .3);
  }
  bowParts(k, 0, -radius * 1.02, radius * .33, radius * 1.05, PALETTE.red);
  return k.merged('wreath');
}

export interface LightOptions {
  palette?: readonly number[]; seed?: number; spacing?: number; sag?: number; bulb?: number; glow?: number;
}
/** Clip a light string to a real edge: short scallops between clips, a bulb under each one. */
export function lightString(k: Kit, path: readonly THREE.Vector3[], o: LightOptions = {}): void {
  const spacing = o.spacing ?? .55, sag = o.sag ?? .09, bulb = o.bulb ?? .062, palette = o.palette ?? MERRY_BULBS;
  const lengths = [0];
  for (let i = 1; i < path.length; i++) lengths.push(lengths[i - 1]! + path[i]!.distanceTo(path[i - 1]!));
  const total = lengths[lengths.length - 1]!;
  if (total < .25) return;
  const at = (s: number): THREE.Vector3 => {
    let i = 1;
    while (i < path.length - 1 && lengths[i]! < s) i++;
    const run = Math.max(1e-6, lengths[i]! - lengths[i - 1]!);
    return path[i - 1]!.clone().lerp(path[i]!, THREE.MathUtils.clamp((s - lengths[i - 1]!) / run, 0, 1));
  };
  const clips = Math.max(1, Math.round(total / spacing)), wire: THREE.Vector3[] = [];
  for (let c = 0; c < clips; c++) {
    const a = at(total * c / clips), b = at(total * (c + 1) / clips);
    for (let q = c ? 1 : 0; q <= 4; q++) {
      const t = q / 4, p = a.clone().lerp(b, t);
      p.y -= sag * Math.sin(Math.PI * t);
      wire.push(p);
    }
    const low = a.clone().lerp(b, .5);
    low.y -= sag + bulb * 1.15;
    k.add(bulbGeometry(bulb), palette[((o.seed ?? 0) + c) % palette.length]!, low.x, low.y, low.z, o.glow ?? .95);
  }
  k.tube(wire, .02, PALETTE.wire, 3);
}

/** Uneven icicles hanging from just under a level eave. */
export function icicles(k: Kit, path: readonly THREE.Vector3[], seed: number, spacing = .3): void {
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!, b = path[i]!, count = Math.max(1, Math.floor(a.distanceTo(b) / spacing));
    for (let j = 0; j < count; j++) {
      const h = hash01(seed + i * 97 + j * 31), length = .1 + .32 * h * h + (j % 3 === 1 ? .07 : 0);
      const p = a.clone().lerp(b, (j + .5) / count);
      k.add(new THREE.CylinderGeometry(.04 + .02 * h, .003, length, 5, 1, true), PALETTE.ice,
        p.x, p.y - length / 2, p.z, .12);
    }
  }
}

export function gift(k: Kit, x: number, y: number, z: number, w: number, h: number, d: number,
  colour: number, ribbon: number, yaw: number): void {
  const g = kit();
  g.box(0, h * .43, 0, w, h * .86, d, colour);
  g.box(0, h * .9, 0, w * 1.06, h * .16, d * 1.06, mix(colour, 0xffffff, .08));
  g.box(0, h * .5, 0, w * 1.08, h * 1.01, d * .16, ribbon);
  g.box(0, h * .5, 0, w * .16, h * 1.01, d * 1.08, ribbon);
  bowParts(g, 0, h * 1.06, 0, Math.min(w, d) * .6, ribbon);
  k.adopt(g.merged('gift').rotateY(yaw).translate(x, y, z));
}

/** A candy cane with true helical stripes; the hook turns toward local +X before yaw. */
export function candyCane(k: Kit, x: number, y: number, z: number, height: number, yaw: number): void {
  const radius = height * .042, hook = height * .16, stem = height - hook, points: THREE.Vector3[] = [];
  for (let i = 0; i <= 8; i++) points.push(new THREE.Vector3(0, stem * i / 8, 0));
  for (let i = 1; i <= 10; i++) {
    const a = i / 10 * Math.PI;
    points.push(new THREE.Vector3(hook - Math.cos(a) * hook, stem + Math.sin(a) * hook, 0));
  }
  const arc = [0];
  for (let i = 1; i < points.length; i++) arc.push(arc[i - 1]! + points[i]!.distanceTo(points[i - 1]!));
  const sides = 8, geometry = tubeGeometry(points, radius, sides)!;
  geometry.rotateY(yaw).translate(x, y, z);
  k.paint(geometry, (_, i) => ((arc[Math.floor(i / sides)] ?? 0) / (height * .14) + (i % sides) / sides) % 1 < .5
    ? PALETTE.redLight : PALETTE.ivory);
  const end = new THREE.Vector3(hook * 2, stem, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  k.add(new THREE.SphereGeometry(radius, 8, 5), PALETTE.ivory, x + end.x, y + end.y, z + end.z);
}

export function lantern(k: Kit, x: number, y: number, z: number, size = 1): void {
  const s = size;
  k.cylinder(x, y + .05 * s, z, .2 * s, .24 * s, .1 * s, PALETTE.iron, 6);
  k.cylinder(x, y + .37 * s, z, .17 * s, .17 * s, .54 * s, 0xffd58b, 6, .9);
  for (let j = 0; j < 4; j++) {
    const a = j * Math.PI / 2 + Math.PI / 4, px = x + Math.sin(a) * .18 * s, pz = z + Math.cos(a) * .18 * s;
    k.rod([px, y + .1 * s, pz], [px, y + .66 * s, pz], .025 * s, PALETTE.iron, 4);
  }
  k.cylinder(x, y + .73 * s, z, .05 * s, .26 * s, .17 * s, PALETTE.iron, 6);
  k.add(new THREE.TorusGeometry(.08 * s, .018 * s, 4, 10), PALETTE.gold, x, y + .87 * s, z);
  k.oval(x, y + .8 * s, z, .42 * s, .07 * s, .42 * s, PALETTE.snow);
}

export function snowBall(k: Kit, x: number, y: number, z: number, radius: number, squash = 1, seed = 0,
  width = 30, height = 20): void {
  const geometry = new THREE.SphereGeometry(radius, width, height), p = geometry.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const px = p.getX(i), py = p.getY(i), pz = p.getZ(i);
    const rough = 1 + .018 * Math.sin(px * 5.3 + py * 3.1 + seed) * Math.cos(pz * 4.7 - py * 2.2) +
      .008 * Math.sin(py * 17 + px * 9 + seed);
    p.setXYZ(i, px * rough, py * rough * squash, pz * rough);
  }
  geometry.computeVertexNormals();
  k.paint(geometry.translate(x, y, z), q => mix(PALETTE.snowShade, PALETTE.snow, .55 + (q.y - y) / (radius * squash)));
}

/** A soft snow drift: a wobbly ring mound, or a full patch when inner is zero. */
export function snowDrift(k: Kit, inner: number, outer: number, height: number, seed: number, segments = 44): void {
  const rows = 4, positions: number[] = [], index: number[] = [];
  for (let r = 0; r <= rows; r++) for (let j = 0; j <= segments; j++) {
    const u = r / rows, a = j / segments * Math.PI * 2;
    const edge = 1 + (.06 * Math.sin(a * 5 + seed) + .03 * Math.sin(a * 11 + seed * 2)) * u;
    const radius = (inner + (outer - inner) * u) * edge;
    const y = height * Math.pow(Math.max(0, Math.sin(Math.PI * u)), .8) * (.82 + .18 * Math.sin(a * 3 + seed)) - .03;
    positions.push(Math.sin(a) * radius, y, Math.cos(a) * radius);
    if (r && j) {
      const c = r * (segments + 1) + j, b = c - segments - 1;
      index.push(b - 1, c - 1, b, b, c - 1, c);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  k.paint(geometry, q => mix(PALETTE.snowShade, PALETTE.snow, .35 + q.y / Math.max(.01, height) * .9));
}

export interface TreeStyle {
  height: number; radius: number; base: number; tips: readonly number[]; seed: number;
  bulb: number; bauble: number; sag: number; palette: readonly number[]; topper?: number;
}
/** Where each tier's rings sit down its slant. The last ring hugs the hem so the snow on a
 * bough point fades out within its final tenth instead of washing down the bough. */
const BOUGH_RINGS = [0, .25, .5, .75, .9, 1] as const;

/** Evergreen tiers whose boughs end in sharp, drooping points, so each hem reads as a
 * serrated star rather than pleated cloth. Snow caps only the bough points; lights drape
 * from point to point and baubles hang beneath alternate points. */
export function evergreen(k: Kit, o: TreeStyle): void {
  const tiers = o.tips.length, rows = BOUGH_RINGS.length - 1, span = o.height - o.base;
  for (let tier = 0; tier < tiers; tier++) {
    const f = tier / tiers, tips = o.tips[tier]!, columns = tips * 4, twist = tier * .55 + o.seed % 7;
    const hem = o.base + span * .72 * f;
    const apex = tier === tiers - 1 ? o.height : Math.min(o.height, hem + span * .4);
    const R = o.radius * (1 - .78 * f);
    // 1 on a bough's spine, falling away steeply to 0 in the notch between two boughs.
    const spine = (j: number): number => ((Math.cos(j / columns * Math.PI * 2 * tips) + 1) / 2) ** 3;
    const positions: number[] = [], index: number[] = [];
    for (let r = 0; r <= rows; r++) for (let j = 0; j <= columns; j++) {
      const u = BOUGH_RINGS[r]!, a = j / columns * Math.PI * 2 + twist, tip = spine(j);
      // The serration grows toward the hem; higher up each tier stays a smooth cone.
      const rho = R * u * (1 + .1 * (2 * tip - 1) * u * u) * (1 + .02 * Math.sin(a * 17 + tier));
      const y = apex - (apex - hem) * u - R * .14 * u * u * tip + R * .04 * u * u * (1 - tip);
      positions.push(Math.sin(a) * rho, y, Math.cos(a) * rho);
      if (r && j) {
        const c = r * (columns + 1) + j, b = c - columns - 1;
        index.push(b - 1, c - 1, b, b, c - 1, c);
      }
    }
    const foliage = new THREE.BufferGeometry();
    foliage.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    foliage.setIndex(index);
    foliage.computeVertexNormals();
    // A soft shade change toward each bough point, never a stripe down the tier. Snow sits
    // only on the points themselves; a faint glow keeps the boughs from going black beside
    // their own lights at night.
    k.paint(foliage, (_, i) => {
      const r = Math.floor(i / (columns + 1)), j = i % (columns + 1), u = BOUGH_RINGS[r]!, tip = spine(j);
      const green = mix(mix(PALETTE.pineDark, PALETTE.pine, .3 + .7 * u), PALETTE.pineLight, tip * u * u * .3);
      return r === rows && tip > .6 && hash01(j * 7.3 + tier * 31 + o.seed) > .2 ? mix(green, PALETTE.snow, .9) : green;
    }, .04);
    const ends: THREE.Vector3[] = [];
    for (let m = 0; m < tips; m++) {
      // The very point of each bough, where the hem's spine ends.
      const a = m / tips * Math.PI * 2 + twist, rho = R * 1.08;
      ends.push(new THREE.Vector3(Math.sin(a) * rho, hem - R * .14 + .02, Math.cos(a) * rho));
    }
    const wire: THREE.Vector3[] = [];
    for (let m = 0; m < tips; m++) {
      const a = ends[m]!, b = ends[(m + 1) % tips]!;
      for (let q = m ? 1 : 0; q <= 4; q++) {
        const t = q / 4, p = a.clone().lerp(b, t);
        p.y -= o.sag * Math.sin(Math.PI * t);
        wire.push(p);
      }
      const low = a.clone().lerp(b, .5);
      low.y -= o.sag + o.bulb * 1.15;
      k.add(bulbGeometry(o.bulb), o.palette[(m + tier * 2 + o.seed) % o.palette.length]!, low.x, low.y, low.z, 1);
      if (m % 2 === 0) {
        k.add(new THREE.SphereGeometry(o.bauble, 8, 6), BAUBLES[(m / 2 + tier + o.seed) % BAUBLES.length]!,
          a.x, a.y - .1 - o.bauble, a.z, .12);
        k.cylinder(a.x, a.y - .1 + o.bauble * .1, a.z, o.bauble * .28, o.bauble * .3, o.bauble * .3, PALETTE.gold, 6, 0, true);
      }
    }
    k.tube(wire, Math.max(.014, o.bulb * .22), PALETTE.wire, 3);
  }
  if (o.topper) {
    // Two crossed faceted stars read as one solid star from every street.
    for (const turn of [0, Math.PI / 2]) {
      k.add(starGeometry(o.topper, o.topper * .3).rotateY(turn), PALETTE.gold, 0, o.height + o.topper * .72, 0, 1.6);
    }
  }
}

export function signBoard(k: Kit, width: number, y: number, z: number): void {
  for (const x of [-width * .4, width * .4]) k.box(x, (y + .1) / 2 - .05, z - .04, .12, y + .1, .12, PALETTE.timber);
  k.box(0, y, z, width + .14, .7, .12, PALETTE.goldDeep);
  k.box(0, y, z + .065, width, .58, .04, PALETTE.purple);
  k.oval(0, y + .37, z, width + .3, .14, .26, PALETTE.snow, 0, true);
}
export function signLabel(text: string, width: number, y: number, z: number,
  resources: Set<THREE.Texture | THREE.Material>, geometries: Set<THREE.BufferGeometry>): THREE.Mesh | undefined {
  if (typeof document === 'undefined') return;
  // The canvas keeps the panel's own proportions, so the lettering is never stretched.
  const panelWidth = width * .97, panelHeight = .56;
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = Math.round(512 * panelHeight / panelWidth);
  const context = canvas.getContext('2d');
  if (!context) return;
  const w = canvas.width, h = canvas.height;
  context.fillStyle = '#5b3d86'; context.fillRect(0, 0, w, h);
  context.strokeStyle = '#f3c35b'; context.lineWidth = 5; context.strokeRect(9, 9, w - 18, h - 18);
  context.fillStyle = '#fff0cf'; context.textAlign = 'center'; context.textBaseline = 'middle';
  const font = (size: number): string => 'bold ' + Math.floor(size) + 'px Georgia, serif';
  const fitted = (line: string): number => {
    context.font = font(100);
    return 100 * (w - 72) / Math.max(1, context.measureText(line).width);
  };
  // One line, or two balanced lines when that lets a narrow board carry larger lettering.
  let lines = [text], size = Math.min(h * .46, fitted(text));
  let best: { lines: string[]; size: number } | undefined;
  const words = text.split(' ');
  for (let i = 1; i < words.length; i++) {
    const pair = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    const pairSize = Math.min(h * .33, ...pair.map(fitted));
    if (!best || pairSize > best.size) best = { lines: pair, size: pairSize };
  }
  if (best && best.size > size * 1.2) ({ lines, size } = best);
  context.font = font(size);
  context.shadowColor = 'rgba(30, 14, 50, .6)'; context.shadowBlur = 4; context.shadowOffsetY = 2;
  lines.forEach((line, i) => context.fillText(line, w / 2, h / 2 + 2 + (i - (lines.length - 1) / 2) * size * 1.08));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
  const material = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
  const geometry = new THREE.PlaneGeometry(panelWidth, panelHeight);
  resources.add(texture); resources.add(material); geometries.add(geometry);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'winterlight-handpainted-sign';
  mesh.position.set(0, y, z + .095);
  return mesh;
}

/* ------------------------------------------------------------------------------------------
 * Building dressing follows the rendered model, never the collider box. Anchors are in each
 * model's normalized frame (x/z in -0.5..0.5, y 0..1 from its floor), measured on the GLBs
 * with the same placement bounds the district renderers use. +Z is the street front.
 * ---------------------------------------------------------------------------------------- */
interface Run { path: readonly P[]; out?: readonly [number, number] }
interface Facade {
  /** Roof edges, gables and parapets that carry light strings. */
  runs: readonly Run[];
  /** Level eaves that grow icicles. */
  eaves: readonly (readonly P[])[];
  /** Door (or porch rail) centre with the door's normalized width. */
  wreath?: { at: P; width: number };
  /** Gold star mount for a restored town: a ridge, gable apex or parapet centre. */
  star?: P;
  /** The level ridge or parapet span (normalized x) a star may step along to clear a rooftop relic. */
  slide?: readonly [number, number];
  warm?: boolean;
}
const FACADES = {
  pinkHome: {
    runs: [{ path: [[-.37, .7, .436], [.485, .7, .436]] }],
    eaves: [[[-.37, .7, .436], [.485, .7, .436]]],
    wreath: { at: [.035, .158, .424], width: .069 }, star: [-.14, .995, .133], slide: [-.36, .2],
  },
  creamHome: {
    runs: [{ path: [[-.465, .694, .297], [.465, .694, .297]] }, { path: [[-.465, .366, .416], [.465, .366, .416]] }],
    eaves: [[[-.465, .694, .297], [.465, .694, .297]], [[-.465, .366, .416], [.465, .366, .416]]],
    wreath: { at: [.005, .158, .425], width: .09 }, star: [0, .98, 0], slide: [-.38, .38],
  },
  yellowHome: {
    runs: [{ path: [[-.475, .706, .406], [.475, .706, .406]] }],
    eaves: [[[-.475, .706, .406], [.475, .706, .406]]],
    wreath: { at: [0, .158, .398], width: .08 }, star: [0, .999, .01], slide: [-.38, .38],
  },
  farmhouse: {
    runs: [{ path: [[-.188, .785, .406], [.149, .785, .406]] }, { path: [[.158, .588, .406], [.485, .588, .406]] },
      { path: [[-.485, .415, .386], [-.21, .5, .386]] }],
    eaves: [[[-.188, .785, .406], [.149, .785, .406]], [[.158, .588, .406], [.485, .588, .406]]],
    wreath: { at: [-.01, .17, .398], width: .08 }, star: [-.02, .998, .01], slide: [-.14, .1],
  },
  // The blue cottage's entrance side is the model's -Z. This entry is already turned to the street.
  // Its wreath hangs on the door itself, clear of the porch-eave lights above.
  cottage: {
    runs: [{ path: [[-.03, .997, .475], [-.446, .7, .475]] }, { path: [[.396, .702, .089], [-.02, .999, .089]] },
      { path: [[.01, .394, .446], [.356, .394, .446]] }],
    eaves: [[[.01, .394, .446], [.356, .394, .446]]],
    wreath: { at: [.183, .177, .452], width: .11 }, star: [-.03, .997, .475],
  },
  barn: {
    runs: [{ path: [[-.297, .797, .44], [0, .985, .44], [.297, .797, .44]] },
      { path: [[-.495, .35, .416], [-.297, .53, .416]] }, { path: [[.297, .53, .416], [.495, .35, .416]] }],
    eaves: [],
    wreath: { at: [0, .37, .425], width: .5 }, star: [0, .985, .44],
  },
  stall: {
    runs: [{ path: [[.5, .72, -.5], [.5, .72, .5]], out: [1, 0] }, { path: [[-.5, .72, .5], [-.5, .72, -.5]], out: [-1, 0] },
      { path: [[-.5, .72, .5], [0, .98, .5], [.5, .72, .5]] },
      { path: [[.5, .72, -.5], [0, .98, -.5], [-.5, .72, -.5]], out: [0, -1] }],
    eaves: [], star: [0, .99, .5],
  },
  // The Dam's control house body matches its collider; lights run under the roof slab.
  controlHouse: {
    runs: [{ path: [[-.5, .985, .5], [.5, .985, .5]] }, { path: [[.5, .985, -.5], [-.5, .985, -.5]], out: [0, -1] }],
    eaves: [], warm: true,
  },
} satisfies Record<string, Facade>;

/** Downtown parapet tops: [left, right, height, front], per authored shop shell. */
type Parapet = readonly [number, number, number, number];
const SHOP_PARAPETS: Partial<Record<string, readonly Parapet[]>> = {
  cornerShop: [[-.495, -.366, .718, .32], [-.356, .495, .985, .347]],
  kayShop: [[-.436, .495, .985, .347]],
  cinema: [[-.495, -.03, .678, .319], [-.02, .495, .985, .319]],
  cafe: [[-.495, -.02, .54, .307], [-.01, .495, .985, .307]],
  kayHouse: [[-.495, .495, .985, .334]],
  market: [[-.495, -.366, .787, .301], [-.356, .495, .985, .319]],
  bakery: [[-.446, .495, .985, .331]],
  boutique: [[-.475, -.277, .985, .339], [-.267, -.109, .777, .382], [-.099, .099, .985, .339],
    [.109, .267, .777, .382], [.277, .475, .985, .339]],
  arcade: [[-.475, .495, .866, .321]],
  townhouse: [[-.406, .455, .916, .375]],
  brickHouse: [[-.495, .495, .787, .368]],
};
const shopFacades = new Map<string, Facade>();
function shopFacade(model: string): Facade | undefined {
  const parapets = SHOP_PARAPETS[model];
  if (!parapets) return;
  let facade = shopFacades.get(model);
  if (!facade) {
    const top = parapets.reduce((best, next) => next[2] > best[2] + .001 ||
      (Math.abs(next[2] - best[2]) <= .001 && next[1] - next[0] > best[1] - best[0]) ? next : best);
    facade = {
      runs: parapets.map(([left, right, y, z]) => ({ path: [[left + .01, y, z], [right - .01, y, z]] as const })),
      eaves: [], star: [(top[0] + top[1]) / 2, top[2], top[3] - .02], slide: [top[0] + .06, top[1] - .06], warm: true,
    };
    shopFacades.set(model, facade);
  }
  return facade;
}

interface Frame {
  yaw: number;
  /** Dressing units (unscaled metres) per normalized unit along x, y and z. */
  span: THREE.Vector3;
  at(n: readonly number[]): THREE.Vector3;
}
/** Authored shells fill their anchor box axis by axis (the district baker trims 4% / 2%). */
function authoredFrame(size: Vec3, scale: number, yaw: number, fill = .96, fillY = .98): Frame {
  const span = new THREE.Vector3(size.x * fill / scale, size.y * fillY / scale, size.z * fill / scale);
  return { yaw, span, at: ([x = 0, y = 0, z = 0]) => new THREE.Vector3(x * span.x, (y - .5) * span.y, z * span.z) };
}
/** Sourced models keep their proportions: the same uniform fit as the district baker. */
function fittedFrame(native: P, size: Vec3, scale: number, yaw: number, path: string): Frame {
  const fit = fitLibraryModel(new THREE.Vector3(...native), new THREE.Vector3(size.x, size.y, size.z), path);
  const span = new THREE.Vector3(native[0] * fit.scale.x / scale, native[1] * fit.scale.y / scale, native[2] * fit.scale.z / scale);
  const floor = -size.y / 2 / scale;
  return { yaw: yaw + fit.yaw, span, at: ([x = 0, y = 0, z = 0]) => new THREE.Vector3(x * span.x, floor + y * span.y, z * span.z) };
}
const BARN_SPAN: P = [.4989, .4441, .704];
const STALL_SPAN: P = [1, 1.237, 1];

interface FacadeChoice { facade: Facade; frame: Frame }
function facadeFor(model: string, prop: PropDescriptor, yaw: number, scale: number): FacadeChoice | undefined {
  switch (model) {
    case 'pinkHome': case 'creamHome': case 'yellowHome': case 'farmhouse':
      return { facade: FACADES[model], frame: authoredFrame(prop.size, scale, yaw) };
    case 'cottage':
      // The renderer turns the cottage half a turn; the table above is pre-turned to match.
      return { facade: FACADES.cottage, frame: authoredFrame(prop.size, scale, yaw - Math.PI) };
    case 'barn':
      return { facade: FACADES.barn, frame: fittedFrame(BARN_SPAN, prop.size, scale, yaw, HOOFINGTON_MODELS.barn) };
    case 'produceStall': case 'flowerStall':
      return { facade: FACADES.stall, frame: fittedFrame(STALL_SPAN, prop.size, scale, yaw, DOWNTOWN_MODELS[model]) };
    default: {
      const facade = shopFacade(model);
      return facade ? { facade, frame: authoredFrame(prop.size, scale, yaw) } : undefined;
    }
  }
}
/** Use the district renderers' own model choices, so every garland lands on the drawn building. */
function facadeChoices(island: IslandData, scale: number): Map<PropDescriptor, FacadeChoice> {
  const choices = new Map<PropDescriptor, FacadeChoice>();
  const plans: { model: string; yaw: number; source?: PropDescriptor }[] = [];
  try { plans.push(...makeHoofingtonPlacements(island)); } catch { /* Unmapped homes simply stay plain. */ }
  try { plans.push(...makeDowntownPlacements(island)); } catch { /* Unmapped shops simply stay plain. */ }
  for (const plan of plans) {
    if (!plan.source || choices.has(plan.source)) continue;
    const choice = facadeFor(plan.model, plan.source, plan.yaw, scale);
    if (choice) choices.set(plan.source, choice);
  }
  for (const prop of island.props) {
    if (choices.has(prop)) continue;
    // The keeper's cottage and the cape house are the white versions of the village shells,
    // drawn by the prop library, which fits authored shells to 98% of the anchor box.
    if (prop.poiId === 'old-lighthouse' && (prop.kind === 'house' || prop.kind === 'cottage')) {
      choices.set(prop, { facade: prop.kind === 'house' ? FACADES.creamHome : FACADES.pinkHome,
        frame: authoredFrame(prop.size, scale, prop.transform.rotationY, .98, .98) });
    } else if (prop.kind === 'control-house') {
      choices.set(prop, { facade: FACADES.controlHouse, frame: authoredFrame(prop.size, scale, prop.transform.rotationY, 1, 1) });
    }
  }
  return choices;
}

function dressFacade(prop: PropDescriptor, { facade, frame }: FacadeChoice, material: THREE.Material): THREE.Mesh {
  const k = kit(), seed = hashString(prop.id);
  const palette = facade.warm || seed % 3 === 0 ? WARM_BULBS : MERRY_BULBS;
  for (const [index, run] of facade.runs.entries()) {
    const [ox, oz] = run.out ?? [0, 1];
    lightString(k, run.path.map(n => frame.at(n).add(new THREE.Vector3(ox * .07, -.05, oz * .07))),
      { palette, seed: seed + index * 7 });
    // Downtown cornices also carry a draped evergreen swag beneath the lights.
    if (facade.warm && !run.out) evergreenSwag(k, run.path.map(n => frame.at(n).add(new THREE.Vector3(0, -.12, .1))), seed + index);
  }
  for (const [index, eave] of facade.eaves.entries()) {
    icicles(k, eave.map(n => frame.at(n).add(new THREE.Vector3(0, -.07, -.04))), seed + index * 13);
  }
  if (facade.wreath) {
    const at = frame.at(facade.wreath.at);
    const radius = THREE.MathUtils.clamp(facade.wreath.width * frame.span.x * .35, .2, .75);
    k.adopt(wreathGeometry(radius, seed % 17).translate(at.x, at.y, at.z + radius * .3));
  }
  return k.finish('winterlight-house-trimmings', material);
}

/** Pine roping hung in deep scallops along a cornice, with a small bow at every hook. */
function evergreenSwag(k: Kit, path: readonly THREE.Vector3[], seed: number): void {
  const start = path[0], end = path[path.length - 1];
  if (!start || !end) return;
  const length = start.distanceTo(end), hooks = Math.max(1, Math.round(length / 1.6)), rope: THREE.Vector3[] = [];
  for (let h = 0; h < hooks; h++) {
    const a = start.clone().lerp(end, h / hooks), b = start.clone().lerp(end, (h + 1) / hooks);
    for (let q = h ? 1 : 0; q <= 6; q++) {
      const t = q / 6, p = a.clone().lerp(b, t);
      p.y -= .32 * Math.sin(Math.PI * t);
      rope.push(p);
    }
  }
  k.tube(rope, t => .085 * (1 + .22 * Math.sin(t * 160 + seed)),
    (_, i) => Math.floor(i / 6) % 3 ? PALETTE.pine : PALETTE.pineLight, 6);
  for (let h = 0; h <= hooks; h++) {
    const p = start.clone().lerp(end, h / hooks);
    bowParts(k, p.x, p.y - .04, p.z + .07, .3, PALETTE.red);
  }
}

/** Warm bulbs on a wire swagged between boardwalk post crowns. The wire ties on just under
 * each finial and hangs on the deck side of the guard, clear of the top rail and its posts.
 * A bay that already carries pennant bunting is left to its flags. */
function railFestoon(k: Kit, posts: readonly THREE.Vector3[], inward: THREE.Vector3, seed: number,
  flagged: (a: THREE.Vector3, b: THREE.Vector3) => boolean): void {
  const tie = inward.clone().multiplyScalar(.09), hang = inward.clone().multiplyScalar(.19);
  let wire: THREE.Vector3[] = [];
  const string = (): void => {
    if (wire.length > 1) k.tube(wire, .018, PALETTE.wire, 3);
    wire = [];
  };
  for (let i = 1; i < posts.length; i++) {
    const a = posts[i - 1]!.clone().setY(posts[i - 1]!.y - .04), b = posts[i]!.clone().setY(posts[i]!.y - .04);
    if (flagged(a, b)) { string(); continue; }
    const sag = Math.min(.3, a.distanceTo(b) * .15);
    for (let q = wire.length ? 1 : 0; q <= 8; q++) {
      const t = q / 8, p = a.clone().lerp(b, t).add(q === 0 || q === 8 ? tie : hang);
      p.y -= sag * Math.sin(Math.PI * t);
      wire.push(p);
    }
    for (const [n, t] of [.28, .5, .72].entries()) {
      const p = a.clone().lerp(b, t).add(hang);
      p.y -= sag * Math.sin(Math.PI * t) + .07;
      k.add(bulbGeometry(.058), WARM_BULBS[(seed + i * 3 + n) % WARM_BULBS.length]!, p.x, p.y, p.z, .95);
    }
  }
  string();
}

/** A gold star on the ridge. Where a Goat relic rests on the roof, the star steps along the
 * level ridge (never off it) to stand clear, or the roof keeps the relic to itself. */
function restoredStar({ facade, frame }: FacadeChoice, material: THREE.Material, origin: Vec3, scale: number,
  relics: readonly Vec3[]): THREE.Mesh | undefined {
  if (!facade.star) return;
  const radius = THREE.MathUtils.clamp(frame.span.x * .045, .32, .6);
  const [x, y, z] = facade.star;
  const [low, high]: readonly [number, number] = facade.slide ?? [x, x];
  const cos = Math.cos(frame.yaw), sin = Math.sin(frame.yaw);
  const clear = (point: THREE.Vector3): boolean => relics.every(relic => Math.hypot(
    relic.x - (origin.x + (point.x * cos + point.z * sin) * scale),
    relic.y - (origin.y + (point.y + radius * .78) * scale),
    relic.z - (origin.z + (point.z * cos - point.x * sin) * scale)) > 2.4 * scale);
  let at: THREE.Vector3 | undefined;
  for (const step of [0, -.18, .18, -.3, .3, -.42, .42]) {
    const candidate = frame.at([THREE.MathUtils.clamp(x + step, Math.min(low, x), Math.max(high, x)), y, z]);
    if (clear(candidate)) { at = candidate; break; }
  }
  if (!at) return;
  const k = kit();
  k.rod([at.x, at.y - .1, at.z], [at.x, at.y + radius * .5, at.z], .035, PALETTE.goldDeep, 5);
  k.add(starGeometry(radius, radius * .3), PALETTE.gold, at.x, at.y + radius * .78, at.z + .02, 1.2);
  return k.finish('winterlight-restored-star', material);
}

/** Evergreen roping wound tightly round a lamp post, with warm bulbs and a bow facing +X. */
function postGarland(k: Kit, bottom: number, top: number, radiusAt: (height: number) => number,
  turns: number, seed: number): void {
  const points: THREE.Vector3[] = [], steps = Math.ceil(turns * 12);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, height = bottom + (top - bottom) * t, a = t * turns * Math.PI * 2 + seed % 6;
    const r = radiusAt(height) + .045;
    points.push(new THREE.Vector3(Math.cos(a) * r, height, Math.sin(a) * r));
  }
  k.tube(points, t => .05 * (1 + .18 * Math.sin(t * 90 + seed)),
    (_, i) => Math.floor(i / 10) % 3 ? PALETTE.pine : PALETTE.pineLight, 5);
  for (let i = 3; i < points.length; i += 6) {
    const p = points[i]!, out = new THREE.Vector3(p.x, 0, p.z).normalize();
    k.add(bulbGeometry(.045), WARM_BULBS[(seed + i) % WARM_BULBS.length]!, p.x + out.x * .05, p.y - .02, p.z + out.z * .05, .95);
  }
  const bow = kit();
  bowParts(bow, 0, 0, 0, .34, PALETTE.red);
  k.adopt(bow.merged('lamp bow').rotateY(Math.PI / 2).translate(radiusAt(top) + .1, top + .08, 0));
}

/* ------------------------------------------------------------------------------------------
 * Snowgoat: three climbable snowballs (their colliders live in WinterlightFestival) dressed
 * as a resting goat: tucked front legs, a scarf, stick arms with mittens, and a goat's head
 * with a muzzle, floppy ears, swept-back horns and a frosty beard.
 * ---------------------------------------------------------------------------------------- */
function snowGoatPart(stage: 1 | 2 | 3, material: THREE.Material): THREE.Mesh {
  const k = kit(), ball = WINTERLIGHT_SNOWGOAT_BALLS[stage - 1]!;
  snowBall(k, 0, ball.y, 0, ball.radius, ball.scaleY, stage * 3.1);
  if (stage === 1) {
    for (const side of [-1, 1]) {
      k.oval(side * .82, .42, 1.92, .95, .78, 1.15, PALETTE.snow, side * .12, true);
      for (const toe of [-1, 1]) k.oval(side * .82 + toe * .11, .17, 2.43, .19, .24, .18, PALETTE.coal);
    }
    k.oval(0, 1.75, -2.18, .55, .7, .45, PALETTE.snow);
  } else if (stage === 2) {
    for (const [y, z] of [[4.05, 1.6], [4.6, 1.73], [5.15, 1.67]] as const) k.oval(0, y, z, .24, .24, .12, PALETTE.coal);
    for (const side of [-1, 1]) {
      const arm = [[1.45, 5.05, .05], [1.95, 5.28, .12], [2.4, 5.52, .2], [2.66, 5.72, .26]] as const;
      k.tube(arm.map(([x, y, z]) => new THREE.Vector3(side * x, y, z)), t => .085 - .03 * t, PALETTE.timber, 5);
      k.rod([side * 2.12, 5.37, .15], [side * 2.3, 5.84, .1], .035, PALETTE.timber, 4);
      k.oval(side * 2.86, 5.9, .3, .46, .56, .3, PALETTE.red, 0, true);
      k.oval(side * 2.68, 5.98, .44, .18, .26, .16, PALETTE.red);
      k.add(new THREE.TorusGeometry(.17, .06, 4, 10).rotateY(Math.PI / 2).rotateZ(side * (Math.PI / 2 - .55)),
        PALETTE.ivory, side * 2.69, 5.74, .27);
    }
  } else {
    k.oval(0, 6.6, 1.0, .98, .74, .95, PALETTE.snow, 0, true);
    k.oval(0, 6.7, 1.43, .34, .2, .16, PALETTE.coal);
    for (let i = 0; i < 5; i++) {
      const x = -.22 + i * .11;
      k.oval(x, 6.42 + .07 * (x / .22) ** 2, 1.38, .07, .07, .06, PALETTE.coal);
    }
    for (const side of [-1, 1]) {
      k.oval(side * .42, 7.18, 1.12, .2, .26, .12, PALETTE.coal);
      k.add(new THREE.SphereGeometry(.035, 5, 4), PALETTE.ivory, side * .38, 7.24, 1.19);
      k.add(new THREE.SphereGeometry(.5, 10, 6).scale(.78, .26, .4).rotateZ(-side * .55), PALETTE.snow, side * 1.3, 7.0, .08);
      k.add(new THREE.SphereGeometry(.5, 8, 5).scale(.55, .12, .26).rotateZ(-side * .55), PALETTE.earPink, side * 1.33, 6.99, .2);
      const sweep = new THREE.CatmullRomCurve3([[.38, 7.95, .05], [.5, 8.5, -.3], [.62, 8.85, -.8], [.72, 8.72, -1.3],
        [.78, 8.32, -1.58]].map(([x, y, z]) => new THREE.Vector3(side * x!, y!, z!))).getPoints(16);
      const sides = 7;
      k.tube(sweep, t => .26 - .2 * t, (_, i) => Math.floor(i / sides) % 3 ? PALETTE.horn : PALETTE.hornRidge, sides);
    }
    k.add(new THREE.CylinderGeometry(.22, .02, .6, 7).rotateX(.2), PALETTE.snow, 0, 6.08, 1.3);
    for (const side of [-1, 1]) k.oval(.62 + side * .13, 7.98, .64, .34, .05, .16, PALETTE.pineLight, side * .6);
    for (const [x, z] of [[.6, .7], [.68, .66], [.62, .6]] as const) k.add(new THREE.SphereGeometry(.06, 5, 4), PALETTE.redLight, x, 8.03, z);
  }
  return k.finish('winterlight-snowgoat-stage-' + stage, material);
}
/** A knitted scarf at the neck (y 6.1 in the station frame); its tails drape over the belly. */
function snowGoatScarf(material: THREE.Material): THREE.Mesh {
  const k = kit(), stripe = (y: number) => Math.floor((y + 10) * 4.5) % 2 ? PALETTE.red : PALETTE.ivory;
  const ring = new THREE.TorusGeometry(.95, .2, 8, 28).rotateX(Math.PI / 2);
  k.paint(ring, q => (Math.floor((Math.atan2(q.z, q.x) + Math.PI) / (Math.PI / 9)) % 2 ? PALETTE.red : PALETTE.redLight));
  const tails = [[[.42, -.1, 1.08], [.46, -.6, 1.56], [.5, -1.15, 1.74]], [[.7, -.1, .9], [.78, -.55, 1.36], [.84, -1.05, 1.52]]] as const;
  for (const tail of tails) {
    for (let s = 1; s < tail.length; s++) {
      const a = new THREE.Vector3(...tail[s - 1]!), b = new THREE.Vector3(...tail[s]!), axis = b.clone().sub(a);
      const strip = new THREE.BoxGeometry(.34, axis.length() + .06, .09)
        .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.clone().normalize()));
      k.add(strip, q => stripe(q.y), (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    }
    const end = tail[tail.length - 1]!;
    for (let j = 0; j < 4; j++) k.box(end[0] - .12 + j * .08, end[1] - .14, end[2], .045, .2, .05, PALETTE.ivory);
  }
  return k.finish('winterlight-snowgoat-knitted-scarf', material);
}
function snowWorkshop(material: THREE.Material): THREE.Mesh {
  const k = kit();
  snowBall(k, -.9, .55, .3, .62, .92, 1.3, 20, 14);
  snowBall(k, .45, .42, -.35, .45, .92, 2.1, 18, 12);
  snowBall(k, .05, .3, .78, .3, .92, 3.7, 14, 10);
  k.rod([1.3, .08, .55], [1.72, 1.95, .35], .04, PALETTE.timber, 6);
  k.box(1.72, 1.98, .35, .3, .06, .06, PALETTE.timber, 0, 0, -.22);
  k.box(1.27, .3, .56, .42, .52, .05, PALETTE.red, 0, 0, -.22);
  k.cylinder(1.55, .21, 1.25, .28, .22, .42, PALETTE.timber, 10);
  k.add(new THREE.TorusGeometry(.27, .025, 4, 16).rotateX(Math.PI / 2), PALETTE.iron, 1.55, .38, 1.25);
  k.oval(1.55, .43, 1.25, .48, .14, .48, PALETTE.snow);
  return k.finish('winterlight-empty-snow-workshop', material);
}

export function paintedMaterial(clock: { value: number }, light: { value: number }): THREE.MeshLambertMaterial {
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

/* Pickups: each keepsake looks like what the journal calls it. */
const PRESENT_PAINT: Partial<Record<string, readonly [number, number]>> = {
  'present-farm': [0xc8323f, 0xf4c55c], 'present-woodland': [0x2f7a52, 0xfff1d8],
  'present-market': [0x6a4396, 0xf4c55c], 'present-crew': [0xe5863a, 0x2c4a7a],
  'present-seaside': [0x2fa3a8, 0xff8a73], 'present-lighthouse': [0xf6f1e6, 0xc8323f],
};
function pickupKey(item: Pick<WinterlightItemSite, 'kind' | 'id'>): string {
  if (item.kind === 'snowball') return 'snowball';
  if (item.kind === 'present') return item.id;
  const silver = item.id.includes('mountain') || item.id.includes('keepers') ? '-silver' : '';
  for (const style of ['star', 'bell', 'lantern', 'candy', 'float', 'ribbon'] as const) {
    if (item.id.includes(style)) return 'ornament-' + style + silver;
  }
  return 'ornament-bauble';
}
function pickupShape(key: string): THREE.BufferGeometry {
  const k = kit();
  if (key === 'snowball') {
    snowBall(k, 0, 0, 0, .42, .95, 2.3, 20, 14);
    for (const side of [-1, 1]) {
      k.add(new THREE.SphereGeometry(.5, 7, 4).scale(.36, .05, .15).rotateY(side * .55), PALETTE.pine, side * .11, .41, .02);
    }
    for (const [x, z] of [[-.04, .06], [.05, .07], [0, -.02]] as const) k.add(new THREE.SphereGeometry(.05, 5, 4), PALETTE.redLight, x, .44, z);
  } else if (key.startsWith('present-')) {
    const [paint, ribbon] = PRESENT_PAINT[key] ?? [PALETTE.red, PALETTE.gold];
    gift(k, 0, -.38, 0, .72, .62, .66, paint, ribbon, .12);
  } else if (key.startsWith('ornament-star')) {
    k.add(starGeometry(.46, .15), key.endsWith('silver') ? 0xe3ecf5 : PALETTE.gold, 0, 0, 0, .35);
    k.add(new THREE.TorusGeometry(.06, .016, 4, 10), PALETTE.goldDeep, 0, .5, 0);
  } else if (key.startsWith('ornament-bell')) {
    const profile = ([[0, .42], [.07, .42], [.1, .36], [.13, .22], [.16, .02], [.22, -.18], [.33, -.3], [.36, -.36], [.3, -.36]] as const)
      .map(([x, y]) => new THREE.Vector2(x, y));
    k.add(new THREE.LatheGeometry(profile, 14), key.endsWith('silver') ? 0xc8924a : 0xe6b24a, 0, 0, 0, .2);
    k.add(new THREE.SphereGeometry(.07, 6, 4), PALETTE.goldDeep, 0, -.4, 0);
    k.add(new THREE.TorusGeometry(.06, .016, 4, 10), PALETTE.goldDeep, 0, .48, 0);
    bowParts(k, 0, .36, .1, .32, PALETTE.red);
  } else if (key.startsWith('ornament-lantern')) {
    lantern(k, 0, -.42, 0, .95);
  } else if (key.startsWith('ornament-candy')) {
    candyCane(k, -.2, -.45, 0, 1.0, 0);
    bowParts(k, -.2, .1, .07, .3, PALETTE.pineLight);
  } else if (key.startsWith('ornament-float')) {
    k.add(new THREE.SphereGeometry(.36, 16, 12), 0x63c7cc, 0, 0, 0, .25);
    k.add(new THREE.TorusGeometry(.37, .02, 4, 24).rotateX(Math.PI / 2), 0xc9a46b);
    for (const turn of [0, Math.PI / 2]) k.add(new THREE.TorusGeometry(.37, .02, 4, 24).rotateY(turn), 0xc9a46b);
    k.add(new THREE.TorusGeometry(.06, .016, 4, 10), 0xc9a46b, 0, .43, 0);
  } else if (key.startsWith('ornament-ribbon')) {
    bowParts(k, 0, .12, 0, .9, PALETTE.red);
    for (const side of [-1, 1]) k.box(side * .2, -.28, -.02, .14, .55, .04, PALETTE.red, 0, 0, side * .18);
    k.add(new THREE.SphereGeometry(.09, 6, 5), PALETTE.gold, 0, .13, .1);
  } else {
    k.add(new THREE.SphereGeometry(.38, 16, 12), PALETTE.gold, 0, 0, 0, .25);
    k.add(new THREE.TorusGeometry(.385, .035, 4, 24).rotateX(Math.PI / 2), PALETTE.ivory);
    k.cylinder(0, .4, 0, .09, .1, .12, PALETTE.goldDeep, 8);
    k.add(new THREE.TorusGeometry(.06, .016, 4, 10), PALETTE.goldDeep, 0, .5, 0);
  }
  const geometry = k.merged('pickup ' + key);
  geometry.computeBoundingSphere();
  return geometry;
}

interface SceneBatch {
  mesh: THREE.Mesh; centre: THREE.Vector3; radius: number; town?: PoiId;
  cull: (inView: (bounds: { sphere: THREE.Sphere; box: THREE.Box3 }) => boolean) => boolean;
}
interface StationRig {
  site: WinterlightStationSite; root: THREE.Group;
  gifts?: THREE.Object3D; glow?: { value: number };
  before?: THREE.Object3D; after?: THREE.Object3D;
}
const SIGN_TEXT: Record<WinterlightStationSite['kind'], readonly [string, string]> = {
  snowman: ['BUILD THE GREAT SNOWGOAT', 'THE GREAT SNOWGOAT'],
  finale: ['THE WINTERLIGHT TREE', 'MERRY WINTERLIGHT!'],
  decorations: ['LIGHTS MISSING!', 'LIGHTS RESTORED'],
  delivery: ['GIFTS FOR THE TOWN', 'GIFTS DELIVERED'],
};

/** Shared geometry and per-district batches keep hundreds of tiny festive details
 * out of the draw-call hot path. Existing winter shaders own roof snow and weather. */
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
    let batch = staticParts.get(key);
    if (!batch) { batch = { parts: [], town }; staticParts.set(key, batch); }
    batch.parts.push(mesh.geometry);
  };

  const dressed = new Set(['house', 'shop', 'barn', 'cottage', 'booth', 'control-house']);
  const choices = facadeChoices(island, scale);
  let buildingCount = 0;
  for (const prop of island.props) {
    if (!dressed.has(prop.kind) || prop.size.x < 3 * scale || prop.size.y < 3.5 * scale || prop.size.x > 25 * scale) continue;
    const choice = choices.get(prop);
    if (!choice) continue;
    const origin = prop.transform.position;
    capture(dressFacade(prop, choice, paint), origin, choice.frame.yaw);
    buildingCount++;
    // Restored towns gain a second, clearly readable layer: gold stars on the rooflines.
    const district = prop.poiId ?? prop.streetDistrict;
    if (district && TOWNS.has(district)) {
      const relics = island.relics.map(relic => relic.position)
        .filter(relic => Math.hypot(relic.x - origin.x, relic.z - origin.z) < 30 * scale);
      const star = restoredStar(choice, paint, origin, scale, relics);
      if (star) capture(star, origin, choice.frame.yaw, district);
    }
  }
  // The Baa-ardwalk's lights come back along its boardwalk: warm festoons swag from post to
  // post on every railing once the town is relit. One placement per stretch of four bays.
  const bunting = island.props.filter(prop => prop.kind === 'bunting');
  for (const [run, { posts, inward }] of boardwalkRailPostTops(island).entries()) {
    for (let from = 0; from < posts.length - 1; from += 4) {
      const stretch = posts.slice(from, from + 5), origin = stretch[0]!, k = kit();
      const local = stretch.map(p => new THREE.Vector3((p.x - origin.x) / scale, (p.y - origin.y) / scale, (p.z - origin.z) / scale));
      // Bays spanned by a strand of pennants (along the strand, beside it and near its height).
      const flagged = (a: THREE.Vector3, b: THREE.Vector3): boolean => {
        const x = origin.x + (a.x + b.x) / 2 * scale, y = origin.y + (a.y + b.y) / 2 * scale;
        const z = origin.z + (a.z + b.z) / 2 * scale;
        return bunting.some(({ transform: { position: p, rotationY }, size }) => {
          const dx = x - p.x, dz = z - p.z, cos = Math.cos(rotationY), sin = Math.sin(rotationY);
          return Math.abs(dx * cos - dz * sin) < size.x / 2 + .2 * scale &&
            Math.abs(dx * sin + dz * cos) < size.z / 2 + .6 * scale && Math.abs(y - p.y) < 1.4 * scale;
        });
      };
      railFestoon(k, local, new THREE.Vector3(inward.x, 0, inward.z), hashString('baa-ardwalk-rail-' + run) + from, flagged);
      if (k.count()) capture(k.finish('winterlight-boardwalk-festoon', paint), origin, 0, 'baa-ardwalk');
    }
  }
  // Wind evergreen roping round the real street lamps, beyond the POI centres too.
  for (const lamp of island.vergeLamps ?? []) {
    if (lamp.style === 'trail') continue;
    const k = kit(), { lensY } = FIXTURES[lamp.style], seed = hashString(lamp.id);
    const radiusAt = (h: number) => .138 - .055 * THREE.MathUtils.clamp((h - .395) / (lensY - .14), 0, 1);
    postGarland(k, .74, lensY - .62, radiusAt, 3, seed);
    capture(k.finish('winterlight-lamppost-garland', paint), lamp.foot, lamp.yaw);
  }
  for (const prop of island.props) {
    if (prop.kind !== 'lamp') continue;
    // The town lantern shell (7.8 m export incl. its marker) fills its anchor box; the post is
    // 7.5 cm in radius and its hanging sign bracket is on local -Z above 1.98 m.
    const sy = prop.size.y * .98 / 7.8 / scale, sxz = prop.size.x * .96 / .72 / scale, floor = -prop.size.y * .98 / 2 / scale;
    const k = kit(), seed = hashString(prop.id);
    postGarland(k, floor + .72 * sy, floor + 1.85 * sy, () => .072 * sxz, 2, seed);
    capture(k.finish('winterlight-town-lantern-garland', paint), prop.transform.position, prop.transform.rotationY - Math.PI / 2);
  }
  // Overhead swags cross the town streets on slim iron poles, with a star at the centre.
  // Only the actual local street widths are used; the lowest bulb stays far above traffic.
  for (const street of island.streets ?? []) {
    if (!TOWNS.has(street.district)) continue;
    const indices = [Math.floor(street.points.length * .3), Math.floor(street.points.length * .67)];
    for (const [order, index] of indices.entries()) {
      const a = street.points[Math.max(0, index - 1)], b = street.points[index];
      if (!a || !b) continue;
      const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
      if (length < .1) continue;
      const width = (street.width + 2 * street.sidewalk) / scale + .8;
      const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2;
      const y = terrainFaceHeight(island, x, z), k = kit(), seed = hashString(street.id) + order;
      const tops: THREE.Vector3[] = [];
      for (const side of [-1, 1]) {
        const px = x + side * dz / length * width * scale / 2, pz = z - side * dx / length * width * scale / 2;
        const bottom = (terrainFaceHeight(island, px, pz) - y) / scale, sx = side * width / 2;
        k.cylinder(sx, (bottom + 7.75) / 2 - .05, 0, .065, .09, 7.75 - bottom + .1, PALETTE.iron, 6);
        k.cylinder(sx, bottom + .25, 0, .15, .18, .5, PALETTE.iron, 6);
        k.add(new THREE.SphereGeometry(.13, 7, 5), PALETTE.gold, sx, 7.85, 0);
        const bow = kit();
        bowParts(bow, 0, 0, 0, .5, PALETTE.red);
        k.adopt(bow.merged('pole bow').translate(sx, 3.1, .1));
        tops.push(new THREE.Vector3(sx - side * .08, 7.55, 0));
      }
      const span: THREE.Vector3[] = [];
      for (let i = 0; i <= 24; i++) {
        const t = i / 24, p = tops[0]!.clone().lerp(tops[1]!, t);
        p.y -= .9 * Math.sin(Math.PI * t);
        span.push(p);
      }
      lightString(k, span, { palette: seed % 2 ? WARM_BULBS : MERRY_BULBS, seed, spacing: .6, sag: .05 });
      k.rod([0, 6.62, 0], [0, 6.25, 0], .012, PALETTE.wire, 3);
      k.add(starGeometry(.42, .13), PALETTE.gold, 0, 5.9, 0, 1.1);
      capture(k.finish('winterlight-street-swag', paint), { x, y, z }, Math.atan2(dx, dz));
    }
  }
  for (const [key, batch] of staticParts) {
    let endVertex = 0;
    const placements = batch.parts.map(geometry => {
      geometry.computeBoundingSphere(); geometry.computeBoundingBox(); endVertex += geometry.getAttribute('position').count;
      return { endVertex, bounds: { sphere: geometry.boundingSphere!.clone(), box: geometry.boundingBox!.clone() } };
    });
    const geometry = mergeGeometries(batch.parts);
    batch.parts.forEach(g => g.dispose());
    if (!geometry) throw new Error('Winterlight could not merge town dressing ' + key);
    geometry.computeBoundingSphere(); geometries.add(geometry);
    const mesh = new THREE.Mesh(geometry, paint); mesh.name = 'winterlight-town-dressing-' + key; mesh.receiveShadow = true;
    group.add(mesh);
    batches.push({ mesh, centre: geometry.boundingSphere!.center.clone(), radius: geometry.boundingSphere!.radius,
      town: batch.town, cull: visibleGeometryParts(geometry, placements) });
  }
  group.userData.decoratedBuildings = buildingCount;

  const stationRigs: StationRig[] = [];
  const snowmanParts: THREE.Mesh[] = [];
  let snowScarf: THREE.Mesh | undefined, snowSite: THREE.Mesh | undefined;
  const own = (parent: THREE.Object3D, mesh: THREE.Mesh): THREE.Mesh => {
    parent.add(mesh); geometries.add(mesh.geometry); return mesh;
  };
  for (const site of layout.stations) {
    const root = new THREE.Group(); root.name = 'winterlight-station-' + site.id;
    root.position.set(site.position.x, site.position.y, site.position.z); root.rotation.y = site.yaw; root.scale.setScalar(scale);
    group.add(root);
    const k = kit(), seed = hashString(site.id), rig: StationRig = { site, root };
    let signWidth = 1.7, signY = .95, signZ = 1.15;
    if (site.kind === 'snowman') {
      // A packed snow patch, two lanterns and a builder's corner tell the story before
      // the first four snowballs arrive. Everything stays inside the 3.2 m reserve.
      snowDrift(k, 0, 2.85, .26, seed);
      for (const side of [-1, 1]) lantern(k, side * 2.5, 0, 1.45, .8);
      for (const stage of [1, 2, 3] as const) {
        const part = own(root, snowGoatPart(stage, paint)); part.visible = false; part.castShadow = true; snowmanParts.push(part);
      }
      snowScarf = own(root, snowGoatScarf(paint)); snowScarf.position.y = 6.1;
      snowSite = own(root, snowWorkshop(paint));
      signWidth = 2.3; signY = 1.2; signZ = 2.72;
    } else if (site.kind === 'finale') {
      const tree = kit();
      tree.cylinder(0, 1.1, 0, WINTERLIGHT_TREE_TRUNK.radius * .8, WINTERLIGHT_TREE_TRUNK.radius * .95, 2.2, PALETTE.bark, 10);
      evergreen(tree, { height: 10.4, radius: 3.05, base: .95, tips: [12, 11, 10, 8, 6], seed, bulb: .1, bauble: .19,
        sag: .28, palette: MERRY_BULBS, topper: .78 });
      own(root, tree.finish('winterlight-grand-christmas-tree', treePaint)).castShadow = true;
      k.cylinder(0, .07, 0, 1.15, 1.45, .14, PALETTE.red, 24);
      k.add(new THREE.TorusGeometry(1.43, .07, 4, 28).rotateX(Math.PI / 2), PALETTE.ivory, 0, .12, 0);
      snowDrift(k, 1.45, 3.3, .32, seed);
      candyCane(k, -2.55, 0, 2.3, 2.3, 0);
      candyCane(k, 2.55, 0, 2.3, 2.3, Math.PI);
      for (let i = 0; i < 6; i++) {
        const a = (i + .5) / 6 * Math.PI * 2;
        lantern(k, Math.sin(a) * 3.42, 0, Math.cos(a) * 3.42, .8);
      }
      const presents = kit();
      for (let i = 0; i < 7; i++) {
        const a = i / 7 * Math.PI * 2 + .3, w = .62 + (i % 3) * .1;
        gift(presents, Math.sin(a) * 1.75, .05, Math.cos(a) * 1.75, w, .5 + (i % 2) * .16, .7,
          [PALETTE.red, PALETTE.purple, PALETTE.pineLight, 0x2f8fb5][i % 4]!, i % 2 ? PALETTE.gold : PALETTE.ivory, a + (i % 3 - 1) * .12);
      }
      for (let i = 0; i < 4; i++) {
        const a = (i + .5) / 4 * Math.PI * 2 + .3;
        gift(presents, Math.sin(a) * 2.45, .03, Math.cos(a) * 2.45, .5, .42, .5,
          [PALETTE.gold, PALETTE.redLight, PALETTE.ivory, PALETTE.purple][i]!, [PALETTE.red, PALETTE.pine, PALETTE.red, PALETTE.gold][i]!, a);
      }
      rig.gifts = own(root, presents.finish('winterlight-finale-presents', paint));
      signWidth = 2.6; signY = 1.3; signZ = 3.5;
    } else {
      // A compact giving tree in a timber planter. The low sign stands in front; the lanterns
      // flank the tree beyond its hanging baubles, and the gifts arrive either side of the sign
      // where the street can see them. Everything keeps inside the 1.6 m reserve.
      const glowing = { value: .06 }, tree = kit(), lit = paintedMaterial(clock, glowing), back = -.45;
      resources.add(lit); rig.glow = glowing;
      tree.cylinder(0, .62, 0, .09, .12, .4, PALETTE.bark, 7);
      evergreen(tree, { height: 3.3, radius: 1.0, base: .78, tips: [8, 7, 6, 5], seed, bulb: .055, bauble: .09,
        sag: .1, palette: site.kind === 'delivery' ? WARM_BULBS : MERRY_BULBS, topper: site.kind === 'delivery' ? .28 : 0 });
      own(root, tree.finish('winterlight-giving-tree', lit)).position.z = back;
      k.box(0, .22, back, .8, .44, .8, PALETTE.timber);
      k.box(0, .47, back, .86, .06, .86, mix(PALETTE.timber, 0x000000, .25));
      for (const side of [-1, 1]) {
        k.box(side * .405, .25, back, .03, .4, .82, PALETTE.gold);
        lantern(k, side * 1.35, 0, back, .58);
      }
      // The hook arcs toward the tree, above the lowest boughs.
      candyCane(k, -1.35, 0, .1, 1.45, 0);
      const presents = kit();
      gift(presents, .95, 0, .72, .46, .44, .42, PALETTE.red, PALETTE.gold, -.2);
      gift(presents, 1.32, 0, .2, .36, .32, .36, PALETTE.pineLight, PALETTE.redLight, .35);
      gift(presents, -1.0, 0, .68, .46, .4, .44, PALETTE.purple, PALETTE.ivory, .18);
      if (site.kind === 'decorations') {
        // The missing topper returns with the town's restored lights.
        for (const turn of [0, Math.PI / 2]) {
          presents.add(starGeometry(.28, .085).rotateY(turn), PALETTE.gold, 0, 3.5, back, 1.2);
        }
      }
      rig.gifts = own(root, presents.finish('winterlight-town-restored-gifts', paint));
      signWidth = 1.5; signY = .78; signZ = 1.2;
    }
    signBoard(k, signWidth, signY, signZ);
    own(root, k.finish('winterlight-station-scenery-' + site.id, paint));
    const [before, after] = SIGN_TEXT[site.kind];
    rig.before = signLabel(before, signWidth, signY, signZ, resources, geometries);
    rig.after = signLabel(after, signWidth, signY, signZ, resources, geometries);
    if (rig.before) root.add(rig.before);
    if (rig.after) { rig.after.visible = false; root.add(rig.after); }
    stationRigs.push(rig);
  }

  // One shared shape per keepsake style, each with a soft halo flush on the ground.
  const pickupShapes = new Map<string, THREE.BufferGeometry>();
  const pickupRing = new THREE.RingGeometry(.6, .74, 40).rotateX(-Math.PI / 2); geometries.add(pickupRing);
  const ringMaterial = new THREE.MeshBasicMaterial({ color: 0xbfeaff, transparent: true, opacity: .55, depthWrite: false,
    side: THREE.DoubleSide });
  resources.add(ringMaterial);
  const pickups = layout.items.map((item, index) => {
    const key = pickupKey(item);
    let shape = pickupShapes.get(key);
    if (!shape) { shape = pickupShape(key); pickupShapes.set(key, shape); geometries.add(shape); }
    const root = new THREE.Group(); root.name = 'winterlight-pickup-' + item.id;
    root.position.set(item.position.x, item.position.y, item.position.z); root.scale.setScalar(scale);
    const mesh = new THREE.Mesh(shape, paint); mesh.position.y = .83; mesh.castShadow = true; root.add(mesh);
    const ring = new THREE.Mesh(pickupRing, ringMaterial); ring.position.y = .04; root.add(ring); group.add(root);
    return { item, root, mesh, ring, phase: index * 2.399 };
  });

  // One fixed-size instancing pool celebrates turn-ins without adding lights or
  // keeping an ever-growing list of particles in a long free-roam session.
  const confettiGeometry = starGeometry(.12, .04); geometries.add(confettiGeometry);
  const confettiMaterial = new THREE.MeshBasicMaterial({ color: PALETTE.gold, transparent: true, opacity: 0, depthWrite: false });
  resources.add(confettiMaterial);
  const confetti = new THREE.InstancedMesh(confettiGeometry, confettiMaterial, 80); confetti.count = 0;
  confetti.name = 'winterlight-celebration-stars'; confetti.frustumCulled = false; confetti.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(confetti);
  const pose = new THREE.Object3D(), centre = new THREE.Vector3();
  let burstAt = -Infinity, burstSize = 1;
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

  const finished = (rig: StationRig): boolean => {
    const state = lastSnapshot;
    if (!state) return false;
    switch (rig.site.kind) {
      case 'snowman': return state.snowmanStage >= 3;
      case 'finale': return state.complete;
      case 'decorations': return restored.has(rig.site.district);
      default: return delivered.has(rig.site.district);
    }
  };

  function update(time: number, state: WinterlightSnapshot, view: Vec3, active = true, reducedMotion = false): void {
    group.visible = active;
    if (!active) return;
    clock.value = reducedMotion ? 0 : time;
    if (state !== lastSnapshot) {
      lastSnapshot = state;
      collected = new Set(state.collectedIds); restored = new Set(state.restoredTowns); delivered = new Set(state.deliveredTowns);
      snowmanParts.forEach((part, index) => { part.visible = state.snowmanStage > index; });
      if (snowScarf) snowScarf.visible = state.snowmanStage >= 2;
      if (snowSite) snowSite.visible = state.snowmanStage === 0;
      treeGlow.value = state.complete ? 2.2 : .12 + state.restoredTowns.length * .16;
      for (const rig of stationRigs) {
        const done = finished(rig);
        if (rig.gifts) rig.gifts.visible = done;
        if (rig.glow) rig.glow.value = done ? 1 : .06;
        if (rig.before) rig.before.visible = !done || !rig.after;
        if (rig.after) rig.after.visible = done;
      }
    }
    updateCulling(view, sceneryAllowance, sceneryCamera);
    for (const rig of stationRigs) {
      const distance = Math.hypot(view.x - rig.site.position.x, view.z - rig.site.position.z);
      rig.root.visible = distance < (rig.site.kind === 'snowman' || rig.site.kind === 'finale' ? 230 : 105) * scale;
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
    const site = layout.stations.find(s => s.id === id) ?? layout.items.find(s => s.id === id);
    if (!site) return;
    centre.set(site.position.x, site.position.y, site.position.z); burstAt = time; burstSize = site.kind === 'finale' ? 1.6 : .7;
  }
  function dispose(): void {
    group.removeFromParent(); confetti.dispose(); geometries.forEach(g => g.dispose()); resources.forEach(r => r.dispose()); group.clear();
  }
  return { group, update, updateCulling, celebrate, dispose };
}
