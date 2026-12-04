import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { terrainSurfaceHeight } from './terrain';
import { visitTerrainFaces } from './route-terrain';
import { groundGrain } from './ground-kit-grain';
import type { IslandData, Vec2 } from './types';
import type { NeighborhoodStreet } from './neighborhoods';
import { routeBoundary } from './route-boundary';
import { roadRibbonData } from './road-ribbons';
import { STREET_PLANS } from './neighborhood-plans';
import { visibleGeometryParts } from './visible-geometry';
import type { TerrainFrustum } from './terrain-frustum';
import { streetSection } from './tree-paving';

interface Finish { lane: number; edge: number; walk: number; joint: number }
const village = { lane: 0x87918d, edge: 0xd2c7ac, walk: 0xddcdb1, joint: 0xb7aa90 };
const city = { lane: 0x75838a, edge: 0xe1d7bd, walk: 0xd1b9a1, joint: 0xa08d7e };
const shore = { lane: 0xd8bd90, edge: 0xbfa47c, walk: 0xe9cf9c, joint: 0xc7af85 };
const works = { lane: 0x919594, edge: 0xbab6a7, walk: 0xb0ada0, joint: 0x948f83 };
const trail = { lane: 0xb39569, edge: 0x998157, walk: 0xad966c, joint: 0xa58b63 };

function finish(street: NeighborhoodStreet): Finish {
  switch (street.district) {
    case 'hoofington': return village;
    case 'downtown-bleatsville': return city;
    case 'crane-yard': case 'the-dam': return works;
    case 'whispering-pines': return trail;
    default: return shore;
  }
}

type Paving = { positions: number[]; indices: number[]; colors: number[] };
type Floor = { positions: number[]; supportIndices: number[] };
const cached = new WeakMap<IslandData, { sections: Paving[]; ramps: Floor }>();

function streetEdges(points: readonly Vec2[]) {
  return points.map((_, i) => (offset: number) => streetSection(points, i, offset));
}

/** Use the same fitted approach surfaces for the artwork and the goat's footing. */
export function neighborhoodPaving(island: IslandData) {
  const previous = cached.get(island);
  if (previous) return previous;
  const scale = island.size / 600;
  const streets = island.streets ?? [];
  const sections: Paving[] = [], ramps: Floor = { positions: [], supportIndices: [] };
  const regional = routeBoundary([roadRibbonData(island, 'road')], scale);
  // A carriageway owns its junction with a sidewalk. Where two lanes meet,
  // the through street comes first in the street plan.
  function outline(street: NeighborhoodStreet, half: number): Floor {
    const positions: number[] = [], supportIndices: number[] = [];
    for (const [i, edge] of streetEdges(street.points).entries()) {
      for (const offset of [-half,half]) {
        const p = edge(offset);
        positions.push(p.x,terrainSurfaceHeight(island,p.x,p.z)+.07*scale,p.z);
      }
      if (i) { const v=i*2; supportIndices.push(v-2,v,v-1,v-1,v,v+1); }
    }
    return { positions, supportIndices };
  }
  const lanes=streets.map(s=>outline(s,s.width/2));
  const aprons=streets.map(s=>outline(s,s.width/2+s.sidewalk));
  const tint = new THREE.Color();
  for (const [idx, street] of streets.entries()) {
    const { points, sidewalk, width } = street;
    const half = width / 2, outer = half + sidewalk, curb = .19 * scale;
    const junctions = STREET_PLANS.flatMap(plan => plan.joins.flatMap((host, end) => {
      const branch = island.streets?.find(s => s.id === plan.id);
      return host === street.id && branch ? [end ? branch.points.at(-1)! : branch.points[0]!] : [];
    }));
    const paint = finish(street), positions: number[] = [], colors: number[] = [], indices: number[] = [];
    const throughLanes=routeBoundary(lanes.slice(0,idx),scale);
    const otherPavement=routeBoundary([...aprons.slice(0,idx),...lanes.slice(idx+1)],scale);
    let border=false, paintOnly=false;
    const face = (a: Vec2, b: Vec2, c: Vec2, d: Vec2, color: number, lift: number | ((p: Vec2) => number), shade = 1) => {
      tint.setHex(color).multiplyScalar(shade);
      // A corner-draped quad cuts across the terrain diagonals. Clip wide
      // paving and narrow joints alike so the grass cannot crest through them.
      visitTerrainFaces(island, [a, b, d, c], polygon => {
        const source = polygon.map(p => ({...p, y: terrainSurfaceHeight(island,p.x,p.z) +
          (typeof lift === 'number' ? lift : lift(p))*scale, depth:0, across:0, index:-1 }));
        const local=border ? otherPavement : throughLanes;
        for (const piece of regional.cut(source).flatMap(poly=>local.cut(poly))) {
          const start = positions.length / 3;
          let needsRamp=false;
          for (const p of piece) {
            const grade=regional.grade(p,0);
            positions.push(p.x,grade,p.z);
            colors.push(tint.r,tint.g,tint.b);
            if (grade-p.y>.018*scale) needsRamp=true;
          }
          for (let k=2;k<piece.length;k++) indices.push(start,start+k-1,start+k);
          if (!paintOnly && needsRamp) {
            const base=ramps.positions.length/3;
            ramps.positions.push(...positions.slice(start*3));
            for (let k=2;k<piece.length;k++) {
              // Guarantee upward winding on either frontage.
              const a=piece[0]!,b=piece[k-1]!,c=piece[k]!;
              if ((b.x-a.x)*(c.z-a.z)>(b.z-a.z)*(c.x-a.x)) ramps.supportIndices.push(base,base+k,base+k-1);
              else ramps.supportIndices.push(base,base+k-1,base+k);
            }
          }
        }
      });
    };
    const edges = streetEdges(points);
    const stations = [0];
    for (let i = 1; i < points.length; i++) {
      stations.push(stations[i - 1]! + Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.z - points[i - 1]!.z));
    }
    // Place a crossing by a shop walk on each downtown collector. Both ends
    // reach the continuous sidewalks and the crossing stays out of junctions.
    let zebra = -Infinity;
    if (paint === city && street.walks.length) {
      let best = Infinity;
      for (let i = 5; i < points.length - 5; i++) {
        const p = points[i]!;
        if (junctions.some(q => Math.hypot(p.x - q.x, p.z - q.z) < 14 * scale)) continue;
        const walk = Math.min(...street.walks.map(w => Math.hypot(p.x - w.from.x, p.z - w.from.z)));
        const score = walk + .05 * Math.abs(stations[i]! - stations.at(-1)! / 2);
        if (score < best) { best = score; zebra = stations[i]!; }
      }
    }
    // Adjacent spans share the same grade at each station, including the
    // transition over a parent sidewalk at a street mouth.
    const lifts = points.map((p, i) => {
      const mouth = Math.min(i, points.length - 1 - i);
      const clearance = junctions.reduce((best, q) => Math.min(best, Math.hypot(p.x - q.x, p.z - q.z) / scale), Infinity);
      return Math.max(.09 - .036 * THREE.MathUtils.smoothstep(mouth, 3, 6),
        .108 - .054 * THREE.MathUtils.smoothstep(clearance, 7, 14));
    });
    for (let i = 1; i < points.length; i++) {
      const a = edges[i - 1]!, b = edges[i]!;
      function band(left: number, right: number, color: number, lift: number | ((p: Vec2) => number), shade = 1): void {
        face(a(left), b(left), a(right), b(right), color, lift, shade);
      }
      // Run the mouth of a branch over the parent sidewalk, then carry the
      // through carriageway across its mouth so the curbs end at the junction.
      const through = junctions.some(p => Math.hypot(p.x - points[i]!.x, p.z - points[i]!.z) < 12 * scale);
      const mouth = i < 5 || i >= points.length - 5;
      const from = points[i - 1]!, to = points[i]!;
      const surface = (p: Vec2) => {
        const dx = to.x - from.x, dz = to.z - from.z;
        const t = THREE.MathUtils.clamp(((p.x - from.x) * dx + (p.z - from.z) * dz) / (dx * dx + dz * dz), 0, 1);
        return THREE.MathUtils.lerp(lifts[i - 1]!, lifts[i]!, t);
      };
      const gutter = (paint === trail || paint === shore ? .24 : .19) * scale;
      border=false; paintOnly=false;
      band(-half + gutter, half - gutter, paint.lane, surface);
      for (const side of [-1, 1]) {
        const edge = half * side, inner = (half - gutter) * side;
        const start = a(edge), end = b(edge), length = Math.hypot(end.x - start.x, end.z - start.z);
        face(a(inner), b(inner), start, end, paint.lane, p => {
          const gap = Math.abs((p.x - start.x) * (end.z - start.z) - (p.z - start.z) * (end.x - start.x)) / length;
          return THREE.MathUtils.lerp(surface(p), .072, Math.max(0, 1 - gap / gutter));
        }, through || mouth ? 1 : .87);
      }
      paintOnly=true;
      // Recessed grates sit in the gutter of the two urban collectors.
      if (paint === city && !through && !mouth && i % 11 === 3) {
        const side = i % 2 ? 1 : -1;
        const strip = (from: number, to: number, color: number, lift: number) => {
          const across = (t: number, u: number) => {
            const start = a(side * (half - u * scale)), end = b(side * (half - u * scale));
            return { x: start.x + (end.x - start.x) * t, z: start.z + (end.z - start.z) * t };
          };
          face(across(from,.06), across(to,.06), across(from,.41), across(to,.41), color, lift);
        };
        strip(.12, .50, 0x5b6364, surface(to) + .006);
        for (let slot = 0; slot < 5; slot++) {
          const t = .15 + slot * .068;
          strip(t, t + .022, 0x303a40, surface(to) + .009);
        }
      }
      paintOnly=false; border=true;
      for (const side of [-1, 1]) {
        const x = side * half, y = side * (half + curb), z = side * outer;
        // Use consistent upward winding on both pavements.
        band(Math.min(x,y), Math.max(x,y), paint.edge, .072);
        band(Math.min(y,z), Math.max(y,z), paint.walk, .068, .97 + (i % 3) * .014);
        if (paint === trail) continue;
        const u = a(y), v = a(z), e = b(y), f = b(z);
        face(u, { x: u.x + (e.x-u.x)*.025, z: u.z + (e.z-u.z)*.025 },
          v, { x: v.x + (f.x-v.x)*.025, z: v.z + (f.z-v.z)*.025 }, paint.joint, .08);
      }
      paintOnly=true; border=false;
      const start = stations[i - 1]!, end = stations[i]!;
      function marking(from: number, to: number, left: number, right: number, color: number): void {
        const t0 = (Math.max(start, from) - start) / (end - start);
        const t1 = (Math.min(end, to) - start) / (end - start);
        if (t0 >= t1) return;
        const point = (offset: number, t: number) => {
          const first = a(offset), last = b(offset);
          return { x: first.x + t * (last.x - first.x), z: first.z + t * (last.z - first.z) };
        };
        face(point(left, t0), point(left, t1), point(right, t0), point(right, t1), color, p => surface(p) + .01);
      }
      if (end > zebra - 2 * scale && start < zebra + 2 * scale) {
        // Bars run with the traffic and step across the street, as on a real zebra.
        const span = half - gutter, pitch = .9 * scale;
        const bars = Math.max(1, Math.floor((2 * span) / pitch));
        for (let j = 0; j < bars; j++) {
          const lateral = -span + pitch * (j + .5) + (2 * span - bars * pitch) / 2;
          marking(zebra - 1.5 * scale, zebra + 1.5 * scale, lateral - .22 * scale, lateral + .22 * scale, 0xe5e2d6);
        }
      } else if (!through && !mouth && (paint === city || paint === works)) {
        const period = 10 * scale;
        for (let pos = Math.floor(start / period) * period; pos < end; pos += period) {
          if (pos < zebra + 3 * scale && pos + 2.8 * scale > zebra - 3 * scale) continue;
          marking(pos, pos + 2.8 * scale, -.075 * scale, .075 * scale, paint === works ? 0xf4c764 : 0xf6edd7);
        }
      }
    }
    paintOnly=false; border=true;
    for (const walk of street.walks) {
      const dx = walk.to.x - walk.from.x, dz = walk.to.z - walk.from.z;
      const length = Math.hypot(dx,dz);
      const across = walk.width / 2, nx = dz / length * across, nz = -dx / length * across;
      const steps = Math.max(1, Math.ceil(length / (1.5 * scale)));
      function at(i: number, side: number): Vec2 {
        return { x: walk.from.x + dx * i / steps + side * nx, z: walk.from.z + dz * i / steps + side * nz };
      }
      for (let i = 0; i < steps; i++) {
        const shopApron = street.district === 'downtown-bleatsville' && walk.width > 5.2 * scale;
        if (!shopApron) {
          face(at(i,-1), at(i+1,-1), at(i,1), at(i+1,1), paint.walk, .067, i % 2 ? .98 : 1);
          continue;
        }
        const center = Math.min(.38, 1.45 * scale / across), lip = Math.min(.13, .15 * scale / across);
        if (i >= steps - 1) face(at(i,-1), at(i+1,-1), at(i,1), at(i+1,1), 0xb5a388, .064, i % 2 ? .96 : 1);
        else face(at(i,-center - lip), at(i+1,-center - lip), at(i,center + lip), at(i+1,center + lip),
          0xb5a388, .064);
        paintOnly = true;
        face(at(i,-center), at(i+1,-center), at(i,center), at(i+1,center), 0xe0cbb2, .073, i % 2 ? .94 : 1);
        for (const side of [-1, 1]) face(at(i, side * center), at(i+1, side * center),
          at(i, side * (center + lip)), at(i+1, side * (center + lip)), 0xab8067, .074);
        paintOnly = false;
      }
    }

    // Stone skirting closes the downhill edge of painted facades on sloping lots.
    for (const p of island.props.filter(p => (p.homeStyle || p.shopStyle) && p.id.startsWith('street-' + street.id + '-'))) {
      const { position, rotationY } = p.transform;
      const c = Math.cos(rotationY), s = Math.sin(rotationY), floor = position.y - p.size.y / 2;
      const sill = floor + p.size.y * .012;
      const corners = [[-1,-1],[-1,1],[1,1],[1,-1]].map(([u,v]) => {
        const x = u! * p.size.x / 2, z = v! * p.size.z / 2;
        return { x: position.x + c*x + s*z, z: position.z - s*x + c*z };
      });
      for (const [i, a] of corners.entries()) {
        const b = corners[(i+1) % 4]!;
        const start = positions.length / 3;
        for (const q of [a,b]) {
          positions.push(q.x,sill,q.z, q.x,floor-.65*scale,q.z);
          tint.setHex(0xa69a87);
          colors.push(tint.r,tint.g,tint.b,tint.r*.86,tint.g*.86,tint.b*.86);
        }
        indices.push(start,start+1,start+2,start+2,start+1,start+3);
      }
      const cap = positions.length / 3;
      tint.setHex(0xc2b5a1);
      for (const q of corners) { positions.push(q.x,sill,q.z); colors.push(tint.r,tint.g,tint.b); }
      indices.push(cap,cap+1,cap+2,cap,cap+2,cap+3);
    }
    sections.push({positions,colors,indices});
  }
  const result = {sections,ramps};
  cached.set(island,result);
  return result;
}

/** Submit the visible streets in one draw. Cross sections follow the same
 * walkable heightfield as the goat, including on the software renderer. */
export function neighborhoodSurfaces(island: IslandData) {
  const group = new THREE.Group();
  group.name = 'neighborhood-streets';
  const surfaces: THREE.BufferGeometry[] = [];
  const parts: { endVertex: number; bounds: THREE.Box3 }[] = [];
  const scale = island.size / 600;
  const grain = new Uint8Array(64 * 64 * 4);
  for (let i = 0; i < 64 * 64; i++) {
    const x = i % 64, z = Math.floor(i / 64);
    const grey = Math.round(232 + 16 * groundGrain(x, z, 1) + 7 * groundGrain(3 * z, -3 * x, 2));
    grain.set([grey, grey, grey, 255], i * 4);
  }
  const texture = new THREE.DataTexture(grain, 64, 64, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  const material = new THREE.MeshLambertMaterial({ map: texture, vertexColors: true, side: THREE.DoubleSide });
  material.addEventListener('dispose', () => texture.dispose());
  for (const {positions,colors,indices} of neighborhoodPaving(island).sections) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const uv: number[] = [];
    for (let i = 0; i < positions.length; i += 3) uv.push(positions[i]! / (2.8 * scale), positions[i+2]! / (2.8 * scale));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.setIndex(indices); geometry.computeVertexNormals(); geometry.computeBoundingSphere();
    geometry.computeBoundingBox();
    const endVertex = (parts.at(-1)?.endVertex ?? 0) + geometry.getAttribute('position').count;
    parts.push({ endVertex, bounds: geometry.boundingBox! });
    surfaces.push(geometry);
  }
  if (!surfaces.length) {
    material.dispose();
    return { group, updateCulling(_frustum: TerrainFrustum) {} };
  }
  const geometry = mergeGeometries(surfaces)!;
  for (const surface of surfaces) surface.dispose();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'neighborhood-road-surfaces';
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  group.add(mesh);
  const select = visibleGeometryParts(geometry, parts);
  return { group, updateCulling(frustum: TerrainFrustum) {
    select(box => frustum.intersectsBox(box) && !frustum.occludes(
      (box.min.x + box.max.x) / 2, (box.min.z + box.max.z) / 2,
      (box.max.x - box.min.x) / 2, (box.max.z - box.min.z) / 2, box.max.y));
    mesh.visible = geometry.drawRange.count > 0;
  } };
}
