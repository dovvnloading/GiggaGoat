import { gridSample, terrainFaceHeight as groundTriangle } from './terrain';
import type { IslandData, RoadDescriptor } from './types';
import { roadRibbonData, roadRibbonRuns } from './road-ribbons';

interface StreetSurface { positions: number[]; indices: number[]; supportIndices: number[] }
type StreetRow = readonly [z: number, x0: number, y0: number, x1: number, y1: number, z1?: number];

function appendStreetStrip(surface: StreetSurface, rows: readonly StreetRow[], reverse: boolean, support = false): void {
  const start = surface.indices.length;
  const first = surface.positions.length / 3;
  for (const [z, x0, y0, x1, y1, z1 = z] of rows) surface.positions.push(x0, y0, z, x1, y1, z1);
  for (let i = 1; i < rows.length; i++) {
    const a = first + (i - 1) * 2, b = a + 2;
    if (reverse) surface.indices.push(a, a + 1, b, a + 1, b + 1, b);
    else surface.indices.push(a, b, a + 1, a + 1, b, b + 1);
  }
  if (support) surface.supportIndices.push(...surface.indices.slice(start));
}

function appendStreetEnd(surface: StreetSurface, top: StreetRow, base: StreetRow, reverse: boolean): void {
  const first = surface.positions.length / 3;
  for (const [z, x0, y0, x1, y1, z1 = z] of [top, base]) surface.positions.push(x0, y0, z, x1, y1, z1);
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

export function downtownVergeData(island: IslandData, road: RoadDescriptor,
  pavement = roadRibbonData(island, 'road')) {
  const scale = island.size / 600;
  const kerb: StreetSurface = { positions: [], indices: [], supportIndices: [] };
  const walk: StreetSurface = { positions: [], indices: [], supportIndices: [] };
  const lines: StreetSurface = { positions: [], indices: [], supportIndices: [] };
  const edge = road.width / 2;
  const centre = road.points[0]!;
  // The local asphalt's plane is piecewise linear with a fixed 20 cm surface lift.
  const intervals = downtownRoadIntervals(road);
  const approaches = roadRibbonRuns(island, 'road');
  const southApproach = approaches.find(run => run.squareSouthEnd);
  const northApproach = approaches.find(run => run.squareNorthStart);
  const firstNorth = northApproach ? pavement.segments.findIndex(({ a, b }) =>
    a.x === northApproach.points[0]!.x && a.z === northApproach.points[0]!.z && b.z === northApproach.points[1]!.z) : -1;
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
      if (!south && firstNorth >= 0) continue;
      const { z, top, base, paving, outerTop, outerBase } = row;
      const baseSeam = Math.min(paving, groundTriangle(island, seam, z) - .03 * scale);
      appendStreetEnd(kerb, [z, inner, top, seam, top], [z, inner, base, seam, paving], reverse !== south);
      appendStreetEnd(walk, [z, seam, paving, outer, outerTop],
        [z, seam, baseSeam, outer, outerBase], reverse !== south);
    }
    if (firstNorth >= 0 && northApproach) {
      // Follow the rendered pavement's mitred sections instead of extending
      // the straight main-street grid beyond the square.
      const start = rows[0]!;
      const extension = [{ innerX: inner, innerZ: start.z, seamX: seam, seamZ: start.z,
        outerX: outer, outerZ: start.z, top: start.top, base: start.base,
        outerY: start.outerTop, outerBase: start.outerBase }];
      let run = 0;
      const extent = 11.5 * scale;
      for (let j = 0; j + 1 < northApproach.points.length && run < extent; j++) {
        const { a, b, firstVertex } = pavement.segments[firstNorth + j]!;
        const length = Math.hypot(b.x - a.x, b.z - a.z);
        if (length < 1e-5) break;
        const t = Math.min(1, (extent - run) / length);
        const p = run + t * length;
        const sample = (index: number, axis: number) => pavement.positions[(firstVertex + index) * 3 + axis]! * (1 - t) +
          pavement.positions[(firstVertex + index + 6) * 3 + axis]! * t;
        const column = side > 0 ? 0 : 1;
        const x = sample(column, 0), z = sample(column, 2);
        const dx = x - sample(1 - column, 0), dz = z - sample(1 - column, 2);
        const width = Math.hypot(dx, dz);
        const taper = Math.max(0, (p / extent - .54) / .46);
        const offset = (across: number) => ({ x: x + dx * across * scale / width, z: z + dz * across * scale / width });
        const curb = offset(-.008), join = offset(.35 - .18 * taper), edge = offset(2.34 - 1.83 * taper);
        const curbGround = groundTriangle(island, curb.x, curb.z);
        const outerGround = groundTriangle(island, edge.x, edge.z);
        const asphalt = sample(column, 1);
        const top = Math.max(asphalt + (.105 - .085 * taper) * scale,
          groundTriangle(island, join.x, join.z) + .055 * scale, curbGround + .055 * scale);
        extension.push({ innerX: curb.x, innerZ: curb.z, seamX: join.x, seamZ: join.z,
          outerX: edge.x, outerZ: edge.z, top,
          base: Math.min(asphalt, curbGround) - .085 * scale,
          outerY: outerGround + .078 * scale, outerBase: outerGround - .04 * scale });
        run = p;
      }
      extension.reverse();
      appendStreetStrip(kerb, extension.map(r => [r.innerZ, r.innerX, r.top, r.seamX, r.top, r.seamZ]), reverse, true);
      appendStreetStrip(kerb, extension.map(r => [r.innerZ, r.innerX, r.base, r.innerX, r.top]), reverse);
      appendStreetStrip(walk, extension.map(r =>
        [r.seamZ, r.seamX, r.top - .025 * scale, r.outerX, r.outerY, r.outerZ]), reverse, true);
      appendStreetStrip(walk, extension.map(r =>
        [r.outerZ, r.outerX, r.outerY, r.outerX, r.outerBase]), reverse);
      const r = extension[0]!;
      appendStreetEnd(kerb, [r.innerZ, r.innerX, r.top, r.seamX, r.top, r.seamZ],
        [r.innerZ, r.innerX, r.base, r.seamX, r.base, r.seamZ], reverse);
      appendStreetEnd(walk, [r.seamZ, r.seamX, r.top - .025 * scale, r.outerX, r.outerY, r.outerZ],
        [r.seamZ, r.seamX, r.base, r.outerX, r.outerBase, r.outerZ], reverse);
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
    if (southApproach) {
      const last = southApproach.points.at(-1)!, previous = southApproach.points.at(-2)!;
      const length = Math.hypot(previous.x - last.x, previous.z - last.z);
      if (length > .35 * scale) {
        const extent = Math.min(1, 5.5 * scale / length);
        const row = (t: number): StreetRow => {
          const x = last.x + (previous.x - last.x) * t;
          const z = last.z + (previous.z - last.z) * t;
          const width = edge + (southApproach.width / 2 - edge) * t;
          const stripe = x + side * (width - .35 * scale);
          const y = last.y + (previous.y - last.y) * t + .20 + .016 * scale;
          return [z, stripe - halfLine, y, stripe + halfLine, y];
        };
        appendStreetStrip(lines, [row(0), row(extent)], false);
      }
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
