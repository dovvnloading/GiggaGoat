import { gridSample, terrainFaceHeight } from './terrain';
import { roadRibbonData } from './road-ribbons';
import type { IslandData, RoadDescriptor } from './types';

export const HOOFINGTON_VERGE_WIDTH = 2.34;
export const HOOFINGTON_SIDEWALK_LIFT = .04;

/** The visible and walkable faces of Hoofington's two sidewalks and curbs. */
export function hoofingtonVergeData(island: IslandData, road: RoadDescriptor,
  asphalt = roadRibbonData(island, 'road')) {
  const scale = island.size / 600;
  const edge = road.width / 2;
  const profiles = [
    { from: edge + .36 * scale, to: edge + HOOFINGTON_VERGE_WIDTH * scale,
      surface: 1, y: (x: number, z: number) => gridSample(island, x, z) + HOOFINGTON_SIDEWALK_LIFT * scale },
    { from: edge + .022 * scale, to: edge + .36 * scale,
      surface: 2, skirt: true,
      y: (_x: number, _z: number, roadY: number) => roadY + .20 + .08 * scale },
    { from: edge - .47 * scale, to: edge - .33 * scale,
      surface: 0, y: (_x: number, _z: number, roadY: number) => roadY + .20 + .012 * scale },
  ];
  const positions: number[] = [], indices: number[] = [];
  const section: number[] = [], supportIndices: number[] = [];
  const lower = (index: number) => Math.max(0, 1 - Math.min(index, road.points.length - 1 - index) / 2);
  const length = 7.5 * scale;
  const approaches = [false, true].map(south => {
    const end = south ? road.points.at(-1)! : road.points[0]!;
    const boundary = asphalt.segments.findIndex(({ a }) => a.x === end.x && a.z === end.z);
    const guide: { vertex: number; next: number; t: number; progress: number }[] = [];
    if (boundary < 1) return guide;
    let run = 0;
    for (let i = boundary - (south ? 0 : 1); run < length; i += south ? 1 : -1) {
      const segment = asphalt.segments[i];
      if (!segment) break;
      const distance = Math.hypot(segment.b.x - segment.a.x, segment.b.z - segment.a.z);
      if (distance < 1e-5) break;
      const vertex = segment.firstVertex + (south ? 0 : 6);
      const next = segment.firstVertex + (south ? 6 : 0);
      const t = Math.min(1, (length - run) / distance);
      run += distance * t;
      guide.push({ vertex, next, t, progress: run / length });
    }
    return south ? guide : guide.reverse();
  });
  for (const profile of profiles) {
    const across = (offset: number): number =>
      (Math.abs(offset) - profile.from) / (profile.to - profile.from);
    for (const side of [-1, 1]) {
      const first = positions.length / 3;
      const left = side < 0 ? -profile.to : profile.from;
      const right = side < 0 ? -profile.from : profile.to;
      const terminal = (offset: number, point: RoadDescriptor['points'][number], taper: number) => {
        const x = point.x + offset - side * taper * (Math.abs(offset) - edge) * .35;
        const grade = profile.y(x, point.z, point.y);
        const terrain = gridSample(island, x, point.z) + .035 * scale;
        const y = profile.skirt ? grade - .055 * scale * taper : grade + (terrain - grade) * taper;
        return { x, y };
      };
      const addApproach = (guide: typeof approaches[number]) => {
        if (profile.surface === 0) return; // Edge paint on the regional asphalt already follows the bend.
        for (const { vertex, next, t, progress } of guide) {
          const sample = (index: number, axis: number) => asphalt.positions[(vertex + index) * 3 + axis]! * (1 - t) +
            asphalt.positions[(next + index) * 3 + axis]! * t;
          const inside = Number(side > 0);
          const x0 = sample(inside, 0), z0 = sample(inside, 2);
          const dx = x0 - sample(1 - inside, 0), dz = z0 - sample(1 - inside, 2);
          const width = Math.hypot(dx, dz);
          const taper = 1 - progress * progress;
          for (const offset of [left, right]) {
            const shoulder = (Math.abs(offset) - edge) * (.65 * taper + .14 * progress) / width;
            const x = x0 + dx * shoulder, z = z0 + dz * shoulder;
            const ground = terrainFaceHeight(island, x, z);
            const verge = ground + .04 * scale;
            const asphaltY = sample(inside, 1);
            const paving = Math.max(verge, asphaltY - (.01 + .07 * progress) * scale);
            const y = profile.skirt ? Math.max(verge, asphaltY + (.025 - .05 * progress) * scale) :
              paving + (verge - paving) * across(offset);
            positions.push(x, y, z);
            section.push(across(offset), profile.surface);
          }
        }
      };
      addApproach(approaches[0]!);
      for (const [i, point] of road.points.entries()) {
        for (const offset of [left, right]) {
          const taper = profile.surface === 0 ? 0 : lower(i);
          const { x, y } = terminal(offset, point, taper);
          positions.push(x, y, point.z);
          section.push(across(offset), profile.surface);
        }
      }
      addApproach(approaches[1]!);
      const rows = (positions.length / 3 - first) / 2;
      for (let i = 1; i < rows; i++) {
        const a = first + (i - 1) * 2, b = a + 2;
        const top = [a, b, a + 1, a + 1, b, b + 1];
        indices.push(...top);
        // Paint and vertical curb skirts have no effect on walking contact.
        if (profile.surface !== 0) supportIndices.push(...top);
      }
      if (profile.skirt) for (const column of [0, 1]) {
        const start = positions.length / 3;
        const u = across(column === 0 ? left : right);
        for (let i = 0; i < rows; i++) {
          const index = (first + i * 2 + column) * 3;
          const [x, y, z] = positions.slice(index, index + 3) as [number, number, number];
          const ground = terrainFaceHeight(island, x, z);
          positions.push(x, y, z, x, ground - .04 * scale, z);
          section.push(u, profile.surface, u, profile.surface);
        }
        for (let i = 1; i < rows; i++) {
          const a = start + (i - 1) * 2, b = a + 2;
          if (column === 0) indices.push(a, a + 1, b, a + 1, b + 1, b);
          else indices.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
    }
  }
  return { positions, indices, section, supportIndices };
}
