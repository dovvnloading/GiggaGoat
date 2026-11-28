import { gridSample, terrainFaceHeight as groundTriangle } from './terrain';
import type { IslandData, RoadDescriptor } from './types';

interface StreetSurface { positions: number[]; indices: number[]; supportIndices: number[] }
type StreetRow = readonly [z: number, x0: number, y0: number, x1: number, y1: number];

function appendStreetStrip(surface: StreetSurface, rows: readonly StreetRow[], reverse: boolean, support = false): void {
  const start = surface.indices.length;
  const first = surface.positions.length / 3;
  for (const [z, x0, y0, x1, y1] of rows) surface.positions.push(x0, y0, z, x1, y1, z);
  for (let i = 1; i < rows.length; i++) {
    const a = first + (i - 1) * 2, b = a + 2;
    if (reverse) surface.indices.push(a, a + 1, b, a + 1, b + 1, b);
    else surface.indices.push(a, b, a + 1, a + 1, b, b + 1);
  }
  if (support) surface.supportIndices.push(...surface.indices.slice(start));
}

function appendStreetEnd(surface: StreetSurface, top: StreetRow, base: StreetRow, reverse: boolean): void {
  const first = surface.positions.length / 3;
  for (const [z, x0, y0, x1, y1] of [top, base]) surface.positions.push(x0, y0, z, x1, y1, z);
  const b = first + 1, c = first + 2, d = first + 3;
  if (reverse) surface.indices.push(first, c, b, b, c, d);
  else surface.indices.push(first, b, c, b, d, c);
}

function downtownRoadIntervals(road: RoadDescriptor) {
  return road.points.slice(1).map((b, index) => {
    const a = road.points[index]!;
    return { length: b.z - a.z, z: a.z, y: a.y + .20, grade: (b.y - a.y) / (b.z - a.z) };
  });
}

function downtownRoadStations(road: RoadDescriptor, intervals = downtownRoadIntervals(road)) {
  return [...intervals.flatMap(({ z, y, grade, length }) => [0, 1 / 3, 2 / 3].map(t => ({
    z: z + length * t, asphalt: y + grade * length * t,
  }))), { z: road.points.at(-1)!.z, asphalt: road.points.at(-1)!.y + .20 }];
}

/** Literal outer mesh edge, shared with the abutting shopfront paving. */
export function downtownSidewalkEdge(island: IslandData, road: RoadDescriptor, side: -1 | 1,
  stations = downtownRoadStations(road)) {
  const scale = island.size / 600;
  const x = road.points[0]!.x + side * (road.width / 2 + 2.34 * scale);
  const points = stations.map(({ z }) => {
    const ground = groundTriangle(island, x, z);
    return { z, ground, y: ground + .055 * scale };
  });
  return { x, points };
}

export function downtownVergeData(island: IslandData, road: RoadDescriptor) {
  const scale = island.size / 600;
  const kerb: StreetSurface = { positions: [], indices: [], supportIndices: [] };
  const walk: StreetSurface = { positions: [], indices: [], supportIndices: [] };
  const lines: StreetSurface = { positions: [], indices: [], supportIndices: [] };
  const edge = road.width / 2;
  const centre = road.points[0]!;
  // The local asphalt's plane is piecewise linear with a fixed 20 cm surface lift.
  const intervals = downtownRoadIntervals(road);
  // Three spans per street interval keep the outer paving fitted to the bank.
  const stations = downtownRoadStations(road, intervals);
  for (const side of [-1, 1] as const) {
    const inner = centre.x + side * (edge + .02 * scale);
    const seam = centre.x + side * (edge + .36 * scale);
    const { x: outer, points } = downtownSidewalkEdge(island, road, side, stations);
    const reverse = side < 0;
    const rows = points.map(({ z, ground, y }, i) => {
      const { asphalt } = stations[i]!;
      const curbGround = groundTriangle(island, inner, z);
      const seamGround = groundTriangle(island, seam, z);
      const top = Math.max(asphalt + .105 * scale, curbGround + .055 * scale, seamGround + .055 * scale);
      return { z, top, base: Math.min(asphalt, curbGround) - .04 * scale,
        paving: top - .025 * scale, outerTop: y, outerBase: ground - .03 * scale };
    });
    appendStreetStrip(kerb, rows.map(({ z, top }) => [z, inner, top, seam, top]), reverse, true);
    appendStreetStrip(kerb, rows.map(({ z, top, base }) => [z, inner, base, inner, top]), reverse);
    appendStreetStrip(kerb, rows.map(({ z, top, paving }) => [z, seam, top, seam, paving]), reverse);
    appendStreetStrip(walk, rows.map(({ z, paving, outerTop }) => [z, seam, paving, outer, outerTop]), reverse, true);
    appendStreetStrip(walk, rows.map(({ z, outerTop, outerBase }) => [z, outer, outerTop, outer, outerBase]), reverse);
    for (const [south, row] of [[false, rows[0]!], [true, rows.at(-1)!]] as const) {
      const { z, top, base, paving, outerTop, outerBase } = row;
      const baseSeam = Math.min(paving, groundTriangle(island, seam, z) - .03 * scale);
      appendStreetEnd(kerb, [z, inner, top, seam, top], [z, inner, base, seam, paving], reverse !== south);
      appendStreetEnd(walk, [z, seam, paving, outer, outerTop],
        [z, seam, baseSeam, outer, outerBase], reverse !== south);
    }

    // Preserve the original breaks in the paint, including at the street mouths.
    const paint = centre.x + side * (edge - .35 * scale);
    const halfLine = .0425 * scale;
    for (const { z, y, grade, length } of intervals) {
      const gap = .065 * scale;
      const stripe = [gap, length - gap].map((s): StreetRow =>
        [z + s, paint - halfLine, y + grade * s + .017 * scale,
          paint + halfLine, y + grade * s + .017 * scale]);
      appendStreetStrip(lines, stripe, false);
    }
  }
  return { kerb, walk, lines };
}

/** Both physical and visible frontage slabs end on the exact same sidewalk vertices. */
export function downtownFrontageData(island: IslandData, street: RoadDescriptor,
  paintRow?: (stone: boolean, t: number) => void) {
  const scale = island.size / 600;
  const city = island.pois.find(p => p.id === 'downtown-bleatsville')!.center;
  const surface = { positions: [] as number[], indices: [] as number[] };
  for (const side of [-1, 1] as const) {
    const edge = downtownSidewalkEdge(island, street, side);
    const shopX = city.x + side * 10.45 * scale;
    const originalSlabX = city.x + side * 6.35 * scale;
    for (let z = -40; z < 42; z += 5.8) {
      const centreZ = city.z + (z + 2.8) * scale;
      const near = centreZ - 2.775 * scale, far = centreZ + 2.775 * scale;
      const stations = [near, ...edge.points.filter(point => point.z > near && point.z < far)
        .map(point => point.z), far];
      const stone = Boolean(z % 2);
      const first = surface.positions.length / 3;
      for (const station of stations) {
        const next = edge.points.findIndex(point => point.z >= station);
        // Keep the last courtyard slab's full reach where the sidewalk ends.
        const inner = next < 0 ? originalSlabX : edge.x;
        let innerY = gridSample(island, inner, station) + .075 * scale;
        if (next > 0) {
          const a = edge.points[next - 1]!, b = edge.points[next]!;
          innerY = a.y + (b.y - a.y) * ((station - a.z) / (b.z - a.z));
        }
        const shopY = gridSample(island, shopX, station) + .075 * scale;
        const t = (station - near) / (far - near);
        if (side < 0) surface.positions.push(shopX, shopY, station, inner, innerY, station);
        else surface.positions.push(inner, innerY, station, shopX, shopY, station);
        paintRow?.(stone, t);
      }
      for (let i = 1; i < stations.length; i++) {
        const a = first + (i - 1) * 2, b = a + 2;
        surface.indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  return surface;
}
