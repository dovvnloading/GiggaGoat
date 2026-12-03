import * as THREE from 'three';
import type { roadRibbonData } from './road-ribbons';
import { segmentProjection } from './terrain';
import { makeLocalStreets } from './roads';
import type { IslandData, Vec2 } from './types';

type Ribbon = ReturnType<typeof roadRibbonData>;

/** Station and signed width are linear inside each actual pavement triangle.
 * Split every paint stripe on that diagonal so bends and crests carry the paint. */
export function routeMarkings(island: IslandData, ribbon: Ribbon): THREE.Mesh {
  const scale = island.size / 600, cycle = 10.5 * scale, dash = 3.2 * scale;
  const positions: number[] = [], colors: number[] = [];
  const amber = new THREE.Color(0xf1c575), chalk = new THREE.Color(0xdad8c9);
  const farm = island.pois.find(p => p.id === 'hoofington')!.center;
  const farmStreet = makeLocalStreets(island).find(road => road.from === 'hoofington')!;
  const farmNorth = farmStreet.points[0]!.z, farmSouth = farmStreet.points.at(-1)!.z;
  const city = island.pois.find(p => p.id === 'downtown-bleatsville')!.center;
  const mouths = (island.streets ?? []).flatMap(s => [0, s.points.length - 1].map(i => ({
    p: s.points[i]!, into: s.points[i === 0 ? 2 : i - 2]!, radius: s.width / 2 + .65 * scale,
  })));
  const spur = island.roads.find(r => r.id === 'crane-yard-gate-spur');
  if (spur) mouths.push({ p: spur.points[0]!, into: spur.points[1]!, radius: spur.width / 2 + scale });
  const spurPoints=new Set(spur?.points);
  for (const { a, b, firstVertex, station } of ribbon.segments) {
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    if (length < .001 || (spurPoints.has(a) && station < (spur?.width ?? 0))) continue;
    const corners = [0, 6, 1, 7].map(offset => new THREE.Vector3().fromArray(ribbon.positions, (firstVertex + offset) * 3));
    function stripe(from: number, to: number, left: number, right: number, tint: THREE.Color): void {
      const quad = [{ x: from, z: left }, { x: to, z: left }, { x: to, z: right }, { x: from, z: right }];
      for (const side of [-1, 1]) {
        const polygon: Vec2[] = [];
        for (let i = 0; i < 4; i++) {
          const p = quad[i]!, q = quad[(i + 1) % 4]!;
          const u = side * (p.x + p.z - 1), v = side * (q.x + q.z - 1);
          if (u >= 0) polygon.push(p);
          if (u * v < 0) polygon.push({ x: p.x + (q.x - p.x) * u / (u - v), z: p.z + (q.z - p.z) * u / (u - v) });
        }
        const vertices = polygon.map(({ x, z }) => side < 0
          ? corners[0]!.clone().multiplyScalar(1 - x - z).addScaledVector(corners[1]!, x).addScaledVector(corners[2]!, z)
          : corners[3]!.clone().multiplyScalar(x + z - 1).addScaledVector(corners[1]!, 1 - z).addScaledVector(corners[2]!, 1 - x));
        for (let i = 2; i < vertices.length; i++) for (const p of [vertices[0]!, vertices[i - 1]!, vertices[i]!]) {
          positions.push(p.x, p.y + .012 * scale, p.z);
          colors.push(tint.r, tint.g, tint.b);
        }
      }
    }
    const midX = (a.x + b.x) / 2, midZ = (a.z + b.z) / 2;
    const crossing = Math.abs(midX - farm.x) < 4 * scale && Math.abs(midZ - farm.z + 18 * scale) < 6 * scale;
    const half = ribbon.crossSections[firstVertex * 2 + 1]!;
    if (!crossing) {
      for (let start = Math.floor(station / cycle) * cycle; start < station + length; start += cycle) {
        const from = Math.max(0, (start - station) / length), to = Math.min(1, (start + dash - station) / length);
        if (to > from) stripe(from, to, .5 - .045 * scale / half, .5 + .045 * scale / half, amber);
      }
    }
    // Paved village sidewalks already carry their own flush verge detailing.
    const inFarm = a.x === farm.x && b.x === farm.x && a.z >= farmNorth && b.z <= farmSouth;
    const inTown = inFarm || Math.abs(midX - city.x) < 6 * scale && Math.abs(midZ - city.z) < 44 * scale;
    if (inTown) continue;
    const inner = .47 * scale / (2 * half), outer = .33 * scale / (2 * half);
    for (const right of [false, true]) {
      const leftV = right ? 1 - inner : outer, rightV = right ? 1 - outer : inner;
      const edge = corners[right ? 2 : 0]!;
      const gaps = mouths.flatMap(({ p, into, radius }) => {
        if (segmentProjection(p, a, b).distance > radius ||
          (edge.x - a.x) * (into.x - p.x) + (edge.z - a.z) * (into.z - p.z) <= 0) return [];
        const station = ((p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z)) / length;
        return [[Math.max(0, (station - radius) / length), Math.min(1, (station + radius) / length)] as const];
      }).sort((u, v) => u[0] - v[0]);
      let from = 0;
      for (const [start, end] of gaps) {
        if (start > from) stripe(from, start, leftV, rightV, chalk);
        from = Math.max(from, end);
      }
      if (from < 1) stripe(from, 1, leftV, rightV, chalk);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  mesh.name = 'road-markings'; mesh.receiveShadow = true;
  return mesh;
}
