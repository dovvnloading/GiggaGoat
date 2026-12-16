import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { segmentProjection, terrainFaceHeight } from './terrain';
import { islandWeather } from './island-weather';
import { festivalGlow, markLens, mergeLenses } from './winterlight-glow';
import { FIXTURES } from './verge-lamps';
import { hashString } from './random';
import { visibleGeometryParts, visibleIndexParts } from './visible-geometry';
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
    if (glow >= .9) markLens(geometry);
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
    if (geometry) mergeLenses(geometry, parts);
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

/** A teardrop bulb with a pinched neck and a faceted lens. */
export function bulbGeometry(radius: number, fine = false): THREE.BufferGeometry {
  const s = radius;
  return new THREE.LatheGeometry([new THREE.Vector2(0, -s * 1.42), new THREE.Vector2(s, -s * .28),
    new THREE.Vector2(.62 * s, .76 * s), new THREE.Vector2(0, 1.25 * s)], fine ? 8 : 4);
}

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

/** A folded grosgrain bow. Each loop turns back under the knot. */
export function bowParts(k: Kit, x: number, y: number, z: number, size: number, colour: number, tails = true): void {
  for (const side of [-1, 1]) {
    // Roll the ribbon back through the knot. The outer edge creases and catches light.
    const curve = new THREE.CatmullRomCurve3([
      [.02, .015, .08], [.23, .096, .185], [.46, .215, .158], [.532, .198, .024],
      [.434, .054, -.132], [.234, .007, -.103], [.026, .02, -.051],
    ].map(([a, b, c]) => new THREE.Vector3(a, b, c)));
    const p: number[] = [], index: number[] = [];
    const steps = 14, half = 2, stride = half * 2 + 1;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, v = curve.getPoint(t), w = .059 + .113 * Math.sin(t * Math.PI);
      for (let j = -half; j <= half; j++) {
        const u = j / half;
        p.push(x + side * size * (v.x - .32 * u * w),
          y + size * (v.y + w * u), z + size * (v.z + (.044 * u * u - .028) * Math.cos(t * Math.PI)));
        if (i && j !== -half) {
          const n = i * stride + j + half;
          index.push(n - stride - 1, n - 1, n, n, n - stride, n - stride - 1);
        }
      }
    }
    const loop = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    loop.setIndex(index);
    k.add(loop, (_, i) => {
      const fold = Math.floor(i / stride);
      if (i % stride === 0 || i % stride === stride - 1) return mix(colour, PALETTE.ivory, .27);
      return mix(colour, 0x500a25, fold > steps / 2 ? .43 : i % stride === half ? .16 : 0);
    });
    if (!tails) continue;
    const tail = new THREE.Shape();
    tail.moveTo(-.1, 0); tail.lineTo(.11, .02); tail.quadraticCurveTo(.12, -.23, .34, -.5);
    tail.lineTo(.17, -.45); tail.lineTo(.14, -.62); tail.quadraticCurveTo(-.06, -.35, -.1, 0);
    k.add(new THREE.ShapeGeometry(tail, 3).scale(side * size, size, size).rotateX(.1), colour, x, y, z);
  }
  k.oval(x, y, z + size * .081, size * .273, size * .301, size * .271, mix(colour, PALETTE.gold, .18), 0, true);
}

/** An evergreen door wreath facing +Z, with berries and a ribbon bow, centred on its ring. */
export function wreathGeometry(radius: number, seed: number): THREE.BufferGeometry {
  const k = kit(), body = new THREE.TorusGeometry(radius, radius * .21, 5, 20), p = body.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(y, x);
    const cx = Math.cos(a) * radius, cy = Math.sin(a) * radius;
    const fluff = 1 + .16 * Math.sin(a * 13 + seed) * Math.sin(Math.atan2(z, Math.hypot(x, y) - radius) * 3 + a * 5);
    p.setXYZ(i, cx + (x - cx) * fluff, cy + (y - cy) * fluff, z * fluff);
  }
  body.computeVertexNormals();
  k.paint(body, (q, i) => Math.sin(Math.atan2(q.y, q.x) * 9 + seed + i % 4) > .2 ? PALETTE.pineLight : PALETTE.pine);
  // Overlapping sprays alternate between the inside and outside of the hoop.
  for (let j = 0; j < 24; j++) {
    const a = j * Math.PI / 12, r = radius * (j % 2 ? 1.12 : .9);
    const leaf = new THREE.OctahedronGeometry(radius).scale(.38, .21, .155)
      .rotateZ(a + Math.PI * .5 + (j % 2 ? -.54 : .54));
    k.add(leaf, p => mix(0x0c4439, 0x5ba757, .57 + .36 * Math.sin(a * 5 + seed) + p.z / radius - .22),
      Math.cos(a) * r, Math.sin(a) * r, .175 * radius);
    if (j % 4 === 1) for (const offset of [-.09, .09]) {
      k.add(new THREE.IcosahedronGeometry(radius * .124), j % 8 === 1 ? PALETTE.redLight : PALETTE.gold,
        Math.cos(a + offset) * radius, Math.sin(a + offset) * radius, radius * .36, .18);
    }
  }
  bowParts(k, 0, -radius * 1.02, radius * .33, radius * 1.05, PALETTE.red);
  return k.merged('wreath');
}

export interface LightOptions {
  palette?: readonly number[]; seed?: number; spacing?: number; sag?: number; bulb?: number; glow?: number;
}
/** Clip a light string to a real edge: short scallops between clips, a bulb under each one. */
export function lightString(k: Kit, path: readonly THREE.Vector3[], o: LightOptions = {}): void {
  const spacing = o.spacing ?? .64, sag = o.sag ?? .07, bulb = o.bulb ?? .09, palette = o.palette ?? MERRY_BULBS;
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
    for (let q = c ? 1 : 0; q <= 2; q++) {
      const t = q / 2, p = a.clone().lerp(b, t);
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
  colour: number, ribbon: number, yaw: number, separateLid?: Kit): void {
  let g = kit();
  // Roll the paper over the box edges. The lid has its own return and a shadow
  // under the lip, with a pair of selvedges following each ribbon.
  const wrap = (width: number, depth: number, start: number, end: number, paint: number): void => {
    const bevel = Math.min(width, depth, end - start) * .068;
    const a = width / 2 - bevel, b = depth / 2 - bevel, r = Math.min(a, b) * .113;
    const section = new THREE.Shape();
    section.moveTo(-a + r, b); section.lineTo(a - r, b); section.quadraticCurveTo(a, b, a, b - r);
    section.lineTo(a, -b + r); section.quadraticCurveTo(a, -b, a - r, -b);
    section.lineTo(-a + r, -b); section.quadraticCurveTo(-a, -b, -a, -b + r);
    section.lineTo(-a, b - r); section.quadraticCurveTo(-a, b, -a + r, b);
    g.add(new THREE.ExtrudeGeometry(section, { depth: end - start - 2 * bevel, curveSegments: 4,
      bevelSegments: 3, bevelThickness: bevel, bevelSize: bevel }).rotateX(-Math.PI / 2),
    p => mix(0x39112f, paint, .53 + .47 * p.y / h), 0, start + bevel, 0);
    const shine = mix(ribbon, PALETTE.ivory, .51);
    for (const side of [-1, 1]) {
      for (const axis of [0, 1]) {
        const reach = (axis ? depth : width) * .5, breadth = (axis ? w : d) * .161;
        const sash = kit();
        const path = new THREE.Shape();
        path.moveTo(reach - .012, start); path.lineTo(reach + .004, start);
        path.lineTo(reach + .004, end - bevel);
        path.quadraticCurveTo(reach + .004, end + .006, reach - bevel, end + .006);
        path.lineTo(-.002, end + .006); path.lineTo(-.002, end - .003);
        path.lineTo(reach - .01, end - .003); path.closePath();
        const strip = new THREE.ExtrudeGeometry(path, { depth: breadth, curveSegments: 4, bevelEnabled: false });
        sash.add(strip, ribbon, 0, 0, -breadth / 2);
        for (const edge of [-1, 1]) {
          const dz = edge * breadth * .39;
          sash.tube([new THREE.Vector3(reach + .005, start + .002, dz),
            new THREE.Vector3(reach + .005, end - bevel, dz),
            new THREE.Vector3(reach - bevel * .25, end + .006, dz),
            new THREE.Vector3(reach - bevel, end + .007, dz),
            new THREE.Vector3(0, end + .007, dz)], breadth * .023, shine, 5);
        }
        const turn = axis * Math.PI / 2 + (side < 0 ? Math.PI : 0);
        g.adopt(sash.merged('silk-wrap').rotateY(turn).translate(0, axis * .002, 0));
      }
    }
  };
  wrap(w, d, 0, h * .826, colour);
  const base = g;
  if (separateLid) g = kit();
  wrap(w * 1.06, d * 1.06, h * .801, h, mix(colour, 0xffffff, .082));
  const bow = kit();
  bowParts(bow, 0, 0, 0, Math.min(w, d) * .7, ribbon);
  g.adopt(bow.merged('ribbon').rotateX(-1.04).translate(0, h * 1.103, 0));
  for (const s of [-1, 1]) {
    g.box(0, h * .846, s * d * .532, w * .964, h * .022, .006, ribbon);
    for (const dx of [-1, 1]) {
      const ink = mix(colour, PALETTE.ivory, .694);
      base.add(starGeometry(Math.min(h, w) * .103, .015).rotateY(s > 0 ? 0 : Math.PI),
        ink, dx * .275 * w, h * .537, s * d * .502, .13);
      for (const dy of [-1, 1]) {
        base.add(new THREE.OctahedronGeometry(.032 * w).scale(.83, 1.37, .42), ink, dx * (.26 + .09 * dy) * w, h * .258, s * d * .502);
      }
    }
  }
  k.adopt(base.merged('gift').rotateY(yaw).translate(x, y, z));
  if (separateLid) separateLid.adopt(g.merged('gift-lid').rotateY(yaw).translate(x, y, z));
}

/** Stripes are separate helical faces so the peppermint keeps a clean edge at every bend. */
export function candyCane(k: Kit, x: number, y: number, z: number, height: number, yaw: number): void {
  const path = new THREE.CurvePath<THREE.Vector3>(), v = (x: number, y: number) => new THREE.Vector3(x, y, 0);
  path.add(new THREE.LineCurve3(v(0, -.03), v(0, .82)));
  path.add(new THREE.CubicBezierCurve3(v(0, .82), v(0, 1.055), v(.32, 1.055), v(.32, .82)));
  const g = new THREE.TubeGeometry(path, 36, .044, 10, false), p = g.getAttribute('position');
  for (let i = 0; i <= 36; i++) {
    const mid = path.getPointAt(i / 36), axis = path.getTangentAt(i / 36);
    for (let j = 0; j <= 10; j++) {
      const n = i * 11 + j;
      const point = new THREE.Vector3().fromBufferAttribute(p, n).sub(mid)
        .applyAxisAngle(axis, i * .83).add(mid);
      p.setXYZ(n, point.x, point.y, point.z);
    }
  }
  g.computeVertexNormals();
  const stripes = g.toNonIndexed(); g.dispose();
  k.add(stripes.scale(height, height, height).rotateY(yaw), (_, i) => {
    const band = Math.floor(i / 6) % 10;
    return band < 4 ? PALETTE.redLight : band === 6 ? PALETTE.red : PALETTE.ivory;
  }, x, y, z);
  k.add(new THREE.SphereGeometry(height * .044, 8, 4), PALETTE.red, x + .32 * height * Math.cos(yaw),
    y + .82 * height, z - .32 * height * Math.sin(yaw));
}

/** Tapered carriage lantern with fluted bronze foot, amber glass and a copper snow hood. */
export function lantern(k: Kit, x: number, y: number, z: number, size = 1): void {
  const s = size;
  const turn = (profile: number[][], colour: Shade, glow = 0) =>
    k.add(new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r! * s, h! * s)), 6), colour, x, y, z, glow);
  turn([[.24, -.04], [.24, .07], [.16, .1], [.17, .16], [.2, .18]], PALETTE.iron);
  turn([[.18, .16], [.24, .61]], p => p.y < y + .4 * s ? 0xffa133 : 0xffef96, 1.18);
  turn([[.24, .59], [.28, .62], [.29, .67], [.1, .82], [.08, .9], [0, .91]], PALETTE.iron);
  turn([[.295, .65], [.29, .69], [.24, .72]], PALETTE.gold);
  turn([[.243, .054], [.244, .078], [.215, .096]], PALETTE.goldDeep);
  turn([[.26, .72], [.2, .8], [.06, .86]], PALETTE.snow);
  for (let j = 0; j < 6; j++) {
    const a = j * Math.PI / 3, dx = Math.sin(a) * s, dz = Math.cos(a) * s;
    const angle = a + Math.PI / 6;
    k.add(starGeometry(.057 * s, .016 * s).rotateY(angle), PALETTE.goldDeep,
      x + Math.sin(angle) * .193 * s, y + .42 * s, z + Math.cos(angle) * .193 * s);
    k.rod([x + dx * .18, y + .15 * s, z + dz * .18], [x + dx * .25, y + .63 * s, z + dz * .25], .022 * s, PALETTE.iron, 4);
  }
  k.add(new THREE.TorusGeometry(.093 * s, .021 * s, 4, 10), PALETTE.gold, x, y + .95 * s, z);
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
    const profile = inner ? Math.sin(Math.PI * u) : Math.cos(Math.PI * .5 * u);
    const y = height * Math.pow(Math.max(0, profile), .8) * (.82 + .18 * u * Math.sin(a * 3 + seed)) - .03;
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
/** Each spray has a peaked spine, curved shoulders and a turned-under tip. The
 * snow is a second surface with its own rounded lip, clear of the needles. */
function firSpray(k: Kit, angle: number, arc: number, radius: number, y: number, lift: number,
  seed: number, snow: boolean): void {
  const vertices: number[] = [], indices: number[] = [];
  const bend = .32 * Math.sin(seed * 3), spread = snow ? .84 : 1.38;
  const drift = .16 * hash01(seed + 85);
  const rings = snow ? [.54, .73, .92, 1, .96] : [.02, .4, .74, .95, 1, .7, .05];
  for (const [i, t] of rings.entries()) {
    const underside = i >= rings.length - (snow ? 1 : 2);
    for (let j = 0; j < 5; j++) {
      const u = j / 2 - 1, edge = u * u;
      const width = snow ? [.32, .83, 1, .57, .5][i]! : [1, 1, 1, .72, .14, .85, 1][i]!;
      const a = angle + arc * (u * spread * width + bend * t);
      const reach = snow ? t - drift - edge * .06 + u * .04 * Math.cos(seed) : t;
      const r = radius * reach * (1 - (snow ? .09 : .21) * edge + (j % 2 ? .037 : 0));
      const crest = .095 * Math.sin(reach * Math.PI) - .23 * edge * reach * width + .054 * Math.sin(4.5 * reach + seed);
      const powder = snow ? (underside ? -.13 : [.01, .095, .12, .025][i]! - .095 * edge) : 0;
      const h = y + lift * (1 - reach + crest + powder - (underside && !snow ? .38 : 0));
      vertices.push(r * Math.sin(a), h, r * Math.cos(a));
      if (i && j) {
        const v = i * 5 + j;
        indices.push(v - 6, v - 1, v - 5, v - 5, v - 1, v);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  g.setIndex(indices);
  const pine = mix(0x13705b, 0x469451, hash01(seed));
  k.paint(g, (_, index) => {
    const i = Math.floor(index / 5), edge = Math.abs(index % 5 - 2) / 2;
    if (snow) return mix(0x81a6ce, 0xfffaff, (i === 4 ? .17 : .99) - edge * .32);
    return mix(0x0b3035, pine, (i >= 5 ? .1 : rings[i]!) * (1 - .45 * edge));
  }, snow ? .07 : .045);
}

function topper(k: Kit, y: number, r: number): void {
  // Amber frame and a smaller, luminous cut crystal on both faces.
  k.cylinder(0, y - .71 * r, 0, r * .13, r * .23, r * .46, PALETTE.goldDeep, 8);
  for (const turn of [0, Math.PI / 2]) {
    k.add(starGeometry(r, r * .34).rotateY(turn), (_, i) => Math.floor(i / 6) % 2 ? 0xbd611f : 0xffbf38, 0, y, 0, .28);
    k.add(starGeometry(.79 * r, .45 * r).rotateY(turn), (_, i) => Math.floor(i / 6) % 2 ? 0xffb128 : 0xfff5ae, 0, y, 0, 1.25);
  }
}

export function evergreen(k: Kit, o: TreeStyle, distant = false): void {
  const grand = o.height > 5, span = o.height - o.base;
  for (const [tier, tips] of o.tips.entries()) {
    const f = tier / o.tips.length, R = o.radius * (1 - .84 * f);
    const hem = o.base + span * f * .97, lift = Math.min(o.height - hem, span * 1.62 / o.tips.length);
    const arc = Math.PI / tips, twist = tier * 2.4 + o.seed % 7;
    // A recessed core closes the deep gaps between sprays at low camera angles.
    k.cylinder(0, hem + lift * .45, 0, .02 * R, .77 * R, lift * 1.05, 0x114534, tips);
    const ends: THREE.Vector3[] = [];
    for (let m = 0; m < tips; m++) {
      const seed = o.seed + tier * 37 + m, angle = twist + 2 * arc * m;
      const r = R * (.91 + hash01(seed) * .18), y = hem + lift * .24 * (hash01(seed + 6) - .4);
      firSpray(k, angle, arc, r, y, lift, seed, false);
      if (hash01(seed + 18) > .42 || tier === o.tips.length - 1) firSpray(k, angle, arc, r, y, lift, seed, true);
      const a = angle + arc * .32 * Math.sin(seed * 3);
      ends.push(new THREE.Vector3(Math.sin(a) * r, y + lift * .054 * Math.sin(4.5 + seed), Math.cos(a) * r));
    }
    const rope: THREE.Vector3[] = [];
    const gold = grand && tier % 2 === 0;
    for (const [m, a] of ends.entries()) {
      const b = ends[(m + 1) % tips]!;
      for (let q = m ? 1 : 0; q <= 6; q++) {
        const t = q / 6, p = a.clone().lerp(b, t), sag = Math.sin(Math.PI * t);
        const factor = 1 + .095 * sag;
        p.x *= factor; p.z *= factor;
        p.y -= o.sag * sag;
        if (!distant || q % 3 === 0) rope.push(p);
        if (grand ? q % 2 === 1 : q === 3) {
          const colour = gold ? WARM_BULBS[m % 3]! : o.palette[(m + q + tier + o.seed) % o.palette.length]!;
          k.add(distant ? new THREE.OctahedronGeometry(o.bulb * 1.35) : bulbGeometry(o.bulb), colour, p.x, p.y - o.bulb, p.z, 1.2);
        }
      }
      if (m % 2 === 0) {
        const r = o.bauble * (.82 + .21 * hash01(m + tier)), color = BAUBLES[(m / 2 + tier + o.seed) % BAUBLES.length]!;
        const y = a.y - 1.46 * r;
        k.add(distant ? new THREE.IcosahedronGeometry(r) : new THREE.SphereGeometry(r, grand ? 10 : 7, grand ? 7 : 5),
          p => mix(0x371532, color, .72 + (p.y - y) / r * .63), a.x, y, a.z, .16);
        if (distant) continue;
        k.cylinder(a.x, a.y - .24 * r, a.z, .21 * r, .34 * r, .56 * r, PALETTE.gold, 6, .14, true);
        const normal = new THREE.Vector3(a.x, 0, a.z).normalize();
        k.add(new THREE.OctahedronGeometry(r * .18), PALETTE.ivory,
          a.x + normal.x * r * .88, y + r * .42, a.z + normal.z * r * .88, .6);
      }
    }
    k.tube(rope, o.bulb * (gold ? .62 : .25), gold ? PALETTE.gold : PALETTE.goldDeep, 4, gold ? .34 : .08);
    if (gold) {
      const trim = rope.map(p => new THREE.Vector3(p.x * 1.012, p.y + .105, p.z * 1.012));
      k.tube(trim, .085, PALETTE.red, 5, .1);
    }
  }
  if (o.topper) topper(k, o.height + o.topper * .68, o.topper);
}

/** A carved double-faced cartouche with gilded ends and a cap of powder. */
export function signBoard(k: Kit, width: number, y: number, z: number): void {
  const half = width / 2;
  for (const side of [-1, 1]) {
    const x = side * width * .38;
    k.cylinder(x, y * .5 - .12, z, .066, .09, y + .24, PALETTE.bark);
    k.cylinder(x, y - .5, z, .104, .09, .14, PALETTE.gold);
    k.cylinder(x, .12, z, .1, .13, .3, PALETTE.iron);
  }
  const outline = new THREE.Shape();
  outline.moveTo(-half, .34); outline.quadraticCurveTo(0, .59, half, .34);
  outline.lineTo(half + .12, .12); outline.lineTo(half + .07, -.29);
  outline.lineTo(.29, -.39); outline.lineTo(0, -.5); outline.lineTo(-.29, -.39);
  outline.lineTo(-half - .07, -.29); outline.lineTo(-half - .12, .12); outline.closePath();
  const panel = new THREE.ExtrudeGeometry(outline, { depth: .135, bevelSegments: 1,
    bevelSize: .035, bevelThickness: .032, curveSegments: 7 });
  k.add(panel, p => p.y > y ? 0xfad179 : 0xbe7434, 0, y, z - .0675);
  k.box(0, y, z, width * .993, .586, .211, 0x452058);
  for (const side of [-1, 1]) {
    k.add(new THREE.SphereGeometry(.5, 10, 6).scale(.27 * width, .125, .25).rotateZ(-side * .08),
      PALETTE.snow, side * width * .39, y + .403, z);
    k.add(starGeometry(.11, .075), PALETTE.ivory, side * (half + .035), y + .04, z + .085, .45);
  }
  k.oval(-.03, y + .477, z, .7 * width, .15, .27, PALETTE.snow, 0, true);
  k.add(starGeometry(.145, .066), PALETTE.red, 0, y - .382, z + .09);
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
  const background = context.createLinearGradient(0, 0, 0, h);
  background.addColorStop(0, '#784698'); background.addColorStop(.43, '#4a285f'); background.addColorStop(1, '#301e49');
  context.fillStyle = background; context.fillRect(0, 0, w, h);
  context.strokeStyle = '#fac667'; context.lineWidth = 3;
  context.beginPath(); context.roundRect(6, 6, w - 12, h - 12, 14); context.stroke();
  context.fillStyle = '#ffcd6b';
  for (const x of [26, w - 26]) {
    context.beginPath(); context.moveTo(x, h / 2 - 15); context.lineTo(x + 7, h / 2);
    context.lineTo(x, h / 2 + 15); context.lineTo(x - 7, h / 2); context.fill();
  }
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
  const front = new THREE.PlaneGeometry(panelWidth, panelHeight).translate(0, 0, .118);
  const back = front.clone().rotateY(Math.PI);
  const geometry = mergeGeometries([front, back])!;
  front.dispose(); back.dispose();
  resources.add(texture); resources.add(material); geometries.add(geometry);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'winterlight-handpainted-sign';
  mesh.position.set(0, y, z);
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
    // Swag level porch eaves and parapets, leaving gables and awnings clear.
    if (!run.out && run.path.length === 2 && Math.abs(run.path[0]![1] - run.path[1]![1]) < .002) {
      evergreenSwag(k, run.path.map(n => frame.at(n).add(new THREE.Vector3(0, -.12, .1))), seed + index);
    }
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
  const length = start.distanceTo(end), hooks = Math.max(1, Math.round(length / 1.85)), rope: THREE.Vector3[] = [];
  for (let h = 0; h < hooks; h++) {
    const a = start.clone().lerp(end, h / hooks), b = start.clone().lerp(end, (h + 1) / hooks);
    for (let q = h ? 1 : 0; q <= 6; q++) {
      const t = q / 6, p = a.clone().lerp(b, t);
      p.y -= .32 * Math.sin(Math.PI * t);
      rope.push(p);
    }
  }
  k.tube(rope, t => .092 * (1 + .23 * Math.sin(t * hooks * 17 + seed)),
    (_, i) => Math.floor(i / 6) % 3 ? PALETTE.pine : PALETTE.pineLight, 6);
  // A second strand of gilt cord sits just clear of each scallop, with a
  // small enamel drop in the valley between the bows.
  k.tube(rope.map(p => p.clone().add(new THREE.Vector3(0, -.094, .055))), .018, PALETTE.gold, 3, .17);
  for (let h = 0; h < hooks; h++) {
    const p = rope[h * 6 + 3]!;
    k.add(new THREE.OctahedronGeometry(.106).scale(.74, 1.42, .74),
      h % 2 ? PALETTE.redLight : PALETTE.gold, p.x, p.y - .202, p.z + .057, .26);
  }
  for (let h = 0; h <= hooks; h++) {
    const p = start.clone().lerp(end, h / hooks);
    bowParts(k, p.x, p.y - .045, p.z + .097, .47, PALETTE.redLight);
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
  bowParts(bow, 0, 0, 0, .445, PALETTE.redLight);
  k.adopt(bow.merged('lamp bow').rotateY(Math.PI / 2).translate(radiusAt(top) + .1, top + .08, 0));
}

/* ------------------------------------------------------------------------------------------
 * Snowgoat: three climbable snowballs (their colliders live in WinterlightFestival) dressed
 * as a resting goat: tucked front legs, a scarf, stick arms with mittens, and a goat's head
 * with a muzzle, floppy ears, swept-back horns and a frosty beard.
 * ---------------------------------------------------------------------------------------- */
/** Sculpted horizontal sections, ordered bottom to top. Offsets allow the form to
 * lean, taper or turn without dislocating its silhouette from the collider. */
type Section = readonly [y: number, rx: number, rz: number, x?: number, z?: number];
export function loft(k: Kit, profile: readonly Section[], shade: Shade, sides = 16, glow = 0): void {
  const p: number[] = [], index: number[] = [];
  for (const [i, [y, rx, rz, x = 0, z = 0]] of profile.entries()) {
    for (let j = 0; j < sides; j++) {
      const a = j * Math.PI * 2 / sides;
      p.push(x + rx * Math.sin(a), y, z + rz * Math.cos(a));
      if (i) {
        const v = i * sides + j, next = i * sides + (j + 1) % sides;
        index.push(v - sides, next - sides, v, v, next - sides, next);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  geo.setIndex(index); k.paint(geo, shade, glow);
}

function snowGoatPart(stage: 1 | 2 | 3, material: THREE.Material): THREE.Mesh {
  const k = kit(), ball = WINTERLIGHT_SNOWGOAT_BALLS[stage - 1]!;
  // A packed, broad base, pinched waist and pear-shaped cheeks share the climbing volumes.
  const rows: Section[] = [];
  for (let i = 0; i <= 18; i++) {
    const t = Math.sin((i / 18 - .5) * Math.PI), radius = ball.radius * Math.sqrt(Math.max(0, 1 - t * t));
    const cheek = stage === 3 ? .23 : stage === 2 ? .09 : .055;
    rows.push([ball.y + t * ball.radius * ball.scaleY, radius * (1 - cheek * t), radius,
      stage === 3 ? .105 * t : 0, stage === 3 ? -.1 * t : 0]);
  }
  loft(k, rows, p => mix(0x94bcdc, 0xfffcf5, .68 + (p.y - ball.y) * .65 / ball.radius), 32);
  if (stage === 1) {
    for (const s of [-1, 1]) {
      // Front hooves turn out from the haunches, with a cleft in the slate tips.
      loft(k, [[.02, .44, .45, s * 1.08, 1.73], [.2, .58, .66, s * 1.05, 1.78],
        [.54, .56, .61, s * 1.02, 1.78], [.93, .45, .45, s * .92, 1.61], [1.34, .16, .2, s * .8, 1.45]],
        p => mix(0x8eb0cb, PALETTE.snow, p.y));
      for (const toe of [-1, 1]) {
        k.add(new THREE.SphereGeometry(.5, 10, 7).scale(.37, .36, .36).rotateZ(-toe * .2),
          0x38415c, s * 1.08 + toe * .2, .2, 2.29);
      }
    }
    loft(k, [[1.26, 0, 0, 0, -2.1], [1.83, .39, .37, 0, -2.39], [2.21, .3, .27, .09, -2.55],
      [2.44, .03, .02, .26, -2.62]], p => mix(PALETTE.snowShade, PALETTE.snow, p.y - 1.3));
    // A loose strand around the belly makes the first build stage a reward of its own.
    const cord: THREE.Vector3[] = [];
    for (let i = 0; i <= 80; i++) {
      const a = i * Math.PI / 40, y = 2.05 - .36 * Math.cos(a * 5);
      const r = 2.49 * Math.sqrt(1 - ((y - 2) / 2.1) ** 2);
      const p = new THREE.Vector3(r * Math.sin(a), y, r * Math.cos(a));
      cord.push(p);
      if (i % 4 === 0 && i < 80) k.add(bulbGeometry(.098, true), WARM_BULBS[(i / 4) % 3]!, p.x, y - .1, p.z, 1);
    }
    k.tube(cord, .028, PALETTE.goldDeep);
  } else if (stage === 2) {
    for (const [i, y] of [4.12, 4.73, 5.28].entries()) {
      const z = Math.sqrt(1.75 ** 2 - ((y - 4.7) / .95) ** 2);
      k.add(new THREE.CylinderGeometry(.17, .18, .14, 14).rotateX(Math.PI / 2), PALETTE.coal, 0, y, z);
      k.add(starGeometry(.114, .04).rotateZ(.2 * i), PALETTE.gold, 0, y, z + .08, .2);
    }
    for (const s of [-1, 1]) {
      const wave = s > 0 ? .36 : 0;
      const arm = new THREE.CatmullRomCurve3([new THREE.Vector3(s * 1.37, 4.86, 0),
        new THREE.Vector3(s * 2.05, 5.03, .06), new THREE.Vector3(s * 2.46, 5.39 + wave, .21),
        new THREE.Vector3(s * 2.61, 5.7 + wave, .33)]).getPoints(9);
      k.tube(arm, t => .123 - .04 * t, p => mix(PALETTE.bark, PALETTE.timber, p.y - 4.9), 7);
      const mitten = kit();
      loft(mitten, [[0, .18, .16], [.14, .245, .19], [.38, .31, .23], [.63, .283, .21],
        [.75, .2, .13], [.8, 0, 0]], p => mix(0x9e1337, 0xff4852, p.y));
      mitten.oval(-s * .26, .36, .095, .27, .38, .27, PALETTE.redLight);
      loft(mitten, [[-.09, .16, .16], [-.065, .27, .22], [.11, .27, .22], [.15, .21, .18]], PALETTE.ivory);
      mitten.add(starGeometry(.15, .05), PALETTE.ivory, 0, .46, .22);
      k.adopt(mitten.merged('waving mitten').rotateZ(-s * .34).translate(s * 2.54, 5.55 + wave, .3));
    }
  } else {
    // Two-lobed muzzle with a turned carrot nose, a curved smile and a soft pointed goatee.
    loft(k, [[5.98, .01, .01, -.12, 1.57], [6.17, .19, .16, 0, 1.43], [6.54, .29, .18, 0, 1.36]], PALETTE.ice);
    for (const s of [-1, 1]) {
      k.oval(s * .2, 6.64, 1.19, .79, .64, .74, 0xfff8e7, s * .07, true);
      const smile = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 6.59, 1.515),
        new THREE.Vector3(s * .17, 6.4, 1.54), new THREE.Vector3(s * .33, 6.59, 1.545));
      k.tube(smile.getPoints(10), .026, PALETTE.coal, 6);
      k.oval(s * .52, 7.13, 1.055, .305, .405, .233, 0x251b32, s * .38, true);
      k.oval(s * .515 - .042, 7.207, 1.152, .095, .104, .078, 0xffffff);
      k.oval(s * .8, 6.84, .978, .36, .178, .18, 0xff9b98, s * .65);
      const ear = kit();
      loft(ear, [[0, .12, .1], [.36, .24, .17], [.69, .16, .12], [.94, 0, 0]], PALETTE.ice, 12);
      ear.oval(0, .46, .119, .29, .65, .128, 0xe38b88);
      k.adopt(ear.merged('ear').rotateZ(-s * 1.8).translate(s * 1.03, 7.15, .08));
      const curve = new THREE.CatmullRomCurve3([[.55, 7.74, -.08], [.88, 8.35, -.16],
        [1.29, 8.56, -.42], [1.56, 8.21, -.64], [1.43, 7.81, -.78], [1.18, 7.77, -.68]]
        .map(([x, y, z]) => new THREE.Vector3(s * x!, y!, z!)));
      k.tube(curve.getPoints(30), t => (.31 - .3 * t) * (1 + .08 * Math.sin(t * Math.PI * 20)),
        (_, i) => Math.floor(i / 10) % 3 === 0 ? 0xaf6235 : 0xffcc73, 10);
    }
    const carrot = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 6.77, 1.42),
      new THREE.Vector3(.024, 6.73, 1.76), new THREE.Vector3(.16, 6.85, 2.04));
    k.tube(carrot.getPoints(14), t => (.172 - .165 * t) * (1 + .043 * Math.cos(t * 28)),
      (_, i) => Math.floor(i / 12) % 4 ? 0xff832c : 0xe45b19, 12);
    // Bent stocking cap, tucked between the swept horns.
    loft(k, [[7.78, .85, .94], [8.16, .77, .76], [8.55, .6, .54, -.095],
      [8.82, .41, .38, -.26], [9.01, .22, .2, -.5, .09], [9.04, .01, .01, -.56, .13]], p => mix(0x971035, 0xf23b47, (p.y - 7.72) * 1.25), 22);
    k.tube(new THREE.QuadraticBezierCurve3(new THREE.Vector3(-.39, 8.72, .09),
      new THREE.Vector3(-1, 9.15, .24), new THREE.Vector3(-1.15, 8.5, .43)).getPoints(12),
      t => .267 - t * .156, 0xf23b47, 12);
    loft(k, [[7.62, .75, .75], [7.62, .95, 1.01], [7.73, 1.04, 1.052], [7.94, .973, .966], [8.05, .79, .8]],
      (_, i) => i % 2 ? 0xfff8e6 : 0xd7e5ed, 36);
    k.oval(-1.15, 8.52, .43, .58, .61, .6, PALETTE.ivory, 0, true);
    k.add(starGeometry(.2, .068), PALETTE.gold, .14, 7.85, 1.02, .3);
  }
  return k.finish('winterlight-snowgoat-stage-' + stage, material);
}

function snowGoatScarf(material: THREE.Material): THREE.Mesh {
  const k = kit();
  loft(k, [[-.29, 1.1, 1.19], [-.22, 1.3, 1.29], [-.08, 1.32, 1.31], [.02, 1.29, 1.27],
    [.11, 1.28, 1.29], [.23, 1.18, 1.2], [.28, 1, 1.08], [.17, .58, .6], [.08, .03, .03]], (_, i) => {
    const row = Math.floor(i / 48);
    if (row === 3) return PALETTE.gold;
    return i % 2 ? 0xc4153b : 0xee3144;
  }, 48);
  for (const [i, length] of [1.95, 1.45].entries()) {
    const sections: Section[] = [];
    for (let j = 0; j <= 18; j++) {
      const t = j / 18, y = -length * (1 - t), x = .51 + i * .43 + (1 - t) * (.04 + i * .24);
      const z = Math.sqrt(Math.max(.3, 1.82 ** 2 - ((y + 1.4) / .99) ** 2 - x ** 2));
      sections.push([y, .237, .105, x, Math.max(z + .04, 1.3 - i * .28)]);
    }
    loft(k, sections, (_, j) => {
      const row = Math.floor(j / 12);
      return row === 2 || row === 5 ? PALETTE.ivory : row === 3 ? PALETTE.gold : PALETTE.red;
    }, 12);
    const [, , , x, z] = sections[0]!;
    for (let j = -2; j <= 2; j++) {
      k.rod([x! + .085 * j, -length, z!], [x! + .098 * j, -length - .21, z! + .07], .028, PALETTE.ivory);
    }
  }
  k.oval(.69, -.08, 1.12, .65, .59, .61, PALETTE.redLight, 0, true);
  return k.finish('winterlight-snowgoat-knitted-scarf', material);
}
/** Curled runners, cutaway walnut sides and a swept front apron. Local +X forward. */
export function sleighHull(): THREE.BufferGeometry {
  const k = kit();
  for (const side of [-1, 1]) {
    const rail = new THREE.CatmullRomCurve3([[-1.51, .51], [-1.81, .54], [-1.89, .21], [-1.57, .1],
      [1.18, .1], [1.82, .45], [1.95, .92], [1.72, 1.07], [1.63, .86]]
      .map(([a, b]) => new THREE.Vector3(a!, b!, side * .64)));
    k.tube(rail.getPoints(30), .068, PALETTE.gold, 8);
    for (const offset of [-1.05, 1.05]) k.rod([offset, .09, side * .64],
      [offset * .84, .52, side * .64], .075, PALETTE.timber, 8);
    const panel = new THREE.Shape();
    panel.moveTo(-1.52, .36); panel.lineTo(1.44, .36);
    panel.quadraticCurveTo(1.42, .83, 1.68, 1.08);
    panel.bezierCurveTo(.65, 1, -.54, .51, -1.74, 1.37); panel.lineTo(-1.52, .36);
    const rim = panel.getPoints(12).map(p => new THREE.Vector3(p.x, p.y, side * .73));
    k.add(new THREE.ExtrudeGeometry(panel, { depth: .075, bevelSize: .025, bevelThickness: .018,
      bevelSegments: 1, curveSegments: 9 }), p => mix(0x811339, PALETTE.redLight, p.y - .32), 0, 0, side * .73 - .038);
    k.tube(rim, .061, PALETTE.gold, 7);
    for (const i of [-1, 0, 1]) k.add(starGeometry(.146, .06), PALETTE.gold, i * .91, .625, side * .792, .18);
    const panelEnd = side === 1 ? 1.34 : -1.45;
    k.box(panelEnd, side === 1 ? .68 : .81, 0, .1, side === 1 ? .59 : .86, 1.47,
      PALETTE.red, 0, 0, side * -.14);
    k.rod([panelEnd + side * .05, side === 1 ? .96 : 1.25, -.73],
      [panelEnd + side * .05, side === 1 ? .96 : 1.25, .73], .054, PALETTE.gold, 8);
  }
  k.box(0, .5, 0, 3, .18, 1.49, PALETTE.timber);
  return k.merged('winterlight-sleigh-hull');
}

/** The collection point starts as a loaded sleigh beneath a fir and brass arch. */
function snowWorkshop(material: THREE.Material): THREE.Mesh {
  const k = kit();
  for (const side of [-1, 1]) {
    const x = side * 2.19;
    k.cylinder(x, 1.47, -.85, .096, .14, 4.5, 0x245449, 10);
    for (const h of [.31, .54, 2.62, 3.33, 3.7]) k.cylinder(x, h, -.85, .17, .18, .105, PALETTE.gold, 10);
    lantern(k, x, 3.75, -.85, 1.21);
    bowParts(k, x, 3.34, -.64, .84, PALETTE.red);
  }
  k.adopt(sleighHull().translate(0, 0, .45));
  for (const [i, [x, y, z, r]] of ([[0, 1.08, .46, .59], [-1.04, 1.05, .45, .49], [1, 1, .42, .45],
    [-.55, 1.81, .36, .46], [.46, 1.76, .59, .46], [-.06, 2.37, .41, .36]] as const).entries())
    snowBall(k, x, y, z, r, .97, i, 16, 10);
  const arch = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-2.2, 3.36, -.85),
    new THREE.Vector3(0, 5.1, -.85), new THREE.Vector3(2.2, 3.36, -.85));
  const bough = arch.getPoints(32);
  k.tube(bough, t => .165 + .04 * Math.sin(t * 80), (_, i) => i % 5 ? PALETTE.pine : PALETTE.pineLight, 8);
  k.tube(bough.map(p => p.clone().add(new THREE.Vector3(0, .14, 0))), t => .11 + .025 * Math.sin(t * 52), PALETTE.snow, 7);
  lightString(k, bough.map(p => p.clone().add(new THREE.Vector3(0, -.11, .13))), { bulb: .105, sag: .16, spacing: .46, palette: WARM_BULBS });
  k.adopt(wreathGeometry(.55, 5).translate(0, 4.1, -.54));
  k.add(starGeometry(.32, .13), PALETTE.gold, 0, 4.11, -.5, 1.05);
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
  const loop = (y: number, metal: number) => {
    k.add(new THREE.TorusGeometry(.069, .019, 5, 14), metal, 0, y, 0);
  };
  if (key === 'snowball') {
    // Hand-packed flurries with a pressed blue snowflake and a tuft of holly.
    loft(k, [[-.4, 0, 0], [-.36, .22, .21], [-.24, .34, .32], [-.08, .43, .42],
      [.09, .43, .41], [.26, .35, .31], [.37, .2, .18], [.4, 0, 0]],
      p => mix(0x7bb2de, PALETTE.snow, .64 + p.y), 18);
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3, polar = (r: number, turn: number, z: number): P =>
        [r * Math.sin(a + turn), r * Math.cos(a + turn), z];
      const mid = polar(.137, 0, .4);
      k.rod([0, 0, .424], mid, .017, 0x64a4d4);
      for (const t of [-.32, 0, .32]) k.rod(mid, polar(t ? .206 : .25, t, t ? .361 : .331), .014, 0x64a4d4);
    }
    for (const side of [-1, 1]) {
      k.add(new THREE.OctahedronGeometry(1).scale(.21, .067, .13).rotateZ(side * .47),
        PALETTE.pineLight, side * .17, .447, .02);
    }
    for (const [x, z] of [[-.07, .06], [.07, .07], [0, -.04]] as const)
      k.add(new THREE.IcosahedronGeometry(.079), PALETTE.redLight, x, .455, z);
  } else if (key.startsWith('present-')) {
    const [paint, ribbon] = PRESENT_PAINT[key] ?? [PALETTE.red, PALETTE.gold];
    if (key === 'present-woodland' || key === 'present-seaside' || key === 'present-lighthouse') {
      const tall = key === 'present-lighthouse', round = key === 'present-seaside';
      const r = tall ? .278 : round ? .393 : .347, h = tall ? .76 : round ? .411 : .574;
      const sides = tall ? 8 : round ? 28 : 12, y = -.5 * h - .074;
      k.cylinder(0, y + h * .45, 0, r, r * .956, h * .89, paint, sides);
      k.cylinder(0, y + h * .913, 0, r * 1.057, r * 1.057, .194 * h, mix(paint, PALETTE.ivory, .159), sides);
      for (const t of [.07, .778, .853, 1]) k.add(new THREE.TorusGeometry(t > .8 ? r * 1.057 : r * (.959 + t * .046),
        .011, 5, sides).rotateX(Math.PI / 2), ribbon, 0, y + t * h, 0);
      for (let j = 0; j < 4; j++) {
        const a = Math.PI * j / 2;
        k.box(Math.sin(a) * r * .986, y + h * .427, Math.cos(a) * r * .986, .084, h * .83, .022, ribbon, a);
        const t = a + Math.PI / 4;
        k.add(starGeometry(.076, .027).rotateY(t), ribbon, Math.sin(t) * r * .982, y + h * .386, Math.cos(t) * r * .982, .19);
      }
      for (const a of [0, Math.PI / 2]) k.box(0, y + h * 1.021, 0, .081, .018, 2.118 * r, ribbon, a);
      const bow = kit();
      bowParts(bow, 0, 0, 0, r * 1.49, ribbon);
      k.adopt(bow.merged('hatbox bow').rotateX(-.814).translate(0, y + h + .072, 0));
    } else {
      const [w, h, d] = key === 'present-market' ? [.843, .442, .528] as const :
        key === 'present-crew' ? [.52, .702, .511] as const : [.712, .566, .653] as const;
      gift(k, 0, -.5 * h - .082, 0, w, h, d, paint, ribbon, .12);
    }
  } else if (key.startsWith('ornament-star')) {
    const alpine = key.endsWith('silver');
    k.add(starGeometry(.48, .123, .51), alpine ? 0x5180ac : 0xb45d23, 0, 0, 0, .16);
    for (const s of [-1, 1]) k.add(starGeometry(.393, .124, .48), (_, i) =>
      Math.floor(i / 6) % 2 ? alpine ? 0xb9edff : 0xffba28 : PALETTE.ivory, 0, 0, s * .064, .42);
    for (const s of [-1, 1]) {
      k.add(new THREE.OctahedronGeometry(.123), alpine ? 0x2b7dd2 : 0xe12f4d, 0, 0, s * .159, .16);
    }
    loop(.5, PALETTE.goldDeep);
  } else if (key.startsWith('ornament-bell')) {
    const keeper = key.endsWith('silver'), metal = keeper ? 0xc57537 : 0xffc750;
    const profile = [[.28, -.32], [.365, -.32], [.375, -.265], [.28, -.2], [.221, -.11],
      [.19, .19], [.144, .293], [.064, .342], [0, .342]] as const;
    loft(k, profile.map(([radius, y]) => [y, radius, radius]), p => mix(0x6a301d, metal, .7 + p.y), 20, .16);
    for (const [y, r] of [[-.244, .32], [.172, .19]] as const) {
      k.add(new THREE.TorusGeometry(r, .024, 5, 18).rotateX(Math.PI / 2), PALETTE.ivory, 0, y, 0, .12);
    }
    k.rod([0, .28, 0], [0, -.36, 0], .025, PALETTE.goldDeep);
    k.add(new THREE.IcosahedronGeometry(.095, 1), PALETTE.goldDeep, 0, -.36, 0);
    loop(.4, metal);
    bowParts(k, 0, .287, .249, .52, keeper ? 0x138175 : PALETTE.red);
    k.add(starGeometry(.1, .041), PALETTE.ivory, 0, -.04, .219);
  } else if (key.startsWith('ornament-lantern')) {
    lantern(k, 0, -.42, 0, .95);
  } else if (key.startsWith('ornament-ribbon') || key.startsWith('ornament-candy')) {
    const peppermint = key.endsWith('candy');
    bowParts(k, 0, .166, 0, .91, peppermint ? 0xec173b : 0xb01542, false);
    for (const side of [-1, 1]) {
      const path = new THREE.CatmullRomCurve3([[.08, .15, 0], [.23, -.09, .012], [.37, -.28, .12],
        [.31, -.42, .19], [.24, -.49, .26]].map(([x, y, z]) => new THREE.Vector3(side * x!, y!, z!)));
      const p: number[] = [], index: number[] = [];
      for (let i = 0; i <= 20; i++) for (let j = -1; j <= 1; j++) {
        const v = path.getPoint(i / 20);
        p.push(v.x + j * .088, v.y + (i === 20 && !j ? .065 : 0), v.z + j * .043 * Math.sin(i * .25));
        if (i && j > -1) {
          const n = i * 3 + j + 1;
          index.push(n - 4, n - 1, n, n, n - 3, n - 4);
        }
      }
      const tail = new THREE.BufferGeometry(); tail.setIndex(index);
      tail.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      k.add(tail, (_, i) => peppermint && Math.floor(i / 3) % 4 < 2 ? PALETTE.ivory : PALETTE.redLight);
    }
    k.add(starGeometry(.139, .072), PALETTE.gold, 0, .16, .19, .23);
  } else {
    const sea = key.endsWith('float');
    const rings: Section[] = [];
    for (let i = 0; i <= 16; i++) {
      const a = i / 16 * Math.PI, r = Math.sin(a) * (sea ? .395 : .35);
      rings.push([-(sea ? .34 : .444) * Math.cos(a), r, r]);
    }
    loft(k, rings, (p, i) => {
      const stripe = Math.floor(i / 20);
      if (!sea && (stripe === 7 || stripe === 9)) return PALETTE.red;
      return mix(sea ? 0x0f4f87 : 0xb24814, sea ? 0x84fff1 : 0xffdf59, p.y * 1.52 + .63);
    }, 20, .24);
    if (sea) for (let j = 0; j < 6; j++) {
      const pts = rings.map(([y, r], i) => {
        const a = j * Math.PI / 3 + .21 * Math.sin(i * Math.PI / 4);
        return new THREE.Vector3(Math.sin(a) * (r + .008), y, Math.cos(a) * (r + .008));
      });
      k.tube(pts, .012, PALETTE.gold, 4);
    }
    if (!sea) for (let j = 0; j < 8; j++) {
      const a = j * Math.PI / 4;
      k.add(starGeometry(.062, .017).rotateY(a), PALETTE.ivory, .35 * Math.sin(a), 0, .35 * Math.cos(a), .22);
    }
    for (const h of [-1, 1]) k.add(new THREE.TorusGeometry(sea ? .282 : .292, .014, 4, 24)
      .rotateX(Math.PI / 2), PALETTE.ivory, 0, h * .244, 0);
    k.oval(-.116, .154, sea ? .321 : .294, .082, .116, .055, PALETTE.ivory);
    k.cylinder(0, sea ? .36 : .42, 0, .079, .114, .106, PALETTE.goldDeep, 10);
    loop(sea ? .452 : .516, PALETTE.goldDeep);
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
  skyline?: { local: THREE.Group; distant: THREE.Mesh };
  canopy?: { mesh: THREE.Mesh; near: THREE.BufferGeometry; far: THREE.BufferGeometry };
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
  const night = { value: 0 };
  const illuminate = festivalGlow(clock, night, geometries, resources);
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
        lantern(k, sx, 7.74, 0, .98);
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
      const drape = span.map((p, i) => new THREE.Vector3(p.x, p.y + .52 * Math.abs(Math.sin(i * Math.PI / 12)), p.z));
      k.tube(drape, .084, PALETTE.pine, 5);
      k.tube(drape.map(p => p.clone().add(new THREE.Vector3(0, .077, 0))), .049, PALETTE.snow, 4);
      lightString(k, span, { palette: seed % 2 ? WARM_BULBS : MERRY_BULBS, seed, spacing: .53, sag: .075, bulb: .11 });
      k.rod([0, 6.62, 0], [0, 6.25, 0], .012, PALETTE.wire, 3);
      k.adopt(wreathGeometry(.59, seed).translate(0, 5.98, 0));
      k.add(starGeometry(.39, .13), PALETTE.gold, 0, 5.98, 0, 1.1);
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
    if (geometry) mergeLenses(geometry, batch.parts);
    batch.parts.forEach(g => g.dispose());
    if (!geometry) throw new Error('Winterlight could not merge town dressing ' + key);
    geometry.computeBoundingSphere(); geometries.add(geometry);
    const mesh = new THREE.Mesh(geometry, paint); mesh.name = 'winterlight-town-dressing-' + key; mesh.receiveShadow = true;
    group.add(mesh);
    const surface = visibleGeometryParts(geometry, placements), lamps = illuminate(mesh, glow);
    let end = 0;
    const glints = lamps && visibleIndexParts(lamps.dots, Uint32Array.from(lamps.ranges, (_, i) => i),
      placements.map(({ endVertex, bounds }) => {
        while (end < lamps.ranges.length && lamps.ranges[end]!.end <= endVertex) end++;
        return { end, bounds };
      }));
    batches.push({ mesh, centre: geometry.boundingSphere!.center.clone(), radius: geometry.boundingSphere!.radius,
      town: batch.town, cull: inView => {
        const changed = surface(inView);
        if (changed) glints?.(inView);
        return changed;
      } });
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
    // Present the front to players approaching by road. The station coordinates,
    // reserved footprint and round climbing colliders remain unchanged.
    let nearest = 24 * scale;
    for (const road of [...island.roads, ...(island.localStreets ?? []), ...(island.streets ?? [])]) {
      for (let i = 1; i < road.points.length; i++) {
        const a = road.points[i - 1]!, b = road.points[i]!;
        const { t, distance } = segmentProjection(site.position, a, b);
        if (distance >= nearest) continue;
        nearest = distance;
        root.rotation.y = Math.atan2(a.x + (b.x - a.x) * t - site.position.x, a.z + (b.z - a.z) * t - site.position.z);
      }
    }
    root.updateMatrix(); group.add(root);
    const k = kit(), seed = hashString(site.id), rig: StationRig = { site, root };
    const ground = (x: number, z: number): number => {
      const p = new THREE.Vector3(x, 0, z).applyMatrix4(root.matrix);
      return (terrainFaceHeight(island, p.x, p.z) - site.position.y) / scale;
    };
    const plant = (name: string, material: THREE.Material, style: TreeStyle, back = 0): void => {
      const model = (far: boolean) => {
        const tree = kit();
        evergreen(tree, style, far);
        return tree.merged(name);
      };
      const near = model(false), far = model(true);
      const mesh = own(root, new THREE.Mesh(near, material)); mesh.name = name; mesh.position.z = back;
      mesh.receiveShadow = true; mesh.castShadow = site.kind === 'finale';
      geometries.add(far);
      rig.canopy = { mesh, near, far };
    };
    let signWidth = 1.7, signY = .95, signZ = 1.15;
    if (site.kind === 'snowman') {
      // A packed snow patch, two lanterns and a builder's corner tell the story before
      // the first four snowballs arrive. Everything stays inside the 3.2 m reserve.
      const apron = kit();
      snowDrift(apron, 0, 2.87, .26, seed);
      const mound = apron.merged('workshop apron'), surface = mound.getAttribute('position');
      for (let i = 0; i < surface.count; i++) {
        surface.setY(i, surface.getY(i) + ground(surface.getX(i), surface.getZ(i)));
      }
      mound.computeVertexNormals(); k.adopt(mound);
      for (const side of [-1, 1]) lantern(k, side * 2.46, ground(side * 2.46, 1.41), 1.41, 1.04);
      for (const stage of [1, 2, 3] as const) {
        const part = own(root, snowGoatPart(stage, paint)); part.visible = false; part.castShadow = true; snowmanParts.push(part);
      }
      snowScarf = own(root, snowGoatScarf(paint)); snowScarf.position.y = 6.1;
      snowSite = own(root, snowWorkshop(paint)); snowSite.position.y = .115;
      signWidth = 2.3; signY = 1.2; signZ = 2.72;
    } else if (site.kind === 'finale') {
      plant('winterlight-grand-christmas-tree', treePaint, { height: 10.4, radius: 3.12, base: 2.15,
        tips: [14, 13, 12, 10, 9, 7, 6], seed, bulb: .083, bauble: .225, sag: .28, palette: MERRY_BULBS, topper: 1.02 });
      const trunk = WINTERLIGHT_TREE_TRUNK.radius;
      loft(k, [[0, trunk, trunk], [.98, trunk * .89, trunk * .89], [2.7, trunk * .8, trunk * .8]],
        (_, i) => i % 2 ? PALETTE.timber : PALETTE.bark);
      // The raised tree skirt steps down to a snowy apron, keeping the lower
      // presents and candles clear of the sloping square.
      loft(k, [[-.68, 2.91, 2.91], [.14, 2.91, 2.91], [.26, 3, 3], [.34, 2.98, 2.98],
        [.35, 1.12, 1.12], [.74, 1, 1], [.83, .87, .87], [.83, 0, 0]],
        (p, i) => i < 96 ? 0x542445 : p.y > .6 ? PALETTE.gold : 0xb41c42, 32);
      for (const [r, y] of [[2.98, .29], [2.73, .36], [1.19, .37], [.98, .75]] as const)
        k.add(new THREE.TorusGeometry(r, .048, 5, 36).rotateX(Math.PI / 2), PALETTE.gold, 0, y, 0, .24);
      for (const side of [-1, 1]) candyCane(k, side * 2.43, ground(side * 2.43, 2.25), 2.25, 2.55, side > 0 ? Math.PI : 0);
      for (let i = 0; i < 8; i++) {
        const a = (i + .5) / 8 * Math.PI * 2, x = Math.sin(a) * 3.34, z = Math.cos(a) * 3.34;
        const y = ground(x, z);
        k.cylinder(x, y + .17, z, .22, .31, .56, PALETTE.pineDark);
        k.cylinder(x, y + .41, z, .26, .27, .09, PALETTE.gold);
        lantern(k, x, y + .45, z, .96);
      }
      const presents = kit();
      for (let i = 0; i < 7; i++) {
        const a = i / 7 * Math.PI * 2 + .3, w = .62 + (i % 3) * .1;
        gift(presents, Math.sin(a) * 1.69, .35, Math.cos(a) * 1.69, w * 1.33, .75 + (i % 3) * .15, .85,
          [PALETTE.red, PALETTE.purple, PALETTE.pineLight, 0x2f8fb5][i % 4]!, i % 2 ? PALETTE.gold : PALETTE.ivory, a + (i % 3 - 1) * .12);
      }
      for (let i = 0; i < 4; i++) {
        const a = (i + .5) / 4 * Math.PI * 2 + .3;
        gift(presents, Math.sin(a) * 2.42, .35, Math.cos(a) * 2.42, .7, .62, .67,
          [PALETTE.gold, PALETTE.redLight, PALETTE.ivory, PALETTE.purple][i]!, [PALETTE.red, PALETTE.pine, PALETTE.red, PALETTE.gold][i]!, a);
      }
      rig.gifts = own(root, presents.finish('winterlight-finale-presents', paint));
      signWidth = 2.45; signY = 1.04; signZ = 3.43;
    } else {
      const delivery = site.kind === 'delivery';
      const glowing = { value: .06 }, lit = paintedMaterial(clock, glowing), back = -.32;
      resources.add(lit); rig.glow = glowing;
      const enamel = site.district === 'hoofington' ? 0xad1b39 : site.district === 'baa-ardwalk' ? 0x08787e : 0x583678;
      if (delivery) {
        // A turned, enamelled gift drum with a gilt rim and diamond lacing.
        plant('winterlight-giving-tree', lit, { height: 3.72, radius: 1.06, base: 1.28, tips: [9, 8, 7, 6, 5],
          seed, bulb: .061, bauble: .111, sag: .09, palette: WARM_BULBS, topper: .34 }, back);
        k.cylinder(0, .99, back, .09, .14, 1.12, PALETTE.bark);
        loft(k, [[-.23, .54, .54, 0, back], [.2, .63, .63, 0, back], [.67, .63, .63, 0, back],
          [.74, .69, .69, 0, back], [.75, 0, 0, 0, back]], enamel, 20);
        for (const h of [.19, .68]) k.cylinder(0, h, back, .67, .67, .1, PALETTE.gold, 20);
        const trim: THREE.Vector3[] = [];
        for (let j = 0; j <= 20; j++) {
          const a = j * Math.PI / 10;
          trim.push(new THREE.Vector3(.645 * Math.sin(a), j % 2 ? .63 : .25, back + .645 * Math.cos(a)));
        }
        k.tube(trim, .018, PALETTE.ivory);
        for (const side of [-1, 1]) {
          lantern(k, side * 1.26, ground(side * 1.26, back), back, .81);
          candyCane(k, side * 1.29, ground(side * 1.29, .31), .31, 1.83, side > 0 ? Math.PI : 0);
        }
      } else {
        // Light-restoration stations are miniature town gates. The hanging
        // lantern and empty crown are legible before the town is switched on.
        const arch = kit();
        for (const side of [-1, 1]) {
          const x = side * 1.09;
          loft(k, [[-.38, .24, .24, x, back], [.25, .24, .24, x, back], [.45, .14, .14, x, back],
            [2.4, .083, .083, x, back], [2.52, .21, .21, x, back], [2.76, .16, .16, x, back]], enamel, 10);
          for (const h of [.32, 2.44, 2.74]) k.cylinder(x, h, back, .2, .21, .1, PALETTE.gold, 10);
          lantern(k, x, 2.8, back, .85);
          bowParts(k, x, 2.41, back + .21, .54, PALETTE.redLight);
          const spiral = kit();
          postGarland(spiral, .51, 2.13, () => .122, 2, seed + side);
          arch.adopt(spiral.merged('twined lights').translate(x, 0, back));
          const curve = new THREE.CubicBezierCurve3(new THREE.Vector3(x, 2.65, back), new THREE.Vector3(x * .42, 2.81, back),
            new THREE.Vector3(x * .22, 3.27, back), new THREE.Vector3(0, 3.29, back));
          const pts = curve.getPoints(12);
          k.tube(pts, .127, PALETTE.pine, 8);
          k.tube(pts.map(p => p.clone().add(new THREE.Vector3(0, .109, 0))), .095, PALETTE.snow, 7);
          lightString(arch, pts.map(p => p.clone().add(new THREE.Vector3(0, -.08, .095))), { bulb: .077, spacing: .3 });
        }
        k.rod([0, 3.24, back], [0, 2.57, back], .035, PALETTE.gold);
        lantern(arch, 0, 1.23, back, 1.46);
        k.adopt(wreathGeometry(.76, seed).translate(0, 1.98, back));
        own(root, arch.finish('winterlight-town-chandelier', lit));
      }
      const presents = kit();
      gift(presents, .95, ground(.95, .72), .72, .46, .44, .42, PALETTE.red, PALETTE.gold, -.2);
      gift(presents, 1.09, ground(1.09, .06), .06, .36, .32, .36, PALETTE.pineLight, PALETTE.redLight, .35);
      gift(presents, -.94, ground(-.94, .68), .68, .46, .4, .44, PALETTE.purple, PALETTE.ivory, .18);
      if (site.kind === 'decorations') {
        // The missing topper returns with the town's restored lights.
        const star = kit();
        topper(star, 3.5, .3);
        presents.adopt(star.merged('restored topper').translate(0, 0, back));
      }
      rig.gifts = own(root, presents.finish('winterlight-town-restored-gifts', paint));
      signWidth = 1.5; signY = .78; signZ = 1.2;
    }
    signY += Math.max(0, ground(0, signZ));
    signBoard(k, signWidth, signY, signZ);
    own(root, k.finish('winterlight-station-scenery-' + site.id, paint));
    const [before, after] = SIGN_TEXT[site.kind];
    rig.before = signLabel(before, signWidth, signY, signZ, resources, geometries);
    rig.after = signLabel(after, signWidth, signY, signZ, resources, geometries);
    if (rig.before) root.add(rig.before);
    if (rig.after) { rig.after.visible = false; root.add(rig.after); }
    for (const child of root.children) {
      if (child instanceof THREE.Mesh) illuminate(child, child.material === paint ? glow : rig.glow ?? treeGlow);
    }
    // Keep the landmark at its original range. Across town the tree tiers,
    // crown and lit arch read clearly without drawing the tiny sign and ornaments.
    if (site.kind === 'finale' || site.kind === 'decorations') {
      const local = new THREE.Group(), outline = kit();
      local.add(...root.children.slice());
      root.add(local);
      if (site.kind === 'finale') {
        outline.cylinder(0, 1.25, 0, .42, .55, 2.5, PALETTE.bark);
        outline.cylinder(0, .05, 0, 3, 2.95, .6, PALETTE.red, 16);
        for (let i = 0; i < 7; i++) {
          const y = 2.15 + i * 1.14, r = 3.12 * (1 - .12 * i);
          outline.cylinder(0, y + .94, 0, .04, r, 2, i % 2 ? PALETTE.pine : PALETTE.pineDark, 14);
          outline.cylinder(0, y + .19, 0, r * .82, r, .29, PALETTE.snow, 14);
          for (let j = 0; j < 14 - i; j++) {
            const a = i * 2.4 + j * Math.PI * 2 / (14 - i);
            outline.add(new THREE.OctahedronGeometry(.136), MERRY_BULBS[(i+j) % MERRY_BULBS.length]!,
              Math.sin(a)*r, y, Math.cos(a)*r, 1);
          }
        }
        outline.add(starGeometry(1.02,.13), PALETTE.gold, 0, 10.6, 0, 1);
      } else {
        for (const s of [-1,1]) {
          outline.cylinder(s*1.09,1.32,-.32,.12,.18,3,PALETTE.red);
          outline.rod([s*1.09,2.65,-.32],[0,3.29,-.32],.16,PALETTE.pine);
          outline.add(new THREE.OctahedronGeometry(.23),PALETTE.gold,s*1.09,2.96,-.32,1);
        }
        outline.add(new THREE.TorusGeometry(.74,.16,5,14),PALETTE.pine,0,1.98,-.32);
        outline.cylinder(0,1.94,-.32,.28,.33,.72,PALETTE.gold,6,1);
      }
      const distant = own(root, outline.finish('winterlight-skyline-' + site.id, site.kind === 'finale' ? treePaint : paint));
      distant.visible = false;
      rig.skyline = { local, distant };
    }
    stationRigs.push(rig);
  }

  // One shared shape per keepsake style, each with a soft halo flush on the ground.
  const pickupShapes = new Map<string, THREE.BufferGeometry>();
  // A dark inlaid ring stays visible against snow, with gold compass points
  // and a frost-blue inner rim. Keep the entire seal in one shared draw.
  const seal = kit();
  seal.add(new THREE.RingGeometry(.54, .678, 40).rotateX(-Math.PI / 2),
    (_, i) => i < 41 ? 0x98edff : 0x442763);
  seal.add(new THREE.RingGeometry(.683, .702, 40).rotateX(-Math.PI / 2), PALETTE.gold);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    seal.add(new THREE.OctahedronGeometry(1).scale(.044, .009, i % 2 ? .059 : .102).rotateY(a),
      PALETTE.gold, .655 * Math.sin(a), .013, .655 * Math.cos(a));
  }
  const pickupRing = seal.merged('winterlight-pickup-seal'); geometries.add(pickupRing);
  const ringMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .8,
    depthWrite: false, side: THREE.DoubleSide });
  resources.add(ringMaterial);
  const pickups = layout.items.map((item, index) => {
    const key = pickupKey(item);
    let shape = pickupShapes.get(key);
    if (!shape) { shape = pickupShape(key); pickupShapes.set(key, shape); geometries.add(shape); }
    const root = new THREE.Group(); root.name = 'winterlight-pickup-' + item.id;
    root.position.set(item.position.x, item.position.y, item.position.z); root.scale.setScalar(scale);
    const mesh = new THREE.Mesh(shape, paint); mesh.position.y = .83; mesh.castShadow = true; root.add(mesh);
    const ring = new THREE.Mesh(pickupRing, ringMaterial);
    const { x, z } = item.position, r = scale * .63;
    const normal = new THREE.Vector3(terrainFaceHeight(island, x - r, z) - terrainFaceHeight(island, x + r, z),
      2 * r, terrainFaceHeight(island, x, z - r) - terrainFaceHeight(island, x, z + r)).normalize();
    ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
    ring.position.y = .054; root.add(ring); group.add(root);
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
    for (const {site, skyline} of stationRigs) if (skyline) {
      const distance = Math.hypot(view.x - site.position.x, view.z - site.position.z);
      skyline.distant.visible = distance > (site.kind === 'finale' ? 115 : 80) * sceneryAllowance * scale;
      skyline.local.visible = !skyline.distant.visible;
    }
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
    const daylight = Math.sin((islandWeather(time).phase - .25) * Math.PI * 2);
    night.value = 1 - THREE.MathUtils.smoothstep(daylight, -.13, .38);
    glow.value = .58 + night.value * .64;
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
      if (rig.canopy) {
        const { mesh, near, far } = rig.canopy;
        mesh.geometry = distance < (rig.site.kind === 'finale' ? 48 : 23) * scale ? near : far;
      }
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
