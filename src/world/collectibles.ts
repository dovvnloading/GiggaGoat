import type { IslandData, PoiId, PropDescriptor, RelicCategory, RelicSpot, SpawnPoint, Vec3 } from './types';
import { SeededRandom } from './random';
import { isPointInsideProps } from './layouts';
import { gridSample } from './terrain';

const COUNTS: ReadonlyArray<readonly [PoiId, number]> = [
  ['hoofington', 7], ['baa-ardwalk', 7], ['crane-yard', 6],
  ['downtown-bleatsville', 8], ['mt-gigga', 7],
  ['whispering-pines', 6], ['the-dam', 5], ['old-lighthouse', 4],
];

function clearPosition(island: IslandData, position: Vec3, margin = 0.25): boolean {
  return position.y > island.seaLevel + 0.4 &&
    position.y > gridSample(island, position.x, position.z) + 0.22 &&
    !isPointInsideProps(position, island.props, margin);
}

/** Safe, individually addressable goat starting positions near the farm square. */
export function makeSpawns(island: IslandData): SpawnPoint[] {
  const village = island.pois.find(p => p.id === 'hoofington')!.center;
  const offsets = [[0, 6], [4, 6], [-4, 6], [7, 10], [-7, 10], [0, 13], [9, 4], [-9, 4]];
  const scale = island.size / 600;
  return offsets.map(([ox, oz], i) => {
    for (let ring = 0; ring < 9; ring++) {
      const x = village.x + (ox! + ring * 1.6) * scale;
      const z = village.z + (oz! + ring * 0.9) * scale;
      const position = { x, z, y: gridSample(island, x, z) + 1.25 * scale };
      if (clearPosition(island, position, 0.6)) {
        return { id: 'spawn-' + i, poiId: 'hoofington', position, heading: -0.3 };
      }
    }
    throw new Error('Could not find collision-free village spawn ' + i);
  });
}

/** Fifty intentionally themed positions, with geometric rejection of buried/blocked spots. */
export function makeRelics(island: IslandData, rng: SeededRandom): RelicSpot[] {
  const relics: RelicSpot[] = [];
  const scale = island.size / 600;
  const separated = (p: Vec3) => relics.every(({ position: q }) =>
    Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) > 3 * scale);
  for (const [id, count] of COUNTS) {
    const poi = island.pois.find(p => p.id === id)!;
    const roofs = island.props.filter(p => p.poiId === id &&
      ['barn', 'house', 'shop', 'tower', 'booth', 'lighthouse'].includes(p.kind));
    const ledges = island.props.filter(p => p.poiId === id && ['ledge', 'platform'].includes(p.kind));
    const pier = island.props.find(p => p.poiId === id && p.kind === 'pier');
    for (let i = 0; i < count; i++) {
      let position: Vec3 | undefined;
      let category: RelicCategory = 'secret';
      let hint = 'Look beyond the main trail';
      if (id === 'old-lighthouse' && i === count - 1) {
        const cave = island.props.find(p => p.poiId === id && p.kind === 'cave-mouth');
        if (cave) {
          // Place the hidden relic beneath the overhang, inside the open arch.
          const c = cave.transform.position, yaw = cave.transform.rotationY;
          for (const [dx, dz] of [[0, 0.20], [0.15, 0.25], [-0.15, 0.25], [0, 0.40]]) {
            const x = c.x + (Math.cos(yaw) * dx! + Math.sin(yaw) * dz!) * cave.size.x;
            const z = c.z + (-Math.sin(yaw) * dx! + Math.cos(yaw) * dz!) * cave.size.z;
            const candidate = { x, z, y: Math.max(island.seaLevel + 1.0 * scale,
              gridSample(island, x, z) + 1.2 * scale) };
            if (!clearPosition(island, candidate)) continue;
            position = candidate;
            category = 'secret';
            hint = 'Inside the sea cave beneath the lighthouse';
            break;
          }
        }
      }
      else if (id === 'baa-ardwalk' && i < 2 && pier) {
        // The extended pier now begins on dry beach. Search its seaward half:
        // the old offsets near the centre landed inside the taller sand bank.
        const x = pier.transform.position.x + (i === 0 ? -2.2 : 2.2) * scale;
        const underside = pier.transform.position.y - pier.size.y / 2;
        for (const fraction of [0.39, 0.44, 0.35, 0.29]) {
          const z = pier.transform.position.z + fraction * pier.size.z;
          const candidate = {
            x, z, y: Math.max(1.3 * scale, gridSample(island, x, z) + 0.8 * scale),
          };
          if (candidate.y + 0.25 * scale >= underside || !clearPosition(island, candidate)) {
            continue;
          }
          position = candidate;
          category = 'under-pier';
          hint = 'Below the boardwalk planks';
          break;
        }
      } else if (id === 'mt-gigga' && ledges.length) {
        const target = ledges[(i * 3) % ledges.length]!;
        const c = target.transform.position;
        position = { x: c.x, z: c.z, y: c.y + target.size.y / 2 + 1.1 * scale };
        category = 'cliff-ledge';
        hint = 'Take a break on a climbing shelf';
      } else if (roofs.length && i % 3 === 0) {
        const target = roofs[(i * 5) % roofs.length]!;
        const c = target.transform.position;
        position = { x: c.x, z: c.z, y: c.y + target.size.y / 2 + 1.05 * scale };
        category = 'rooftop';
        hint = 'Parkour your way onto a roof';
      } else if (ledges.length && i % 4 === 1) {
        const target = ledges[i % ledges.length]!;
        const c = target.transform.position;
        position = { x: c.x, z: c.z, y: c.y + target.size.y / 2 + 1.05 * scale };
        category = 'platform';
        hint = 'Above the obvious route';
      }
      // Short roof and ledge lists can wrap back to an earlier treasure.
      const crowded = position !== undefined && !separated(position);
      if (crowded) {
        const supports = category === 'rooftop' ? roofs : ledges;
        position = undefined;
        for (const prop of supports) {
          const p = prop.transform.position;
          const candidate = { x: p.x, y: p.y + prop.size.y / 2 + 1.05 * scale, z: p.z };
          if (separated(candidate) && clearPosition(island, candidate)) { position = candidate; break; }
        }
      }
      // Keep the existing seeded sequence when moving a duplicate to the ground.
      if (!position || !clearPosition(island, position)) {
        const search = crowded ? new SeededRandom(island.seed + '/relic/' + id + '/' + i) : rng;
        position = undefined;
        for (let attempt = 0; attempt < 260; attempt++) {
          const angle = search.range(0, Math.PI * 2);
          const radius = search.range(8, poi.radius * 1.38);
          const x = poi.center.x + radius * Math.cos(angle);
          const z = poi.center.z + radius * Math.sin(angle);
          const y = gridSample(island, x, z) + 1.1 * scale;
          const candidate = { x, y, z };
          if (clearPosition(island, candidate, 0.45) &&
              relics.every(p => Math.hypot(p.position.x - x, p.position.z - z) > 3 * scale)) {
            position = candidate;
            category = id === 'whispering-pines' ? 'forest' : 'secret';
            hint = id === 'whispering-pines' ? 'Between the pines and boulders' : 'Explore the edges of the district';
            break;
          }
        }
      }
      if (!position) throw new Error('No safe relic location in ' + id);
      relics.push({ id: 'relic-' + String(relics.length + 1).padStart(2, '0'),
        poiId: id, position, category, hint });
    }
  }
  if (relics.length !== 50) throw new Error('Exactly 50 Goat Relics must exist');
  return relics;
}

export function isSafeCollectiblePosition(island: IslandData, position: Vec3): boolean {
  return clearPosition(island, position);
}
